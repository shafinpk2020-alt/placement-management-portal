'use strict';
/* ==========================================================================
   MESKC Skill Academy — progress and completion engine

   Everything that decides progress, unlocking or certificate eligibility is
   computed here from database rows only. The browser never sends a progress
   figure or a mark that is trusted: lesson completion, quiz and exam scores,
   assignment and project approvals are all read back from their own tables.
   ========================================================================== */
const crypto = require('crypto');
const db = require('../db');
const { logActivity } = require('./activity');
const { notify } = require('./notify');

const parseJson = (s, fallback) => {
  try { const v = JSON.parse(s); return v ?? fallback; } catch (_) { return fallback; }
};
const round1 = (n) => Math.round(Number(n || 0) * 10) / 10;

/** Course levels the courses.level CHECK accepts (db.js). */
const COURSE_LEVELS = ['Beginner', 'Intermediate', 'Advanced', 'Beginner to Intermediate', 'Beginner to Advanced'];
const DELIVERY_MODES = ['Online', 'Offline', 'Hybrid', 'Self-paced online'];
/**
 * Technologies a course can show as icons. The keys are stored in
 * courses.tech_stack_json; public/js/views/tech_icons.js draws each one.
 */
const TECH_STACK = {
  devops: 'DevOps', agile: 'Agile', linux: 'Linux', bash: 'Bash', git: 'Git', github: 'GitHub',
  docker: 'Docker', jenkins: 'Jenkins', cicd: 'CI/CD', aws: 'AWS', cloud: 'Cloud', kubernetes: 'Kubernetes',
  monitoring: 'Monitoring', yaml: 'YAML', python: 'Python', javascript: 'JavaScript', sql: 'SQL',
  html: 'HTML', css: 'CSS', react: 'React', nodejs: 'Node.js', mongodb: 'MongoDB',
  security: 'Security', network: 'Networking', cryptography: 'Cryptography',
  numpy: 'NumPy', pandas: 'pandas', statistics: 'Statistics', visualization: 'Data visualisation', powerbi: 'Power BI', excel: 'Excel',
  ai: 'Artificial intelligence', machinelearning: 'Machine learning', neuralnet: 'Neural networks', nlp: 'Language models',
  seo: 'SEO', content: 'Content', socialmedia: 'Social media', ads: 'Online ads', email: 'Email marketing', analytics: 'Analytics'
};
/** A stored tech_stack_json as a clean list of known keys. */
const techStack = (json) => [...new Set(parseJson(json, []))].filter(k => Object.prototype.hasOwnProperty.call(TECH_STACK, k));

const nowSql = () => new Date().toISOString().replace('T', ' ').slice(0, 19);
/** SQLite 'YYYY-MM-DD HH:MM:SS' (UTC) to epoch milliseconds. */
const sqlTime = (s) => (s ? Date.parse(String(s).replace(' ', 'T') + (String(s).endsWith('Z') ? '' : 'Z')) : NaN);

