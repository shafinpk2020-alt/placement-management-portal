/* Soft Skills Center for the placement cell and officers. Tabs follow permissions. */
import { api } from '../api.js';
import {
  el, icon, field, input, select, textarea, toast, modal, confirmAction, emptyState, sectionHead, linkRow, pageHead, date, relative, readForm
} from '../ui.js';
import { chartCard, kpi, barChart, groupedColumns } from '../charts.js';
import { navigate } from '../router.js';
import { person } from '../photo.js';
import { levelBadge } from './career_common.js';
import { acBadge, progressBar } from './academy_common.js';
import { estBadge, verBadge, skillBars, radarCard, heatCard, ringOrDash, run } from './soft_skills_common.js';
import { shortDay } from './soft_skills_practice.js';

const M = '/soft-skills/manage';
const HOME = '/cms/soft-skills';
const TABS = [
  ['overview', 'Analytics', 'view_soft_skills_reports'], ['students', 'Student progress', 'view_soft_skills_reports'], ['departments', 'Departments', 'view_soft_skills_reports'],
  ['training', 'Assigned training', 'assign_soft_skills'], ['courses', 'Courses', 'manage_soft_skills'], ['resources', 'Resources', 'manage_soft_skills'],
  ['topics', 'Practice topics', 'manage_soft_skills'], ['questions', 'Question bank', 'manage_soft_skills']
];
const LEVELS = ['Beginner', 'Intermediate', 'Advanced'];
const STATUS = [['draft', 'Draft, hidden from students'], ['published', 'Published']];
const reload = () => window.dispatchEvent(new Event('hashchange'));
/** For dialog buttons: closes on success, stays open with a message on failure. */
const save = (fn, after = reload) => async () => {
  try { const r = await fn(); toast(r.message); after(r); return true; } catch (err) { toast(err.message, 'error'); return false; }
};
const remove = (title, message, path, after) => confirmAction({ title, message, confirmLabel: 'Delete', variant: 'danger', onConfirm: save(() => api.del(M + path), after) });
const iconBtn = (glyph, label, onclick, disabled) => el('button.icon-btn', { type: 'button', 'aria-label': label, onclick, disabled }, icon(glyph));
const addBtn = (label, onclick) => el('button.btn.btn-primary', { type: 'button', onclick }, icon('plus'), label);
const table = (head, rows) => el('div.table-wrap', {}, el('table', {}, el('thead', {}, el('tr', {}, head.map(h => el('th', { text: h })))), el('tbody', {}, rows.map(r => el('tr', {}, r.map(c => el('td', {}, c)))))));
const score = (v, kind) => (v === null ? '—' : kind === 'ver' ? verBadge(v) : estBadge(v));
const qs = (o) => { const s = new URLSearchParams(Object.entries(o).filter(([, v]) => v)).toString(); return s ? `?${s}` : ''; };

function filters(o, query, tab) {
  const go = () => navigate(`${HOME}${qs({ tab, department: dep.value, batch: batch.value, q: query.q })}`);
  const dep = select('department', [['', 'All departments'], ...o.departments], query.department || '', { 'aria-label': 'Department', onchange: go });
  const batch = select('batch', [['', 'All batches'], ...o.batches.map(b => [b, `Batch ${b}`])], query.batch || '', { 'aria-label': 'Batch', onchange: go });
  return [dep, batch];
}

export async function cmsSoftSkillsView({ query }) {
  const f = { department: query.department, batch: query.batch };
  const d = await api.get(`${M}/overview${qs(f)}`);
  const tabs = TABS.filter(t => d.can[t[2]]);
  const tab = (tabs.find(t => t[0] === query.tab) || tabs[0])[0];
  const body = { overview: analyticsTab, students: studentsTab, departments: departmentsTab, training: trainingTab, courses: coursesTab, resources: resourcesTab, topics: topicsTab, questions: questionsTab }[tab];
  return el('div.page.ss', {},
    pageHead({ eyebrow: 'AI Soft Skills Development Center', title: 'Soft skills', lede: 'Courses, training and progress in communication and workplace skills.' }),
    el('nav.subnav', { 'aria-label': 'Soft skills' }, tabs.map(([k, label]) => el(`a.subnav-pill${k === tab ? '.active' : ''}`, { href: `#${HOME}?tab=${k}`, text: label, 'aria-current': k === tab ? 'page' : null }))),
    await body(d, query, f),
    el('p.small.muted.section', { text: `Answers are scored by ${d.ai.active ? `AI (${d.ai.model})` : 'the built-in evaluator'}. Estimated scores guide practice and are not official marks. Verified scores come from marked tests.` }));
}

