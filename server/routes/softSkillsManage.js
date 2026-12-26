'use strict';
/**
 * Soft Skills Center, staff side.
 *   manage_soft_skills        courses, lessons, questions, resources, practice topics
 *   assign_soft_skills        assigned training
 *   view_soft_skills_reports  progress, analytics, department reports
 * Staff see scores and activity. What a student wrote or said is never sent here.
 */
const express = require('express');
const db = require('../db');
const { requireRole, requirePermission } = require('../middleware/auth');
const { hasPermission, logActivity } = require('../utils/activity');
const { notifyMany } = require('../utils/notify');
const { checkBody, cleanText, cleanUrl } = require('../utils/validate');
const { buildXlsx } = require('../utils/export');
const { getAiConfig } = require('../utils/aiInterviewer');
const { DIM_KEYS, DIMENSIONS } = require('../utils/softSkillsEval');
const S = require('../utils/softSkills');
const { buildDepartmentPdf } = require('../utils/softSkillsReport');

const router = express.Router();
router.use(requireRole('admin', 'officer'));

const manage = requirePermission('manage_soft_skills');
const assign = requirePermission('assign_soft_skills');
const report = requirePermission('view_soft_skills_reports');
const { parse } = S;
const log = (req, action, type, id, text) => logActivity(req.user, action, type, Number(id), text);

/** Reads and checks body fields. spec: { name: [label, max, required] }. Returns { value } or { error }. */
function fields(body, spec) {
  const value = {};
  for (const [key, [label, max, required]] of Object.entries(spec)) {
    const r = cleanText(body[key], label, max);
    if (r.error) return r;
    if (required && !r.value) return { error: `${label} is required.` };
    value[key] = r.value;
  }
  return { value };
}
const lines = (text) => String(text || '').split('\n').map(l => l.trim()).filter(Boolean);
const oneOf = (v, list, fallback) => (list.includes(v) ? v : fallback);
const find = (table, id) => db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(Number(id) || 0);

/* ==========================================================================
   Analytics, students and reports
   ========================================================================== */
const filterOf = (query) => ({ department: String(query.department || ''), batch: Number(query.batch) || null, search: String(query.q || '').trim().slice(0, 60) });

router.get('/overview', (req, res) => {
  const can = Object.fromEntries(['manage_soft_skills', 'assign_soft_skills', 'view_soft_skills_reports'].map(k => [k, hasPermission(req.user, k)]));
  if (!Object.values(can).some(Boolean)) return res.status(403).json({ error: 'You do not have permission to perform this action.' });
  const ai = getAiConfig();
  const out = { can, ai: { active: ai.enabled, configured: ai.configured, model: ai.enabled ? ai.model : null }, options: optionsOf() };
  if (can.view_soft_skills_reports) {
    const rows = S.cohort(filterOf(req.query));
    const ids = new Set(rows.map(r => r.id));
    const est = rows.filter(r => r.estimated !== null);
    const from = S.addDays(S.today(), -55);
    const weeks = new Map();
    const kinds = {};
    for (const s of db.prepare("SELECT student_id, kind, completed_at FROM ss_sessions WHERE status = 'completed'").iterate()) {
      if (!ids.has(s.student_id)) continue;
      kinds[s.kind] = (kinds[s.kind] || 0) + 1;
      const d = S.localDay(s.completed_at);
      if (d < from) continue;
      const w = Math.floor((Date.parse(d) - Date.parse(from)) / 604800000);
      const e = weeks.get(w) || { sessions: 0, students: new Set() };
      e.sessions += 1;
      e.students.add(s.student_id);
      weeks.set(w, e);
    }
    out.analytics = {
      students: rows.length, practised: rows.filter(r => r.sessions).length, active_30: rows.filter(r => r.active_30).length,
      sessions: rows.reduce((n, r) => n + r.sessions, 0), minutes: rows.reduce((n, r) => n + r.minutes, 0),
      estimated: S.mean(est.map(r => r.estimated)), estimated_students: est.length,
      verified: S.mean(rows.map(r => r.verified).filter(v => v !== null)), verified_students: rows.filter(r => r.verified !== null).length,
      dimensions: S.dimensionAverages(rows),
      weeks: Array.from({ length: 8 }, (_, i) => ({ start: S.addDays(from, i * 7), sessions: weeks.get(i)?.sessions || 0, students: weeks.get(i)?.students.size || 0 })),
      kinds: Object.entries(kinds).map(([k, count]) => ({ label: S.ACTIVITIES[k].label, count })).sort((a, b) => b.count - a.count),
      support: est.filter(r => r.estimated < 50).sort((a, b) => a.estimated - b.estimated).slice(0, 8).map(r => ({ id: r.id, name: r.name, department: r.department, estimated: r.estimated, weakest: r.weakest })),
      departments: S.departments(rows)
    };
  }
  res.json(out);
});

