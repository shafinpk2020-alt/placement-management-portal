/* ==========================================================================
   MESKC Skill Academy — officer and admin screens (#/cms/academy…)

   Course management, the course builder (modules, lessons, practicals,
   quizzes, the final examination and assignments), enrolments, assessment
   attempts, evaluation of assignments and projects, certificate approval,
   and reports. Every action is checked again on the server against the
   officer's Academy permissions; the screens only hide what cannot be used.
   ========================================================================== */
import {
  el, icon, toast, modal, confirmAction, emptyState, pageHead, sectionHead, field, input, textarea, select,
  date, dateTime, relative, facts, linkRow, loading, checkGrid, readChecks
} from '../ui.js';
import { api, uploadForm } from '../api.js';
import { navigate } from '../router.js';
import { state, is, loadMeta, canOpen } from '../store.js';
import { kpi, chartCard, barChart } from '../charts.js';
import {
  levelBadge, acBadge, LESSON_ICON, LESSON_LABEL, SUBMISSION_TYPE, pct, multiline, markdown, codeBlock,
  completionLedger, progressBar, moduleRail, certificateImage, openCertificate, hoursLabel, materialsList, fileSize
} from './academy_common.js';
import { pagedList } from '../components/paged_list.js';
import { techRow, techIcon, TECH } from './tech_icons.js';

/* ------------------------------------------------------------ helpers */
const can = (key) => is.admin() || !!state.permissions?.[key];
const canAny = (...keys) => keys.some(can);
/** A list the server pages, already loading. */
const listNow = (options, tag = 'div') => { const host = el(tag); pagedList(host, options).load(); return host; };
const reload = () => window.dispatchEvent(new HashChangeEvent('hashchange'));

const TABS = [
  ['#/cms/academy', 'Overview', null],
  ['#/cms/academy/courses', 'Courses', null],
  ['#/cms/academy/enrollments', 'Enrolments', ['manage_academy_enrollments', 'view_academy_reports']],
  ['#/cms/academy/assessments', 'Assessments', ['manage_academy_quizzes', 'manage_academy_exams', 'view_academy_reports']],
  ['#/cms/academy/evaluation', 'Evaluation', ['evaluate_academy_assignments']],
  ['#/cms/academy/certificates', 'Certificates', ['approve_academy_certificates', 'view_academy_reports']],
  ['#/cms/academy/reports', 'Reports', ['view_academy_reports']]
];
function subnav(active) {
  return el('div.subnav', {}, TABS.filter(([, , need]) => !need || canAny(...need)).map(([href, label]) =>
    el('a', { href, class: `subnav-pill${active === href ? ' active' : ''}`, text: label, 'aria-current': active === href ? 'page' : null })));
}
const head = (title, lede, actions = []) => pageHead({ eyebrow: 'MESKC Skill Academy', title, lede, actions });

async function busy(btn, fn) {
  if (btn.disabled) return;
  btn.disabled = true;
  btn.classList.add('busy');
  try { return await fn(); }
  finally { btn.disabled = false; btn.classList.remove('busy'); }
}

/** Runs a request from a dialog; keeps the dialog open with the error on failure. */
const send = (fn, after = reload) => async () => {
  try { const r = await fn(); if (r?.message) toast(r.message); after?.(r); }
  catch (err) { toast(err.message, 'error'); return false; }
};

const checkbox = (name, label, checked, hint) => el('label.check.ac-toggle', { title: hint || null },
  el('input', { type: 'checkbox', name, checked: !!checked }), el('span', { text: label }));
/** Address of a figure's own list, or undefined when this officer may not open it. */
const listLink = (page, filters = {}) => {
  const q = new URLSearchParams(Object.entries(filters).filter(([, v]) => v)).toString();
  return canOpen(`#/cms/academy/${page}`) ? `#/cms/academy/${page}${q ? `?${q}` : ''}` : undefined;
};
const lines = (arr) => (arr || []).join('\n');
const readFields = (root) => {
  const out = {};
  root.querySelectorAll('[name]').forEach(n => {
    if (n.closest('.ce-wrap')) return;
    out[n.name] = n.type === 'checkbox' ? n.checked : n.value;
  });
  return out;
};
const toLocalInput = (s) => (s ? String(s).replace(' ', 'T').slice(0, 16) : '');

function noAccess() {
  return el('div.page', {}, emptyState('lock', 'No access to this Academy area', 'Ask the placement cell admin to grant you the matching Skill Academy permission.'));
}

/* ==========================================================================
   Overview
   ========================================================================== */
export async function cmsAcademyOverviewView() {
  const d = await api.get('/academy/manage/overview');
  const k = d.kpis;
  const queue = [
    can('approve_academy_certificates') && { href: '#/cms/academy/certificates', glyph: 'award', title: 'Certificate requests', sub: 'Waiting for approval', value: String(k.pending_requests) },
    can('evaluate_academy_assignments') && { href: '#/cms/academy/evaluation', glyph: 'file-check', title: 'Assignments to review', sub: 'Latest versions waiting', value: String(k.pending_submissions) },
    can('evaluate_academy_assignments') && { href: '#/cms/academy/evaluation?tab=projects', glyph: 'rocket', title: 'Final projects to review', sub: 'Submitted by students', value: String(k.pending_projects) }
  ].filter(Boolean);

  return el('div.page', {},
    pageHead({
      hero: true, eyebrow: 'MESKC Skill Academy', title: 'Academy overview',
      lede: 'Courses, learners, assessments and certificates across the Skill Academy.',
      actions: [can('manage_academy_courses') ? el('a.btn.btn-primary', { href: '#/cms/academy/courses?new=1', text: '＋ New course' }) : null].filter(Boolean)
    }),
    subnav('#/cms/academy'),
    el('div.kpis.six', {},
      kpi({ glyph: 'book', label: 'Published courses', value: k.courses_published, detail: `${k.courses_total} in total`, href: '#/cms/academy/courses' }),
      kpi({ glyph: 'users', label: 'Learners', value: k.learners, detail: `${k.enrollments} enrolments`, tone: 'teal', href: listLink('enrollments'), show: 'Courses' }),
      kpi({ glyph: 'play', label: 'Active', value: k.active, detail: 'Learning now', tone: 'violet', href: listLink('enrollments', { status: 'active' }), show: 'Courses' }),
      kpi({ glyph: 'check-circle', label: 'Completed', value: k.completed, detail: 'All requirements met', tone: 'green', href: listLink('enrollments', { status: 'completed' }), show: 'Courses' }),
      kpi({ glyph: 'award', label: 'Certificates', value: k.certificates, detail: k.pending_requests ? `${k.pending_requests} awaiting approval` : 'Issued', tone: 'amber', href: listLink('certificates', { tab: 'issued', status: 'issued' }), show: 'Courses' }),
      kpi({ glyph: 'gauge', label: 'Average progress', value: `${k.avg_progress ?? 0}%`, detail: 'Active and completed', bar: k.avg_progress || 0, show: 'Courses' })
    ),
    el('div.dash', {},
      el('section.card.span-8', {},
        sectionHead('Courses', { action: el('a.small', { href: '#/cms/academy/courses', text: 'Manage →' }) }),
        d.courses.length ? el('div.table-wrap', {}, el('table.course-table', {},
          el('thead', {}, el('tr', {}, ['Course', 'Status', 'Enrolled', 'Completed', 'Avg. progress', 'Certificates'].map(h => el('th', { text: h })))),
          el('tbody', {}, d.courses.map(c => el('tr', {},
            el('td', {}, el('a', { href: `#/cms/academy/courses/${c.id}`, text: c.title }), el('div.tiny.muted.mono', { text: c.code })),
            el('td', {}, acBadge(c.status)),
            el('td.mono', { text: String(c.enrolled) }),
            el('td.mono', { text: String(c.completed) }),
            el('td', {}, progressBar(c.avg_progress || 0)),
            el('td.mono', { text: String(c.certificates) }))))))
          : emptyState('book', 'No courses yet', 'Create the first course to get started.')),
      el('section.card.span-4', {},
        sectionHead('Needs attention'),
        queue.length ? el('div.stack-sm', {}, queue.map(linkRow)) : el('p.small.muted', { text: 'Nothing waiting for you.' }))
    ),
    d.recent.length ? el('section.card.section', {},
      sectionHead('Recent activity', { hint: 'Permanent Academy audit trail', action: el('a.small', { href: '#/cms/academy/reports?show=logs', text: 'Full log →' }) }),
      logList(d.recent)) : null
  );
}

function logList(rows) {
  return el('ol.ac-log', {}, rows.map(l => el('li', {},
    el('span.ac-log-dot', { 'aria-hidden': 'true' }),
    el('div.grow', {},
      el('div.small', { text: l.summary }),
      el('div.tiny.muted', { text: [l.actor_name || (l.actor_role === 'system' ? 'System' : l.actor_role), l.student_name && l.student_name !== l.actor_name ? `student: ${l.student_name}` : null, l.course_title].filter(Boolean).join(' · ') })),
    el('span.tiny.faint.nowrap', { text: relative(l.created_at), title: dateTime(l.created_at) }))));
}

/* ==========================================================================
   Courses
   ========================================================================== */
// The server sends its own lists (options); these are the fallback.
let LEVELS = ['Beginner', 'Intermediate', 'Advanced', 'Beginner to Intermediate', 'Beginner to Advanced'];
let DELIVERY = ['Online', 'Offline', 'Hybrid', 'Self-paced online'];
let TECH_KEYS = Object.keys(TECH);
function takeOptions(o) {
  if (!o) return;
  if (o.levels?.length) LEVELS = o.levels;
  if (o.delivery_modes?.length) DELIVERY = o.delivery_modes;
  if (o.tech_stack) TECH_KEYS = Object.keys(o.tech_stack);
}
/** Technology checkboxes with their icons; read with readChecks(root, 'tech_stack'). */
function techPicker(selected = []) {
  const grid = checkGrid('tech_stack', TECH_KEYS.map(k => [k, TECH[k]?.[0] || k]), selected);
  grid.classList.add('ac-tech-pick');
  grid.querySelectorAll('label.check').forEach(lab => {
    const key = lab.querySelector('input').value;
    lab.insertBefore(el('span.tech-chip-ico', { style: { '--tc': TECH[key]?.[1] || '#64748b' } }, techIcon(key, 15)), lab.querySelector('span'));
  });
  return grid;
}
const ACCENTS = [['blue', 'Blue'], ['teal', 'Teal'], ['violet', 'Violet'], ['amber', 'Amber'], ['rose', 'Rose']];

export async function cmsAcademyCoursesView({ query }) {
  const d = await api.get('/academy/manage/courses');
  takeOptions(d.options);
  const create = () => openCourseCreate();
  if (query.new && can('manage_academy_courses')) setTimeout(create, 60);
  return el('div.page', {},
    head('Course management', 'Create courses, set completion rules and publish them to students.',
      can('manage_academy_courses') ? [el('button.btn.btn-primary', { type: 'button', text: '＋ New course', onclick: create })] : []),
    subnav('#/cms/academy/courses'),
    d.courses.length ? el('div.stack', {}, d.courses.map(c => el(`article.card.ac-admin-course.accent-${c.accent}`, {},
      el('div.row.between.wrap', {},
        el('div.grow', {},
          el('div.row.wrap', { style: { gap: '6px' } }, el('span.badge.badge-ink.mono', { text: c.code }), levelBadge(c.level), acBadge(c.status)),
          el('h3', {}, el('a', { href: `#/cms/academy/courses/${c.id}`, text: c.title })),
          c.subtitle ? el('p.small.muted', { text: c.subtitle }) : null,
          c.tech_stack?.length ? techRow(c.tech_stack, { limit: 6 }) : null),
        el('a.btn', { href: `#/cms/academy/courses/${c.id}`, text: 'Open builder →' })),
      el('div.meta-row.small.muted', {},
        c.category ? el('span', {}, icon('grid'), c.category) : null,
        c.duration_hours ? el('span', {}, icon('clock'), `${c.duration_hours} hours`) : null,
        el('span', {}, icon('layers'), `${c.module_count} modules`),
        el('span', {}, icon('book'), `${c.lesson_count} lessons`),
        el('span', {}, icon('users'), `${c.enrolled} enrolled`),
        el('span', {}, icon('check-circle'), `${c.completed} completed`),
        el('span', {}, icon('award'), `${c.certificates} certificates`),
        el('span', {}, icon('history'), `Updated ${relative(c.updated_at)}`))
    ))) : emptyState('book', 'No courses yet', 'Create a course, add modules and lessons, then publish it.')
  );
}

function openCourseCreate() {
  const body = el('div.form-grid',
    {},
    field('Course code', input('code', { maxlength: 8, placeholder: 'PY201', required: true }), '2 to 8 letters or digits; printed on certificate IDs.'),
    field('Level', select('level', LEVELS, 'Beginner')),
    field('Title', input('title', { maxlength: 150, required: true })),
    field('Duration (hours)', input('duration_hours', { type: 'number', min: 0, max: 1000, value: 20 })),
    field('Subtitle', input('subtitle', { maxlength: 200 })),
    field('Category', input('category', { value: 'Programming', maxlength: 60 })),
    field('Course type', input('course_type', { maxlength: 60, placeholder: 'Professional Skill Development' })),
    field('Delivery mode', select('delivery_mode', DELIVERY, 'Online')),
    el('div.full', {}, field('Target audience', input('target_audience', { maxlength: 300, placeholder: 'BCA, BSc Computer Science, MCA…' }))),
    el('div.full', {}, field('Description', textarea('description', { rows: 4, maxlength: 5000 }))),
    el('div.full', {}, field('Technologies (shown as icons)', techPicker([])))
  );
  modal({
    title: 'New course', width: '760px', body,
    actions: [{ label: 'Cancel' }, {
      label: 'Create draft', variant: 'primary',
      onClick: send(() => api.post('/academy/manage/courses', { ...readFields(body), tech_stack: readChecks(body, 'tech_stack') }), (r) => navigate(`/cms/academy/courses/${r.id}`))
    }]
  });
}

