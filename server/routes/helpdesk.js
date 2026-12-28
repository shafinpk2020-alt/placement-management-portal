'use strict';
const express = require('express');
const fs = require('fs');
const path = require('path');
const rateLimit = require('express-rate-limit');
const db = require('../db');
const { requireAuth, requireRole, requirePermission } = require('../middleware/auth');
const { helpdeskAttachmentUpload, HELPDESK_DIR } = require('../middleware/upload');
const { notify, notifyRole, notifyMany } = require('../utils/notify');
const { logActivity } = require('../utils/activity');
const { PdfBuilder } = require('../utils/export');
const { readPage, orderBy, paging } = require('../utils/paginate');

const router = express.Router();

const TICKET_CATEGORIES = [
  'Placement Drive Issue',
  'Application Status',
  'Resume & Profile',
  'Eligibility Query',
  'Technical / Portal Bug',
  'Assessment / Coding Issue',
  'Offer & Documentation',
  'Other'
];

const TICKET_STATUSES = ['Open', 'Pending', 'In Progress', 'Resolved', 'Closed'];
const TICKET_PRIORITIES = ['Low', 'Medium', 'High', 'Urgent'];

const helpdeskLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 80,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many Help Desk requests. Please wait a moment.' }
});

router.use(requireAuth, helpdeskLimiter);

function maybeUploadAttachments(req, res, next) {
  const ct = req.headers['content-type'] || '';
  if (ct.includes('multipart/form-data')) {
    helpdeskAttachmentUpload(req, res, (err) => {
      if (err) return res.status(400).json({ error: err.message });
      next();
    });
  } else {
    next();
  }
}

function generateTicketCode() {
  const year = new Date().getFullYear();
  const row = db.prepare('SELECT COALESCE(MAX(id), 0) AS maxId FROM support_tickets').get();
  let seq = Number(row?.maxId || 0) + 1;
  while (true) {
    const code = `TKT-${year}-${String(seq).padStart(4, '0')}`;
    const exists = db.prepare('SELECT id FROM support_tickets WHERE ticket_code = ?').get(code);
    if (!exists) return code;
    seq += 1;
  }
}

function notifyHelpdeskStaff(title, body, link) {
  notifyRole('admin', title, body, link);
  const officers = db.prepare(`
    SELECT u.id
    FROM users u
    LEFT JOIN officers o ON o.user_id = u.id
    LEFT JOIN officer_permissions op ON op.officer_id = u.id AND op.permission_key = 'manage_helpdesk'
    WHERE u.role = 'officer'
      AND u.status = 'active'
      AND COALESCE(o.is_active, 1) = 1
      AND COALESCE(op.granted, 1) = 1
  `).all();
  if (officers.length) {
    notifyMany(officers.map(o => o.id), title, body, link);
  }
}

function suggestTriage(subject, description) {
  const text = `${subject || ''} ${description || ''}`.toLowerCase();

  let category = 'Other';
  if (/\b(offer|joining|letter|bond|document|certificate|ctc)\b/.test(text)) category = 'Offer & Documentation';
  else if (/\b(eligib|cgpa|backlog|cutoff|branch|department|batch)\b/.test(text)) category = 'Eligibility Query';
  else if (/\b(application|applied|shortlist|round|interview|status)\b/.test(text)) category = 'Application Status';
  else if (/\b(resume|cv|profile|roll|marks|edit)\b/.test(text)) category = 'Resume & Profile';
  else if (/\b(assessment|test|quiz|coding|compiler|leaderboard|submission)\b/.test(text)) category = 'Assessment / Coding Issue';
  else if (/\b(drive|company|vacancy|deadline|apply button)\b/.test(text)) category = 'Placement Drive Issue';
  else if (/\b(error|bug|crash|500|404|upload|failed|login|password|not working|broken)\b/.test(text)) category = 'Technical / Portal Bug';

  let priority = 'Medium';
  if (/\b(urgent|immediately|today|deadline today|closing today|locked out|cannot login|offer deadline)\b/.test(text)) {
    priority = 'Urgent';
  } else if (/\b(unable to apply|blocked|error|failed|broken|wrong status|missing)\b/.test(text)) {
    priority = 'High';
  } else if (/\b(question|clarification|how to|general|query)\b/.test(text)) {
    priority = 'Low';
  }

  let tip = 'Include exact drive name, error text, or screenshots so the Placement Cell can resolve this quickly.';
  if (category === 'Eligibility Query') {
    tip = 'Tip: You can also check the Eligibility Ledger on the drive page or ask CareerBot AI for an instant breakdown.';
  } else if (category === 'Resume & Profile') {
    tip = 'Tip: Resumes must be PDF/DOC/DOCX under 5 MB. Profile updates refresh job eligibility automatically.';
  } else if (category === 'Application Status') {
    tip = 'Tip: Mention the company name and drive title so an officer can verify your round status faster.';
  }

  return { category, priority, tip };
}