/* ------------------------------------------------------------- audit */
const insertCourseLog = db.prepare(`
  INSERT INTO course_activity_logs (course_id, student_id, actor_id, actor_role, action, entity_type, entity_id, summary, details_json)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

/**
 * Records an Academy event in the permanent course log. Staff actions are
 * also written to the portal-wide officer audit feed, so admins see them
 * next to every other module's changes.
 */
function logCourse(user, { courseId = null, studentId = null, action, entityType = null, entityId = null, summary, details = null }) {
  insertCourseLog.run(
    courseId, studentId, user?.id || null, user?.role || 'system',
    action, entityType, entityId, summary, details ? JSON.stringify(details) : null
  );
  if (user && (user.role === 'officer' || user.role === 'admin')) {
    logActivity(user, action, entityType || 'academy', entityId, summary, details);
  }
}

/* ------------------------------------------------------------- video */
/**
 * Accepts YouTube, Vimeo or a direct https video file and returns the address
 * to embed. Anything else is refused, so a lesson can never embed an
 * arbitrary page.
 */
function normalizeVideoUrl(raw) {
  const s = String(raw || '').trim();
  if (!s) return { value: '', embed: '', kind: '' };
  let u;
  try { u = new URL(/^[a-z]+:/i.test(s) ? s : `https://${s}`); } catch (_) { return { error: 'Video link must be a web address.' }; }
  if (u.protocol !== 'https:') return { error: 'Video link must start with https://' };
  const host = u.hostname.replace(/^www\.|^m\./, '');
  const startOf = () => {
    const t = u.searchParams.get('t') || u.searchParams.get('start') || '';
    const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(t);
    if (!t || !m) return 0;
    return (Number(m[1] || 0) * 3600) + (Number(m[2] || 0) * 60) + Number(m[3] || 0);
  };
  let id = null;
  if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (u.pathname === '/watch') id = u.searchParams.get('v');
    else id = (/^\/(?:embed|shorts|live)\/([^/?#]+)/.exec(u.pathname) || [])[1];
  } else if (host === 'youtu.be') {
    id = u.pathname.slice(1).split('/')[0];
  }
  if (id !== null) {
    if (!/^[A-Za-z0-9_-]{11}$/.test(id || '')) return { error: 'That YouTube link does not name a video.' };
    const start = startOf();
    return {
      value: `https://www.youtube.com/watch?v=${id}${start ? `&t=${start}s` : ''}`,
      embed: `https://www.youtube-nocookie.com/embed/${id}?rel=0${start ? `&start=${start}` : ''}`,
      kind: 'youtube'
    };
  }
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const vid = (/(\d{6,12})/.exec(u.pathname) || [])[1];
    if (!vid) return { error: 'That Vimeo link does not name a video.' };
    return { value: `https://vimeo.com/${vid}`, embed: `https://player.vimeo.com/video/${vid}`, kind: 'vimeo' };
  }
  if (/\.(mp4|webm)$/i.test(u.pathname)) return { value: u.toString(), embed: u.toString(), kind: 'file' };
  return { error: 'Use a YouTube or Vimeo link, or an https link to an .mp4 or .webm file.' };
}

/* --------------------------------------------------------- structure */
const getCourse = (id) => db.prepare('SELECT * FROM courses WHERE id = ?').get(id);
const getEnrollmentFor = (courseId, studentId) =>
  db.prepare('SELECT * FROM course_enrollments WHERE course_id = ? AND student_id = ?').get(courseId, studentId);

/**
 * The published structure a student works through, in order. Drafts are left
 * out, so they never count towards progress or completion.
 */
function publishedStructure(courseId) {
  const modules = db.prepare(`
    SELECT * FROM course_modules WHERE course_id = ? AND status = 'published' ORDER BY sort_order, id
  `).all(courseId);
  const lessons = db.prepare(`
    SELECT l.* FROM course_lessons l
    JOIN course_modules m ON m.id = l.module_id
    WHERE l.course_id = ? AND l.status = 'published' AND m.status = 'published'
    ORDER BY m.sort_order, m.id, l.sort_order, l.id
  `).all(courseId);
  const quizzes = db.prepare(`
    SELECT q.*, (SELECT COUNT(*) FROM course_quiz_questions x WHERE x.quiz_id = q.id AND x.is_active = 1) AS question_count
    FROM course_quizzes q WHERE q.course_id = ? AND q.status = 'published'
  `).all(courseId).filter(q => q.question_count > 0);
  const assignments = db.prepare(`
    SELECT * FROM course_assignments WHERE course_id = ? AND status = 'published' ORDER BY sort_order, id
  `).all(courseId);
  const examRow = db.prepare(`
    SELECT e.*, (SELECT COUNT(*) FROM course_quiz_questions x WHERE x.exam_id = e.id AND x.is_active = 1) AS question_count
    FROM course_final_exams e WHERE e.course_id = ? AND e.status = 'published'
  `).get(courseId);
  const exam = examRow && examRow.question_count > 0 ? examRow : null;
  return {
    modules: modules.map(m => ({
      ...m,
      objectives: parseJson(m.objectives_json, []),
      lessons: lessons.filter(l => l.module_id === m.id),
      quiz: quizzes.find(q => q.module_id === m.id) || null,
      assignments: assignments.filter(a => a.module_id === m.id)
    })),
    courseAssignments: assignments.filter(a => !a.module_id),
    exam
  };
}

/* ---------------------------------------------------------- attempts */
const KINDS = {
  quiz: { attempts: 'course_quiz_attempts', ref: 'quiz_id', parent: 'course_quizzes', qcol: 'quiz_id' },
  exam: { attempts: 'course_exam_attempts', ref: 'exam_id', parent: 'course_final_exams', qcol: 'exam_id' }
};

function extraAttempts(kind, refId, studentId) {
  return db.prepare(`
    SELECT COALESCE(SUM(extra), 0) n FROM course_attempt_grants WHERE kind = ? AND ref_id = ? AND student_id = ?
  `).get(kind, refId, studentId).n;
}

/** Grades the stored answers of an attempt. Returns { score, max, pct }. */
function gradeAttempt(attempt) {
  const plan = parseJson(attempt.question_ids_json, []);
  const answers = parseJson(attempt.answers_json, {});
  const ids = plan.map(p => p.q);
  if (!ids.length) return { score: 0, max: 0, pct: 0 };
  const rows = db.prepare(`SELECT id, correct_index, marks FROM course_quiz_questions WHERE id IN (${ids.map(() => '?').join(',')})`).all(...ids);
  const byId = new Map(rows.map(r => [r.id, r]));
  let score = 0;
  let max = 0;
  for (const p of plan) {
    const q = byId.get(p.q);
    if (!q) continue;
    max += q.marks;
    const shown = answers[String(p.q)];
    if (shown === undefined || shown === null || shown === '') continue;
    const original = Array.isArray(p.o) ? p.o[Number(shown)] : Number(shown);
    if (original === q.correct_index) score += q.marks;
  }
  return { score: round1(score), max: round1(max), pct: max ? round1((score / max) * 100) : 0 };
}

/**
 * Finishes an attempt: grades what is saved and records the result. Used on
 * submit and for attempts whose time ran out without a submit.
 */
function finalizeAttempt(kind, attempt, { expired = false } = {}) {
  const k = KINDS[kind];
  const parent = db.prepare(`SELECT pass_pct FROM ${k.parent} WHERE id = ?`).get(attempt[k.ref]);
  const g = gradeAttempt(attempt);
  const passed = parent && g.pct >= parent.pass_pct ? 1 : 0;
  const res = db.prepare(`
    UPDATE ${k.attempts}
    SET status = ?, score = ?, max_score = ?, percentage = ?, passed = ?, submitted_at = datetime('now')
    WHERE id = ? AND status = 'in_progress'
  `).run(expired ? 'expired' : 'submitted', g.score, g.max, g.pct, passed, attempt.id);
  return { changed: res.changes > 0, ...g, passed: !!passed };
}

/** Closes every attempt of this student whose time limit (plus grace) has passed. */
const GRACE_MS = 60 * 1000;
function sweepExpired(kind, studentId) {
  const k = KINDS[kind];
  const open = db.prepare(`SELECT * FROM ${k.attempts} WHERE student_id = ? AND status = 'in_progress'`).all(studentId);
  const touched = new Set();
  for (const a of open) {
    if (Date.now() > sqlTime(a.expires_at) + GRACE_MS) {
      if (finalizeAttempt(kind, a, { expired: true }).changed) touched.add(a.enrollment_id);
    }
  }
  return [...touched];
}

function attemptSummary(kind, refId, studentId, maxAttempts) {
  const k = KINDS[kind];
  const rows = db.prepare(`
    SELECT id, attempt_no, status, percentage, passed, started_at, submitted_at, expires_at
    FROM ${k.attempts} WHERE ${k.ref} = ? AND student_id = ? ORDER BY attempt_no
  `).all(refId, studentId);
  const done = rows.filter(r => r.status !== 'in_progress');
  const best = done.reduce((m, r) => Math.max(m, r.percentage), done.length ? 0 : -1);
  const allowed = maxAttempts + extraAttempts(kind, refId, studentId);
  return {
    attempts: rows,
    used: rows.length,
    allowed,
    remaining: Math.max(0, allowed - rows.length),
    best_pct: best >= 0 ? best : null,
    passed: done.some(r => r.passed),
    in_progress: rows.find(r => r.status === 'in_progress') || null
  };
}

/* --------------------------------------------------------- the state */
function latestSubmissions(enrollmentId) {
  const rows = db.prepare(`
    SELECT s.* FROM assignment_submissions s
    WHERE s.enrollment_id = ? AND s.version = (
      SELECT MAX(version) FROM assignment_submissions x WHERE x.assignment_id = s.assignment_id AND x.student_id = s.student_id
    )
  `).all(enrollmentId);
  return new Map(rows.map(r => [r.assignment_id, r]));
}

function assignmentDue(a, enrollment) {
  if (a.due_at) return a.due_at;
  if (a.due_days && enrollment) {
    const t = sqlTime(enrollment.enrolled_at) + a.due_days * 86400000;
    return Number.isFinite(t) ? new Date(t).toISOString().slice(0, 10) + ' 23:59:59' : null;
  }
  return null;
}

/**
 * Computes the full progress state of an enrolment from the database:
 * modules (lessons, quiz, assignments, lock), project, exam, the completion
 * ledger and an overall percentage. Read-only.
 */
function computeState(enrollment, course = getCourse(enrollment.course_id), structure = publishedStructure(enrollment.course_id)) {
  const sid = enrollment.student_id;
  const lessonRows = db.prepare('SELECT lesson_id, status, activity_passed FROM course_progress WHERE enrollment_id = ?').all(enrollment.id);
  const lessonState = new Map(lessonRows.map(r => [r.lesson_id, r]));
  const subs = latestSubmissions(enrollment.id);

  let previousLearningDone = true;
  let units = 0;
  let unitsDone = 0;
  const modules = structure.modules.map((m, idx) => {
    const mandatory = m.lessons.filter(l => l.is_mandatory);
    const lessonsDone = mandatory.filter(l => lessonState.get(l.id)?.status === 'completed').length;
    const lessonsComplete = lessonsDone === mandatory.length;

    const quizNeeded = !!(m.quiz && m.quiz.is_mandatory && course.require_quizzes);
    const quiz = m.quiz ? attemptSummary('quiz', m.quiz.id, sid, m.quiz.max_attempts) : null;
    const quizOk = !quizNeeded || !!quiz?.passed;

    const required = m.assignments.filter(a => a.is_mandatory && course.require_assignments);
    const assignmentRows = m.assignments.map(a => {
      const s = subs.get(a.id);
      return { id: a.id, title: a.title, status: s ? s.status : 'not_submitted', marks: s?.marks ?? null, max_marks: a.max_marks, due_at: assignmentDue(a, enrollment), is_mandatory: !!a.is_mandatory };
    });
    const approved = required.filter(a => subs.get(a.id)?.status === 'approved').length;
    const assignmentsOk = approved === required.length;

    const locked = !!course.sequential_modules && !previousLearningDone;
    const learningDone = lessonsComplete && quizOk;
    const complete = learningDone && assignmentsOk;
    if (m.is_mandatory) previousLearningDone = previousLearningDone && learningDone;

    if (m.is_mandatory) {
      units += mandatory.length + (quizNeeded ? 1 : 0) + required.length;
      unitsDone += lessonsDone + (quizNeeded && quiz?.passed ? 1 : 0) + approved;
    }
    const started = lessonsDone > 0 || (quiz && quiz.used > 0) || assignmentRows.some(a => a.status !== 'not_submitted');
    return {
      id: m.id,
      index: idx + 1,
      title: m.title,
      is_mandatory: !!m.is_mandatory,
      locked,
      lessons_done: lessonsDone,
      lessons_total: mandatory.length,
      lessons_complete: lessonsComplete,
      quiz: m.quiz ? {
        id: m.quiz.id, title: m.quiz.title, required: quizNeeded, pass_pct: m.quiz.pass_pct,
        passed: !!quiz.passed, best_pct: quiz.best_pct, used: quiz.used, allowed: quiz.allowed,
        remaining: quiz.remaining, in_progress_id: quiz.in_progress?.id || null,
        can_start: !locked && lessonsComplete && !quiz.passed && (quiz.remaining > 0 || !!quiz.in_progress)
      } : null,
      assignments: assignmentRows,
      assignments_approved: approved,
      assignments_total: required.length,
      learning_done: learningDone,
      complete,
      status: locked ? 'locked' : complete ? 'completed' : started ? 'in_progress' : 'not_started'
    };
  });

  // Course-level assignments (not tied to a module).
  const courseAssignments = structure.courseAssignments.map(a => {
    const s = subs.get(a.id);
    return { id: a.id, title: a.title, status: s ? s.status : 'not_submitted', marks: s?.marks ?? null, max_marks: a.max_marks, due_at: assignmentDue(a, enrollment), is_mandatory: !!a.is_mandatory };
  });
  const courseReq = structure.courseAssignments.filter(a => a.is_mandatory && course.require_assignments);
  const courseApproved = courseReq.filter(a => subs.get(a.id)?.status === 'approved').length;
  units += courseReq.length;
  unitsDone += courseApproved;

  const mandatoryModules = modules.filter(m => m.is_mandatory);
  const allLearningDone = mandatoryModules.every(m => m.learning_done);

  // Final project
  const projectRow = db.prepare('SELECT * FROM course_projects WHERE course_id = ? AND student_id = ?').get(course.id, sid);
  const projectNeeded = !!course.require_project && !!course.project_title;
  if (projectNeeded) { units += 2; if (projectRow?.status === 'approved') unitsDone += 2; }

  // Final exam
  const exam = structure.exam;
  const examNeeded = !!(course.require_final_exam && exam);
  const examSum = exam ? attemptSummary('exam', exam.id, sid, exam.max_attempts) : null;
  const now = Date.now();
  const window = exam ? {
    opens: exam.available_from || null,
    closes: exam.available_until || null,
    open: (!exam.available_from || sqlTime(exam.available_from) <= now) && (!exam.available_until || sqlTime(exam.available_until) >= now)
  } : null;
  if (examNeeded) { units += 2; if (examSum.passed) unitsDone += 2; }

  const active = enrollment.status === 'active' || enrollment.status === 'completed';
  const examBlock = !exam ? null
    : !active ? 'Your enrolment is not active.'
      : examSum.passed ? 'You have already passed the final examination.'
        : !allLearningDone ? 'Complete every module and pass each module quiz first.'
          : !window.open ? (window.opens && sqlTime(window.opens) > now ? 'The examination window has not opened yet.' : 'The examination window has closed.')
            : (examSum.remaining <= 0 && !examSum.in_progress) ? 'You have used every attempt. Ask the Academy office for another attempt.'
              : null;

  /* ---- completion ledger (the same rows the officer sees) ---- */
  const checks = [];
  if (course.require_all_modules) {
    const done = mandatoryModules.filter(m => m.lessons_complete).length;
    checks.push({ key: 'modules', label: 'All mandatory modules completed', met: done === mandatoryModules.length && mandatoryModules.length > 0, detail: `${done} of ${mandatoryModules.length} modules` });
  }
  const quizModules = mandatoryModules.filter(m => m.quiz?.required);
  if (quizModules.length) {
    const passed = quizModules.filter(m => m.quiz.passed).length;
    checks.push({ key: 'quizzes', label: 'All mandatory module quizzes passed', met: passed === quizModules.length, detail: `${passed} of ${quizModules.length} quizzes` });
  }
  const assignTotal = mandatoryModules.reduce((n, m) => n + m.assignments_total, 0) + courseReq.length;
  if (assignTotal) {
    const ok = mandatoryModules.reduce((n, m) => n + m.assignments_approved, 0) + courseApproved;
    checks.push({ key: 'assignments', label: 'All mandatory assignments approved', met: ok === assignTotal, detail: `${ok} of ${assignTotal} approved` });
  }
  if (projectNeeded) {
    checks.push({ key: 'project', label: 'Final project approved', met: projectRow?.status === 'approved', detail: projectRow ? projectRow.status.replace('_', ' ') : 'Not submitted' });
  }
  if (examNeeded) {
    checks.push({ key: 'exam', label: `Final examination score at least ${exam.pass_pct}%`, met: !!examSum.passed, detail: examSum.best_pct === null ? 'Not attempted' : `Best score ${examSum.best_pct}%` });
  }
  checks.push({ key: 'enrollment', label: 'Enrolment in good standing', met: active, detail: enrollment.status });

  const completed = checks.length > 1 && checks.every(c => c.met);
  const eligible = completed && !!course.certificate_enabled;
  const progressPct = units ? round1((unitsDone / units) * 100) : 0;

  return {
    enrollment_id: enrollment.id,
    course_id: course.id,
    progress_pct: completed ? 100 : Math.min(progressPct, 99.9),
    modules,
    course_assignments: courseAssignments,
    project: {
      required: projectNeeded,
      title: course.project_title,
      submission: projectRow ? {
        id: projectRow.id, title: projectRow.title, status: projectRow.status, marks: projectRow.marks,
        version: projectRow.version, submitted_at: projectRow.submitted_at, reviewed_at: projectRow.reviewed_at
      } : null
    },
    exam: exam ? {
      id: exam.id, title: exam.title, required: examNeeded, pass_pct: exam.pass_pct, time_limit_minutes: exam.time_limit_minutes,
      question_count: exam.questions_per_attempt ? Math.min(exam.questions_per_attempt, exam.question_count) : exam.question_count,
      best_pct: examSum.best_pct, passed: examSum.passed, used: examSum.used, allowed: examSum.allowed,
      remaining: examSum.remaining, in_progress_id: examSum.in_progress?.id || null,
      window, can_start: !examBlock, blocked_reason: examBlock
    } : null,
    all_learning_done: allLearningDone,
    checks,
    completed,
    eligible,
    certificate_enabled: !!course.certificate_enabled
  };
}

/**
 * Recomputes and stores an enrolment's module roll-up and percentage, and
 * marks the course completed the first time every requirement is met.
 * Returns the fresh state.
 */
function refreshEnrollment(enrollmentId) {
  const enrollment = db.prepare('SELECT * FROM course_enrollments WHERE id = ?').get(enrollmentId);
  if (!enrollment) return null;
  const course = getCourse(enrollment.course_id);
  const state = computeState(enrollment, course);
  const upsert = db.prepare(`
    INSERT INTO module_progress (enrollment_id, module_id, lessons_done, lessons_total, quiz_required, quiz_passed, quiz_best_pct,
                                 assignments_approved, assignments_total, status, completed_at, updated_at)
    VALUES (@enrollment_id, @module_id, @lessons_done, @lessons_total, @quiz_required, @quiz_passed, @quiz_best_pct,
            @assignments_approved, @assignments_total, @status, @completed_at, datetime('now'))
    ON CONFLICT (enrollment_id, module_id) DO UPDATE SET
      lessons_done = excluded.lessons_done, lessons_total = excluded.lessons_total,
      quiz_required = excluded.quiz_required, quiz_passed = excluded.quiz_passed, quiz_best_pct = excluded.quiz_best_pct,
      assignments_approved = excluded.assignments_approved, assignments_total = excluded.assignments_total,
      status = excluded.status,
      completed_at = CASE WHEN excluded.status = 'completed' THEN COALESCE(module_progress.completed_at, excluded.completed_at) ELSE NULL END,
      updated_at = datetime('now')
  `);
  let justCompleted = false;
  db.transaction(() => {
    for (const m of state.modules) {
      upsert.run({
        enrollment_id: enrollment.id, module_id: m.id, lessons_done: m.lessons_done, lessons_total: m.lessons_total,
        quiz_required: m.quiz?.required ? 1 : 0, quiz_passed: m.quiz?.passed ? 1 : 0, quiz_best_pct: m.quiz?.best_pct ?? null,
        assignments_approved: m.assignments_approved, assignments_total: m.assignments_total,
        status: m.status, completed_at: m.status === 'completed' ? nowSql() : null
      });
    }
    if (state.completed && enrollment.status === 'active') {
      db.prepare(`UPDATE course_enrollments SET status = 'completed', progress_pct = 100, completed_at = datetime('now'), updated_at = datetime('now') WHERE id = ?`).run(enrollment.id);
      justCompleted = true;
    } else {
      db.prepare(`UPDATE course_enrollments SET progress_pct = ?, updated_at = datetime('now') WHERE id = ?`).run(state.progress_pct, enrollment.id);
    }
  })();
  if (justCompleted) {
    logCourse(null, { courseId: course.id, studentId: enrollment.student_id, action: 'course_completed', entityType: 'enrollment', entityId: enrollment.id, summary: `Completed every requirement of "${course.title}"` });
    notify(enrollment.student_id, 'Course completed',
      course.certificate_enabled && !course.auto_issue_certificate
        ? `You met every requirement of "${course.title}". You can now request your certificate.`
        : `You met every requirement of "${course.title}".`, `#/academy/courses/${course.id}`);
  }
  autoIssueIfDue(enrollment.id, state, course);
  return state;
}

/** Marks activity on an enrolment (for "last active" in reports). */
function touchEnrollment(enrollmentId) {
  db.prepare("UPDATE course_enrollments SET last_activity_at = datetime('now') WHERE id = ?").run(enrollmentId);
}

/* ------------------------------------------------------ certificates */
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I
function newCertificateCode(courseCode) {
  const bytes = crypto.randomBytes(10);
  let tail = '';
  for (let i = 0; i < 10; i++) tail += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  const prefix = String(courseCode || 'SA').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) || 'SA';
  return `MESKC-${prefix}-${new Date().getFullYear()}-${tail}`;
}