function optionsOf() {
  return {
    departments: db.prepare("SELECT DISTINCT s.department AS d FROM students s JOIN users u ON u.id = s.user_id WHERE u.status = 'active' AND s.department IS NOT NULL AND s.department <> '' ORDER BY d").all().map(r => r.d),
    batches: db.prepare('SELECT DISTINCT batch_year AS b FROM students WHERE batch_year IS NOT NULL ORDER BY b').all().map(r => r.b),
    courses: db.prepare("SELECT id, title FROM ss_courses WHERE status = 'published' ORDER BY sort_order, id").all(),
    activities: Object.entries(S.ACTIVITIES).map(([key, a]) => ({ key, label: a.label })), areas: S.AREAS, levels: S.LEVELS
  };
}

router.get('/students', report, (req, res) => res.json({ students: S.cohort(filterOf(req.query)) }));

router.get('/students/:id', report, (req, res) => {
  const student = db.prepare("SELECT u.id, u.name, s.roll_no, s.department, s.programme, s.batch_year FROM users u JOIN students s ON s.user_id = u.id WHERE u.id = ? AND u.role = 'student'").get(Number(req.params.id) || 0);
  if (!student) return res.status(404).json({ error: 'Student not found.' });
  const p = S.profile(student.id);
  p.weaknesses.habits = p.weaknesses.habits.map(h => ({ rule: h.rule, count: h.count }));   // the examples are the student's own words
  const plan = S.planFor(student.id);
  res.json({ student, profile: p, assignments: S.assignmentsFor(student.id), courses: S.coursesFor(student.id), plan: plan && { goal_label: plan.goal_label, pct: plan.pct, finished: plan.finished, total: plan.total } });
});

const describe = (f) => [f.department || 'All departments', f.batch ? `Batch ${f.batch}` : 'All batches'].join(', ');

router.get('/report.pdf', report, (req, res) => {
  const f = filterOf(req.query);
  const rows = S.cohort(f);
  log(req, 'soft_skills_report_downloaded', 'soft_skills', 0, `Downloaded the soft skills PDF report: ${describe(f)}`);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', 'attachment; filename="soft-skills-departments.pdf"');
  res.send(buildDepartmentPdf({ rows, departments: S.departments(rows), dimensions: S.dimensionAverages(rows), filter: describe(f) }));
});

router.get('/report.xlsx', report, (req, res) => {
  const f = filterOf(req.query);
  const rows = S.cohort(f);
  const v = (x) => (x === null || x === undefined ? '' : x);
  const buf = buildXlsx([
    { name: 'Departments', rows: [['Department', 'Students', 'Practised', 'Activities', 'Estimated score (%)', 'Students with an estimate', 'Verified test score (%)', 'Students with a test'], ...S.departments(rows).map(d => [d.department, d.students, d.active, d.sessions, v(d.estimated), d.estimated_students, v(d.verified), d.verified_students])] },
    { name: 'Students', rows: [['Name', 'Roll no', 'Department', 'Programme', 'Batch', 'Activities', 'Minutes', 'Estimated score (%)', 'Verified test score (%)', 'Tests', ...DIM_KEYS.map(k => `${DIMENSIONS[k]} (est. %)`), 'Last active'],
      ...rows.map(r => [r.name, v(r.roll_no), v(r.department), v(r.programme), v(r.batch_year), r.sessions, r.minutes, v(r.estimated), v(r.verified), r.tests, ...DIM_KEYS.map(k => v(r.dimensions[k])), r.last_active ? S.localDay(r.last_active) : ''])] },
    { name: 'About the scores', rows: [['Score', 'Meaning'], ['Estimated', `Automatic evaluation of spoken and written practice. Shown after ${S.MIN_SCORED} scored practices. Not an official mark.`], ['Verified', 'Timed tests marked against an answer key.'], ['Filter', describe(f)]] }
  ]);
  log(req, 'soft_skills_report_downloaded', 'soft_skills', 0, `Downloaded the soft skills Excel report: ${describe(f)}`);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename="soft-skills-departments.xlsx"');
  res.send(buf);
});