/* ==========================================================================
   Analytics, students, departments
   ========================================================================== */
const DIM = [{ label: 'average (estimated)', color: 'var(--series-1)' }];
const WEEK = [{ label: 'Activities', color: 'var(--series-1)' }, { label: 'Students', color: 'var(--series-2)' }];

async function analyticsTab(d, query) {
  const a = d.analytics;
  const dims = a.dimensions.filter(x => x.score !== null);
  return el('div', {},
    el('div.filters', { style: { marginBottom: '16px' } }, filters(d.options, query, 'overview')),
    el('div.kpis.ss-four', {},
      kpi({ glyph: 'users', label: 'Students practising', value: `${a.practised} of ${a.students}`, detail: `${a.active_30} active in the last 30 days`, href: `#${HOME}${qs({ tab: 'students', department: query.department, batch: query.batch })}`, bar: a.students ? (a.practised / a.students) * 100 : 0 }),
      kpi({ glyph: 'activity', label: 'Activities finished', value: a.sessions, detail: `${a.minutes} minutes of practice`, tone: 'teal', show: 'Practice each week' }),
      kpi({ glyph: 'sparkle', label: 'Estimated score', value: a.estimated === null ? '—' : `${a.estimated}%`, detail: `Average of ${a.estimated_students} student${a.estimated_students === 1 ? '' : 's'} with 3 or more scored practices`, tone: 'violet', show: 'Average by skill' }),
      kpi({ glyph: 'shield', label: 'Verified test score', value: a.verified === null ? '—' : `${a.verified}%`, detail: `Average of ${a.verified_students} student${a.verified_students === 1 ? '' : 's'}`, tone: 'green', href: `#${HOME}${qs({ tab: 'students', department: query.department, batch: query.batch })}` })),
    el('div.dash', {},
      a.weeks.some(w => w.sessions) ? chartCard({ title: 'Practice each week', span: 7, hint: 'Last eight weeks', keys: WEEK,
        chart: groupedColumns(a.weeks.map(w => ({ label: shortDay(w.start), full: `Week from ${shortDay(w.start)}`, values: [w.sessions, w.students] })), { series: WEEK, describe: 'Practice each week' }),
        table: { head: ['Week from', 'Activities', 'Students'], rows: a.weeks.map(w => [shortDay(w.start), w.sessions, w.students]) } })
        : chartCard({ title: 'Practice each week', span: 7, empty: { icon: 'chart', title: 'No practice in the last eight weeks', text: 'Assign training to get students started.' } }),
      dims.length ? chartCard({ title: 'Average by skill', span: 5, hint: 'Estimated, students who have practised it',
        chart: barChart(dims.map(x => ({ label: x.label, values: [x.score], of: 100, ofLabel: 'possible', note: `${x.students} students` })), { series: DIM, format: v => `${v}%`, describe: 'Average by skill' }),
        table: { head: ['Skill', 'Average', 'Students'], rows: dims.map(x => [x.label, `${x.score}%`, x.students]) } })
        : chartCard({ title: 'Average by skill', span: 5, empty: { icon: 'chart', title: 'No scores yet', text: 'Skill averages appear when students practise.' } }),
      a.kinds.length ? chartCard({ title: 'What students practise', span: 6, chart: barChart(a.kinds.map(k => ({ label: k.label, values: [k.count] })), { series: [{ label: 'finished', color: 'var(--series-2)' }], describe: 'Activities by kind' }), table: { head: ['Activity', 'Finished'], rows: a.kinds.map(k => [k.label, k.count]) } })
        : chartCard({ title: 'What students practise', span: 6, empty: { icon: 'activity', title: 'Nothing yet', text: 'Finished activities appear here.' } }),
      el('section.card.span-6', {}, sectionHead('Students who may need help', { hint: 'Estimated score under 50%' }), a.support.length
        ? el('div.stack-sm', {}, a.support.map(s => linkRow({ href: `#${HOME}/students/${s.id}`, glyph: 'user', title: s.name, sub: [s.department, s.weakest ? `weakest: ${s.weakest.toLowerCase()}` : null].filter(Boolean).join(', '), value: estBadge(s.estimated) })))
        : emptyState('check-circle', 'Nobody on this list', a.estimated_students ? 'No student has an estimated score under 50%.' : 'It fills in once students have three scored practices.'))));
}

