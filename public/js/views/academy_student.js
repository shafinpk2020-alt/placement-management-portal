/* ==========================================================================
   MESKC Skill Academy — student screens

   Overview, course catalogue, course page, learning player, quiz and final
   examination runner, my learning, assignments, examinations, certificates,
   and the public certificate verification page.

   Everything the student sees about progress, marks and eligibility comes
   from the server; this file only displays it and sends the student's own
   actions back.
   ========================================================================== */
import {
  el, icon, toast, modal, confirmAction, emptyState, pageHead, sectionHead, field, input, textarea, select,
  date, dateTime, relative, scoreRing, linkRow, facts, loading, stat, failed
} from '../ui.js';
import { api } from '../api.js';
import { onRestore, tryLater } from '../connection.js';
import { navigate } from '../router.js';
import { logoMark } from '../brand.js';
import { kpi } from '../charts.js';
import { createCodeEditor } from '../components/code_editor.js';
import {
  levelBadge, acBadge, LESSON_ICON, LESSON_LABEL, SUBMISSION_TYPE, pct, inline, multiline, markdown, codeBlock,
  completionLedger, progressBar, moduleRail, clock, certificateImage, certificateActions, certificatePaths, openCertificate,
  hoursLabel, materialsList
} from './academy_common.js';
import { techRow, techStackBadge } from './tech_icons.js';

/* ------------------------------------------------------------ shell bits */
const TABS = [
  ['#/academy', 'Overview'],
  ['#/academy/courses', 'Explore courses'],
  ['#/academy/my-learning', 'My learning'],
  ['#/academy/assignments', 'Assignments'],
  ['#/academy/exams', 'Examinations'],
  ['#/academy/certificates', 'My certificates']
];
function subnav(active) {
  return el('div.subnav', {}, TABS.map(([href, label]) =>
    el('a', { href, class: `subnav-pill${active === href ? ' active' : ''}`, text: label, 'aria-current': active === href ? 'page' : null })));
}

const reload = () => window.dispatchEvent(new HashChangeEvent('hashchange'));

/** Disables a button while its action runs, so a double click sends once. */
async function busy(btn, fn) {
  if (btn.disabled) return;
  btn.disabled = true;
  btn.classList.add('busy');
  try { return await fn(); }
  finally { btn.disabled = false; btn.classList.remove('busy'); }
}

/* ------------------------------------------------------------ course card */
function courseCard(c, { compact = false } = {}) {
  const e = c.enrollment;
  const href = `#/academy/courses/${c.id}`;
  const tech = c.tech_stack || [];
  const joined = e && e.status !== 'dropped';
  // Not enrolled yet: enrol straight from the card, then open the course.
  const enrolNow = !joined && c.open_enrollment ? el('button.btn.btn-sm.btn-primary', {
    type: 'button', text: e?.status === 'dropped' ? 'Enrol again' : 'Enrol now',
    onclick: (ev) => busy(ev.currentTarget, async () => {
      try { const r = await api.post(`/academy/courses/${c.id}/enroll`); toast(r.message); navigate(`/academy/courses/${c.id}`); }
      catch (err) { toast(err.message, 'error'); }
    })
  }) : null;
  return el(`article.card.ac-course.accent-${c.accent || 'blue'}`, {},
    el('div.ac-course-band', { 'aria-hidden': 'true' },
      el('div.ac-course-band-top', {},
        el('span.ac-course-code.mono', { text: c.code }),
        e?.status === 'completed' ? el('span.ac-course-done', {}, icon('check-circle'), 'Completed') : null),
      tech.length ? techStackBadge(tech) : icon(c.category === 'Programming' ? 'code' : 'book')),
    el('div.ac-course-body', {},
      c.category ? el('div.eyebrow.ac-course-cat', { text: c.category }) : null,
      el('h3', {}, el('a', { href, text: c.title })),
      c.subtitle ? el(`p.small.muted${compact ? '.clamp-2' : '.clamp-3'}`, { text: c.subtitle }) : null,
      el('div.row.wrap', { style: { gap: '6px' } }, levelBadge(c.level), e && e.status !== 'completed' ? acBadge(e.status) : null, e?.source === 'assigned' ? acBadge('assigned') : null),
      el('div.meta-row.small.muted', {},
        c.duration_hours ? el('span', {}, icon('clock'), `${c.duration_hours} hours`) : null,
        el('span', {}, icon('layers'), `${c.module_count} modules`),
        el('span', {}, icon('book'), `${c.lesson_count} lessons`),
        c.certificate_enabled ? el('span', {}, icon('award'), 'Certificate') : null
      ),
      tech.length && !compact ? techRow(tech, { limit: 4 }) : null,
      joined ? progressBar(e.progress_pct) : null
    ),
    el('div.ac-course-foot', {},
      el('span.tiny.muted', { text: c.learner_count ? `${c.learner_count} learner${c.learner_count === 1 ? '' : 's'}` : 'Be the first to enrol' }),
      el('div.row', { style: { gap: '6px' } },
        enrolNow ? el('a.btn.btn-sm.btn-ghost', { href, text: 'Details' }) : null,
        enrolNow || el('a.btn.btn-sm' + (e && e.status === 'active' ? '.btn-primary' : ''), { href, text: !e || e.status === 'dropped' ? 'View course →' : e.status === 'completed' ? 'Review →' : 'Continue →' }))
    )
  );
}

/* ==========================================================================
   Overview
   ========================================================================== */
export async function academyOverviewView() {
  const d = withCertificates(await api.get('/academy/overview'));
  const cont = d.continue;
  const live = d.learning.filter(l => l.status === 'active');
  const avgProgress = live.length ? Math.round(live.reduce((n, l) => n + l.progress_pct, 0) / live.length) : null;
  const done = d.learning.filter(l => l.status === 'completed');

  const continueCard = cont
    ? el('section.card.ac-continue.span-8', {},
      sectionHead('Continue learning', { hint: `${cont.code} · ${cont.level}` }),
      el('h3.ac-continue-title', {}, el('a', { href: `#/academy/courses/${cont.course_id}`, text: cont.title })),
      progressBar(cont.progress_pct),
      moduleRail(cont.modules),
      el('div.ac-next', {},
        el('span.link-ico', {}, icon(cont.next.quiz_id ? 'clipboard' : 'play')),
        el('div.grow', {},
          el('div.tiny.muted', { text: `Module ${cont.next.module_index}: ${cont.next.module_title}` }),
          el('b', { text: cont.next.quiz_id ? `Module quiz: ${cont.next.title}` : cont.next.title })),
        el('a.btn.btn-primary', {
          href: cont.next.quiz_id ? `#/academy/courses/${cont.course_id}` : `#/academy/learn/${cont.next.id}`,
          text: cont.next.review ? 'Review lessons →' : cont.next.quiz_id ? 'Go to the quiz →' : 'Resume →'
        }))
    )
    : done.length
      ? el('section.card.span-8', {},
        sectionHead('Every course finished'),
        emptyState('check-circle', `You have completed ${done.length === 1 ? 'your course' : `all ${done.length} of your courses`}`,
          d.stats.certificates ? 'Your certificates are ready to download and share.' : 'Request your certificate from the course page once you are ready.',
          el('a.btn.btn-primary', { href: d.stats.certificates ? '#/academy/certificates' : `#/academy/courses/${done[0].course_id}`, text: d.stats.certificates ? 'My certificates' : 'Open the course' })))
      : el('section.card.span-8', {},
        sectionHead('Start learning'),
        emptyState('book', 'No course in progress', 'Choose a course to begin. Your progress, quizzes and certificates will appear here.',
          el('a.btn.btn-primary', { href: '#/academy/courses', text: 'Explore courses' })));

  const deadlines = el('section.card.span-4', {},
    sectionHead('Coming up', { hint: 'Deadlines from your courses' }),
    d.deadlines.length
      ? el('div.stack-sm', {}, d.deadlines.map(x => linkRow({
        href: x.kind === 'assignment' ? '#/academy/assignments' : `#/academy/courses/${x.course_id}`,
        glyph: x.kind === 'assignment' ? 'file-check' : x.kind === 'exam' ? 'clipboard' : 'calendar-clock',
        title: x.title, sub: `${x.course} · due ${date(x.due_at)}`,
        value: x.status === 'revision_required' ? acBadge('revision_required') : null
      })))
      : el('p.small.muted', { text: 'Nothing due. Deadlines for assignments and assigned courses show here.' }));

  return el('div.page', {},
    pageHead({
      hero: true, eyebrow: 'MESKC Skill Academy', title: 'Learn, practise and get certified',
      lede: 'Structured courses from the college with video lessons, hands-on practice, assessments and a verifiable certificate.',
      actions: [el('a.btn.btn-primary', { href: '#/academy/courses', text: 'Explore courses' })]
    }),
    subnav('#/academy'),
    el('div.kpis', {},
      kpi({ glyph: 'book', label: 'Enrolled', value: d.stats.enrolled, detail: 'Courses you have joined', href: '#/academy/my-learning' }),
      kpi({ glyph: 'play', label: 'In progress', value: d.stats.in_progress, detail: 'Keep going', tone: 'teal', href: '#/academy/my-learning' }),
      kpi({ glyph: 'check-circle', label: 'Completed', value: d.stats.completed, detail: 'Every requirement met', tone: 'violet', href: '#/academy/my-learning?tab=completed' }),
      kpi({ glyph: 'award', label: 'Certificates', value: d.stats.certificates, detail: d.stats.pending_requests ? `${d.stats.pending_requests} awaiting approval` : 'Issued to you', tone: 'amber', href: '#/academy/certificates' }),
      kpi({ glyph: 'gauge', label: 'Average progress', value: avgProgress === null ? '—' : `${avgProgress}%`, detail: avgProgress === null ? 'No course in progress' : 'Across your active courses', bar: avgProgress ?? undefined, href: '#/academy/my-learning' })
    ),
    el('div.dash', {}, continueCard, deadlines),
    d.learning.length ? el('section.section', {},
      sectionHead('My courses', { action: el('a.small', { href: '#/academy/my-learning', text: 'All my learning →' }) }),
      el('div.grid.grid-2', {}, d.learning.slice(0, 4).map(l => learningCard(l)))
    ) : null,
    d.recommended.length ? el('section.section', {},
      sectionHead('Courses for you', { hint: 'Open for enrolment', action: el('a.small', { href: '#/academy/courses', text: 'All courses →' }) }),
      el('div.ac-course-grid', {}, d.recommended.map(c => courseCard(c, { compact: true })))
    ) : null,
    d.certificates.length ? el('section.section', {},
      sectionHead('My certificates', { action: el('a.small', { href: '#/academy/certificates', text: 'Open →' }) }),
      el('div.stack-sm', {}, d.certificates.slice(0, 3).map(c => linkRow({
        href: '#/academy/certificates', glyph: 'award', title: c.course_title,
        sub: `${c.certificate_code} · issued ${date(c.issue_date)}`, value: acBadge(c.status)
      })))
    ) : null
  );
}