/* ==========================================================================
   Assigned training
   ========================================================================== */
router.get('/assignments', assign, (_req, res) => {
  const people = db.prepare('SELECT student_id FROM ss_assignment_students WHERE assignment_id = ?').pluck();
  res.json({
    assignments: db.prepare('SELECT a.*, u.name AS author FROM ss_assignments a LEFT JOIN users u ON u.id = a.created_by ORDER BY a.id DESC').all().map(a => {
      const st = people.all(a.id).map(id => S.assignmentStatus(a, id));
      return { ...a, activity: S.activityLabel(a), students: st.length, finished: st.filter(x => x.finished).length, overdue: st.filter(x => x.overdue).length };
    })
  });
});

router.get('/assignments/:id', assign, (req, res) => {
  const a = find('ss_assignments', req.params.id);
  if (!a) return res.status(404).json({ error: 'That training was not found.' });
  const students = db.prepare('SELECT u.id, u.name, s.roll_no, s.department FROM ss_assignment_students x JOIN users u ON u.id = x.student_id LEFT JOIN students s ON s.user_id = u.id WHERE x.assignment_id = ? ORDER BY u.name').all(a.id);
  res.json({ assignment: { ...a, activity: S.activityLabel(a) }, students: students.map(s => ({ ...s, ...S.assignmentStatus(a, s.id) })) });
});