async function studentsTab(d, query, f) {
  const q = input('q', { value: query.q || '', placeholder: 'Name or roll number', type: 'search', 'aria-label': 'Search students' });
  const { students } = await api.get(`${M}/students${qs({ ...f, q: query.q })}`);
  const search = el('form.filters', { style: { marginBottom: '16px' }, onsubmit: (e) => { e.preventDefault(); navigate(`${HOME}${qs({ tab: 'students', ...f, q: q.value.trim() })}`); } }, q, filters(d.options, query, 'students'), el('button.btn', { type: 'submit', text: 'Search' }));
  return el('div', {}, search, students.length ? table(['Student', 'Department', 'Activities', 'Minutes', 'Estimated', 'Verified', 'Weakest skill', 'Last active'], students.map(s => [
    el('a.name', { href: `#${HOME}/students/${s.id}`, text: s.name }), s.department || '—', String(s.sessions), String(s.minutes), score(s.estimated), score(s.verified, 'ver'), s.weakest || '—', s.last_active ? relative(s.last_active) : 'Never'
  ])) : emptyState('users', 'No students found', 'Try another name, department or batch.'));
}

async function departmentsTab(d, query, f) {
  const rows = d.analytics.departments;
  const get = (ext, name) => run(() => api.download(`${M}/report.${ext}${qs(f)}`, name));
  return el('div', {},
    el('div.row.between.wrap', { style: { marginBottom: '16px' } }, el('div.filters', {}, filters(d.options, query, 'departments')),
      el('div.row.wrap', {}, el('button.btn', { type: 'button', onclick: get('pdf', 'soft-skills-departments.pdf') }, icon('download'), 'PDF report'), el('button.btn', { type: 'button', onclick: get('xlsx', 'soft-skills-departments.xlsx') }, icon('table'), 'Excel report'))),
    rows.length ? [
      rows.some(r => r.active) ? chartCard({ title: 'Students practising, by department', chart: barChart(rows.map(r => ({ label: r.department, values: [r.active], of: r.students, ofLabel: 'students' })), { series: [{ label: 'have practised', color: 'var(--series-1)' }], valueText: (r) => `${r.values[0]} of ${r.of}`, describe: 'Students practising by department' }) }) : null,
      el('div.section', {}, table(['Department', 'Students', 'Practising', 'Activities', 'Estimated', 'Verified'], rows.map(r => [r.department, String(r.students), String(r.active), String(r.sessions), score(r.estimated), score(r.verified, 'ver')])))]
      : emptyState('building', 'No students found', 'Choose another department or batch.'));
}