/** Notes the issued certificate on each learning entry (servers that predate the field match by course title). */
function withCertificates(d) {
  for (const l of d.learning || []) {
    if (l.certificate_code === undefined) {
      l.certificate_code = (d.certificates || []).find(c => c.status === 'issued' && c.course_title === l.title)?.certificate_code || null;
    }
  }
  return d;
}

function learningCard(l) {
  return el(`article.card.ac-learning.accent-${l.accent || 'blue'}`, {},
    el('div.row.between.wrap', {},
      el('div', {}, el('div.eyebrow', { text: `${l.code} · ${l.level}` }), el('h3', {}, el('a', { href: `#/academy/courses/${l.course_id}`, text: l.title }))),
      el('div.row', { style: { gap: '6px' } }, acBadge(l.status), l.source === 'assigned' ? acBadge('assigned') : null)),
    progressBar(l.progress_pct),
    moduleRail(l.modules),
    el('div.row.between.wrap.small', {},
      el('span.muted', { text: `${l.modules_done} of ${l.modules_total} modules complete${l.due_date ? ` · complete by ${date(l.due_date)}` : ''}` }),
      l.next && !l.next.review
        ? el('a', { href: l.next.quiz_id ? `#/academy/courses/${l.course_id}` : `#/academy/learn/${l.next.id}`, text: l.next.quiz_id ? 'Take the module quiz →' : `Next: ${l.next.title} →` })
        : l.certificate_code
          ? el('a', { href: '#/academy/certificates', text: 'View certificate →' })
          : el('a', { href: `#/academy/courses/${l.course_id}`, text: l.eligible ? 'Request certificate →' : 'Open course →' }))
  );
}

/* ==========================================================================
   Catalogue
   ========================================================================== */
export async function academyCatalogView({ query }) {
  const q = query.q || '';
  const level = query.level || '';
  const category = query.category || '';
  const d = await api.get(`/academy/courses?${new URLSearchParams({ q, level, category })}`);
  const levels = d.filters?.levels?.length ? d.filters.levels : ['Beginner', 'Intermediate', 'Advanced', 'Beginner to Intermediate', 'Beginner to Advanced'];
  const search = input('q', { type: 'search', value: q, placeholder: 'Search courses, skills or tools', 'aria-label': 'Search courses' });
  const lvl = select('level', [['', 'All levels'], ...levels], level, { 'aria-label': 'Level' });
  const cat = select('category', [['', 'All categories'], ...(d.filters?.categories || [])], category, { 'aria-label': 'Category' });
  const apply = () => navigate(`/academy/courses?${new URLSearchParams({ q: search.value.trim(), level: lvl.value, category: cat.value })}`);
  search.addEventListener('keydown', (e) => { if (e.key === 'Enter') apply(); });
  lvl.addEventListener('change', apply);
  cat.addEventListener('change', apply);

  return el('div.page', {},
    pageHead({ eyebrow: 'MESKC Skill Academy', title: 'Explore courses', lede: 'Enrol in any open course. Courses assigned by the Academy office appear in My learning.' }),
    subnav('#/academy/courses'),
    el('div.filters', {}, search, lvl, cat, el('button.btn', { type: 'button', text: 'Search', onclick: apply })),
    d.courses.length
      ? el('div.ac-course-grid', {}, d.courses.map(c => courseCard(c)))
      : emptyState('search', q || level || category ? 'No course matches' : 'No courses yet', q || level || category ? 'Try another search, level or category.' : 'Courses published by the Academy office will appear here.')
  );
}

/* ==========================================================================
   Course page
   ========================================================================== */