/* ==========================================================================
   Course builder
   ========================================================================== */
const BUILDER_TABS = [['settings', 'Settings'], ['content', 'Modules and lessons'], ['assessments', 'Quizzes and exam'], ['assignments', 'Assignments'], ['learners', 'Learners and progress']];

export async function cmsAcademyCourseView({ params, query }) {
  const d = await api.get(`/academy/manage/courses/${params.id}`);
  const c = d.course;
  takeOptions(d.options);
  const tabs = BUILDER_TABS.filter(([k]) => k !== 'learners' || canAny('view_academy_reports', 'manage_academy_enrollments'));
  const tab = tabs.some(([k]) => k === query.tab) ? query.tab : 'content';
  const go = (t) => navigate(`/cms/academy/courses/${c.id}?tab=${t}`);

  const statusActions = can('manage_academy_courses') ? [
    c.status !== 'published' ? el('button.btn.btn-primary', { type: 'button', text: 'Publish', onclick: () => setStatus(c, 'published') }) : null,
    c.status === 'published' ? el('button.btn', { type: 'button', text: 'Move to draft', onclick: () => setStatus(c, 'draft') }) : null,
    c.status !== 'archived' ? el('button.btn.btn-ghost', { type: 'button', text: 'Archive', onclick: () => setStatus(c, 'archived') }) : null,
    previewButton(c)
  ].filter(Boolean) : [can('approve_academy_certificates') ? previewButton(c) : null].filter(Boolean);

  let body;
  if (tab === 'settings') body = settingsTab(c);
  else if (tab === 'assessments') body = assessmentsTab(d);
  else if (tab === 'assignments') body = assignmentsTab(d);
  else if (tab === 'learners') body = await learnersTab(c);
  else body = contentTab(d);

  return el('div.page', {},
    el('a.small.ac-back', { href: '#/cms/academy/courses' }, icon('arrow-left'), 'All courses'),
    pageHead({
      eyebrow: `${c.code} · ${c.level}`, title: c.title,
      lede: [`${d.modules.length} modules`, `${d.modules.reduce((n, m) => n + m.lessons.length, 0)} lessons`, c.duration_hours ? `${c.duration_hours} hours` : null, `${c.enrolled} enrolled`, `${c.certificates} certificates`].filter(Boolean).join(' · '),
      actions: [acBadge(c.status), ...statusActions]
    }),
    el('div.tabs', { role: 'tablist' }, tabs.map(([k, label]) => el('button', { type: 'button', role: 'tab', 'aria-selected': String(k === tab), class: k === tab ? 'active' : '', text: label, onclick: () => go(k) }))),
    body
  );
}

function previewButton(c) {
  const b = el('button.btn.btn-ghost', {
    type: 'button', text: '🏆 Preview certificate',
    onclick: () => busy(b, async () => {
      try { await api.download(`/academy/manage/courses/${c.id}/certificate-preview.pdf`, `certificate-preview-${c.code}.pdf`); }
      catch (err) { toast(err.message, 'error'); }
    })
  });
  return b;
}

function setStatus(c, status) {
  const msg = {
    published: 'Students will see the course in Explore courses and can enrol.',
    draft: 'The course disappears from the catalogue. Enrolled students keep their progress.',
    archived: 'Nobody new can enrol. Enrolled students keep access and their certificates stay valid.'
  }[status];
  confirmAction({
    title: `Set "${c.title}" to ${status}?`, message: msg, confirmLabel: 'Confirm', variant: status === 'archived' ? 'danger' : 'primary',
    onConfirm: send(() => api.patch(`/academy/manage/courses/${c.id}/status`, { status }))
  });
}

/* ---- settings ---- */
function settingsTab(c) {
  const editable = can('manage_academy_courses');
  const f = el('div.stack-lg', {},
    el('section.card', {},
      sectionHead('Course details'),
      el('div.form-grid', {},
        field('Course code', input('code', { value: c.code, maxlength: 8 })),
        field('Level', select('level', LEVELS, c.level)),
        el('div.full', {}, field('Title', input('title', { value: c.title, maxlength: 150 }))),
        el('div.full', {}, field('Subtitle', input('subtitle', { value: c.subtitle, maxlength: 200 }))),
        field('Category', input('category', { value: c.category, maxlength: 60 })),
        field('Duration (hours)', input('duration_hours', { type: 'number', min: 0, max: 1000, value: c.duration_hours }), 'Printed on the certificate.'),
        field('Course type', input('course_type', { value: c.course_type || '', maxlength: 60, placeholder: 'Professional Skill Development' })),
        field('Delivery mode', select('delivery_mode', DELIVERY, c.delivery_mode || 'Online')),
        el('div.full', {}, field('Target audience', input('target_audience', { value: c.target_audience || '', maxlength: 300 }))),
        field('Card colour', select('accent', ACCENTS, c.accent)),
        el('div'),
        el('div.full', {}, field('Technologies (shown as icons on the course card and page)', techPicker(c.tech_stack || []), 'Up to 10.')),
        el('div.full', {}, field('Description', textarea('description', { rows: 6, maxlength: 5000, value: c.description }), 'Supports ## headings, - bullets, `code` and **bold**.')),
        el('div.full', {}, field('Learning outcomes', textarea('outcomes', { rows: 5, value: lines(c.outcomes) }), 'One per line.')),
        el('div.full', {}, field('Prerequisites', textarea('prerequisites', { rows: 2, maxlength: 1000, value: c.prerequisites })))
      )),
    el('section.card', {},
      sectionHead('Enrolment and completion rules', { hint: 'Changing a rule recalculates every active learner\'s progress. Certificates already issued are not affected.' }),
      el('div.checks.ac-rules', {},
        checkbox('open_enrollment', 'Students can enrol themselves', c.open_enrollment),
        checkbox('sequential_modules', 'Modules unlock in order', c.sequential_modules),
        checkbox('require_all_modules', 'Require every mandatory module', c.require_all_modules),
        checkbox('require_quizzes', 'Require passing each module quiz', c.require_quizzes),
        checkbox('require_assignments', 'Require every mandatory assignment approved', c.require_assignments),
        checkbox('require_project', 'Require the final project approved', c.require_project),
        checkbox('require_final_exam', 'Require passing the final examination', c.require_final_exam),
        checkbox('certificate_enabled', 'Award a certificate', c.certificate_enabled))),
    el('section.card', {},
      sectionHead('Final practical project'),
      el('div.form-grid', {},
        el('div.full', {}, field('Project title', input('project_title', { value: c.project_title, maxlength: 150 }), 'Leave empty for a course without a final project.')),
        el('div.full', {}, field('Brief', textarea('project_brief', { rows: 5, maxlength: 8000, value: c.project_brief }))),
        el('div.full', {}, field('Requirements', textarea('project_requirements', { rows: 6, value: lines(c.project_requirements) }), 'One per line.')),
        field('Maximum marks', input('project_max_marks', { type: 'number', min: 1, max: 1000, value: c.project_max_marks })),
        field('Pass marks', input('project_pass_marks', { type: 'number', min: 0, max: 1000, value: c.project_pass_marks })))),
    el('section.card', {},
      sectionHead('Certificate signatories and issuing', { hint: 'Printed on every certificate issued from now on.' }),
      el('div.form-grid', {},
        field('Signatory name', input('signatory_name', { value: c.signatory_name, maxlength: 100 })),
        field('Signatory title', input('signatory_title', { value: c.signatory_title, maxlength: 150 })),
        field('Coordinator name', input('coordinator_name', { value: c.coordinator_name || '', maxlength: 100, placeholder: 'Leave empty for one signature' })),
        field('Coordinator title', input('coordinator_title', { value: c.coordinator_title || '', maxlength: 150 })),
        el('div.full', {}, checkbox('auto_issue_certificate', 'Issue the certificate automatically when a student meets every requirement', c.auto_issue_certificate,
          'Off: the student requests it and an officer approves it.')),
        el('p.full.small.muted', {}, 'Choose the certificate design and preview it under ', el('a', { href: '#/cms/academy/certificates?tab=templates', text: 'Certificates › Templates and signatories' }), '.')))
  );
  if (!editable) {
    f.querySelectorAll('input,select,textarea').forEach(n => { n.disabled = true; });
    return el('div.stack', {}, el('div.notice.notice-info', { text: 'You can view these settings. Changing them needs the "Manage Academy courses" permission.' }), f);
  }
  const save = el('button.btn.btn-primary.btn-lg', {
    type: 'button', text: 'Save settings',
    onclick: () => busy(save, send(() => api.put(`/academy/manage/courses/${c.id}`, { ...readFields(f), tech_stack: readChecks(f, 'tech_stack') })))
  });
  const del = c.enrolled === 0 && c.certificates === 0 ? el('button.btn.btn-ghost', {
    type: 'button', text: 'Delete course',
    onclick: () => confirmAction({
      title: 'Delete this course?', variant: 'danger', confirmLabel: 'Delete permanently',
      message: 'This removes the course with all its modules, lessons, quizzes and assignments. It cannot be undone. Courses with students cannot be deleted; archive them instead.',
      onConfirm: send(() => api.del(`/academy/manage/courses/${c.id}`), () => navigate('/cms/academy/courses'))
    })
  }) : null;
  return el('div.stack-lg', {}, f, el('div.row.between.wrap.ac-sticky-save', {}, del || el('span'), save));
}

/* ---- modules and lessons ---- */
function contentTab(d) {
  const c = d.course;
  const editable = can('manage_academy_content');
  const moveIds = (list, i, dir) => {
    const ids = list.map(x => x.id);
    const j = i + dir;
    if (j < 0 || j >= ids.length) return null;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    return ids;
  };
  const reorderModules = (i, dir) => {
    const ids = moveIds(d.modules, i, dir);
    if (ids) send(() => api.patch(`/academy/manage/courses/${c.id}/modules/order`, { ids }))();
  };
  const reorderLessons = (m, i, dir) => {
    const ids = moveIds(m.lessons, i, dir);
    if (ids) send(() => api.patch(`/academy/manage/modules/${m.id}/lessons/order`, { ids }))();
  };
  const tools = (onUp, onDown, onEdit, onDelete, i, n) => editable ? el('div.row.ac-tools', {},
    el('button.icon-btn', { type: 'button', 'aria-label': 'Move up', disabled: i === 0, onclick: onUp }, icon('sort-up')),
    el('button.icon-btn', { type: 'button', 'aria-label': 'Move down', disabled: i === n - 1, onclick: onDown }, icon('sort-down')),
    el('button.icon-btn', { type: 'button', 'aria-label': 'Edit', onclick: onEdit }, icon('pencil')),
    el('button.icon-btn', { type: 'button', 'aria-label': 'Delete', onclick: onDelete }, icon('trash'))) : null;

  return el('div.stack', {},
    !editable ? el('div.notice.notice-info', { text: 'Read only: editing content needs the "Manage Academy content" permission.' }) : null,
    d.modules.length ? null : emptyState('layers', 'No modules yet', 'Add the first module, then its lessons.'),
    d.modules.map((m, mi) => el('section.card.ac-builder-module', {},
      el('div.row.between.wrap', {},
        el('div.grow', {},
          el('div.tiny.muted', { text: `Module ${mi + 1}${m.duration_hours ? ` · ${hoursLabel(m.duration_hours)}` : ''}${m.is_mandatory ? '' : ' · optional'}` }),
          el('h3', { text: m.title }),
          m.summary ? el('p.small.muted', { text: m.summary }) : null),
        el('div.row.wrap', { style: { gap: '6px' } }, acBadge(m.status),
          m.quiz ? el('span.badge', { text: `Quiz · ${m.quiz.questions.filter(q => q.is_active).length} questions` }) : el('span.badge.badge-clay', { text: 'No quiz' }),
          tools(() => reorderModules(mi, -1), () => reorderModules(mi, 1), () => moduleDialog(c, m),
            () => confirmAction({ title: `Delete "${m.title}"?`, variant: 'danger', confirmLabel: 'Delete', message: 'Its lessons, quiz and assignments are deleted too. A module with student progress cannot be deleted; set it to draft instead.', onConfirm: send(() => api.del(`/academy/manage/modules/${m.id}`)) }),
            mi, d.modules.length))),
      m.objectives.length ? el('ul.ac-objectives-inline.small', {}, m.objectives.map(o => el('li', { text: o }))) : null,
      el('div.ac-builder-lessons', {}, m.lessons.map((l, li) => el('div.ac-builder-lesson', {},
        el('span.ac-lesson-ico', {}, icon(LESSON_ICON[l.lesson_type])),
        el('div.grow', {},
          el('b', { text: l.title }),
          el('div.tiny.muted', { text: [LESSON_LABEL[l.lesson_type], `${l.duration_minutes} min`, l.video_url ? 'video' : null, l.activity_check === 'auto' ? 'auto-checked practical' : l.activity_check === 'submit' ? 'submitted practical' : null, l.is_mandatory ? null : 'optional'].filter(Boolean).join(' · ') })),
        l.status === 'draft' ? acBadge('draft') : null,
        tools(() => reorderLessons(m, li, -1), () => reorderLessons(m, li, 1), () => lessonDialog(m, l),
          () => confirmAction({ title: `Delete "${l.title}"?`, variant: 'danger', confirmLabel: 'Delete', message: 'A lesson students have opened cannot be deleted; set it to draft instead.', onConfirm: send(() => api.del(`/academy/manage/lessons/${l.id}`)) }),
          li, m.lessons.length)))),
      materialsManager(m, d.options, editable),
      editable ? el('button.btn.btn-sm', { type: 'button', text: '＋ Add lesson', onclick: () => lessonDialog(m, null) }) : null
    )),
    editable ? el('button.btn.btn-primary', { type: 'button', text: '＋ Add module', onclick: () => moduleDialog(c, null) }) : null
  );
}