export async function cmsSoftSkillsStudentView({ params }) {
  const d = await api.get(`${M}/students/${params.id}`);
  const p = d.profile;
  const s = d.student;
  return el('div.page.ss', {},
    el('a.small', { href: `#${HOME}?tab=students`, text: '← All students' }),
    pageHead({ eyebrow: 'Soft skills progress', title: s.name, lede: [s.roll_no, s.programme || s.department, s.batch_year ? `Batch ${s.batch_year}` : null].filter(Boolean).join(', ') }),
    p.total.sessions ? null : el('div.notice.notice-info', { style: { marginBottom: '16px' }, text: 'This student has not practised yet.' }),
    el('div.dash', {},
      el('section.card.span-5.ss-overall', {}, el('div.row', {}, ringOrDash(p.overall, 'estimated'), el('div', {}, el('h2', { text: 'Overall score' }), el('p.small.muted', { text: p.overall === null ? `${p.scored_count} of ${p.scored_needed} scored practices needed` : `Estimated from ${p.scored_count} scored practices` }))),
        el('div.ss-verified', {}, icon('shield'), el('span.small', { text: p.verified.score === null ? 'No marked test taken' : `${p.verified.score}% verified, from ${p.verified.tests} marked test${p.verified.tests === 1 ? '' : 's'}` }))),
      el('div.span-7.kpis.ss-mini', {},
        kpi({ glyph: 'activity', label: 'Activities', value: p.total.sessions, detail: `${p.total.minutes} minutes`, tone: 'teal', show: 'Recent activity' }),
        kpi({ glyph: 'trophy', label: 'Streak', value: p.streak.current, detail: `Best: ${p.streak.best} day${p.streak.best === 1 ? '' : 's'}`, tone: 'amber', show: 'Practice activity' }),
        kpi({ glyph: 'shield', label: 'Readiness', value: p.readiness?.band?.label || 'Not tested', detail: p.readiness ? date(p.readiness.on) : 'Timed assessment', tone: 'violet', show: 'Skill by skill' })),
      radarCard(p, { span: 6, who: 'the' }), el('section.card.span-6', {}, sectionHead('Skill by skill', { hint: 'Estimated' }), skillBars(p.dimensions)),
      heatCard(p, { span: 6 }),
      el('section.card.span-6', {}, sectionHead('Weak areas', { hint: 'The student\'s own words are not shown to staff' }), p.weaknesses.areas.length
        ? el('div', {}, p.weaknesses.areas.map(a => el('div.ss-staff-row', {}, el('div', {}, el('b', { text: a.label }), el('p.small.muted', { text: a.evidence })), score(a.score, a.source === 'verified' ? 'ver' : 'est'))),
          p.weaknesses.habits.length ? el('p.small.muted', { text: `Repeated mistakes: ${p.weaknesses.habits.map(h => `${h.rule} (${h.count}×)`).join(', ')}` }) : null)
        : emptyState('flag', 'None found', 'Weak areas appear after two practices in a skill.')),
      el('section.card.span-6', {}, sectionHead('Training and roadmap'),
        d.plan ? el('div', {}, el('p.small', { text: `Roadmap: ${d.plan.goal_label}, ${d.plan.finished} of ${d.plan.total} steps` }), progressBar(d.plan.pct)) : el('p.small.muted', { text: 'No personal roadmap yet.' }),
        d.assignments.map(a => el('div.ss-staff-row', {}, el('div', {}, el('b', { text: a.title }), el('p.small.muted', { text: `${a.activity}, ${a.done} of ${a.times}` })), el(`span.badge.${a.finished ? 'badge-green' : a.overdue ? 'badge-clay' : 'badge-ochre'}`, { text: a.finished ? 'Done' : a.overdue ? 'Overdue' : 'To do' })))),
      el('section.card.span-6', {}, sectionHead('Recent activity'), p.recent.length ? el('div', {}, p.recent.map(r => el('div.ss-staff-row', {}, el('div', {}, el('b', { text: r.title }), el('p.small.muted', { text: `${r.kind_label}, ${relative(r.completed_at)}` })), el('span.ss-scores', {}, r.verified_score !== null ? verBadge(r.verified_score) : null, r.est_score !== null ? estBadge(r.est_score) : null))))
        : emptyState('activity', 'Nothing yet', 'Finished practice appears here.'))));
}

/* ==========================================================================
   Assigned training
   ========================================================================== */
async function trainingTab(d) {
  const { assignments } = await api.get(`${M}/assignments`);
  return el('div', {}, el('div.row.between.wrap', { style: { marginBottom: '16px' } }, el('p.muted', { text: 'Students are notified, and only work done after you assign it is counted.' }), addBtn('Assign training', () => assignDialog(d.options))),
    assignments.length ? el('section.card', {}, assignments.map(a => el('div.ss-staff-row', {},
      el('div.grow', {}, el('b', { text: a.title }), el('p.small.muted', { text: [a.activity, a.times > 1 ? `${a.times} times` : null, a.min_score ? `at least ${a.min_score}%` : null, a.audience, a.due_date ? `due ${date(a.due_date)}` : null, a.author ? `by ${a.author}` : null].filter(Boolean).join(', ') }),
        el('div', { style: { maxWidth: '340px', marginTop: '8px' } }, progressBar(a.students ? (a.finished / a.students) * 100 : 0)),
        el('p.small.muted', { text: `${a.finished} of ${a.students} finished${a.overdue ? `, ${a.overdue} overdue` : ''}` })),
      el('div.row', {}, el('button.btn.btn-sm', { type: 'button', text: 'See students', onclick: run(() => assignmentDialog(a.id)) }), iconBtn('trash', `Delete ${a.title}`, () => remove('Remove this training?', 'It disappears from students\' pages. Their practice and scores stay.', `/assignments/${a.id}`))))))
      : emptyState('clipboard', 'No training assigned', 'Assign an activity or a course to a department, a batch or chosen students.'));
}

async function assignmentDialog(id) {
  const { assignment: a, students } = await api.get(`${M}/assignments/${id}`);
  modal({ title: a.title, width: '720px', body: table(['Student', 'Department', 'Done', 'Status'], students.map(s => [person(s.id, s.name), s.department || '—', `${s.done} of ${s.times}`, el(`span.badge.${s.finished ? 'badge-green' : s.overdue ? 'badge-clay' : 'badge-ochre'}`, { text: s.finished ? 'Done' : s.overdue ? 'Overdue' : 'To do' })])), actions: [{ label: 'Close' }] });
}

