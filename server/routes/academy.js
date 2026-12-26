'use strict';
/* ==========================================================================
   MESKC Skill Academy — student and public routes (/api/academy)

   Students: catalogue, open enrolment, learning, practical activities,
   module quizzes, final examination, assignments, final project and
   certificate requests. Public: certificate verification.
   Staff management lives in academyManage.js (/api/academy/manage).
   ========================================================================== */
const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const rateLimit = require('express-rate-limit');
const db = require('../db');
const { requireRole, requireAuth } = require('../middleware/auth');
const { hasPermission } = require('../utils/activity');
const { notify, notifyMany } = require('../utils/notify');
const { cleanText, cleanUrl } = require('../utils/validate');
const { evaluateTestCases, detectRuntimes } = require('../utils/codeRunner');
const { toSvg } = require('../utils/qr');
const { buildCertificatePdf, buildCertificateSvg, DESIGN_VERSION } = require('../utils/certificatePdf');
const { COLLEGE, UPLOAD_DIR, PUBLIC_BASE_URL } = require('../config');
const A = require('../utils/academy');
const M = require('../utils/academyMaterials');

const router = express.Router();
const CERT_DIR = path.join(UPLOAD_DIR, 'academy_certificates');

const id = (v) => {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : null;
};
const isStaff = (u) => u && (u.role === 'admin' || u.role === 'officer');

/* ==========================================================================
   Public certificate verification (no sign-in)
   ========================================================================== */
const verifyLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => `verify:${req.ip}`,
  message: { error: 'Too many verification requests. Wait a minute and try again.' }
});

const CODE_RX = /^MESKC-[A-Z0-9]{1,8}-\d{4}-[A-Z0-9]{10}$/;

router.get('/verify/:code', verifyLimiter, (req, res) => {
  // Answers are never cached or indexed, so a revocation shows at once.
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  const code = String(req.params.code || '').trim().toUpperCase();
  if (!CODE_RX.test(code)) return res.status(404).json({ valid: false, error: 'No certificate has this ID. Check the ID and try again.' });
  const c = db.prepare('SELECT * FROM certificates WHERE certificate_code = ?').get(code);
  if (!c) return res.status(404).json({ valid: false, error: 'No certificate has this ID. Check the ID and try again.' });
  db.prepare("UPDATE certificates SET verification_count = verification_count + 1, last_verified_at = datetime('now') WHERE id = ?").run(c.id);
  // Only what is printed on the certificate itself: no email, roll number,
  // department, marks or any other profile data.
  res.json({
    valid: c.status === 'issued',
    certificate: {
      certificate_code: c.certificate_code,
      status: c.status,
      student_name: c.student_name,
      course_title: c.course_title,
      course_level: c.course_level,
      duration_hours: c.duration_hours,
      issue_date: c.issue_date,
      completed_on: c.completed_on || null,
      signatory_name: c.signatory_name,
      signatory_title: c.signatory_title,
      revoked_at: c.status === 'revoked' ? c.revoked_at : null,
      demo: !!c.is_demo,
      issuer: `${COLLEGE.name}, ${COLLEGE.place.split(',')[0]}`,
      programme: 'MESKC Skill Academy'
    }
  });
});

/* ==========================================================================
   Study materials: a PDF or video opened through a signed link
   (utils/academyMaterials.js). The link carries no sign-in header, so the
   viewer's access is checked again here, every time.
   ========================================================================== */
router.get('/materials/:id/file', (req, res) => {
  const mid = id(req.params.id);
  const userId = mid && M.verifyLink(mid, req.query);
  if (!userId) return res.status(403).json({ error: 'This link has expired. Open the material again from the course page.' });
  const x = db.prepare(`
    SELECT x.*, m.status AS module_status, c.status AS course_status
    FROM course_materials x JOIN course_modules m ON m.id = x.module_id JOIN courses c ON c.id = x.course_id WHERE x.id = ?
  `).get(mid);
  const user = db.prepare('SELECT id, role, status FROM users WHERE id = ?').get(userId);
  if (!x || !user || user.status !== 'active') return res.status(404).json({ error: 'Material not found.' });
  let allowed = false;
  if (user.role === 'student') {
    const e = myEnrollment(x.course_id, user.id);
    allowed = !!e && ['active', 'completed'].includes(e.status) && x.status === 'published' && x.module_status === 'published';
  } else if (user.role === 'admin') {
    allowed = true;
  } else if (user.role === 'officer') {
    const active = db.prepare('SELECT is_active FROM officers WHERE user_id = ?').get(user.id)?.is_active === 1;
    allowed = active && ['manage_academy_courses', 'manage_academy_content', 'view_academy_reports'].some(k => hasPermission(user, k));
  }
  if (!allowed) return res.status(404).json({ error: 'Material not found.' });
  const file = path.join(M.MATERIALS_DIR, path.basename(x.file_name));
  if (!fs.existsSync(file)) return res.status(410).json({ error: 'The file is missing on the server. Ask the Academy office to upload it again.' });
  const ext = path.extname(x.file_name);
  const safeName = `${x.title.replace(/[^A-Za-z0-9 ._-]+/g, '').replace(/\s+/g, '-').slice(0, 80) || 'material'}${ext}`;
  res.setHeader('Content-Disposition', `${req.query.download === '1' ? 'attachment' : 'inline'}; filename="${safeName}"`);
  res.setHeader('Cache-Control', 'private, max-age=3600');
  res.sendFile(file, { headers: { 'Content-Type': x.mime_type } });
});

/* ==========================================================================
   Everything below needs a signed-in user
   ========================================================================== */
router.use(requireAuth);

function verifyUrlFor(req, code) {
  const base = PUBLIC_BASE_URL || `${req.protocol}://${req.get('host')}`;
  return `${base}/verify/${code}`;
}

/** Writes the certificate PDF and records its hash. Returns the buffer. */
function writeCertificatePdf(cert, verifyUrl) {
  // The course completion date comes from the enrolment the certificate was issued for.
  const enrolment = !cert.completed_on && cert.enrollment_id ? db.prepare('SELECT completed_at FROM course_enrollments WHERE id = ?').get(cert.enrollment_id) : null;
  const pdf = buildCertificatePdf({ ...cert, completed_on: cert.completed_on || enrolment?.completed_at || null }, COLLEGE, verifyUrl);
  try {
    fs.mkdirSync(CERT_DIR, { recursive: true });
    const file = path.join(CERT_DIR, `${cert.certificate_code}.pdf`);
    fs.writeFileSync(file, pdf);
    db.prepare('UPDATE certificates SET pdf_path = ?, pdf_sha256 = ?, pdf_design = ? WHERE id = ?')
      .run(path.basename(file), crypto.createHash('sha256').update(pdf).digest('hex'), DESIGN_VERSION, cert.id);
  } catch (e) {
    console.error('Could not store certificate PDF', e); // served from memory; regenerated next time
  }
  return pdf;
}

/** Staff who may open any issued certificate. */
const canSeeAllCertificates = (u) => isStaff(u) && (hasPermission(u, 'approve_academy_certificates') || hasPermission(u, 'view_academy_reports'));

function certificateForViewer(req, code) {
  const c = db.prepare('SELECT * FROM certificates WHERE certificate_code = ?').get(String(code || '').toUpperCase());
  if (!c) return { status: 404, error: 'Certificate not found.' };
  const own = req.user.role === 'student' && c.student_id === req.user.id;
  if (!own && !canSeeAllCertificates(req.user)) return { status: 404, error: 'Certificate not found.' };
  return { cert: c };
}

router.get('/certificates/:code/pdf', (req, res) => {
  const { cert, status, error } = certificateForViewer(req, req.params.code);
  if (!cert) return res.status(status).json({ error });
  if (cert.status !== 'issued') return res.status(409).json({ error: 'This certificate was revoked and can no longer be downloaded.' });
  let pdf = null;
  if (cert.pdf_path && cert.pdf_design === DESIGN_VERSION) {
    try {
      const file = path.join(CERT_DIR, path.basename(cert.pdf_path));
      const buf = fs.readFileSync(file);
      if (crypto.createHash('sha256').update(buf).digest('hex') === cert.pdf_sha256) pdf = buf;
    } catch (_) { /* missing file: rebuilt below */ }
  }
  if (!pdf) pdf = writeCertificatePdf(cert, verifyUrlFor(req, cert.certificate_code));
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${cert.certificate_code}.pdf"`);
  res.setHeader('Cache-Control', 'private, no-store');
  res.send(pdf);
});