function moduleDialog(c, m) {
  const body = el('div.stack', {},
    field('Title', input('title', { value: m?.title || '', maxlength: 150 })),
    field('Summary', textarea('summary', { rows: 3, maxlength: 3000, value: m?.summary || '' })),
    field('Learning objectives', textarea('objectives', { rows: 5, value: lines(m?.objectives) }), 'One per line.'),
    field('Planned hours', input('duration_hours', { type: 'number', min: 0, max: 500, step: 0.5, value: m?.duration_hours ?? '' }), 'Shown to students, for example 8. Leave empty to hide.'),
    el('div.row.wrap', { style: { gap: '18px' } },
      checkbox('is_mandatory', 'Mandatory for completion', m ? m.is_mandatory : 1),
      field('Status', select('status', [['published', 'Published'], ['draft', 'Draft (hidden from students)']], m?.status || 'published')))
  );
  modal({
    title: m ? 'Edit module' : 'Add module', width: '640px', body,
    actions: [{ label: 'Cancel' }, {
      label: 'Save', variant: 'primary',
      onClick: send(() => (m ? api.put(`/academy/manage/modules/${m.id}`, readFields(body)) : api.post(`/academy/manage/courses/${c.id}/modules`, readFields(body))))
    }]
  });
}

function lessonDialog(m, l) {
  const v = (k, dflt = '') => (l ? l[k] ?? dflt : dflt);
  const type = select('lesson_type', [['reading', 'Reading'], ['video', 'Video lesson'], ['practical', 'Practical activity']], v('lesson_type', 'reading'));
  const check = select('activity_check', [['none', 'No activity'], ['auto', 'Checked automatically (output must match)'], ['submit', 'Submitted for the record']], v('activity_check', 'none'));
  const activity = el('fieldset.ac-fieldset', {},
    el('legend', { text: 'Practical activity' }),
    el('div.form-grid', {},
      el('div.full', {}, field('How it is checked', check)),
      el('div.full', {}, field('Instructions', textarea('activity_instructions', { rows: 4, maxlength: 5000, value: v('activity_instructions') }))),
      field('Language', select('activity_language', [['python', 'Python 3'], ['javascript', 'JavaScript (Node.js)'], ['text', 'Written worksheet (no code)']], v('activity_language', 'python'))),
      el('div'),
      el('div.full', {}, field('Starter code', textarea('activity_starter_code', { rows: 6, class: 'mono', value: v('activity_starter_code') }))),
      field('Input given to the program', textarea('activity_stdin', { rows: 4, class: 'mono', value: v('activity_stdin') })),
      field('Expected output', textarea('activity_expected_output', { rows: 4, class: 'mono', value: v('activity_expected_output') }), 'Compared line by line, ignoring trailing spaces.')));
  const sync = () => {
    activity.querySelectorAll('.form-grid > :not(:first-child)').forEach(n => { n.hidden = check.value === 'none'; });
  };
  type.addEventListener('change', () => { if (type.value === 'practical' && check.value === 'none') check.value = 'auto'; sync(); });
  check.addEventListener('change', sync);

  const body = el('div.stack', {},
    el('div.form-grid', {},
      el('div.full', {}, field('Title', input('title', { value: v('title'), maxlength: 150 }))),
      field('Type', type),
      field('Duration (minutes)', input('duration_minutes', { type: 'number', min: 1, max: 600, value: v('duration_minutes', 15) })),
      el('div.full', {}, field('Summary', input('summary', { value: v('summary'), maxlength: 1000 }))),
      el('div.full', {}, field('Video link', input('video_url', { type: 'url', value: v('video_url'), placeholder: 'https://www.youtube.com/watch?v=…' }), 'YouTube (played in privacy-enhanced mode), Vimeo, or an https .mp4/.webm file. Optional for readings and practicals.')),
      el('div.full', {}, field('Notes', textarea('content', { rows: 12, maxlength: 60000, value: v('content') }), 'Supports ## headings, - bullets, 1. numbered lists, ``` code blocks, `inline code` and **bold**.')),
      el('div.full', {}, field('Code example', textarea('code_example', { rows: 8, class: 'mono', value: v('code_example') }))),
      field('Code example language', select('code_language', [['python', 'Python'], ['javascript', 'JavaScript'], ['bash', 'Bash / terminal'], ['yaml', 'YAML'], ['dockerfile', 'Dockerfile'], ['groovy', 'Jenkinsfile (Groovy)'], ['html', 'HTML'], ['css', 'CSS'], ['sql', 'SQL'], ['text', 'Plain text']], v('code_language', 'python'))),
      el('div.row.wrap', { style: { gap: '18px', alignItems: 'end' } },
        checkbox('is_mandatory', 'Mandatory', l ? l.is_mandatory : 1),
        field('Status', select('status', [['published', 'Published'], ['draft', 'Draft']], v('status', 'published'))))),
    activity
  );
  sync();
  const preview = el('button.btn.btn-ghost', {
    type: 'button', text: 'Preview notes',
    onclick: () => modal({ title: 'Notes preview', width: '760px', body: el('div', {}, markdown(body.querySelector('[name=content]').value)), actions: [{ label: 'Close' }] })
  });
  modal({
    title: l ? 'Edit lesson' : `Add a lesson to "${m.title}"`, width: '860px', body: el('div.stack', {}, body, el('div', {}, preview)),
    actions: [{ label: 'Cancel' }, {
      label: 'Save lesson', variant: 'primary',
      onClick: send(() => {
        const data = readFields(body);
        return l ? api.put(`/academy/manage/lessons/${l.id}`, data) : api.post(`/academy/manage/modules/${m.id}/lessons`, data);
      })
    }]
  });
}

/* ---- study materials ---- */
function materialsManager(m, options = {}, editable) {
  const list = m.materials || [];
  const rows = list.length ? el('div.ac-builder-materials', {},
    list.map(x => el('div.ac-builder-lesson', {},
      el(`span.ac-material-ico.${x.kind === 'pdf' ? 'pdf' : 'video'}`, {}, icon(x.kind === 'pdf' ? 'file' : 'video')),
      el('div.grow', {}, el('b', { text: x.title }), el('div.tiny.muted', { text: [x.file_label, fileSize(x.size_bytes), `added ${relative(x.created_at)}`].join(' · ') })),
      x.status === 'draft' ? acBadge('draft') : null,
      el('a.icon-btn', { href: x.url, target: '_blank', rel: 'noopener', 'aria-label': `Open ${x.title}`, title: 'Open' }, icon('external')),
      editable ? el('button.icon-btn', { type: 'button', 'aria-label': 'Edit', onclick: () => materialDialog(m, x) }, icon('pencil')) : null,
      editable ? el('button.icon-btn', {
        type: 'button', 'aria-label': 'Delete',
        onclick: () => confirmAction({ title: `Delete "${x.title}"?`, variant: 'danger', confirmLabel: 'Delete', message: 'The file is removed from the server and students can no longer open it.', onConfirm: send(() => api.del(`/academy/manage/materials/${x.id}`)) })
      }, icon('trash')) : null))) : null;
  if (!rows && !editable) return null;
  return el('div.ac-builder-mats', {},
    el('div.row.between.wrap', {},
      el('div.tiny.eyebrow', { text: `Study materials${list.length ? ` (${list.length})` : ''}` }),
      editable ? el('button.btn.btn-sm.btn-ghost', { type: 'button', onclick: () => uploadMaterialDialog(m, options) }, icon('upload'), 'Upload PDF or video') : null),
    rows || el('p.tiny.muted', { text: 'No PDF notes or videos yet.' }));
}

function uploadMaterialDialog(m, options) {
  const file = el('input', { type: 'file', accept: '.pdf,.mp4,.webm,application/pdf,video/mp4,video/webm', 'aria-label': 'File' });
  const title = input('title', { maxlength: 150, placeholder: 'Module notes (PDF)' });
  const description = textarea('description', { rows: 2, maxlength: 1000 });
  const status = select('status', [['published', 'Published'], ['draft', 'Draft (hidden from students)']], 'published');
  const bar = el('div.ac-upload-bar', { hidden: true }, el('span', { style: { width: '0%' } }));
  file.addEventListener('change', () => {
    const f = file.files[0];
    if (f && !title.value.trim()) title.value = f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
  });
  const body = el('div.stack', {},
    field('File', file, `PDF up to ${options.max_pdf_mb || 25} MB, or an MP4/WebM video up to ${options.max_video_mb || 250} MB.`),
    field('Title', title),
    field('Description (optional)', description),
    field('Status', status),
    bar);
  modal({
    title: `Upload to "${m.title}"`, width: '600px', body,
    actions: [{ label: 'Cancel' }, {
      label: 'Upload', variant: 'primary',
      onClick: send(() => {
        const f = file.files[0];
        if (!f) throw new Error('Choose a PDF or video file.');
        const fd = new FormData();
        // Text fields first, so the server has them when the file arrives.
        fd.append('title', title.value.trim());
        fd.append('description', description.value.trim());
        fd.append('status', status.value);
        fd.append('file', f);
        bar.hidden = false;
        return uploadForm(`/api/academy/manage/modules/${m.id}/materials`, fd, (p) => { bar.firstChild.style.width = `${Math.round(p * 100)}%`; });
      })
    }]
  });
}

function materialDialog(m, x) {
  const body = el('div.stack', {},
    field('Title', input('title', { value: x.title, maxlength: 150 })),
    field('Description', textarea('description', { rows: 2, maxlength: 1000, value: x.description || '' })),
    field('Status', select('status', [['published', 'Published'], ['draft', 'Draft (hidden from students)']], x.status)),
    el('p.tiny.muted', { text: 'To replace the file, upload a new one and delete this one.' }));
  modal({
    title: 'Edit material', width: '560px', body,
    actions: [{ label: 'Cancel' }, { label: 'Save', variant: 'primary', onClick: send(() => api.put(`/academy/manage/materials/${x.id}`, readFields(body))) }]
  });
}