/**
 * Issues the certificate for an enrolment that meets every requirement, in one
 * transaction: it approves the student's open request (or, when the course
 * issues automatically, records an approved one), keeps a snapshot of what is
 * printed, and marks the enrolment completed. Eligibility must already have
 * been checked against the database by the caller (state.eligible).
 * actor is the approving officer, or null for automatic issue.
 * Returns { cert } or { status, error }.
 */
function issueCertificate({ enrollmentId, requestId = null, actor = null, state }) {
  const e = db.prepare('SELECT * FROM course_enrollments WHERE id = ?').get(enrollmentId);
  if (!e) return { status: 404, error: 'Enrolment not found.' };
  const course = getCourse(e.course_id);
  if (!course?.certificate_enabled) return { status: 409, error: 'This course no longer awards certificates.' };
  if (!state?.eligible) return { status: 409, error: 'The student does not meet every requirement.' };
  const student = db.prepare('SELECT u.name, s.roll_no FROM users u LEFT JOIN students s ON s.user_id = u.id WHERE u.id = ?').get(e.student_id);
  if (!student) return { status: 409, error: 'The student account no longer exists.' };
  const snapshot = JSON.stringify({ checks: state.checks, progress_pct: state.progress_pct, exam_best_pct: state.exam?.best_pct ?? null, checked_at: new Date().toISOString() });
  let cert;
  try {
    db.transaction(() => {
      if (db.prepare("SELECT 1 FROM certificates WHERE course_id = ? AND student_id = ? AND status = 'issued'").get(e.course_id, e.student_id)) {
        const err = new Error('duplicate'); err.duplicate = true; throw err;
      }
      let rid = requestId;
      if (!rid) rid = db.prepare("SELECT id FROM certificate_requests WHERE course_id = ? AND student_id = ? AND status = 'pending'").get(e.course_id, e.student_id)?.id || null;
      if (rid) {
        const upd = db.prepare("UPDATE certificate_requests SET status = 'approved', reviewed_by = ?, reviewed_at = datetime('now'), officer_feedback = CASE WHEN ? THEN officer_feedback ELSE 'Issued automatically when every requirement was met.' END WHERE id = ? AND status = 'pending'")
          .run(actor?.id || null, actor ? 1 : 0, rid);
        if (!upd.changes) { const err = new Error('raced'); err.raced = true; throw err; }
      } else {
        rid = db.prepare(`
          INSERT INTO certificate_requests (course_id, enrollment_id, student_id, status, eligibility_json, reviewed_by, reviewed_at, officer_feedback)
          VALUES (?, ?, ?, 'approved', ?, ?, datetime('now'), ?)
        `).run(e.course_id, e.id, e.student_id, snapshot, actor?.id || null, actor ? '' : 'Issued automatically when every requirement was met.').lastInsertRowid;
      }
      let code;
      do { code = newCertificateCode(course.code); } while (db.prepare('SELECT 1 FROM certificates WHERE certificate_code = ?').get(code));
      const today = new Date().toISOString().slice(0, 10);
      const certId = db.prepare(`
        INSERT INTO certificates (certificate_code, request_id, course_id, student_id, enrollment_id, student_name, student_roll_no, course_title, course_level,
                                  course_code, duration_hours, final_exam_pct, started_on, completed_on, issue_date, signatory_name, signatory_title,
                                  coordinator_name, coordinator_title, template_key, approved_by, approved_by_name)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(code, rid, course.id, e.student_id, e.id, student.name, student.roll_no || null, course.title, course.level, course.code,
        course.duration_hours, state.exam?.best_pct ?? null, String(e.enrolled_at || '').slice(0, 10) || null,
        String(e.completed_at || today).slice(0, 10), today, course.signatory_name, course.signatory_title,
        course.coordinator_name || '', course.coordinator_name ? (course.coordinator_title || '') : '', course.certificate_template || 'academic',
        actor?.id || null, actor?.name || 'Issued automatically').lastInsertRowid;
      db.prepare('UPDATE certificate_requests SET certificate_id = ? WHERE id = ?').run(certId, rid);
      db.prepare("UPDATE course_enrollments SET status = 'completed', completed_at = COALESCE(completed_at, datetime('now')), progress_pct = 100 WHERE id = ?").run(e.id);
      cert = db.prepare('SELECT * FROM certificates WHERE id = ?').get(certId);
    })();
  } catch (err) {
    if (err.duplicate || String(err.code).startsWith('SQLITE_CONSTRAINT')) return { status: 409, error: 'A certificate for this course has already been issued to this student.' };
    if (err.raced) return { status: 409, error: 'This request was reviewed a moment ago.' };
    throw err;
  }
  logCourse(actor, {
    courseId: course.id, studentId: e.student_id, action: 'academy_certificate_issued', entityType: 'certificate', entityId: cert.id,
    summary: actor
      ? `Approved and issued certificate ${cert.certificate_code} to ${student.name} for "${course.title}"`
      : `Issued certificate ${cert.certificate_code} to ${student.name} for "${course.title}" automatically on completion`,
    details: { request_id: cert.request_id, checks: state.checks, automatic: !actor }
  });
  notify(e.student_id, 'Your certificate is ready',
    `Your certificate for "${course.title}" was ${actor ? 'approved' : 'issued'} (ID ${cert.certificate_code}). Preview, download or print it from My certificates.`, '#/academy/certificates');
  return { cert };
}

/**
 * For courses set to issue automatically: issues the certificate once the
 * enrolment meets every requirement. A course that ever had a certificate for
 * this student (a revoked one included) is left to the Academy office, so a
 * revocation is never undone automatically. Never throws: learning actions
 * must not fail because issuing did.
 */
function autoIssueIfDue(enrollmentId, state, course = null) {
  try {
    if (!state?.eligible) return null;
    const e = db.prepare('SELECT id, course_id, student_id, status FROM course_enrollments WHERE id = ?').get(enrollmentId);
    if (!e || e.status !== 'completed') return null;
    const c = course || getCourse(e.course_id);
    if (!c?.auto_issue_certificate || !c.certificate_enabled) return null;
    if (db.prepare('SELECT 1 FROM certificates WHERE course_id = ? AND student_id = ?').get(e.course_id, e.student_id)) return null;
    return issueCertificate({ enrollmentId: e.id, state }).cert || null;
  } catch (err) {
    console.error('Automatic certificate issue failed', err);
    return null;
  }
}

/** Staff who should hear about a new certificate request. */
function certificateApprovers() {
  return db.prepare(`
    SELECT u.id FROM users u WHERE u.status = 'active' AND (
      u.role = 'admin' OR (u.role = 'officer' AND EXISTS (
        SELECT 1 FROM officer_permissions p JOIN officers o ON o.user_id = p.officer_id
        WHERE p.officer_id = u.id AND p.permission_key = 'approve_academy_certificates' AND p.granted = 1 AND o.is_active = 1)))
  `).all().map(r => r.id);
}

function staffWith(permission) {
  return db.prepare(`
    SELECT u.id FROM users u WHERE u.status = 'active' AND (
      u.role = 'admin' OR (u.role = 'officer' AND EXISTS (
        SELECT 1 FROM officer_permissions p JOIN officers o ON o.user_id = p.officer_id
        WHERE p.officer_id = u.id AND p.permission_key = ? AND p.granted = 1 AND o.is_active = 1)))
  `).all(permission).map(r => r.id);
}

module.exports = {
  parseJson,
  round1,
  COURSE_LEVELS,
  DELIVERY_MODES,
  TECH_STACK,
  techStack,
  sqlTime,
  GRACE_MS,
  KINDS,
  logCourse,
  normalizeVideoUrl,
  getCourse,
  getEnrollmentFor,
  publishedStructure,
  extraAttempts,
  gradeAttempt,
  finalizeAttempt,
  sweepExpired,
  attemptSummary,
  computeState,
  refreshEnrollment,
  touchEnrollment,
  newCertificateCode,
  issueCertificate,
  autoIssueIfDue,
  certificateApprovers,
  staffWith
};