/** The certificate as SVG, drawn from the same layout as the PDF: for the preview and for printing. */
router.get('/certificates/:code/preview.svg', (req, res) => {
  const { cert, status, error } = certificateForViewer(req, req.params.code);
  if (!cert) return res.status(status).json({ error });
  const enrolment = !cert.completed_on && cert.enrollment_id ? db.prepare('SELECT completed_at FROM course_enrollments WHERE id = ?').get(cert.enrollment_id) : null;
  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  res.setHeader('Cache-Control', 'private, no-store');
  res.send(buildCertificateSvg({ ...cert, completed_on: cert.completed_on || enrolment?.completed_at || null }, COLLEGE,
    verifyUrlFor(req, cert.certificate_code), { showStatus: true }));
});

router.get('/certificates/:code/qr', (req, res) => {
  const { cert, status, error } = certificateForViewer(req, req.params.code);
  if (!cert) return res.status(status).json({ error });
  const url = verifyUrlFor(req, cert.certificate_code);
  res.json({ url, svg: toSvg(url, { title: `Verify certificate ${cert.certificate_code}` }) });
});

/* ==========================================================================
   Student area
   ========================================================================== */
const student = requireRole('student');

function myEnrollment(courseId, studentId) {
  return A.getEnrollmentFor(courseId, studentId);
}

/** The enrolment a learning action needs; refuses dropped or suspended ones. */
function activeEnrollment(res, courseId, studentId) {
  const e = myEnrollment(courseId, studentId);
  if (!e) { res.status(403).json({ error: 'Enrol in this course first.' }); return null; }
  if (e.status === 'dropped') { res.status(403).json({ error: 'You left this course. Enrol again to continue.' }); return null; }
  if (e.status === 'suspended') { res.status(403).json({ error: 'Your enrolment in this course is on hold. Contact the Academy office.' }); return null; }
  return e;
}

function courseCard(c, enrollment) {
  const counts = db.prepare(`
    SELECT (SELECT COUNT(*) FROM course_modules WHERE course_id = ? AND status = 'published') AS modules,
           (SELECT COUNT(*) FROM course_lessons l JOIN course_modules m ON m.id = l.module_id
             WHERE l.course_id = ? AND l.status = 'published' AND m.status = 'published') AS lessons,
           (SELECT COUNT(*) FROM course_enrollments WHERE course_id = ? AND status IN ('active','completed')) AS learners,
           (SELECT COUNT(*) FROM course_materials x JOIN course_modules m ON m.id = x.module_id
             WHERE x.course_id = ? AND x.status = 'published' AND m.status = 'published') AS materials
  `).get(c.id, c.id, c.id, c.id);
  return {
    id: c.id, code: c.code, title: c.title, subtitle: c.subtitle, description: c.description, level: c.level,
    category: c.category, duration_hours: c.duration_hours, accent: c.accent, open_enrollment: !!c.open_enrollment,
    course_type: c.course_type || '', delivery_mode: c.delivery_mode || 'Online', target_audience: c.target_audience || '',
    tech_stack: A.techStack(c.tech_stack_json), material_count: counts.materials,
    certificate_enabled: !!c.certificate_enabled, outcomes: A.parseJson(c.outcomes_json, []),
    module_count: counts.modules, lesson_count: counts.lessons, learner_count: counts.learners,
    enrollment: enrollment ? {
      id: enrollment.id, status: enrollment.status, source: enrollment.source, progress_pct: enrollment.progress_pct,
      enrolled_at: enrollment.enrolled_at, completed_at: enrollment.completed_at, due_date: enrollment.due_date
    } : null
  };
}

/** The first lesson not yet completed, in course order and not locked. */
function nextLesson(enrollment, state) {
  const structure = A.publishedStructure(enrollment.course_id);
  const done = new Set(db.prepare("SELECT lesson_id FROM course_progress WHERE enrollment_id = ? AND status = 'completed'").all(enrollment.id).map(r => r.lesson_id));
  for (const m of structure.modules) {
    const ms = state.modules.find(x => x.id === m.id);
    if (ms?.locked) break;
    const l = m.lessons.find(x => !done.has(x.id));
    if (l) return { id: l.id, title: l.title, module_title: m.title, module_index: ms?.index };
    if (ms?.quiz && ms.quiz.required && !ms.quiz.passed) return { quiz_id: ms.quiz.id, title: ms.quiz.title, module_title: m.title, module_index: ms.index };
  }
  const first = structure.modules[0]?.lessons[0];
  return first ? { id: first.id, title: first.title, module_title: structure.modules[0].title, module_index: 1, review: true } : null;
}

function sweepAll(studentId) {
  const touched = [...A.sweepExpired('quiz', studentId), ...A.sweepExpired('exam', studentId)];
  for (const e of new Set(touched)) A.refreshEnrollment(e);
}

/* ---------- Overview ---------- */
router.get('/overview', student, (req, res) => {
  sweepAll(req.user.id);
  const enrollments = db.prepare(`
    SELECT e.*, c.title, c.code, c.level, c.accent, c.status AS course_status
    FROM course_enrollments e JOIN courses c ON c.id = e.course_id
    WHERE e.student_id = ? ORDER BY COALESCE(e.last_activity_at, e.enrolled_at) DESC
  `).all(req.user.id);

  const learning = [];
  const deadlines = [];
  for (const e of enrollments) {
    if (e.status === 'dropped') continue;
    const state = A.computeState(e);
    const modulesDone = state.modules.filter(m => m.complete).length;
    learning.push({
      enrollment_id: e.id, course_id: e.course_id, title: e.title, code: e.code, level: e.level, accent: e.accent,
      status: e.status, source: e.source, progress_pct: state.progress_pct, due_date: e.due_date,
      modules_done: modulesDone, modules_total: state.modules.length,
      modules: state.modules.map(m => ({ id: m.id, index: m.index, title: m.title, status: m.status, lessons_done: m.lessons_done, lessons_total: m.lessons_total })),
      next: e.status === 'active' ? nextLesson(e, state) : null,
      eligible: state.eligible, last_activity_at: e.last_activity_at,
      certificate_code: db.prepare("SELECT certificate_code FROM certificates WHERE course_id = ? AND student_id = ? AND status = 'issued'").get(e.course_id, req.user.id)?.certificate_code || null
    });
    if (e.status !== 'active') continue;
    for (const m of state.modules) {
      for (const a of m.assignments) {
        if (a.due_at && ['not_submitted', 'revision_required'].includes(a.status)) {
          deadlines.push({ kind: 'assignment', course_id: e.course_id, course: e.title, title: a.title, due_at: a.due_at, status: a.status });
        }
      }
    }
    if (e.due_date) deadlines.push({ kind: 'course', course_id: e.course_id, course: e.title, title: 'Complete the course', due_at: e.due_date, status: e.status });
    if (state.exam?.window?.closes && !state.exam.passed) deadlines.push({ kind: 'exam', course_id: e.course_id, course: e.title, title: state.exam.title, due_at: state.exam.window.closes, status: 'open' });
  }
  deadlines.sort((a, b) => String(a.due_at).localeCompare(String(b.due_at)));

  const certificates = db.prepare(`
    SELECT certificate_code, course_title, course_level, issue_date, status, is_demo, student_name, student_roll_no, completed_on, revoke_reason FROM certificates
    WHERE student_id = ? ORDER BY issue_date DESC
  `).all(req.user.id);
  const pendingRequests = db.prepare("SELECT COUNT(*) n FROM certificate_requests WHERE student_id = ? AND status = 'pending'").get(req.user.id).n;
  const recommended = db.prepare(`
    SELECT * FROM courses WHERE status = 'published' AND open_enrollment = 1
      AND id NOT IN (SELECT course_id FROM course_enrollments WHERE student_id = ? AND status <> 'dropped')
    ORDER BY created_at DESC LIMIT 4
  `).all(req.user.id).map(c => courseCard(c, null));

  res.json({
    stats: {
      enrolled: learning.length,
      in_progress: learning.filter(l => l.status === 'active').length,
      completed: learning.filter(l => l.status === 'completed').length,
      certificates: certificates.filter(c => c.status === 'issued').length,
      pending_requests: pendingRequests
    },
    learning,
    continue: learning.find(l => l.status === 'active' && l.next) || null,
    deadlines: deadlines.slice(0, 8),
    certificates,
    recommended
  });
});