/* ---- learners and progress for one course ---- */
async function learnersTab(c) {
  const seeReports = can('view_academy_reports');
  const [rep, enr] = await Promise.all([
    seeReports ? api.get(`/academy/manage/reports?course_id=${c.id}`) : Promise.resolve(null),
    seeReports ? { enrollments: [] } : api.get(`/academy/manage/enrollments?course_id=${c.id}`).catch(() => ({ enrollments: [] }))
  ]);
  const live = (enr.enrollments || []).filter(e => e.status !== 'dropped');
  const s = rep?.summary || {
    enrolled: live.length, active: live.filter(e => e.status === 'active').length, completed: live.filter(e => e.status === 'completed').length,
    avg_progress: live.length ? Math.round(live.reduce((n, e) => n + e.progress_pct, 0) / live.length * 10) / 10 : 0, certificates: c.certificates
  };
  if (s.completion_rate === undefined) s.completion_rate = s.enrolled ? Math.round(s.completed / s.enrolled * 1000) / 10 : 0;
  const modules = rep?.modules || [];
  return el('div.stack-lg', {},
    el('div.kpis', {},
      kpi({ glyph: 'users', label: 'Enrolled', value: s.enrolled, detail: 'Not counting students who left', show: 'Enrolled students' }),
      kpi({ glyph: 'play', label: 'In progress', value: s.active, tone: 'teal', href: listLink('enrollments', { course_id: c.id, status: 'active' }), show: 'Enrolled students' }),
      kpi({ glyph: 'check-circle', label: 'Completed', value: s.completed, detail: `${s.completion_rate}% completion rate`, bar: s.completion_rate, tone: 'violet', href: listLink('enrollments', { course_id: c.id, status: 'completed' }), show: 'Enrolled students' }),
      kpi({ glyph: 'gauge', label: 'Average progress', value: `${s.avg_progress}%`, bar: s.avg_progress, show: ['Module completion', 'Enrolled students'] }),
      kpi({ glyph: 'award', label: 'Certificates', value: s.certificates, detail: c.auto_issue_certificate ? 'Issued automatically on completion' : 'Issued on approval', tone: 'amber', href: listLink('certificates', { tab: 'issued', status: 'issued', course_id: c.id }), show: 'Enrolled students' })),
    modules.length ? el('section.card', {},
      sectionHead('Module completion', { hint: 'Learners who finished each module (lessons, quiz and assignment)', action: el('a.small', { href: `#/cms/academy/reports?course_id=${c.id}`, text: 'Full report →' }) }),
      el('div.ac-funnel', {}, modules.map((m, i) => {
        const rate = s.enrolled ? Math.round(m.completed / s.enrolled * 100) : 0;
        return el('div.ac-funnel-row', {},
          el('span.ac-module-num.sm', { text: String(i + 1) }),
          el('div.grow', {}, el('div.row.between', {}, el('span.small', { text: m.title }), el('span.tiny.muted.mono', { text: `${m.completed} done · ${Math.max(0, m.started - m.completed)} in progress` })), progressBar(rate)));
      }))) : null,
    el('section.card', {},
      sectionHead('Enrolled students', { hint: 'Open a learner to see every lesson, quiz, assignment and the audit trail', action: can('manage_academy_enrollments') ? el('a.small', { href: `#/cms/academy/enrollments?course_id=${c.id}`, text: 'Manage enrolments →' }) : null }),
      listNow({
        address: () => `/academy/manage/enrollments?course_id=${c.id}`, rows: 'enrollments',
        sorts: { Student: 'student', Status: 'status', Progress: 'progress', Enrolled: 'enrolled', 'Last active': 'active' },
        empty: () => emptyState('users', 'Nobody has enrolled yet', c.status === 'published' ? 'Students enrol from Explore courses, or assign them under Enrolments.' : 'Publish the course so students can enrol.'),
        draw: (list, _, table) => el('div.table-wrap', {}, el('table', table,
        el('thead', {}, el('tr', {}, ['Student', 'Status', 'Progress', 'Enrolled', 'Last active', ''].map(h => el('th', { text: h })))),
        el('tbody', {}, list.map(e => el('tr', {},
          el('td', {}, el('b', { text: e.student_name }), el('div.tiny.muted', { text: [e.roll_no, e.department, e.batch_year].filter(Boolean).join(' · ') })),
          el('td', {}, acBadge(e.status)),
          el('td', { style: { minWidth: '160px' } }, progressBar(e.progress_pct)),
          el('td', { text: date(e.enrolled_at) }),
          el('td', { text: e.last_activity_at ? relative(e.last_activity_at) : '—' }),
          el('td', {}, el('button.btn.btn-sm', { type: 'button', text: 'View progress', onclick: () => enrollmentDialog(e.id) })))))))
      }))
  );
}

/* ---- quizzes, exam and questions ---- */
function assessmentsTab(d) {
  const quizPerm = can('manage_academy_quizzes');
  const examPerm = can('manage_academy_exams');
  const block = ({ title, hint, settings, questions, onSettings, onAdd, perm, empty }) => el('section.card', {},
    sectionHead(title, { hint, action: perm ? el('div.row', { style: { gap: '6px' } }, el('button.btn.btn-sm', { type: 'button', text: settings ? 'Settings' : 'Create', onclick: onSettings }), settings ? el('button.btn.btn-sm.btn-primary', { type: 'button', text: '＋ Question', onclick: onAdd }) : null) : null }),
    settings ? el('div.stack', {},
      metaFacts([
        ['Pass mark', `${settings.pass_pct}%`], ['Attempts', settings.max_attempts], ['Time limit', `${settings.time_limit_minutes} min`],
        ['Questions per attempt', settings.questions_per_attempt || 'All'], ['Shuffle', settings.shuffle_questions ? 'Yes' : 'No'], ['Status', settings.status],
        ...(settings.available_from || settings.available_until ? [['Window', `${settings.available_from ? dateTime(settings.available_from) : 'any time'} – ${settings.available_until ? dateTime(settings.available_until) : 'open'}`]] : [])
      ]),
      questions.length ? el('ol.ac-qlist', {}, questions.map(q => el(`li${q.is_active ? '' : '.off'}`, {},
        el('div.grow', {},
          el('div.small', {}, ...multiline(q.question_text)),
          el('div.tiny.muted', { text: [q.difficulty, `${q.marks} mark${q.marks === 1 ? '' : 's'}`, `${q.options.length} options`, q.correct_index === null ? 'answer hidden' : `answer ${String.fromCharCode(65 + q.correct_index)}`, q.is_active ? null : 'switched off'].filter(Boolean).join(' · ') })),
        perm ? el('div.row.ac-tools', {},
          el('button.icon-btn', { type: 'button', 'aria-label': 'Edit question', onclick: () => questionDialog(null, q) }, icon('pencil')),
          el('button.icon-btn', { type: 'button', 'aria-label': 'Remove question', onclick: () => confirmAction({ title: 'Remove this question?', variant: 'danger', confirmLabel: 'Remove', message: 'A question students have already seen is switched off rather than deleted, so their past results stay intact.', onConfirm: send(() => api.del(`/academy/manage/questions/${q.id}`)) }) }, icon('trash'))) : null)))
        : el('p.small.muted', { text: 'No questions yet. A quiz without questions is hidden from students.' }))
      : el('p.small.muted', { text: empty }));

  return el('div.stack', {},
    !quizPerm && !examPerm ? el('div.notice.notice-info', { text: 'Read only: managing quizzes needs "Manage Academy quizzes"; the final examination needs "Manage Academy exams". Answer keys are hidden.' }) : null,
    d.modules.map((m, i) => block({
      title: `Module ${i + 1} quiz`, hint: m.quiz ? m.quiz.title : m.title, settings: m.quiz, questions: m.quiz?.questions || [], perm: quizPerm,
      empty: 'This module has no quiz.',
      onSettings: () => assessmentDialog('quiz', m.quiz, (data) => api.put(`/academy/manage/modules/${m.id}/quiz`, data), m.title),
      onAdd: () => questionDialog({ kind: 'quiz', id: m.quiz.id }, null)
    })),
    block({
      title: 'Final examination', hint: d.exam?.title, settings: d.exam, questions: d.exam?.questions || [], perm: examPerm,
      empty: 'This course has no final examination yet.',
      onSettings: () => assessmentDialog('exam', d.exam, (data) => api.put(`/academy/manage/courses/${d.course.id}/exam`, data), d.course.title),
      onAdd: () => questionDialog({ kind: 'exam', id: d.exam.id }, null)
    })
  );
}

const metaFacts = (rows) => el('div.meta-row', {}, rows.map(([k, v]) => el('span', {}, `${k} `, el('b', { text: String(v) }))));

function assessmentDialog(kind, s, save, name) {
  const exam = kind === 'exam';
  const body = el('div.form-grid', {},
    el('div.full', {}, field('Title', input('title', { value: s?.title || (exam ? `${name} final examination` : `${name} quiz`), maxlength: 150 }))),
    el('div.full', {}, field('Instructions', textarea('instructions', { rows: 3, maxlength: 4000, value: s?.instructions || '' }))),
    field('Pass mark (%)', input('pass_pct', { type: 'number', min: 1, max: 100, step: '0.5', value: s?.pass_pct ?? (exam ? 70 : 60) })),
    field('Attempts allowed', input('max_attempts', { type: 'number', min: 1, max: 20, value: s?.max_attempts ?? (exam ? 2 : 3) })),
    field('Time limit (minutes)', input('time_limit_minutes', { type: 'number', min: 1, max: 300, value: s?.time_limit_minutes ?? (exam ? 60 : 15) })),
    field('Questions per attempt', input('questions_per_attempt', { type: 'number', min: 1, max: 200, value: s?.questions_per_attempt ?? '' }), 'Empty uses every active question. Fewer draws a random set each attempt.'),
    exam ? field('Opens', input('available_from', { type: 'datetime-local', value: toLocalInput(s?.available_from) }), 'Optional') : null,
    exam ? field('Closes', input('available_until', { type: 'datetime-local', value: toLocalInput(s?.available_until) }), 'Optional') : null,
    el('div.row.wrap.full', { style: { gap: '18px' } },
      checkbox('shuffle_questions', 'Shuffle questions and options', s ? s.shuffle_questions : 1),
      exam ? null : checkbox('is_mandatory', 'Mandatory for completion', s ? s.is_mandatory : 1),
      field('Status', select('status', [['published', 'Published'], ['draft', 'Draft']], s?.status || 'published')))
  );
  modal({
    title: exam ? 'Final examination settings' : 'Quiz settings', width: '720px', body,
    actions: [{ label: 'Cancel' }, { label: 'Save', variant: 'primary', onClick: send(() => save(readFields(body))) }]
  });
}

function questionDialog(parent, q) {
  const opts = el('div.stack-sm.ac-opts');
  const addOpt = (text = '', correct = false) => {
    const n = opts.children.length;
    if (n >= 6) return toast('At most six options.', 'error');
    const row = el('div.ac-opt-row', {},
      el('input', { type: 'radio', name: 'correct', checked: correct, 'aria-label': 'Correct answer' }),
      el('input', { type: 'text', class: 'ac-opt', value: text, maxlength: 500, placeholder: `Option ${String.fromCharCode(65 + n)}` }),
      el('button.icon-btn', { type: 'button', 'aria-label': 'Remove option', onclick: () => { if (opts.children.length > 2) row.remove(); } }, icon('x')));
    opts.append(row);
  };
  (q?.options?.length ? q.options : ['', '', '', '']).forEach((o, i) => addOpt(o, q ? q.correct_index === i : i === 0));
  const body = el('div.stack', {},
    field('Question', textarea('question_text', { rows: 3, maxlength: 2000, value: q?.question_text || '' }), 'Use `backticks` for code. Line breaks are kept.'),
    field('Code snippet (optional)', textarea('code_snippet', { rows: 4, class: 'mono', value: q?.code_snippet || '' })),
    el('div.field', {}, el('label', { text: 'Options (select the correct one)' }), opts,
      el('button.btn.btn-sm.btn-ghost', { type: 'button', text: '＋ Option', onclick: () => addOpt() })),
    el('div.form-grid', {},
      field('Marks', input('marks', { type: 'number', min: 0.5, max: 20, step: '0.5', value: q?.marks ?? 1 })),
      field('Difficulty', select('difficulty', ['Easy', 'Medium', 'Hard'], q?.difficulty || 'Easy'))),
    field('Explanation', textarea('explanation', { rows: 2, maxlength: 2000, value: q?.explanation || '' }), 'Shown to students in the quiz review once they pass or run out of attempts. Never shown for the final examination.'),
    q ? checkbox('is_active', 'Active (included in new attempts)', q.is_active) : null
  );
  modal({
    title: q ? 'Edit question' : 'Add question', width: '720px', body,
    actions: [{ label: 'Cancel' }, {
      label: 'Save question', variant: 'primary',
      onClick: send(() => {
        const rows = [...opts.querySelectorAll('.ac-opt-row')];
        const data = {
          question_text: body.querySelector('[name=question_text]').value,
          code_snippet: body.querySelector('[name=code_snippet]').value,
          options: rows.map(r => r.querySelector('.ac-opt').value),
          correct_index: rows.findIndex(r => r.querySelector('[name=correct]').checked),
          marks: body.querySelector('[name=marks]').value,
          difficulty: body.querySelector('[name=difficulty]').value,
          explanation: body.querySelector('[name=explanation]').value
        };
        const active = body.querySelector('[name=is_active]');
        if (active) data.is_active = active.checked;
        return q ? api.put(`/academy/manage/questions/${q.id}`, data)
          : api.post(`/academy/manage/${parent.kind === 'quiz' ? 'quizzes' : 'exams'}/${parent.id}/questions`, data);
      })
    }]
  });
}

/* ---- assignments ---- */
function assignmentsTab(d) {
  const editable = can('manage_academy_content');
  const all = [...d.modules.flatMap((m, i) => m.assignments.map(a => ({ ...a, where: `Module ${i + 1}: ${m.title}` }))), ...d.course_assignments.map(a => ({ ...a, where: 'Whole course' }))];
  return el('div.stack', {},
    editable ? el('div', {}, el('button.btn.btn-primary', { type: 'button', text: '＋ Add assignment', onclick: () => assignmentDialog(d, null) })) : el('div.notice.notice-info', { text: 'Read only: editing assignments needs "Manage Academy content".' }),
    all.length ? all.map(a => el('article.card', {},
      el('div.row.between.wrap', {},
        el('div.grow', {}, el('div.tiny.muted', { text: a.where }), el('h3', { text: a.title })),
        el('div.row.wrap', { style: { gap: '6px' } }, acBadge(a.status), a.is_mandatory ? null : el('span.badge', { text: 'Optional' }),
          editable ? el('button.btn.btn-sm', { type: 'button', text: 'Edit', onclick: () => assignmentDialog(d, a) }) : null,
          editable ? el('button.btn.btn-sm.btn-ghost', { type: 'button', text: 'Delete', onclick: () => confirmAction({ title: `Delete "${a.title}"?`, variant: 'danger', confirmLabel: 'Delete', message: 'An assignment with submissions cannot be deleted; set it to draft instead.', onConfirm: send(() => api.del(`/academy/manage/assignments/${a.id}`)) }) }) : null)),
      el('div.meta-row.small.muted', {},
        el('span', { text: SUBMISSION_TYPE[a.submission_type] }),
        el('span', { text: `${a.max_marks} marks, pass ${a.pass_marks}` }),
        el('span', { text: a.due_at ? `Due ${date(a.due_at)}` : a.due_days ? `Due ${a.due_days} days after enrolment` : 'No deadline' }),
        el('span', { text: `${a.max_submissions} submissions${a.allow_late ? ', late allowed' : ', no late work'}` }),
        el('span', { text: `${a.submission_count} received` })),
      el('details.ac-details', {}, el('summary', { text: 'Instructions' }), markdown(a.instructions))
    )) : emptyState('file-check', 'No assignments', 'Add an assignment to a module or to the whole course.')
  );
}

