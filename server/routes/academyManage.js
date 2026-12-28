'use strict';
/* ==========================================================================
   MESKC Skill Academy — staff management routes (/api/academy/manage)

   Admins have every Academy permission. Officers need the matching
   permission key, granted on the admin's officer screen:

     manage_academy_courses        courses, requirements, project brief, signatory
     manage_academy_content        modules, lessons, practical activities, assignments
     manage_academy_quizzes        module quizzes, their questions, extra quiz attempts
     manage_academy_exams          final examinations, questions, extra exam attempts
     manage_academy_enrollments    assigning students, enrolment status
     evaluate_academy_assignments  reviewing assignments and final projects
     approve_academy_certificates  approving, rejecting and revoking certificates
     view_academy_reports          reports, exports and the Academy audit log
   ========================================================================== */
const express = require('express');
const db = require('../db');
const { requireRole } = require('../middleware/auth');
const { hasPermission, ACADEMY_PERMISSIONS } = require('../utils/activity');
const { notify, notifyMany } = require('../utils/notify');
const { cleanText } = require('../utils/validate');
const { readPage, orderBy, paging } = require('../utils/paginate');
const { buildXlsx } = require('../utils/export');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { buildCertificatePdf, buildCertificateSvg, TEMPLATES, DESIGN_VERSION } = require('../utils/certificatePdf');
const { COLLEGE } = require('../config');
const A = require('../utils/academy');
const M = require('../utils/academyMaterials');
const { writeCertificatePdf, verifyUrlFor, CERT_DIR } = require('./academy');

const router = express.Router();
router.use(requireRole('admin', 'officer'));

/* ------------------------------------------------------------ guards */
const can = (user, key) => user.role === 'admin' || hasPermission(user, key);
function need(...keys) {
  return (req, res, next) => {
    if (keys.some(k => can(req.user, k))) return next();
    return res.status(403).json({ error: 'You do not have permission to perform this action.' });
  };
}
const anyAcademy = need(...ACADEMY_PERMISSIONS);

const id = (v) => {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : null;
};
const bool = (v, d = 0) => (v === undefined || v === null ? d : (v === true || v === 1 || v === '1' || v === 'true') ? 1 : 0);
function intIn(v, lo, hi, label, { optional = false } = {}) {
  if ((v === undefined || v === null || v === '') && optional) return { value: null };
  const n = Number(v);
  if (!Number.isFinite(n) || Math.round(n) !== n || n < lo || n > hi) return { error: `${label} must be a whole number from ${lo} to ${hi}.` };
  return { value: n };
}
function numIn(v, lo, hi, label) {
  const n = Number(v);
  if (!Number.isFinite(n) || n < lo || n > hi) return { error: `${label} must be a number from ${lo} to ${hi}.` };
  return { value: Math.round(n * 10) / 10 };
}
function listOf(raw, label, maxItems, maxLen) {
  const arr = Array.isArray(raw) ? raw : String(raw || '').split('\n');
  const out = arr.map(s => String(s ?? '').replace(/\s+/g, ' ').trim()).filter(Boolean);
  if (out.length > maxItems) return { error: `${label}: at most ${maxItems} items.` };
  if (out.some(s => s.length > maxLen)) return { error: `${label}: each item must be ${maxLen} characters or fewer.` };
  return { value: out };
}
/** 'YYYY-MM-DD' or 'YYYY-MM-DDTHH:MM' to SQLite text, or null. */
function dateTimeOrNull(v, label) {
  if (v === undefined || v === null || v === '') return { value: null };
  const s = String(v).trim();
  if (!/^\d{4}-\d{2}-\d{2}([ T]\d{2}:\d{2}(:\d{2})?)?$/.test(s) || Number.isNaN(Date.parse(s.length === 10 ? s : s.replace(' ', 'T')))) {
    return { error: `${label} must be a date.` };
  }
  if (s.length === 10) return { value: s };
  return { value: s.replace('T', ' ').slice(0, 16) + ':00' };
}
const firstError = (...checks) => checks.find(c => c && c.error)?.error || null;

/** After a structural change, bring every live enrolment's progress up to date. */
function refreshCourse(courseId) {
  const rows = db.prepare("SELECT id FROM course_enrollments WHERE course_id = ? AND status = 'active'").all(courseId);
  for (const r of rows) A.refreshEnrollment(r.id);
}

/** When a course starts issuing automatically: certificates for students who already completed it. Returns how many. */
function issueToCompleted(courseId) {
  const rows = db.prepare(`
    SELECT e.id FROM course_enrollments e
    WHERE e.course_id = ? AND e.status = 'completed'
      AND NOT EXISTS (SELECT 1 FROM certificates x WHERE x.course_id = e.course_id AND x.student_id = e.student_id)
  `).all(courseId);
  // refreshEnrollment issues it itself once the course issues automatically;
  // autoIssueIfDue covers anything it skipped. Count what now exists.
  const has = db.prepare("SELECT 1 FROM certificates c JOIN course_enrollments e ON e.course_id = c.course_id AND e.student_id = c.student_id WHERE e.id = ? AND c.status = 'issued'");
  let n = 0;
  for (const r of rows) {
    A.autoIssueIfDue(r.id, A.refreshEnrollment(r.id));
    if (has.get(r.id)) n++;
  }
  return n;
}

function myPermissions(user) {
  return Object.fromEntries(ACADEMY_PERMISSIONS.map(k => [k, can(user, k)]));
}

/* ==========================================================================
   Overview
   ========================================================================== */
router.get('/overview', anyAcademy, (req, res) => {
  const k = db.prepare(`
    SELECT
      (SELECT COUNT(*) FROM courses WHERE status = 'published') AS courses_published,
      (SELECT COUNT(*) FROM courses) AS courses_total,
      (SELECT COUNT(*) FROM course_enrollments WHERE status <> 'dropped') AS enrollments,
      (SELECT COUNT(*) FROM course_enrollments WHERE status = 'active') AS active,
      (SELECT COUNT(*) FROM course_enrollments WHERE status = 'completed') AS completed,
      (SELECT COUNT(DISTINCT student_id) FROM course_enrollments WHERE status <> 'dropped') AS learners,
      (SELECT COUNT(*) FROM certificates WHERE status = 'issued') AS certificates,
      (SELECT COUNT(*) FROM certificate_requests WHERE status = 'pending') AS pending_requests,
      (SELECT COUNT(*) FROM assignment_submissions WHERE status = 'submitted') AS pending_submissions,
      (SELECT COUNT(*) FROM course_projects WHERE status = 'submitted') AS pending_projects,
      (SELECT ROUND(AVG(progress_pct), 1) FROM course_enrollments WHERE status IN ('active','completed')) AS avg_progress
  `).get();
  const courses = db.prepare(`
    SELECT c.id, c.title, c.code, c.level, c.status, c.accent,
      (SELECT COUNT(*) FROM course_enrollments e WHERE e.course_id = c.id AND e.status <> 'dropped') AS enrolled,
      (SELECT COUNT(*) FROM course_enrollments e WHERE e.course_id = c.id AND e.status = 'completed') AS completed,
      (SELECT ROUND(AVG(progress_pct), 1) FROM course_enrollments e WHERE e.course_id = c.id AND e.status IN ('active','completed')) AS avg_progress,
      (SELECT COUNT(*) FROM certificates x WHERE x.course_id = c.id AND x.status = 'issued') AS certificates
    FROM courses c ORDER BY c.status = 'published' DESC, c.title
  `).all();
  const recent = can(req.user, 'view_academy_reports') ? db.prepare(`
    SELECT l.*, u.name AS actor_name, s.name AS student_name, c.title AS course_title
    FROM course_activity_logs l
    LEFT JOIN users u ON u.id = l.actor_id LEFT JOIN users s ON s.id = l.student_id LEFT JOIN courses c ON c.id = l.course_id
    ORDER BY l.id DESC LIMIT 12
  `).all() : [];
  res.json({ kpis: k, courses, recent, permissions: myPermissions(req.user) });
});

/* ==========================================================================
   Courses
   ========================================================================== */
const LEVELS = A.COURSE_LEVELS;
const ACCENTS = ['blue', 'teal', 'violet', 'amber', 'rose'];

function courseInput(b, existing = {}) {
  const v = (k) => (b[k] === undefined ? existing[k] : b[k]);
  const code = String(v('code') || '').trim().toUpperCase();
  if (!/^[A-Z0-9]{2,8}$/.test(code)) return { error: 'Course code must be 2 to 8 letters or digits, for example PY101.' };
  const title = cleanText(v('title'), 'Title', 150);
  const subtitle = cleanText(v('subtitle'), 'Subtitle', 200);
  const description = cleanText(v('description'), 'Description', 5000);
  const category = cleanText(v('category') || 'Programming', 'Category', 60);
  const prerequisites = cleanText(v('prerequisites'), 'Prerequisites', 1000);
  const projectTitle = cleanText(v('project_title'), 'Project title', 150);
  const projectBrief = cleanText(v('project_brief'), 'Project brief', 8000);
  const signName = cleanText(v('signatory_name') || 'Principal', 'Signatory name', 100);
  const signTitle = cleanText(v('signatory_title') || COLLEGE.name, 'Signatory title', 150);
  const coordName = cleanText(v('coordinator_name'), 'Coordinator name', 100);
  const coordTitle = cleanText(v('coordinator_title') || 'Coordinator, MESKC Skill Academy', 'Coordinator title', 150);
  const courseType = cleanText(v('course_type'), 'Course type', 60);
  const audience = cleanText(v('target_audience'), 'Target audience', 300);
  const delivery = v('delivery_mode') || 'Online';
  if (!A.DELIVERY_MODES.includes(delivery)) return { error: `Delivery mode must be one of: ${A.DELIVERY_MODES.join(', ')}.` };
  const rawTech = b.tech_stack !== undefined ? b.tech_stack : A.techStack(existing.tech_stack_json || '[]');
  const techList = (Array.isArray(rawTech) ? rawTech : String(rawTech || '').split(',')).map(t => String(t).trim().toLowerCase()).filter(Boolean);
  const unknownTech = techList.find(t => !Object.prototype.hasOwnProperty.call(A.TECH_STACK, t));
  if (unknownTech) return { error: `Unknown technology "${unknownTech}". Choose from the list.` };
  if (new Set(techList).size > 10) return { error: 'Choose at most 10 technologies.' };
  const template = v('certificate_template') || 'academic';
  if (!TEMPLATES[template]) return { error: 'Choose one of the certificate templates.' };
  const hours = intIn(v('duration_hours') ?? 0, 0, 1000, 'Duration');
  const pMax = intIn(v('project_max_marks') ?? 100, 1, 1000, 'Project maximum marks');
  const pPass = intIn(v('project_pass_marks') ?? 50, 0, 1000, 'Project pass marks');
  const outcomes = listOf(b.outcomes !== undefined ? b.outcomes : A.parseJson(existing.outcomes_json || '[]', []), 'Learning outcomes', 15, 300);
  const reqs = listOf(b.project_requirements !== undefined ? b.project_requirements : A.parseJson(existing.project_requirements_json || '[]', []), 'Project requirements', 20, 400);
  const err = firstError(title, subtitle, description, category, prerequisites, projectTitle, projectBrief, signName, signTitle, coordName, coordTitle, courseType, audience, hours, pMax, pPass, outcomes, reqs);
  if (err) return { error: err };
  if (title.value.length < 3) return { error: 'Give the course a title of at least 3 characters.' };
  if (pPass.value > pMax.value) return { error: 'Project pass marks cannot be more than its maximum marks.' };
  const level = v('level') || 'Beginner';
  if (!LEVELS.includes(level)) return { error: 'Choose a valid level.' };
  const accent = ACCENTS.includes(v('accent')) ? v('accent') : 'blue';
  if (signName.value.length < 2) return { error: 'Enter the name of the certificate signatory.' };
  return {
    value: {
      code, title: title.value, subtitle: subtitle.value, description: description.value, level, category: category.value || 'Programming',
      duration_hours: hours.value, outcomes_json: JSON.stringify(outcomes.value), prerequisites: prerequisites.value, accent,
      course_type: courseType.value, delivery_mode: delivery, target_audience: audience.value, tech_stack_json: JSON.stringify([...new Set(techList)]),
      open_enrollment: bool(b.open_enrollment, existing.open_enrollment ?? 1),
      sequential_modules: bool(b.sequential_modules, existing.sequential_modules ?? 1),
      require_all_modules: bool(b.require_all_modules, existing.require_all_modules ?? 1),
      require_quizzes: bool(b.require_quizzes, existing.require_quizzes ?? 1),
      require_assignments: bool(b.require_assignments, existing.require_assignments ?? 1),
      require_project: bool(b.require_project, existing.require_project ?? 1),
      require_final_exam: bool(b.require_final_exam, existing.require_final_exam ?? 1),
      certificate_enabled: bool(b.certificate_enabled, existing.certificate_enabled ?? 1),
      project_title: projectTitle.value, project_brief: projectBrief.value, project_requirements_json: JSON.stringify(reqs.value),
      project_max_marks: pMax.value, project_pass_marks: pPass.value,
      signatory_name: signName.value, signatory_title: signTitle.value || COLLEGE.name,
      coordinator_name: coordName.value, coordinator_title: coordTitle.value || 'Coordinator, MESKC Skill Academy',
      certificate_template: template,
      auto_issue_certificate: bool(b.auto_issue_certificate, existing.auto_issue_certificate ?? 0)
    }
  };
}