function assignDialog(o) {
  const kind = select('kind', o.activities.map(a => [a.key, a.label]), 'interview');
  const area = field('Test area', select('area', [['', 'Any marked test'], ['grammar', 'Grammar'], ['vocabulary', 'Vocabulary']], ''));
  const course = field('Course', select('course_id', o.courses.map(c => [c.id, c.title]), ''));
  const times = field('How many times', input('times', { type: 'number', min: 1, max: 30, value: '1' }));
  const min = field('Minimum score, % (optional)', input('min_score', { type: 'number', min: 1, max: 100 }), 'Only results at or above it count.');
  const sync = () => { area.hidden = kind.value !== 'test'; course.hidden = kind.value !== 'course'; times.hidden = min.hidden = kind.value === 'course'; };
  kind.addEventListener('change', sync);
  sync();
  const body = el('div.form-grid', {}, el('div.full', {}, field('Title', input('title', { maxlength: 120, placeholder: 'Interview practice before the December drives' }))),
    field('Activity', kind), area, course, times, min, field('Due date (optional)', input('due_date', { type: 'date' })),
    field('Department', select('department', [['', 'All departments'], ...o.departments], '')), field('Batch', select('batch', [['', 'All batches'], ...o.batches.map(b => [b, `Batch ${b}`])], '')),
    el('div.full', {}, field('Note to students (optional)', textarea('note', { rows: 3, maxlength: 600 }))));
  modal({ title: 'Assign training', width: '680px', body, actions: [{ label: 'Cancel' }, { label: 'Assign', variant: 'primary', onClick: () => {
    const v = readForm(body);
    return save(() => api.post(`${M}/assignments`, { ...v, area: v.kind === 'test' && v.area ? v.area : undefined, course_id: v.kind === 'course' ? Number(v.course_id) : undefined, times: Number(v.times) || 1, min_score: v.min_score && v.kind !== 'course' ? Number(v.min_score) : undefined, batch: v.batch ? Number(v.batch) : undefined, due_date: v.due_date || undefined }))();
  } }] });
}

/* ==========================================================================
   Courses
   ========================================================================== */
async function coursesTab() {
  const { courses } = await api.get(`${M}/courses`);
  return el('div', {}, el('div.row.between.wrap', { style: { marginBottom: '16px' } }, el('p.muted', { text: 'Students read the lessons, then take a marked test.' }), addBtn('New course', () => courseDialog())),
    courses.length ? el('div.grid.grid-3', {}, courses.map(c => el('a.card.ss-topic', { href: `#${HOME}/courses/${c.id}` }, el('div.row.between', {}, el('span.link-ico', {}, icon(c.icon)), acBadge(c.status)), el('h3', { text: c.title }), el('p.small.muted', { text: c.description }),
      el('div.row.between.wrap.ss-topic-foot', {}, el('span.small.muted', { text: `${c.lessons} lessons, ${c.questions} test questions, ${c.learners} learner${c.learners === 1 ? '' : 's'}` }), levelBadge(c.level)))))
      : emptyState('cap', 'No courses yet', 'Create one, add lessons and publish it.'));
}

function courseDialog(c, icons) {
  const body = el('div.form-grid', {}, el('div.full', {}, field('Title', input('title', { maxlength: 120, value: c?.title || '' }))), field('Skill', input('skill', { maxlength: 60, value: c?.skill || '', placeholder: 'Communication' })), field('Level', select('level', LEVELS, c?.level)),
    c ? field('Icon', select('icon', icons.map(i => [i, i[0].toUpperCase() + i.slice(1)]), c.icon)) : null, el('div.full', {}, field('Description', textarea('description', { rows: 3, maxlength: 600, value: c?.description || '' }))));
  modal({ title: c ? 'Edit course' : 'New course', width: '640px', body, actions: [{ label: 'Cancel' }, { label: c ? 'Save' : 'Create draft', variant: 'primary', onClick: () => save(() => (c ? api.put(`${M}/courses/${c.id}`, readForm(body)) : api.post(`${M}/courses`, readForm(body))), (r) => (c ? reload() : navigate(`${HOME}/courses/${r.id}`)))() }] });
}