function assignmentDialog(d, a) {
  const v = (k, dflt = '') => (a ? a[k] ?? dflt : dflt);
  const body = el('div.form-grid', {},
    el('div.full', {}, field('Title', input('title', { value: v('title'), maxlength: 150 }))),
    field('Belongs to', select('module_id', [['', 'Whole course'], ...d.modules.map((m, i) => [m.id, `Module ${i + 1}: ${m.title}`])], v('module_id', ''))),
    field('Submission type', select('submission_type', Object.entries(SUBMISSION_TYPE), v('submission_type', 'code'))),
    el('div.full', {}, field('Instructions', textarea('instructions', { rows: 7, maxlength: 8000, value: v('instructions') }))),
    field('Maximum marks', input('max_marks', { type: 'number', min: 1, max: 1000, value: v('max_marks', 10) })),
    field('Pass marks', input('pass_marks', { type: 'number', min: 0, max: 1000, value: v('pass_marks', 5) })),
    field('Days to complete after enrolment', input('due_days', { type: 'number', min: 1, max: 365, value: v('due_days') }), 'Or set a fixed date below.'),
    field('Fixed due date', input('due_at', { type: 'date', value: v('due_at') ? String(v('due_at')).slice(0, 10) : '' })),
    field('Submissions allowed', input('max_submissions', { type: 'number', min: 1, max: 10, value: v('max_submissions', 3) })),
    field('Status', select('status', [['published', 'Published'], ['draft', 'Draft']], v('status', 'published'))),
    el('div.row.wrap.full', { style: { gap: '18px' } }, checkbox('allow_late', 'Accept late work', a ? a.allow_late : 1), checkbox('is_mandatory', 'Mandatory for completion', a ? a.is_mandatory : 1))
  );
  modal({
    title: a ? 'Edit assignment' : 'Add assignment', width: '760px', body,
    actions: [{ label: 'Cancel' }, {
      label: 'Save', variant: 'primary',
      onClick: send(() => (a ? api.put(`/academy/manage/assignments/${a.id}`, readFields(body)) : api.post(`/academy/manage/courses/${d.course.id}/assignments`, readFields(body))))
    }]
  });
}

/* ==========================================================================
   Enrolments
   ========================================================================== */
export async function cmsAcademyEnrollmentsView({ query }) {
  if (!canAny('manage_academy_enrollments', 'view_academy_reports')) return noAccess();
  const { courses } = await api.get('/academy/manage/courses');
  const courseSel = select('course_id', [['', 'All courses'], ...courses.map(c => [c.id, `${c.code} · ${c.title}`])], query.course_id || '');
  const statusSel = select('status', [['', 'Any status'], ['active', 'In progress'], ['completed', 'Completed'], ['suspended', 'On hold'], ['dropped', 'Left']], query.status || '');
  const q = input('q', { type: 'search', value: query.q || '', placeholder: 'Name, email or roll number' });
  const apply = () => navigate(`/cms/academy/enrollments?${new URLSearchParams({ course_id: courseSel.value, status: statusSel.value, q: q.value.trim() })}`);
  courseSel.addEventListener('change', apply);
  statusSel.addEventListener('change', apply);
  q.addEventListener('keydown', (e) => { if (e.key === 'Enter') apply(); });

  return el('div.page', {},
    head('Student enrolment', 'Assign students to courses and follow each learner\'s progress. Students already enrolled are never enrolled twice.',
      can('manage_academy_enrollments') ? [el('button.btn.btn-primary', { type: 'button', text: '＋ Assign students', onclick: () => assignDialog(courses.filter(c => c.status === 'published'), query.course_id) })] : []),
    subnav('#/cms/academy/enrollments'),
    el('div.filters', {}, courseSel, statusSel, q, el('button.btn', { type: 'button', text: 'Filter', onclick: apply })),
    listNow({
      address: () => `/academy/manage/enrollments?${new URLSearchParams({ course_id: query.course_id || '', status: query.status || '', q: query.q || '' })}`, rows: 'enrollments',
      sorts: { Student: 'student', Course: 'course', Status: 'status', How: 'how', Progress: 'progress', Enrolled: 'enrolled', Due: 'due' },
      empty: () => emptyState('users', 'No enrolments match', 'Change the filters, or assign students to a course.'),
      draw: (enrollments, _, table) => el('section.card', {}, el('div.table-wrap', {}, el('table', table,
      el('thead', {}, el('tr', {}, ['Student', 'Course', 'Status', 'How', 'Progress', 'Enrolled', 'Due', ''].map(h => el('th', { text: h })))),
      el('tbody', {}, enrollments.map(e => el('tr', {},
        el('td', {}, el('b', { text: e.student_name }), el('div.tiny.muted', { text: [e.roll_no, e.department, e.batch_year].filter(Boolean).join(' · ') })),
        el('td', {}, el('span.mono.small', { text: e.course_code }), el('div.tiny.muted', { text: e.course_title })),
        el('td', {}, acBadge(e.status)),
        el('td', {}, acBadge(e.source), e.assigned_by_name ? el('div.tiny.muted', { text: `by ${e.assigned_by_name}` }) : null),
        el('td', {}, progressBar(e.progress_pct)),
        el('td', { text: date(e.enrolled_at) }),
        el('td', { text: e.due_date ? date(e.due_date) : '—' }),
        el('td', {}, el('button.btn.btn-sm', { type: 'button', text: 'View', onclick: () => enrollmentDialog(e.id) }))))))))
    })
  );
}

async function assignDialog(courses, courseId) {
  if (!courses.length) return toast('Publish a course before assigning students to it.', 'error');
  try { await loadMeta(); } catch (_) { /* the filters fall back to "all" */ }
  const courseSel = select('course', courses.map(c => [c.id, `${c.code} · ${c.title}`]), courseId || courses[0].id);
  const q = input('q', { type: 'search', placeholder: 'Search name, email or roll number' });
  const dept = select('department', [['', 'All departments'], ...(state.meta.departments || []).map(d => [d, d])], '');
  const batch = select('batch', [['', 'All batches'], ...(state.meta.batches || []).map(b => [b, String(b)])], '');
  const list = el('div.ac-picker', {}, loading('Loading students…'));
  const count = el('span.small.muted', { text: '0 selected' });
  const picked = new Set();
  const due = input('due_date', { type: 'date' });
  const note = input('note', { maxlength: 500, placeholder: 'Optional message to the students' });
  const updateCount = () => { count.textContent = `${picked.size} selected`; };
  let timer;
  async function load() {
    list.replaceChildren(loading('Loading students…'));
    try {
      const { students } = await api.get(`/academy/manage/students?${new URLSearchParams({ course_id: courseSel.value, q: q.value.trim(), department: dept.value, batch_year: batch.value })}`);
      if (!students.length) { list.replaceChildren(el('p.small.muted', { text: 'No student matches.' })); return; }
      const boxes = students.map(s => {
        const taken = s.enrollment_status && s.enrollment_status !== 'dropped';
        const cb = el('input', { type: 'checkbox', value: s.id, checked: picked.has(s.id), disabled: taken, onchange: (e) => { if (e.target.checked) picked.add(s.id); else picked.delete(s.id); updateCount(); } });
        return el(`label.ac-pick${taken ? '.taken' : ''}`, {}, cb,
          el('span.grow', {}, el('b', { text: s.name }), el('span.tiny.muted', { text: ` ${[s.roll_no, s.department, s.batch_year].filter(Boolean).join(' · ')}` })),
          taken ? acBadge(s.enrollment_status) : null);
      });
      const all = el('button.btn.btn-sm.btn-ghost', {
        type: 'button', text: 'Select all shown',
        onclick: () => { list.querySelectorAll('input[type=checkbox]:not(:disabled)').forEach(cb => { cb.checked = true; picked.add(Number(cb.value)); }); updateCount(); }
      });
      list.replaceChildren(el('div.row.between', {}, el('span.tiny.muted', { text: `${students.length} shown${students.length === 500 ? ' (first 500; narrow the search)' : ''}` }), all), ...boxes);
    } catch (err) { list.replaceChildren(el('div.notice.notice-error', { text: err.message })); }
  }
  courseSel.addEventListener('change', () => { picked.clear(); updateCount(); load(); });
  [dept, batch].forEach(s => s.addEventListener('change', load));
  q.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(load, 300); });
  load();
  modal({
    title: 'Assign students to a course', width: '760px',
    body: el('div.stack', {},
      field('Course', courseSel),
      el('div.filters', {}, q, dept, batch),
      list,
      el('div.form-grid', {}, field('Complete by (optional)', due), field('Note', note)),
      count),
    actions: [{ label: 'Cancel' }, {
      label: 'Assign selected', variant: 'primary',
      onClick: async () => {
        if (!picked.size) { toast('Select at least one student.', 'error'); return false; }
        return send(() => api.post(`/academy/manage/courses/${courseSel.value}/assign`, { student_ids: [...picked], due_date: due.value, note: note.value }))();
      }
    }]
  });
}

async function enrollmentDialog(id) {
  const body = el('div', {}, loading());
  const close = modal({ title: 'Learner progress', width: '820px', body, actions: [{ label: 'Close' }] });
  try {
    const d = await api.get(`/academy/manage/enrollments/${id}`);
    const e = d.enrollment;
    const s = d.state;
    const manage = can('manage_academy_enrollments') && e.status !== 'completed';
    const due = input('due', { type: 'date', value: e.due_date || '' });
    const setStatus = (status, label) => confirmAction({
      title: `${label}?`, confirmLabel: label, variant: status === 'active' ? 'primary' : 'danger',
      message: status === 'dropped' ? 'The student is removed from the course. Their progress is kept if they are enrolled again.' : status === 'suspended' ? 'The student cannot continue until the enrolment is active again.' : 'The student can continue learning.',
      onConfirm: send(() => api.patch(`/academy/manage/enrollments/${e.id}`, { status }), () => { close(); reload(); })
    });
    body.replaceChildren(el('div.stack', {},
      el('div.row.between.wrap', {},
        el('div', {}, el('h3', { text: d.student.name }), el('div.small.muted', { text: [d.student.roll_no, d.student.department, d.student.programme, d.student.batch_year].filter(Boolean).join(' · ') })),
        el('div.row.wrap', { style: { gap: '6px' } }, acBadge(e.status), acBadge(e.source))),
      el('div.small', {}, el('b', { text: `${d.course.code} · ${d.course.title}` })),
      progressBar(s.progress_pct),
      moduleRail(s.modules),
      facts([['Enrolled', dateTime(e.enrolled_at)], ['Last active', e.last_activity_at ? relative(e.last_activity_at) : '—'], ['Completed', e.completed_at ? dateTime(e.completed_at) : '—'], ['Due', e.due_date ? date(e.due_date) : '—'], ...(e.assigned_note ? [['Note', e.assigned_note]] : [])]),
      completionLedger(s.checks, { completed: s.completed }),
      manage ? el('div.card.card-tight', {},
        el('div.row.wrap', { style: { gap: '8px', alignItems: 'end' } },
          field('Complete by', due),
          el('button.btn.btn-sm', { type: 'button', text: 'Save date', onclick: send(() => api.patch(`/academy/manage/enrollments/${e.id}`, { due_date: due.value }), () => { close(); reload(); }) }),
          el('span.grow'),
          e.status === 'active' ? el('button.btn.btn-sm', { type: 'button', text: 'Put on hold', onclick: () => setStatus('suspended', 'Put on hold') }) : el('button.btn.btn-sm.btn-primary', { type: 'button', text: 'Reactivate', onclick: () => setStatus('active', 'Reactivate') }),
          e.status !== 'dropped' ? el('button.btn.btn-sm.btn-ghost', { type: 'button', text: 'Remove from course', onclick: () => setStatus('dropped', 'Remove from course') }) : null)) : null,
      d.logs.length ? el('div', {}, el('h4', { text: 'Activity' }), logList(d.logs)) : null
    ));
  } catch (err) { body.replaceChildren(el('div.notice.notice-error', { text: err.message })); }
}

/* ==========================================================================
   Assessments (attempts and extra attempts)
   ========================================================================== */
