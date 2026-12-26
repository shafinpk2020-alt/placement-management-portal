'use strict';
const express = require('express');
const db = require('../db');
const { requireAuth, requireRole, requirePermission } = require('../middleware/auth');
const { notifyRole, notify } = require('../utils/notify');
const { logActivity } = require('../utils/activity');
const { DEPARTMENTS, PROGRAMMES, COLLEGE } = require('../config');
const { cleanName, cleanText, cleanUrl } = require('../utils/validate');

/* ================= Company / recruiter profile ===================== */
const company = express.Router();

company.get('/me', requireAuth, requireRole('recruiter'), (req, res) => {
  const c = db.prepare('SELECT * FROM companies WHERE owner_id = ?').get(req.user.id);
  const stats = {
    drives: db.prepare('SELECT COUNT(*) c FROM drives WHERE company_id = ?').get(c?.id || 0).c,
    open: db.prepare("SELECT COUNT(*) c FROM drives WHERE company_id = ? AND status = 'open'").get(c?.id || 0).c,
    applicants: db.prepare(`SELECT COUNT(*) c FROM applications a
                            JOIN drives d ON d.id = a.drive_id WHERE d.company_id = ?`).get(c?.id || 0).c,
    hired: db.prepare(`SELECT COUNT(*) c FROM applications a
                       JOIN drives d ON d.id = a.drive_id
                       WHERE d.company_id = ? AND a.status = 'hired'`).get(c?.id || 0).c
  };
  res.json({ company: c, stats });
});

company.put('/me', requireAuth, requireRole('recruiter'), (req, res) => {
  const allowed = ['name', 'website', 'industry', 'hq', 'about', 'contact_person'];
  const body = { ...(req.body || {}) };
  // Names: 2 to 100 characters. Other fields: text with a length cap.
  // The company name is required: clearing it used to fail in the database
  // with a 500 (BUG-025). The contact person may be left blank.
  if (Object.prototype.hasOwnProperty.call(body, 'name')) {
    const c = cleanName(body.name, 'Company name');
    if (c.error) return res.status(400).json({ error: c.error });
    body.name = c.value;
  }
  if (body.contact_person !== undefined && body.contact_person !== '' && body.contact_person !== null) {
    const c = cleanName(body.contact_person, 'Contact person');
    if (c.error) return res.status(400).json({ error: c.error });
    body.contact_person = c.value;
  }
  if (body.website !== undefined) {
    const c = cleanUrl(body.website, 'Website', 200);
    if (c.error) return res.status(400).json({ error: c.error });
    body.website = c.value;
  }
  for (const [k, label, max] of [['industry', 'Industry', 100], ['hq', 'Headquarters', 150], ['about', 'About the company', 3000]]) {
    if (body[k] === undefined) continue;
    const c = cleanText(body[k], label, max);
    if (c.error) return res.status(400).json({ error: c.error });
    body[k] = c.value;
  }
  const sets = [], vals = [];
  for (const k of allowed) {
    if (Object.prototype.hasOwnProperty.call(body, k)) { sets.push(`${k} = ?`); vals.push(body[k] || null); }
  }
  if (!sets.length) return res.status(400).json({ error: 'Nothing to save.' });
  vals.push(req.user.id);
  db.prepare(`UPDATE companies SET ${sets.join(', ')} WHERE owner_id = ?`).run(...vals);

  if (body.contact_person) {
    db.prepare('UPDATE users SET name = ? WHERE id = ?').run(body.contact_person, req.user.id);
  }
  res.json({ company: db.prepare('SELECT * FROM companies WHERE owner_id = ?').get(req.user.id), message: 'Company profile saved.' });
});

/* ================= Notifications =================================== */
const notifications = express.Router();

notifications.get('/', requireAuth, (req, res) => {
  if (req.user.role === 'student') {
    const dueSoon = db.prepare(`
      SELECT a.id, a.title, a.end_at
      FROM assessments a
      WHERE a.status = 'published' AND a.is_available = 1
        AND a.end_at IS NOT NULL
        AND datetime(a.end_at) > datetime('now')
        AND datetime(a.end_at) <= datetime('now', '+48 hours')
        AND NOT EXISTS (
          SELECT 1 FROM assessment_results r
          WHERE r.assessment_id = a.id AND r.student_id = ?
        )
    `).all(req.user.id);

    for (const a of dueSoon) {
      const title = `Deadline approaching: ${a.title}`;
      const exists = db.prepare(
        'SELECT id FROM notifications WHERE user_id = ? AND title = ? LIMIT 1'
      ).get(req.user.id, title);
      if (!exists) {
        notify(req.user.id, title, `Complete this assessment before ${a.end_at}.`, `#/assessments/${a.id}`);
      }
    }
  }

  const rows = db.prepare(
    'SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 100'
  ).all(req.user.id);
  const unread = rows.filter(r => !r.is_read).length;
  res.json({ notifications: rows, unread });
});

notifications.patch('/:id/read', requireAuth, (req, res) => {
  const info = db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
  if (!info.changes) return res.status(404).json({ error: 'Notification not found.' }); // BUG-028
  res.json({ message: 'Marked as read.' });
});