export async function cmsSoftSkillsCourseView({ params }) {
  const { course: c, lessons, questions, icons } = await api.get(`${M}/courses/${params.id}`);
  const live = c.status === 'published';
  const lesson = (l) => {
    const body = el('div', {}, el('div.form-grid', {}, field('Title', input('title', { maxlength: 120, value: l?.title || '' })), field('Reading time, minutes', input('minutes', { type: 'number', min: 1, max: 120, value: String(l?.minutes || 5) }))),
      field('Lesson text', textarea('body', { rows: 12, maxlength: 12000, value: l?.body || '' }), 'Leave a blank line between paragraphs. Start a line with "- " for a bullet, or "## " for a heading.'), field('Exercise (optional)', textarea('try_it', { rows: 2, maxlength: 1000, value: l?.try_it || '' })));
    modal({ title: l ? 'Edit lesson' : 'Add lesson', width: '760px', body, actions: [{ label: 'Cancel' }, { label: 'Save lesson', variant: 'primary', onClick: () => { const v = readForm(body); v.minutes = Number(v.minutes); return save(() => (l ? api.put(`${M}/lessons/${l.id}`, v) : api.post(`${M}/courses/${c.id}/lessons`, v)))(); } }] });
  };
  const move = (l, direction) => run(async () => { await api.post(`${M}/lessons/${l.id}/move`, { direction }); reload(); });
  return el('div.page.ss', {}, el('a.small', { href: `#${HOME}?tab=courses`, text: '← All courses' }),
    pageHead({ eyebrow: c.skill, title: c.title, lede: c.description, actions: [acBadge(c.status), el('button.btn', { type: 'button', text: 'Edit details', onclick: () => courseDialog(c, icons) }),
      el(`button.btn${live ? '' : '.btn-primary'}`, { type: 'button', text: live ? 'Unpublish' : 'Publish', onclick: () => save(() => api.put(`${M}/courses/${c.id}`, { status: live ? 'draft' : 'published' }))() }),
      iconBtn('trash', 'Delete course', () => remove('Delete this course?', 'Its lessons and test questions are deleted too. A course students have started cannot be deleted.', `/courses/${c.id}`, () => navigate(`${HOME}?tab=courses`)))] }),
    el('div.dash', {},
      el('section.card.span-6', {}, sectionHead('Lessons', { hint: 'In reading order', action: el('button.btn.btn-sm', { type: 'button', text: 'Add lesson', onclick: () => lesson() }) }), lessons.length ? lessons.map((l, i) => el('div.ss-staff-row', {}, el('div', {}, el('b', { text: `${i + 1}. ${l.title}` }), el('p.small.muted', { text: `${l.minutes} minutes${l.try_it ? ', with an exercise' : ''}` })),
        el('div.row', {}, iconBtn('sort-up', 'Move up', move(l, 'up'), i === 0), iconBtn('sort-down', 'Move down', move(l, 'down'), i === lessons.length - 1), iconBtn('pencil', `Edit ${l.title}`, () => lesson(l)), iconBtn('trash', `Delete ${l.title}`, () => remove('Delete this lesson?', 'Students lose their tick for it.', `/lessons/${l.id}`)))))
        : emptyState('book', 'No lessons yet', 'Add one before you publish the course.')),
      el('section.card.span-6', {}, sectionHead('Course test', { hint: questions.filter(x => x.is_active).length < 3 ? 'Needs at least 3 questions to open' : 'Up to 10 questions are picked each time', action: el('button.btn.btn-sm', { type: 'button', text: 'Add question', onclick: () => questionDialog(null, { course_id: c.id }) }) }), questionRows(questions))));
}

/* ==========================================================================
   Questions
   ========================================================================== */
const questionRows = (list) => (list.length ? list.map(x => el('div.ss-staff-row', {}, el('div', {}, el('b', { text: x.question }), el('p.small.muted', { text: `${x.topic}, ${x.level}. Answer: ${x.options[x.answer_index]}` }), x.is_active ? null : el('span.badge', { text: 'Hidden' })),
  el('div.row', {}, iconBtn('pencil', 'Edit question', () => questionDialog(x)), iconBtn('trash', 'Delete question', () => remove('Delete this question?', 'A question students have answered cannot be deleted. Hide it instead.', `/questions/${x.id}`)))))
  : emptyState('help', 'No questions yet', 'Add multiple-choice questions with one right answer.'));