function buildStaffDraftReply(ticket, student, messages) {
  const first = String(student?.name || 'Student').split(' ')[0];
  const lastStudentMsg = [...messages].reverse().find(m => m.sender_role === 'student');
  const contextSnippet = lastStudentMsg ? lastStudentMsg.message.slice(0, 120) : ticket.description.slice(0, 120);

  if (ticket.category === 'Eligibility Query') {
    return `Dear ${first},\n\nThank you for contacting the MESKC Placement Help Desk regarding "${ticket.subject}". We have reviewed your academic profile (${student?.department || 'Department'}, CGPA: ${student?.cgpa ?? 'N/A'}, Active Backlogs: ${student?.backlogs_active ?? 0}). Please let us know if you need any record corrections before the drive deadline.\n\nRegards,\nTraining & Placement Cell`;
  }
  if (ticket.category === 'Resume & Profile') {
    return `Dear ${first},\n\nWe checked your ticket (${ticket.ticket_code}) concerning your profile/resume ("${contextSnippet}..."). Please verify your details under My Profile (#/profile) and re-upload your resume in PDF/DOCX format (max 5 MB) if needed. Reply here if the issue persists.\n\nRegards,\nTraining & Placement Cell`;
  }
  if (ticket.category === 'Application Status') {
    return `Dear ${first},\n\nThank you for reaching out regarding "${ticket.subject}" (${ticket.ticket_code}). We are coordinating with the recruitment team to verify your latest application/shortlist update and will post an update on this ticket shortly.\n\nRegards,\nTraining & Placement Cell`;
  }
  return `Dear ${first},\n\nThank you for reporting "${ticket.subject}" (${ticket.ticket_code}). Our placement support team is reviewing your request and will update you here as soon as we complete our verification.\n\nRegards,\nTraining & Placement Cell`;
}

function getTicketStats() {
  const count = (sql, ...p) => db.prepare(sql).get(...p).c;
  const total = count('SELECT COUNT(*) c FROM support_tickets');
  const open = count("SELECT COUNT(*) c FROM support_tickets WHERE status = 'Open'");
  const pending = count("SELECT COUNT(*) c FROM support_tickets WHERE status = 'Pending'");
  const inProgress = count("SELECT COUNT(*) c FROM support_tickets WHERE status = 'In Progress'");
  const resolved = count("SELECT COUNT(*) c FROM support_tickets WHERE status = 'Resolved'");
  const closed = count("SELECT COUNT(*) c FROM support_tickets WHERE status = 'Closed'");
  const urgentOpen = count("SELECT COUNT(*) c FROM support_tickets WHERE priority IN ('Urgent','High') AND status IN ('Open','Pending','In Progress')");
  const unassigned = count("SELECT COUNT(*) c FROM support_tickets WHERE assigned_to IS NULL AND status IN ('Open','Pending','In Progress')");
  const ratingRow = db.prepare('SELECT COUNT(*) AS count, ROUND(COALESCE(AVG(rating), 0), 2) AS avg FROM support_ticket_feedback').get();

  const byCategory = db.prepare(`
    SELECT category, COUNT(*) AS count,
           SUM(CASE WHEN status IN ('Open','Pending','In Progress') THEN 1 ELSE 0 END) AS unresolved
    FROM support_tickets
    GROUP BY category
    ORDER BY count DESC
  `).all();

  const byPriority = db.prepare(`
    SELECT priority, COUNT(*) AS count
    FROM support_tickets
    GROUP BY priority
  `).all();

  return {
    total,
    open,
    pending,
    in_progress: inProgress,
    resolved,
    closed,
    unresolved: open + pending + inProgress,
    resolved_total: resolved + closed,
    urgent_open: urgentOpen,
    unassigned,
    feedback_count: ratingRow?.count || 0,
    avg_rating: ratingRow?.avg || 0,
    by_category: byCategory,
    by_priority: byPriority
  };
}