router.get('/courses', anyAcademy, (_req, res) => {
  const courses = db.prepare(`
    SELECT c.*,
      (SELECT COUNT(*) FROM course_modules m WHERE m.course_id = c.id) AS module_count,
      (SELECT COUNT(*) FROM course_lessons l WHERE l.course_id = c.id) AS lesson_count,
      (SELECT COUNT(*) FROM course_enrollments e WHERE e.course_id = c.id AND e.status <> 'dropped') AS enrolled,
      (SELECT COUNT(*) FROM course_enrollments e WHERE e.course_id = c.id AND e.status = 'completed') AS completed,
      (SELECT COUNT(*) FROM certificates x WHERE x.course_id = c.id AND x.status = 'issued') AS certificates
    FROM courses c ORDER BY c.updated_at DESC
  `).all().map(c => ({ ...c, outcomes: A.parseJson(c.outcomes_json, []), project_requirements: A.parseJson(c.project_requirements_json, []), tech_stack: A.techStack(c.tech_stack_json) }));
  res.json({ courses, options: { levels: LEVELS, delivery_modes: A.DELIVERY_MODES, tech_stack: A.TECH_STACK } });
});

router.post('/courses', need('manage_academy_courses'), (req, res) => {
  const v = courseInput(req.body || {});
  if (v.error) return res.status(400).json({ error: v.error });
  if (db.prepare('SELECT 1 FROM courses WHERE code = ?').get(v.value.code)) return res.status(409).json({ error: 'Another course already uses this code.' });
  const cols = Object.keys(v.value);
  const cid = db.prepare(`INSERT INTO courses (${cols.join(', ')}, status, created_by, updated_by) VALUES (${cols.map(c => '@' + c).join(', ')}, 'draft', @uid, @uid)`)
    .run({ ...v.value, uid: req.user.id }).lastInsertRowid;
  A.logCourse(req.user, { courseId: cid, action: 'academy_course_created', entityType: 'course', entityId: cid, summary: `Created course "${v.value.title}" (draft)` });
  res.status(201).json({ message: 'Course created as a draft. Add modules and lessons, then publish it.', id: cid });
});

/** Full structure for the CMS, drafts included. Answer keys only for those who manage them. */
router.get('/courses/:id', anyAcademy, (req, res) => {
  const c = A.getCourse(id(req.params.id));
  if (!c) return res.status(404).json({ error: 'Course not found.' });
  const seeQuiz = can(req.user, 'manage_academy_quizzes');
  const seeExam = can(req.user, 'manage_academy_exams');
  const modules = db.prepare('SELECT * FROM course_modules WHERE course_id = ? ORDER BY sort_order, id').all(c.id);
  const lessons = db.prepare('SELECT * FROM course_lessons WHERE course_id = ? ORDER BY sort_order, id').all(c.id);
  const quizzes = db.prepare('SELECT * FROM course_quizzes WHERE course_id = ?').all(c.id);
  const assignments = db.prepare(`
    SELECT a.*, (SELECT COUNT(*) FROM assignment_submissions s WHERE s.assignment_id = a.id) AS submission_count
    FROM course_assignments a WHERE a.course_id = ? ORDER BY a.sort_order, a.id
  `).all(c.id);
  const exam = db.prepare('SELECT * FROM course_final_exams WHERE course_id = ?').get(c.id) || null;
  const materials = M.forModules(modules.map(m => m.id), { publishedOnly: false }).map(x => M.present(x, req.user.id));
  const questionsFor = (col, pid, reveal) => db.prepare(`SELECT * FROM course_quiz_questions WHERE ${col} = ? ORDER BY sort_order, id`).all(pid)
    .map(q => ({ ...q, options: A.parseJson(q.options_json, []), correct_index: reveal ? q.correct_index : null, explanation: reveal ? q.explanation : null }));
  const counts = db.prepare(`
    SELECT
      (SELECT COUNT(*) FROM course_enrollments WHERE course_id = ? AND status <> 'dropped') AS enrolled,
      (SELECT COUNT(*) FROM certificates WHERE course_id = ? AND status = 'issued') AS certificates
  `).get(c.id, c.id);
  res.json({
    course: { ...c, outcomes: A.parseJson(c.outcomes_json, []), project_requirements: A.parseJson(c.project_requirements_json, []), tech_stack: A.techStack(c.tech_stack_json), ...counts },
    options: { levels: LEVELS, delivery_modes: A.DELIVERY_MODES, tech_stack: A.TECH_STACK, max_pdf_mb: M.MAX_PDF_MB, max_video_mb: M.MAX_VIDEO_MB },
    modules: modules.map(m => {
      const quiz = quizzes.find(q => q.module_id === m.id) || null;
      return {
        ...m,
        objectives: A.parseJson(m.objectives_json, []),
        lessons: lessons.filter(l => l.module_id === m.id),
        quiz: quiz ? { ...quiz, questions: questionsFor('quiz_id', quiz.id, seeQuiz) } : null,
        assignments: assignments.filter(a => a.module_id === m.id),
        materials: materials.filter(x => x.module_id === m.id)
      };
    }),
    course_assignments: assignments.filter(a => !a.module_id),
    exam: exam ? { ...exam, questions: questionsFor('exam_id', exam.id, seeExam) } : null,
    permissions: myPermissions(req.user)
  });
});

router.put('/courses/:id', need('manage_academy_courses'), (req, res) => {
  const c = A.getCourse(id(req.params.id));
  if (!c) return res.status(404).json({ error: 'Course not found.' });
  const v = courseInput(req.body || {}, c);
  if (v.error) return res.status(400).json({ error: v.error });
  if (db.prepare('SELECT 1 FROM courses WHERE code = ? AND id <> ?').get(v.value.code, c.id)) return res.status(409).json({ error: 'Another course already uses this code.' });
  const cols = Object.keys(v.value);
  db.prepare(`UPDATE courses SET ${cols.map(k => `${k} = @${k}`).join(', ')}, updated_by = @uid, updated_at = datetime('now') WHERE id = @id`)
    .run({ ...v.value, uid: req.user.id, id: c.id });
  const changedRules = ['require_all_modules', 'require_quizzes', 'require_assignments', 'require_project', 'require_final_exam', 'sequential_modules', 'certificate_enabled']
    .filter(k => Number(c[k]) !== Number(v.value[k]));
  refreshCourse(c.id);
  const issued = !c.auto_issue_certificate && v.value.auto_issue_certificate ? issueToCompleted(c.id) : 0;
  A.logCourse(req.user, { courseId: c.id, action: 'academy_course_updated', entityType: 'course', entityId: c.id, summary: `Updated course "${v.value.title}"`, details: changedRules.length ? { changed_rules: changedRules } : null });
  res.json({ message: issued ? `Course saved. ${issued} certificate${issued === 1 ? '' : 's'} issued to students who had already completed it.` : 'Course saved.' });
});

router.patch('/courses/:id/status', need('manage_academy_courses'), (req, res) => {
  const c = A.getCourse(id(req.params.id));
  if (!c) return res.status(404).json({ error: 'Course not found.' });
  const status = req.body?.status;
  if (!['draft', 'published', 'archived'].includes(status)) return res.status(400).json({ error: 'Choose draft, published or archived.' });
  if (status === 'published') {
    const ready = db.prepare(`
      SELECT COUNT(*) n FROM course_lessons l JOIN course_modules m ON m.id = l.module_id
      WHERE l.course_id = ? AND l.status = 'published' AND m.status = 'published'
    `).get(c.id).n;
    if (!ready) return res.status(409).json({ error: 'Publish at least one module with a published lesson first.' });
  }
  db.prepare("UPDATE courses SET status = ?, updated_by = ?, updated_at = datetime('now') WHERE id = ?").run(status, req.user.id, c.id);
  A.logCourse(req.user, { courseId: c.id, action: `academy_course_${status}`, entityType: 'course', entityId: c.id, summary: `Course "${c.title}" set to ${status}` });
  res.json({ message: status === 'published' ? 'Course published. Students can now find it.' : status === 'archived' ? 'Course archived. Enrolled students keep access; nobody new can enrol.' : 'Course moved to draft.' });
});

router.delete('/courses/:id', need('manage_academy_courses'), (req, res) => {
  const c = A.getCourse(id(req.params.id));
  if (!c) return res.status(404).json({ error: 'Course not found.' });
  const used = db.prepare(`
    SELECT (SELECT COUNT(*) FROM course_enrollments WHERE course_id = ?) + (SELECT COUNT(*) FROM certificates WHERE course_id = ?) AS n
  `).get(c.id, c.id).n;
  if (used) return res.status(409).json({ error: 'Students have enrolled in this course, so it cannot be deleted. Archive it instead.' });
  const files = db.prepare('SELECT file_name FROM course_materials WHERE course_id = ?').all(c.id);
  db.prepare('DELETE FROM courses WHERE id = ?').run(c.id);
  files.forEach(f => M.removeFile(f.file_name));
  A.logCourse(req.user, { courseId: c.id, action: 'academy_course_deleted', entityType: 'course', entityId: c.id, summary: `Deleted course "${c.title}" (${c.code})` });
  res.json({ message: 'Course deleted.' });
});

/* ==========================================================================
   Modules
   ========================================================================== */
function moduleInput(b, existing = {}) {
  const title = cleanText(b.title ?? existing.title, 'Module title', 150);
  const summary = cleanText(b.summary ?? existing.summary, 'Summary', 3000);
  const objectives = listOf(b.objectives !== undefined ? b.objectives : A.parseJson(existing.objectives_json || '[]', []), 'Learning objectives', 12, 300);
  const err = firstError(title, summary, objectives);
  if (err) return { error: err };
  if (title.value.length < 3) return { error: 'Give the module a title.' };
  const status = b.status ?? existing.status ?? 'published';
  if (!['draft', 'published'].includes(status)) return { error: 'Choose draft or published.' };
  const rawHours = b.duration_hours !== undefined ? b.duration_hours : existing.duration_hours;
  let hours = null;
  if (rawHours !== undefined && rawHours !== null && rawHours !== '') {
    const h = numIn(rawHours, 0, 500, 'Module hours');
    if (h.error) return h;
    hours = h.value || null;
  }
  return { value: { title: title.value, summary: summary.value, objectives_json: JSON.stringify(objectives.value), is_mandatory: bool(b.is_mandatory, existing.is_mandatory ?? 1), status, duration_hours: hours } };
}