async function questionsTab(d, query) {
  const area = query.area || 'grammar';
  const { questions } = await api.get(`${M}/questions${qs({ area, q: query.q })}`);
  const q = input('q', { type: 'search', value: query.q || '', placeholder: 'Question or topic', 'aria-label': 'Search questions' });
  const pick = select('area', Object.entries(d.options.areas), area, { 'aria-label': 'Area', onchange: () => navigate(`${HOME}${qs({ tab: 'questions', area: pick.value })}`) });
  const shown = Math.min(questions.length, 30);
  const card = el('section.card', {}, questionRows(questions.slice(0, shown)));
  const more = questions.length > shown ? el('button.btn', { type: 'button', text: `Show all ${questions.length}`, onclick: () => { card.replaceChildren(...questionRows(questions)); more.remove(); } }) : null;
  return el('div', {}, el('form.filters', { style: { marginBottom: '16px' }, onsubmit: (e) => { e.preventDefault(); navigate(`${HOME}${qs({ tab: 'questions', area, q: q.value.trim() })}`); } }, q, pick, el('button.btn', { type: 'submit', text: 'Search' }), addBtn('Add question', () => questionDialog(null, { area }))), card, more ? el('div.career-more', {}, more) : null);
}

function questionDialog(x, at = {}) {
  const options = el('div.ss-options', {}, [0, 1, 2, 3].map(i => el('div.row', {}, el('input', { type: 'radio', name: 'right', value: String(i), checked: x?.answer_index === i, 'aria-label': `Option ${i + 1} is right` }), el('input', { type: 'text', maxlength: 300, value: x?.options[i] || '', placeholder: `Option ${i + 1}`, 'aria-label': `Option ${i + 1}` }))));
  const form = el('div.form-grid', {}, el('div.full', {}, field('Question', textarea('question', { rows: 2, maxlength: 600, value: x?.question || '' }))), field('Topic', input('topic', { maxlength: 60, value: x?.topic || '', placeholder: 'Tenses' })), field('Level', select('level', LEVELS, x?.level)),
    el('div.full', {}, field('Options: mark the right one', options)), el('div.full', {}, field('Explanation, shown after the test', textarea('explanation', { rows: 2, maxlength: 600, value: x?.explanation || '' }))),
    x ? el('label.check.full', {}, el('input', { type: 'checkbox', name: 'is_active', checked: !!x.is_active }), el('span', { text: 'Use this question in tests' })) : null);
  modal({ title: x ? 'Edit question' : 'Add question', width: '680px', body: form, actions: [{ label: 'Cancel' }, { label: 'Save question', variant: 'primary', onClick: () => {
    const { right: _r, ...v } = readForm(form);
    const texts = [...options.querySelectorAll('input[type=text]')].map(i => i.value.trim());
    const mark = options.querySelector('input[type=radio]:checked');
    // Empty options are dropped, so the mark is counted among the ones that are left.
    const answer = mark && texts[Number(mark.value)] ? texts.slice(0, Number(mark.value)).filter(Boolean).length : null;
    const body = { ...v, options: texts.filter(Boolean), answer_index: answer, ...at };
    return save(() => (x ? api.put(`${M}/questions/${x.id}`, body) : api.post(`${M}/questions`, body)))();
  } }] });
}

/* ==========================================================================
   Resources and practice topics
   ========================================================================== */
async function resourcesTab() {
  const { resources } = await api.get(`${M}/resources`);
  return el('div', {}, el('div.row.between.wrap', { style: { marginBottom: '16px' } }, el('p.muted', { text: 'Guides, templates and links students can open.' }), addBtn('Add resource', () => resourceDialog())),
    resources.length ? el('section.card', {}, resources.map(r => el('div.ss-staff-row', {}, el('div', {}, el('b', { text: r.title }), el('p.small.muted', { text: [r.skill, r.level, r.summary].filter(Boolean).join('. ') }), acBadge(r.status)),
      el('div.row', {}, iconBtn('pencil', `Edit ${r.title}`, () => resourceDialog(r)), iconBtn('trash', `Delete ${r.title}`, () => remove('Delete this resource?', 'Students will no longer see it.', `/resources/${r.id}`)))))) : emptyState('book', 'No resources yet', 'Add a link or write a short guide.'));
}
function resourceDialog(r) {
  const body = el('div.form-grid', {}, el('div.full', {}, field('Title', input('title', { maxlength: 120, value: r?.title || '' }))), field('Skill', input('skill', { maxlength: 60, value: r?.skill || '' })), field('Type', select('type', [['article', 'Article'], ['video', 'Video'], ['website', 'Website'], ['template', 'Template']], r?.type)), field('Level', select('level', LEVELS, r?.level)), field('Visibility', select('status', STATUS, r?.status)),
    el('div.full', {}, field('Summary', input('summary', { maxlength: 300, value: r?.summary || '' }))), el('div.full', {}, field('Link', input('url', { type: 'url', value: r?.url || '', placeholder: 'https://' }), 'Give a link, some text, or both.')), el('div.full', {}, field('Text', textarea('body', { rows: 9, maxlength: 20000, value: r?.body || '' }), 'Start a line with "- " for a bullet, or "## " for a heading.')));
  modal({ title: r ? 'Edit resource' : 'Add resource', width: '700px', body, actions: [{ label: 'Cancel' }, { label: 'Save resource', variant: 'primary', onClick: () => save(() => (r ? api.put(`${M}/resources/${r.id}`, readForm(body)) : api.post(`${M}/resources`, readForm(body))))() }] });
}