function buildFilteredTicketQuery(query, { studentId = null } = {}) {
  const where = [];
  const params = [];

  if (studentId) {
    where.push('t.student_id = ?');
    params.push(studentId);
  }
  if (query.status && TICKET_STATUSES.includes(query.status)) {
    where.push('t.status = ?');
    params.push(query.status);
  }
  if (query.priority && TICKET_PRIORITIES.includes(query.priority)) {
    where.push('t.priority = ?');
    params.push(query.priority);
  }
  if (query.category && TICKET_CATEGORIES.includes(query.category)) {
    where.push('t.category = ?');
    params.push(query.category);
  }
  if (query.assigned_to === 'unassigned') {
    where.push('t.assigned_to IS NULL');
  } else if (query.assigned_to && Number(query.assigned_to) > 0) {
    where.push('t.assigned_to = ?');
    params.push(Number(query.assigned_to));
  }
  if (query.q) {
    const like = `%${String(query.q).trim()}%`;
    where.push('(t.ticket_code LIKE ? OR t.subject LIKE ? OR t.description LIKE ? OR stu.name LIKE ? OR stu.email LIKE ? OR COALESCE(s.roll_no, \'\') LIKE ?)');
    params.push(like, like, like, like, like, like);
  }

  return {
    whereSql: where.length ? `WHERE ${where.join(' AND ')}` : '',
    params
  };
}

function canAccessTicket(user, ticket) {
  if (!user || !ticket) return false;
  if (user.role === 'student') return ticket.student_id === user.id;
  if (user.role === 'admin') return true;
  if (user.role === 'officer') {
    const row = db.prepare(
      'SELECT granted FROM officer_permissions WHERE officer_id = ? AND permission_key = ?'
    ).get(user.id, 'manage_helpdesk');
    return !row || !!row.granted;
  }
  return false;
}

/* ==========================================================================
   Metadata & AI Triage Suggestion
   ========================================================================== */
router.get('/meta', (req, res) => {
  const drives = req.user.role === 'student'
    ? db.prepare(`
        SELECT d.id, d.title, c.name AS company_name
        FROM drives d JOIN companies c ON c.id = d.company_id
        WHERE d.status IN ('open','closed')
        ORDER BY d.created_at DESC LIMIT 40
      `).all()
    : [];

  res.json({
    categories: TICKET_CATEGORIES,
    statuses: TICKET_STATUSES,
    priorities: TICKET_PRIORITIES,
    drives
  });
});

router.post('/ai-suggest', requireRole('student'), (req, res) => {
  const subject = String(req.body?.subject || '').trim();
  const description = String(req.body?.description || '').trim();
  const suggestion = suggestTriage(subject, description);
  res.json(suggestion);
});

/* ==========================================================================
   Student Ticket Endpoints
   ========================================================================== */
router.get('/my-tickets', requireRole('student'), (req, res) => {
  const { whereSql, params } = buildFilteredTicketQuery(req.query || {}, { studentId: req.user.id });

  const tickets = db.prepare(`
    SELECT t.*,
           asn.name AS assigned_name,
           d.title AS drive_title,
           comp.name AS company_name,
           (SELECT COUNT(*) FROM support_ticket_messages m WHERE m.ticket_id = t.id) AS message_count,
           (SELECT COUNT(*) FROM support_ticket_attachments a WHERE a.ticket_id = t.id) AS attachment_count,
           f.rating AS feedback_rating
    FROM support_tickets t
    JOIN users stu ON stu.id = t.student_id
    LEFT JOIN students s ON s.user_id = t.student_id
    LEFT JOIN users asn ON asn.id = t.assigned_to
    LEFT JOIN drives d ON d.id = t.related_drive_id
    LEFT JOIN companies comp ON comp.id = d.company_id
    LEFT JOIN support_ticket_feedback f ON f.ticket_id = t.id
    ${whereSql}
    ORDER BY t.updated_at DESC, t.id DESC
    LIMIT 200
  `).all(...params);

  const count = (sql, ...p) => db.prepare(sql).get(...p).c;
  const summary = {
    total: count('SELECT COUNT(*) c FROM support_tickets WHERE student_id = ?', req.user.id),
    open: count("SELECT COUNT(*) c FROM support_tickets WHERE student_id = ? AND status = 'Open'", req.user.id),
    pending: count("SELECT COUNT(*) c FROM support_tickets WHERE student_id = ? AND status = 'Pending'", req.user.id),
    in_progress: count("SELECT COUNT(*) c FROM support_tickets WHERE student_id = ? AND status = 'In Progress'", req.user.id),
    resolved: count("SELECT COUNT(*) c FROM support_tickets WHERE student_id = ? AND status = 'Resolved'", req.user.id),
    closed: count("SELECT COUNT(*) c FROM support_tickets WHERE student_id = ? AND status = 'Closed'", req.user.id),
    unresolved: count("SELECT COUNT(*) c FROM support_tickets WHERE student_id = ? AND status IN ('Open','Pending','In Progress')", req.user.id)
  };

  res.json({ tickets, summary });
});