/* ---------- Catalogue ---------- */
router.get('/courses', student, (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase().slice(0, 80);
  const level = String(req.query.level || '');
  const category = String(req.query.category || '').slice(0, 60);
  const rows = db.prepare("SELECT * FROM courses WHERE status = 'published' ORDER BY title").all();
  const mine = new Map(db.prepare('SELECT * FROM course_enrollments WHERE student_id = ?').all(req.user.id).map(e => [e.course_id, e]));
  const courses = rows
    .filter(c => !q || `${c.title} ${c.subtitle} ${c.description} ${c.category}`.toLowerCase().includes(q))
    .filter(c => !level || c.level === level)
    .filter(c => !category || c.category === category)
    // A course closed to open enrolment is listed only to students already in it.
    .filter(c => c.open_enrollment || mine.has(c.id))
    .map(c => courseCard(c, mine.get(c.id)));
  const listed = rows.filter(c => c.open_enrollment || mine.has(c.id));
  res.json({
    courses,
    filters: { levels: A.COURSE_LEVELS.filter(l => listed.some(c => c.level === l)), categories: [...new Set(listed.map(c => c.category))].sort() }
  });
});

router.get('/courses/:id', student, (req, res) => {
  const cid = id(req.params.id);
  const c = cid && A.getCourse(cid);
  const enrollment = c && myEnrollment(c.id, req.user.id);
  if (!c || (c.status !== 'published' && !enrollment) || (!c.open_enrollment && !enrollment)) {
    return res.status(404).json({ error: 'Course not found.' });
  }
  sweepAll(req.user.id);
  const structure = A.publishedStructure(c.id);
  const lessonStatus = enrollment
    ? new Map(db.prepare('SELECT lesson_id, status FROM course_progress WHERE enrollment_id = ?').all(enrollment.id).map(r => [r.lesson_id, r.status]))
    : new Map();
  const state = enrollment ? A.computeState(enrollment, c, structure) : null;
  const materials = M.forModules(structure.modules.map(m => m.id));
  const canOpen = (moduleId) => !!enrollment && ['active', 'completed'].includes(enrollment.status) && !state?.modules.find(x => x.id === moduleId)?.locked;

  const modules = structure.modules.map(m => ({
    id: m.id, title: m.title, summary: m.summary, objectives: m.objectives, is_mandatory: !!m.is_mandatory,
    duration_hours: m.duration_hours,
    materials: materials.filter(x => x.module_id === m.id).map(x => M.present(x, req.user.id, { links: canOpen(m.id) })),
    lessons: m.lessons.map(l => ({ id: l.id, title: l.title, lesson_type: l.lesson_type, duration_minutes: l.duration_minutes, is_mandatory: !!l.is_mandatory, has_activity: l.activity_check !== 'none', progress: lessonStatus.get(l.id) || null })),
    quiz: m.quiz ? { id: m.quiz.id, title: m.quiz.title, instructions: m.quiz.instructions, question_count: m.quiz.questions_per_attempt ? Math.min(m.quiz.questions_per_attempt, m.quiz.question_count) : m.quiz.question_count, pass_pct: m.quiz.pass_pct, max_attempts: m.quiz.max_attempts, time_limit_minutes: m.quiz.time_limit_minutes, is_mandatory: !!m.quiz.is_mandatory } : null,
    assignments: m.assignments.map(a => ({ id: a.id, title: a.title, submission_type: a.submission_type, max_marks: a.max_marks, pass_marks: a.pass_marks, is_mandatory: !!a.is_mandatory })),
    state: state ? state.modules.find(x => x.id === m.id) : null
  }));

  if (enrollment && state?.eligible && c.auto_issue_certificate) A.autoIssueIfDue(enrollment.id, state, c);
  let certificate = null;
  let request = null;
  if (enrollment) {
    certificate = db.prepare("SELECT certificate_code, issue_date, status, is_demo FROM certificates WHERE course_id = ? AND student_id = ? ORDER BY id DESC LIMIT 1").get(c.id, req.user.id) || null;
    request = db.prepare('SELECT id, status, requested_at, reviewed_at, officer_feedback FROM certificate_requests WHERE course_id = ? AND student_id = ? ORDER BY id DESC LIMIT 1').get(c.id, req.user.id) || null;
  }
  const project = enrollment ? db.prepare('SELECT * FROM course_projects WHERE course_id = ? AND student_id = ?').get(c.id, req.user.id) : null;
  const projectReviews = project ? db.prepare('SELECT version, decision, marks, feedback, created_at FROM course_project_reviews WHERE project_id = ? ORDER BY id DESC').all(project.id) : [];

  res.json({
    course: {
      ...courseCard(c, enrollment),
      prerequisites: c.prerequisites,
      sequential_modules: !!c.sequential_modules,
      auto_issue_certificate: !!c.auto_issue_certificate,
      requirements: {
        modules: !!c.require_all_modules, quizzes: !!c.require_quizzes, assignments: !!c.require_assignments,
        project: !!c.require_project && !!c.project_title, final_exam: !!c.require_final_exam && !!structure.exam,
        final_exam_pass_pct: structure.exam?.pass_pct ?? null
      },
      project_brief: { title: c.project_title, brief: c.project_brief, requirements: A.parseJson(c.project_requirements_json, []), max_marks: c.project_max_marks, pass_marks: c.project_pass_marks },
      exam: structure.exam ? { id: structure.exam.id, title: structure.exam.title, instructions: structure.exam.instructions, pass_pct: structure.exam.pass_pct, max_attempts: structure.exam.max_attempts, time_limit_minutes: structure.exam.time_limit_minutes, available_from: structure.exam.available_from, available_until: structure.exam.available_until } : null,
      course_assignments: structure.courseAssignments.map(a => ({ id: a.id, title: a.title, submission_type: a.submission_type, max_marks: a.max_marks, is_mandatory: !!a.is_mandatory }))
    },
    modules,
    state,
    next: enrollment && enrollment.status === 'active' && state ? nextLesson(enrollment, state) : null,
    project: project ? { ...project, reviews: projectReviews } : null,
    certificate,
    request
  });
});

/* ---------- Enrolment ---------- */
router.post('/courses/:id/enroll', student, (req, res) => {
  const cid = id(req.params.id);
  const c = cid && A.getCourse(cid);
  if (!c || c.status !== 'published') return res.status(404).json({ error: 'Course not found.' });
  const existing = myEnrollment(c.id, req.user.id);
  if (existing && existing.status !== 'dropped') {
    return res.status(409).json({ error: existing.status === 'suspended' ? 'Your enrolment in this course is on hold.' : 'You are already enrolled in this course.' });
  }
  if (!c.open_enrollment) return res.status(403).json({ error: 'This course is open only to students assigned by the Academy office.' });

  let enrollmentId;
  try {
    db.transaction(() => {
      if (existing) {
        db.prepare("UPDATE course_enrollments SET status = 'active', source = 'self', updated_at = datetime('now'), last_activity_at = datetime('now') WHERE id = ?").run(existing.id);
        enrollmentId = existing.id;
      } else {
        enrollmentId = db.prepare("INSERT INTO course_enrollments (course_id, student_id, status, source) VALUES (?, ?, 'active', 'self')").run(c.id, req.user.id).lastInsertRowid;
      }
    })();
  } catch (e) {
    if (String(e.code).startsWith('SQLITE_CONSTRAINT')) return res.status(409).json({ error: 'You are already enrolled in this course.' });
    throw e;
  }
  A.refreshEnrollment(enrollmentId);
  A.logCourse(req.user, { courseId: c.id, studentId: req.user.id, action: existing ? 'reenrolled' : 'enrolled', entityType: 'enrollment', entityId: enrollmentId, summary: `${req.user.name} enrolled in "${c.title}"` });
  notify(req.user.id, 'Welcome to the Skill Academy', `You are enrolled in "${c.title}". Start with the first lesson whenever you are ready.`, `#/academy/courses/${c.id}`);
  res.status(201).json({ message: existing ? 'Welcome back. Your earlier progress is kept.' : 'You are enrolled. Happy learning!', enrollment_id: enrollmentId });
});

