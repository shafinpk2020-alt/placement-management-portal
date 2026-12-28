'use strict';
const express = require('express');
const db = require('../db');
const { requireAuth, requireRole, requirePermission } = require('../middleware/auth');
const { checkBody } = require('../utils/validate');
const { notify, notifyRole } = require('../utils/notify');
const { logActivity } = require('../utils/activity');
const { buildAssessmentReportPdf, buildXlsx } = require('../utils/export');
const { readPage, paging } = require('../utils/paginate');

const router = express.Router();
router.use(requireAuth);

const isStaff = (u) => u && (u.role === 'admin' || u.role === 'officer');

function slugify(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function parseJson(raw, fallback) {
  try { return JSON.parse(raw); } catch { return fallback; }
}

function parseSqliteUtc(ts) {
  if (!ts) return null;
  const iso = ts.includes('T') ? ts : ts.replace(' ', 'T') + (ts.endsWith('Z') ? '' : 'Z');
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatUtc(d) {
  return d.toISOString().replace('T', ' ').slice(0, 19);
}

function recalculateAssessmentMarks(assessmentId) {
  const row = db.prepare(`
    SELECT COALESCE(SUM(COALESCE(aq.marks, q.marks)), 0) AS total
    FROM assessment_questions aq
    JOIN questions q ON q.id = aq.question_id
    WHERE aq.assessment_id = ?
  `).get(assessmentId);
  const total = Number((row?.total || 0).toFixed(2));
  db.prepare("UPDATE assessments SET total_marks = ?, updated_at = datetime('now') WHERE id = ?")
    .run(total, assessmentId);
  return total;
}

function evaluateAttempt(attemptId, statusOnFinish = 'submitted') {
  const existingResult = db.prepare('SELECT * FROM assessment_results WHERE attempt_id = ?').get(attemptId);
  if (existingResult) return existingResult;

  const attempt = db.prepare('SELECT * FROM assessment_attempts WHERE id = ?').get(attemptId);
  if (!attempt) return null;
  const assessment = db.prepare('SELECT * FROM assessments WHERE id = ?').get(attempt.assessment_id);
  if (!assessment) return null;

  const qOrder = parseJson(attempt.question_order_json, []);
  const aqRows = db.prepare(`
    SELECT aq.question_id, COALESCE(aq.marks, q.marks) AS marks
    FROM assessment_questions aq
    JOIN questions q ON q.id = aq.question_id
    WHERE aq.assessment_id = ?
  `).all(assessment.id);

  const marksByQ = Object.fromEntries(aqRows.map(r => [r.question_id, Number(r.marks || 1)]));
  const questionIds = qOrder.length ? qOrder : aqRows.map(r => r.question_id);

  const correctOpts = db.prepare(`
    SELECT o.question_id, o.id AS option_id
    FROM question_options o
    WHERE o.is_correct = 1 AND o.question_id IN (${questionIds.length ? questionIds.map(() => '?').join(',') : '0'})
  `).all(...questionIds);

  const correctByQ = new Map();
  for (const c of correctOpts) {
    if (!correctByQ.has(c.question_id)) correctByQ.set(c.question_id, new Set());
    correctByQ.get(c.question_id).add(c.option_id);
  }

  const savedAnswers = db.prepare('SELECT * FROM student_answers WHERE attempt_id = ?').all(attemptId);
  const ansByQ = Object.fromEntries(savedAnswers.map(a => [a.question_id, a]));

  let totalMarks = 0;
  let obtainedRaw = 0;
  let negativeDeducted = 0;
  let answeredCount = 0;
  let correctCount = 0;
  let wrongCount = 0;
  let unansweredCount = 0;
  const negPenalty = Number(assessment.negative_marking || 0);

  const updateAnswer = db.prepare(`
    UPDATE student_answers SET is_correct = ?, marks_awarded = ? WHERE attempt_id = ? AND question_id = ?
  `);
  const insertBlank = db.prepare(`
    INSERT OR IGNORE INTO student_answers (attempt_id, question_id, selected_option_id, is_marked_review, is_correct, marks_awarded)
    VALUES (?, ?, NULL, 0, 0, 0)
  `);

  const result = db.transaction(() => {
    for (const qid of questionIds) {
      const qMarks = marksByQ[qid] ?? 1;
      totalMarks += qMarks;
      const ans = ansByQ[qid];
      if (!ans || !ans.selected_option_id) {
        unansweredCount++;
        if (ans) updateAnswer.run(0, 0, attemptId, qid);
        else insertBlank.run(attemptId, qid);
        continue;
      }

      answeredCount++;
      const validSet = correctByQ.get(qid);
      const isOk = validSet && validSet.has(ans.selected_option_id) ? 1 : 0;
      if (isOk) {
        correctCount++;
        obtainedRaw += qMarks;
        updateAnswer.run(1, qMarks, attemptId, qid);
      } else {
        wrongCount++;
        negativeDeducted += negPenalty;
        obtainedRaw -= negPenalty;
        updateAnswer.run(0, negPenalty ? -negPenalty : 0, attemptId, qid);
      }
    }

    const obtainedMarks = Number(Math.max(0, obtainedRaw).toFixed(2));
    const totalFinal = Number((totalMarks || assessment.total_marks || 0).toFixed(2));
    const percentage = totalFinal > 0 ? Number(((obtainedMarks / totalFinal) * 100).toFixed(2)) : 0;
    const passed = obtainedMarks >= Number(assessment.passing_marks || 0) ? 1 : 0;

    const startedMs = parseSqliteUtc(attempt.started_at)?.getTime() || Date.now();
    const endedMs = Math.min(Date.now(), parseSqliteUtc(attempt.expires_at)?.getTime() || Date.now());
    const timeTakenSeconds = Math.max(0, Math.round((endedMs - startedMs) / 1000));

    db.prepare(`
      UPDATE assessment_attempts
      SET status = ?, submitted_at = datetime('now')
      WHERE id = ?
    `).run(statusOnFinish, attemptId);

    const info = db.prepare(`
      INSERT INTO assessment_results (
        attempt_id, assessment_id, student_id, total_questions, answered_count,
        correct_count, wrong_count, unanswered_count, total_marks, obtained_marks,
        negative_deducted, percentage, passed, time_taken_seconds
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      attemptId, assessment.id, attempt.student_id, questionIds.length, answeredCount,
      correctCount, wrongCount, unansweredCount, totalFinal, obtainedMarks,
      Number(negativeDeducted.toFixed(2)), percentage, passed, timeTakenSeconds
    );

    return db.prepare('SELECT * FROM assessment_results WHERE id = ?').get(info.lastInsertRowid);
  })();

  notify(
    attempt.student_id,
    `Result available: ${assessment.title}`,
    `You scored ${result.obtained_marks}/${result.total_marks} (${result.percentage}%) — ${result.passed ? 'Passed' : 'Needs improvement'}.`,
    `#/assessments/results/${result.id}`
  );

  return result;
}

function checkAvailabilityWindow(a) {
  const now = Date.now();
  if (a.status !== 'published' || !a.is_available) {
    return { open: false, state: a.status, reason: 'Assessment is not currently published.' };
  }
  if (a.start_at) {
    const start = new Date(a.start_at.replace(' ', 'T')).getTime();
    if (!Number.isNaN(start) && now < start) {
      return { open: false, state: 'upcoming', reason: `Opens on ${a.start_at}.` };
    }
  }
  if (a.end_at) {
    const end = new Date(a.end_at.replace(' ', 'T')).getTime();
    if (!Number.isNaN(end) && now > end) {
      return { open: false, state: 'expired', reason: `Assessment deadline passed on ${a.end_at}.` };
    }
  }
  return { open: true, state: 'open', reason: null };
}

/* ==========================================================================
   Assessment Categories
   ========================================================================== */
router.get('/categories', (req, res) => {
  const where = isStaff(req.user) ? '' : 'WHERE c.is_active = 1';
  const categories = db.prepare(`
    SELECT c.*,
      (SELECT COUNT(*) FROM assessments a WHERE a.category_id = c.id ${isStaff(req.user) ? '' : "AND a.status = 'published' AND a.is_available = 1"}) AS assessment_count,
      (SELECT COUNT(*) FROM questions q WHERE q.category_id = c.id AND q.is_active = 1) AS question_count
    FROM assessment_categories c
    ${where}
    ORDER BY c.name ASC
  `).all();
  res.json({ categories });
});

const categoryBody = checkBody({ text: ['name', 'description', 'icon'] });

router.post('/categories', requirePermission('manage_assessments'), categoryBody, (req, res) => {
  const { name, description, icon } = req.body || {};
  if (!name || !String(name).trim()) return res.status(400).json({ error: 'Category name is required.' });
  const clean = name.trim();
  const clash = db.prepare('SELECT id FROM assessment_categories WHERE name = ?').get(clean);
  if (clash) return res.status(409).json({ error: 'That assessment category already exists.' });

  const info = db.prepare(`
    INSERT INTO assessment_categories (name, slug, description, icon, is_active, created_by)
    VALUES (?, ?, ?, ?, 1, ?)
  `).run(clean, `${slugify(clean)}-${Date.now().toString(36).slice(-3)}`, description || null, icon || '📝', req.user.id);

  logActivity(req.user, 'create_assessment_category', 'assessment_category', info.lastInsertRowid,
    `Added assessment category "${clean}"`);

  res.status(201).json({
    id: info.lastInsertRowid,
    category: db.prepare('SELECT * FROM assessment_categories WHERE id = ?').get(info.lastInsertRowid),
    message: 'Category added.'
  });
});

router.put('/categories/:id', requirePermission('manage_assessments'), categoryBody, (req, res) => {
  const existing = db.prepare('SELECT * FROM assessment_categories WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Category not found.' });
  const { name, description, icon, is_active } = req.body || {};
  const nextName = (name && name.trim()) || existing.name;
  if (db.prepare('SELECT id FROM assessment_categories WHERE name = ? AND id != ?').get(nextName, existing.id)) {
    return res.status(409).json({ error: 'That assessment category already exists.' });
  }
  db.prepare('UPDATE assessment_categories SET name = ?, description = ?, icon = ?, is_active = ? WHERE id = ?')
    .run(nextName, description !== undefined ? description : existing.description, icon || existing.icon,
      is_active !== undefined ? (is_active ? 1 : 0) : existing.is_active, existing.id);
  res.json({ message: 'Category updated.' });
});

router.delete('/categories/:id', requirePermission('manage_assessments'), (req, res) => {
  const existing = db.prepare('SELECT * FROM assessment_categories WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Category not found.' });
  const used = db.prepare('SELECT COUNT(*) c FROM assessments WHERE category_id = ?').get(existing.id).c
    + db.prepare('SELECT COUNT(*) c FROM questions WHERE category_id = ? AND is_active = 1').get(existing.id).c;
  if (used > 0) {
    db.prepare('UPDATE assessment_categories SET is_active = 0 WHERE id = ?').run(existing.id);
    return res.json({ message: 'Category is used by existing items and has been archived.' });
  }
  db.prepare('DELETE FROM assessment_categories WHERE id = ?').run(existing.id);
  res.json({ message: 'Category deleted.' });
});

/* ==========================================================================
   Question Bank Management (Officer & Admin)
   ========================================================================== */
router.get('/questions', requireRole('officer', 'admin'), (req, res) => {
  const { category_id, subject, difficulty, q } = req.query;
  const p = readPage(req.query);
  const where = ['q.is_active = 1'];
  const params = [];

  if (category_id) { where.push('q.category_id = ?'); params.push(Number(category_id)); }
  if (subject)     { where.push('q.subject = ?');     params.push(subject); }
  if (difficulty)  { where.push('q.difficulty = ?');  params.push(difficulty); }
  if (q) {
    where.push('(q.question_text LIKE ? OR q.subject LIKE ? OR q.explanation LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like);
  }

  const cut = p
    ? paging(p, db.prepare(`SELECT COUNT(*) c FROM questions q JOIN assessment_categories c ON c.id = q.category_id WHERE ${where.join(' AND ')}`).get(...params).c)
    : { limit: 500, offset: 0 };
  const rows = db.prepare(`
    SELECT q.*, c.name AS category_name
    FROM questions q
    JOIN assessment_categories c ON c.id = q.category_id
    WHERE ${where.join(' AND ')}
    ORDER BY q.created_at DESC, q.id DESC
    LIMIT ? OFFSET ?
  `).all(...params, cut.limit, cut.offset);

  const ids = rows.map(r => r.id);
  const optMap = new Map();
  if (ids.length) {
    const opts = db.prepare(`
      SELECT * FROM question_options WHERE question_id IN (${ids.map(() => '?').join(',')})
      ORDER BY sort_order ASC, id ASC
    `).all(...ids);
    for (const o of opts) {
      if (!optMap.has(o.question_id)) optMap.set(o.question_id, []);
      optMap.get(o.question_id).push(o);
    }
  }

  const questions = rows.map(r => ({ ...r, options: optMap.get(r.id) || [] }));
  const subjects = db.prepare('SELECT DISTINCT subject FROM questions WHERE is_active = 1 ORDER BY subject ASC').all().map(s => s.subject);
  res.json({ questions, subjects, paging: cut.info });
});

function saveQuestionWithOptions({ category_id, subject, difficulty, question_text, marks, explanation, options }, userId, existingId = null) {
  if (!question_text || !String(question_text).trim()) {
    throw Object.assign(new Error('Question text is required.'), { status: 400 });
  }
  const cleanOpts = (Array.isArray(options) ? options : [])
    .map((o, idx) => ({
      option_text: String(o?.option_text ?? o?.text ?? '').trim(),
      is_correct: o?.is_correct ? 1 : 0,
      sort_order: idx
    }))
    .filter(o => o.option_text.length > 0);

  if (cleanOpts.length < 4) {
    throw Object.assign(new Error('Provide at least 4 answer options.'), { status: 400 });
  }
  if (!cleanOpts.some(o => o.is_correct === 1)) {
    throw Object.assign(new Error('Mark at least one option as the correct answer.'), { status: 400 });
  }

  const catId = Number(category_id);
  if (!db.prepare('SELECT id FROM assessment_categories WHERE id = ?').get(catId)) {
    throw Object.assign(new Error('Choose a valid assessment category.'), { status: 400 });
  }

  const diff = ['Easy', 'Medium', 'Hard'].includes(difficulty) ? difficulty : 'Medium';
  const qMarks = Math.max(0.5, Number(marks || 1));

  return db.transaction(() => {
    let qid = existingId;
    if (qid) {
      db.prepare(`
        UPDATE questions SET
          category_id = ?, subject = ?, difficulty = ?, question_text = ?,
          marks = ?, explanation = ?, updated_by = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(catId, (subject || 'General').trim(), diff, question_text.trim(), qMarks, explanation || null, userId, qid);
      db.prepare('DELETE FROM question_options WHERE question_id = ?').run(qid);
    } else {
      qid = db.prepare(`
        INSERT INTO questions (category_id, subject, difficulty, question_text, marks, explanation, is_active, created_by, updated_by)
        VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
      `).run(catId, (subject || 'General').trim(), diff, question_text.trim(), qMarks, explanation || null, userId, userId).lastInsertRowid;
    }

    const addOpt = db.prepare('INSERT INTO question_options (question_id, option_text, is_correct, sort_order) VALUES (?, ?, ?, ?)');
    cleanOpts.forEach(o => addOpt.run(qid, o.option_text, o.is_correct, o.sort_order));

    if (existingId) {
      const linkedAssessments = db.prepare('SELECT DISTINCT assessment_id FROM assessment_questions WHERE question_id = ?').all(qid);
      for (const row of linkedAssessments) recalculateAssessmentMarks(row.assessment_id);
    }

    return qid;
  })();
}

router.post('/questions', requirePermission('manage_question_bank'), (req, res) => {
  try {
    const qid = saveQuestionWithOptions(req.body || {}, req.user.id);
    if (req.body?.assessment_id) {
      const aid = Number(req.body.assessment_id);
      const assess = db.prepare('SELECT id FROM assessments WHERE id = ?').get(aid);
      if (assess) {
        const order = db.prepare('SELECT COALESCE(MAX(sort_order), -1) + 1 AS nxt FROM assessment_questions WHERE assessment_id = ?').get(aid).nxt;
        db.prepare('INSERT OR IGNORE INTO assessment_questions (assessment_id, question_id, marks, sort_order) VALUES (?, ?, ?, ?)')
          .run(aid, qid, Number(req.body.marks || 1), order);
        recalculateAssessmentMarks(aid);
      }
    }
    logActivity(req.user, 'create_question', 'question', qid, `Added question #${qid} to Question Bank`);
    const question = db.prepare('SELECT * FROM questions WHERE id = ?').get(qid);
    const options = db.prepare('SELECT * FROM question_options WHERE question_id = ? ORDER BY sort_order ASC').all(qid);
    res.status(201).json({ id: qid, question: { ...question, options }, message: 'Question saved.' });
  } catch (e) {
    res.status(e.status || 400).json({ error: e.message });
  }
});

router.put('/questions/:id', requirePermission('manage_question_bank'), (req, res) => {
  const existing = db.prepare('SELECT * FROM questions WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Question not found.' });
  try {
    const qid = saveQuestionWithOptions({ ...existing, ...(req.body || {}) }, req.user.id, existing.id);
    logActivity(req.user, 'update_question', 'question', qid, `Updated question #${qid}`);
    const question = db.prepare('SELECT * FROM questions WHERE id = ?').get(qid);
    const options = db.prepare('SELECT * FROM question_options WHERE question_id = ? ORDER BY sort_order ASC').all(qid);
    res.json({ question: { ...question, options }, message: 'Question updated.' });
  } catch (e) {
    res.status(e.status || 400).json({ error: e.message });
  }
});

router.delete('/questions/:id', requirePermission('manage_question_bank'), (req, res) => {
  const existing = db.prepare('SELECT * FROM questions WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Question not found.' });

  const linked = db.prepare('SELECT DISTINCT assessment_id FROM assessment_questions WHERE question_id = ?').all(existing.id);
  const hasHistory = db.prepare('SELECT COUNT(*) c FROM student_answers WHERE question_id = ?').get(existing.id).c > 0;

  db.transaction(() => {
    db.prepare('DELETE FROM assessment_questions WHERE question_id = ?').run(existing.id);
    if (hasHistory) {
      db.prepare('UPDATE questions SET is_active = 0 WHERE id = ?').run(existing.id);
    } else {
      db.prepare('DELETE FROM questions WHERE id = ?').run(existing.id);
    }
    for (const row of linked) recalculateAssessmentMarks(row.assessment_id);
  })();

  logActivity(req.user, 'delete_question', 'question', existing.id, `Removed question #${existing.id} from Question Bank`);
  res.json({ message: 'Question deleted.' });
});

/* ==========================================================================
   Student History & Reports Overview (placed before /:id)
   ========================================================================== */
router.get('/my-history', requireRole('student'), (req, res) => {
  // Auto-finalize any expired in-progress attempts first so history is accurate.
  const openAttempts = db.prepare(
    "SELECT id, expires_at FROM assessment_attempts WHERE student_id = ? AND status = 'in_progress'"
  ).all(req.user.id);
  for (const att of openAttempts) {
    const exp = parseSqliteUtc(att.expires_at);
    if (exp && exp.getTime() <= Date.now()) {
      evaluateAttempt(att.id, 'timed_out');
    }
  }

  const results = db.prepare(`
    SELECT r.*, a.title AS assessment_title, a.passing_marks, a.show_answers_after,
           c.name AS category_name, att.attempt_number, att.started_at, att.submitted_at
    FROM assessment_results r
    JOIN assessments a ON a.id = r.assessment_id
    JOIN assessment_categories c ON c.id = a.category_id
    JOIN assessment_attempts att ON att.id = r.attempt_id
    WHERE r.student_id = ?
    ORDER BY r.evaluated_at DESC, r.id DESC
  `).all(req.user.id);

  const summary = {
    attempts: results.length,
    passed: results.filter(r => r.passed === 1).length,
    average_percentage: results.length
      ? Number((results.reduce((s, r) => s + r.percentage, 0) / results.length).toFixed(1))
      : 0,
    best_percentage: results.length ? Math.max(...results.map(r => r.percentage)) : 0
  };

  res.json({ results, summary });
});

router.get('/reports/overview', requirePermission('view_reports'), (_req, res) => {
  const assessments = db.prepare(`
    SELECT a.id, a.title, a.status, a.total_marks, a.passing_marks, c.name AS category_name,
           COUNT(r.id) AS attempt_count,
           COUNT(DISTINCT r.student_id) AS unique_students,
           ROUND(COALESCE(AVG(r.obtained_marks), 0), 2) AS avg_marks,
           ROUND(COALESCE(MAX(r.obtained_marks), 0), 2) AS highest_marks,
           ROUND(COALESCE(AVG(r.percentage), 0), 1) AS avg_percentage,
           ROUND(COALESCE(100.0 * SUM(CASE WHEN r.passed = 1 THEN 1 ELSE 0 END) / NULLIF(COUNT(r.id), 0), 0), 1) AS pass_percentage
    FROM assessments a
    JOIN assessment_categories c ON c.id = a.category_id
    LEFT JOIN assessment_results r ON r.assessment_id = a.id
    GROUP BY a.id
    ORDER BY a.created_at DESC
  `).all();

  const subjectPerformance = db.prepare(`
    SELECT q.subject, c.name AS category_name,
           COUNT(sa.id) AS total_responses,
           SUM(CASE WHEN sa.is_correct = 1 THEN 1 ELSE 0 END) AS correct_responses,
           ROUND(100.0 * SUM(CASE WHEN sa.is_correct = 1 THEN 1 ELSE 0 END) / NULLIF(COUNT(sa.id), 0), 1) AS accuracy_pct
    FROM student_answers sa
    JOIN assessment_attempts att ON att.id = sa.attempt_id AND att.status IN ('submitted','timed_out')
    JOIN questions q ON q.id = sa.question_id
    JOIN assessment_categories c ON c.id = q.category_id
    GROUP BY q.subject, c.name
    ORDER BY total_responses DESC
    LIMIT 20
  `).all();

  res.json({ assessments, subject_performance: subjectPerformance });
});

/* ==========================================================================
   Assessments CRUD & Listing
   ========================================================================== */
router.get('/', (req, res) => {
  const { category_id, status, q } = req.query;
  const where = [];
  const params = [];

  if (!isStaff(req.user)) {
    where.push("a.status = 'published' AND a.is_available = 1");
  } else if (status) {
    where.push('a.status = ?');
    params.push(status);
  }

  if (category_id) { where.push('a.category_id = ?'); params.push(Number(category_id)); }
  if (q) {
    where.push('(a.title LIKE ? OR a.description LIKE ? OR c.name LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like);
  }

  const rows = db.prepare(`
    SELECT a.*, c.name AS category_name, c.icon AS category_icon,
           (SELECT COUNT(*) FROM assessment_questions aq WHERE aq.assessment_id = a.id) AS question_count,
           (SELECT COUNT(*) FROM assessment_results r WHERE r.assessment_id = a.id) AS attempt_count,
           (SELECT ROUND(AVG(r.percentage), 1) FROM assessment_results r WHERE r.assessment_id = a.id) AS avg_percentage
    FROM assessments a
    JOIN assessment_categories c ON c.id = a.category_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY a.created_at DESC, a.id DESC
    LIMIT 200
  `).all(...params);

  if (req.user.role === 'student') {
    const myAttempts = db.prepare('SELECT id, assessment_id, status, expires_at FROM assessment_attempts WHERE student_id = ?').all(req.user.id);
    const myResults = db.prepare('SELECT id, assessment_id, obtained_marks, total_marks, percentage, passed, evaluated_at FROM assessment_results WHERE student_id = ? ORDER BY percentage DESC').all(req.user.id);

    const enriched = rows.map(a => {
      const atts = myAttempts.filter(x => x.assessment_id === a.id);
      const resList = myResults.filter(x => x.assessment_id === a.id);
      const inProg = atts.find(x => x.status === 'in_progress' && (parseSqliteUtc(x.expires_at)?.getTime() || 0) > Date.now());
      return {
        ...a,
        availability: checkAvailabilityWindow(a),
        my_attempts_count: atts.length,
        in_progress_attempt_id: inProg ? inProg.id : null,
        my_best_result: resList[0] || null
      };
    });
    return res.json({ assessments: enriched });
  }

  res.json({ assessments: rows });
});

router.get('/:id', (req, res) => {
  const a = db.prepare(`
    SELECT a.*, c.name AS category_name, c.icon AS category_icon
    FROM assessments a
    JOIN assessment_categories c ON c.id = a.category_id
    WHERE a.id = ?
  `).get(req.params.id);

  if (!a) return res.status(404).json({ error: 'Assessment not found.' });

  if (!isStaff(req.user)) {
    if (a.status !== 'published' || !a.is_available) {
      return res.status(403).json({ error: 'This assessment is not currently available.' });
    }
    const qCount = db.prepare('SELECT COUNT(*) c FROM assessment_questions WHERE assessment_id = ?').get(a.id).c;
    const myAttempts = db.prepare(`
      SELECT att.id, att.attempt_number, att.status, att.started_at, att.expires_at, att.submitted_at,
             r.id AS result_id, r.obtained_marks, r.total_marks, r.percentage, r.passed
      FROM assessment_attempts att
      LEFT JOIN assessment_results r ON r.attempt_id = att.id
      WHERE att.assessment_id = ? AND att.student_id = ?
      ORDER BY att.attempt_number DESC
    `).all(a.id, req.user.id);

    // NEVER return questions or answer keys before an attempt starts!
    return res.json({
      assessment: { ...a, question_count: qCount, availability: checkAvailabilityWindow(a) },
      my_attempts: myAttempts
    });
  }

  // Staff view includes attached questions and full answer keys
  const qRows = db.prepare(`
    SELECT aq.id AS link_id, aq.marks AS assigned_marks, aq.sort_order,
           q.*, cat.name AS category_name
    FROM assessment_questions aq
    JOIN questions q ON q.id = aq.question_id
    JOIN assessment_categories cat ON cat.id = q.category_id
    WHERE aq.assessment_id = ?
    ORDER BY aq.sort_order ASC, aq.id ASC
  `).all(a.id);

  const qIds = qRows.map(q => q.id);
  const optMap = new Map();
  if (qIds.length) {
    const opts = db.prepare(`
      SELECT * FROM question_options WHERE question_id IN (${qIds.map(() => '?').join(',')})
      ORDER BY sort_order ASC, id ASC
    `).all(...qIds);
    for (const o of opts) {
      if (!optMap.has(o.question_id)) optMap.set(o.question_id, []);
      optMap.get(o.question_id).push(o);
    }
  }

  const questions = qRows.map(q => ({ ...q, effective_marks: q.assigned_marks ?? q.marks, options: optMap.get(q.id) || [] }));
  res.json({ assessment: a, questions });
});

const assessmentBody = checkBody({
  text: ['title', 'description', 'instructions', 'start_at', 'end_at'],
  numbers: ['category_id', 'duration_minutes', 'passing_marks', 'negative_marking', 'max_attempts']
});

router.post('/', requirePermission('manage_assessments'), assessmentBody, (req, res) => {
  const b = req.body || {};
  if (!b.title || !String(b.title).trim()) return res.status(400).json({ error: 'Assessment title is required.' });
  const catId = Number(b.category_id);
  if (!db.prepare('SELECT id FROM assessment_categories WHERE id = ?').get(catId)) {
    return res.status(400).json({ error: 'Choose a valid assessment category.' });
  }
  const duration = Math.max(1, Number(b.duration_minutes || 30));
  const passing = Math.max(0, Number(b.passing_marks || 0));
  const neg = Math.max(0, Number(b.negative_marking || 0));
  const maxAttempts = Math.max(1, Number(b.max_attempts || 1));
  const status = ['draft', 'published', 'closed'].includes(b.status) ? b.status : 'draft';
  const isAvailable = b.is_available === false ? 0 : 1;

  if (b.start_at && b.end_at && new Date(b.end_at) <= new Date(b.start_at)) {
    return res.status(400).json({ error: 'End date must be after start date.' });
  }

  const id = db.transaction(() => {
    const info = db.prepare(`
      INSERT INTO assessments (
        category_id, title, description, instructions, duration_minutes,
        total_marks, passing_marks, negative_marking, randomize_questions,
        randomize_options, show_answers_after, max_attempts, start_at, end_at,
        status, is_available, created_by, updated_by
      ) VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      catId, b.title.trim(), b.description || null, b.instructions || null,
      duration, passing, neg,
      b.randomize_questions ? 1 : 0,
      b.randomize_options ? 1 : 0,
      b.show_answers_after === false ? 0 : 1,
      maxAttempts,
      b.start_at || null, b.end_at || null,
      status, isAvailable, req.user.id, req.user.id
    );
    const aid = info.lastInsertRowid;

    if (Array.isArray(b.question_ids) && b.question_ids.length) {
      const addAQ = db.prepare('INSERT OR IGNORE INTO assessment_questions (assessment_id, question_id, marks, sort_order) VALUES (?, ?, ?, ?)');
      b.question_ids.forEach((qid, idx) => {
        const q = db.prepare('SELECT id, marks FROM questions WHERE id = ? AND is_active = 1').get(Number(qid));
        if (q) addAQ.run(aid, q.id, q.marks, idx);
      });
      recalculateAssessmentMarks(aid);
    }
    return aid;
  })();

  logActivity(req.user, 'create_assessment', 'assessment', id, `Created assessment "${b.title.trim()}" (${status})`);

  if (status === 'published' && isAvailable === 1) {
    notifyRole('student', `New Assessment: ${b.title.trim()}`,
      `Duration: ${duration} mins${b.end_at ? ` · Deadline: ${b.end_at}` : ''}. Open Online Assessments to participate.`, '#/assessments');
  }

  res.status(201).json({ id, assessment: db.prepare('SELECT * FROM assessments WHERE id = ?').get(id), message: 'Assessment created.' });
});

router.put('/:id', requirePermission('manage_assessments'), assessmentBody, (req, res) => {
  const existing = db.prepare('SELECT * FROM assessments WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Assessment not found.' });
  const b = req.body || {};
  if (b.category_id && !db.prepare('SELECT id FROM assessment_categories WHERE id = ?').get(Number(b.category_id))) {
    return res.status(400).json({ error: 'Choose a valid category.' });
  }

  const startAt = b.start_at !== undefined ? (b.start_at || null) : existing.start_at;
  const endAt = b.end_at !== undefined ? (b.end_at || null) : existing.end_at;
  if (startAt && endAt && new Date(endAt) <= new Date(startAt)) {
    return res.status(400).json({ error: 'End date must be after start date.' });
  }

  const nextStatus = ['draft', 'published', 'closed'].includes(b.status) ? b.status : existing.status;
  const nextAvail = b.is_available !== undefined ? (b.is_available ? 1 : 0) : existing.is_available;

  db.prepare(`
    UPDATE assessments SET
      category_id = ?, title = ?, description = ?, instructions = ?, duration_minutes = ?,
      passing_marks = ?, negative_marking = ?, randomize_questions = ?, randomize_options = ?,
      show_answers_after = ?, max_attempts = ?, start_at = ?, end_at = ?,
      status = ?, is_available = ?, updated_by = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(
    Number(b.category_id || existing.category_id),
    b.title ? String(b.title).trim() : existing.title,
    b.description !== undefined ? b.description : existing.description,
    b.instructions !== undefined ? b.instructions : existing.instructions,
    Math.max(1, Number(b.duration_minutes || existing.duration_minutes)),
    Math.max(0, Number(b.passing_marks ?? existing.passing_marks)),
    Math.max(0, Number(b.negative_marking ?? existing.negative_marking)),
    b.randomize_questions !== undefined ? (b.randomize_questions ? 1 : 0) : existing.randomize_questions,
    b.randomize_options !== undefined ? (b.randomize_options ? 1 : 0) : existing.randomize_options,
    b.show_answers_after !== undefined ? (b.show_answers_after ? 1 : 0) : existing.show_answers_after,
    Math.max(1, Number(b.max_attempts || existing.max_attempts)),
    startAt, endAt, nextStatus, nextAvail, req.user.id, existing.id
  );

  logActivity(req.user, 'update_assessment', 'assessment', existing.id, `Updated assessment "${b.title || existing.title}"`);
  if (existing.status !== 'published' && nextStatus === 'published' && nextAvail === 1) {
    notifyRole('student', `New Assessment: ${b.title || existing.title}`,
      `Duration: ${b.duration_minutes || existing.duration_minutes} mins. Open Online Assessments to take the test.`, '#/assessments');
  }
  res.json({ assessment: db.prepare('SELECT * FROM assessments WHERE id = ?').get(existing.id), message: 'Assessment updated.' });
});

router.patch('/:id/publish', requirePermission('manage_assessments'), (req, res) => {
  const existing = db.prepare('SELECT * FROM assessments WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Assessment not found.' });

  const nextStatus = ['draft', 'published', 'closed'].includes(req.body?.status) ? req.body.status : existing.status;
  const nextAvail = req.body?.is_available !== undefined ? (req.body.is_available ? 1 : 0) : existing.is_available;

  if (nextStatus === 'published') {
    const qCount = db.prepare('SELECT COUNT(*) c FROM assessment_questions WHERE assessment_id = ?').get(existing.id).c;
    if (qCount === 0) return res.status(400).json({ error: 'Add at least one question before publishing this assessment.' });
  }

  db.prepare("UPDATE assessments SET status = ?, is_available = ?, updated_by = ?, updated_at = datetime('now') WHERE id = ?")
    .run(nextStatus, nextAvail, req.user.id, existing.id);

  logActivity(req.user, 'publish_assessment', 'assessment', existing.id,
    `Set assessment "${existing.title}" to status=${nextStatus}, available=${nextAvail}`);

  if (existing.status !== 'published' && nextStatus === 'published' && nextAvail === 1) {
    const deadlineNote = existing.end_at ? ` · Closes ${existing.end_at}` : '';
    notifyRole('student', `New Assessment Published: ${existing.title}`,
      `Duration: ${existing.duration_minutes} mins${deadlineNote}.`, `#/assessments/${existing.id}`);
  }

  res.json({ message: `Assessment ${nextStatus === 'published' ? 'published' : 'updated'}.` });
});

router.delete('/:id', requirePermission('manage_assessments'), (req, res) => {
  const existing = db.prepare('SELECT * FROM assessments WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Assessment not found.' });
  db.prepare('DELETE FROM assessments WHERE id = ?').run(existing.id);
  logActivity(req.user, 'delete_assessment', 'assessment', existing.id, `Deleted assessment "${existing.title}"`);
  res.json({ message: 'Assessment deleted.' });
});

/* Attach bank questions OR create a new question directly into an assessment */
router.post('/:id/questions', requirePermission('manage_assessments'), (req, res) => {
  const assess = db.prepare('SELECT * FROM assessments WHERE id = ?').get(req.params.id);
  if (!assess) return res.status(404).json({ error: 'Assessment not found.' });
  const b = req.body || {};

  try {
    let added = 0;
    db.transaction(() => {
      let nextOrder = db.prepare('SELECT COALESCE(MAX(sort_order), -1) + 1 AS nxt FROM assessment_questions WHERE assessment_id = ?').get(assess.id).nxt;
      const addAQ = db.prepare('INSERT OR IGNORE INTO assessment_questions (assessment_id, question_id, marks, sort_order) VALUES (?, ?, ?, ?)');

      if (Array.isArray(b.question_ids) && b.question_ids.length) {
        for (const rawId of b.question_ids) {
          const q = db.prepare('SELECT id, marks FROM questions WHERE id = ? AND is_active = 1').get(Number(rawId));
          if (q) {
            const info = addAQ.run(assess.id, q.id, b.marks ? Number(b.marks) : q.marks, nextOrder++);
            added += info.changes;
          }
        }
      } else {
        const qid = saveQuestionWithOptions({
          category_id: b.category_id || assess.category_id,
          subject: b.subject || 'General',
          difficulty: b.difficulty || 'Medium',
          question_text: b.question_text,
          marks: b.marks || 1,
          explanation: b.explanation,
          options: b.options
        }, req.user.id);
        addAQ.run(assess.id, qid, Number(b.marks || 1), nextOrder);
        added = 1;
      }
      recalculateAssessmentMarks(assess.id);
    })();

    logActivity(req.user, 'add_assessment_questions', 'assessment', assess.id,
      `Added ${added} question(s) to "${assess.title}"`);
    res.status(201).json({ total_marks: db.prepare('SELECT total_marks FROM assessments WHERE id = ?').get(assess.id).total_marks, message: `${added} question(s) added to assessment.` });
  } catch (e) {
    res.status(e.status || 400).json({ error: e.message });
  }
});

router.delete('/:id/questions/:questionId', requirePermission('manage_assessments'), (req, res) => {
  const assess = db.prepare('SELECT * FROM assessments WHERE id = ?').get(req.params.id);
  if (!assess) return res.status(404).json({ error: 'Assessment not found.' });
  db.prepare('DELETE FROM assessment_questions WHERE assessment_id = ? AND question_id = ?')
    .run(assess.id, Number(req.params.questionId));
  const total = recalculateAssessmentMarks(assess.id);
  logActivity(req.user, 'remove_assessment_question', 'assessment', assess.id,
    `Removed question #${req.params.questionId} from "${assess.title}"`);
  res.json({ total_marks: total, message: 'Question removed from assessment.' });
});

/* ==========================================================================
   Student Assessment Runner (Start, Save Answer, Submit, View Result)
   ========================================================================== */
function buildStudentAttemptPayload(attempt) {
  const assess = db.prepare(`
    SELECT a.id, a.title, a.description, a.instructions, a.duration_minutes,
           a.total_marks, a.passing_marks, a.negative_marking, a.show_answers_after,
           c.name AS category_name
    FROM assessments a
    JOIN assessment_categories c ON c.id = a.category_id
    WHERE a.id = ?
  `).get(attempt.assessment_id);

  const qOrder = parseJson(attempt.question_order_json, []);
  const optOrder = parseJson(attempt.option_order_json, {});
  const markedReview = parseJson(attempt.marked_review_json, []);

  const qRows = db.prepare(`
    SELECT aq.question_id AS id, COALESCE(aq.marks, q.marks) AS marks,
           q.question_text, q.subject, q.difficulty
    FROM assessment_questions aq
    JOIN questions q ON q.id = aq.question_id
    WHERE aq.assessment_id = ?
  `).all(attempt.assessment_id);

  const qMap = Object.fromEntries(qRows.map(q => [q.id, q]));

  // SECURITY: Never select is_correct or explanation here!
  const opts = db.prepare(`
    SELECT id, question_id, option_text
    FROM question_options
    WHERE question_id IN (${qRows.length ? qRows.map(() => '?').join(',') : '0'})
    ORDER BY sort_order ASC, id ASC
  `).all(...qRows.map(q => q.id));

  const optsByQ = new Map();
  for (const o of opts) {
    if (!optsByQ.has(o.question_id)) optsByQ.set(o.question_id, []);
    optsByQ.get(o.question_id).push({ id: o.id, option_text: o.option_text });
  }

  const orderedQuestions = qOrder.map(qid => {
    const q = qMap[qid];
    if (!q) return null;
    const rawOpts = optsByQ.get(qid) || [];
    const orderIds = optOrder[String(qid)];
    let sortedOpts = rawOpts;
    if (Array.isArray(orderIds) && orderIds.length) {
      const m = Object.fromEntries(rawOpts.map(o => [o.id, o]));
      sortedOpts = orderIds.map(oid => m[oid]).filter(Boolean);
    }
    return { ...q, options: sortedOpts };
  }).filter(Boolean);

  const saved = db.prepare('SELECT question_id, selected_option_id, is_marked_review FROM student_answers WHERE attempt_id = ?').all(attempt.id);
  const answers = {};
  for (const s of saved) answers[s.question_id] = s.selected_option_id;

  const expMs = parseSqliteUtc(attempt.expires_at)?.getTime() || Date.now();
  const remainingSeconds = Math.max(0, Math.floor((expMs - Date.now()) / 1000));

  return {
    attempt: {
      id: attempt.id,
      assessment_id: attempt.assessment_id,
      attempt_number: attempt.attempt_number,
      status: attempt.status,
      started_at: attempt.started_at,
      expires_at: attempt.expires_at
    },
    assessment: assess,
    questions: orderedQuestions,
    answers,
    marked_review: markedReview,
    remaining_seconds: remainingSeconds
  };
}

router.post('/:id/start', requireRole('student'), (req, res) => {
  const assess = db.prepare('SELECT * FROM assessments WHERE id = ?').get(req.params.id);
  if (!assess) return res.status(404).json({ error: 'Assessment not found.' });

  const win = checkAvailabilityWindow(assess);
  if (!win.open) return res.status(403).json({ error: win.reason });

  // Finalize any expired in-progress attempts for this student & assessment
  const existingOpen = db.prepare(`
    SELECT * FROM assessment_attempts
    WHERE assessment_id = ? AND student_id = ? AND status = 'in_progress'
    ORDER BY id DESC LIMIT 1
  `).get(assess.id, req.user.id);

  if (existingOpen) {
    const expMs = parseSqliteUtc(existingOpen.expires_at)?.getTime() || 0;
    if (expMs > Date.now()) {
      return res.json(buildStudentAttemptPayload(existingOpen));
    }
    evaluateAttempt(existingOpen.id, 'timed_out');
  }

  const usedCount = db.prepare(
    'SELECT COUNT(*) c FROM assessment_attempts WHERE assessment_id = ? AND student_id = ?'
  ).get(assess.id, req.user.id).c;

  if (usedCount >= assess.max_attempts) {
    return res.status(403).json({ error: `You have already used all ${assess.max_attempts} allowed attempt(s) for this assessment.` });
  }

  const aqRows = db.prepare(`
    SELECT aq.question_id
    FROM assessment_questions aq
    JOIN questions q ON q.id = aq.question_id
    WHERE aq.assessment_id = ? AND q.is_active = 1
    ORDER BY aq.sort_order ASC, aq.id ASC
  `).all(assess.id);

  if (!aqRows.length) {
    return res.status(400).json({ error: 'This assessment has no active questions yet.' });
  }

  let qOrder = aqRows.map(r => r.question_id);
  if (assess.randomize_questions) qOrder = shuffle(qOrder);

  const optOrder = {};
  const allOpts = db.prepare(`
    SELECT id, question_id FROM question_options
    WHERE question_id IN (${qOrder.map(() => '?').join(',')})
    ORDER BY sort_order ASC, id ASC
  `).all(...qOrder);

  const grouped = new Map();
  for (const o of allOpts) {
    if (!grouped.has(o.question_id)) grouped.set(o.question_id, []);
    grouped.get(o.question_id).push(o.id);
  }
  for (const [qid, ids] of grouped.entries()) {
    optOrder[String(qid)] = assess.randomize_options ? shuffle(ids) : ids;
  }

  const startedAt = new Date();
  let expiresMs = startedAt.getTime() + assess.duration_minutes * 60 * 1000;
  if (assess.end_at) {
    const endMs = new Date(assess.end_at.replace(' ', 'T')).getTime();
    if (!Number.isNaN(endMs)) expiresMs = Math.min(expiresMs, endMs);
  }
  const expiresAt = formatUtc(new Date(expiresMs));

  const info = db.prepare(`
    INSERT INTO assessment_attempts (
      assessment_id, student_id, attempt_number, question_order_json, option_order_json,
      marked_review_json, status, started_at, expires_at
    ) VALUES (?, ?, ?, ?, ?, '[]', 'in_progress', ?, ?)
  `).run(
    assess.id, req.user.id, usedCount + 1,
    JSON.stringify(qOrder), JSON.stringify(optOrder),
    formatUtc(startedAt), expiresAt
  );

  const attempt = db.prepare('SELECT * FROM assessment_attempts WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json(buildStudentAttemptPayload(attempt));
});

router.get('/attempts/:attemptId', requireRole('student'), (req, res) => {
  const attempt = db.prepare('SELECT * FROM assessment_attempts WHERE id = ? AND student_id = ?')
    .get(req.params.attemptId, req.user.id);
  if (!attempt) return res.status(404).json({ error: 'Attempt not found.' });

  if (attempt.status !== 'in_progress') {
    const result = db.prepare('SELECT id FROM assessment_results WHERE attempt_id = ?').get(attempt.id);
    return res.json({ finished: true, result_id: result?.id || null });
  }

  const expMs = parseSqliteUtc(attempt.expires_at)?.getTime() || 0;
  if (expMs <= Date.now()) {
    const result = evaluateAttempt(attempt.id, 'timed_out');
    return res.json({ finished: true, timed_out: true, result_id: result.id });
  }

  res.json(buildStudentAttemptPayload(attempt));
});

router.post('/attempts/:attemptId/answer', requireRole('student'), (req, res) => {
  const attempt = db.prepare('SELECT * FROM assessment_attempts WHERE id = ? AND student_id = ?')
    .get(req.params.attemptId, req.user.id);
  if (!attempt) return res.status(404).json({ error: 'Attempt not found.' });
  if (attempt.status !== 'in_progress') {
    return res.status(409).json({ error: 'This attempt has already been submitted.' });
  }

  const expMs = parseSqliteUtc(attempt.expires_at)?.getTime() || 0;
  if (Date.now() > expMs + 5000) {
    const result = evaluateAttempt(attempt.id, 'timed_out');
    return res.status(409).json({ error: 'Time expired. Assessment auto-submitted.', result_id: result.id });
  }

  const { question_id, selected_option_id, is_marked_review } = req.body || {};
  const qid = Number(question_id);
  const qOrder = parseJson(attempt.question_order_json, []);
  if (!qOrder.includes(qid)) return res.status(400).json({ error: 'Question does not belong to this attempt.' });

  if (selected_option_id !== undefined && selected_option_id !== null) {
    const opt = db.prepare('SELECT id FROM question_options WHERE id = ? AND question_id = ?')
      .get(Number(selected_option_id), qid);
    if (!opt) return res.status(400).json({ error: 'Invalid option for this question.' });
  }

  const existingAns = db.prepare('SELECT * FROM student_answers WHERE attempt_id = ? AND question_id = ?').get(attempt.id, qid);
  const nextOptId = selected_option_id === undefined
    ? (existingAns ? existingAns.selected_option_id : null)
    : (selected_option_id === null ? null : Number(selected_option_id));
  const nextReview = is_marked_review !== undefined
    ? (is_marked_review ? 1 : 0)
    : (existingAns ? existingAns.is_marked_review : 0);

  db.prepare(`
    INSERT INTO student_answers (attempt_id, question_id, selected_option_id, is_marked_review, answered_at)
    VALUES (?, ?, ?, ?, datetime('now'))
    ON CONFLICT(attempt_id, question_id) DO UPDATE SET
      selected_option_id = excluded.selected_option_id,
      is_marked_review = excluded.is_marked_review,
      answered_at = datetime('now')
  `).run(attempt.id, qid, nextOptId, nextReview);

  let marked = new Set(parseJson(attempt.marked_review_json, []));
  if (nextReview) marked.add(qid);
  else marked.delete(qid);
  db.prepare('UPDATE assessment_attempts SET marked_review_json = ? WHERE id = ?')
    .run(JSON.stringify([...marked]), attempt.id);

  res.json({ ok: true, marked_review: [...marked] });
});

router.post('/attempts/:attemptId/submit', requireRole('student'), (req, res) => {
  const attempt = db.prepare('SELECT * FROM assessment_attempts WHERE id = ? AND student_id = ?')
    .get(req.params.attemptId, req.user.id);
  if (!attempt) return res.status(404).json({ error: 'Attempt not found.' });

  if (attempt.status !== 'in_progress') {
    const existing = db.prepare('SELECT * FROM assessment_results WHERE attempt_id = ?').get(attempt.id);
    return res.json({ result: existing, message: 'Assessment already submitted.' });
  }

  // Decide lateness FIRST. Answers sent after the timer ran out (beyond the
  // same short grace the save-answer route allows for network delay) are not
  // stored: the attempt is graded on what was saved in time (BUG-004).
  const expMs = parseSqliteUtc(attempt.expires_at)?.getTime() || Date.now();
  const status = Date.now() > expMs + 15000 ? 'timed_out' : 'submitted';

  // Optional final batch answers included in submit payload
  if (status === 'submitted' && req.body?.answers && typeof req.body.answers === 'object') {
    const qOrder = parseJson(attempt.question_order_json, []);
    const upsert = db.prepare(`
      INSERT INTO student_answers (attempt_id, question_id, selected_option_id, answered_at)
      VALUES (?, ?, ?, datetime('now'))
      ON CONFLICT(attempt_id, question_id) DO UPDATE SET
        selected_option_id = excluded.selected_option_id,
        answered_at = datetime('now')
    `);
    db.transaction(() => {
      for (const [k, v] of Object.entries(req.body.answers)) {
        const qid = Number(k);
        const oid = v === null || v === undefined ? null : Number(v);
        if (!qOrder.includes(qid)) continue;
        if (oid !== null) {
          const valid = db.prepare('SELECT id FROM question_options WHERE id = ? AND question_id = ?').get(oid, qid);
          if (!valid) continue;
        }
        upsert.run(attempt.id, qid, oid);
      }
    })();
  }

  const result = evaluateAttempt(attempt.id, status);
  res.json({
    result,
    message: status === 'timed_out'
      ? 'Time expired. Answers sent after the time limit were not counted; the attempt was graded on the answers saved in time.'
      : 'Assessment submitted and evaluated.'
  });
});

router.get('/results/:resultId', (req, res) => {
  const r = db.prepare(`
    SELECT r.*, a.title AS assessment_title, a.description, a.passing_marks, a.negative_marking,
           a.show_answers_after, a.max_attempts, a.end_at, c.name AS category_name,
           u.name AS student_name, u.email AS student_email, s.roll_no, s.department,
           att.attempt_number, att.started_at, att.submitted_at, att.question_order_json
    FROM assessment_results r
    JOIN assessments a ON a.id = r.assessment_id
    JOIN assessment_categories c ON c.id = a.category_id
    JOIN users u ON u.id = r.student_id
    LEFT JOIN students s ON s.user_id = r.student_id
    JOIN assessment_attempts att ON att.id = r.attempt_id
    WHERE r.id = ?
  `).get(req.params.resultId);

  if (!r) return res.status(404).json({ error: 'Result not found.' });
  if (!isStaff(req.user) && r.student_id !== req.user.id) {
    return res.status(403).json({ error: 'You cannot view another student’s result.' });
  }

  // Students see the answer key only when it can no longer help them: after
  // their last allowed attempt, or once the assessment window has closed.
  // Before this, attempt 1's review gave away the answers for attempts 2+
  // (BUG-019).
  let answersHiddenReason = null;
  if (!isStaff(req.user)) {
    if (r.show_answers_after !== 1) {
      answersHiddenReason = 'disabled';
    } else {
      const used = db.prepare("SELECT COUNT(*) AS c FROM assessment_attempts WHERE assessment_id = ? AND student_id = ? AND status != 'in_progress'")
        .get(r.assessment_id, r.student_id).c;
      const inProgress = db.prepare("SELECT 1 FROM assessment_attempts WHERE assessment_id = ? AND student_id = ? AND status = 'in_progress'")
        .get(r.assessment_id, r.student_id);
      // Same reading of end_at as the availability check above.
      const endMs = r.end_at ? new Date(String(r.end_at).replace(' ', 'T')).getTime() : NaN;
      const windowClosed = Number.isFinite(endMs) && endMs <= Date.now();
      if (!windowClosed && (inProgress || used < Number(r.max_attempts || 1))) {
        answersHiddenReason = 'attempts_left';
      }
    }
  }
  const questionOrder = r.question_order_json;
  delete r.question_order_json;

  let breakdown = [];
  if (!answersHiddenReason) {
    const qOrder = parseJson(questionOrder, []);
    const answers = db.prepare(`
      SELECT sa.*, q.question_text, q.subject, q.difficulty, q.explanation,
             COALESCE(aq.marks, q.marks) AS max_marks
      FROM student_answers sa
      JOIN questions q ON q.id = sa.question_id
      LEFT JOIN assessment_questions aq ON aq.assessment_id = ? AND aq.question_id = sa.question_id
      WHERE sa.attempt_id = ?
    `).all(r.assessment_id, r.attempt_id);

    const qIds = answers.map(a => a.question_id);
    const optMap = new Map();
    if (qIds.length) {
      const opts = db.prepare(`
        SELECT * FROM question_options WHERE question_id IN (${qIds.map(() => '?').join(',')})
        ORDER BY sort_order ASC, id ASC
      `).all(...qIds);
      for (const o of opts) {
        if (!optMap.has(o.question_id)) optMap.set(o.question_id, []);
        optMap.get(o.question_id).push(o);
      }
    }

    const ansByQ = Object.fromEntries(answers.map(a => [a.question_id, a]));
    const orderedIds = qOrder.length ? qOrder : qIds;
    breakdown = orderedIds.map(qid => {
      const a = ansByQ[qid];
      if (!a) return null;
      return { ...a, options: optMap.get(qid) || [] };
    }).filter(Boolean);
  }

  res.json({ result: r, breakdown, answers_hidden_reason: answersHiddenReason });
});

/* ==========================================================================
   Officer & Admin Assessment Reports + PDF / Excel Exports
   ========================================================================== */
function getAssessmentReportData(assessmentId) {
  const assessment = db.prepare(`
    SELECT a.*, c.name AS category_name
    FROM assessments a
    JOIN assessment_categories c ON c.id = a.category_id
    WHERE a.id = ?
  `).get(assessmentId);
  if (!assessment) return null;

  const results = db.prepare(`
    SELECT r.*, u.name AS student_name, u.email AS student_email,
           s.roll_no, s.department, s.programme, s.batch_year,
           att.attempt_number, att.started_at, att.submitted_at
    FROM assessment_results r
    JOIN users u ON u.id = r.student_id
    LEFT JOIN students s ON s.user_id = r.student_id
    JOIN assessment_attempts att ON att.id = r.attempt_id
    WHERE r.assessment_id = ?
    ORDER BY r.obtained_marks DESC, r.time_taken_seconds ASC
  `).all(assessment.id);

  const totalAttempts = results.length;
  const uniqueStudents = new Set(results.map(r => r.student_id)).size;
  const passedCount = results.filter(r => r.passed === 1).length;
  const highest = totalAttempts ? Math.max(...results.map(r => r.obtained_marks)) : 0;
  const lowest = totalAttempts ? Math.min(...results.map(r => r.obtained_marks)) : 0;
  const avgMarks = totalAttempts ? Number((results.reduce((s, r) => s + r.obtained_marks, 0) / totalAttempts).toFixed(2)) : 0;
  const avgPct = totalAttempts ? Number((results.reduce((s, r) => s + r.percentage, 0) / totalAttempts).toFixed(1)) : 0;

  const subjectBreakdown = db.prepare(`
    SELECT q.subject,
           COUNT(sa.id) AS total_answers,
           SUM(CASE WHEN sa.is_correct = 1 THEN 1 ELSE 0 END) AS correct_answers,
           ROUND(100.0 * SUM(CASE WHEN sa.is_correct = 1 THEN 1 ELSE 0 END) / NULLIF(COUNT(sa.id), 0), 1) AS accuracy_pct
    FROM student_answers sa
    JOIN assessment_attempts att ON att.id = sa.attempt_id
    JOIN questions q ON q.id = sa.question_id
    WHERE att.assessment_id = ? AND att.status IN ('submitted','timed_out')
    GROUP BY q.subject
    ORDER BY total_answers DESC
  `).all(assessment.id);

  return {
    assessment,
    summary: {
      total_attempts: totalAttempts,
      unique_students: uniqueStudents,
      passed_count: passedCount,
      pass_percentage: totalAttempts ? Math.round((passedCount / totalAttempts) * 100) : 0,
      highest_marks: highest,
      lowest_marks: lowest,
      average_marks: avgMarks,
      average_percentage: avgPct
    },
    subject_breakdown: subjectBreakdown,
    results
  };
}

router.get('/:id/report', requirePermission('view_reports'), (req, res) => {
  const data = getAssessmentReportData(req.params.id);
  if (!data) return res.status(404).json({ error: 'Assessment not found.' });
  res.json(data);
});

router.get('/:id/report.pdf', requirePermission('view_reports'), (req, res) => {
  const data = getAssessmentReportData(req.params.id);
  if (!data) return res.status(404).json({ error: 'Assessment not found.' });
  const buf = buildAssessmentReportPdf({
    assessment: data.assessment,
    summary: data.summary,
    results: data.results,
    subjectBreakdown: data.subject_breakdown
  });
  const slug = slugify(data.assessment.title) || 'assessment-report';
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${slug}-report.pdf"`);
  res.send(buf);
});

router.get('/:id/report.xlsx', requirePermission('view_reports'), (req, res) => {
  const data = getAssessmentReportData(req.params.id);
  if (!data) return res.status(404).json({ error: 'Assessment not found.' });

  const summaryRows = [
    ['Metric', 'Value'],
    ['Assessment Title', data.assessment.title],
    ['Category', data.assessment.category_name],
    ['Total Marks', data.assessment.total_marks],
    ['Passing Marks', data.assessment.passing_marks],
    ['Total Attempts', data.summary.total_attempts],
    ['Unique Students', data.summary.unique_students],
    ['Passed Count', data.summary.passed_count],
    ['Pass Percentage (%)', data.summary.pass_percentage],
    ['Highest Marks', data.summary.highest_marks],
    ['Average Marks', data.summary.average_marks],
    ['Average Percentage (%)', data.summary.average_percentage]
  ];

  const resultRows = [
    ['Student Name', 'Email', 'Roll No', 'Department', 'Attempt #', 'Correct', 'Wrong', 'Unanswered', 'Obtained Marks', 'Total Marks', 'Percentage (%)', 'Status', 'Time Taken (s)', 'Evaluated At'],
    ...data.results.map(r => [
      r.student_name,
      r.student_email,
      r.roll_no || '',
      r.department || '',
      r.attempt_number,
      r.correct_count,
      r.wrong_count,
      r.unanswered_count,
      r.obtained_marks,
      r.total_marks,
      r.percentage,
      r.passed ? 'PASS' : 'FAIL',
      r.time_taken_seconds,
      r.evaluated_at
    ])
  ];

  const subjectRows = [
    ['Subject', 'Total Responses', 'Correct Responses', 'Accuracy (%)'],
    ...data.subject_breakdown.map(s => [s.subject, s.total_answers, s.correct_answers, s.accuracy_pct])
  ];

  const buf = buildXlsx([
    { name: 'Summary', rows: summaryRows },
    { name: 'Student Results', rows: resultRows },
    { name: 'Subject Performance', rows: subjectRows }
  ]);

  const slug = slugify(data.assessment.title) || 'assessment-report';
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${slug}-report.xlsx"`);
  res.send(buf);
});

module.exports = router;