router.post('/assignments', assign, checkBody({ text: ['title', 'note', 'department', 'due_date'], numbers: ['course_id', 'times', 'min_score', 'batch'], choices: { kind: Object.keys(S.ACTIVITIES), area: ['grammar', 'vocabulary'] } }), (req, res) => {
  const b = req.body;
  const f = fields(b, { title: ['Title', 120, true], note: ['Note', 600] });
  if (f.error) return res.status(400).json(f);
  if (!b.kind) return res.status(400).json({ error: 'Choose an activity.' });
  let courseId = null;
  if (b.kind === 'course') {
    const c = db.prepare("SELECT id FROM ss_courses WHERE id = ? AND status = 'published'").get(Number(b.course_id) || 0);
    if (!c) return res.status(400).json({ error: 'Choose a published course.' });
    courseId = c.id;
  }
  const times = b.kind === 'course' ? 1 : Number(b.times || 1);
  if (!Number.isInteger(times) || times < 1 || times > 30) return res.status(400).json({ error: 'Set how many times between 1 and 30.' });
  const min = b.min_score === undefined || b.min_score === null || b.min_score === '' || b.kind === 'course' ? null : Number(b.min_score);
  if (min !== null && (!Number.isInteger(min) || min < 1 || min > 100)) return res.status(400).json({ error: 'The minimum score must be between 1 and 100.' });
  const due = b.due_date || null;
  if (due && (!/^\d{4}-\d{2}-\d{2}$/.test(due) || Number.isNaN(Date.parse(due)) || due < S.today())) return res.status(400).json({ error: 'The due date must be today or later.' });

  const where = ["u.role = 'student'", "u.status = 'active'"];
  const args = [];
  let audience;
  if (Array.isArray(b.student_ids) && b.student_ids.length) {
    const ids = [...new Set(b.student_ids.map(Number))];
    if (ids.length > 500 || ids.some(n => !Number.isInteger(n))) return res.status(400).json({ error: 'Choose up to 500 students.' });
    where.push(`u.id IN (${ids.map(() => '?').join(',')})`);
    args.push(...ids);
  } else {
    if (b.department) { where.push('s.department = ?'); args.push(b.department); }
    if (b.batch) { where.push('s.batch_year = ?'); args.push(Number(b.batch)); }
    audience = describe({ department: b.department, batch: b.batch });
  }
  const ids = db.prepare(`SELECT u.id FROM users u JOIN students s ON s.user_id = u.id WHERE ${where.join(' AND ')}`).pluck().all(...args);
  if (!ids.length) return res.status(422).json({ error: 'No students match that choice.' });
  audience ||= `${ids.length} chosen student${ids.length > 1 ? 's' : ''}`;

  const id = db.transaction(() => {
    const aid = db.prepare('INSERT INTO ss_assignments (title, note, kind, area, course_id, times, min_score, due_date, audience, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(f.value.title, f.value.note, b.kind, b.kind === 'test' ? b.area || null : null, courseId, times, min, due, audience, req.user.id).lastInsertRowid;
    const add = db.prepare('INSERT INTO ss_assignment_students (assignment_id, student_id) VALUES (?, ?)');
    ids.forEach(s => add.run(aid, s));
    return aid;
  })();
  notifyMany(ids, `Soft skills training: ${f.value.title}`, due ? `Please finish it by ${due}.` : 'New training has been assigned to you.', '#/soft-skills');
  log(req, 'soft_skills_assigned', 'ss_assignment', id, `Assigned "${f.value.title}" to ${audience} (${ids.length})`);
  res.status(201).json({ id, message: `Assigned to ${ids.length} student${ids.length > 1 ? 's' : ''}.` });
});

router.delete('/assignments/:id', assign, (req, res) => {
  const a = find('ss_assignments', req.params.id);
  if (!a) return res.status(404).json({ error: 'That training was not found.' });
  db.prepare('DELETE FROM ss_assignments WHERE id = ?').run(a.id);
  log(req, 'soft_skills_assignment_deleted', 'ss_assignment', a.id, `Removed the training "${a.title}"`);
  res.json({ message: 'Training removed. Students keep their practice and scores.' });
});

/* ==========================================================================
   Courses, lessons and questions
   ========================================================================== */
router.get('/courses', manage, (_req, res) => res.json({
  courses: db.prepare(`SELECT c.*, (SELECT COUNT(*) FROM ss_lessons l WHERE l.course_id = c.id) AS lessons, (SELECT COUNT(*) FROM ss_questions x WHERE x.course_id = c.id AND x.is_active = 1) AS questions,
    (SELECT COUNT(DISTINCT p.student_id) FROM ss_lesson_progress p JOIN ss_lessons l ON l.id = p.lesson_id WHERE l.course_id = c.id) AS learners FROM ss_courses c ORDER BY c.sort_order, c.id`).all()
}));

const ICONS = ['book', 'chat', 'mail', 'users', 'clock', 'briefcase', 'puzzle', 'mic', 'megaphone', 'lightbulb', 'handshake', 'target'];
function readCourse(body) {
  const f = fields(body, { title: ['Title', 120, true], skill: ['Skill', 60, true], description: ['Description', 600] });
  if (f.error) return f;
  return { value: { ...f.value, level: oneOf(body.level, S.LEVELS, 'Beginner'), icon: oneOf(body.icon, ICONS, 'book'), status: oneOf(body.status, ['draft', 'published'], 'draft') } };
}
const taken = (title, id = 0) => db.prepare('SELECT 1 FROM ss_courses WHERE title = ? AND id <> ?').get(title, id);

router.post('/courses', manage, (req, res) => {
  const r = readCourse(req.body);
  if (r.error) return res.status(400).json(r);
  const v = r.value;
  if (taken(v.title)) return res.status(409).json({ error: 'A course with that title already exists.' });
  if (v.status === 'published') return res.status(422).json({ error: 'Save the course as a draft first, then add a lesson before you publish it.' });
  const id = db.prepare('INSERT INTO ss_courses (title, skill, level, description, icon, status, sort_order, created_by) VALUES (@title, @skill, @level, @description, @icon, @status, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM ss_courses), @by)').run({ ...v, by: req.user.id }).lastInsertRowid;
  log(req, 'soft_skills_course_created', 'ss_course', id, `Created the soft skills course "${v.title}"`);
  res.status(201).json({ id, message: 'Course created. Add its lessons next.' });
});

router.get('/courses/:id', manage, (req, res) => {
  const course = find('ss_courses', req.params.id);
  if (!course) return res.status(404).json({ error: 'That course was not found.' });
  res.json({
    course, icons: ICONS, lessons: db.prepare('SELECT * FROM ss_lessons WHERE course_id = ? ORDER BY sort_order, id').all(course.id),
    questions: db.prepare('SELECT * FROM ss_questions WHERE course_id = ? ORDER BY id').all(course.id).map(questionOut)
  });
});

router.put('/courses/:id', manage, (req, res) => {
  const c = find('ss_courses', req.params.id);
  if (!c) return res.status(404).json({ error: 'That course was not found.' });
  const r = readCourse({ ...c, ...req.body });
  if (r.error) return res.status(400).json(r);
  const v = r.value;
  if (taken(v.title, c.id)) return res.status(409).json({ error: 'A course with that title already exists.' });
  if (v.status === 'published' && !db.prepare('SELECT 1 FROM ss_lessons WHERE course_id = ?').get(c.id)) return res.status(422).json({ error: 'Add at least one lesson before you publish the course.' });
  db.prepare("UPDATE ss_courses SET title = @title, skill = @skill, level = @level, description = @description, icon = @icon, status = @status, updated_at = datetime('now') WHERE id = @id").run({ ...v, id: c.id });
  log(req, 'soft_skills_course_updated', 'ss_course', c.id, `Updated the soft skills course "${v.title}"${v.status !== c.status ? ` (${v.status})` : ''}`);
  res.json({ message: v.status !== c.status ? (v.status === 'published' ? 'Course published.' : 'Course hidden from students.') : 'Course saved.' });
});

router.delete('/courses/:id', manage, (req, res) => {
  const c = find('ss_courses', req.params.id);
  if (!c) return res.status(404).json({ error: 'That course was not found.' });
  if (db.prepare('SELECT 1 FROM ss_lesson_progress p JOIN ss_lessons l ON l.id = p.lesson_id WHERE l.course_id = ?').get(c.id) || db.prepare('SELECT 1 FROM ss_assignments WHERE course_id = ?').get(c.id)) {
    return res.status(409).json({ error: 'Students have started this course or it is assigned to them. Unpublish it instead.' });
  }
  db.prepare('DELETE FROM ss_courses WHERE id = ?').run(c.id);
  log(req, 'soft_skills_course_deleted', 'ss_course', c.id, `Deleted the soft skills course "${c.title}"`);
  res.json({ message: 'Course deleted.' });
});

function readLesson(body) {
  const f = fields(body, { title: ['Title', 120, true], body: ['Lesson text', 12000, true], try_it: ['Exercise', 1000] });
  if (f.error) return f;
  const minutes = Number(body.minutes || 5);
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 120) return { error: 'Minutes must be between 1 and 120.' };
  return { value: { ...f.value, minutes } };
}
router.post('/courses/:id/lessons', manage, (req, res) => {
  const c = find('ss_courses', req.params.id);
  if (!c) return res.status(404).json({ error: 'That course was not found.' });
  const r = readLesson(req.body);
  if (r.error) return res.status(400).json(r);
  const id = db.prepare('INSERT INTO ss_lessons (course_id, title, body, try_it, minutes, sort_order) VALUES (@course, @title, @body, @try_it, @minutes, (SELECT COALESCE(MAX(sort_order), -1) + 1 FROM ss_lessons WHERE course_id = @course))').run({ ...r.value, course: c.id }).lastInsertRowid;
  log(req, 'soft_skills_lesson_created', 'ss_lesson', id, `Added the lesson "${r.value.title}" to "${c.title}"`);
  res.status(201).json({ id, message: 'Lesson added.' });
});
router.put('/lessons/:id', manage, (req, res) => {
  const l = find('ss_lessons', req.params.id);
  if (!l) return res.status(404).json({ error: 'That lesson was not found.' });
  const r = readLesson({ ...l, ...req.body });
  if (r.error) return res.status(400).json(r);
  db.prepare('UPDATE ss_lessons SET title = @title, body = @body, try_it = @try_it, minutes = @minutes WHERE id = @id').run({ ...r.value, id: l.id });
  log(req, 'soft_skills_lesson_updated', 'ss_lesson', l.id, `Updated the lesson "${r.value.title}"`);
  res.json({ message: 'Lesson saved.' });
});
router.post('/lessons/:id/move', manage, checkBody({ choices: { direction: ['up', 'down'] } }), (req, res) => {
  const l = find('ss_lessons', req.params.id);
  if (!l) return res.status(404).json({ error: 'That lesson was not found.' });
  const list = db.prepare('SELECT id FROM ss_lessons WHERE course_id = ? ORDER BY sort_order, id').pluck().all(l.course_id);
  const at = list.indexOf(l.id);
  const to = req.body.direction === 'up' ? at - 1 : at + 1;
  if (to < 0 || to >= list.length) return res.status(409).json({ error: 'The lesson is already at the end of the list.' });
  [list[at], list[to]] = [list[to], list[at]];
  const set = db.prepare('UPDATE ss_lessons SET sort_order = ? WHERE id = ?');
  db.transaction(() => list.forEach((id, i) => set.run(i, id)))();
  res.json({ message: 'Lesson moved.' });
});
router.delete('/lessons/:id', manage, (req, res) => {
  const l = find('ss_lessons', req.params.id);
  if (!l) return res.status(404).json({ error: 'That lesson was not found.' });
  const c = find('ss_courses', l.course_id);
  if (c.status === 'published' && db.prepare('SELECT COUNT(*) AS n FROM ss_lessons WHERE course_id = ?').get(c.id).n === 1) return res.status(409).json({ error: 'A published course needs at least one lesson. Unpublish it first.' });
  db.prepare('DELETE FROM ss_lessons WHERE id = ?').run(l.id);
  log(req, 'soft_skills_lesson_deleted', 'ss_lesson', l.id, `Deleted the lesson "${l.title}"`);
  res.json({ message: 'Lesson deleted.' });
});