router.post('/courses/:id/drop', student, (req, res) => {
  const cid = id(req.params.id);
  const e = cid && myEnrollment(cid, req.user.id);
  if (!e || e.status === 'dropped') return res.status(404).json({ error: 'You are not enrolled in this course.' });
  if (e.source === 'assigned') return res.status(403).json({ error: 'This course was assigned to you by the Academy office, so it cannot be left from here.' });
  if (e.status === 'completed') return res.status(409).json({ error: 'You have completed this course.' });
  db.prepare("UPDATE course_enrollments SET status = 'dropped', updated_at = datetime('now') WHERE id = ?").run(e.id);
  A.logCourse(req.user, { courseId: cid, studentId: req.user.id, action: 'dropped', entityType: 'enrollment', entityId: e.id, summary: `${req.user.name} left the course` });
  res.json({ message: 'You left the course. Your progress is kept if you enrol again.' });
});

/* ---------- Lessons ---------- */
function lessonContext(req, res) {
  const lid = id(req.params.id);
  const lesson = lid && db.prepare(`
    SELECT l.*, m.title AS module_title, m.status AS module_status, m.sort_order AS module_order
    FROM course_lessons l JOIN course_modules m ON m.id = l.module_id WHERE l.id = ?
  `).get(lid);
  if (!lesson || lesson.status !== 'published' || lesson.module_status !== 'published') {
    res.status(404).json({ error: 'Lesson not found.' });
    return null;
  }
  const e = activeEnrollment(res, lesson.course_id, req.user.id);
  if (!e) return null;
  const course = A.getCourse(lesson.course_id);
  const structure = A.publishedStructure(course.id);
  const state = A.computeState(e, course, structure);
  const mod = state.modules.find(m => m.id === lesson.module_id);
  if (!mod || mod.locked) {
    res.status(403).json({ error: 'Finish the earlier modules (lessons and quiz) to unlock this one.' });
    return null;
  }
  return { lesson, enrollment: e, course, structure, state, module: mod };
}

router.get('/lessons/:id', student, (req, res) => {
  const ctx = lessonContext(req, res);
  if (!ctx) return;
  const { lesson, enrollment, course, structure, state } = ctx;
  db.prepare('INSERT OR IGNORE INTO course_progress (enrollment_id, lesson_id, student_id) VALUES (?, ?, ?)').run(enrollment.id, lesson.id, req.user.id);
  A.touchEnrollment(enrollment.id);
  const progress = db.prepare('SELECT status, first_viewed_at, completed_at, activity_code, activity_passed, activity_output FROM course_progress WHERE enrollment_id = ? AND lesson_id = ?').get(enrollment.id, lesson.id);
  const statuses = new Map(db.prepare('SELECT lesson_id, status FROM course_progress WHERE enrollment_id = ?').all(enrollment.id).map(r => [r.lesson_id, r.status]));

  const flat = structure.modules.flatMap(m => m.lessons.map(l => ({ id: l.id, module_id: m.id })));
  const at = flat.findIndex(x => x.id === lesson.id);
  const unlocked = (lid) => {
    const mId = flat.find(x => x.id === lid)?.module_id;
    return !state.modules.find(m => m.id === mId)?.locked;
  };
  const prev = at > 0 ? flat[at - 1].id : null;
  const next = at >= 0 && at < flat.length - 1 && unlocked(flat[at + 1].id) ? flat[at + 1].id : null;
  const video = A.normalizeVideoUrl(lesson.video_url);
  const materials = M.forModules([lesson.module_id]).map(x => M.present(x, req.user.id));

  res.json({
    course: { id: course.id, title: course.title, code: course.code },
    materials,
    lesson: {
      id: lesson.id, module_id: lesson.module_id, module_title: lesson.module_title, title: lesson.title,
      lesson_type: lesson.lesson_type, summary: lesson.summary, content: lesson.content,
      code_example: lesson.code_example, code_language: lesson.code_language,
      video: video.embed ? { url: video.value, embed: video.embed, kind: video.kind } : null,
      duration_minutes: lesson.duration_minutes, is_mandatory: !!lesson.is_mandatory,
      activity: lesson.activity_check === 'none' ? null : {
        check: lesson.activity_check, instructions: lesson.activity_instructions, starter_code: lesson.activity_starter_code,
        language: lesson.activity_language, stdin: lesson.activity_stdin,
        expected_output: lesson.activity_check === 'auto' ? lesson.activity_expected_output : ''
      }
    },
    progress,
    min_seconds: MIN_VIEW_SECONDS,
    nav: { prev, next },
    outline: structure.modules.map(m => {
      const ms = state.modules.find(x => x.id === m.id);
      return {
        id: m.id, index: ms.index, title: m.title, locked: ms.locked, status: ms.status,
        quiz: ms.quiz ? { id: ms.quiz.id, passed: ms.quiz.passed, can_start: ms.quiz.can_start } : null,
        lessons: m.lessons.map(l => ({ id: l.id, title: l.title, lesson_type: l.lesson_type, status: statuses.get(l.id) || null }))
      };
    }),
    progress_pct: state.progress_pct,
    runtime: lesson.activity_check === 'auto' ? !!detectRuntimes()[lesson.activity_language]?.available : null
  });
});

/** A lesson must have been open this long before it can be marked complete. */
const MIN_VIEW_SECONDS = 10;

router.post('/lessons/:id/complete', student, (req, res) => {
  const ctx = lessonContext(req, res);
  if (!ctx) return;
  const { lesson, enrollment } = ctx;
  const p = db.prepare('SELECT * FROM course_progress WHERE enrollment_id = ? AND lesson_id = ?').get(enrollment.id, lesson.id);
  if (!p) return res.status(409).json({ error: 'Open the lesson before marking it complete.' });
  if (p.status === 'completed') return res.json({ message: 'Already completed.', state: A.refreshEnrollment(enrollment.id) });
  const openFor = (Date.now() - A.sqlTime(p.first_viewed_at)) / 1000;
  if (openFor < MIN_VIEW_SECONDS) return res.status(409).json({ error: 'Take a moment to go through the lesson before marking it complete.' });
  if (lesson.activity_check === 'auto' && !(p.activity_passed === 1 || p.activity_passed === -1)) {
    return res.status(409).json({ error: 'Pass the practical activity check first: your program output must match the expected output.' });
  }
  if (lesson.activity_check === 'submit' && !String(p.activity_code || '').trim()) {
    return res.status(409).json({ error: 'Submit your practical activity work first.' });
  }
  db.prepare("UPDATE course_progress SET status = 'completed', completed_at = datetime('now') WHERE id = ?").run(p.id);
  A.touchEnrollment(enrollment.id);
  const state = A.refreshEnrollment(enrollment.id);
  A.logCourse(req.user, { courseId: lesson.course_id, studentId: req.user.id, action: 'lesson_completed', entityType: 'lesson', entityId: lesson.id, summary: `Completed lesson "${lesson.title}"` });
  res.json({ message: 'Lesson completed.', progress_pct: state.progress_pct, module: state.modules.find(m => m.id === lesson.module_id) });
});

/* Practical activities run code on this server: limit each student. */
const runLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => `academy-run:${req.user.id}`,
  message: { error: 'Too many code runs. Wait a minute and try again.' }
});
const running = new Set();
function oneRunAtATime(req, res, next) {
  if (running.has(req.user.id)) return res.status(429).json({ error: 'Your previous run is still in progress.' });
  running.add(req.user.id);
  const done = () => running.delete(req.user.id);
  res.on('finish', done);
  res.on('close', done);
  next();
}

