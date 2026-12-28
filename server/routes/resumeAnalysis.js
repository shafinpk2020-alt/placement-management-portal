'use strict';
/** Resume analysis for students. Each student sees only their own, and staff see none. */
const express = require('express');
const fs = require('fs');
const rateLimit = require('express-rate-limit');
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { careerbotResumeUpload } = require('../middleware/upload');
const { cleanText } = require('../utils/validate');
const { loadResume, available } = require('../utils/resumeSource');
const { looksLikeResume, readResume } = require('../utils/resumeReader');
const { analyze, aiReview } = require('../utils/resumeAnalyzer');
const { REASONS } = require('../utils/ai');

const router = express.Router();
router.use(requireAuth, requireRole('student'));
const limiter = rateLimit({ windowMs: 60 * 1000, max: 15, keyGenerator: (req) => `user:${req.user.id}`, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many checks at once. Wait a minute and try again.' } });

const KEEP = 10; // saved analyses for each student
const parse = (raw) => { try { return JSON.parse(raw); } catch { return {}; } };
const mine = (req) => db.prepare('SELECT * FROM resume_analyses WHERE id = ? AND student_id = ?').get(Number(req.params.id) || 0, req.user.id);
const view = (row) => ({ id: row.id, source: row.source, source_name: row.source_name, job_title: row.job_title, drive_id: row.drive_id, created_at: row.created_at, report: parse(row.result_json) });
const history = (id) => db.prepare('SELECT id, source, source_name, job_title, score, job_score, created_at FROM resume_analyses WHERE student_id = ? ORDER BY id DESC').all(id);

// The words of a resume are kept in memory for a short time, only so AI advice can follow the report. They are not saved.
const recent = new Map();
const HOLD = 20 * 60 * 1000;
function remember(id, value) {
  const now = Date.now();
  for (const [k, v] of recent) if (now - v.at > HOLD || recent.size > 300) recent.delete(k);
  recent.set(id, { ...value, at: now });
}

router.get('/', (req, res) => {
  res.json({
    sources: available(req.user.id),
    drives: db.prepare("SELECT d.id, d.title, c.name AS company FROM drives d JOIN companies c ON c.id = d.company_id WHERE d.status = 'open' ORDER BY c.name, d.title").all(),
    history: history(req.user.id)
  });
});

function withFile(req, res, next) {
  if (!(req.headers['content-type'] || '').includes('multipart/form-data')) return next();
  careerbotResumeUpload(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.message });
    if (!req.file) return res.status(400).json({ error: 'Choose a resume file (PDF, DOC, DOCX or TXT).' });
    res.on('close', () => fs.promises.unlink(req.file.path).catch(() => {})); // read once, never kept
    next();
  });
}

router.post('/', limiter, withFile, (req, res) => {
  const b = req.body || {};
  let job = null;
  if (b.drive_id) {
    const d = db.prepare("SELECT d.*, c.name AS company_name FROM drives d JOIN companies c ON c.id = d.company_id WHERE d.id = ? AND d.status = 'open'").get(Number(b.drive_id) || 0);
    if (!d) return res.status(404).json({ error: 'That job is not open any more. Choose another.' });
    job = { title: d.title, company: d.company_name, drive_id: d.id, description: [d.description, d.responsibilities].filter(Boolean).join('\n'), required_skills: d.required_skills, preferred_skills: d.preferred_skills, required_qualifications: d.required_qualifications };
  } else if (b.job_description) {
    const text = cleanText(b.job_description, 'The job description', 12000);
    const title = cleanText(b.job_title, 'The job title', 120);
    if (text.error || title.error) return res.status(400).json({ error: text.error || title.error });
    if (text.value.length < 40) return res.status(400).json({ error: 'Paste more of the job description, including the skills it asks for.' });
    job = { title: title.value || 'Pasted job description', description: text.value };
  }
  if (b.text !== undefined && typeof b.text !== 'string') return res.status(400).json({ error: 'The resume must be text.' });
  const got = loadResume(req.user.id, b.source, { file: req.file, text: b.text });
  if (got.error) return res.status(422).json({ error: got.error });
  if (['upload', 'text', 'file'].includes(got.source) && !looksLikeResume(readResume(got.text))) {
    return res.status(422).json({ error: 'This does not read like a resume. It should have your contact details and sections such as Education, Skills and Projects.' });
  }
  const report = analyze({ ...got, job });
  const id = Number(db.prepare('INSERT INTO resume_analyses (student_id, source, source_name, job_title, drive_id, score, job_score, result_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(req.user.id, got.source, String(got.name).slice(0, 120), job?.title || '', job?.drive_id || null, report.score, report.job?.score ?? null, JSON.stringify(report)).lastInsertRowid);
  db.prepare('DELETE FROM resume_analyses WHERE student_id = ? AND id NOT IN (SELECT id FROM resume_analyses WHERE student_id = ? ORDER BY id DESC LIMIT ?)').run(req.user.id, req.user.id, KEEP);
  remember(id, { text: got.text, job });
  res.status(201).json({ ...view(db.prepare('SELECT * FROM resume_analyses WHERE id = ?').get(id)), history: history(req.user.id) });
});

router.get('/:id', (req, res) => {
  const row = mine(req);
  if (!row) return res.status(404).json({ error: 'That analysis was not found.' });
  res.json({ ...view(row), can_ask_ai: recent.has(row.id) });
});

router.post('/:id/advice', limiter, async (req, res) => {
  const row = mine(req);
  if (!row) return res.status(404).json({ error: 'That analysis was not found.' });
  const report = parse(row.result_json);
  if (report.ai) return res.json({ ai: report.ai });
  const held = recent.get(row.id);
  if (!held) return res.status(409).json({ error: 'Analyse the resume again to get AI advice. The words of a resume are not kept.' });
  const out = await aiReview(req.user.id, held.text, report, held.job);
  if (out.reason) return res.json({ ai: null, reason: out.reason, message: `${REASONS[out.reason]} The report above is complete without it.` });
  report.ai = out;
  db.prepare('UPDATE resume_analyses SET result_json = ? WHERE id = ? AND student_id = ?').run(JSON.stringify(report), row.id, req.user.id);
  res.json({ ai: out });
});

router.delete('/:id', (req, res) => {
  const row = mine(req);
  if (!row) return res.status(404).json({ error: 'That analysis was not found.' });
  db.prepare('DELETE FROM resume_analyses WHERE id = ?').run(row.id);
  recent.delete(row.id);
  res.json({ message: 'Analysis deleted.', history: history(req.user.id) });
});

module.exports = router;