const questionOut = ({ options_json, ...x }) => ({ ...x, options: parse(options_json, []) });
function readQuestion(body) {
  const f = fields(body, { topic: ['Topic', 60, true], question: ['Question', 600, true], explanation: ['Explanation', 600] });
  if (f.error) return f;
  const options = (Array.isArray(body.options) ? body.options : []).map(o => (typeof o === 'string' ? o.trim() : '')).filter(Boolean);
  if (options.length < 2 || options.length > 6) return { error: 'Give between 2 and 6 answer options.' };
  if (options.some(o => o.length > 300)) return { error: 'Keep each option under 300 characters.' };
  if (new Set(options.map(o => o.toLowerCase())).size !== options.length) return { error: 'Two options are the same.' };
  const at = Number(body.answer_index);
  if (body.answer_index === null || body.answer_index === '' || !Number.isInteger(at) || at < 0 || at >= options.length) return { error: 'Mark the correct option.' };
  return { value: { ...f.value, options: JSON.stringify(options), answer: at, level: oneOf(body.level, S.LEVELS, 'Beginner'), active: body.is_active === false || body.is_active === 0 ? 0 : 1 } };
}
router.get('/questions', manage, (req, res) => {
  const area = oneOf(req.query.area, Object.keys(S.AREAS), null);
  const like = `%${String(req.query.q || '').slice(0, 60).replace(/[\\%_]/g, '\\$&')}%`;
  res.json({ questions: db.prepare(`SELECT * FROM ss_questions WHERE course_id IS NULL ${area ? 'AND area = @area' : ''} AND (question LIKE @like ESCAPE '\\' OR topic LIKE @like ESCAPE '\\') ORDER BY area, topic, id`).all({ ...(area ? { area } : {}), like }).map(questionOut) });
});
router.post('/questions', manage, checkBody({ numbers: ['course_id'], choices: { area: Object.keys(S.AREAS) } }), (req, res) => {
  const course = req.body.course_id ? find('ss_courses', req.body.course_id) : null;
  if (req.body.course_id && !course) return res.status(404).json({ error: 'That course was not found.' });
  if (!course && !req.body.area) return res.status(400).json({ error: 'Choose an area.' });
  const r = readQuestion(req.body);
  if (r.error) return res.status(400).json(r);
  const id = db.prepare('INSERT INTO ss_questions (area, course_id, topic, level, question, options_json, answer_index, explanation, is_active, created_by) VALUES (@area, @course, @topic, @level, @question, @options, @answer, @explanation, @active, @by)')
    .run({ ...r.value, area: course ? 'workplace' : req.body.area, course: course?.id || null, by: req.user.id }).lastInsertRowid;
  log(req, 'soft_skills_question_created', 'ss_question', id, `Added a ${r.value.topic} question`);
  res.status(201).json({ id, message: 'Question added.' });
});
router.put('/questions/:id', manage, (req, res) => {
  const x = find('ss_questions', req.params.id);
  if (!x) return res.status(404).json({ error: 'That question was not found.' });
  const r = readQuestion({ ...questionOut(x), ...req.body });
  if (r.error) return res.status(400).json(r);
  // Past results keep the mark they were given; a changed answer key must not rewrite them.
  const used = db.prepare('SELECT 1 FROM ss_test_answers WHERE question_id = ?').get(x.id);
  if (used && (r.value.options !== x.options_json || r.value.answer !== x.answer_index)) {
    return res.status(409).json({ error: 'Students have already answered this question, so its options and answer are fixed. Hide it and add a new one.' });
  }
  db.prepare("UPDATE ss_questions SET topic = @topic, level = @level, question = @question, options_json = @options, answer_index = @answer, explanation = @explanation, is_active = @active, updated_at = datetime('now') WHERE id = @id").run({ ...r.value, id: x.id });
  log(req, 'soft_skills_question_updated', 'ss_question', x.id, `Updated a ${r.value.topic} question`);
  res.json({ message: 'Question saved.' });
});
router.delete('/questions/:id', manage, (req, res) => {
  const x = find('ss_questions', req.params.id);
  if (!x) return res.status(404).json({ error: 'That question was not found.' });
  if (db.prepare('SELECT 1 FROM ss_test_answers WHERE question_id = ?').get(x.id)) return res.status(409).json({ error: 'Students have already answered this question. Hide it instead, so their results stay correct.' });
  db.prepare('DELETE FROM ss_questions WHERE id = ?').run(x.id);
  log(req, 'soft_skills_question_deleted', 'ss_question', x.id, `Deleted a ${x.topic} question`);
  res.json({ message: 'Question deleted.' });
});