router.post('/lessons/:id/activity', student, runLimiter, oneRunAtATime, async (req, res) => {
  const ctx = lessonContext(req, res);
  if (!ctx) return;
  const { lesson, enrollment } = ctx;
  if (lesson.activity_check === 'none') return res.status(400).json({ error: 'This lesson has no practical activity.' });
  const mode = ['run', 'check', 'submit'].includes(req.body?.mode) ? req.body.mode : 'run';
  const code = typeof req.body?.code === 'string' ? req.body.code : '';
  const written = lesson.activity_language === 'text'; // a worksheet: submitted, never run
  if (!code.trim()) return res.status(400).json({ error: written ? 'Write your answers first.' : 'Write some code first.' });
  if (written && mode !== 'submit') return res.status(400).json({ error: 'This is written work. Use "Submit my work".' });
  if (written && code.trim() === String(lesson.activity_starter_code || '').trim()) return res.status(400).json({ error: 'Fill in the worksheet before you submit it.' });
  if (code.length > 20000) return res.status(400).json({ error: 'Code must be 20,000 characters or fewer.' });

  db.prepare('INSERT OR IGNORE INTO course_progress (enrollment_id, lesson_id, student_id) VALUES (?, ?, ?)').run(enrollment.id, lesson.id, req.user.id);

  if (mode === 'submit') {
    if (lesson.activity_check !== 'submit') return res.status(400).json({ error: 'This activity is checked automatically. Use "Check my answer".' });
    db.prepare('UPDATE course_progress SET activity_code = ?, activity_runs = activity_runs + 1 WHERE enrollment_id = ? AND lesson_id = ?').run(code, enrollment.id, lesson.id);
    A.touchEnrollment(enrollment.id);
    return res.json({ message: 'Your work is saved. You can now mark the lesson complete.', submitted: true });
  }

  const stdin = mode === 'run' && typeof req.body?.stdin === 'string' ? req.body.stdin.slice(0, 5000) : lesson.activity_stdin;
  const expected = mode === 'check' ? lesson.activity_expected_output : '';
  const result = await evaluateTestCases({
    language: lesson.activity_language,
    sourceCode: code,
    testCases: [{ id: 1, input_data: stdin, expected_output: expected, is_sample: 1, is_hidden: 0, weight: 1 }],
    timeLimitMs: 4000
  });
  const tr = result.testResults[0] || {};
  const out = {
    status: result.status,
    stdout: tr.actual_output ?? result.stdout ?? '',
    stderr: tr.stderr ?? result.stderr ?? '',
    time_ms: result.executionTimeMs
  };

  if (mode === 'check' && lesson.activity_check === 'auto') {
    let passed = result.status === 'accepted' ? 1 : 0;
    if (result.status === 'runner_unavailable') passed = -1; // recorded; the server cannot run Python right now
    db.prepare(`
      UPDATE course_progress SET activity_code = ?, activity_passed = CASE WHEN activity_passed = 1 THEN 1 ELSE ? END,
             activity_output = ?, activity_runs = activity_runs + 1
      WHERE enrollment_id = ? AND lesson_id = ?
    `).run(code, passed, String(out.stdout).slice(0, 4000), enrollment.id, lesson.id);
    out.passed = passed === 1;
    out.recorded_without_check = passed === -1;
    out.expected_output = lesson.activity_expected_output;
    out.message = passed === 1 ? 'Correct! Your output matches. You can mark the lesson complete.'
      : passed === -1 ? 'The code runner is not available on the server right now, so your work was recorded without an automatic check.'
        : result.status === 'runtime_error' ? 'Your program stopped with an error. Read the error message and try again.'
          : result.status === 'time_limit_exceeded' ? 'Your program took too long. Check for a loop that never ends.'
            : 'Not quite: your output does not match the expected output yet.';
  } else {
    db.prepare('UPDATE course_progress SET activity_runs = activity_runs + 1 WHERE enrollment_id = ? AND lesson_id = ?').run(enrollment.id, lesson.id);
  }
  A.touchEnrollment(enrollment.id);
  res.json(out);
});