export async function cmsAcademyAssessmentsView({ query }) {
  if (!canAny('manage_academy_quizzes', 'manage_academy_exams', 'view_academy_reports')) return noAccess();
  const [{ courses }, d] = await Promise.all([
    api.get('/academy/manage/courses'),
    api.get(`/academy/manage/attempts?${new URLSearchParams({ course_id: query.course_id || '', kind: query.kind || '' })}`)
  ]);
  const courseSel = select('course_id', [['', 'All courses'], ...courses.map(c => [c.id, `${c.code} · ${c.title}`])], query.course_id || '');
  const kindSel = select('kind', [['', 'Quizzes and exams'], ['quiz', 'Module quizzes'], ['exam', 'Final examinations']], query.kind || '');
  const apply = () => navigate(`/cms/academy/assessments?${new URLSearchParams({ course_id: courseSel.value, kind: kindSel.value })}`);
  courseSel.addEventListener('change', apply);
  kindSel.addEventListener('change', apply);
  const submitted = d.attempts.filter(a => a.status !== 'in_progress');
  const passRate = submitted.length ? Math.round((submitted.filter(a => a.passed).length / submitted.length) * 100) : 0;
  const avg = submitted.length ? Math.round(submitted.reduce((n, a) => n + a.percentage, 0) / submitted.length) : 0;

  return el('div.page', {},
    head('Assessment management', 'Every quiz and examination attempt, with extra attempts granted to students who need them. Edit questions from each course\'s builder.'),
    subnav('#/cms/academy/assessments'),
    el('div.kpis', {},
      kpi({ glyph: 'clipboard', label: 'Attempts', value: d.attempts.length, detail: `${d.attempts.length - submitted.length} in progress`, show: ['#attempts', '.empty'] }),
      kpi({ glyph: 'check-circle', label: 'Pass rate', value: `${passRate}%`, detail: 'Of submitted attempts', bar: passRate, tone: 'teal', show: ['#attempts', '.empty'] }),
      kpi({ glyph: 'gauge', label: 'Average score', value: `${avg}%`, detail: 'Submitted attempts', bar: avg, tone: 'violet', show: ['#attempts', '.empty'] }),
      kpi({ glyph: 'refresh', label: 'Extra attempts', value: d.grants.length, detail: 'Granted so far', tone: 'amber', show: ['Extra attempts granted', '#attempts', '.empty'] }),
      kpi({ glyph: 'book', label: 'Courses', value: courses.length, detail: 'Open a course to edit questions', href: '#/cms/academy/courses' })),
    el('div.filters', {}, courseSel, kindSel),
    d.attempts.length ? el('section#attempts.card', {}, el('div.table-wrap', {}, el('table', {},
      el('thead', {}, el('tr', {}, ['Student', 'Assessment', 'Attempt', 'Score', 'Result', 'Started', ''].map(h => el('th', { text: h })))),
      el('tbody', {}, d.attempts.map(a => el('tr', {},
        el('td', {}, el('b', { text: a.student_name }), el('div.tiny.muted', { text: a.roll_no || '' })),
        el('td', {}, el('span', { text: a.title }), el('div.tiny.muted', { text: a.kind === 'exam' ? 'Final examination' : 'Module quiz' })),
        el('td.mono', { text: `#${a.attempt_no}` }),
        el('td.mono', { text: a.status === 'in_progress' ? '—' : `${a.score}/${a.max_score} (${pct(a.percentage)})` }),
        el('td', {}, a.status === 'in_progress' ? acBadge('in_progress') : a.passed ? el('span.badge.badge-green', { text: 'Passed' }) : a.status === 'expired' ? acBadge('expired') : el('span.badge.badge-clay', { text: 'Not passed' })),
        el('td', { text: dateTime(a.started_at) }),
        el('td', {}, can(a.kind === 'quiz' ? 'manage_academy_quizzes' : 'manage_academy_exams') && !a.passed && a.status !== 'in_progress'
          ? el('button.btn.btn-sm', { type: 'button', text: 'Extra attempt', onclick: () => grantDialog(a) }) : null)))))))
      : emptyState('clipboard', 'No attempts yet', 'Attempts appear here as students take quizzes and examinations.'),
    d.grants.length ? el('section.card.section', {},
      sectionHead('Extra attempts granted'),
      el('div.table-wrap', {}, el('table', {},
        el('thead', {}, el('tr', {}, ['Student', 'Type', 'Extra', 'Reason', 'Granted by', 'When'].map(h => el('th', { text: h })))),
        el('tbody', {}, d.grants.map(g => el('tr', {},
          el('td', { text: g.student_name }), el('td', { text: g.kind === 'exam' ? 'Final examination' : 'Quiz' }), el('td.mono', { text: `+${g.extra}` }),
          el('td.small', { text: g.reason }), el('td', { text: g.granted_by_name || '—' }), el('td', { text: dateTime(g.created_at) }))))))) : null
  );
}

function grantDialog(a) {
  const body = el('div.stack', {},
    el('p.small', { text: `${a.student_name} · ${a.title}` }),
    field('Extra attempts', select('extra', [1, 2, 3, 4, 5].map(n => [n, String(n)]), 1)),
    field('Reason', textarea('reason', { rows: 3, maxlength: 500, placeholder: 'For example: technical problem during attempt 2' }), 'Recorded in the audit log and shown to other officers.'));
  modal({
    title: 'Grant an extra attempt', width: '520px', body,
    actions: [{ label: 'Cancel' }, { label: 'Grant', variant: 'primary', onClick: send(() => api.post('/academy/manage/attempt-grants', { kind: a.kind, ref_id: a.ref_id, student_id: a.student_id, ...readFields(body) })) }]
  });
}

/* ==========================================================================
   Evaluation: assignments and final projects
   ========================================================================== */
export async function cmsAcademyEvaluationView({ query }) {
  if (!can('evaluate_academy_assignments')) return noAccess();
  const tab = query.tab === 'projects' ? 'projects' : 'assignments';
  const status = ['submitted', 'approved', 'revision_required', 'rejected', 'all'].includes(query.status) ? query.status : 'submitted';
  const qs = status === 'all' ? '' : `?status=${status}`;
  const statusSel = select('status', [['submitted', 'Waiting for review'], ['approved', 'Approved'], ['revision_required', 'Revision requested'], ['rejected', 'Not accepted'], ['all', 'Everything']], status);
  statusSel.addEventListener('change', () => navigate(`/cms/academy/evaluation?tab=${tab}&status=${statusSel.value}`));
  return el('div.page', {},
    head('Assignment evaluation', 'Review submitted work, award marks and give feedback. Students see your feedback straight away.'),
    subnav('#/cms/academy/evaluation'),
    el('div.row.between.wrap', { style: { marginBottom: '14px' } },
      el('div.seg', {},
        el('button', { type: 'button', class: tab === 'assignments' ? 'active' : '', 'aria-pressed': String(tab === 'assignments'), text: 'Assignments', onclick: () => navigate(`/cms/academy/evaluation?status=${status}`) }),
        el('button', { type: 'button', class: tab === 'projects' ? 'active' : '', 'aria-pressed': String(tab === 'projects'), text: 'Final projects', onclick: () => navigate(`/cms/academy/evaluation?tab=projects&status=${status}`) })),
      statusSel),
    listNow({
      address: () => `/academy/manage/${tab === 'projects' ? 'projects' : 'submissions'}${qs}`, rows: tab === 'projects' ? 'projects' : 'submissions',
      empty: () => emptyState('inbox', status === 'submitted' ? 'Nothing waiting for review' : 'Nothing here', 'Submitted work appears here as students send it.'),
      draw: (items) => el('div.stack', {}, items.map(x => (tab === 'projects' ? projectReviewCard(x) : submissionReviewCard(x))))
    })
  );
}

function reviewForm({ max, pass, onSubmit }) {
  const decision = select('decision', [['approved', 'Approve'], ['revision_required', 'Ask for a revision'], ['rejected', 'Reject']], 'approved');
  const marks = input('marks', { type: 'number', min: 0, max, step: '0.5', placeholder: `out of ${max}` });
  const feedback = textarea('feedback', { rows: 3, maxlength: 4000, placeholder: 'Feedback for the student (required unless approving)' });
  const btn = el('button.btn.btn-primary', {
    type: 'button', text: 'Save review',
    onclick: () => {
      const label = { approved: 'Approve', revision_required: 'Ask for revision', rejected: 'Reject' }[decision.value];
      confirmAction({
        title: `${label}?`, confirmLabel: label, variant: decision.value === 'rejected' ? 'danger' : 'primary',
        message: decision.value === 'approved' ? `Award ${marks.value || '—'} of ${max} marks (pass mark ${pass}). The student is notified.` : 'The student is notified with your feedback.',
        onConfirm: send(() => onSubmit({ decision: decision.value, marks: marks.value, feedback: feedback.value }))
      });
    }
  });
  return el('div.ac-review-form', {},
    el('div.form-grid', {}, field('Decision', decision), field(`Marks (pass ${pass})`, marks)),
    field('Feedback', feedback),
    btn);
}

const reviewHistory = (reviews) => reviews.length ? el('div.stack-sm', {}, reviews.map(r => el(`div.notice.${r.decision === 'approved' ? 'notice-info' : 'notice-warn'}`, {},
  el('b', { text: `${{ approved: 'Approved', revision_required: 'Revision requested', rejected: 'Not accepted' }[r.decision]}${r.marks !== null ? ` · ${r.marks} marks` : ''} · ${r.reviewer_name || 'Officer'} · ${relative(r.created_at)}` }),
  r.feedback ? el('div', { text: r.feedback }) : null))) : null;

function submissionReviewCard(s) {
  return el('article.card.ac-eval', {},
    el('div.row.between.wrap', {},
      el('div.grow', {},
        el('div.tiny.muted', { text: `${s.course_title}${s.module_title ? ` · ${s.module_title}` : ''}` }),
        el('h3', { text: s.assignment_title }),
        el('div.small', {}, el('b', { text: s.student_name }), el('span.muted', { text: ` ${[s.roll_no, s.department].filter(Boolean).join(' · ')}` }))),
      el('div.row.wrap', { style: { gap: '6px' } }, acBadge(s.status), el('span.badge', { text: `v${s.version}` }), s.is_late ? el('span.badge.badge-clay', { text: 'Late' }) : null)),
    el('div.tiny.muted', { text: `Submitted ${dateTime(s.submitted_at)} · ${SUBMISSION_TYPE[s.submission_type]} · ${s.max_marks} marks, pass ${s.pass_marks}` }),
    el('details.ac-details', {}, el('summary', { text: 'Assignment instructions' }), markdown(s.instructions)),
    s.content_text ? el('div.ac-answer', {}, ...multiline(s.content_text)) : null,
    s.link_url ? el('p.small', {}, icon('link'), ' ', el('a', { href: s.link_url, target: '_blank', rel: 'noopener noreferrer', text: s.link_url })) : null,
    s.code ? codeBlock(s.code, s.language || 'python', { title: 'Submitted code' }) : null,
    reviewHistory(s.reviews),
    s.history.length ? el('details.ac-details', {}, el('summary', { text: `Earlier versions (${s.history.length})` }), s.history.map(h => el('div.small', {}, `Version ${h.version} · ${dateTime(h.submitted_at)} · `, acBadge(h.status), reviewHistory(h.reviews)))) : null,
    s.status === 'submitted' ? reviewForm({ max: s.max_marks, pass: s.pass_marks, onSubmit: (b) => api.post(`/academy/manage/submissions/${s.id}/review`, b) }) : null
  );
}

function projectReviewCard(p) {
  return el('article.card.ac-eval', {},
    el('div.row.between.wrap', {},
      el('div.grow', {},
        el('div.tiny.muted', { text: `${p.course_title} · final project` }),
        el('h3', { text: p.title }),
        el('div.small', {}, el('b', { text: p.student_name }), el('span.muted', { text: ` ${[p.roll_no, p.department].filter(Boolean).join(' · ')}` }))),
      el('div.row.wrap', { style: { gap: '6px' } }, acBadge(p.status), el('span.badge', { text: `v${p.version}` }))),
    el('div.tiny.muted', { text: `Submitted ${dateTime(p.submitted_at)} · ${p.project_max_marks} marks, pass ${p.project_pass_marks}` }),
    el('div.ac-answer', {}, ...multiline(p.summary)),
    facts([['Source', p.repo_url], ...(p.demo_url ? [['Demo', p.demo_url]] : []), ['Technologies', p.technologies || '—'], ...(p.showcase_title ? [['Showcase project', p.showcase_title]] : [])]),
    el('div.row.wrap', { style: { gap: '8px' } },
      el('a.btn.btn-sm', { href: p.repo_url, target: '_blank', rel: 'noopener noreferrer', text: 'Open source ↗' }),
      p.demo_url ? el('a.btn.btn-sm.btn-ghost', { href: p.demo_url, target: '_blank', rel: 'noopener noreferrer', text: 'Open demo ↗' }) : null,
      p.showcase_project_id ? el('a.btn.btn-sm.btn-ghost', { href: `#/projects/${p.showcase_project_id}`, text: 'Showcase entry →' }) : null),
    p.project_requirements.length ? el('details.ac-details', {}, el('summary', { text: 'Project requirements' }), el('ol.ac-reqs', {}, p.project_requirements.map(r => el('li', { text: r })))) : null,
    reviewHistory(p.reviews),
    p.status === 'submitted' ? reviewForm({ max: p.project_max_marks, pass: p.project_pass_marks, onSubmit: (b) => api.post(`/academy/manage/projects/${p.id}/review`, b) }) : null
  );
}

/* ==========================================================================
   Certificate approval
   ========================================================================== */