/* ==========================================================================
   Learning resources
   ========================================================================== */
function readResource(body) {
  const f = fields(body, { title: ['Title', 120, true], skill: ['Skill', 60, true], summary: ['Summary', 300], body: ['Text', 20000] });
  if (f.error) return f;
  const u = cleanUrl(body.url, 'Link');
  if (u.error) return u;
  if (!u.value && !f.value.body) return { error: 'Add a link or some text for students to read.' };
  return { value: { ...f.value, url: u.value, type: oneOf(body.type, ['article', 'video', 'website', 'template'], 'article'), level: oneOf(body.level, S.LEVELS, 'Beginner'), status: oneOf(body.status, ['draft', 'published'], 'draft') } };
}
router.get('/resources', manage, (_req, res) => res.json({ resources: db.prepare('SELECT * FROM ss_resources ORDER BY id DESC').all() }));
router.post('/resources', manage, (req, res) => {
  const r = readResource(req.body);
  if (r.error) return res.status(400).json(r);
  const id = db.prepare('INSERT INTO ss_resources (title, skill, type, level, summary, body, url, status, created_by) VALUES (@title, @skill, @type, @level, @summary, @body, @url, @status, @by)').run({ ...r.value, by: req.user.id }).lastInsertRowid;
  log(req, 'soft_skills_resource_created', 'ss_resource', id, `Added the resource "${r.value.title}"`);
  res.status(201).json({ id, message: 'Resource added.' });
});
router.put('/resources/:id', manage, (req, res) => {
  const x = find('ss_resources', req.params.id);
  if (!x) return res.status(404).json({ error: 'That resource was not found.' });
  const r = readResource({ ...x, ...req.body });
  if (r.error) return res.status(400).json(r);
  db.prepare("UPDATE ss_resources SET title = @title, skill = @skill, type = @type, level = @level, summary = @summary, body = @body, url = @url, status = @status, updated_at = datetime('now') WHERE id = @id").run({ ...r.value, id: x.id });
  log(req, 'soft_skills_resource_updated', 'ss_resource', x.id, `Updated the resource "${r.value.title}"`);
  res.json({ message: 'Resource saved.' });
});
router.delete('/resources/:id', manage, (req, res) => {
  const x = find('ss_resources', req.params.id);
  if (!x) return res.status(404).json({ error: 'That resource was not found.' });
  db.prepare('DELETE FROM ss_resources WHERE id = ?').run(x.id);
  log(req, 'soft_skills_resource_deleted', 'ss_resource', x.id, `Deleted the resource "${x.title}"`);
  res.json({ message: 'Resource deleted.' });
});