/* ---------- Quizzes and final examination ---------- */
function shuffled(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function buildPlan(parentCol, parent) {
  let qs = db.prepare(`SELECT id, options_json FROM course_quiz_questions WHERE ${parentCol} = ? AND is_active = 1 ORDER BY sort_order, id`).all(parent.id);
  if (parent.shuffle_questions) qs = shuffled(qs);
  if (parent.questions_per_attempt && parent.questions_per_attempt < qs.length) qs = qs.slice(0, parent.questions_per_attempt);
  return qs.map(q => {
    const n = A.parseJson(q.options_json, []).length;
    const order = [...Array(n).keys()];
    return { q: q.id, o: parent.shuffle_questions ? shuffled(order) : order };
  });
}

function startAttempt(kind, req, res) {
  const k = A.KINDS[kind];
  const pid = id(req.params.id);
  const parent = pid && db.prepare(`SELECT * FROM ${k.parent} WHERE id = ?`).get(pid);
  if (!parent || parent.status !== 'published') return res.status(404).json({ error: kind === 'quiz' ? 'Quiz not found.' : 'Examination not found.' });
  const e = activeEnrollment(res, parent.course_id, req.user.id);
  if (!e) return;
  sweepAll(req.user.id);
  const state = A.computeState(db.prepare('SELECT * FROM course_enrollments WHERE id = ?').get(e.id));

  if (kind === 'quiz') {
    const mod = state.modules.find(m => m.quiz?.id === parent.id);
    if (!mod) return res.status(404).json({ error: 'Quiz not found.' });
    if (mod.quiz.in_progress_id) return res.json({ attempt_id: mod.quiz.in_progress_id, resumed: true });
    if (mod.locked) return res.status(403).json({ error: 'This module is locked. Finish the earlier modules first.' });
    if (!mod.lessons_complete) return res.status(403).json({ error: 'Complete every lesson in this module before taking its quiz.' });
    if (mod.quiz.passed) return res.status(409).json({ error: 'You have already passed this quiz.' });
    if (mod.quiz.remaining <= 0) return res.status(409).json({ error: 'You have used every attempt for this quiz. Ask the Academy office for another attempt.' });
  } else {
    const ex = state.exam;
    if (!ex || ex.id !== parent.id) return res.status(404).json({ error: 'Examination not found.' });
    if (ex.in_progress_id) return res.json({ attempt_id: ex.in_progress_id, resumed: true });
    if (!ex.can_start) return res.status(403).json({ error: ex.blocked_reason || 'The examination is not available.' });
  }

  const plan = buildPlan(k.qcol, parent);
  if (!plan.length) return res.status(409).json({ error: 'This assessment has no questions yet.' });
  const used = db.prepare(`SELECT COALESCE(MAX(attempt_no), 0) n FROM ${k.attempts} WHERE ${k.ref} = ? AND student_id = ?`).get(parent.id, req.user.id).n;
  const expires = new Date(Date.now() + parent.time_limit_minutes * 60000).toISOString().replace('T', ' ').slice(0, 19);
  let attemptId;
  try {
    attemptId = db.prepare(`
      INSERT INTO ${k.attempts} (${k.ref}, enrollment_id, student_id, attempt_no, question_ids_json, expires_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(parent.id, e.id, req.user.id, used + 1, JSON.stringify(plan), expires).lastInsertRowid;
  } catch (err) {
    if (String(err.code).startsWith('SQLITE_CONSTRAINT')) return res.status(409).json({ error: 'An attempt was just started. Reload the page.' });
    throw err;
  }
  A.touchEnrollment(e.id);
  A.logCourse(req.user, { courseId: parent.course_id, studentId: req.user.id, action: `${kind}_started`, entityType: `${kind}_attempt`, entityId: attemptId, summary: `Started ${kind === 'quiz' ? 'quiz' : 'final examination'} "${parent.title}" (attempt ${used + 1})` });
  res.status(201).json({ attempt_id: attemptId, resumed: false });
}

router.post('/quizzes/:id/start', student, (req, res) => startAttempt('quiz', req, res));
router.post('/exams/:id/start', student, (req, res) => startAttempt('exam', req, res));

function loadAttempt(req, res) {
  const kind = req.params.kind;
  if (!A.KINDS[kind]) { res.status(404).json({ error: 'Attempt not found.' }); return null; }
  const k = A.KINDS[kind];
  const aid = id(req.params.id);
  const attempt = aid && db.prepare(`SELECT * FROM ${k.attempts} WHERE id = ?`).get(aid);
  if (!attempt || attempt.student_id !== req.user.id) { res.status(404).json({ error: 'Attempt not found.' }); return null; }
  const parent = db.prepare(`SELECT * FROM ${k.parent} WHERE id = ?`).get(attempt[k.ref]);
  return { kind, k, attempt, parent };
}

function attemptQuestions(attempt) {
  const plan = A.parseJson(attempt.question_ids_json, []);
  if (!plan.length) return [];
  const rows = db.prepare(`SELECT * FROM course_quiz_questions WHERE id IN (${plan.map(() => '?').join(',')})`).all(...plan.map(p => p.q));
  const byId = new Map(rows.map(r => [r.id, r]));
  return plan.map(p => {
    const q = byId.get(p.q);
    if (!q) return null;
    const opts = A.parseJson(q.options_json, []);
    return { q, order: p.o, shown: p.o.map(i => opts[i]) };
  }).filter(Boolean);
}

function resultPayload(kind, attempt, parent, studentId) {
  const summary = A.attemptSummary(kind, parent.id, studentId, parent.max_attempts);
  const items = attemptQuestions(attempt);
  const answers = A.parseJson(attempt.answers_json, {});
  const correctCount = items.filter(it => {
    const shown = answers[String(it.q.id)];
    return shown !== undefined && shown !== null && it.order[Number(shown)] === it.q.correct_index;
  }).length;
  // The answer key is shown only once it can no longer help on a later attempt.
  const revealKey = kind === 'quiz' && (attempt.passed || summary.remaining <= 0);
  const review = kind === 'quiz' ? items.map(it => {
    const shown = answers[String(it.q.id)];
    const chosen = shown === undefined || shown === null || shown === '' ? null : Number(shown);
    const correctShown = it.order.indexOf(it.q.correct_index);
    return {
      question_text: it.q.question_text, code_snippet: it.q.code_snippet, options: it.shown, marks: it.q.marks,
      your_answer: chosen, is_correct: chosen !== null && chosen === correctShown,
      correct_answer: revealKey ? correctShown : null, explanation: revealKey ? it.q.explanation : null
    };
  }) : null;
  return {
    kind, title: parent.title, attempt_no: attempt.attempt_no, status: attempt.status,
    score: attempt.score, max_score: attempt.max_score, percentage: attempt.percentage, passed: !!attempt.passed,
    pass_pct: parent.pass_pct, correct_count: correctCount, question_count: items.length,
    submitted_at: attempt.submitted_at, remaining_attempts: summary.remaining, best_pct: summary.best_pct,
    answer_key_shown: revealKey, review, course_id: parent.course_id, module_id: parent.module_id || null
  };
}

router.get('/attempts/:kind/:id', student, (req, res) => {
  const ctx = loadAttempt(req, res);
  if (!ctx) return;
  let { attempt } = ctx;
  const { kind, k, parent } = ctx;
  if (attempt.status === 'in_progress' && Date.now() > A.sqlTime(attempt.expires_at) + A.GRACE_MS) {
    A.finalizeAttempt(kind, attempt, { expired: true });
    A.refreshEnrollment(attempt.enrollment_id);
    attempt = db.prepare(`SELECT * FROM ${k.attempts} WHERE id = ?`).get(attempt.id);
  }
  if (attempt.status !== 'in_progress') return res.json({ finished: true, result: resultPayload(kind, attempt, parent, req.user.id) });
  const course = A.getCourse(parent.course_id);
  res.json({
    finished: false,
    attempt: {
      id: attempt.id, kind, title: parent.title, instructions: parent.instructions, attempt_no: attempt.attempt_no,
      course: { id: course.id, title: course.title }, pass_pct: parent.pass_pct, time_limit_minutes: parent.time_limit_minutes,
      expires_at: attempt.expires_at, remaining_seconds: Math.max(0, Math.floor((A.sqlTime(attempt.expires_at) - Date.now()) / 1000))
    },
    questions: attemptQuestions(attempt).map(it => ({ id: it.q.id, question_text: it.q.question_text, code_snippet: it.q.code_snippet, options: it.shown, marks: it.q.marks })),
    answers: A.parseJson(attempt.answers_json, {})
  });
});

function cleanAnswers(raw, attempt) {
  const plan = A.parseJson(attempt.question_ids_json, []);
  const allowed = new Map(plan.map(p => [String(p.q), p.o.length]));
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [qid, v] of Object.entries(raw)) {
    if (!allowed.has(qid) || v === null || v === '') continue;
    const n = Number(v);
    if (Number.isInteger(n) && n >= 0 && n < allowed.get(qid)) out[qid] = n;
  }
  return out;
}

router.put('/attempts/:kind/:id/answers', student, (req, res) => {
  const ctx = loadAttempt(req, res);
  if (!ctx) return;
  const { attempt, k } = ctx;
  if (attempt.status !== 'in_progress') return res.status(409).json({ error: 'This attempt is already finished.' });
  if (Date.now() > A.sqlTime(attempt.expires_at) + A.GRACE_MS) return res.status(409).json({ error: 'Time is up for this attempt.' });
  const merged = { ...A.parseJson(attempt.answers_json, {}), ...cleanAnswers(req.body?.answers, attempt) };
  db.prepare(`UPDATE ${k.attempts} SET answers_json = ? WHERE id = ? AND status = 'in_progress'`).run(JSON.stringify(merged), attempt.id);
  res.json({ saved: Object.keys(merged).length });
});

router.post('/attempts/:kind/:id/submit', student, (req, res) => {
  const ctx = loadAttempt(req, res);
  if (!ctx) return;
  const { kind, k, parent } = ctx;
  let { attempt } = ctx;
  if (attempt.status !== 'in_progress') return res.json({ result: resultPayload(kind, attempt, parent, req.user.id) });
  const late = Date.now() > A.sqlTime(attempt.expires_at) + A.GRACE_MS;
  if (!late) {
    const merged = { ...A.parseJson(attempt.answers_json, {}), ...cleanAnswers(req.body?.answers, attempt) };
    db.prepare(`UPDATE ${k.attempts} SET answers_json = ? WHERE id = ?`).run(JSON.stringify(merged), attempt.id);
    attempt = db.prepare(`SELECT * FROM ${k.attempts} WHERE id = ?`).get(attempt.id);
  }
  const graded = A.finalizeAttempt(kind, attempt, { expired: late });
  attempt = db.prepare(`SELECT * FROM ${k.attempts} WHERE id = ?`).get(attempt.id);
  A.touchEnrollment(attempt.enrollment_id);
  A.refreshEnrollment(attempt.enrollment_id);
  if (graded.changed) {
    A.logCourse(req.user, {
      courseId: parent.course_id, studentId: req.user.id, action: `${kind}_submitted`, entityType: `${kind}_attempt`, entityId: attempt.id,
      summary: `${kind === 'quiz' ? 'Quiz' : 'Final examination'} "${parent.title}" attempt ${attempt.attempt_no}: ${attempt.percentage}% (${attempt.passed ? 'passed' : 'not passed'})`,
      details: { score: attempt.score, max: attempt.max_score, pct: attempt.percentage, late }
    });
    if (kind === 'exam') {
      notify(req.user.id, attempt.passed ? 'Final examination passed' : 'Final examination result',
        `You scored ${attempt.percentage}% in "${parent.title}" (pass mark ${parent.pass_pct}%).`, `#/academy/courses/${parent.course_id}`);
    }
  }
  res.json({ result: resultPayload(kind, attempt, parent, req.user.id) });
});