export async function cmsAcademyCertificatesView({ query }) {
  if (!canAny('approve_academy_certificates', 'view_academy_reports')) return noAccess();
  const tab = ['issued', 'templates'].includes(query.tab) ? query.tab : 'requests';
  const status = ['pending', 'approved', 'rejected', 'cancelled', 'all'].includes(query.status) ? query.status : 'pending';
  const seg = el('div.seg', {},
    el('button', { type: 'button', class: tab === 'requests' ? 'active' : '', 'aria-pressed': String(tab === 'requests'), text: 'Requests', onclick: () => navigate('/cms/academy/certificates') }),
    el('button', { type: 'button', class: tab === 'issued' ? 'active' : '', 'aria-pressed': String(tab === 'issued'), text: 'Issued certificates', onclick: () => navigate('/cms/academy/certificates?tab=issued') }),
    el('button', { type: 'button', class: tab === 'templates' ? 'active' : '', 'aria-pressed': String(tab === 'templates'), text: 'Templates and signatories', onclick: () => navigate('/cms/academy/certificates?tab=templates') }));
  let body;
  if (tab === 'requests') {
    const statusSel = select('status', [['pending', 'Pending'], ['approved', 'Approved'], ['rejected', 'Rejected'], ['cancelled', 'Withdrawn'], ['all', 'All']], status);
    statusSel.addEventListener('change', () => navigate(`/cms/academy/certificates?status=${statusSel.value}`));
    body = el('div.stack', {},
      el('div.row.between.wrap', {}, seg, statusSel),
      listNow({
        address: () => `/academy/manage/certificate-requests${status === 'all' ? '' : `?status=${status}`}`, rows: 'requests',
        sorts: { Student: 'student', Course: 'course', Requested: 'requested', Status: 'status', 'Reviewed by': 'reviewer' },
        empty: () => emptyState('award', status === 'pending' ? 'No requests waiting' : 'No requests', 'Students request a certificate once they meet every requirement. Courses set to issue automatically need no request.'),
        draw: (requests, _, table) => el('section.card', {}, el('div.table-wrap', {}, el('table', table,
        el('thead', {}, el('tr', {}, ['Student', 'Course', 'Requested', 'Status', 'Reviewed by', ''].map(h => el('th', { text: h })))),
        el('tbody', {}, requests.map(r => el('tr', {},
          el('td', {}, el('b', { text: r.student_name }), el('div.tiny.muted', { text: [r.roll_no, r.department, r.batch_year].filter(Boolean).join(' · ') })),
          el('td', {}, el('span', { text: r.course_title }), el('div.tiny.muted.mono', { text: r.course_code })),
          el('td', { text: dateTime(r.requested_at) }),
          el('td', {}, acBadge(r.status), r.certificate_code ? el('div.tiny.mono', { text: r.certificate_code }) : null),
          el('td', { text: r.reviewer_name || (r.status === 'approved' ? 'Issued automatically' : '—') }),
          el('td', {}, el('button.btn.btn-sm' + (r.status === 'pending' ? '.btn-primary' : ''), { type: 'button', text: r.status === 'pending' && can('approve_academy_certificates') ? 'Review' : 'View', onclick: () => requestDialog(r.id) }))))))))
      }));
  } else if (tab === 'issued') {
    body = await issuedTab(query, seg);
  } else {
    body = await templatesTab(seg);
  }
  return el('div.page', {},
    head('Certificates', 'Approve requests, manage every issued certificate, and set each course\'s certificate design and signatories. Issuing generates the PDF and its verification code.'),
    subnav('#/cms/academy/certificates'),
    body
  );
}

async function issuedTab(query, seg) {
  const params = new URLSearchParams({ tab: 'issued' });
  for (const k of ['q', 'status', 'course_id']) if (query[k]) params.set(k, query[k]);
  const api_q = new URLSearchParams(params); api_q.delete('tab');
  const { totals, courses } = await api.get(`/academy/manage/certificates?${api_q}&page_size=10`);
  const go = (k, v) => { if (v) params.set(k, v); else params.delete(k); navigate(`/cms/academy/certificates?${params}`); };
  const q = input('q', { type: 'search', value: query.q || '', placeholder: 'Student name, student ID, certificate ID or course', 'aria-label': 'Search certificates' });
  q.addEventListener('keydown', (e) => { if (e.key === 'Enter') go('q', q.value.trim()); });
  const searchBtn = el('button.btn', { type: 'button', onclick: () => go('q', q.value.trim()) }, icon('search'), 'Search');
  const statusSel = select('status', [['', 'Any status'], ['issued', 'Valid'], ['revoked', 'Revoked']], query.status || '');
  statusSel.addEventListener('change', () => go('status', statusSel.value));
  const courseSel = select('course_id', [['', 'All courses'], ...courses.map(c => [String(c.id), c.title])], query.course_id || '');
  courseSel.addEventListener('change', () => go('course_id', courseSel.value));
  const filtered = !!(query.q || query.status || query.course_id);
  return el('div.stack', {},
    el('div.row.between.wrap', {}, seg),
    el('div.kpis', {},
      kpi({ glyph: 'award', label: 'Certificates issued', value: totals.total || 0, detail: 'All time', tone: 'amber', href: listLink('certificates', { tab: 'issued' }), show: ['#issued', '.empty'] }),
      kpi({ glyph: 'check-circle', label: 'Valid', value: totals.issued || 0, detail: 'Shown as valid when verified', tone: 'green', href: listLink('certificates', { tab: 'issued', status: 'issued' }), show: ['#issued', '.empty'] }),
      kpi({ glyph: 'x', label: 'Revoked', value: totals.revoked || 0, detail: 'Shown as revoked when verified', tone: 'rose', href: listLink('certificates', { tab: 'issued', status: 'revoked' }), show: ['#issued', '.empty'] }),
      kpi({ glyph: 'shield', label: 'Public verifications', value: totals.verifications || 0, detail: 'Checks on the verification page', show: ['#issued', '.empty'] })),
    el('div.ac-cert-filters', {}, el('div.ac-cert-search', {}, q, searchBtn), statusSel, courseSel,
      filtered ? el('button.btn.btn-ghost', { type: 'button', text: 'Clear', onclick: () => navigate('/cms/academy/certificates?tab=issued') }) : null),
    listNow({
      address: () => `/academy/manage/certificates?${api_q}`, rows: 'certificates',
      sorts: { 'Certificate ID': 'code', Student: 'student', Course: 'course', Issued: 'issued', Status: 'status', Verified: 'verified' },
      empty: () => emptyState('award', filtered ? 'No certificates match' : 'No certificates issued', filtered ? 'Try another name, student ID or certificate ID.' : 'Approved requests and automatic issues appear here.'),
      draw: (certificates, _, table) => el('section#issued.card', {}, el('div.table-wrap', {}, el('table.ac-cert-table', table,
      el('thead', {}, el('tr', {}, ['Certificate ID', 'Student', 'Course', 'Issued', 'Status', 'Verified', ''].map(h => el('th', { text: h })))),
      el('tbody', {}, certificates.map(x => el('tr', {},
        el('td.mono.small', {}, x.certificate_code, x.is_demo ? el('div', {}, el('span.badge.badge-clay', { text: 'Demonstration' })) : null),
        el('td', {}, el('b', { text: x.student_name }), el('div.tiny.muted', { text: [x.roll_no, x.department].filter(Boolean).join(' · ') })),
        el('td', { text: x.course_title }),
        el('td', {}, el('span', { text: date(x.issue_date) }), el('div.tiny.muted', { text: x.approved_by ? `by ${x.approved_by_name}` : x.approved_by_name })),
        el('td', {}, acBadge(x.status), x.status === 'revoked' ? el('div.tiny.muted', { text: x.revoke_reason || '' }) : null),
        el('td.mono', { text: String(x.verification_count) }),
        el('td', {}, el('div.row.wrap', { style: { gap: '6px' } },
          el('button.btn.btn-sm', { type: 'button', onclick: () => openCertificate({ ...x, student_roll_no: x.student_roll_no || x.roll_no }) }, icon('eye'), 'Preview'),
          x.status === 'issued' ? downloadButton(x.certificate_code) : null,
          el('button.btn.btn-sm.btn-ghost', { type: 'button', onclick: () => checkDialog(x) }, icon('shield'), 'Check'),
          x.status === 'issued' && can('approve_academy_certificates') ? el('button.btn.btn-sm.btn-ghost', { type: 'button', text: 'Revoke', onclick: () => revokeDialog(x) }) : null))))))))
    }));
}

function downloadButton(code) {
  const b = el('button.btn.btn-sm', {
    type: 'button', text: 'PDF ↓',
    onclick: () => busy(b, async () => {
      try { await api.download(`/academy/certificates/${code}/pdf`, `${code}.pdf`); }
      catch (err) { toast(err.message, 'error'); }
    })
  });
  return b;
}

/** Checks a certificate record against the request, student, enrolment and stored PDF it depends on. */
async function checkDialog(x) {
  const body = el('div', {}, loading('Checking the record…'));
  modal({ title: `Check certificate ${x.certificate_code}`, width: '640px', body, actions: [{ label: 'Close' }] });
  try {
    const r = await api.get(`/academy/manage/certificates/${x.id}/check`);
    body.replaceChildren(el('div.stack', {},
      el(`div.notice.${r.ok ? 'notice-ok' : 'notice-error'}`, { text: r.ok ? 'The record is consistent. Notes below, if any, need no action.' : 'Something in this record does not add up. See the items marked below.' }),
      el('ul.ac-check-list', {}, r.checks.map(c => el(`li.${c.ok === true ? 'ok' : c.ok === false ? 'bad' : 'note'}`, {},
        el('span.ac-check-ico', {}, icon(c.ok === true ? 'check' : c.ok === false ? 'x' : 'info')),
        el('div', {}, el('b', { text: c.label }), el('div.small.muted', { text: c.detail || '' }))))),
      el('a.btn.btn-ghost', { href: r.verify_path, target: '_blank', rel: 'noopener' }, icon('external'), 'Open the public verification page')));
  } catch (err) { body.replaceChildren(el('div.notice.notice-error', { text: err.message })); }
}

/* ---------- Templates and signatories ---------- */
async function templatesTab(seg) {
  const d = await api.get('/academy/manage/certificate-templates');
  const sample = d.courses[0];
  return el('div.stack', {},
    el('div.row.between.wrap', {}, seg),
    el('section.section', {},
      sectionHead('Certificate designs', { hint: 'Every design is A4 landscape on white, with the student ID, course period, signatures, a gold seal and a verification QR code.' }),
      el('div.ac-template-grid', {}, d.templates.map(t => el('article.card.ac-template-card', {},
        sample ? certificateImage(`/academy/manage/courses/${sample.id}/certificate-preview.svg?template=${t.key}`, { alt: `${t.label} sample` }) : null,
        el('div', {}, el('h3', { text: t.label }), el('p.small.muted', { text: t.description }),
          el('div.tiny.muted', { text: `Used by ${d.courses.filter(c => c.certificate_template === t.key).length} of ${d.courses.length} courses` })))))),
    el('section.card.section', {},
      sectionHead('Courses', { hint: 'Design, signatories and issuing for each course. Changes apply to certificates issued from now on; issued certificates keep what was printed.' }),
      d.courses.length ? el('div.table-wrap', {}, el('table', {},
        el('thead', {}, el('tr', {}, ['Course', 'Design', 'Signatories', 'Issuing', 'Issued', ''].map(h => el('th', { text: h })))),
        el('tbody', {}, d.courses.map(c => el('tr', {},
          el('td', {}, el('b', { text: c.title }), el('div.tiny.muted.mono', { text: c.code })),
          el('td', { text: c.certificate_enabled ? (d.templates.find(t => t.key === c.certificate_template)?.label || c.certificate_template) : 'No certificate' }),
          el('td.small', {}, el('div', { text: `${c.signatory_name}, ${c.signatory_title}` }), c.coordinator_name ? el('div.muted', { text: `${c.coordinator_name}, ${c.coordinator_title}` }) : el('div.muted', { text: 'No coordinator signature' })),
          el('td', {}, el(`span.badge.${c.auto_issue_certificate ? 'badge-green' : 'badge-ink'}`, { text: c.auto_issue_certificate ? 'Automatic' : 'On approval' }), c.pending ? el('div.tiny.muted', { text: `${c.pending} pending` }) : null),
          el('td.mono', { text: String(c.issued) }),
          el('td', {}, d.can_edit ? el('button.btn.btn-sm', { type: 'button', onclick: () => certificateSettingsDialog(c, d.templates) }, icon('pencil'), 'Edit') : null))))))
        : emptyState('book', 'No courses', 'Create a course first.')));
}

/** Design and signatories of one course, with a live preview of unsaved changes. */
function certificateSettingsDialog(c, templates) {
  const form = el('div.form-grid', {},
    el('div.full', {}, field('Design', select('certificate_template', templates.map(t => [t.key, t.label]), c.certificate_template))),
    field('Signatory name', input('signatory_name', { value: c.signatory_name, maxlength: 100 }), 'Printed as the authorised signatory, for example the Principal.'),
    field('Signatory title', input('signatory_title', { value: c.signatory_title, maxlength: 150 })),
    field('Coordinator name', input('coordinator_name', { value: c.coordinator_name, maxlength: 100, placeholder: 'Leave empty for one signature' }), 'The Academy coordinator, printed beside the signatory.'),
    field('Coordinator title', input('coordinator_title', { value: c.coordinator_title, maxlength: 150 })),
    el('div.full', {}, checkbox('certificate_enabled', 'Award a certificate for this course', c.certificate_enabled)),
    el('div.full', {}, checkbox('auto_issue_certificate', 'Issue automatically when a student meets every requirement', c.auto_issue_certificate,
      'Off: the student requests it and an officer approves it.')),
    el('p.full.tiny.muted', { text: 'Automatic issue still checks every requirement on the server. A student whose certificate was revoked is never reissued automatically.' }));
  const holder = el('div.ac-template-preview');
  let timer = null;
  const draw = () => {
    const v = readFields(form);
    const qs = new URLSearchParams({ template: v.certificate_template, signatory_name: v.signatory_name, signatory_title: v.signatory_title, coordinator_name: v.coordinator_name, coordinator_title: v.coordinator_title });
    holder.replaceChildren(certificateImage(`/academy/manage/courses/${c.id}/certificate-preview.svg?${qs}`, { alt: 'Preview with these settings', lazy: false }));
  };
  form.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(draw, 450); });
  form.addEventListener('change', () => { clearTimeout(timer); timer = setTimeout(draw, 50); });
  draw();
  modal({
    title: `Certificate · ${c.title}`, width: '1040px',
    body: el('div.ac-template-edit', {}, el('div', {}, form), el('div', {}, el('div.eyebrow', { text: 'Preview (sample data)' }), holder)),
    actions: [{ label: 'Cancel' }, {
      label: 'Save', variant: 'primary',
      onClick: send(() => {
        const v = readFields(form);
        return api.put(`/academy/manage/courses/${c.id}/certificate-settings`, v);
      })
    }]
  });
}