export async function academyCourseView({ params }) {
  const d = await api.get(`/academy/courses/${params.id}`);
  const c = d.course;
  const e = c.enrollment;
  const enrolled = e && e.status !== 'dropped';
  const active = e && e.status === 'active';
  const state = d.state;

  const enrol = el('button.btn.btn-primary.btn-lg', {
    type: 'button', text: e?.status === 'dropped' ? 'Enrol again' : 'Enrol now',
    onclick: () => busy(enrol, async () => {
      try { const r = await api.post(`/academy/courses/${c.id}/enroll`); toast(r.message); reload(); }
      catch (err) { toast(err.message, 'error'); }
    })
  });
  const leave = active && e.source === 'self' ? el('button.btn.btn-ghost', {
    type: 'button', text: 'Leave course',
    onclick: () => confirmAction({
      title: 'Leave this course?', confirmLabel: 'Leave course', variant: 'danger',
      message: 'You can enrol again later and your progress so far is kept.',
      onConfirm: async () => {
        try { const r = await api.post(`/academy/courses/${c.id}/drop`); toast(r.message); navigate('/academy/my-learning'); }
        catch (err) { toast(err.message, 'error'); return false; }
      }
    })
  }) : null;

  const next = d.next;
  const resume = active && next ? el('a.btn.btn-primary.btn-lg', {
    href: next.quiz_id ? '#quiz-' + next.quiz_id : `#/academy/learn/${next.id}`,
    text: next.quiz_id ? 'Take the module quiz' : next.review ? 'Review lessons' : state.progress_pct > 0 ? 'Continue learning' : 'Start the first lesson',
    onclick: next.quiz_id ? (ev) => { ev.preventDefault(); document.getElementById(`quiz-${next.quiz_id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }); } : null
  }) : null;

  const head = el('section.card.ac-course-hero.accent-' + (c.accent || 'blue'), {},
    el('div.ac-course-hero-main', {},
      el('div.row.wrap', { style: { gap: '6px' } }, el('span.badge.badge-ink.mono', { text: c.code }), levelBadge(c.level), e ? acBadge(e.status) : null, e?.source === 'assigned' ? acBadge('assigned') : null),
      c.category ? el('div.eyebrow', { text: c.category }) : null,
      el('h1', { text: c.title }),
      c.subtitle ? el('p.ac-lede', { text: c.subtitle }) : null,
      el('div.meta-row.small', {},
        el('span', {}, icon('layers'), `${c.module_count} modules`),
        el('span', {}, icon('book'), `${c.lesson_count} lessons`),
        c.duration_hours ? el('span', {}, icon('clock'), `${c.duration_hours} hours`) : null,
        c.material_count ? el('span', {}, icon('file'), `${c.material_count} study material${c.material_count === 1 ? '' : 's'}`) : null,
        c.certificate_enabled ? el('span', {}, icon('award'), 'Certificate of completion') : null,
        el('span', {}, icon('users'), `${c.learner_count} learner${c.learner_count === 1 ? '' : 's'}`)),
      c.tech_stack?.length ? techRow(c.tech_stack) : null,
      el('div.row.wrap.ac-hero-actions', {}, enrolled ? resume : (c.open_enrollment ? enrol : el('span.notice.notice-info', { text: 'This course is open only to students assigned by the Academy office.' })), leave)
    ),
    enrolled && state ? el('div.ac-course-hero-side', {},
      scoreRing(state.progress_pct, { label: 'complete', size: 'lg' }),
      moduleRail(state.modules),
      el('div.small.muted.center', { text: e.due_date ? `Complete by ${date(e.due_date)}` : e.status === 'completed' ? `Completed ${date(e.completed_at)}` : `Enrolled ${date(e.enrolled_at)}` })
    ) : null
  );

  const courseFacts = [
    ['Category', c.category, 'grid'],
    ['Level', c.level, 'gauge'],
    ['Duration', c.duration_hours ? `${c.duration_hours} hours` : '', 'clock'],
    ['Course type', c.course_type, 'briefcase'],
    ['Delivery mode', c.delivery_mode, 'globe'],
    ['Certificate', c.certificate_enabled ? (c.auto_issue_certificate ? 'Yes, issued automatically on completion' : 'Yes, on approval') : 'No', 'award']
  ].filter(([, v]) => v);
  const about = el('section.card', {},
    sectionHead('About this course'),
    el('dl.ac-course-facts', {}, courseFacts.map(([k, v, g]) => el('div', {}, el('dt', {}, icon(g), k), el('dd', { text: v })))),
    c.target_audience ? el('p.ac-audience.small', {}, icon('users'), el('span', {}, el('b', { text: 'Who it is for: ' }), c.target_audience)) : null,
    markdown(c.description),
    c.outcomes.length ? el('div', {}, el('h4', { text: 'You will be able to' }), el('ul.ac-checklist', {}, c.outcomes.map(o => el('li', {}, icon('check-circle'), el('span', { text: o }))))) : null,
    c.prerequisites ? el('p.small.muted', {}, el('b', { text: 'Before you start: ' }), c.prerequisites) : null
  );

  const plannedHours = d.modules.reduce((n, m) => n + (Number(m.duration_hours) || 0), 0);
  const modules = el('section.section', {},
    sectionHead('Course content', { hint: `${d.modules.length} modules${plannedHours ? ` · ${hoursLabel(plannedHours)}` : ''}. ${c.sequential_modules ? 'Modules unlock in order: finish the lessons and pass the quiz to open the next one.' : 'Take the modules in any order.'}` }),
    el('div.stack', {}, d.modules.map((m, i) => moduleCard(m, i, { enrolled, active, courseId: c.id })))
  );

  const side = el('div.stack', {},
    enrolled && state ? progressSummary(state, e) : null,
    enrolled && state ? el('section.card', {},
      sectionHead('Certificate requirements', { hint: 'Checked by the server, never by your browser' }),
      completionLedger(state.checks, { completed: state.completed })) : requirementsCard(c),
    enrolled ? certificatePanel(d) : null,
    c.exam ? examPanel(c, state, { active }) : null
  );

  return el('div.page', {},
    el('a.small.ac-back', { href: '#/academy/courses' }, icon('arrow-left'), 'All courses'),
    head,
    el('div.grid.grid-side.ac-course-layout', {},
      el('div.stack-lg', {}, enrolled ? null : about, modules, c.project_brief.title ? projectPanel(c, d.project, state, { active }) : null, enrolled ? about : null),
      side
    )
  );
}

/** Completed and pending modules, and whether the whole course is complete — all decided by the server. */
function progressSummary(state, e) {
  const done = state.modules.filter(m => m.complete);
  const pending = state.modules.filter(m => !m.complete);
  const finished = !!state.completed || e.status === 'completed';
  const lessonsDone = state.modules.reduce((n, m) => n + (m.lessons_done || 0), 0);
  const lessonsTotal = state.modules.reduce((n, m) => n + (m.lessons_total || 0), 0);
  const row = (m) => el('li', { class: `ac-mod-${m.status}` },
    el(`span.ac-module-num.sm.${m.status}`, { text: m.status === 'completed' ? '' : String(m.index) }, m.status === 'completed' ? icon('check') : null),
    el('span.grow', { text: m.title }),
    m.status === 'locked' ? icon('lock') : el('span.tiny.muted', { text: m.status === 'completed' ? 'Done' : `${m.lessons_done}/${m.lessons_total}` }));
  return el('section.card.ac-progress-card', {},
    sectionHead('Your progress'),
    el(`div.ac-complete-flag${finished ? '.is-done' : ''}`, {},
      icon(finished ? 'check-circle' : 'gauge'),
      el('div', {},
        el('b', { text: finished ? 'Course completed' : `${Math.round(state.progress_pct)}% complete` }),
        el('div.tiny.muted', { text: finished ? `Completed ${date(e.completed_at)}` : `${done.length} of ${state.modules.length} modules · ${lessonsDone} of ${lessonsTotal} lessons` }))),
    progressBar(state.progress_pct),
    done.length ? el('div', {}, el('div.tiny.eyebrow', { text: `Completed modules (${done.length})` }), el('ul.ac-mod-list', {}, done.map(row))) : null,
    pending.length ? el('div', {}, el('div.tiny.eyebrow', { text: `Pending modules (${pending.length})` }), el('ul.ac-mod-list', {}, pending.map(row))) : null);
}

function requirementsCard(c) {
  const r = c.requirements;
  const rows = [
    r.modules && 'Complete every mandatory module',
    r.quizzes && 'Pass each module quiz',
    r.assignments && 'Have every assignment approved',
    r.project && 'Have the final project approved',
    r.final_exam && `Score at least ${r.final_exam_pass_pct}% in the final examination`
  ].filter(Boolean);
  return el('section.card', {},
    sectionHead('To earn the certificate'),
    el('ul.ac-checklist', {}, rows.map(t => el('li', {}, icon('check'), el('span', { text: t }))))
  );
}

function moduleCard(m, i, { enrolled, active, courseId }) {
  const st = m.state;
  const locked = !!st?.locked;
  const lessonRow = (l) => {
    const done = l.progress === 'completed';
    const label = el('span.grow', {}, el('span.ac-lesson-title', { text: l.title }), el('span.tiny.muted', { text: ` · ${LESSON_LABEL[l.lesson_type]} · ${l.duration_minutes} min` }));
    const ico = el(`span.ac-lesson-ico.${done ? 'done' : l.progress ? 'seen' : ''}`, {}, icon(done ? 'check' : LESSON_ICON[l.lesson_type]));
    return enrolled && !locked
      ? el('a.ac-lesson-row', { href: `#/academy/learn/${l.id}` }, ico, label, done ? el('span.tiny.ok', { text: 'Done' }) : icon('chevron-right'))
      : el('div.ac-lesson-row.locked', {}, ico, label, enrolled ? icon('lock') : null);
  };

  let quizRow = null;
  if (m.quiz) {
    const q = st?.quiz;
    let action = null;
    if (enrolled && active && q) {
      if (q.in_progress_id) action = el('a.btn.btn-sm.btn-primary', { href: `#/academy/attempt/quiz/${q.in_progress_id}`, text: 'Resume quiz' });
      else if (q.passed) action = el('span.badge.badge-green', { text: `Passed · ${pct(q.best_pct)}` });
      else if (q.can_start) {
        const b = el('button.btn.btn-sm.btn-primary', {
          type: 'button', text: q.used ? 'Try again' : 'Start quiz',
          onclick: () => startAttempt('quiz', m.quiz.id, b, m.quiz)
        });
        action = b;
      } else if (q.remaining <= 0) action = el('span.badge.badge-clay', { text: 'No attempts left' });
      else action = el('span.tiny.muted', { text: locked ? 'Module locked' : 'Finish the lessons first' });
    } else if (q?.passed) action = el('span.badge.badge-green', { text: `Passed · ${pct(q.best_pct)}` });
    quizRow = el('div.ac-quiz-row', { id: `quiz-${m.quiz.id}` },
      el('span.ac-lesson-ico.quiz', {}, icon('clipboard')),
      el('div.grow', {},
        el('b', { text: m.quiz.title }),
        el('div.tiny.muted', { text: `${m.quiz.question_count} questions · ${m.quiz.time_limit_minutes} min · pass ${m.quiz.pass_pct}% · ${q ? `${q.used} of ${q.allowed} attempts used` : `${m.quiz.max_attempts} attempts`}${q?.best_pct !== null && q?.best_pct !== undefined && !q.passed ? ` · best ${pct(q.best_pct)}` : ''}` })),
      action);
  }

  const assignRows = m.assignments.map(a => {
    const s = st?.assignments.find(x => x.id === a.id);
    return el('a.ac-quiz-row', { href: '#/academy/assignments' },
      el('span.ac-lesson-ico.task', {}, icon('file-check')),
      el('div.grow', {}, el('b', { text: a.title }), el('div.tiny.muted', { text: `${SUBMISSION_TYPE[a.submission_type]} · ${a.max_marks} marks${s?.due_at ? ` · due ${date(s.due_at)}` : ''}` })),
      s ? acBadge(s.status) : null);
  });

  const progress = st ? `${st.lessons_done}/${st.lessons_total} lessons` : `${m.lessons.length} lessons`;
  const details = el(`details.card.ac-module${locked ? '.is-locked' : ''}`, { open: enrolled ? (st && !locked && st.status !== 'completed') || null : i === 0 || null },
    el('summary.ac-module-head', {},
      el(`span.ac-module-num.${st?.status || ''}`, { text: st?.status === 'completed' ? '' : String(i + 1) }, st?.status === 'completed' ? icon('check') : null),
      el('div.grow', {},
        el('div.tiny.muted', { text: `Module ${i + 1}${m.duration_hours ? ` · ${hoursLabel(m.duration_hours)}` : ''}${m.is_mandatory ? '' : ' · optional'}` }),
        el('h3', { text: m.title })),
      el('div.ac-module-meta', {}, st ? acBadge(st.status) : null, el('span.tiny.muted', { text: progress })),
      icon('chevron-down')),
    el('div.ac-module-body', {},
      m.summary ? el('p.small.muted', { text: m.summary }) : null,
      m.objectives.length ? el('div.ac-objectives', {}, el('div.tiny.eyebrow', { text: 'Learning objectives' }), el('ul', {}, m.objectives.map(o => el('li', { text: o })))) : null,
      el('div.ac-lessons', {}, m.lessons.map(lessonRow)),
      materialsList(m.materials, { lockedText: enrolled ? 'Unlocks with the module' : 'Enrol to open' }),
      quizRow,
      assignRows
    )
  );
  return details;
}

async function startAttempt(kind, refId, btn, info) {
  const go = () => busy(btn, async () => {
    try {
      const r = await api.post(`/academy/${kind === 'quiz' ? 'quizzes' : 'exams'}/${refId}/start`);
      navigate(`/academy/attempt/${kind}/${r.attempt_id}`);
    } catch (err) { toast(err.message, 'error'); }
  });
  confirmAction({
    title: kind === 'quiz' ? `Start "${info.title}"?` : 'Start the final examination?',
    confirmLabel: 'Start now',
    message: `${[info.question_count ? `${info.question_count} questions` : '', info.time_limit_minutes ? `${info.time_limit_minutes} minutes` : ''].filter(Boolean).join(', ') || 'This assessment is timed'}. The timer keeps running if you leave the page, and the attempt is submitted automatically when time runs out. This uses one of your attempts.`,
    onConfirm: go
  });
}

function examPanel(c, state, { active }) {
  const x = state?.exam;
  const ex = c.exam;
  let action = null;
  if (x && active) {
    if (x.in_progress_id) action = el('a.btn.btn-primary.btn-block', { href: `#/academy/attempt/exam/${x.in_progress_id}`, text: 'Resume examination' });
    else if (x.passed) action = el('div.notice.notice-info', { text: `Passed with ${pct(x.best_pct)}.` });
    else if (x.can_start) {
      const b = el('button.btn.btn-primary.btn-block', { type: 'button', text: x.used ? 'Take another attempt' : 'Start the final examination', onclick: () => startAttempt('exam', ex.id, b, { ...ex, question_count: x.question_count }) });
      action = b;
    } else action = el('p.small.muted', { text: x.blocked_reason });
  }
  return el('section.card', {},
    sectionHead('Final examination', { hint: ex.title }),
    facts([
      ['Questions', x?.question_count ?? '—'],
      ['Time limit', `${ex.time_limit_minutes} min`],
      ['Pass mark', `${ex.pass_pct}%`],
      ['Attempts', x ? `${x.used} of ${x.allowed} used` : ex.max_attempts],
      ...(x && x.best_pct !== null ? [['Best score', pct(x.best_pct)]] : []),
      ...(ex.available_from || ex.available_until ? [['Window', `${ex.available_from ? dateTime(ex.available_from) : 'now'} – ${ex.available_until ? dateTime(ex.available_until) : 'open'}`]] : [])
    ]),
    ex.instructions ? el('p.small.muted', { text: ex.instructions }) : null,
    action
  );
}

function certificatePanel(d) {
  const c = d.course;
  const s = d.state;
  if (!c.certificate_enabled) return null;
  const cert = d.certificate;
  const req = d.request;
  let body;
  if (cert && cert.status === 'issued') {
    body = el('div.stack-sm', {},
      el('div.ac-cert-mini', {}, icon('award'), el('div', {}, el('b', { text: cert.is_demo ? 'Demonstration certificate issued' : 'Certificate issued' }), el('div.mono.tiny', { text: cert.certificate_code }), el('div.tiny.muted', { text: `Issued ${date(cert.issue_date)}` }))),
      el('div.row.wrap', { style: { gap: '8px' } },
        el('button.btn.btn-primary', { type: 'button', onclick: () => openCertificate({ ...cert, course_title: c.title }) }, icon('eye'), 'Preview'),
        el('a.btn', { href: '#/academy/certificates', text: 'My certificates' })));
  } else if (req && req.status === 'pending') {
    const w = el('button.btn.btn-ghost.btn-sm', {
      type: 'button', text: 'Withdraw request',
      onclick: () => busy(w, async () => {
        try { const r = await api.post(`/academy/certificate-requests/${req.id}/cancel`); toast(r.message); reload(); }
        catch (err) { toast(err.message, 'error'); }
      })
    });
    body = el('div.stack-sm', {}, el('div.notice.notice-info', { text: `Requested ${relative(req.requested_at)}. The Academy office is reviewing it; you will be notified.` }), w);
  } else {
    const rejected = req && req.status === 'rejected' ? el('div.notice.notice-warn', {}, el('b', { text: 'Your last request was not approved. ' }), req.officer_feedback || '') : null;
    if (cert && cert.status === 'revoked') body = el('div.notice.notice-error', { text: 'Your certificate for this course was revoked. Contact the Academy office.' });
    else if (s?.eligible && c.auto_issue_certificate) {
      const b = el('button.btn.btn-primary.btn-block', {
        type: 'button', text: '🏆 Issue my certificate',
        onclick: () => busy(b, async () => {
          try { const r = await api.post(`/academy/courses/${c.id}/certificate-request`, {}); toast(r.message); reload(); }
          catch (err) { toast(err.message, 'error'); }
        })
      });
      body = el('div.stack-sm', {}, el('p.small', { text: 'You have met every requirement. This course issues its certificate automatically, with no request to wait for.' }), b);
    } else if (s?.eligible) {
      const note = textarea('note', { rows: 2, maxlength: 500, placeholder: 'Optional note for the Academy office' });
      const b = el('button.btn.btn-primary.btn-block', {
        type: 'button', text: '🏆 Request my certificate',
        onclick: () => busy(b, async () => {
          try { const r = await api.post(`/academy/courses/${c.id}/certificate-request`, { note: note.value }); toast(r.message); reload(); }
          catch (err) { toast(err.message, 'error'); }
        })
      });
      body = el('div.stack-sm', {}, rejected, el('p.small', { text: 'You have met every requirement. Request your certificate; an officer reviews and approves it.' }), note, b);
    } else {
      body = el('div.stack-sm', {}, rejected, el('p.small.muted', { text: c.auto_issue_certificate
        ? 'Meet every requirement above and your certificate is issued automatically.'
        : 'Meet every requirement above and you can request your certificate here.' }));
    }
  }
  return el('section.card.ac-cert-panel', {}, sectionHead('Certificate'), body);
}

function projectPanel(c, project, state, { active }) {
  const brief = c.project_brief;
  const status = project?.status;
  const canEdit = active && status !== 'approved';
  const allowed = !!state?.all_learning_done || !!project;
  const open = async () => {
    let showcase = [];
    try { showcase = (await api.get('/projects/mine')).projects || []; } catch (_) { /* optional */ }
    const f = el('div.stack', {},
      field('Project title', input('title', { value: project?.title || brief.title, maxlength: 150, required: true })),
      field('What it does and how you built it', textarea('summary', { rows: 5, maxlength: 5000, value: project?.summary || '' }), 'At least 40 characters. Mention the features, how data is stored and how you tested it.'),
      field('Source code link', input('repo_url', { type: 'url', value: project?.repo_url || '', placeholder: 'https://github.com/…', required: true })),
      field('Demo or video link (optional)', input('demo_url', { type: 'url', value: project?.demo_url || '' })),
      field('Technologies', input('technologies', { value: project?.technologies || '', placeholder: 'For example: Python, React, SQL', maxlength: 300 })),
      showcase.length ? field('Link a Project Showcase entry (optional)', select('showcase_project_id', [['', 'None'], ...showcase.map(p => [p.id, p.title])], project?.showcase_project_id || ''), 'Recruiters see showcase projects according to your profile privacy settings.') : el('p.tiny.muted', {}, 'Tip: add this project to your ', el('a', { href: '#/projects/new', text: 'Project Showcase' }), ' so recruiters can see it.')
    );
    modal({
      title: project ? 'Update your final project' : 'Submit your final project', width: '640px', body: f,
      actions: [{ label: 'Cancel' }, {
        label: 'Submit for review', variant: 'primary', onClick: async () => {
          const body = Object.fromEntries([...f.querySelectorAll('[name]')].map(n => [n.name, n.value]));
          try { const r = await api.post(`/academy/courses/${c.id}/project`, body); toast(r.message); reload(); }
          catch (err) { toast(err.message, 'error'); return false; }
        }
      }]
    });
  };
  return el('section.card', {},
    sectionHead('Final practical project', { hint: brief.title, action: project ? acBadge(status) : null }),
    markdown(brief.brief),
    brief.requirements.length ? el('div', {}, el('h4', { text: 'Requirements' }), el('ol.ac-reqs', {}, brief.requirements.map(r => el('li', { text: r })))) : null,
    el('p.tiny.muted', { text: `Marked out of ${brief.max_marks}; ${brief.pass_marks} needed to pass.` }),
    project ? el('div.ac-submission', {},
      facts([['Submitted', `${dateTime(project.submitted_at)} (version ${project.version})`], ['Source', project.repo_url], ...(project.marks !== null ? [['Marks', `${project.marks} / ${brief.max_marks}`]] : [])]),
      project.reviews.map(r => el(`div.notice.${r.decision === 'approved' ? 'notice-info' : 'notice-warn'}`, {},
        el('b', { text: `${r.decision === 'approved' ? 'Approved' : r.decision === 'revision_required' ? 'Revision needed' : 'Not accepted'} · ${relative(r.created_at)}${r.marks !== null ? ` · ${r.marks} marks` : ''}` }),
        r.feedback ? el('div', { text: r.feedback }) : null))
    ) : null,
    canEdit && allowed ? el('button.btn' + (project ? '' : '.btn-primary'), { type: 'button', text: project ? (status === 'submitted' ? 'Edit submission' : 'Submit a new version') : 'Submit your project', onclick: open })
      : active && !allowed ? el('p.small.muted', { text: 'The project opens once you finish every module and quiz.' }) : null
  );
}

/* ==========================================================================
   Learning player
   ========================================================================== */
export async function academyLessonView({ params }) {
  const d = await api.get(`/academy/lessons/${params.id}`);
  const L = d.lesson;
  let completed = d.progress?.status === 'completed';
  const opened = Date.now();

  const outline = el('nav.ac-outline.card', { 'aria-label': 'Course outline' },
    el('a.ac-outline-course', { href: `#/academy/courses/${d.course.id}` }, icon('arrow-left'), el('span', { text: d.course.title })),
    progressBar(d.progress_pct),
    d.outline.map(m => el('div.ac-outline-module', {},
      el('div.ac-outline-head', {}, el(`span.ac-module-num.sm.${m.status}`, { text: m.status === 'completed' ? '' : String(m.index) }, m.status === 'completed' ? icon('check') : null), el('b', { text: m.title }), m.locked ? icon('lock') : null),
      el('ol', {}, m.lessons.map(l => el('li', {},
        m.locked
          ? el('span.ac-outline-link.locked', {}, icon(LESSON_ICON[l.lesson_type]), el('span', { text: l.title }))
          : el(`a.ac-outline-link${l.id === L.id ? '.current' : ''}${l.status === 'completed' ? '.done' : ''}`, { href: `#/academy/learn/${l.id}`, 'aria-current': l.id === L.id ? 'page' : null },
            icon(l.status === 'completed' ? 'check-circle' : LESSON_ICON[l.lesson_type]), el('span', { text: l.title }))))),
      m.quiz ? el(`a.ac-outline-link.quiz${m.quiz.passed ? '.done' : ''}`, { href: `#/academy/courses/${d.course.id}` }, icon(m.quiz.passed ? 'check-circle' : 'clipboard'), el('span', { text: m.quiz.passed ? 'Quiz passed' : 'Module quiz' })) : null
    ))
  );

  let video = null;
  if (L.video) {
    video = L.video.kind === 'file'
      ? el('div.ac-video', {}, el('video', { src: L.video.embed, controls: true, preload: 'metadata' }))
      : el('div.ac-video', {}, el('iframe', {
        src: L.video.embed, title: L.title, loading: 'lazy', referrerpolicy: 'strict-origin-when-cross-origin',
        allow: 'accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen', allowfullscreen: ''
      }));
  }

  /* ---- practical activity ---- */
  let activity = null;
  let activityPassed = d.progress?.activity_passed === 1 || d.progress?.activity_passed === -1 || !L.activity;
  if (L.activity?.check === 'submit') activityPassed = !!d.progress?.activity_code;
  if (L.activity) {
    const A = L.activity;
    const out = el('pre.code-out', { text: 'Run your code to see its output here.' });
    const verdict = el('div');
    const stdin = textarea('stdin', { rows: 3, value: A.stdin || '', class: 'mono', 'aria-label': 'Program input' });
    const written = A.language === 'text'; // a worksheet to fill in, not a program
    const sheet = written ? textarea('worksheet', { rows: 22, maxlength: 20000, value: d.progress?.activity_code || A.starter_code || '', 'aria-label': 'Your worksheet' }) : null;
    const editor = written ? { el: el('div.field', {}, el('label', { text: 'Your worksheet' }), sheet), getCode: () => sheet.value } : createCodeEditor({
      languages: [A.language], initialLanguage: A.language,
      starterMap: { [A.language]: d.progress?.activity_code || A.starter_code || '' },
      runtimes: d.runtime === false ? { [A.language]: { available: false } } : {},
      onRun: () => run('run'), onSubmit: () => run(A.check === 'auto' ? 'check' : 'submit')
    });
    const runBtn = el('button.btn', { type: 'button', text: '▶ Run', onclick: () => run('run') });
    const checkBtn = el('button.btn.btn-primary', { type: 'button', text: A.check === 'auto' ? '✓ Check my answer' : '⬆ Submit my work', onclick: () => run(A.check === 'auto' ? 'check' : 'submit') });
    async function run(mode) {
      const btn = mode === 'run' ? runBtn : checkBtn;
      await busy(btn, async () => {
        out.textContent = mode === 'submit' ? 'Saving…' : 'Running…';
        out.classList.remove('err');
        try {
          const r = await api.post(`/academy/lessons/${L.id}/activity`, { mode, code: editor.getCode(), stdin: stdin.value });
          if (mode === 'submit') {
            out.textContent = r.message;
            if (written) verdict.replaceChildren(el('div.notice.notice-info', { text: r.message }));
            activityPassed = true;
            refreshComplete();
            return toast(r.message);
          }
          const text = [r.stdout, r.stderr].filter(Boolean).join('\n') || '(no output)';
          out.textContent = text;
          out.classList.toggle('err', !!r.stderr && r.status !== 'accepted');
          if (mode === 'check') {
            verdict.replaceChildren(el(`div.notice.${r.passed ? 'notice-info' : r.recorded_without_check ? 'notice-warn' : 'notice-error'}`, { text: r.message }));
            if (r.passed || r.recorded_without_check) { activityPassed = true; refreshComplete(); }
          }
        } catch (err) {
          out.textContent = err.message;
          out.classList.add('err');
          if (written) verdict.replaceChildren(el('div.notice.notice-error', { text: err.message }));
        }
      });
    }
    activity = el('section.card.ac-activity', {},
      sectionHead('Practical activity', { hint: A.check === 'auto' ? 'Your program is run on the server and its output compared with the expected output.' : written ? 'Fill in the worksheet and submit it for the record. You can change it and submit again.' : 'Write your solution and submit it for the record.', action: activityPassed && A.check === 'auto' ? el('span.badge.badge-green', { text: 'Passed' }) : null }),
      el('div.ac-prose', {}, multiline(A.instructions).length ? el('p', {}, ...multiline(A.instructions)) : null),
      d.runtime === false ? el('div.notice.notice-warn', { text: 'The code runner is not available on the server right now. Checking records your work without running it.' }) : null,
      editor.el,
      written ? null : el('div.grid.grid-2.ac-io', {},
        field('Input given to your program (Run uses this; Check uses the official input)', stdin),
        el('div.field', {}, el('label', { text: 'Output' }), out)),
      A.expected_output ? el('details.ac-expected', {}, el('summary', { text: 'Show the expected output' }), el('pre.code-mini', { text: A.expected_output })) : null,
      verdict,
      el('div.row.wrap', { style: { gap: '8px' } }, written ? null : runBtn, checkBtn)
    );
  }

  /* ---- completion ---- */
  const completeBtn = el('button.btn.btn-primary', { type: 'button' });
  const note = el('span.small.muted');
  let ticker = null;
  function refreshComplete() {
    if (completed) {
      completeBtn.disabled = true;
      completeBtn.className = 'btn btn-ghost';
      completeBtn.replaceChildren(icon('check-circle'), 'Completed');
      note.textContent = '';
      return;
    }
    const wait = Math.ceil(d.min_seconds - (Date.now() - opened) / 1000);
    if (!activityPassed) {
      completeBtn.disabled = true;
      completeBtn.textContent = 'Mark as complete';
      note.textContent = L.activity?.check === 'auto' ? 'Pass the practical check first.' : 'Submit your practical work first.';
    } else if (wait > 0 && !(d.progress?.first_viewed_at && Date.now() - Date.parse(d.progress.first_viewed_at.replace(' ', 'T') + 'Z') > d.min_seconds * 1000)) {
      completeBtn.disabled = true;
      completeBtn.textContent = 'Mark as complete';
      note.textContent = `Available in ${wait}s`;
      if (!ticker) ticker = setInterval(() => { if (!completeBtn.isConnected) clearInterval(ticker); else refreshComplete(); }, 1000);
    } else {
      completeBtn.disabled = false;
      completeBtn.textContent = 'Mark as complete';
      note.textContent = '';
      if (ticker) { clearInterval(ticker); ticker = null; }
    }
  }
  completeBtn.addEventListener('click', () => busy(completeBtn, async () => {
    try {
      const r = await api.post(`/academy/lessons/${L.id}/complete`);
      completed = true;
      toast(r.message);
      if (r.module?.lessons_complete && r.module.quiz?.can_start) {
        toast('Every lesson in this module is done. The module quiz is open.');
      }
      if (d.nav.next) navigate(`/academy/learn/${d.nav.next}`);
      else navigate(`/academy/courses/${d.course.id}`);
    } catch (err) { toast(err.message, 'error'); }
  }));
  refreshComplete();

  const main = el('article.ac-lesson', {},
    el('div.ac-lesson-crumbs.small.muted', {}, el('a', { href: `#/academy/courses/${d.course.id}`, text: d.course.code }), ' / ', L.module_title),
    el('div.row.between.wrap', {},
      el('h1', { text: L.title }),
      el('div.row', { style: { gap: '6px' } }, el('span.badge.badge-ink', {}, icon(LESSON_ICON[L.lesson_type]), LESSON_LABEL[L.lesson_type]), el('span.badge', { text: `${L.duration_minutes} min` }))),
    L.summary ? el('p.ac-lede', { text: L.summary }) : null,
    video,
    L.content ? el('section.card', {}, markdown(L.content)) : null,
    L.code_example ? el('section', {}, el('h2.ac-h2', { text: 'Code example' }), codeBlock(L.code_example, L.code_language)) : null,
    activity,
    d.materials?.length ? el('section.card', {}, sectionHead('Study materials for this module', { hint: L.module_title }), materialsList(d.materials)) : null,
    el('div.ac-lesson-foot.card', {},
      d.nav.prev ? el('a.btn.btn-ghost', { href: `#/academy/learn/${d.nav.prev}`, text: '← Previous' }) : el('span'),
      el('div.row.wrap', { style: { gap: '10px', justifyContent: 'center' } }, completeBtn, note),
      d.nav.next ? el('a.btn.btn-ghost', { href: `#/academy/learn/${d.nav.next}`, text: 'Next →' }) : el('a.btn.btn-ghost', { href: `#/academy/courses/${d.course.id}`, text: 'Course page →' })
    )
  );

  return el('div.page.ac-learn-page', {}, el('div.ac-learn', {}, outline, main));
}

/* ==========================================================================
   Quiz and final examination runner
   ========================================================================== */
export async function academyAttemptView({ params }) {
  const kind = params.kind === 'exam' ? 'exam' : 'quiz';
  const d = await api.get(`/academy/attempts/${kind}/${params.id}`);
  if (d.finished) return resultPage(d.result);

  const { attempt, questions } = d;
  const answers = { ...d.answers };
  let idx = 0;
  let remaining = attempt.remaining_seconds;
  let submitting = false;
  let dirty = false;

  const timer = el('span.timer-pill.mono', { role: 'timer', 'aria-label': 'Time left', text: clock(remaining) });
  const saveNote = el('span.tiny.muted', { text: 'Answers are saved as you go' });
  const palette = el('div.q-palette');
  const host = el('div');

  async function save() {
    if (!dirty) return;
    dirty = false;
    saveNote.textContent = 'Saving…';
    try { await api.put(`/academy/attempts/${kind}/${attempt.id}/answers`, { answers }); saveNote.textContent = 'Saved'; }
    catch (err) { saveNote.textContent = err.unanswered ? 'Not saved yet. Sent again by itself.' : err.message; dirty = true; }
  }
  const saver = setInterval(() => { if (!timer.isConnected) clearInterval(saver); else save(); }, 4000);
  const tick = setInterval(() => {
    if (!timer.isConnected) { clearInterval(tick); return; }
    remaining = Math.max(0, remaining - 1);
    timer.textContent = clock(remaining);
    timer.classList.toggle('urgent', remaining <= 60);
    if (remaining <= 0) { clearInterval(tick); submit(true); }
  }, 1000);

  async function submit(auto = false) {
    if (submitting || !timer.isConnected) return;
    submitting = true;
    try {
      const r = await api.post(`/academy/attempts/${kind}/${attempt.id}/submit`, { answers });
      clearInterval(tick); clearInterval(saver);
      if (auto) toast('Time is up. Your answers were submitted.');
      host.closest('.page')?.replaceWith(resultPage(r.result));
      window.scrollTo(0, 0);
    } catch (err) {
      submitting = false;
      if (auto && err.unanswered) {
        saveNote.textContent = 'Time is up. Not submitted yet: this is sent again by itself. Keep this page open.';
        tryLater(err, () => submit(true));
      } else toast(err.message, 'error');
    }
  }
  function confirmSubmit() {
    const open = questions.filter(q => answers[q.id] === undefined).length;
    confirmAction({
      title: kind === 'exam' ? 'Submit the examination?' : 'Submit the quiz?', confirmLabel: 'Submit',
      message: open ? `${open} question${open === 1 ? ' is' : 's are'} unanswered and will score zero. You cannot change answers after submitting.` : 'You cannot change your answers after submitting.',
      onConfirm: () => submit(false)
    });
  }

  function renderPalette() {
    palette.replaceChildren(...questions.map((q, i) => el('button', {
      type: 'button', class: `q-num${i === idx ? ' current' : ''}${answers[q.id] !== undefined ? ' answered' : ''}`,
      text: String(i + 1), 'aria-label': `Question ${i + 1}${answers[q.id] !== undefined ? ', answered' : ''}`,
      'aria-current': i === idx ? 'true' : null, onclick: () => { idx = i; render(); palette.children[i].focus(); }
    })));
  }
  /* After Next or Previous the reader starts at the new question, not at the top of the page. */
  const toQuestion = () => host.querySelector('.ac-q-text')?.focus({ preventScroll: true });
  function render() {
    const q = questions[idx];
    host.replaceChildren(el('div.card.ac-question', {},
      el('div.row.between.wrap', { style: { marginBottom: '10px' } },
        el('span.badge.badge-ink', { text: `Question ${idx + 1} of ${questions.length}` }),
        el('span.badge', { text: `${q.marks} mark${q.marks === 1 ? '' : 's'}` })),
      el('div.ac-q-text', { tabindex: '-1' }, ...multiline(q.question_text)),
      q.code_snippet ? codeBlock(q.code_snippet) : null,
      el('div.stack-sm', { role: 'radiogroup', 'aria-label': `Answers for question ${idx + 1}` }, q.options.map((o, oi) => {
        const on = answers[q.id] === oi;
        return el('label', { class: `option-card${on ? ' selected' : ''}` },
          el('input', { type: 'radio', name: `q_${q.id}`, checked: on, onchange: () => { answers[q.id] = oi; dirty = true; render(); host.querySelector('input:checked')?.focus({ preventScroll: true }); } }),
          el('span.opt-key.mono', { text: String.fromCharCode(65 + oi) }),
          el('span.grow', {}, ...inline(o)));
      })),
      el('div.row.between', { style: { marginTop: '16px' } },
        el('button.btn.btn-ghost', { type: 'button', text: '← Previous', disabled: idx === 0, onclick: () => { idx--; render(); toQuestion(); } }),
        idx < questions.length - 1
          ? el('button.btn', { type: 'button', text: 'Next →', onclick: () => { idx++; render(); toQuestion(); } })
          : el('button.btn.btn-primary', { type: 'button', text: 'Review and submit', onclick: confirmSubmit }))
    ));
    renderPalette();
  }
  render();
  const leave = (e) => { if (!submitting && timer.isConnected) { save(); e.preventDefault(); } };
  window.addEventListener('beforeunload', leave);

  return el('div.page', {},
    el('div.ac-runner-head.card', {},
      el('div.grow', {},
        el('div.eyebrow', { text: `${attempt.course.title} · ${kind === 'exam' ? 'Final examination' : 'Module quiz'} · attempt ${attempt.attempt_no}` }),
        el('h1', { text: attempt.title })),
      timer),
    el('div.grid.grid-side.ac-runner', {},
      host,
      el('aside.stack', {},
        el('section.card', {},
          sectionHead('Questions'),
          palette,
          el('p.tiny.muted', { style: { marginTop: '10px' }, text: `Pass mark ${attempt.pass_pct}%` }),
          saveNote),
        attempt.instructions ? el('section.card', {}, sectionHead('Instructions'), el('p.small.muted', { text: attempt.instructions })) : null,
        el('button.btn.btn-primary.btn-block', { type: 'button', text: 'Submit answers', onclick: confirmSubmit })))
  );
}

function resultPage(r) {
  const exam = r.kind === 'exam';
  const verdict = r.passed ? (exam ? 'You passed the final examination' : 'Quiz passed') : r.status === 'expired' ? 'Time ran out' : 'Not passed this time';
  const back = `#/academy/courses/${r.course_id}`;
  return el('div.page', {},
    el('section.card.ac-result', {},
      scoreRing(r.percentage, { label: 'score', size: 'lg' }),
      el('div.grow', {},
        el('div.eyebrow', { text: `${exam ? 'Final examination' : 'Module quiz'} · attempt ${r.attempt_no}` }),
        el('h1', { text: r.title }),
        el(`p.ac-verdict.${r.passed ? 'ok' : 'no'}`, {}, icon(r.passed ? 'check-circle' : 'alert'), verdict),
        facts([
          ['Score', `${r.score} / ${r.max_score} (${pct(r.percentage)})`],
          ['Correct', `${r.correct_count} of ${r.question_count}`],
          ['Pass mark', `${r.pass_pct}%`],
          ['Best so far', pct(r.best_pct)],
          ['Attempts left', r.passed ? '—' : String(Math.max(0, r.remaining_attempts))]
        ]),
        el('div.row.wrap', { style: { gap: '8px', marginTop: '12px' } },
          el('a.btn.btn-primary', { href: back, text: 'Back to the course' }),
          !r.passed && r.remaining_attempts > 0 ? el('a.btn', { href: back, text: 'Revise and try again' }) : null,
          !r.passed && r.remaining_attempts <= 0 ? el('span.small.muted', { text: 'No attempts left. The Academy office can grant another attempt.' }) : null))
    ),
    exam ? el('p.small.muted', { text: 'Examination answers are not shown, so that the question pool stays fair for every student.' }) : null,
    r.review ? el('section.section', {},
      sectionHead('Review', { hint: r.answer_key_shown ? 'Correct answers and explanations' : 'Correct answers are shown once you pass or have no attempts left.' }),
      el('div.stack', {}, r.review.map((q, i) => el(`div.card.ac-review.${q.is_correct ? 'ok' : 'no'}`, {},
        el('div.row.between.wrap', {}, el('b', { text: `Question ${i + 1}` }), el(`span.badge.${q.is_correct ? 'badge-green' : 'badge-clay'}`, { text: q.is_correct ? 'Correct' : q.your_answer === null ? 'Not answered' : 'Incorrect' })),
        el('div.ac-q-text', { tabindex: '-1' }, ...multiline(q.question_text)),
        q.code_snippet ? codeBlock(q.code_snippet) : null,
        el('ol.ac-review-opts', { type: 'A' }, q.options.map((o, oi) => el('li', {
          class: [oi === q.your_answer ? 'mine' : '', oi === q.correct_answer ? 'right' : ''].filter(Boolean).join(' ')
        }, ...inline(o), oi === q.your_answer ? el('span.tiny.muted', { text: ' (your answer)' }) : null))),
        q.explanation ? el('p.small.ac-explain', {}, icon('lightbulb'), ...inline(q.explanation)) : null
      )))
    ) : null
  );
}

/* ==========================================================================
   My learning
   ========================================================================== */
export async function academyMyLearningView({ query }) {
  const d = withCertificates(await api.get('/academy/overview'));
  const tab = query.tab === 'completed' ? 'completed' : 'active';
  const rows = d.learning.filter(l => (tab === 'completed' ? l.status === 'completed' : l.status !== 'completed'));
  return el('div.page', {},
    pageHead({ eyebrow: 'MESKC Skill Academy', title: 'My learning', lede: 'Every course you are enrolled in, with module-by-module progress.' }),
    subnav('#/academy/my-learning'),
    el('div.seg', { role: 'group', 'aria-label': 'Which courses to show', style: { marginBottom: '16px' } },
      el('button', { type: 'button', class: tab === 'active' ? 'active' : '', 'aria-pressed': String(tab === 'active'), text: `In progress (${d.learning.filter(l => l.status !== 'completed').length})`, onclick: () => navigate('/academy/my-learning') }),
      el('button', { type: 'button', class: tab === 'completed' ? 'active' : '', 'aria-pressed': String(tab === 'completed'), text: `Completed (${d.stats.completed})`, onclick: () => navigate('/academy/my-learning?tab=completed') })),
    rows.length
      ? el('div.grid.grid-2', {}, rows.map(learningCard))
      : emptyState('book', tab === 'completed' ? 'No completed course yet' : 'No course in progress', tab === 'completed' ? 'Courses appear here once you meet every requirement.' : 'Enrol in a course to start learning.',
        el('a.btn.btn-primary', { href: '#/academy/courses', text: 'Explore courses' }))
  );
}

/* ==========================================================================
   Assignments
   ========================================================================== */
export async function academyAssignmentsView() {
  const d = await api.get('/academy/assignments');
  const byCourse = new Map();
  for (const a of d.assignments) {
    if (!byCourse.has(a.course_id)) byCourse.set(a.course_id, { title: a.course_title, items: [] });
    byCourse.get(a.course_id).items.push(a);
  }
  const counts = {
    open: d.assignments.filter(a => ['not_submitted', 'revision_required'].includes(a.status) && !a.locked).length,
    waiting: d.assignments.filter(a => a.status === 'submitted').length,
    approved: d.assignments.filter(a => a.status === 'approved').length
  };
  return el('div.page', {},
    pageHead({ eyebrow: 'MESKC Skill Academy', title: 'Assignments', lede: 'Submit your work and read the Academy office\'s feedback. Approved assignments count towards your certificate.' }),
    subnav('#/academy/assignments'),
    el('div.stat-strip.section', {},
      stat('To do', String(counts.open), 'Open and unlocked'),
      stat('Waiting for review', String(counts.waiting), 'With the Academy office'),
      stat('Approved', String(counts.approved), 'Counted towards your certificate')),
    byCourse.size
      ? [...byCourse.values()].map(g => el('section.section', {},
        sectionHead(g.title),
        el('div.stack', {}, g.items.map(assignmentCard))))
      : emptyState('file-check', 'No assignments yet', 'Assignments from the courses you join appear here.', el('a.btn.btn-primary', { href: '#/academy/courses', text: 'Explore courses' }))
  );
}

function assignmentCard(a) {
  const latest = a.submissions[0];
  const canSubmit = !a.locked && a.enrollment_status === 'active' && a.status !== 'approved'
    && (a.status === 'submitted' || a.submissions.length < a.max_submissions);
  const overdue = a.due_at && Date.parse(a.due_at.replace(' ', 'T')) < Date.now() && !['approved', 'submitted'].includes(a.status);
  const btn = canSubmit ? el('button.btn.btn-sm' + (a.status === 'submitted' ? '' : '.btn-primary'), {
    type: 'button', text: a.status === 'submitted' ? 'Edit submission' : a.status === 'not_submitted' ? 'Submit' : 'Resubmit',
    onclick: () => submitAssignment(a)
  }) : null;
  return el(`article.card.ac-assignment${a.locked ? '.is-locked' : ''}`, {},
    el('div.row.between.wrap', {},
      el('div.grow', {},
        el('div.tiny.muted', { text: a.module_title ? `Module: ${a.module_title}` : 'Course assignment' }),
        el('h3', { text: a.title })),
      el('div.row.wrap', { style: { gap: '6px' } }, a.locked ? acBadge('locked') : acBadge(a.status), overdue ? el('span.badge.badge-clay', { text: 'Overdue' }) : null, btn)),
    el('div.meta-row.small.muted', {},
      el('span', {}, icon('file'), SUBMISSION_TYPE[a.submission_type]),
      el('span', {}, icon('star'), `${a.max_marks} marks · pass ${a.pass_marks}`),
      a.due_at ? el('span', {}, icon('calendar-clock'), `Due ${date(a.due_at)}${a.allow_late ? '' : ' (no late work)'}`) : null,
      el('span', {}, icon('history'), `${a.submissions.length} of ${a.max_submissions} submissions`)),
    el('details.ac-details', {}, el('summary', { text: 'Instructions' }), markdown(a.instructions)),
    latest ? el('div.ac-submission', {},
      el('div.small', {}, el('b', { text: `Your latest submission (version ${latest.version})` }), el('span.muted', { text: ` · ${dateTime(latest.submitted_at)}${latest.is_late ? ' · late' : ''}${latest.marks !== null ? ` · ${latest.marks}/${a.max_marks} marks` : ''}` })),
      latest.reviews.map(r => el(`div.notice.${r.decision === 'approved' ? 'notice-info' : 'notice-warn'}`, {},
        el('b', { text: `${r.decision === 'approved' ? 'Approved' : r.decision === 'revision_required' ? 'Revision needed' : 'Not accepted'}${r.marks !== null ? ` · ${r.marks} marks` : ''} · ${relative(r.created_at)}` }),
        r.feedback ? el('div', { text: r.feedback }) : null)),
      a.submissions.length > 1 ? el('details.ac-details', {}, el('summary', { text: 'Earlier versions' }),
        a.submissions.slice(1).map(s => el('div.small', {}, `Version ${s.version} · ${dateTime(s.submitted_at)} · `, acBadge(s.status),
          s.reviews.map(r => el('div.tiny.muted', { text: r.feedback })))) ) : null
    ) : null,
    a.locked ? el('p.small.muted', { text: 'Unlocks when you reach this module.' }) : null
  );
}

function submitAssignment(a) {
  const latest = a.submissions[0];
  const keep = latest && latest.status === 'submitted' ? latest : (latest && latest.status === 'revision_required' ? latest : null);
  const parts = [];
  let editor = null;
  if (a.submission_type === 'code') {
    editor = createCodeEditor({ languages: ['python'], initialLanguage: 'python', starterMap: { python: keep?.code || '# Your solution\n' } });
    parts.push(el('div.field', {}, el('label', { text: 'Your code' }), editor.el));
  }
  if (a.submission_type === 'text' || a.submission_type === 'text_link') {
    parts.push(field(a.submission_type === 'text' ? 'Your answer' : 'Explanation', textarea('content_text', { rows: 7, maxlength: 10000, value: keep?.content_text || '' })));
  }
  if (a.submission_type === 'link' || a.submission_type === 'text_link') {
    parts.push(field('Link to your work', input('link_url', { type: 'url', value: keep?.link_url || '', placeholder: 'https://github.com/…' })));
  }
  if (a.submission_type === 'code') parts.push(field('Notes for the reviewer (optional)', textarea('content_text', { rows: 2, maxlength: 10000, value: keep?.content_text || '' })));
  const body = el('div.stack', {},
    el('p.small.muted', { text: a.status === 'submitted' ? 'This replaces the copy that is waiting for review.' : `This will be version ${a.submissions.length + 1} of ${a.max_submissions}.` }),
    ...parts);
  modal({
    title: a.title, width: '760px', body,
    actions: [{ label: 'Cancel' }, {
      label: 'Submit for review', variant: 'primary', onClick: async () => {
        const payload = Object.fromEntries([...body.querySelectorAll('[name]')].filter(n => n.name !== 'language').map(n => [n.name, n.value]));
        if (editor) payload.code = editor.getCode();
        try { const r = await api.post(`/academy/assignments/${a.id}/submit`, payload); toast(r.message + (r.is_late ? ' (submitted after the deadline)' : '')); reload(); }
        catch (err) { toast(err.message, 'error'); return false; }
      }
    }]
  });
}

/* ==========================================================================
   Examinations
   ========================================================================== */
export async function academyExamsView() {
  const d = await api.get('/academy/exams');
  const row = (x) => {
    let action;
    if (x.in_progress_id) action = el('a.btn.btn-sm.btn-primary', { href: `#/academy/attempt/${x.kind}/${x.in_progress_id}`, text: 'Resume' });
    else if (x.passed) action = el('span.badge.badge-green', { text: 'Passed' });
    else if (x.can_start) {
      const b = el('button.btn.btn-sm.btn-primary', { type: 'button', text: x.used ? 'Try again' : 'Start', onclick: () => startAttempt(x.kind, x.id, b, x) });
      action = b;
    } else action = el('span.tiny.muted', { text: x.blocked_reason || (x.remaining <= 0 ? 'No attempts left' : '') });
    return el('tr', {},
      el('td', {}, el('b', { text: x.title }), el('div.tiny.muted', { text: `${x.course_title} · ${x.module}` })),
      el('td', {}, el(`span.badge${x.kind === 'exam' ? '.badge-ink' : ''}`, { text: x.kind === 'exam' ? 'Final exam' : 'Quiz' })),
      el('td.mono', { text: `${x.pass_pct}%` }),
      el('td.mono', { text: pct(x.best_pct) }),
      el('td.mono', { text: `${x.used}/${x.allowed}` }),
      el('td', {}, action));
  };
  return el('div.page', {},
    pageHead({ eyebrow: 'MESKC Skill Academy', title: 'Examinations', lede: 'Module quizzes and final examinations across your courses, with every attempt you have made.' }),
    subnav('#/academy/exams'),
    d.items.length ? el('section.card', {},
      sectionHead('Assessments'),
      el('div.table-wrap', {}, el('table', {},
        el('thead', {}, el('tr', {}, ['Assessment', 'Type', 'Pass', 'Best', 'Attempts', ''].map(h => el('th', { text: h })))),
        el('tbody', {}, d.items.map(row))))
    ) : emptyState('clipboard', 'No assessments yet', 'Quizzes and examinations from your courses appear here.'),
    d.history.length ? el('section.card.section', {},
      sectionHead('Attempt history'),
      el('div.table-wrap', {}, el('table', {},
        el('thead', {}, el('tr', {}, ['Assessment', 'Attempt', 'Score', 'Result', 'Submitted', ''].map(h => el('th', { text: h })))),
        el('tbody', {}, d.history.map(h => el('tr', {},
          el('td', { text: h.title }),
          el('td.mono', { text: `#${h.attempt_no}` }),
          el('td.mono', { text: pct(h.percentage) }),
          el('td', {}, h.status === 'expired' && !h.passed ? acBadge('expired') : el(`span.badge.${h.passed ? 'badge-green' : 'badge-clay'}`, { text: h.passed ? 'Passed' : 'Not passed' })),
          el('td', { text: dateTime(h.submitted_at) }),
          el('td', {}, el('a.small', { href: `#/academy/attempt/${h.kind}/${h.id}`, text: 'Result →' }))))))))
      : null
  );
}

/* ==========================================================================
   Certificates
   ========================================================================== */
export async function academyCertificatesView() {
  const d = await api.get('/academy/certificates');
  const issued = d.certificates.filter(c => c.status === 'issued');
  const pending = d.requests.filter(r => r.status === 'pending');
  return el('div.page', {},
    pageHead({ eyebrow: 'MESKC Skill Academy', title: 'My certificates', lede: 'Preview, download and print your certificates, and share their verification link. Anyone can confirm a certificate with its ID or QR code.' }),
    subnav('#/academy/certificates'),
    d.certificates.length ? el('div.kpis.section', {},
      kpi({ glyph: 'award', label: 'Certificates earned', value: issued.length, detail: issued.length ? `Latest ${date(issued[0].issue_date)}` : 'None valid', tone: 'amber', show: '.ac-cert-grid' }),
      kpi({ glyph: 'clock', label: 'Waiting for approval', value: pending.length, detail: pending.length ? 'The Academy office reviews requests' : 'Nothing pending', show: ['Requests', '.ac-cert-grid'] }),
      kpi({ glyph: 'book', label: 'Ready to request', value: d.ready.length, detail: d.ready.length ? 'Completed, not yet requested' : 'Nothing waiting', href: d.ready[0] ? `#/academy/courses/${d.ready[0].course_id}` : '#/academy/my-learning' })) : null,
    d.ready.length ? el('div.notice.notice-info.section', {}, el('b', { text: 'Ready to request: ' }),
      d.ready.map((r, i) => el('span', {}, i ? ', ' : '', el('a', { href: `#/academy/courses/${r.course_id}`, text: r.title })))) : null,
    d.certificates.length
      ? el('div.ac-cert-grid.section', {}, d.certificates.map(certificateCard))
      : emptyState('award', 'No certificates yet', 'Complete a course and your certificate appears here once it is issued. Some courses issue it automatically; others after the Academy office approves your request.',
        el('a.btn.btn-primary', { href: '#/academy/my-learning', text: 'My learning' })),
    d.requests.length ? el('section.card.section', {},
      sectionHead('Requests', { hint: 'Every certificate request and its outcome' }),
      el('div.table-wrap', {}, el('table', {},
        el('thead', {}, el('tr', {}, ['Course', 'Requested', 'Status', 'Reviewed', 'Feedback'].map(h => el('th', { text: h })))),
        el('tbody', {}, d.requests.map(r => el('tr', {},
          el('td', {}, el('a', { href: `#/academy/courses/${r.course_id}`, text: r.course_title })),
          el('td', { text: dateTime(r.requested_at) }),
          el('td', {}, acBadge(r.status)),
          el('td', { text: r.reviewed_at ? dateTime(r.reviewed_at) : '—' }),
          el('td.small', { text: r.officer_feedback || '—' }))))))) : null
  );
}

function certificateCard(c) {
  const issued = c.status === 'issued';
  const paths = certificatePaths(c.certificate_code);
  const thumb = el('button.ac-cert-thumb', { type: 'button', 'aria-label': `Preview the certificate for ${c.course_title}`, onclick: () => openCertificate(c) },
    certificateImage(paths.svg, { alt: '' }),
    el('span.ac-cert-thumb-hint', {}, icon('eye'), 'Preview'));
  return el(`article.card.ac-cert-card.${issued ? 'issued' : 'revoked'}`, {},
    thumb,
    el('div.ac-cert-card-body', {},
      el('div.row.between.wrap', { style: { gap: '8px' } },
        el('span.eyebrow', { text: c.is_demo ? 'Certificate of completion · demonstration' : 'Certificate of completion' }),
        acBadge(c.status)),
      el('h3', { text: c.course_title }),
      el('div.small.muted', { text: [c.course_level, c.duration_hours ? `${c.duration_hours} learning hours` : null].filter(Boolean).join(' · ') }),
      c.is_demo ? el('div.notice.notice-warn', { text: 'Demonstration certificate: generated from test data for a college project presentation. It is not an earned credential.' }) : null,
      el('dl.ac-cert-facts', {},
        [['Certificate ID', c.certificate_code], ['Student ID', c.student_roll_no], ['Completed', c.completed_on ? date(c.completed_on) : null], ['Issued', date(c.issue_date)]]
          .filter(([, v]) => v).map(([k, v]) => el('div', {}, el('dt', { text: k }), el('dd', { class: k === 'Certificate ID' ? 'mono' : '', text: v })))),
      issued ? null : el('div.notice.notice-error', { text: `Revoked${c.revoked_at ? ` on ${date(c.revoked_at)}` : ''}${c.revoke_reason ? `: ${c.revoke_reason}` : ''}` }),
      certificateActions(c, { compact: true })));
}

/* ==========================================================================
   Public verification (no sign-in)
   ========================================================================== */
export async function academyVerifyView(code) {
  const box = el('div.ac-verify-result');
  const codeInput = input('code', { value: code || '', placeholder: 'MESKC-PY101-2026-XXXXXXXXXX', 'aria-label': 'Certificate ID', class: 'mono', autocomplete: 'off', spellcheck: 'false' });
  async function check(c) {
    const v = String(c || '').trim().toUpperCase();
    if (!v) { box.replaceChildren(); return; }
    box.replaceChildren(loading('Checking…'));
    if (location.pathname !== `/verify/${v}`) history.replaceState(null, '', `/verify/${encodeURIComponent(v)}`);
    let r;
    try {
      r = await api.get(`/${/^MEVT-/.test(v) ? 'events' : 'academy'}/verify/${encodeURIComponent(v)}`, { quiet: true, background: true });
    } catch (e) {
      // No answer says nothing about the certificate, so it is not called invalid.
      if (e.unanswered) {
        box.replaceChildren(failed(e, () => check(c)));
        if (e.kind === 'offline' || e.kind === 'network') onRestore(() => { if (box.isConnected && codeInput.value.trim().toUpperCase() === v) check(c); });
        return;
      }
      r = e.payload || { valid: false, error: e.message };
    }
    if (!r.certificate) {
      box.replaceChildren(el('div.ac-verify-card.bad', {}, el('div.ac-verify-mark', {}, icon('x')), el('div', {}, el('h2', { text: 'Not verified' }), el('p', { text: r.error || 'No certificate has this ID.' }))));
      return;
    }
    const x = r.certificate;
    const held = x.kind === 'event' && (x.starts_on === x.ends_on ? date(x.starts_on) : `${date(x.starts_on)} to ${date(x.ends_on)}`);
    const tone = !r.valid ? 'bad' : x.demo ? 'demo' : 'ok';
    const label = !r.valid ? 'Revoked' : x.demo ? 'Demonstration' : 'Valid';
    box.replaceChildren(el(`div.ac-verify-card.${tone}`, {},
      el('div.ac-verify-mark', {}, icon(r.valid && !x.demo ? 'check-circle' : 'alert')),
      el('div.grow', {},
        el('div.row.between.wrap', { style: { gap: '8px' } },
          el('h2', { text: !r.valid ? 'This certificate was revoked' : x.demo ? 'Demonstration certificate' : 'Valid certificate' }),
          el(`span.ac-verify-status.${tone}`, { text: label })),
        x.demo ? el('div.notice.notice-warn', { style: { margin: '6px 0 8px' }, text: 'Demonstration certificate: generated from test data for a college project presentation. It is not an earned credential.' }) : null,
        el('p.small', { text: r.valid ? `${x.demo ? 'Recorded' : 'Issued'} by ${x.issuer} through the ${x.programme}.` : `It is no longer valid${x.revoked_at ? ` (revoked ${date(x.revoked_at)})` : ''}. Do not accept it as proof of completion.` }),
        el('dl.ac-verify-facts', {}, [
          ['Certificate ID', x.certificate_code, 'mono'],
          ['Student name', x.student_name],
          ...(held ? [['Event', x.event_title], ['Type', `${x.category}${x.hours ? ` · ${x.hours} ${x.hours === 1 ? 'hour' : 'hours'}` : ''}`], ['Held on', held], ['Conducted with', x.host_name]] : [
            ['Course', x.course_title],
            ['Level', `${x.course_level}${x.duration_hours ? ` · ${x.duration_hours} learning hours` : ''}`]]),
          ['Issuing institution', `${x.issuer} · ${x.programme}`],
          ['Completion date', x.completed_on ? date(x.completed_on) : null],
          ['Issue date', date(x.issue_date)],
          ['Signed by', `${x.signatory_name}, ${x.signatory_title}`],
          ['Status', label]
        ].filter(([, v]) => v).map(([k, v, cls]) => el('div', {}, el('dt', { text: k }), el('dd', { class: cls || '', text: v })))),
        el('p.tiny.muted', { text: `Checked ${new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })} against the college's records.` })))
    );
  }
  const form = el('form.ac-verify-form', { onsubmit: (e) => { e.preventDefault(); check(codeInput.value); } },
    codeInput, el('button.btn.btn-primary', { type: 'submit', text: 'Verify' }));
  if (code) check(code);
  document.title = 'Verify a certificate · MESKC Skill Academy';
  return el('main.ac-verify', { id: 'content' },
    el('header.ac-verify-head', {},
      el('span.brand-logo', {}, logoMark()),
      el('div', {}, el('b', { text: 'M.E.S Kalladi College (Autonomous), Mannarkkad' }), el('div.small.muted', { text: 'Skill Academy and Events Center · Certificate verification' }))),
    el('section.card.ac-verify-box', {},
      el('h1', { text: 'Verify a certificate' }),
      el('p.muted', { text: 'Enter the certificate ID printed on the certificate, or scan its QR code. Only the details printed on the certificate are shown.' }),
      form,
      box),
    el('p.tiny.muted.center', {}, 'Placement Portal · ', el('a', { href: '/#/', text: 'Sign in' }))
  );
}