/* ---------- Examinations overview ---------- */
router.get('/exams', student, (req, res) => {
  sweepAll(req.user.id);
  const enrollments = db.prepare(`
    SELECT e.*, c.title AS course_title FROM course_enrollments e JOIN courses c ON c.id = e.course_id
    WHERE e.student_id = ? AND e.status <> 'dropped'
  `).all(req.user.id);
  const items = [];
  for (const e of enrollments) {
    const state = A.computeState(e);
    for (const m of state.modules) {
      if (!m.quiz) continue;
      items.push({ kind: 'quiz', id: m.quiz.id, title: m.quiz.title, course_id: e.course_id, course_title: e.course_title, module: `Module ${m.index}: ${m.title}`, ...pick(m.quiz), locked: m.locked, blocked_reason: m.locked ? 'Module locked' : !m.lessons_complete ? 'Finish the module lessons first' : null });
    }
    if (state.exam) items.push({ kind: 'exam', id: state.exam.id, title: state.exam.title, course_id: e.course_id, course_title: e.course_title, module: 'Final examination', ...pick(state.exam), time_limit_minutes: state.exam.time_limit_minutes, window: state.exam.window, blocked_reason: state.exam.blocked_reason });
  }
  const history = [
    ...db.prepare(`SELECT 'quiz' AS kind, a.id, a.attempt_no, a.status, a.percentage, a.passed, a.submitted_at, q.title, q.course_id
                   FROM course_quiz_attempts a JOIN course_quizzes q ON q.id = a.quiz_id WHERE a.student_id = ? AND a.status <> 'in_progress'`).all(req.user.id),
    ...db.prepare(`SELECT 'exam' AS kind, a.id, a.attempt_no, a.status, a.percentage, a.passed, a.submitted_at, x.title, x.course_id
                   FROM course_exam_attempts a JOIN course_final_exams x ON x.id = a.exam_id WHERE a.student_id = ? AND a.status <> 'in_progress'`).all(req.user.id)
  ].sort((a, b) => String(b.submitted_at).localeCompare(String(a.submitted_at)));
  res.json({ items, history });
});
function pick(x) {
  return { pass_pct: x.pass_pct, passed: x.passed, best_pct: x.best_pct, used: x.used, allowed: x.allowed, remaining: x.remaining, in_progress_id: x.in_progress_id, can_start: x.can_start, required: x.required };
}

/* ---------- Assignments ---------- */
router.get('/assignments', student, (req, res) => {
  const rows = db.prepare(`
    SELECT a.*, c.title AS course_title, m.title AS module_title, m.sort_order AS module_order, e.id AS enrollment_id, e.status AS enrollment_status, e.enrolled_at
    FROM course_assignments a
    JOIN courses c ON c.id = a.course_id
    JOIN course_enrollments e ON e.course_id = a.course_id AND e.student_id = ?
    LEFT JOIN course_modules m ON m.id = a.module_id
    WHERE a.status = 'published' AND (m.id IS NULL OR m.status = 'published') AND e.status <> 'dropped'
    ORDER BY c.title, m.sort_order, a.sort_order, a.id
  `).all(req.user.id);
  const subs = db.prepare('SELECT * FROM assignment_submissions WHERE student_id = ? ORDER BY version DESC').all(req.user.id);
  const reviews = db.prepare(`
    SELECT r.* FROM assignment_reviews r JOIN assignment_submissions s ON s.id = r.submission_id WHERE s.student_id = ? ORDER BY r.id DESC
  `).all(req.user.id);
  const lockedModules = new Map();
  for (const eid of new Set(rows.map(r => r.enrollment_id))) {
    const e = db.prepare('SELECT * FROM course_enrollments WHERE id = ?').get(eid);
    for (const m of A.computeState(e).modules) lockedModules.set(m.id, m.locked);
  }
  res.json({
    assignments: rows.map(a => {
      const mine = subs.filter(s => s.assignment_id === a.id);
      const latest = mine[0] || null;
      return {
        id: a.id, title: a.title, instructions: a.instructions, submission_type: a.submission_type,
        course_id: a.course_id, course_title: a.course_title, module_title: a.module_title,
        max_marks: a.max_marks, pass_marks: a.pass_marks, is_mandatory: !!a.is_mandatory,
        allow_late: !!a.allow_late, max_submissions: a.max_submissions,
        due_at: assignmentDueAt(a, { enrolled_at: a.enrolled_at }),
        locked: a.module_id ? !!lockedModules.get(a.module_id) : false,
        enrollment_status: a.enrollment_status,
        status: latest ? latest.status : 'not_submitted',
        submissions: mine.map(s => ({
          id: s.id, version: s.version, status: s.status, marks: s.marks, is_late: !!s.is_late, submitted_at: s.submitted_at,
          content_text: s.content_text, link_url: s.link_url, code: s.code, language: s.language,
          reviews: reviews.filter(r => r.submission_id === s.id).map(r => ({ decision: r.decision, marks: r.marks, feedback: r.feedback, created_at: r.created_at }))
        }))
      };
    })
  });
});

function assignmentDueAt(a, enrollment) {
  if (a.due_at) return a.due_at;
  if (a.due_days && enrollment?.enrolled_at) {
    const t = A.sqlTime(enrollment.enrolled_at) + a.due_days * 86400000;
    return new Date(t).toISOString().slice(0, 10) + ' 23:59:59';
  }
  return null;
}

router.post('/assignments/:id/submit', student, (req, res) => {
  const aid = id(req.params.id);
  const a = aid && db.prepare('SELECT a.*, m.status AS module_status FROM course_assignments a LEFT JOIN course_modules m ON m.id = a.module_id WHERE a.id = ?').get(aid);
  if (!a || a.status !== 'published' || (a.module_id && a.module_status !== 'published')) return res.status(404).json({ error: 'Assignment not found.' });
  const e = activeEnrollment(res, a.course_id, req.user.id);
  if (!e) return;
  if (a.module_id) {
    const mod = A.computeState(e).modules.find(m => m.id === a.module_id);
    if (mod?.locked) return res.status(403).json({ error: 'This module is locked. Finish the earlier modules first.' });
  }

  const b = req.body || {};
  const text = cleanText(b.content_text, 'Your answer', 10000);
  if (text.error) return res.status(400).json({ error: text.error });
  const link = cleanUrl(b.link_url, 'Link');
  if (link.error) return res.status(400).json({ error: link.error });
  const code = typeof b.code === 'string' ? b.code.replace(/\r\n/g, '\n') : '';
  if (code.length > 20000) return res.status(400).json({ error: 'Code must be 20,000 characters or fewer.' });
  const need = {
    text: () => text.value.length >= 10 || 'Write at least 10 characters.',
    link: () => !!link.value || 'Add the link to your work.',
    code: () => code.trim().length >= 5 || 'Paste your code.',
    text_link: () => (text.value.length >= 10 && !!link.value) || 'Write a short explanation (10+ characters) and add the link.'
  }[a.submission_type]();
  if (need !== true) return res.status(400).json({ error: need });

  const latest = db.prepare('SELECT * FROM assignment_submissions WHERE assignment_id = ? AND student_id = ? ORDER BY version DESC LIMIT 1').get(a.id, req.user.id);
  if (latest?.status === 'approved') return res.status(409).json({ error: 'This assignment is already approved.' });
  const due = assignmentDueAt(a, e);
  const late = due ? Date.now() > A.sqlTime(due) : false;
  if (late && !a.allow_late && !(latest && latest.status === 'revision_required')) {
    return res.status(409).json({ error: 'The deadline for this assignment has passed.' });
  }

  let subId;
  let message;
  if (latest && latest.status === 'submitted') {
    // Still waiting for review: replace the waiting copy instead of adding one.
    db.prepare(`UPDATE assignment_submissions SET content_text = ?, link_url = ?, code = ?, is_late = ?, submitted_at = datetime('now') WHERE id = ?`)
      .run(text.value, link.value, code, late ? 1 : 0, latest.id);
    subId = latest.id;
    message = 'Submission updated. It is waiting for review.';
  } else {
    const version = (latest?.version || 0) + 1;
    if (version > a.max_submissions) return res.status(409).json({ error: `You have used all ${a.max_submissions} submissions for this assignment.` });
    subId = db.prepare(`
      INSERT INTO assignment_submissions (assignment_id, enrollment_id, student_id, version, content_text, link_url, code, language, is_late)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'python', ?)
    `).run(a.id, e.id, req.user.id, version, text.value, link.value, code, late ? 1 : 0).lastInsertRowid;
    message = version > 1 ? 'Resubmitted for review.' : 'Submitted for review.';
  }
  A.touchEnrollment(e.id);
  A.refreshEnrollment(e.id);
  A.logCourse(req.user, { courseId: a.course_id, studentId: req.user.id, action: 'assignment_submitted', entityType: 'assignment_submission', entityId: subId, summary: `Submitted assignment "${a.title}"${late ? ' (late)' : ''}` });
  res.status(201).json({ message, submission_id: subId, is_late: late });
});