notifications.post('/read-all', requireAuth, (req, res) => {
  const info = db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0').run(req.user.id);
  res.json({ message: `${info.changes} marked as read.` });
});

/* ================= Announcements =================================== */
const announcements = express.Router();

announcements.get('/', requireAuth, (req, res) => {
  const { category } = req.query;
  const where = category ? 'WHERE a.category = ?' : '';
  const rows = db.prepare(`
    SELECT a.*, u.name AS author, u.role AS author_role FROM announcements a
    LEFT JOIN users u ON u.id = a.author_id
    ${where}
    ORDER BY a.pinned DESC, a.created_at DESC LIMIT 50`).all(...(category ? [category] : []));
  res.json({ announcements: rows });
});

announcements.post('/', requireAuth, requirePermission('manage_announcements'), (req, res) => {
  const { title, body, pinned, notify_students, category } = req.body || {};
  const titleCheck = cleanText(title, 'Title', 200);
  if (titleCheck.error) return res.status(400).json({ error: titleCheck.error });
  if (!titleCheck.value) return res.status(400).json({ error: 'Give the announcement a title.' });
  const bodyCheck = cleanText(body, 'Announcement text', 5000);
  if (bodyCheck.error) return res.status(400).json({ error: bodyCheck.error });
  const cleanTitle = titleCheck.value;
  const cleanBody = bodyCheck.value || null;
  const cat = category === 'career' || req.user.role === 'officer' ? 'career' : 'placement';

  const info = db.prepare('INSERT INTO announcements (author_id, title, body, pinned, category) VALUES (?,?,?,?,?)')
    .run(req.user.id, cleanTitle, cleanBody, pinned ? 1 : 0, cat);

  logActivity(req.user, 'create_announcement', 'announcement', info.lastInsertRowid,
    `Posted ${cat} announcement: ${cleanTitle}`);

  if (notify_students !== false) {
    const link = cat === 'career' ? '#/career' : '#/announcements';
    notifyRole('student', cleanTitle, cleanBody || 'Open the portal for details.', link);
  }
  res.status(201).json({ id: info.lastInsertRowid, message: 'Announcement posted.' });
});

announcements.put('/:id', requireAuth, requirePermission('manage_announcements'), (req, res) => {
  const existing = db.prepare('SELECT * FROM announcements WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Announcement not found.' });
  if (req.user.role === 'officer' && existing.category !== 'career' && existing.author_id !== req.user.id) {
    return res.status(403).json({ error: 'Officers can only edit career announcements.' });
  }
  const { title, body, pinned, notify_students } = req.body || {};
  const titleCheck = cleanText(title, 'Title', 200);
  if (titleCheck.error) return res.status(400).json({ error: titleCheck.error });
  if (!titleCheck.value) return res.status(400).json({ error: 'Give the announcement a title.' });
  const bodyCheck = cleanText(body, 'Announcement text', 5000);
  if (bodyCheck.error) return res.status(400).json({ error: bodyCheck.error });
  const cleanTitle = titleCheck.value;
  const cleanBody = bodyCheck.value || null;

  db.prepare('UPDATE announcements SET title = ?, body = ?, pinned = ? WHERE id = ?')
    .run(cleanTitle, cleanBody, pinned ? 1 : 0, existing.id);

  logActivity(req.user, 'update_announcement', 'announcement', existing.id,
    `Updated announcement: ${cleanTitle}`);

  if (notify_students) {
    notifyRole('student', `Updated: ${cleanTitle}`, cleanBody || 'Career guidance instructions were updated.', '#/career');
  }
  res.json({ message: 'Announcement updated.' });
});

announcements.delete('/:id', requireAuth, requirePermission('manage_announcements'), (req, res) => {
  const existing = db.prepare('SELECT * FROM announcements WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Announcement not found.' });
  if (req.user.role === 'officer' && existing.category !== 'career' && existing.author_id !== req.user.id) {
    return res.status(403).json({ error: 'Officers can only remove career announcements.' });
  }
  db.prepare('DELETE FROM announcements WHERE id = ?').run(req.params.id);
  logActivity(req.user, 'delete_announcement', 'announcement', existing.id,
    `Deleted announcement: ${existing.title}`);
  res.json({ message: 'Announcement removed.' });
});

/* ================= Reference data ================================== */
const meta = express.Router();
meta.get('/', (_req, res) => {
  const batches = [];
  const y = new Date().getFullYear();
  for (let i = y + 4; i >= y - 4; i--) batches.push(String(i));
  // The demo sign-in shortcuts appear only in development, and can be turned
  // off there too with SHOW_DEMO_LOGINS=0 (BUG-029).
  const demoLogins = process.env.NODE_ENV !== 'production' && process.env.SHOW_DEMO_LOGINS !== '0';
  res.json({ departments: DEPARTMENTS, programmes: PROGRAMMES, batches, college: COLLEGE, demo_logins: demoLogins });
});

module.exports = { company, notifications, announcements, meta };