/* ==========================================================================
   Practice topics. Lists are edited as text, one item per line.
   ========================================================================== */
const KINDS = ['speaking', 'interview', 'gd', 'public_speaking', 'challenge', 'readiness'];
const contentOut = ({ details_json, ...c }) => ({ ...c, details: parse(details_json, {}) });

function readContent(kind, body) {
  const f = fields(body, { title: ['Title', 120, true], prompt: ['Task or question', 800, true], opening: ['Opening line', 400], closing: ['Closing line', 400], sample: ['Model answer', 4000], questions: ['Questions', 4000], pro: ['Points for', 4000], con: ['Points against', 4000], points: ['Key points', 6000] });
  if (f.error) return f;
  const v = f.value;
  const list = Object.fromEntries(['questions', 'pro', 'con', 'points'].map(k => [k, lines(v[k])]));
  let details;
  if (kind === 'speaking') {
    if (list.questions.length < 3 || list.questions.length > 10) return { error: 'Write between 3 and 10 questions, one on each line.' };
    details = { opening: v.opening, questions: list.questions, closing: v.closing };
  } else if (kind === 'gd') {
    if (list.pro.length < 2 || list.con.length < 2) return { error: 'Write at least 2 points for and 2 points against, one on each line.' };
    details = { pro: list.pro, con: list.con };
  } else {
    if (list.points.length < 2 || list.points.length > 8) return { error: 'Write between 2 and 8 key points, one on each line.' };
    details = { points: list.points };
    if (kind === 'interview') Object.assign(details, { type: oneOf(body.type, ['HR', 'Behavioural', 'Situational'], 'HR'), sample: v.sample });
    if (kind === 'public_speaking') details.minutes = oneOf(Number(body.minutes), [1, 2, 3, 5], 2);
    if (kind === 'challenge') details.slot = oneOf(body.slot, ['speak', 'write', 'workplace'], 'speak');
  }
  return { value: { title: v.title, prompt: v.prompt, details: JSON.stringify(details), level: oneOf(body.level, S.LEVELS, 'Beginner'), active: body.is_active === false || body.is_active === 0 ? 0 : 1 } };
}
router.get('/content', manage, (req, res) => {
  const kind = oneOf(req.query.kind, KINDS, 'speaking');
  res.json({ kind, items: db.prepare('SELECT c.*, (SELECT COUNT(*) FROM ss_sessions s WHERE s.content_id = c.id) AS uses FROM ss_content c WHERE kind = ? ORDER BY id').all(kind).map(contentOut) });
});
router.post('/content', manage, checkBody({ choices: { kind: KINDS } }), (req, res) => {
  if (!req.body.kind) return res.status(400).json({ error: 'Choose an activity.' });
  const r = readContent(req.body.kind, req.body);
  if (r.error) return res.status(400).json(r);
  const id = db.prepare('INSERT INTO ss_content (kind, title, prompt, level, details_json, is_active, created_by) VALUES (@kind, @title, @prompt, @level, @details, @active, @by)').run({ ...r.value, kind: req.body.kind, by: req.user.id }).lastInsertRowid;
  log(req, 'soft_skills_topic_created', 'ss_content', id, `Added the practice topic "${r.value.title}"`);
  res.status(201).json({ id, message: 'Topic added.' });
});
router.put('/content/:id', manage, (req, res) => {
  const c = find('ss_content', req.params.id);
  if (!c) return res.status(404).json({ error: 'That topic was not found.' });
  const d = parse(c.details_json, {});
  const text = Object.fromEntries(Object.entries(d).map(([k, v]) => [k, Array.isArray(v) ? v.join('\n') : v]));
  const r = readContent(c.kind, { ...c, ...text, ...req.body });
  if (r.error) return res.status(400).json(r);
  db.prepare("UPDATE ss_content SET title = @title, prompt = @prompt, level = @level, details_json = @details, is_active = @active, updated_at = datetime('now') WHERE id = @id").run({ ...r.value, id: c.id });
  log(req, 'soft_skills_topic_updated', 'ss_content', c.id, `Updated the practice topic "${r.value.title}"`);
  res.json({ message: 'Topic saved.' });
});
router.delete('/content/:id', manage, (req, res) => {
  const c = find('ss_content', req.params.id);
  if (!c) return res.status(404).json({ error: 'That topic was not found.' });
  db.prepare('DELETE FROM ss_content WHERE id = ?').run(c.id);
  log(req, 'soft_skills_topic_deleted', 'ss_content', c.id, `Deleted the practice topic "${c.title}"`);
  res.json({ message: 'Topic deleted. Finished practice keeps its scores.' });
});

module.exports = router;