router.post('/tickets', requireRole('student'), maybeUploadAttachments, (req, res) => {
  const subject = String(req.body?.subject || '').trim();
  const description = String(req.body?.description || '').trim();
  const category = String(req.body?.category || '').trim();
  const priority = TICKET_PRIORITIES.includes(req.body?.priority) ? req.body.priority : 'Medium';
  const relatedDriveId = req.body?.related_drive_id ? Number(req.body.related_drive_id) : null;

  if (!subject || subject.length < 4) {
    return res.status(400).json({ error: 'Provide a clear subject (at least 4 characters).' });
  }
  if (subject.length > 150) return res.status(400).json({ error: 'Keep the subject to 150 characters or fewer.' });
  if (description.length > 5000) return res.status(400).json({ error: 'Keep the description to 5000 characters or fewer.' });
  if (!description || description.length < 10) {
    return res.status(400).json({ error: 'Provide detailed information about your issue (at least 10 characters).' });
  }
  if (!TICKET_CATEGORIES.includes(category)) {
    return res.status(400).json({ error: 'Select a valid complaint category.' });
  }

  let validDriveId = null;
  if (relatedDriveId) {
    const drv = db.prepare('SELECT id FROM drives WHERE id = ?').get(relatedDriveId);
    if (drv) validDriveId = drv.id;
  }

  const triage = suggestTriage(subject, description);
  const ticketCode = generateTicketCode();

  const createdId = db.transaction(() => {
    const tInfo = db.prepare(`
      INSERT INTO support_tickets (
        ticket_code, student_id, category, subject, description, priority, status, related_drive_id, ai_triage_json
      ) VALUES (?, ?, ?, ?, ?, ?, 'Open', ?, ?)
    `).run(ticketCode, req.user.id, category, subject.slice(0, 160), description.slice(0, 4000), priority, validDriveId, JSON.stringify(triage));

    const ticketId = Number(tInfo.lastInsertRowid);

    const mInfo = db.prepare(`
      INSERT INTO support_ticket_messages (ticket_id, sender_id, sender_role, message, is_system_event)
      VALUES (?, ?, 'student', ?, 0)
    `).run(ticketId, req.user.id, description.slice(0, 4000));

    const files = Array.isArray(req.files) ? req.files : [];
    const insAtt = db.prepare(`
      INSERT INTO support_ticket_attachments (ticket_id, message_id, uploaded_by, file_path, file_name, mime_type, file_size)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    for (const f of files) {
      insAtt.run(ticketId, Number(mInfo.lastInsertRowid), req.user.id, f.path, f.originalname, f.mimetype, f.size || 0);
    }

    return ticketId;
  })();

  notifyHelpdeskStaff(
    `New Support Ticket ${ticketCode}`,
    `${req.user.name} submitted a ${priority} priority ticket: ${subject.slice(0, 80)}`,
    `#/helpdesk-manage?ticket=${createdId}`
  );

  const ticket = db.prepare('SELECT * FROM support_tickets WHERE id = ?').get(createdId);
  res.status(201).json({
    ticket,
    message: `Support ticket ${ticketCode} created successfully.`
  });
});

/* ==========================================================================
   Shared Ticket Detail, Reply, Attachment Download, Student Feedback
   ========================================================================== */
router.get('/tickets/:id', (req, res) => {
  const ticket = db.prepare(`
    SELECT t.*,
           stu.name AS student_name, stu.email AS student_email, stu.phone AS student_phone,
           asn.name AS assigned_name, asn.email AS assigned_email,
           d.title AS drive_title, comp.name AS company_name
    FROM support_tickets t
    JOIN users stu ON stu.id = t.student_id
    LEFT JOIN users asn ON asn.id = t.assigned_to
    LEFT JOIN drives d ON d.id = t.related_drive_id
    LEFT JOIN companies comp ON comp.id = d.company_id
    WHERE t.id = ?
  `).get(Number(req.params.id));

  if (!ticket) return res.status(404).json({ error: 'Support ticket not found.' });
  if (!canAccessTicket(req.user, ticket)) {
    return res.status(403).json({ error: 'You do not have access to this support ticket.' });
  }

  const messages = db.prepare(`
    SELECT m.*, u.name AS sender_name
    FROM support_ticket_messages m
    LEFT JOIN users u ON u.id = m.sender_id
    WHERE m.ticket_id = ?
    ORDER BY m.created_at ASC, m.id ASC
  `).all(ticket.id);

  const attachments = db.prepare(`
    SELECT id, ticket_id, message_id, uploaded_by, file_name, mime_type, file_size, created_at
    FROM support_ticket_attachments
    WHERE ticket_id = ?
    ORDER BY id ASC
  `).all(ticket.id);

  const feedback = db.prepare(
    'SELECT * FROM support_ticket_feedback WHERE ticket_id = ?'
  ).get(ticket.id) || null;

  let studentInfo = null;
  if (req.user.role === 'admin' || req.user.role === 'officer') {
    const s = db.prepare(`
      SELECT s.roll_no, s.department, s.programme, s.batch_year, s.cgpa,
             s.backlogs_active, s.placed, s.placed_company, s.skills,
             (SELECT COUNT(*) FROM applications a WHERE a.student_id = s.user_id) AS applications_count
      FROM students s WHERE s.user_id = ?
    `).get(ticket.student_id);
    studentInfo = {
      id: ticket.student_id,
      name: ticket.student_name,
      email: ticket.student_email,
      phone: ticket.student_phone,
      ...(s || {})
    };
  }

  res.json({
    ticket,
    messages,
    attachments,
    feedback,
    student_info: studentInfo
  });
});

router.post('/tickets/:id/reply', maybeUploadAttachments, (req, res) => {
  const ticket = db.prepare('SELECT * FROM support_tickets WHERE id = ?').get(Number(req.params.id));
  if (!ticket) return res.status(404).json({ error: 'Support ticket not found.' });
  if (!canAccessTicket(req.user, ticket)) {
    return res.status(403).json({ error: 'You do not have access to this support ticket.' });
  }

  const message = String(req.body?.message || '').trim();
  const files = Array.isArray(req.files) ? req.files : [];
  if (!message && !files.length) {
    return res.status(400).json({ error: 'Enter a reply message or attach a file.' });
  }
  if (ticket.status === 'Closed' && req.user.role === 'student') {
    return res.status(400).json({ error: 'This ticket is Closed. Please create a new ticket for further assistance.' });
  }

  const senderRole = req.user.role;
  const replyText = message || '(Attached supporting file)';

  db.transaction(() => {
    const mInfo = db.prepare(`
      INSERT INTO support_ticket_messages (ticket_id, sender_id, sender_role, message, is_system_event)
      VALUES (?, ?, ?, ?, 0)
    `).run(ticket.id, req.user.id, senderRole, replyText.slice(0, 4000));

    const insAtt = db.prepare(`
      INSERT INTO support_ticket_attachments (ticket_id, message_id, uploaded_by, file_path, file_name, mime_type, file_size)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    for (const f of files) {
      insAtt.run(ticket.id, Number(mInfo.lastInsertRowid), req.user.id, f.path, f.originalname, f.mimetype, f.size || 0);
    }

    let nextStatus = ticket.status;
    if (senderRole === 'student' && ticket.status === 'Pending') {
      nextStatus = 'Open';
    } else if (senderRole !== 'student' && ticket.status === 'Open') {
      nextStatus = 'In Progress';
    }

    db.prepare("UPDATE support_tickets SET status = ?, updated_at = datetime('now') WHERE id = ?")
      .run(nextStatus, ticket.id);
  })();

  if (senderRole === 'student') {
    if (ticket.assigned_to) {
      notify(ticket.assigned_to, `Ticket Reply: ${ticket.ticket_code}`,
        `${req.user.name} replied: ${replyText.slice(0, 90)}`, `#/helpdesk-manage?ticket=${ticket.id}`);
    } else {
      notifyHelpdeskStaff(`Ticket Reply: ${ticket.ticket_code}`,
        `${req.user.name} replied: ${replyText.slice(0, 90)}`, `#/helpdesk-manage?ticket=${ticket.id}`);
    }
  } else {
    notify(ticket.student_id, `Help Desk Reply (${ticket.ticket_code})`,
      `${req.user.name} responded: ${replyText.slice(0, 100)}`, `#/helpdesk/${ticket.id}`);
    logActivity(req.user, 'reply_support_ticket', 'support_ticket', ticket.id,
      `Replied to support ticket ${ticket.ticket_code}`);
  }

  res.status(201).json({ message: 'Reply posted.' });
});

router.post('/tickets/:id/feedback', requireRole('student'), (req, res) => {
  const ticket = db.prepare('SELECT * FROM support_tickets WHERE id = ? AND student_id = ?')
    .get(Number(req.params.id), req.user.id);
  if (!ticket) return res.status(404).json({ error: 'Support ticket not found.' });
  if (!['Resolved', 'Closed'].includes(ticket.status)) {
    return res.status(400).json({ error: 'Feedback can be submitted once the ticket is Resolved or Closed.' });
  }

  const rating = Number(req.body?.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return res.status(400).json({ error: 'Rating must be between 1 and 5.' });
  }
  const comment = String(req.body?.comment || '').trim().slice(0, 1000);

  db.prepare(`
    INSERT INTO support_ticket_feedback (ticket_id, student_id, rating, comment)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(ticket_id) DO UPDATE SET rating = excluded.rating, comment = excluded.comment
  `).run(ticket.id, req.user.id, rating, comment);

  db.prepare(`
    INSERT INTO support_ticket_messages (ticket_id, sender_id, sender_role, message, is_system_event)
    VALUES (?, ?, 'system', ?, 1)
  `).run(ticket.id, req.user.id, `Student submitted resolution feedback (${rating}/5 stars).`);

  res.status(201).json({ message: 'Thank you for your feedback!' });
});

router.get('/attachments/:attachmentId', (req, res) => {
  const att = db.prepare(`
    SELECT a.*, t.student_id
    FROM support_ticket_attachments a
    JOIN support_tickets t ON t.id = a.ticket_id
    WHERE a.id = ?
  `).get(Number(req.params.attachmentId));

  if (!att) return res.status(404).json({ error: 'Attachment not found.' });
  if (!canAccessTicket(req.user, { student_id: att.student_id })) {
    return res.status(403).json({ error: 'You do not have permission to download this attachment.' });
  }

  const resolvedBase = path.resolve(HELPDESK_DIR);
  const resolvedFile = path.resolve(att.file_path);
  if (!resolvedFile.startsWith(resolvedBase) || !fs.existsSync(resolvedFile)) {
    return res.status(404).json({ error: 'Attachment file is missing on server.' });
  }
  res.download(resolvedFile, att.file_name || path.basename(resolvedFile));
});

/* ==========================================================================
   Admin & Placement Officer Help Desk Management Endpoints
   ========================================================================== */
const PRIORITY_ORDER = "CASE t.priority WHEN 'Urgent' THEN 1 WHEN 'High' THEN 2 WHEN 'Medium' THEN 3 ELSE 4 END";
const STATUS_ORDER = "CASE t.status WHEN 'Open' THEN 1 WHEN 'In Progress' THEN 2 WHEN 'Pending' THEN 3 WHEN 'Resolved' THEN 4 ELSE 5 END";
const TICKET_SORTS = {
  code: 't.id', subject: 't.subject COLLATE NOCASE', student: 'stu.name COLLATE NOCASE', priority: PRIORITY_ORDER,
  status: STATUS_ORDER, assigned: 'asn.name COLLATE NOCASE', updated: 't.updated_at'
};
router.get('/manage/tickets', requirePermission('manage_helpdesk'), (req, res) => {
  const p = readPage(req.query, TICKET_SORTS);
  const { whereSql, params } = buildFilteredTicketQuery(req.query || {});
  const cut = p
    ? paging(p, db.prepare(`SELECT COUNT(*) c FROM support_tickets t JOIN users stu ON stu.id = t.student_id
        LEFT JOIN students s ON s.user_id = t.student_id LEFT JOIN users asn ON asn.id = t.assigned_to
        LEFT JOIN drives d ON d.id = t.related_drive_id LEFT JOIN companies comp ON comp.id = d.company_id ${whereSql}`).get(...params).c)
    : { limit: 300, offset: 0 };

  const tickets = db.prepare(`
    SELECT t.*,
           stu.name AS student_name, stu.email AS student_email,
           s.roll_no, s.department, s.batch_year,
           asn.name AS assigned_name,
           d.title AS drive_title, comp.name AS company_name,
           (SELECT COUNT(*) FROM support_ticket_messages m WHERE m.ticket_id = t.id) AS message_count,
           (SELECT COUNT(*) FROM support_ticket_attachments a WHERE a.ticket_id = t.id) AS attachment_count,
           f.rating AS feedback_rating
    FROM support_tickets t
    JOIN users stu ON stu.id = t.student_id
    LEFT JOIN students s ON s.user_id = t.student_id
    LEFT JOIN users asn ON asn.id = t.assigned_to
    LEFT JOIN drives d ON d.id = t.related_drive_id
    LEFT JOIN companies comp ON comp.id = d.company_id
    LEFT JOIN support_ticket_feedback f ON f.ticket_id = t.id
    ${whereSql}
    ORDER BY ${orderBy(p, TICKET_SORTS, `${STATUS_ORDER}, ${PRIORITY_ORDER}, t.updated_at DESC, t.id DESC`)}
    LIMIT ? OFFSET ?
  `).all(...params, cut.limit, cut.offset);

  const staff = db.prepare(`
    SELECT u.id, u.name, u.email, u.role, COALESCE(o.designation, 'Placement Cell Admin') AS designation
    FROM users u
    LEFT JOIN officers o ON o.user_id = u.id
    WHERE u.status = 'active'
      AND (u.role = 'admin' OR (u.role = 'officer' AND COALESCE(o.is_active, 1) = 1))
    ORDER BY u.role ASC, u.name ASC
  `).all();

  res.json({
    tickets,
    paging: cut.info,
    stats: getTicketStats(),
    staff
  });
});

router.patch('/manage/tickets/:id', requirePermission('manage_helpdesk'), (req, res) => {
  const ticket = db.prepare('SELECT * FROM support_tickets WHERE id = ?').get(Number(req.params.id));
  if (!ticket) return res.status(404).json({ error: 'Support ticket not found.' });

  const body = req.body || {};
  const nextStatus = body.status !== undefined ? body.status : ticket.status;
  const nextPriority = body.priority !== undefined ? body.priority : ticket.priority;
  const nextAssigned = body.assigned_to !== undefined
    ? (body.assigned_to === '' || body.assigned_to === null ? null : Number(body.assigned_to))
    : ticket.assigned_to;
  const resolutionSummary = body.resolution_summary !== undefined
    ? String(body.resolution_summary || '').trim().slice(0, 2000)
    : ticket.resolution_summary;

  if (!TICKET_STATUSES.includes(nextStatus)) {
    return res.status(400).json({ error: 'Invalid ticket status.' });
  }
  if (!TICKET_PRIORITIES.includes(nextPriority)) {
    return res.status(400).json({ error: 'Invalid ticket priority.' });
  }

  let assigneeUser = null;
  if (nextAssigned !== null) {
    assigneeUser = db.prepare(
      "SELECT id, name, role FROM users WHERE id = ? AND role IN ('admin','officer') AND status = 'active'"
    ).get(nextAssigned);
    if (!assigneeUser) return res.status(400).json({ error: 'Selected assignee is not an active staff member.' });
  }

  const events = [];
  if (nextStatus !== ticket.status) events.push(`Status changed from ${ticket.status} to ${nextStatus}.`);
  if (nextPriority !== ticket.priority) events.push(`Priority updated from ${ticket.priority} to ${nextPriority}.`);
  if (nextAssigned !== ticket.assigned_to) {
    events.push(assigneeUser ? `Assigned to ${assigneeUser.name}.` : 'Ticket unassigned.');
  }
  if (resolutionSummary && resolutionSummary !== ticket.resolution_summary) {
    events.push(`Resolution note: ${resolutionSummary}`);
  }

  db.transaction(() => {
    const resolvedAtSql = nextStatus === 'Resolved' && !ticket.resolved_at ? "datetime('now')" : 'resolved_at';
    const closedAtSql = nextStatus === 'Closed' && !ticket.closed_at ? "datetime('now')" : 'closed_at';

    db.prepare(`
      UPDATE support_tickets
      SET status = ?,
          priority = ?,
          assigned_to = ?,
          resolution_summary = ?,
          resolved_at = ${resolvedAtSql},
          closed_at = ${closedAtSql},
          updated_at = datetime('now')
      WHERE id = ?
    `).run(nextStatus, nextPriority, nextAssigned, resolutionSummary, ticket.id);

    if (events.length) {
      db.prepare(`
        INSERT INTO support_ticket_messages (ticket_id, sender_id, sender_role, message, is_system_event)
        VALUES (?, ?, 'system', ?, 1)
      `).run(ticket.id, req.user.id, events.join(' '));
    }
  })();

  if (nextStatus !== ticket.status || resolutionSummary !== ticket.resolution_summary) {
    notify(
      ticket.student_id,
      `Ticket ${ticket.ticket_code}: ${nextStatus}`,
      resolutionSummary || `Your support ticket "${ticket.subject}" is now ${nextStatus}.`,
      `#/helpdesk/${ticket.id}`
    );
  }
  if (assigneeUser && nextAssigned !== ticket.assigned_to && assigneeUser.id !== req.user.id) {
    notify(
      assigneeUser.id,
      `Assigned Ticket ${ticket.ticket_code}`,
      `${req.user.name} assigned "${ticket.subject}" (${nextPriority}) to you.`,
      `#/helpdesk-manage?ticket=${ticket.id}`
    );
  }

  logActivity(req.user, 'update_support_ticket', 'support_ticket', ticket.id,
    `Updated ${ticket.ticket_code}: ${events.join(' ') || 'saved'}`);

  const updated = db.prepare('SELECT * FROM support_tickets WHERE id = ?').get(ticket.id);
  res.json({ ticket: updated, message: 'Ticket updated.' });
});

router.post('/manage/tickets/:id/ai-draft', requirePermission('manage_helpdesk'), (req, res) => {
  const ticket = db.prepare('SELECT * FROM support_tickets WHERE id = ?').get(Number(req.params.id));
  if (!ticket) return res.status(404).json({ error: 'Support ticket not found.' });

  const student = db.prepare(`
    SELECT u.name, s.department, s.cgpa, s.backlogs_active
    FROM users u LEFT JOIN students s ON s.user_id = u.id
    WHERE u.id = ?
  `).get(ticket.student_id);

  const messages = db.prepare(
    'SELECT sender_role, message FROM support_ticket_messages WHERE ticket_id = ? ORDER BY id ASC'
  ).all(ticket.id);

  res.json({ draft: buildStaffDraftReply(ticket, student, messages) });
});

router.get('/manage/report.csv', requirePermission('manage_helpdesk'), (req, res) => {
  const { whereSql, params } = buildFilteredTicketQuery(req.query || {});
  const rows = db.prepare(`
    SELECT t.ticket_code, t.subject, t.category, t.priority, t.status,
           stu.name AS student_name, COALESCE(s.roll_no,'') AS roll_no,
           COALESCE(s.department,'') AS department,
           COALESCE(asn.name,'Unassigned') AS assigned_to,
           COALESCE(f.rating,'') AS feedback_rating,
           t.created_at, t.updated_at, COALESCE(t.resolved_at,'') AS resolved_at
    FROM support_tickets t
    JOIN users stu ON stu.id = t.student_id
    LEFT JOIN students s ON s.user_id = t.student_id
    LEFT JOIN users asn ON asn.id = t.assigned_to
    LEFT JOIN support_ticket_feedback f ON f.ticket_id = t.id
    ${whereSql}
    ORDER BY t.created_at DESC
  `).all(...params);

  const head = [
    'Ticket ID', 'Subject', 'Category', 'Priority', 'Status',
    'Student Name', 'Roll No', 'Department', 'Assigned To',
    'Rating (1-5)', 'Created At', 'Updated At', 'Resolved At'
  ];
  const esc = require('../utils/csvCell').csvCell; // formula-safe (BUG-023)
  const csv = [head.join(',')]
    .concat(rows.map(r => Object.values(r).map(esc).join(',')))
    .join('\n');

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition',
    `attachment; filename="meskc-helpdesk-report-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.send('\uFEFF' + csv);
});

router.get('/manage/report.pdf', requirePermission('manage_helpdesk'), (req, res) => {
  const stats = getTicketStats();
  const { whereSql, params } = buildFilteredTicketQuery(req.query || {});
  const rows = db.prepare(`
    SELECT t.ticket_code, t.subject, t.category, t.priority, t.status,
           stu.name AS student_name, COALESCE(s.department,'') AS department,
           COALESCE(asn.name,'Unassigned') AS assigned_to, t.created_at
    FROM support_tickets t
    JOIN users stu ON stu.id = t.student_id
    LEFT JOIN students s ON s.user_id = t.student_id
    LEFT JOIN users asn ON asn.id = t.assigned_to
    ${whereSql}
    ORDER BY t.created_at DESC LIMIT 80
  `).all(...params);

  const pdf = new PdfBuilder();
  pdf.addSectionTitle('MESKC Placement Portal - AI Help Desk Support Report');
  pdf.addParagraph(`Generated: ${new Date().toLocaleString('en-IN')} | Generated by: ${req.user.name}`);
  pdf.y -= 6;

  pdf.addSectionTitle('Summary Statistics');
  pdf.addParagraph(
    `Total Tickets: ${stats.total}   |   Unresolved: ${stats.unresolved} (Open: ${stats.open}, In Progress: ${stats.in_progress}, Pending: ${stats.pending})   |   Resolved/Closed: ${stats.resolved_total}   |   Avg Rating: ${stats.avg_rating || 'N/A'}/5`
  );
  pdf.y -= 6;

  pdf.addSectionTitle('Category Breakdown');
  for (const c of stats.by_category) {
    pdf.addParagraph(`- ${c.category}: ${c.count} total (${c.unresolved} unresolved)`);
  }
  pdf.y -= 6;

  pdf.addSectionTitle(`Ticket Listing (${rows.length} shown)`);
  for (const t of rows) {
    pdf.addParagraph(`${t.ticket_code} [${t.status} | ${t.priority}] ${t.subject} — ${t.student_name} (${t.department || 'N/A'}) · Assigned: ${t.assigned_to}`, { size: 9, leading: 12 });
  }

  const buffer = pdf.build();
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition',
    `attachment; filename="meskc-helpdesk-report-${new Date().toISOString().slice(0, 10)}.pdf"`);
  res.send(buffer);
});

module.exports = router;