/* ---------- Final project ---------- */
router.post('/courses/:id/project', student, (req, res) => {
  const cid = id(req.params.id);
  const c = cid && A.getCourse(cid);
  if (!c || !c.project_title) return res.status(404).json({ error: 'This course has no final project.' });
  const e = activeEnrollment(res, c.id, req.user.id);
  if (!e) return;
  const b = req.body || {};
  const title = cleanText(b.title, 'Project title', 150);
  const summary = cleanText(b.summary, 'Project summary', 5000);
  const repo = cleanUrl(b.repo_url, 'Repository link');
  const demo = cleanUrl(b.demo_url, 'Demo link');
  const tech = cleanText(b.technologies, 'Technologies', 300);
  for (const v of [title, summary, repo, demo, tech]) if (v.error) return res.status(400).json({ error: v.error });
  if (title.value.length < 3) return res.status(400).json({ error: 'Give the project a title.' });
  if (summary.value.length < 40) return res.status(400).json({ error: 'Describe your project in at least 40 characters: what it does and how you built it.' });
  if (!repo.value) return res.status(400).json({ error: 'Add the link to your source code (for example a GitHub repository).' });
  let showcaseId = null;
  if (b.showcase_project_id) {
    const p = db.prepare('SELECT id FROM student_projects WHERE id = ? AND student_id = ?').get(Number(b.showcase_project_id), req.user.id);
    if (!p) return res.status(400).json({ error: 'Choose one of your own showcase projects.' });
    showcaseId = p.id;
  }
  const existing = db.prepare('SELECT * FROM course_projects WHERE course_id = ? AND student_id = ?').get(c.id, req.user.id);
  if (existing?.status === 'approved') return res.status(409).json({ error: 'Your final project is already approved.' });
  let pid;
  if (existing) {
    const bump = existing.status === 'submitted' ? 0 : 1;
    db.prepare(`
      UPDATE course_projects SET title = ?, summary = ?, repo_url = ?, demo_url = ?, technologies = ?, showcase_project_id = ?,
             status = 'submitted', version = version + ?, submitted_at = datetime('now') WHERE id = ?
    `).run(title.value, summary.value, repo.value, demo.value, tech.value, showcaseId, bump, existing.id);
    pid = existing.id;
  } else {
    pid = db.prepare(`
      INSERT INTO course_projects (course_id, enrollment_id, student_id, title, summary, repo_url, demo_url, technologies, showcase_project_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(c.id, e.id, req.user.id, title.value, summary.value, repo.value, demo.value, tech.value, showcaseId).lastInsertRowid;
  }
  A.touchEnrollment(e.id);
  A.refreshEnrollment(e.id);
  A.logCourse(req.user, { courseId: c.id, studentId: req.user.id, action: 'project_submitted', entityType: 'course_project', entityId: pid, summary: `Submitted final project "${title.value}"` });
  notifyMany(A.staffWith('evaluate_academy_assignments'), 'Final project to review',
    `${req.user.name} submitted a final project for "${c.title}".`, '#/cms/academy/evaluation?tab=projects');
  res.status(201).json({ message: existing ? 'Project updated and sent for review.' : 'Project submitted for review.' });
});

/* ---------- Certificates ---------- */
router.post('/courses/:id/certificate-request', student, (req, res) => {
  const cid = id(req.params.id);
  const c = cid && A.getCourse(cid);
  if (!c) return res.status(404).json({ error: 'Course not found.' });
  const e = myEnrollment(c.id, req.user.id);
  if (!e || e.status === 'dropped') return res.status(403).json({ error: 'You are not enrolled in this course.' });
  if (!c.certificate_enabled) return res.status(409).json({ error: 'This course does not award a certificate.' });
  const issued = db.prepare("SELECT 1 FROM certificates WHERE course_id = ? AND student_id = ? AND status = 'issued'").get(c.id, req.user.id);
  if (issued) return res.status(409).json({ error: 'Your certificate for this course has already been issued.' });
  const open = db.prepare("SELECT 1 FROM certificate_requests WHERE course_id = ? AND student_id = ? AND status = 'pending'").get(c.id, req.user.id);
  if (open) return res.status(409).json({ error: 'Your certificate request is already waiting for review.' });

  // Eligibility is decided here, from the database, never from the browser.
  const state = A.refreshEnrollment(e.id);
  if (!state.eligible) {
    return res.status(409).json({ error: 'You have not met every requirement for the certificate yet.', checks: state.checks });
  }
  const note = cleanText(req.body?.note, 'Note', 500);
  if (note.error) return res.status(400).json({ error: note.error });
  // Courses that issue automatically need no officer: issue it now.
  if (c.auto_issue_certificate) {
    const out = A.issueCertificate({ enrollmentId: e.id, state });
    if (!out.cert) return res.status(out.status).json({ error: out.error });
    writeCertificatePdf(out.cert, verifyUrlFor(req, out.cert.certificate_code));
    return res.status(201).json({ message: `Your certificate ${out.cert.certificate_code} has been issued.`, certificate_code: out.cert.certificate_code });
  }
  let rid;
  try {
    rid = db.prepare(`
      INSERT INTO certificate_requests (course_id, enrollment_id, student_id, eligibility_json, student_note)
      VALUES (?, ?, ?, ?, ?)
    `).run(c.id, e.id, req.user.id, JSON.stringify({ checks: state.checks, progress_pct: state.progress_pct, exam_best_pct: state.exam?.best_pct ?? null, checked_at: new Date().toISOString() }), note.value).lastInsertRowid;
  } catch (err) {
    if (String(err.code).startsWith('SQLITE_CONSTRAINT')) return res.status(409).json({ error: 'Your certificate request is already open.' });
    throw err;
  }
  A.logCourse(req.user, { courseId: c.id, studentId: req.user.id, action: 'certificate_requested', entityType: 'certificate_request', entityId: rid, summary: `${req.user.name} requested a certificate for "${c.title}"` });
  notifyMany(A.certificateApprovers(), 'Certificate request to review', `${req.user.name} requested a certificate for "${c.title}".`, '#/cms/academy/certificates');
  res.status(201).json({ message: 'Certificate requested. The Academy office will review it.', request_id: rid });
});

router.post('/certificate-requests/:id/cancel', student, (req, res) => {
  const rid = id(req.params.id);
  const r = rid && db.prepare('SELECT * FROM certificate_requests WHERE id = ? AND student_id = ?').get(rid, req.user.id);
  if (!r) return res.status(404).json({ error: 'Request not found.' });
  if (r.status !== 'pending') return res.status(409).json({ error: 'Only a pending request can be withdrawn.' });
  db.prepare("UPDATE certificate_requests SET status = 'cancelled', reviewed_at = datetime('now') WHERE id = ? AND status = 'pending'").run(r.id);
  A.logCourse(req.user, { courseId: r.course_id, studentId: req.user.id, action: 'certificate_request_cancelled', entityType: 'certificate_request', entityId: r.id, summary: 'Student withdrew a certificate request' });
  res.json({ message: 'Request withdrawn.' });
});

router.get('/certificates', student, (req, res) => {
  const certificates = db.prepare(`
    SELECT certificate_code, course_id, course_title, course_level, course_code, duration_hours, issue_date, status, revoked_at, revoke_reason,
           signatory_name, signatory_title, coordinator_name, coordinator_title, is_demo, student_name, student_roll_no, started_on, completed_on, template_key
    FROM certificates WHERE student_id = ? ORDER BY issue_date DESC, id DESC
  `).all(req.user.id).map(c => ({ ...c, verify_path: `/verify/${c.certificate_code}` }));
  const requests = db.prepare(`
    SELECT r.id, r.course_id, c.title AS course_title, r.status, r.requested_at, r.reviewed_at, r.officer_feedback
    FROM certificate_requests r JOIN courses c ON c.id = r.course_id WHERE r.student_id = ? ORDER BY r.id DESC
  `).all(req.user.id);
  // Completed courses with no request yet.
  const ready = db.prepare(`
    SELECT e.course_id, c.title FROM course_enrollments e JOIN courses c ON c.id = e.course_id
    WHERE e.student_id = ? AND e.status = 'completed' AND c.certificate_enabled = 1
      AND NOT EXISTS (SELECT 1 FROM certificate_requests r WHERE r.course_id = e.course_id AND r.student_id = e.student_id AND r.status IN ('pending','approved'))
      AND NOT EXISTS (SELECT 1 FROM certificates x WHERE x.course_id = e.course_id AND x.student_id = e.student_id AND x.status = 'issued')
  `).all(req.user.id);
  res.json({ certificates, requests, ready });
});

module.exports = { router, writeCertificatePdf, verifyUrlFor, CERT_DIR };