async function requestDialog(id) {
  const body = el('div', {}, loading());
  let close = null;
  const actions = [{ label: 'Close' }];
  close = modal({ title: 'Certificate request', width: '860px', body, actions });
  try {
    const d = await api.get(`/academy/manage/certificate-requests/${id}`);
    const r = d.request;
    const live = d.live;
    const pending = r.status === 'pending';
    const approver = can('approve_academy_certificates');
    const feedback = textarea('feedback', { rows: 3, maxlength: 2000, placeholder: 'Required when rejecting: tell the student what to fix.' });
    const approve = el('button.btn.btn-primary', {
      type: 'button', text: '🏆 Approve and issue', disabled: !live?.eligible,
      onclick: () => confirmAction({
        title: 'Approve and issue the certificate?', confirmLabel: 'Approve and issue',
        message: `A certificate for "${r.course_title}" is issued to ${r.student_name}, with a unique ID and a PDF. This is recorded permanently.`,
        onConfirm: send(() => api.post(`/academy/manage/certificate-requests/${r.id}/approve`), () => { close(); reload(); })
      })
    });
    const reject = el('button.btn.btn-ghost', {
      type: 'button', text: 'Reject with feedback',
      onclick: () => {
        if (feedback.value.trim().length < 10) { feedback.focus(); return toast('Write at least 10 characters of feedback for the student.', 'error'); }
        confirmAction({
          title: 'Reject this request?', confirmLabel: 'Reject', variant: 'danger',
          message: 'The student is notified with your feedback and can request again later.',
          onConfirm: send(() => api.post(`/academy/manage/certificate-requests/${r.id}/reject`, { feedback: feedback.value }), () => { close(); reload(); })
        });
      }
    });
    body.replaceChildren(el('div.stack', {},
      el('div.row.between.wrap', {},
        el('div', {}, el('h3', { text: r.student_name }), el('div.small.muted', { text: [r.roll_no, r.department, r.programme, r.batch_year, r.email].filter(Boolean).join(' · ') })),
        acBadge(r.status)),
      facts([['Course', r.course_title], ['Requested', dateTime(r.requested_at)], ...(r.reviewed_at ? [['Reviewed', `${dateTime(r.reviewed_at)} by ${r.reviewer_name || '—'}`]] : []), ...(r.student_note ? [['Student note', r.student_note]] : []), ...(r.officer_feedback ? [['Feedback given', r.officer_feedback]] : [])]),
      el('div.grid.grid-2', {},
        el('div', {}, el('h4', { text: 'Now (checked live)' }), live ? completionLedger(live.checks, { completed: live.eligible, title: live.eligible ? 'Eligible now' : 'Not eligible now' }) : el('p.small.muted', { text: 'Enrolment not found.' })),
        el('div', {}, el('h4', { text: `At request time (${relative(r.snapshot?.checked_at || r.requested_at)})` }), r.snapshot?.checks ? completionLedger(r.snapshot.checks, { completed: r.snapshot.checks.every(c => c.met) }) : null)),
      d.project ? el('div.small', {}, el('b', { text: 'Final project: ' }), `${d.project.title} · `, acBadge(d.project.status), d.project.marks !== null ? ` · ${d.project.marks} marks` : '', ' · ', el('a', { href: d.project.repo_url, target: '_blank', rel: 'noopener noreferrer', text: 'source ↗' })) : null,
      live?.exam ? el('div.small', {}, el('b', { text: 'Final examination: ' }), `best ${pct(live.exam.best_pct)} (pass ${live.exam.pass_pct}%) · ${live.exam.used} attempt${live.exam.used === 1 ? '' : 's'}`) : null,
      d.history.length ? el('details.ac-details', {}, el('summary', { text: `Earlier requests (${d.history.length})` }), d.history.map(h => el('div.small', {}, `${dateTime(h.requested_at)} · `, acBadge(h.status), h.officer_feedback ? ` · ${h.officer_feedback}` : ''))) : null,
      d.logs.length ? el('details.ac-details', {}, el('summary', { text: 'Learner activity' }), logList(d.logs)) : null,
      pending && approver ? el('div.card.card-tight.ac-decision', {},
        !live?.eligible ? el('div.notice.notice-warn', { text: 'The student does not meet every requirement now, so the certificate cannot be issued. Reject with feedback, or wait.' }) : null,
        field('Feedback', feedback),
        el('div.row.wrap', { style: { gap: '8px', justifyContent: 'flex-end' } }, reject, approve)) : null,
      pending && !approver ? el('p.small.muted', { text: 'Approving needs the "Approve Academy certificates" permission.' }) : null
    ));
  } catch (err) { body.replaceChildren(el('div.notice.notice-error', { text: err.message })); }
}

function revokeDialog(x) {
  const body = el('div.stack', {},
    el('p.small', { text: `${x.certificate_code} · ${x.student_name} · ${x.course_title}` }),
    el('div.notice.notice-warn', { text: 'Revoking is permanent. The verification page will show the certificate as revoked and the PDF can no longer be downloaded.' }),
    field('Reason', textarea('reason', { rows: 3, maxlength: 1000 }), 'Recorded in the audit log and sent to the student.'));
  modal({
    title: 'Revoke certificate', width: '560px', body,
    actions: [{ label: 'Cancel' }, { label: 'Revoke', variant: 'danger', onClick: send(() => api.post(`/academy/manage/certificates/${x.id}/revoke`, readFields(body))) }]
  });
}

/* ==========================================================================
   Reports
   ========================================================================== */
export async function cmsAcademyReportsView({ query }) {
  if (!can('view_academy_reports')) return noAccess();
  const courseId = query.course_id || '';
  const [{ courses }, d, { logs }] = await Promise.all([
    api.get('/academy/manage/courses'),
    api.get(`/academy/manage/reports${courseId ? `?course_id=${courseId}` : ''}`),
    api.get(`/academy/manage/logs?limit=60${courseId ? `&course_id=${courseId}` : ''}`)
  ]);
  if (query.show === 'logs') setTimeout(() => document.getElementById('logs')?.scrollIntoView({ block: 'start' }), 80);
  const s = d.summary;
  const courseSel = select('course_id', [['', 'All courses'], ...courses.map(c => [c.id, `${c.code} · ${c.title}`])], courseId);
  courseSel.addEventListener('change', () => navigate(`/cms/academy/reports${courseSel.value ? `?course_id=${courseSel.value}` : ''}`));
  const exportBtn = el('button.btn.btn-primary', {
    type: 'button', text: 'Export XLSX ↓',
    onclick: () => busy(exportBtn, async () => {
      try { await api.download(`/academy/manage/reports.xlsx${courseId ? `?course_id=${courseId}` : ''}`, 'skill-academy-report.xlsx'); }
      catch (err) { toast(err.message, 'error'); }
    })
  });
  const series = [{ label: 'Completed', color: 'var(--series-1)' }, { label: 'Still learning', color: 'var(--series-2)' }];

  return el('div.page', {},
    head('Reports and analytics', 'Enrolment, progress, assessment and certificate figures. Export everything to Excel.', [courseSel, exportBtn]),
    subnav('#/cms/academy/reports'),
    el('div.kpis.six', {},
      kpi({ glyph: 'users', label: 'Enrolled', value: s.enrolled, detail: `${s.self} self · ${s.assigned} assigned`, href: listLink('enrollments', { course_id: courseId }) }),
      kpi({ glyph: 'play', label: 'Active', value: s.active, detail: `${s.dropped} left`, tone: 'teal', href: listLink('enrollments', { course_id: courseId, status: 'active' }) }),
      kpi({ glyph: 'check-circle', label: 'Completed', value: s.completed, detail: `${s.completion_rate}% completion`, bar: s.completion_rate, tone: 'violet', href: listLink('enrollments', { course_id: courseId, status: 'completed' }) }),
      kpi({ glyph: 'gauge', label: 'Average progress', value: `${s.avg_progress}%`, bar: s.avg_progress, detail: 'Enrolled learners', show: 'Learners' }),
      kpi({ glyph: 'award', label: 'Certificates', value: s.certificates, detail: 'Issued and valid', tone: 'amber', href: listLink('certificates', { tab: 'issued', status: 'issued', course_id: courseId }) }),
      kpi({ glyph: 'clipboard', label: 'Exam attempts', value: d.exams.reduce((n, x) => n + x.attempts, 0), detail: `${d.exams.reduce((n, x) => n + (x.passed || 0), 0)} passed`, tone: 'green', href: listLink('assessments', { course_id: courseId, kind: 'exam' }) })),
    el('div.dash', {},
      d.departments.length
        ? chartCard({
          title: 'Learners by department', hint: 'Completed and still learning', span: 6, keys: series,
          chart: barChart(d.departments.map(x => ({ label: x.label, values: [x.completed, x.enrolled - x.completed] })), { series, describe: 'Learners by department' }),
          table: { head: ['Department', 'Enrolled', 'Completed'], rows: d.departments.map(x => [x.label, x.enrolled, x.completed]) }
        })
        : chartCard({ title: 'Learners by department', span: 6, empty: { icon: 'users', title: 'No learners yet', text: 'Departments appear as students enrol.' } }),
      d.modules.length
        ? chartCard({
          title: 'Module completion', hint: 'Learners who completed each module', span: 6, keys: [{ label: 'Completed', color: 'var(--series-1)' }, { label: 'Started', color: 'var(--series-3)' }],
          chart: barChart(d.modules.map((m, i) => ({ label: `${i + 1}. ${m.title}`, values: [m.completed, Math.max(0, m.started - m.completed)] })), { series: [{ label: 'Completed', color: 'var(--series-1)' }, { label: 'In progress', color: 'var(--series-3)' }], describe: 'Module completion' }),
          table: { head: ['Module', 'Started', 'Completed'], rows: d.modules.map(m => [m.title, m.started, m.completed]) }
        })
        : chartCard({ title: 'Module completion', span: 6, empty: { icon: 'layers', title: 'No modules', text: 'Add modules to a course.' } })
    ),
    el('section.card.section', {},
      sectionHead('Assessments'),
      el('div.table-wrap', {}, el('table', {},
        el('thead', {}, el('tr', {}, ['Assessment', 'Type', 'Pass mark', 'Attempts', 'Students', 'Average', 'Passed'].map(h => el('th', { text: h })))),
        el('tbody', {},
          d.quizzes.map(q => el('tr', {}, el('td', { text: q.title }), el('td', { text: 'Module quiz' }), el('td.mono', { text: `${q.pass_pct}%` }), el('td.mono', { text: String(q.attempts) }), el('td.mono', { text: String(q.students) }), el('td.mono', { text: pct(q.avg_pct) }), el('td.mono', { text: String(q.passed || 0) }))),
          d.exams.map(x => el('tr', {}, el('td', {}, el('b', { text: x.title })), el('td', { text: 'Final examination' }), el('td.mono', { text: `${x.pass_pct}%` }), el('td.mono', { text: String(x.attempts) }), el('td.mono', { text: String(x.students) }), el('td.mono', { text: pct(x.avg_pct) }), el('td.mono', { text: String(x.passed || 0) }))))))),
    d.enrollments.length ? el('section.card.section', {},
      sectionHead('Learners', { hint: d.enrollments.length >= 300 ? 'First 300; the export has everyone' : null }),
      el('div.table-wrap', {}, el('table', {},
        el('thead', {}, el('tr', {}, ['Student', 'Department', 'Course', 'Status', 'Progress', 'Last active'].map(h => el('th', { text: h })))),
        el('tbody', {}, d.enrollments.map(e => el('tr', {},
          el('td', {}, el('b', { text: e.student_name }), el('div.tiny.muted', { text: e.roll_no || '' })),
          el('td', { text: e.department || '—' }), el('td', { text: e.course_title }), el('td', {}, acBadge(e.status)),
          el('td', {}, progressBar(e.progress_pct)), el('td', { text: e.last_activity_at ? relative(e.last_activity_at) : '—' }))))))) : null,
    el('section.card.section', { id: 'logs' },
      sectionHead('Audit log', { hint: 'Every Academy action by students and staff. Entries cannot be edited or deleted.' }),
      logs.length ? logList(logs) : el('p.small.muted', { text: 'No activity yet.' }))
  );
}