const KINDS = [['speaking', 'Speaking coach'], ['interview', 'Interview questions'], ['gd', 'Group discussion'], ['public_speaking', 'Public speaking'], ['challenge', 'Daily challenges'], ['readiness', 'Readiness assessment']];
async function topicsTab(_d, query) {
  const kind = KINDS.some(k => k[0] === query.kind) ? query.kind : 'speaking';
  const r = await api.get(`${M}/content?kind=${kind}`);
  const items = r.items || r.content;
  const pick = select('kind', KINDS, kind, { 'aria-label': 'Activity', onchange: () => navigate(`${HOME}${qs({ tab: 'topics', kind: pick.value })}`) });
  return el('div', {}, el('div.filters', { style: { marginBottom: '16px', justifyContent: 'space-between' } }, pick, addBtn('Add topic', () => topicDialog(kind))),
    items.length ? el('section.card', {}, items.map(c => el('div.ss-staff-row', {}, el('div', {}, el('b', { text: c.title }), el('p.small.muted', { text: c.prompt }), el('div.row.wrap', { style: { marginTop: '6px' } }, levelBadge(c.level), c.is_active ? null : el('span.badge', { text: 'Hidden' }))),
      el('div.row', {}, iconBtn('pencil', `Edit ${c.title}`, () => topicDialog(kind, c)), iconBtn('trash', `Delete ${c.title}`, () => remove('Delete this topic?', 'Finished practice keeps its scores. To take it away for a while, hide it instead.', `/content/${c.id}`)))))) : emptyState('chat', 'No topics yet', 'Add the first one.'));
}
function topicDialog(kind, c) {
  const x = c?.details || {};
  const area = (name, label, rows, hint) => el('div.full', {}, field(label, textarea(name, { rows, value: Array.isArray(x[name]) ? x[name].join('\n') : x[name] || '' }), hint));
  const points = area('points', 'Key points of a good answer, one on each line', 5, 'The evaluator looks for these. After a | you can add words that show the point: the result | improved, completed, on time');
  const own = {
    speaking: () => [area('opening', 'Opening line', 1), area('questions', 'Questions the coach asks, one on each line', 6, 'Between 3 and 10.'), area('closing', 'Closing line', 1)],
    gd: () => [area('pro', 'Points for, one on each line', 5, 'The simulated members use these.'), area('con', 'Points against, one on each line', 5)],
    interview: () => [field('Question type', select('type', ['HR', 'Behavioural', 'Situational'], x.type)), points, area('sample', 'Example answer (optional)', 5, 'Shown after the student has answered.')],
    public_speaking: () => [field('Length', select('minutes', [[1, '1 minute'], [2, '2 minutes'], [3, '3 minutes'], [5, '5 minutes']], x.minutes || 2)), points],
    challenge: () => [field('Slot', select('slot', [['speak', 'Speak'], ['write', 'Write'], ['workplace', 'Workplace']], x.slot)), points],
    readiness: () => [points]
  }[kind]();
  const body = el('div.form-grid', {}, field('Title', input('title', { maxlength: 120, value: c?.title || '' })), field('Level', select('level', LEVELS, c?.level)),
    el('div.full', {}, field({ speaking: 'Situation', gd: 'Discussion topic', interview: 'Question', readiness: 'Question' }[kind] || 'Task', textarea('prompt', { rows: 2, maxlength: 800, value: c?.prompt || '' }))), own,
    c ? el('label.check.full', {}, el('input', { type: 'checkbox', name: 'is_active', checked: !!c.is_active }), el('span', { text: 'Show to students' })) : null);
  modal({ title: c ? 'Edit topic' : `Add topic: ${KINDS.find(k => k[0] === kind)[1].toLowerCase()}`, width: '720px', body, actions: [{ label: 'Cancel' }, { label: 'Save topic', variant: 'primary', onClick: () => { const v = readForm(body); if (v.minutes) v.minutes = Number(v.minutes); return save(() => (c ? api.put(`${M}/content/${c.id}`, v) : api.post(`${M}/content`, { kind, ...v })))(); } }] });
}