router.post('/courses/:id/modules', need('manage_academy_content'), (req, res) => {
  const c = A.getCourse(id(req.params.id));
  if (!c) return res.status(404).json({ error: 'Course not found.' });
  const v = moduleInput(req.body || {});
  if (v.error) return res.status(400).json({ error: v.error });
  const order = db.prepare('SELECT COALESCE(MAX(sort_order), 0) + 1 n FROM course_modules WHERE course_id = ?').get(c.id).n;
  const mid = db.prepare('INSERT INTO course_modules (course_id, title, summary, objectives_json, is_mandatory, status, duration_hours, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(c.id, v.value.title, v.value.summary, v.value.objectives_json, v.value.is_mandatory, v.value.status, v.value.duration_hours, order).lastInsertRowid;
  refreshCourse(c.id);
  A.logCourse(req.user, { courseId: c.id, action: 'academy_module_created', entityType: 'course_module', entityId: mid, summary: `Added module "${v.value.title}" to "${c.title}"` });
  res.status(201).json({ message: 'Module added.', id: mid });
});

const getModule = (mid) => db.prepare('SELECT * FROM course_modules WHERE id = ?').get(mid);

router.put('/modules/:id', need('manage_academy_content'), (req, res) => {
  const m = getModule(id(req.params.id));
  if (!m) return res.status(404).json({ error: 'Module not found.' });
  const v = moduleInput(req.body || {}, m);
  if (v.error) return res.status(400).json({ error: v.error });
  db.prepare("UPDATE course_modules SET title = ?, summary = ?, objectives_json = ?, is_mandatory = ?, status = ?, duration_hours = ?, updated_at = datetime('now') WHERE id = ?")
    .run(v.value.title, v.value.summary, v.value.objectives_json, v.value.is_mandatory, v.value.status, v.value.duration_hours, m.id);
  refreshCourse(m.course_id);
  A.logCourse(req.user, { courseId: m.course_id, action: 'academy_module_updated', entityType: 'course_module', entityId: m.id, summary: `Updated module "${v.value.title}"` });
  res.json({ message: 'Module saved.' });
});

function moduleHasStudentWork(moduleId) {
  return db.prepare(`
    SELECT (SELECT COUNT(*) FROM course_progress p JOIN course_lessons l ON l.id = p.lesson_id WHERE l.module_id = ?)
         + (SELECT COUNT(*) FROM course_quiz_attempts a JOIN course_quizzes q ON q.id = a.quiz_id WHERE q.module_id = ?)
         + (SELECT COUNT(*) FROM assignment_submissions s JOIN course_assignments x ON x.id = s.assignment_id WHERE x.module_id = ?) AS n
  `).get(moduleId, moduleId, moduleId).n > 0;
}

router.delete('/modules/:id', need('manage_academy_content'), (req, res) => {
  const m = getModule(id(req.params.id));
  if (!m) return res.status(404).json({ error: 'Module not found.' });
  if (moduleHasStudentWork(m.id)) return res.status(409).json({ error: 'Students have progress in this module, so it cannot be deleted. Set it to draft to hide it.' });
  const files = db.prepare('SELECT file_name FROM course_materials WHERE module_id = ?').all(m.id);
  db.prepare('DELETE FROM course_modules WHERE id = ?').run(m.id);
  files.forEach(f => M.removeFile(f.file_name));
  refreshCourse(m.course_id);
  A.logCourse(req.user, { courseId: m.course_id, action: 'academy_module_deleted', entityType: 'course_module', entityId: m.id, summary: `Deleted module "${m.title}"` });
  res.json({ message: 'Module deleted.' });
});

function reorder(table, scopeCol, scopeId, ids) {
  const current = db.prepare(`SELECT id FROM ${table} WHERE ${scopeCol} = ?`).all(scopeId).map(r => r.id).sort((a, b) => a - b);
  const given = Array.isArray(ids) ? ids.map(Number) : [];
  if (given.length !== current.length || [...given].sort((a, b) => a - b).some((v, i) => v !== current[i])) return false;
  const stmt = db.prepare(`UPDATE ${table} SET sort_order = ? WHERE id = ?`);
  db.transaction(() => given.forEach((gid, i) => stmt.run(i + 1, gid)))();
  return true;
}

router.patch('/courses/:id/modules/order', need('manage_academy_content'), (req, res) => {
  const c = A.getCourse(id(req.params.id));
  if (!c) return res.status(404).json({ error: 'Course not found.' });
  if (!reorder('course_modules', 'course_id', c.id, req.body?.ids)) return res.status(400).json({ error: 'Send every module of this course, in the new order.' });
  refreshCourse(c.id);
  A.logCourse(req.user, { courseId: c.id, action: 'academy_modules_reordered', entityType: 'course', entityId: c.id, summary: `Reordered modules of "${c.title}"` });
  res.json({ message: 'Order saved.' });
});

/* ==========================================================================
   Lessons
   ========================================================================== */
const RUN_LANGS = ['python', 'javascript'];
// Code examples are only displayed, never run, so they may show more languages.
const SHOW_LANGS = [...RUN_LANGS, 'bash', 'yaml', 'dockerfile', 'groovy', 'html', 'css', 'sql', 'text'];
function lessonInput(b, existing = {}) {
  const pick = (k, d = '') => (b[k] === undefined ? (existing[k] ?? d) : b[k]);
  const title = cleanText(pick('title'), 'Lesson title', 150);
  const summary = cleanText(pick('summary'), 'Summary', 1000);
  const content = cleanText(pick('content'), 'Notes', 60000);
  const instructions = cleanText(pick('activity_instructions'), 'Activity instructions', 5000);
  const err = firstError(title, summary, content, instructions);
  if (err) return { error: err };
  if (title.value.length < 3) return { error: 'Give the lesson a title.' };
  const type = pick('lesson_type', 'reading');
  if (!['reading', 'video', 'practical'].includes(type)) return { error: 'Choose a lesson type.' };
  const minutes = intIn(pick('duration_minutes', 10), 1, 600, 'Duration (minutes)');
  if (minutes.error) return minutes;
  const code = String(pick('code_example') || '');
  if (code.length > 20000) return { error: 'Code example must be 20,000 characters or fewer.' };
  const video = A.normalizeVideoUrl(pick('video_url'));
  if (video.error) return { error: video.error };
  if (type === 'video' && !video.value) return { error: 'A video lesson needs a video link (YouTube, Vimeo or an .mp4 file).' };
  let check = pick('activity_check', 'none');
  if (!['none', 'auto', 'submit'].includes(check)) return { error: 'Choose how the practical activity is checked.' };
  if (type === 'practical' && check === 'none') return { error: 'A practical lesson needs an activity: checked automatically, or submitted for the record.' };
  const wanted = pick('activity_language', 'python');
  if (wanted === 'text' && check === 'auto') return { error: 'Written work cannot be checked automatically. Choose "Submitted for the record", or a programming language.' };
  const lang = RUN_LANGS.includes(wanted) || wanted === 'text' ? wanted : 'python'; // 'text' is a written worksheet
  const starter = String(pick('activity_starter_code') || '');
  const stdin = String(pick('activity_stdin') || '');
  const expected = String(pick('activity_expected_output') || '');
  if (starter.length > 20000 || stdin.length > 5000 || expected.length > 5000) return { error: 'Activity code, input or expected output is too long.' };
  if (check !== 'none' && instructions.value.length < 10) return { error: 'Write the activity instructions.' };
  if (check === 'auto' && !expected.trim()) return { error: 'An automatically checked activity needs the expected output.' };
  if (type !== 'practical' && check !== 'none' && !instructions.value) check = 'none';
  const status = pick('status', 'published');
  if (!['draft', 'published'].includes(status)) return { error: 'Choose draft or published.' };
  return {
    value: {
      title: title.value, lesson_type: type, summary: summary.value, content: content.value, code_example: code,
      code_language: SHOW_LANGS.includes(pick('code_language', 'python')) ? pick('code_language', 'python') : 'python',
      video_url: video.value, duration_minutes: minutes.value, activity_check: check, activity_instructions: instructions.value,
      activity_starter_code: starter, activity_language: lang, activity_stdin: stdin, activity_expected_output: expected,
      is_mandatory: bool(b.is_mandatory, existing.is_mandatory ?? 1), status
    }
  };
}

router.post('/modules/:id/lessons', need('manage_academy_content'), (req, res) => {
  const m = getModule(id(req.params.id));
  if (!m) return res.status(404).json({ error: 'Module not found.' });
  const v = lessonInput(req.body || {});
  if (v.error) return res.status(400).json({ error: v.error });
  const order = db.prepare('SELECT COALESCE(MAX(sort_order), 0) + 1 n FROM course_lessons WHERE module_id = ?').get(m.id).n;
  const cols = Object.keys(v.value);
  const lid = db.prepare(`INSERT INTO course_lessons (module_id, course_id, sort_order, ${cols.join(', ')}) VALUES (@module_id, @course_id, @sort_order, ${cols.map(c => '@' + c).join(', ')})`)
    .run({ ...v.value, module_id: m.id, course_id: m.course_id, sort_order: order }).lastInsertRowid;
  refreshCourse(m.course_id);
  A.logCourse(req.user, { courseId: m.course_id, action: 'academy_lesson_created', entityType: 'course_lesson', entityId: lid, summary: `Added lesson "${v.value.title}" to "${m.title}"` });
  res.status(201).json({ message: 'Lesson added.', id: lid });
});

const getLesson = (lid) => db.prepare('SELECT * FROM course_lessons WHERE id = ?').get(lid);

router.get('/lessons/:id', anyAcademy, (req, res) => {
  const l = getLesson(id(req.params.id));
  if (!l) return res.status(404).json({ error: 'Lesson not found.' });
  const video = A.normalizeVideoUrl(l.video_url);
  res.json({ lesson: { ...l, video_embed: video.embed || '' } });
});

router.put('/lessons/:id', need('manage_academy_content'), (req, res) => {
  const l = getLesson(id(req.params.id));
  if (!l) return res.status(404).json({ error: 'Lesson not found.' });
  const v = lessonInput(req.body || {}, l);
  if (v.error) return res.status(400).json({ error: v.error });
  const cols = Object.keys(v.value);
  db.prepare(`UPDATE course_lessons SET ${cols.map(k => `${k} = @${k}`).join(', ')}, updated_at = datetime('now') WHERE id = @id`).run({ ...v.value, id: l.id });
  refreshCourse(l.course_id);
  A.logCourse(req.user, { courseId: l.course_id, action: 'academy_lesson_updated', entityType: 'course_lesson', entityId: l.id, summary: `Updated lesson "${v.value.title}"` });
  res.json({ message: 'Lesson saved.' });
});

router.delete('/lessons/:id', need('manage_academy_content'), (req, res) => {
  const l = getLesson(id(req.params.id));
  if (!l) return res.status(404).json({ error: 'Lesson not found.' });
  const used = db.prepare('SELECT COUNT(*) n FROM course_progress WHERE lesson_id = ?').get(l.id).n;
  if (used) return res.status(409).json({ error: 'Students have opened this lesson, so it cannot be deleted. Set it to draft to hide it.' });
  db.prepare('DELETE FROM course_lessons WHERE id = ?').run(l.id);
  refreshCourse(l.course_id);
  A.logCourse(req.user, { courseId: l.course_id, action: 'academy_lesson_deleted', entityType: 'course_lesson', entityId: l.id, summary: `Deleted lesson "${l.title}"` });
  res.json({ message: 'Lesson deleted.' });
});

router.patch('/modules/:id/lessons/order', need('manage_academy_content'), (req, res) => {
  const m = getModule(id(req.params.id));
  if (!m) return res.status(404).json({ error: 'Module not found.' });
  if (!reorder('course_lessons', 'module_id', m.id, req.body?.ids)) return res.status(400).json({ error: 'Send every lesson of this module, in the new order.' });
  A.logCourse(req.user, { courseId: m.course_id, action: 'academy_lessons_reordered', entityType: 'course_module', entityId: m.id, summary: `Reordered lessons of "${m.title}"` });
  res.json({ message: 'Order saved.' });
});

/* ==========================================================================
   Study materials (PDF notes and video files per module)
   ========================================================================== */
function materialInput(b, existing = {}) {
  const title = cleanText(b.title ?? existing.title, 'Title', 150);
  const description = cleanText(b.description ?? existing.description, 'Description', 1000);
  const err = firstError(title, description);
  if (err) return { error: err };
  const status = b.status ?? existing.status ?? 'published';
  if (!['draft', 'published'].includes(status)) return { error: 'Choose draft or published.' };
  return { value: { title: title.value, description: description.value, status } };
}

/** Loads the module first, so the stored file name carries its course. */
function materialModule(req, res, next) {
  const m = getModule(id(req.params.id));
  if (!m) return res.status(404).json({ error: 'Module not found.' });
  req.materialModule = m;
  req.materialCourseId = m.course_id;
  next();
}

router.post('/modules/:id/materials', need('manage_academy_content'), materialModule, async (req, res) => {
  const m = req.materialModule;
  const got = await M.receiveMaterial(req, res);
  if (got.error) return res.status(400).json({ error: got.error });
  const fallbackTitle = path.basename(got.file.originalname, path.extname(got.file.originalname)).replace(/[_-]+/g, ' ').trim();
  const v = materialInput({ ...req.body, title: (req.body?.title || '').trim() || fallbackTitle });
  if (v.error || v.value.title.length < 3) {
    M.removeFile(got.file.filename);
    return res.status(400).json({ error: v.error || 'Give the material a title of at least 3 characters.' });
  }
  const order = db.prepare('SELECT COALESCE(MAX(sort_order), 0) + 1 n FROM course_materials WHERE module_id = ?').get(m.id).n;
  const mid = db.prepare(`
    INSERT INTO course_materials (course_id, module_id, title, description, kind, file_name, original_name, mime_type, size_bytes, sort_order, status, uploaded_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(m.course_id, m.id, v.value.title, v.value.description, got.kind, got.file.filename, String(got.file.originalname).slice(0, 200),
    got.mime, got.file.size, order, v.value.status, req.user.id).lastInsertRowid;
  A.logCourse(req.user, { courseId: m.course_id, action: 'academy_material_uploaded', entityType: 'course_material', entityId: mid, summary: `Uploaded ${got.kind === 'pdf' ? 'PDF' : 'video'} "${v.value.title}" to "${m.title}"` });
  res.status(201).json({ message: `${got.kind === 'pdf' ? 'PDF' : 'Video'} uploaded.`, id: mid });
});

const getMaterial = (mid) => db.prepare('SELECT * FROM course_materials WHERE id = ?').get(mid);

router.put('/materials/:id', need('manage_academy_content'), (req, res) => {
  const x = getMaterial(id(req.params.id));
  if (!x) return res.status(404).json({ error: 'Material not found.' });
  const v = materialInput(req.body || {}, x);
  if (v.error) return res.status(400).json({ error: v.error });
  if (v.value.title.length < 3) return res.status(400).json({ error: 'Give the material a title of at least 3 characters.' });
  db.prepare("UPDATE course_materials SET title = ?, description = ?, status = ?, updated_at = datetime('now') WHERE id = ?")
    .run(v.value.title, v.value.description, v.value.status, x.id);
  A.logCourse(req.user, { courseId: x.course_id, action: 'academy_material_updated', entityType: 'course_material', entityId: x.id, summary: `Updated material "${v.value.title}"` });
  res.json({ message: 'Material saved.' });
});

router.delete('/materials/:id', need('manage_academy_content'), (req, res) => {
  const x = getMaterial(id(req.params.id));
  if (!x) return res.status(404).json({ error: 'Material not found.' });
  db.prepare('DELETE FROM course_materials WHERE id = ?').run(x.id);
  M.removeFile(x.file_name);
  A.logCourse(req.user, { courseId: x.course_id, action: 'academy_material_deleted', entityType: 'course_material', entityId: x.id, summary: `Deleted material "${x.title}"` });
  res.json({ message: 'Material deleted.' });
});

/* ==========================================================================
   Assignments
   ========================================================================== */
function assignmentInput(b, courseId, existing = {}) {
  const pick = (k, d) => (b[k] === undefined ? (existing[k] ?? d) : b[k]);
  const title = cleanText(pick('title', ''), 'Assignment title', 150);
  const instructions = cleanText(pick('instructions', ''), 'Instructions', 8000);
  const maxM = intIn(pick('max_marks', 10), 1, 1000, 'Maximum marks');
  const passM = intIn(pick('pass_marks', 5), 0, 1000, 'Pass marks');
  const dueDays = intIn(pick('due_days', null), 1, 365, 'Days to complete', { optional: true });
  const dueAt = dateTimeOrNull(pick('due_at', null), 'Due date');
  const maxSub = intIn(pick('max_submissions', 3), 1, 10, 'Submissions allowed');
  const err = firstError(title, instructions, maxM, passM, dueDays, dueAt, maxSub);
  if (err) return { error: err };
  if (title.value.length < 3) return { error: 'Give the assignment a title.' };
  if (instructions.value.length < 10) return { error: 'Write the assignment instructions.' };
  if (passM.value > maxM.value) return { error: 'Pass marks cannot be more than maximum marks.' };
  const type = pick('submission_type', 'code');
  if (!['text', 'link', 'code', 'text_link'].includes(type)) return { error: 'Choose a submission type.' };
  let moduleId = pick('module_id', null);
  moduleId = moduleId === '' || moduleId === null ? null : Number(moduleId);
  if (moduleId && !db.prepare('SELECT 1 FROM course_modules WHERE id = ? AND course_id = ?').get(moduleId, courseId)) return { error: 'Choose a module of this course.' };
  const status = pick('status', 'published');
  if (!['draft', 'published'].includes(status)) return { error: 'Choose draft or published.' };
  return {
    value: {
      module_id: moduleId, title: title.value, instructions: instructions.value, submission_type: type,
      max_marks: maxM.value, pass_marks: passM.value, due_days: dueDays.value, due_at: dueAt.value && dueAt.value.length === 10 ? `${dueAt.value} 23:59:59` : dueAt.value,
      allow_late: bool(b.allow_late, existing.allow_late ?? 1), max_submissions: maxSub.value,
      is_mandatory: bool(b.is_mandatory, existing.is_mandatory ?? 1), status
    }
  };
}

router.post('/courses/:id/assignments', need('manage_academy_content'), (req, res) => {
  const c = A.getCourse(id(req.params.id));
  if (!c) return res.status(404).json({ error: 'Course not found.' });
  const v = assignmentInput(req.body || {}, c.id);
  if (v.error) return res.status(400).json({ error: v.error });
  const cols = Object.keys(v.value);
  const order = db.prepare('SELECT COALESCE(MAX(sort_order), 0) + 1 n FROM course_assignments WHERE course_id = ?').get(c.id).n;
  const aid = db.prepare(`INSERT INTO course_assignments (course_id, sort_order, ${cols.join(', ')}) VALUES (@course_id, @sort_order, ${cols.map(k => '@' + k).join(', ')})`)
    .run({ ...v.value, course_id: c.id, sort_order: order }).lastInsertRowid;
  refreshCourse(c.id);
  A.logCourse(req.user, { courseId: c.id, action: 'academy_assignment_created', entityType: 'course_assignment', entityId: aid, summary: `Added assignment "${v.value.title}"` });
  res.status(201).json({ message: 'Assignment added.', id: aid });
});

const getAssignment = (aid) => db.prepare('SELECT * FROM course_assignments WHERE id = ?').get(aid);

router.put('/assignments/:id', need('manage_academy_content'), (req, res) => {
  const a = getAssignment(id(req.params.id));
  if (!a) return res.status(404).json({ error: 'Assignment not found.' });
  const v = assignmentInput(req.body || {}, a.course_id, a);
  if (v.error) return res.status(400).json({ error: v.error });
  const cols = Object.keys(v.value);
  db.prepare(`UPDATE course_assignments SET ${cols.map(k => `${k} = @${k}`).join(', ')}, updated_at = datetime('now') WHERE id = @id`).run({ ...v.value, id: a.id });
  refreshCourse(a.course_id);
  A.logCourse(req.user, { courseId: a.course_id, action: 'academy_assignment_updated', entityType: 'course_assignment', entityId: a.id, summary: `Updated assignment "${v.value.title}"` });
  res.json({ message: 'Assignment saved.' });
});

router.delete('/assignments/:id', need('manage_academy_content'), (req, res) => {
  const a = getAssignment(id(req.params.id));
  if (!a) return res.status(404).json({ error: 'Assignment not found.' });
  if (db.prepare('SELECT COUNT(*) n FROM assignment_submissions WHERE assignment_id = ?').get(a.id).n) {
    return res.status(409).json({ error: 'Students have submitted work for this assignment, so it cannot be deleted. Set it to draft to hide it.' });
  }
  db.prepare('DELETE FROM course_assignments WHERE id = ?').run(a.id);
  refreshCourse(a.course_id);
  A.logCourse(req.user, { courseId: a.course_id, action: 'academy_assignment_deleted', entityType: 'course_assignment', entityId: a.id, summary: `Deleted assignment "${a.title}"` });
  res.json({ message: 'Assignment deleted.' });
});

/* ==========================================================================
   Module quizzes and the final examination
   ========================================================================== */
function assessmentSettings(b, existing, { exam }) {
  const pick = (k, d) => (b[k] === undefined ? (existing?.[k] ?? d) : b[k]);
  const title = cleanText(pick('title', ''), 'Title', 150);
  const instructions = cleanText(pick('instructions', ''), 'Instructions', 4000);
  const pass = numIn(pick('pass_pct', exam ? 70 : 60), 1, 100, 'Pass percentage');
  const attempts = intIn(pick('max_attempts', exam ? 2 : 3), 1, 20, 'Attempts allowed');
  const minutes = intIn(pick('time_limit_minutes', exam ? 60 : 15), 1, 300, 'Time limit (minutes)');
  const per = intIn(pick('questions_per_attempt', null), 1, 200, 'Questions per attempt', { optional: true });
  const from = exam ? dateTimeOrNull(pick('available_from', null), 'Opens') : { value: null };
  const until = exam ? dateTimeOrNull(pick('available_until', null), 'Closes') : { value: null };
  const err = firstError(title, instructions, pass, attempts, minutes, per, from, until);
  if (err) return { error: err };
  if (title.value.length < 3) return { error: 'Give it a title.' };
  if (from.value && until.value && from.value >= until.value) return { error: 'The closing time must be after the opening time.' };
  const status = pick('status', 'published');
  if (!['draft', 'published'].includes(status)) return { error: 'Choose draft or published.' };
  const out = {
    title: title.value, instructions: instructions.value, pass_pct: pass.value, max_attempts: attempts.value,
    time_limit_minutes: minutes.value, questions_per_attempt: per.value, shuffle_questions: bool(b.shuffle_questions, existing?.shuffle_questions ?? 1), status
  };
  if (exam) {
    out.available_from = from.value && from.value.length === 10 ? `${from.value} 00:00:00` : from.value;
    out.available_until = until.value && until.value.length === 10 ? `${until.value} 23:59:59` : until.value;
  } else {
    out.is_mandatory = bool(b.is_mandatory, existing?.is_mandatory ?? 1);
  }
  return { value: out };
}

router.put('/modules/:id/quiz', need('manage_academy_quizzes'), (req, res) => {
  const m = getModule(id(req.params.id));
  if (!m) return res.status(404).json({ error: 'Module not found.' });
  const existing = db.prepare('SELECT * FROM course_quizzes WHERE module_id = ?').get(m.id);
  const v = assessmentSettings(req.body || {}, existing, { exam: false });
  if (v.error) return res.status(400).json({ error: v.error });
  const cols = Object.keys(v.value);
  let qid;
  if (existing) {
    db.prepare(`UPDATE course_quizzes SET ${cols.map(k => `${k} = @${k}`).join(', ')}, updated_at = datetime('now') WHERE id = @id`).run({ ...v.value, id: existing.id });
    qid = existing.id;
  } else {
    qid = db.prepare(`INSERT INTO course_quizzes (course_id, module_id, ${cols.join(', ')}) VALUES (@course_id, @module_id, ${cols.map(k => '@' + k).join(', ')})`)
      .run({ ...v.value, course_id: m.course_id, module_id: m.id }).lastInsertRowid;
  }
  refreshCourse(m.course_id);
  A.logCourse(req.user, { courseId: m.course_id, action: existing ? 'academy_quiz_updated' : 'academy_quiz_created', entityType: 'course_quiz', entityId: qid, summary: `${existing ? 'Updated' : 'Created'} quiz "${v.value.title}" (pass ${v.value.pass_pct}%, ${v.value.max_attempts} attempts)` });
  res.json({ message: 'Quiz settings saved.', id: qid });
});

router.delete('/quizzes/:id', need('manage_academy_quizzes'), (req, res) => {
  const q = db.prepare('SELECT * FROM course_quizzes WHERE id = ?').get(id(req.params.id));
  if (!q) return res.status(404).json({ error: 'Quiz not found.' });
  if (db.prepare('SELECT COUNT(*) n FROM course_quiz_attempts WHERE quiz_id = ?').get(q.id).n) {
    return res.status(409).json({ error: 'Students have taken this quiz, so it cannot be deleted. Set it to draft to hide it.' });
  }
  db.prepare('DELETE FROM course_quizzes WHERE id = ?').run(q.id);
  refreshCourse(q.course_id);
  A.logCourse(req.user, { courseId: q.course_id, action: 'academy_quiz_deleted', entityType: 'course_quiz', entityId: q.id, summary: `Deleted quiz "${q.title}"` });
  res.json({ message: 'Quiz deleted.' });
});

router.put('/courses/:id/exam', need('manage_academy_exams'), (req, res) => {
  const c = A.getCourse(id(req.params.id));
  if (!c) return res.status(404).json({ error: 'Course not found.' });
  const existing = db.prepare('SELECT * FROM course_final_exams WHERE course_id = ?').get(c.id);
  const v = assessmentSettings(req.body || {}, existing, { exam: true });
  if (v.error) return res.status(400).json({ error: v.error });
  const cols = Object.keys(v.value);
  let eid;
  if (existing) {
    db.prepare(`UPDATE course_final_exams SET ${cols.map(k => `${k} = @${k}`).join(', ')}, updated_at = datetime('now') WHERE id = @id`).run({ ...v.value, id: existing.id });
    eid = existing.id;
  } else {
    eid = db.prepare(`INSERT INTO course_final_exams (course_id, ${cols.join(', ')}) VALUES (@course_id, ${cols.map(k => '@' + k).join(', ')})`).run({ ...v.value, course_id: c.id }).lastInsertRowid;
  }
  refreshCourse(c.id);
  A.logCourse(req.user, { courseId: c.id, action: existing ? 'academy_exam_updated' : 'academy_exam_created', entityType: 'course_final_exam', entityId: eid, summary: `${existing ? 'Updated' : 'Created'} final examination "${v.value.title}" (pass ${v.value.pass_pct}%, ${v.value.max_attempts} attempts)` });
  res.json({ message: 'Examination settings saved.', id: eid });
});

/* ---- questions ---- */
function questionInput(b, existing = {}) {
  const pick = (k, d) => (b[k] === undefined ? (existing[k] ?? d) : b[k]);
  const text = cleanText(pick('question_text', ''), 'Question', 2000);
  const explanation = cleanText(pick('explanation', ''), 'Explanation', 2000);
  const err = firstError(text, explanation);
  if (err) return { error: err };
  if (text.value.length < 5) return { error: 'Write the question.' };
  const snippet = String(pick('code_snippet', '') || '');
  if (snippet.length > 4000) return { error: 'Code snippet must be 4,000 characters or fewer.' };
  const rawOpts = b.options !== undefined ? b.options : A.parseJson(existing.options_json || '[]', []);
  const options = (Array.isArray(rawOpts) ? rawOpts : []).map(o => String(o ?? '').trim());
  if (options.length < 2 || options.length > 6 || options.some(o => !o || o.length > 500)) return { error: 'Give 2 to 6 answer options, none empty.' };
  if (new Set(options.map(o => o.toLowerCase())).size !== options.length) return { error: 'Answer options must all be different.' };
  const correct = Number(pick('correct_index', 0));
  if (!Number.isInteger(correct) || correct < 0 || correct >= options.length) return { error: 'Choose the correct answer.' };
  const marks = numIn(pick('marks', 1), 0.5, 20, 'Marks');
  if (marks.error) return marks;
  const difficulty = ['Easy', 'Medium', 'Hard'].includes(pick('difficulty', 'Easy')) ? pick('difficulty', 'Easy') : 'Easy';
  return { value: { question_text: text.value, code_snippet: snippet, options_json: JSON.stringify(options), correct_index: correct, marks: marks.value, explanation: explanation.value, difficulty, is_active: bool(b.is_active, existing.is_active ?? 1) } };
}

function questionParent(q) {
  if (q.quiz_id) {
    const p = db.prepare('SELECT * FROM course_quizzes WHERE id = ?').get(q.quiz_id);
    return { kind: 'quiz', parent: p, perm: 'manage_academy_quizzes' };
  }
  const p = db.prepare('SELECT * FROM course_final_exams WHERE id = ?').get(q.exam_id);
  return { kind: 'exam', parent: p, perm: 'manage_academy_exams' };
}

function addQuestion(kind) {
  return (req, res) => {
    const table = kind === 'quiz' ? 'course_quizzes' : 'course_final_exams';
    const parent = db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(id(req.params.id));
    if (!parent) return res.status(404).json({ error: kind === 'quiz' ? 'Quiz not found.' : 'Examination not found.' });
    const v = questionInput(req.body || {});
    if (v.error) return res.status(400).json({ error: v.error });
    const col = kind === 'quiz' ? 'quiz_id' : 'exam_id';
    const order = db.prepare(`SELECT COALESCE(MAX(sort_order), 0) + 1 n FROM course_quiz_questions WHERE ${col} = ?`).get(parent.id).n;
    const cols = Object.keys(v.value);
    const qid = db.prepare(`INSERT INTO course_quiz_questions (${col}, sort_order, ${cols.join(', ')}) VALUES (@pid, @sort_order, ${cols.map(k => '@' + k).join(', ')})`)
      .run({ ...v.value, pid: parent.id, sort_order: order }).lastInsertRowid;
    refreshCourse(parent.course_id);
    A.logCourse(req.user, { courseId: parent.course_id, action: `academy_${kind}_question_added`, entityType: 'course_question', entityId: qid, summary: `Added a question to "${parent.title}"` });
    res.status(201).json({ message: 'Question added.', id: qid });
  };
}
router.post('/quizzes/:id/questions', need('manage_academy_quizzes'), addQuestion('quiz'));
router.post('/exams/:id/questions', need('manage_academy_exams'), addQuestion('exam'));

const questionUsed = (qid) => ['course_quiz_attempts', 'course_exam_attempts']
  .some(t => db.prepare(`SELECT 1 FROM ${t} WHERE question_ids_json LIKE ? LIMIT 1`).get(`%"q":${qid},%`));

router.put('/questions/:id', (req, res) => {
  const q = db.prepare('SELECT * FROM course_quiz_questions WHERE id = ?').get(id(req.params.id));
  if (!q) return res.status(404).json({ error: 'Question not found.' });
  const { parent, perm, kind } = questionParent(q);
  if (!can(req.user, perm)) return res.status(403).json({ error: 'You do not have permission to perform this action.' });
  const v = questionInput(req.body || {}, q);
  if (v.error) return res.status(400).json({ error: v.error });
  const cols = Object.keys(v.value);
  db.prepare(`UPDATE course_quiz_questions SET ${cols.map(k => `${k} = @${k}`).join(', ')}, updated_at = datetime('now') WHERE id = @id`).run({ ...v.value, id: q.id });
  refreshCourse(parent.course_id);
  A.logCourse(req.user, { courseId: parent.course_id, action: `academy_${kind}_question_updated`, entityType: 'course_question', entityId: q.id, summary: `Updated a question in "${parent.title}"`, details: Number(q.correct_index) !== v.value.correct_index ? { answer_key_changed: true } : null });
  res.json({ message: 'Question saved.' });
});

router.delete('/questions/:id', (req, res) => {
  const q = db.prepare('SELECT * FROM course_quiz_questions WHERE id = ?').get(id(req.params.id));
  if (!q) return res.status(404).json({ error: 'Question not found.' });
  const { parent, perm, kind } = questionParent(q);
  if (!can(req.user, perm)) return res.status(403).json({ error: 'You do not have permission to perform this action.' });
  // Questions already shown to a student stay (switched off) so past attempts keep their record.
  if (questionUsed(q.id)) {
    db.prepare("UPDATE course_quiz_questions SET is_active = 0, updated_at = datetime('now') WHERE id = ?").run(q.id);
  } else {
    db.prepare('DELETE FROM course_quiz_questions WHERE id = ?').run(q.id);
  }
  refreshCourse(parent.course_id);
  A.logCourse(req.user, { courseId: parent.course_id, action: `academy_${kind}_question_removed`, entityType: 'course_question', entityId: q.id, summary: `Removed a question from "${parent.title}"` });
  res.json({ message: questionUsed(q.id) ? 'Question switched off. It stays in past attempts.' : 'Question deleted.' });
});

/* ---- attempts and extra attempts ---- */
router.get('/attempts', need('manage_academy_quizzes', 'manage_academy_exams', 'view_academy_reports'), (req, res) => {
  const courseId = id(req.query.course_id);
  const kind = req.query.kind === 'exam' ? 'exam' : req.query.kind === 'quiz' ? 'quiz' : null;
  const quiz = (!kind || kind === 'quiz') ? db.prepare(`
    SELECT 'quiz' AS kind, a.id, a.quiz_id AS ref_id, q.title, q.course_id, a.student_id, u.name AS student_name, s.roll_no,
           a.attempt_no, a.status, a.score, a.max_score, a.percentage, a.passed, a.started_at, a.submitted_at
    FROM course_quiz_attempts a JOIN course_quizzes q ON q.id = a.quiz_id JOIN users u ON u.id = a.student_id LEFT JOIN students s ON s.user_id = a.student_id
    WHERE (? IS NULL OR q.course_id = ?)
  `).all(courseId, courseId) : [];
  const exam = (!kind || kind === 'exam') ? db.prepare(`
    SELECT 'exam' AS kind, a.id, a.exam_id AS ref_id, x.title, x.course_id, a.student_id, u.name AS student_name, s.roll_no,
           a.attempt_no, a.status, a.score, a.max_score, a.percentage, a.passed, a.started_at, a.submitted_at
    FROM course_exam_attempts a JOIN course_final_exams x ON x.id = a.exam_id JOIN users u ON u.id = a.student_id LEFT JOIN students s ON s.user_id = a.student_id
    WHERE (? IS NULL OR x.course_id = ?)
  `).all(courseId, courseId) : [];
  const attempts = [...quiz, ...exam].sort((a, b) => String(b.started_at).localeCompare(String(a.started_at))).slice(0, 500);
  const grants = db.prepare(`
    SELECT g.*, u.name AS student_name, gb.name AS granted_by_name FROM course_attempt_grants g
    JOIN users u ON u.id = g.student_id LEFT JOIN users gb ON gb.id = g.granted_by ORDER BY g.id DESC LIMIT 100
  `).all();
  res.json({ attempts, grants });
});

router.post('/attempt-grants', (req, res) => {
  const b = req.body || {};
  const kind = b.kind === 'exam' ? 'exam' : b.kind === 'quiz' ? 'quiz' : null;
  if (!kind) return res.status(400).json({ error: 'Choose a quiz or the final examination.' });
  if (!can(req.user, kind === 'quiz' ? 'manage_academy_quizzes' : 'manage_academy_exams')) return res.status(403).json({ error: 'You do not have permission to perform this action.' });
  const parent = db.prepare(`SELECT * FROM ${kind === 'quiz' ? 'course_quizzes' : 'course_final_exams'} WHERE id = ?`).get(id(b.ref_id));
  if (!parent) return res.status(404).json({ error: 'Assessment not found.' });
  const sid = id(b.student_id);
  const e = sid && A.getEnrollmentFor(parent.course_id, sid);
  if (!e) return res.status(404).json({ error: 'That student is not enrolled in this course.' });
  const extra = intIn(b.extra ?? 1, 1, 5, 'Extra attempts');
  const reason = cleanText(b.reason, 'Reason', 500);
  if (extra.error || reason.error) return res.status(400).json({ error: extra.error || reason.error });
  if (reason.value.length < 5) return res.status(400).json({ error: 'Give a short reason for the extra attempt.' });
  const gid = db.prepare('INSERT INTO course_attempt_grants (kind, ref_id, student_id, extra, reason, granted_by) VALUES (?, ?, ?, ?, ?, ?)')
    .run(kind, parent.id, sid, extra.value, reason.value, req.user.id).lastInsertRowid;
  A.refreshEnrollment(e.id);
  A.logCourse(req.user, { courseId: parent.course_id, studentId: sid, action: 'academy_attempt_granted', entityType: 'attempt_grant', entityId: gid, summary: `Granted ${extra.value} extra attempt(s) on "${parent.title}"`, details: { reason: reason.value } });
  notify(sid, 'Extra attempt granted', `You can take "${parent.title}" ${extra.value} more time${extra.value === 1 ? '' : 's'}.`, `#/academy/courses/${parent.course_id}`);
  res.status(201).json({ message: 'Extra attempt granted.' });
});

/* ==========================================================================
   Enrolments
   ========================================================================== */
const ENROLLMENT_SORTS = {
  student: 'u.name COLLATE NOCASE', course: 'c.title COLLATE NOCASE', status: 'e.status', how: 'e.source',
  progress: 'e.progress_pct', enrolled: 'e.enrolled_at', due: 'e.due_date', active: 'e.last_activity_at'
};
router.get('/enrollments', need('manage_academy_enrollments', 'view_academy_reports'), (req, res) => {
  const p = readPage(req.query, ENROLLMENT_SORTS);
  const courseId = id(req.query.course_id);
  const status = ['active', 'completed', 'dropped', 'suspended'].includes(req.query.status) ? req.query.status : null;
  const q = `%${String(req.query.q || '').trim().slice(0, 60).replace(/[%_\\]/g, '\\$&')}%`;
  const args = [courseId, courseId, status, status, q, q, q];
  const from = `
    FROM course_enrollments e JOIN users u ON u.id = e.student_id LEFT JOIN students s ON s.user_id = e.student_id
    JOIN courses c ON c.id = e.course_id LEFT JOIN users ab ON ab.id = e.assigned_by
    WHERE (? IS NULL OR e.course_id = ?) AND (? IS NULL OR e.status = ?)
      AND (u.name LIKE ? ESCAPE '\\' OR u.email LIKE ? ESCAPE '\\' OR IFNULL(s.roll_no, '') LIKE ? ESCAPE '\\')`;
  const cut = p ? paging(p, db.prepare(`SELECT COUNT(*) ${from}`).pluck().get(...args)) : { limit: 1000, offset: 0 };
  const rows = db.prepare(`
    SELECT e.*, u.name AS student_name, u.email, s.roll_no, s.department, s.batch_year, c.title AS course_title, c.code AS course_code,
           ab.name AS assigned_by_name ${from}
    ORDER BY ${orderBy(p, ENROLLMENT_SORTS, 'e.enrolled_at DESC, e.id DESC')} LIMIT ? OFFSET ?
  `).all(...args, cut.limit, cut.offset);
  res.json({ enrollments: rows, paging: cut.info });
});

router.get('/enrollments/:id', need('manage_academy_enrollments', 'view_academy_reports', 'approve_academy_certificates', 'evaluate_academy_assignments'), (req, res) => {
  const e = db.prepare('SELECT * FROM course_enrollments WHERE id = ?').get(id(req.params.id));
  if (!e) return res.status(404).json({ error: 'Enrolment not found.' });
  A.sweepExpired('quiz', e.student_id);
  A.sweepExpired('exam', e.student_id);
  const state = A.refreshEnrollment(e.id);
  const student = db.prepare(`
    SELECT u.id, u.name, u.email, s.roll_no, s.department, s.programme, s.batch_year
    FROM users u LEFT JOIN students s ON s.user_id = u.id WHERE u.id = ?
  `).get(e.student_id);
  const course = A.getCourse(e.course_id);
  const logs = db.prepare(`
    SELECT l.*, u.name AS actor_name FROM course_activity_logs l LEFT JOIN users u ON u.id = l.actor_id
    WHERE l.course_id = ? AND l.student_id = ? ORDER BY l.id DESC LIMIT 60
  `).all(e.course_id, e.student_id);
  res.json({ enrollment: db.prepare('SELECT * FROM course_enrollments WHERE id = ?').get(e.id), student, course: { id: course.id, title: course.title, code: course.code }, state, logs });
});

router.get('/students', need('manage_academy_enrollments'), (req, res) => {
  const courseId = id(req.query.course_id);
  const q = `%${String(req.query.q || '').trim().slice(0, 60)}%`;
  const dept = String(req.query.department || '');
  const batch = Number(req.query.batch_year) || null;
  const rows = db.prepare(`
    SELECT u.id, u.name, u.email, s.roll_no, s.department, s.programme, s.batch_year,
           (SELECT status FROM course_enrollments e WHERE e.student_id = u.id AND e.course_id = ?) AS enrollment_status
    FROM users u JOIN students s ON s.user_id = u.id
    WHERE u.role = 'student' AND u.status = 'active'
      AND (u.name LIKE ? OR u.email LIKE ? OR IFNULL(s.roll_no, '') LIKE ?)
      AND (? = '' OR s.department = ?) AND (? IS NULL OR s.batch_year = ?)
    ORDER BY s.department, u.name LIMIT 500
  `).all(courseId || 0, q, q, q, dept, dept, batch, batch);
  res.json({ students: rows });
});

router.post('/courses/:id/assign', need('manage_academy_enrollments'), (req, res) => {
  const c = A.getCourse(id(req.params.id));
  if (!c) return res.status(404).json({ error: 'Course not found.' });
  if (c.status !== 'published') return res.status(409).json({ error: 'Publish the course before assigning students to it.' });
  const ids = [...new Set((Array.isArray(req.body?.student_ids) ? req.body.student_ids : []).map(Number).filter(n => Number.isInteger(n) && n > 0))];
  if (!ids.length) return res.status(400).json({ error: 'Choose at least one student.' });
  if (ids.length > 500) return res.status(400).json({ error: 'Assign at most 500 students at a time.' });
  const due = dateTimeOrNull(req.body?.due_date, 'Due date');
  const note = cleanText(req.body?.note, 'Note', 500);
  if (due.error || note.error) return res.status(400).json({ error: due.error || note.error });
  const dueDate = due.value ? due.value.slice(0, 10) : null;

  const isStudent = db.prepare("SELECT u.id, u.name FROM users u JOIN students s ON s.user_id = u.id WHERE u.id = ? AND u.role = 'student' AND u.status = 'active'");
  const result = { assigned: [], reactivated: [], skipped: [], invalid: [] };
  db.transaction(() => {
    for (const sid of ids) {
      const s = isStudent.get(sid);
      if (!s) { result.invalid.push(sid); continue; }
      const e = A.getEnrollmentFor(c.id, sid);
      if (e && e.status !== 'dropped') { result.skipped.push(sid); continue; }
      if (e) {
        db.prepare("UPDATE course_enrollments SET status = 'active', source = 'assigned', assigned_by = ?, assigned_note = ?, due_date = ?, updated_at = datetime('now') WHERE id = ?")
          .run(req.user.id, note.value, dueDate, e.id);
        result.reactivated.push(sid);
      } else {
        db.prepare("INSERT INTO course_enrollments (course_id, student_id, status, source, assigned_by, assigned_note, due_date) VALUES (?, ?, 'active', 'assigned', ?, ?, ?)")
          .run(c.id, sid, req.user.id, note.value, dueDate);
        result.assigned.push(sid);
      }
    }
  })();
  const fresh = [...result.assigned, ...result.reactivated];
  for (const sid of fresh) {
    const e = A.getEnrollmentFor(c.id, sid);
    A.refreshEnrollment(e.id);
    A.logCourse(req.user, { courseId: c.id, studentId: sid, action: 'academy_student_assigned', entityType: 'enrollment', entityId: e.id, summary: `Assigned to "${c.title}"${dueDate ? ` (complete by ${dueDate})` : ''}` });
  }
  if (fresh.length) {
    notifyMany(fresh, 'New course assigned', `The Academy office enrolled you in "${c.title}"${dueDate ? `. Complete it by ${dueDate}` : ''}.${note.value ? ` Note: ${note.value}` : ''}`, `#/academy/courses/${c.id}`);
  }
  res.json({
    message: `${fresh.length} student${fresh.length === 1 ? '' : 's'} enrolled${result.skipped.length ? `; ${result.skipped.length} already enrolled` : ''}${result.invalid.length ? `; ${result.invalid.length} not found` : ''}.`,
    ...Object.fromEntries(Object.entries(result).map(([k, v]) => [k, v.length]))
  });
});

router.patch('/enrollments/:id', need('manage_academy_enrollments'), (req, res) => {
  const e = db.prepare('SELECT e.*, c.title FROM course_enrollments e JOIN courses c ON c.id = e.course_id WHERE e.id = ?').get(id(req.params.id));
  if (!e) return res.status(404).json({ error: 'Enrolment not found.' });
  const b = req.body || {};
  const changes = [];
  if (b.status !== undefined) {
    if (!['active', 'suspended', 'dropped'].includes(b.status)) return res.status(400).json({ error: 'Choose active, suspended or dropped.' });
    if (e.status === 'completed') return res.status(409).json({ error: 'This student has completed the course; the enrolment can no longer change.' });
    if (b.status !== e.status) changes.push(['status', b.status]);
  }
  if (b.due_date !== undefined) {
    const d = dateTimeOrNull(b.due_date, 'Due date');
    if (d.error) return res.status(400).json({ error: d.error });
    changes.push(['due_date', d.value ? d.value.slice(0, 10) : null]);
  }
  if (!changes.length) return res.json({ message: 'Nothing to change.' });
  db.prepare(`UPDATE course_enrollments SET ${changes.map(([k]) => `${k} = ?`).join(', ')}, updated_at = datetime('now') WHERE id = ?`).run(...changes.map(([, v]) => v), e.id);
  A.refreshEnrollment(e.id);
  const summary = changes.map(([k, v]) => `${k.replace('_', ' ')} → ${v ?? 'none'}`).join(', ');
  A.logCourse(req.user, { courseId: e.course_id, studentId: e.student_id, action: 'academy_enrollment_updated', entityType: 'enrollment', entityId: e.id, summary: `Enrolment updated: ${summary}` });
  const st = changes.find(([k]) => k === 'status');
  if (st) notify(e.student_id, 'Course enrolment updated', st[1] === 'suspended' ? `Your enrolment in "${e.title}" is on hold.` : st[1] === 'active' ? `Your enrolment in "${e.title}" is active again.` : `You were removed from "${e.title}".`, `#/academy/my-learning`);
  res.json({ message: 'Enrolment updated.' });
});

/* ==========================================================================
   Assignment and project evaluation
   ========================================================================== */
router.get('/submissions', need('evaluate_academy_assignments'), (req, res) => {
  const p = readPage(req.query);
  const status = ['submitted', 'approved', 'revision_required', 'rejected'].includes(req.query.status) ? req.query.status : null;
  const courseId = id(req.query.course_id);
  const from = `
    FROM assignment_submissions s
    JOIN course_assignments a ON a.id = s.assignment_id JOIN courses c ON c.id = a.course_id
    LEFT JOIN course_modules m ON m.id = a.module_id JOIN users u ON u.id = s.student_id
    LEFT JOIN students st ON st.user_id = s.student_id LEFT JOIN users rb ON rb.id = s.reviewed_by
    WHERE (? IS NULL OR s.status = ?) AND (? IS NULL OR a.course_id = ?)
      AND s.version = (SELECT MAX(version) FROM assignment_submissions x WHERE x.assignment_id = s.assignment_id AND x.student_id = s.student_id)`;
  const args = [status, status, courseId, courseId];
  const cut = p ? paging(p, db.prepare(`SELECT COUNT(*) ${from}`).pluck().get(...args)) : { limit: 500, offset: 0 };
  const rows = db.prepare(`
    SELECT s.*, a.title AS assignment_title, a.instructions, a.submission_type, a.max_marks, a.pass_marks, a.course_id,
           c.title AS course_title, m.title AS module_title, u.name AS student_name, st.roll_no, st.department, rb.name AS reviewer_name ${from}
    ORDER BY s.status = 'submitted' DESC, s.submitted_at ASC, s.id ASC LIMIT ? OFFSET ?
  `).all(...args, cut.limit, cut.offset);
  const reviews = db.prepare(`
    SELECT r.*, u.name AS reviewer_name FROM assignment_reviews r LEFT JOIN users u ON u.id = r.reviewer_id
    WHERE r.submission_id IN (SELECT id FROM assignment_submissions WHERE assignment_id IN (SELECT assignment_id FROM assignment_submissions WHERE id IN (${rows.map(() => '?').join(',') || 'NULL'})))
    ORDER BY r.id DESC
  `).all(...rows.map(r => r.id));
  const history = rows.length ? db.prepare(`
    SELECT s.id, s.assignment_id, s.student_id, s.version, s.status, s.marks, s.submitted_at FROM assignment_submissions s
    WHERE (s.assignment_id || ':' || s.student_id) IN (${rows.map(() => '?').join(',')}) ORDER BY s.version DESC
  `).all(...rows.map(r => `${r.assignment_id}:${r.student_id}`)) : [];
  res.json({
    paging: cut.info,
    submissions: rows.map(r => ({
      ...r,
      history: history.filter(h => h.assignment_id === r.assignment_id && h.student_id === r.student_id && h.id !== r.id)
        .map(h => ({ ...h, reviews: reviews.filter(x => x.submission_id === h.id) })),
      reviews: reviews.filter(x => x.submission_id === r.id)
    }))
  });
});

function reviewInput(b, maxMarks, passMarks) {
  const decision = b.decision;
  if (!['approved', 'revision_required', 'rejected'].includes(decision)) return { error: 'Choose approve, ask for revision or reject.' };
  const feedback = cleanText(b.feedback, 'Feedback', 4000);
  if (feedback.error) return feedback;
  if (decision !== 'approved' && feedback.value.length < 10) return { error: 'Tell the student what to improve (at least 10 characters).' };
  let marks = null;
  if (b.marks !== undefined && b.marks !== null && b.marks !== '') {
    const m = numIn(b.marks, 0, maxMarks, 'Marks');
    if (m.error) return m;
    marks = m.value;
  }
  if (decision === 'approved') {
    if (marks === null) return { error: 'Enter the marks awarded.' };
    if (marks < passMarks) return { error: `Marks are below the pass mark (${passMarks}). Ask for a revision instead, or award at least ${passMarks}.` };
  }
  return { value: { decision, feedback: feedback.value, marks } };
}

router.post('/submissions/:id/review', need('evaluate_academy_assignments'), (req, res) => {
  const s = db.prepare(`
    SELECT s.*, a.title, a.max_marks, a.pass_marks, a.course_id FROM assignment_submissions s
    JOIN course_assignments a ON a.id = s.assignment_id WHERE s.id = ?
  `).get(id(req.params.id));
  if (!s) return res.status(404).json({ error: 'Submission not found.' });
  const latest = db.prepare('SELECT MAX(version) v FROM assignment_submissions WHERE assignment_id = ? AND student_id = ?').get(s.assignment_id, s.student_id).v;
  if (s.version !== latest) return res.status(409).json({ error: 'The student has sent a newer version. Review that one.' });
  if (s.status !== 'submitted') return res.status(409).json({ error: 'This submission has already been reviewed.' });
  const v = reviewInput(req.body || {}, s.max_marks, s.pass_marks);
  if (v.error) return res.status(400).json({ error: v.error });
  let changed = 0;
  db.transaction(() => {
    changed = db.prepare("UPDATE assignment_submissions SET status = ?, marks = ?, reviewed_at = datetime('now'), reviewed_by = ? WHERE id = ? AND status = 'submitted'")
      .run(v.value.decision, v.value.marks, req.user.id, s.id).changes;
    if (changed) db.prepare('INSERT INTO assignment_reviews (submission_id, reviewer_id, decision, marks, feedback) VALUES (?, ?, ?, ?, ?)').run(s.id, req.user.id, v.value.decision, v.value.marks, v.value.feedback);
  })();
  if (!changed) return res.status(409).json({ error: 'This submission was reviewed a moment ago.' });
  A.refreshEnrollment(s.enrollment_id);
  const label = { approved: 'approved', revision_required: 'needs revision', rejected: 'not accepted' }[v.value.decision];
  A.logCourse(req.user, { courseId: s.course_id, studentId: s.student_id, action: `academy_assignment_${v.value.decision}`, entityType: 'assignment_submission', entityId: s.id, summary: `Assignment "${s.title}" v${s.version} ${label}${v.value.marks !== null ? ` (${v.value.marks}/${s.max_marks})` : ''}` });
  notify(s.student_id, `Assignment ${label}`, `"${s.title}": ${v.value.feedback || 'Reviewed by the Academy office.'}`, '#/academy/assignments');
  res.json({ message: `Assignment ${label}.` });
});

router.get('/projects', need('evaluate_academy_assignments'), (req, res) => {
  const pg = readPage(req.query);
  const status = ['submitted', 'approved', 'revision_required', 'rejected'].includes(req.query.status) ? req.query.status : null;
  const cut = pg ? paging(pg, db.prepare('SELECT COUNT(*) FROM course_projects p JOIN courses c ON c.id = p.course_id JOIN users u ON u.id = p.student_id WHERE (? IS NULL OR p.status = ?)').pluck().get(status, status)) : { limit: 500, offset: 0 };
  const rows = db.prepare(`
    SELECT p.*, c.title AS course_title, c.project_title, c.project_brief, c.project_max_marks, c.project_pass_marks, c.project_requirements_json,
           u.name AS student_name, st.roll_no, st.department, sp.title AS showcase_title
    FROM course_projects p JOIN courses c ON c.id = p.course_id JOIN users u ON u.id = p.student_id
    LEFT JOIN students st ON st.user_id = p.student_id LEFT JOIN student_projects sp ON sp.id = p.showcase_project_id
    WHERE (? IS NULL OR p.status = ?) ORDER BY p.status = 'submitted' DESC, p.submitted_at ASC, p.id ASC LIMIT ? OFFSET ?
  `).all(status, status, cut.limit, cut.offset);
  const reviews = db.prepare('SELECT r.*, u.name AS reviewer_name FROM course_project_reviews r LEFT JOIN users u ON u.id = r.reviewer_id WHERE r.project_id IN (SELECT value FROM json_each(?)) ORDER BY r.id DESC').all(JSON.stringify(rows.map(r => r.id)));
  res.json({ paging: cut.info, projects: rows.map(p => ({ ...p, project_requirements: A.parseJson(p.project_requirements_json, []), reviews: reviews.filter(r => r.project_id === p.id) })) });
});

router.post('/projects/:id/review', need('evaluate_academy_assignments'), (req, res) => {
  const p = db.prepare('SELECT p.*, c.title AS course_title, c.project_max_marks, c.project_pass_marks FROM course_projects p JOIN courses c ON c.id = p.course_id WHERE p.id = ?').get(id(req.params.id));
  if (!p) return res.status(404).json({ error: 'Project not found.' });
  if (p.status !== 'submitted') return res.status(409).json({ error: 'This project has already been reviewed.' });
  const v = reviewInput(req.body || {}, p.project_max_marks, p.project_pass_marks);
  if (v.error) return res.status(400).json({ error: v.error });
  let changed = 0;
  db.transaction(() => {
    changed = db.prepare("UPDATE course_projects SET status = ?, marks = ?, reviewed_at = datetime('now'), reviewed_by = ? WHERE id = ? AND status = 'submitted'")
      .run(v.value.decision, v.value.marks, req.user.id, p.id).changes;
    if (changed) db.prepare('INSERT INTO course_project_reviews (project_id, version, reviewer_id, decision, marks, feedback) VALUES (?, ?, ?, ?, ?, ?)').run(p.id, p.version, req.user.id, v.value.decision, v.value.marks, v.value.feedback);
  })();
  if (!changed) return res.status(409).json({ error: 'This project was reviewed a moment ago.' });
  A.refreshEnrollment(p.enrollment_id);
  const label = { approved: 'approved', revision_required: 'needs revision', rejected: 'not accepted' }[v.value.decision];
  A.logCourse(req.user, { courseId: p.course_id, studentId: p.student_id, action: `academy_project_${v.value.decision}`, entityType: 'course_project', entityId: p.id, summary: `Final project "${p.title}" v${p.version} ${label}${v.value.marks !== null ? ` (${v.value.marks}/${p.project_max_marks})` : ''}` });
  notify(p.student_id, `Final project ${label}`, `"${p.title}" for ${p.course_title}: ${v.value.feedback || 'Reviewed by the Academy office.'}`, `#/academy/courses/${p.course_id}`);
  res.json({ message: `Project ${label}.` });
});

/* ==========================================================================
   Certificate approval
   ========================================================================== */
const REQUEST_SORTS = { student: 'u.name COLLATE NOCASE', course: 'c.title COLLATE NOCASE', requested: 'r.requested_at', status: 'r.status', reviewer: 'rb.name COLLATE NOCASE' };
router.get('/certificate-requests', need('approve_academy_certificates', 'view_academy_reports'), (req, res) => {
  const p = readPage(req.query, REQUEST_SORTS);
  const status = ['pending', 'approved', 'rejected', 'cancelled'].includes(req.query.status) ? req.query.status : null;
  const cut = p ? paging(p, db.prepare('SELECT COUNT(*) FROM certificate_requests r JOIN courses c ON c.id = r.course_id JOIN users u ON u.id = r.student_id WHERE (? IS NULL OR r.status = ?)').pluck().get(status, status)) : { limit: 500, offset: 0 };
  const rows = db.prepare(`
    SELECT r.*, c.title AS course_title, c.code AS course_code, u.name AS student_name, u.email, st.roll_no, st.department, st.batch_year,
           rb.name AS reviewer_name, x.certificate_code
    FROM certificate_requests r JOIN courses c ON c.id = r.course_id JOIN users u ON u.id = r.student_id
    LEFT JOIN students st ON st.user_id = r.student_id LEFT JOIN users rb ON rb.id = r.reviewed_by
    LEFT JOIN certificates x ON x.id = r.certificate_id
    WHERE (? IS NULL OR r.status = ?) ORDER BY ${orderBy(p, REQUEST_SORTS, "r.status = 'pending' DESC, r.requested_at DESC, r.id DESC")} LIMIT ? OFFSET ?
  `).all(status, status, cut.limit, cut.offset);
  res.json({ paging: cut.info, requests: rows.map(r => ({ ...r, snapshot: A.parseJson(r.eligibility_json, {}) })) });
});

router.get('/certificate-requests/:id', need('approve_academy_certificates', 'view_academy_reports'), (req, res) => {
  const r = db.prepare(`
    SELECT r.*, c.title AS course_title, u.name AS student_name, u.email, st.roll_no, st.department, st.programme, st.batch_year, rb.name AS reviewer_name
    FROM certificate_requests r JOIN courses c ON c.id = r.course_id JOIN users u ON u.id = r.student_id
    LEFT JOIN students st ON st.user_id = r.student_id LEFT JOIN users rb ON rb.id = r.reviewed_by WHERE r.id = ?
  `).get(id(req.params.id));
  if (!r) return res.status(404).json({ error: 'Request not found.' });
  A.sweepExpired('quiz', r.student_id);
  A.sweepExpired('exam', r.student_id);
  const live = A.refreshEnrollment(r.enrollment_id);
  const project = db.prepare('SELECT title, repo_url, demo_url, status, marks, version FROM course_projects WHERE course_id = ? AND student_id = ?').get(r.course_id, r.student_id) || null;
  const history = db.prepare(`
    SELECT r2.id, r2.status, r2.requested_at, r2.reviewed_at, r2.officer_feedback, u.name AS reviewer_name
    FROM certificate_requests r2 LEFT JOIN users u ON u.id = r2.reviewed_by
    WHERE r2.course_id = ? AND r2.student_id = ? AND r2.id <> ? ORDER BY r2.id DESC
  `).all(r.course_id, r.student_id, r.id);
  const logs = db.prepare(`
    SELECT l.*, u.name AS actor_name FROM course_activity_logs l LEFT JOIN users u ON u.id = l.actor_id
    WHERE l.course_id = ? AND l.student_id = ? ORDER BY l.id DESC LIMIT 40
  `).all(r.course_id, r.student_id);
  res.json({ request: { ...r, snapshot: A.parseJson(r.eligibility_json, {}) }, live, project, history, logs });
});

router.post('/certificate-requests/:id/approve', need('approve_academy_certificates'), (req, res) => {
  const r = db.prepare('SELECT * FROM certificate_requests WHERE id = ?').get(id(req.params.id));
  if (!r) return res.status(404).json({ error: 'Request not found.' });
  if (r.status !== 'pending') return res.status(409).json({ error: `This request is already ${r.status}.` });
  const course = A.getCourse(r.course_id);
  if (!course.certificate_enabled) return res.status(409).json({ error: 'This course no longer awards certificates.' });

  // Eligibility is checked again now, against the database, before issuing.
  A.sweepExpired('quiz', r.student_id);
  A.sweepExpired('exam', r.student_id);
  const state = A.refreshEnrollment(r.enrollment_id);
  if (!state || !state.eligible) {
    return res.status(409).json({ error: 'The student no longer meets every requirement. Reject the request with feedback, or wait until they do.', checks: state?.checks || [] });
  }
  // A course set to issue automatically may just have issued it during the check above.
  const already = db.prepare("SELECT certificate_code FROM certificates WHERE request_id = ? AND status = 'issued'").get(r.id);
  if (already) return res.json({ message: `Certificate ${already.certificate_code} was issued automatically.`, certificate_code: already.certificate_code });
  const out = A.issueCertificate({ enrollmentId: r.enrollment_id, requestId: r.id, actor: req.user, state });
  if (!out.cert) return res.status(out.status).json({ error: out.error });
  const cert = out.cert;
  // Generate and store the PDF now; if storing fails it is rebuilt on download.
  writeCertificatePdf(cert, verifyUrlFor(req, cert.certificate_code));
  res.json({ message: `Certificate ${cert.certificate_code} issued.`, certificate_code: cert.certificate_code });
});

router.post('/certificate-requests/:id/reject', need('approve_academy_certificates'), (req, res) => {
  const r = db.prepare('SELECT r.*, c.title FROM certificate_requests r JOIN courses c ON c.id = r.course_id WHERE r.id = ?').get(id(req.params.id));
  if (!r) return res.status(404).json({ error: 'Request not found.' });
  if (r.status !== 'pending') return res.status(409).json({ error: `This request is already ${r.status}.` });
  const fb = cleanText(req.body?.feedback, 'Feedback', 2000);
  if (fb.error) return res.status(400).json({ error: fb.error });
  if (fb.value.length < 10) return res.status(400).json({ error: 'Explain to the student why the request is rejected (at least 10 characters).' });
  const changed = db.prepare("UPDATE certificate_requests SET status = 'rejected', reviewed_by = ?, reviewed_at = datetime('now'), officer_feedback = ? WHERE id = ? AND status = 'pending'")
    .run(req.user.id, fb.value, r.id).changes;
  if (!changed) return res.status(409).json({ error: 'This request was reviewed a moment ago.' });
  A.logCourse(req.user, { courseId: r.course_id, studentId: r.student_id, action: 'academy_certificate_rejected', entityType: 'certificate_request', entityId: r.id, summary: `Rejected certificate request for "${r.title}"`, details: { feedback: fb.value } });
  notify(r.student_id, 'Certificate request not approved', `"${r.title}": ${fb.value}`, `#/academy/certificates`);
  res.json({ message: 'Request rejected. The student has been told why.' });
});

const CERTIFICATE_SORTS = { code: 'x.certificate_code', student: 'x.student_name COLLATE NOCASE', course: 'x.course_title COLLATE NOCASE', issued: 'x.issue_date', status: 'x.status', verified: 'x.verification_count' };
/** Every issued certificate. q matches the student's name or ID (roll number), the certificate ID or the course. */
router.get('/certificates', need('approve_academy_certificates', 'view_academy_reports'), (req, res) => {
  const q = `%${String(req.query.q || '').trim().slice(0, 60).replace(/[%_\\]/g, '\\$&')}%`;
  const p = readPage(req.query, CERTIFICATE_SORTS);
  const status = ['issued', 'revoked'].includes(req.query.status) ? req.query.status : null;
  const courseId = id(req.query.course_id);
  const from = `
    FROM certificates x LEFT JOIN students st ON st.user_id = x.student_id LEFT JOIN users rv ON rv.id = x.revoked_by
    WHERE (x.student_name LIKE @q ESCAPE '\\' OR x.certificate_code LIKE @q ESCAPE '\\' OR x.course_title LIKE @q ESCAPE '\\'
           OR x.student_roll_no LIKE @q ESCAPE '\\' OR st.roll_no LIKE @q ESCAPE '\\')
      AND (@status IS NULL OR x.status = @status) AND (@course IS NULL OR x.course_id = @course)`;
  const args = { q, status, course: courseId };
  const cut = p ? paging(p, db.prepare(`SELECT COUNT(*) ${from}`).pluck().get(args)) : { limit: 1000, offset: 0 };
  const rows = db.prepare(`
    SELECT x.*, COALESCE(x.student_roll_no, st.roll_no) AS roll_no, st.department, rv.name AS revoked_by_name ${from}
    ORDER BY ${orderBy(p, CERTIFICATE_SORTS, 'x.id DESC')} LIMIT @limit OFFSET @offset
  `).all({ ...args, limit: cut.limit, offset: cut.offset });
  const totals = db.prepare(`
    SELECT COUNT(*) AS total, SUM(status = 'issued') AS issued, SUM(status = 'revoked') AS revoked,
           COALESCE(SUM(verification_count), 0) AS verifications
    FROM certificates
  `).get();
  const courses = db.prepare('SELECT DISTINCT course_id AS id, course_title AS title FROM certificates WHERE course_id IS NOT NULL ORDER BY course_title').all();
  res.json({ certificates: rows, totals, courses, paging: cut.info });
});

/**
 * Checks one certificate record against everything it depends on: the
 * request it was issued for, the student and the enrolment, and the stored
 * PDF's fingerprint. Read-only; nothing is changed.
 */
router.get('/certificates/:id/check', need('approve_academy_certificates', 'view_academy_reports'), (req, res) => {
  const c = db.prepare('SELECT * FROM certificates WHERE id = ?').get(id(req.params.id));
  if (!c) return res.status(404).json({ error: 'Certificate not found.' });
  const checks = [];
  const add = (label, ok, detail) => checks.push({ label, ok, detail });
  add('Certificate ID is well formed and unique', /^MESKC-[A-Z0-9]{1,8}-\d{4}-[A-Z0-9]{10}$/.test(c.certificate_code)
    && db.prepare('SELECT COUNT(*) n FROM certificates WHERE certificate_code = ?').get(c.certificate_code).n === 1, c.certificate_code);
  add('Status', c.status === 'issued', c.status === 'issued' ? 'Valid' : `Revoked ${c.revoked_at || ''}${c.revoke_reason ? `: ${c.revoke_reason}` : ''}`);
  const r = c.request_id ? db.prepare('SELECT status, certificate_id, reviewed_at FROM certificate_requests WHERE id = ?').get(c.request_id) : null;
  add('Issued through an approved request', !!r && r.status === 'approved' && r.certificate_id === c.id,
    r ? `Request #${c.request_id}, ${r.status}${r.reviewed_at ? ` on ${r.reviewed_at}` : ''}, by ${c.approved_by_name || 'unknown'}` : 'No request on record');
  const u = c.student_id ? db.prepare('SELECT u.name, s.roll_no FROM users u LEFT JOIN students s ON s.user_id = u.id WHERE u.id = ?').get(c.student_id) : null;
  add('Student account exists', !!u, u ? `${u.name}${u.roll_no ? ` (${u.roll_no})` : ''}` : 'The account was deleted; the certificate keeps the name it was issued with.');
  if (u) add('Name on the certificate matches the account', u.name === c.student_name ? true : null, u.name === c.student_name ? c.student_name : `Printed "${c.student_name}", account now "${u.name}"`);
  const e = c.enrollment_id ? db.prepare('SELECT status, completed_at FROM course_enrollments WHERE id = ?').get(c.enrollment_id) : null;
  add('Course completed', !!e && e.status === 'completed', e ? `Enrolment ${e.status}${e.completed_at ? `, completed ${e.completed_at}` : ''}` : 'Enrolment not found');
  let pdf = { ok: null, detail: 'Not generated yet; it is drawn on first download.' };
  if (c.pdf_path) {
    try {
      const buf = fs.readFileSync(path.join(CERT_DIR, path.basename(c.pdf_path)));
      const same = crypto.createHash('sha256').update(buf).digest('hex') === c.pdf_sha256;
      pdf = { ok: same, detail: same ? `Fingerprint ${c.pdf_sha256.slice(0, 16)}… matches${c.pdf_design === DESIGN_VERSION ? '' : '; drawn with an older design, redrawn on next download'}` : 'The stored file does not match its recorded fingerprint. It is redrawn from the record on next download.' };
    } catch (_) { pdf = { ok: null, detail: 'The stored file is missing; it is redrawn from the record on next download.' }; }
  }
  add('Stored PDF', pdf.ok, pdf.detail);
  add('Public verification', true, `${c.verification_count} check${c.verification_count === 1 ? '' : 's'}${c.last_verified_at ? `, last ${c.last_verified_at}` : ''}`);
  A.logCourse(req.user, { courseId: c.course_id, studentId: c.student_id, action: 'academy_certificate_checked', entityType: 'certificate', entityId: c.id, summary: `Checked the record of certificate ${c.certificate_code}` });
  res.json({ certificate_code: c.certificate_code, ok: checks.every(x => x.ok !== false), checks, verify_path: `/verify/${c.certificate_code}` });
});

/* ---------- Templates and signatories ---------- */
const CERT_SETTINGS = ['certificate_template', 'signatory_name', 'signatory_title', 'coordinator_name', 'coordinator_title', 'auto_issue_certificate', 'certificate_enabled'];
const canSetCertificates = (u) => can(u, 'manage_academy_courses') || can(u, 'approve_academy_certificates');

router.get('/certificate-templates', need('manage_academy_courses', 'approve_academy_certificates', 'view_academy_reports'), (req, res) => {
  const courses = db.prepare(`
    SELECT c.id, c.code, c.title, c.status, c.level, c.duration_hours, c.certificate_enabled, c.certificate_template, c.auto_issue_certificate,
      c.signatory_name, c.signatory_title, c.coordinator_name, c.coordinator_title,
      (SELECT COUNT(*) FROM certificates x WHERE x.course_id = c.id AND x.status = 'issued') AS issued,
      (SELECT COUNT(*) FROM certificate_requests r WHERE r.course_id = c.id AND r.status = 'pending') AS pending
    FROM courses c WHERE c.status <> 'archived' OR EXISTS (SELECT 1 FROM certificates x WHERE x.course_id = c.id)
    ORDER BY c.title
  `).all();
  res.json({ templates: Object.entries(TEMPLATES).map(([key, t]) => ({ key, ...t })), courses, can_edit: canSetCertificates(req.user) });
});

router.put('/courses/:id/certificate-settings', need('manage_academy_courses', 'approve_academy_certificates'), (req, res) => {
  const c = A.getCourse(id(req.params.id));
  if (!c) return res.status(404).json({ error: 'Course not found.' });
  const body = Object.fromEntries(CERT_SETTINGS.filter(k => req.body?.[k] !== undefined).map(k => [k, req.body[k]]));
  const v = courseInput(body, c);
  if (v.error) return res.status(400).json({ error: v.error });
  const vals = Object.fromEntries(CERT_SETTINGS.map(k => [k, v.value[k]]));
  db.prepare(`UPDATE courses SET ${CERT_SETTINGS.map(k => `${k} = @${k}`).join(', ')}, updated_by = @uid, updated_at = datetime('now') WHERE id = @id`)
    .run({ ...vals, uid: req.user.id, id: c.id });
  if (Number(c.certificate_enabled) !== Number(vals.certificate_enabled)) refreshCourse(c.id);
  const issued = !c.auto_issue_certificate && vals.auto_issue_certificate ? issueToCompleted(c.id) : 0;
  A.logCourse(req.user, {
    courseId: c.id, action: 'academy_certificate_settings_updated', entityType: 'course', entityId: c.id,
    summary: `Updated the certificate design and signatories of "${c.title}"`, details: { ...vals, issued_now: issued }
  });
  res.json({ message: issued ? `Saved. ${issued} certificate${issued === 1 ? '' : 's'} issued to students who had already completed the course.` : 'Certificate settings saved. They apply to certificates issued from now on.', issued });
});

/** Sample of a course's certificate, optionally with unsaved settings from the query string. Nothing is stored. */
function sampleCertificate(c, q = {}) {
  const pick = (k, max, fallback) => (typeof q[k] === 'string' ? q[k].replace(/[\u0000-\u001f]/g, '').trim().slice(0, max) : fallback);
  const year = new Date().getFullYear();
  const today = new Date().toISOString().slice(0, 10);
  const code = `MESKC-${c.code.toUpperCase()}-${year}-SAMPLE0000`;
  const coordinator = pick('coordinator_name', 100, c.coordinator_name);
  return {
    certificate_code: code, student_name: 'Student Name', student_roll_no: 'ROLL-NUMBER',
    course_title: c.title, course_level: c.level, duration_hours: c.duration_hours,
    started_on: `${year}-01-01`, completed_on: today, issue_date: today,
    signatory_name: pick('signatory_name', 100, c.signatory_name) || 'Principal',
    signatory_title: pick('signatory_title', 150, c.signatory_title),
    coordinator_name: coordinator, coordinator_title: coordinator ? pick('coordinator_title', 150, c.coordinator_title) : '',
    template_key: TEMPLATES[q.template] ? q.template : c.certificate_template, status: 'sample'
  };
}

router.get('/courses/:id/certificate-preview.svg', need('manage_academy_courses', 'approve_academy_certificates', 'view_academy_reports'), (req, res) => {
  const c = A.getCourse(id(req.params.id));
  if (!c) return res.status(404).json({ error: 'Course not found.' });
  const s = sampleCertificate(c, req.query);
  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  res.setHeader('Cache-Control', 'private, no-store');
  res.send(buildCertificateSvg(s, COLLEGE, verifyUrlFor(req, s.certificate_code), { showStatus: true }));
});

router.post('/certificates/:id/revoke', need('approve_academy_certificates'), (req, res) => {
  const c = db.prepare('SELECT * FROM certificates WHERE id = ?').get(id(req.params.id));
  if (!c) return res.status(404).json({ error: 'Certificate not found.' });
  if (c.status === 'revoked') return res.status(409).json({ error: 'This certificate is already revoked.' });
  const reason = cleanText(req.body?.reason, 'Reason', 1000);
  if (reason.error) return res.status(400).json({ error: reason.error });
  if (reason.value.length < 10) return res.status(400).json({ error: 'Give the reason for revoking (at least 10 characters).' });
  db.prepare("UPDATE certificates SET status = 'revoked', revoked_at = datetime('now'), revoked_by = ?, revoke_reason = ? WHERE id = ? AND status = 'issued'").run(req.user.id, reason.value, c.id);
  A.logCourse(req.user, { courseId: c.course_id, studentId: c.student_id, action: 'academy_certificate_revoked', entityType: 'certificate', entityId: c.id, summary: `Revoked certificate ${c.certificate_code}`, details: { reason: reason.value } });
  if (c.student_id) notify(c.student_id, 'Certificate revoked', `Your certificate ${c.certificate_code} for "${c.course_title}" was revoked: ${reason.value}`, '#/academy/certificates');
  res.json({ message: 'Certificate revoked. The verification page now shows it as revoked.' });
});

/** Preview of the certificate design with sample data (no record is created). */
router.get('/courses/:id/certificate-preview.pdf', need('manage_academy_courses', 'approve_academy_certificates'), (req, res) => {
  const c = A.getCourse(id(req.params.id));
  if (!c) return res.status(404).json({ error: 'Course not found.' });
  const s = sampleCertificate(c, req.query);
  const pdf = buildCertificatePdf(s, COLLEGE, verifyUrlFor(req, s.certificate_code), { showStatus: true });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="certificate-preview-${c.code}.pdf"`);
  res.send(pdf);
});

/* ==========================================================================
   Reports and audit log
   ========================================================================== */
function reportData(courseId) {
  const where = courseId ? 'WHERE e.course_id = ?' : '';
  const args = courseId ? [courseId] : [];
  const enrollments = db.prepare(`
    SELECT e.*, u.name AS student_name, u.email, s.roll_no, s.department, s.batch_year, c.title AS course_title
    FROM course_enrollments e JOIN users u ON u.id = e.student_id LEFT JOIN students s ON s.user_id = e.student_id
    JOIN courses c ON c.id = e.course_id ${where} ORDER BY c.title, u.name
  `).all(...args);
  const live = enrollments.filter(e => e.status !== 'dropped');
  const summary = {
    enrolled: live.length,
    active: live.filter(e => e.status === 'active').length,
    completed: live.filter(e => e.status === 'completed').length,
    dropped: enrollments.filter(e => e.status === 'dropped').length,
    self: live.filter(e => e.source === 'self').length,
    assigned: live.filter(e => e.source === 'assigned').length,
    avg_progress: live.length ? Math.round(live.reduce((n, e) => n + e.progress_pct, 0) / live.length * 10) / 10 : 0,
    certificates: db.prepare(`SELECT COUNT(*) n FROM certificates WHERE status = 'issued' ${courseId ? 'AND course_id = ?' : ''}`).get(...args).n
  };
  summary.completion_rate = summary.enrolled ? Math.round((summary.completed / summary.enrolled) * 1000) / 10 : 0;

  const modules = db.prepare(`
    SELECT m.id, m.title, m.sort_order, c.title AS course_title,
      (SELECT COUNT(*) FROM module_progress p JOIN course_enrollments e ON e.id = p.enrollment_id WHERE p.module_id = m.id AND e.status <> 'dropped' AND p.status = 'completed') AS completed,
      (SELECT COUNT(*) FROM module_progress p JOIN course_enrollments e ON e.id = p.enrollment_id WHERE p.module_id = m.id AND e.status <> 'dropped' AND p.status IN ('in_progress','completed')) AS started
    FROM course_modules m JOIN courses c ON c.id = m.course_id ${courseId ? 'WHERE m.course_id = ?' : ''} ORDER BY c.title, m.sort_order
  `).all(...args);
  const quizzes = db.prepare(`
    SELECT q.id, q.title, q.pass_pct, COUNT(a.id) AS attempts, COUNT(DISTINCT a.student_id) AS students,
           ROUND(AVG(a.percentage), 1) AS avg_pct, SUM(a.passed) AS passed
    FROM course_quizzes q LEFT JOIN course_quiz_attempts a ON a.quiz_id = q.id AND a.status <> 'in_progress'
    ${courseId ? 'WHERE q.course_id = ?' : ''} GROUP BY q.id ORDER BY q.course_id, q.id
  `).all(...args);
  const exams = db.prepare(`
    SELECT x.id, x.title, x.pass_pct, COUNT(a.id) AS attempts, COUNT(DISTINCT a.student_id) AS students,
           ROUND(AVG(a.percentage), 1) AS avg_pct, SUM(a.passed) AS passed, MAX(a.percentage) AS top_pct
    FROM course_final_exams x LEFT JOIN course_exam_attempts a ON a.exam_id = x.id AND a.status <> 'in_progress'
    ${courseId ? 'WHERE x.course_id = ?' : ''} GROUP BY x.id
  `).all(...args);
  const deptMap = new Map();
  for (const e of live) {
    const k = e.department || 'Not set';
    const d = deptMap.get(k) || { label: k, enrolled: 0, completed: 0 };
    d.enrolled++;
    if (e.status === 'completed') d.completed++;
    deptMap.set(k, d);
  }
  const monthMap = new Map();
  for (const e of enrollments) {
    const k = String(e.enrolled_at).slice(0, 7);
    monthMap.set(k, (monthMap.get(k) || 0) + 1);
  }
  const certs = db.prepare(`SELECT certificate_code, student_name, course_title, issue_date, status, approved_by_name, revoke_reason FROM certificates ${courseId ? 'WHERE course_id = ?' : ''} ORDER BY id DESC`).all(...args);
  return {
    summary, enrollments, modules, quizzes, exams, certificates: certs,
    departments: [...deptMap.values()].sort((a, b) => b.enrolled - a.enrolled),
    by_month: [...monthMap].sort().map(([label, value]) => ({ label, value }))
  };
}

router.get('/reports', need('view_academy_reports'), (req, res) => {
  const courseId = id(req.query.course_id);
  const d = reportData(courseId);
  res.json({ ...d, enrollments: d.enrollments.slice(0, 300).map(e => ({
    id: e.id, student_name: e.student_name, roll_no: e.roll_no, department: e.department, course_title: e.course_title,
    status: e.status, source: e.source, progress_pct: e.progress_pct, enrolled_at: e.enrolled_at, completed_at: e.completed_at, last_activity_at: e.last_activity_at
  })) });
});

router.get('/reports.xlsx', need('view_academy_reports'), (req, res) => {
  const courseId = id(req.query.course_id);
  const d = reportData(courseId);
  const s = d.summary;
  const buf = buildXlsx([
    { name: 'Summary', rows: [['Metric', 'Value'], ['Enrolled', s.enrolled], ['Active', s.active], ['Completed', s.completed], ['Dropped', s.dropped],
      ['Self-enrolled', s.self], ['Assigned', s.assigned], ['Average progress (%)', s.avg_progress], ['Completion rate (%)', s.completion_rate], ['Certificates issued', s.certificates]] },
    { name: 'Enrolments', rows: [['Student', 'Email', 'Roll no', 'Department', 'Batch', 'Course', 'Status', 'Source', 'Progress (%)', 'Enrolled', 'Completed', 'Last active'],
      ...d.enrollments.map(e => [e.student_name, e.email, e.roll_no || '', e.department || '', e.batch_year || '', e.course_title, e.status, e.source, e.progress_pct, e.enrolled_at, e.completed_at || '', e.last_activity_at || ''])] },
    { name: 'Modules', rows: [['Course', 'Module', 'Started', 'Completed'], ...d.modules.map(m => [m.course_title, m.title, m.started, m.completed])] },
    { name: 'Assessments', rows: [['Type', 'Title', 'Pass (%)', 'Attempts', 'Students', 'Average (%)', 'Passed attempts'],
      ...d.quizzes.map(q => ['Module quiz', q.title, q.pass_pct, q.attempts, q.students, q.avg_pct ?? '', q.passed || 0]),
      ...d.exams.map(x => ['Final examination', x.title, x.pass_pct, x.attempts, x.students, x.avg_pct ?? '', x.passed || 0])] },
    { name: 'Certificates', rows: [['Certificate ID', 'Student', 'Course', 'Issued', 'Status', 'Approved by', 'Revocation reason'],
      ...d.certificates.map(c => [c.certificate_code, c.student_name, c.course_title, c.issue_date, c.status, c.approved_by_name, c.revoke_reason || ''])] }
  ]);
  A.logCourse(req.user, { courseId, action: 'academy_report_exported', entityType: 'report', summary: 'Exported the Skill Academy report (XLSX)' });
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename="skill-academy-report.xlsx"');
  res.send(buf);
});

router.get('/logs', need('view_academy_reports'), (req, res) => {
  const courseId = id(req.query.course_id);
  const studentId = id(req.query.student_id);
  const limit = Math.min(500, Math.max(10, Number(req.query.limit) || 100));
  const logs = db.prepare(`
    SELECT l.*, u.name AS actor_name, s.name AS student_name, c.title AS course_title
    FROM course_activity_logs l LEFT JOIN users u ON u.id = l.actor_id LEFT JOIN users s ON s.id = l.student_id LEFT JOIN courses c ON c.id = l.course_id
    WHERE (? IS NULL OR l.course_id = ?) AND (? IS NULL OR l.student_id = ?)
    ORDER BY l.id DESC LIMIT ?
  `).all(courseId, courseId, studentId, studentId, limit);
  res.json({ logs });
});

module.exports = router;
