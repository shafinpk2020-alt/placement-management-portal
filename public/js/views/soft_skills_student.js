/* Soft Skills Center: overview, progress, roadmap, tests and courses for students. */
import { api } from '../api.js';
import { el, icon, field, select, toast, modal, emptyState, sectionHead, sectionTitle, linkRow, date, dateTime } from '../ui.js';
import { chartCard, lineChart, barChart, kpi } from '../charts.js';
import { navigate } from '../router.js';
import { levelBadge } from './career_common.js';
import { markdown, progressBar } from './academy_common.js';
import {
  page, scoreNote, verBadge, skillBars, sessionList, radarCard, heatCard, interviewBars, ringOrDash, run, downloadReport, ACTIVITY_ICON
} from './soft_skills_common.js';
import { challengeRow, shortDay } from './soft_skills_practice.js';

const S1 = [{ label: 'estimated', color: 'var(--series-1)' }];
const days = (n) => `${n} day${n === 1 ? '' : 's'}`;
const reportButton = (p) => (p.total.sessions ? el('button.btn', { type: 'button', onclick: downloadReport }, icon('download'), 'Download report') : null);

const MODULES = [
  ['speaking', 'AI English speaking coach', 'Hold a conversation and improve your fluency', 'chat', 'blue'],
  ['interview', 'AI mock interview studio', 'Full mock interviews and single questions', 'mic', 'violet'],
  ['discussion', 'AI group discussion arena', 'Discuss a topic with three simulated members', 'users', 'teal'],
  ['public-speaking', 'AI public speaking trainer', 'Give a short talk and check your pace', 'megaphone', 'amber'],
  ['academy', 'Professional skills academy', 'Short courses on workplace skills', 'cap', 'green'],
  ['evaluator', 'AI communication evaluator', 'Check an email, message or introduction', 'gauge', 'blue'],
  ['trainer', 'Grammar and vocabulary trainer', 'Timed tests with explanations', 'pencil', 'violet'],
  ['challenges', 'Daily soft skills challenges', 'Three small tasks every day', 'puzzle', 'amber'],
  ['roadmap', 'Personal learning roadmap', 'A four-week plan from your own results', 'compass', 'teal'],
  ['progress', 'Progress tracker', 'Every chart, score and finished practice', 'trend', 'blue'],
  ['readiness', 'Interview readiness assessment', 'A timed check before the real interview', 'shield', 'green']
];

/** What an unscored profile still needs, or where the figure comes from. */
const overallNote = (p) => (p.overall === null
  ? `${p.scored_count} of ${p.scored_needed} scored practices done. Your score appears after ${p.scored_needed}.`
  : `Estimated from ${p.scored_count} scored practices`);

function weaknessCard(p, span) {
  const { areas, habits } = p.weaknesses;
  return el(`section.card.span-${span}`, {}, sectionHead('What to work on', { hint: 'From your results, weakest first' }),
    areas.length ? el('div.stack-sm', {}, areas.slice(0, 4).map(a => linkRow({ href: a.href, glyph: a.source === 'verified' ? 'pencil' : 'flag', title: a.label, sub: `${a.action}. ${a.evidence}.`,
      value: el(`span.ss-score.${a.source === 'verified' ? 'ver' : 'est'}`, { title: a.source === 'verified' ? 'Verified' : 'Estimated' }, icon(a.source === 'verified' ? 'shield' : 'sparkle'), el('b', { text: `${a.score}%` })) })))
      : emptyState('flag', p.scored_count < 2 ? 'Nothing to analyse yet' : 'No weak areas found', p.scored_count < 2 ? 'Complete a few practices and your weak areas will show here.' : 'Every measured skill is at 70% or more. Try a harder level.'),
    habits.length ? el('div.ss-habits', {}, el('h3', { text: 'Mistakes that keep coming back' }), el('ul.ss-fixes', {}, habits.map(h => el('li', {},
      el('div', {}, el('del', { text: h.example.wrong }), icon('arrow-right'), el('ins', { text: h.example.right }), el('span.small.muted', { text: `${h.count}×` })))))) : null);
}

const assignmentRow = (a) => linkRow({
  href: a.href, glyph: a.finished ? 'check-circle' : 'clipboard', title: a.title,
  sub: [a.activity, a.min_score ? `at least ${a.min_score}%` : null, a.times > 1 ? `${a.done} of ${a.times} done` : null, a.due_date && !a.finished ? `due ${date(a.due_date)}` : null, a.note].filter(Boolean).join(', '),
  value: el(`span.badge.${a.finished ? 'badge-green' : a.overdue ? 'badge-clay' : 'badge-ochre'}`, { text: a.finished ? 'Done' : a.overdue ? 'Overdue' : 'To do' })
});

/* ==========================================================================
   Overview
   ========================================================================== */
export async function softSkillsHubView() {
  const d = await api.get('/soft-skills/overview');
  const p = d.profile;
  const todo = d.assignments.filter(a => !a.finished);
  const next = d.plan?.next;
  return page('', { hero: true, eyebrow: 'AI Soft Skills Development Center', title: p.total.sessions ? 'Keep building your voice' : 'Find your professional voice', lede: 'Practise speaking, interviews and teamwork, and watch real progress build up.',
    actions: [reportButton(p), el('a.btn.btn-primary', { href: next ? next.href : '#/soft-skills/speaking', text: next ? 'Continue my roadmap' : 'Start speaking' })] },
  d.open.length ? el('div.notice.notice-info.ss-open', {}, icon('chat'), el('span', { text: `You have an unfinished conversation: ${d.open[0].title}.` }), el('a', { href: `#/soft-skills/session/${d.open[0].id}`, text: 'Continue' })) : null,
  el('div.dash', {},
    el('section.card.span-5.ss-overall', {},
      el('div.row', {}, ringOrDash(p.overall, 'estimated'), el('div', {}, el('h2', { text: 'Overall soft skills score' }), el('p.small.muted', { text: overallNote(p) }))),
      el('div.ss-verified', {}, icon('shield'), p.verified.score === null
        ? el('span.small', {}, 'No verified score yet. ', el('a', { href: '#/soft-skills/trainer', text: 'Take a marked test' }))
        : el('span.small', {}, el('b', { text: `${p.verified.score}% verified` }), `, average of your last ${Math.min(5, p.verified.tests)} marked test${p.verified.tests === 1 ? '' : 's'}`))),
    el('div.span-7.kpis.ss-mini', {},
      kpi({ glyph: 'activity', label: 'Learning streak', value: days(p.streak.current), detail: p.streak.active_today ? `Best: ${days(p.streak.best)}` : p.streak.current ? 'Practise today to keep it' : 'Starts with one activity', tone: 'amber', href: '#/soft-skills/challenges' }),
      kpi({ glyph: 'clock', label: 'This week', value: `${p.week.minutes} min`, detail: `${p.week.sessions} activit${p.week.sessions === 1 ? 'y' : 'ies'}`, tone: 'teal', href: '#/soft-skills/progress' }),
      kpi({ glyph: 'cap', label: 'Courses finished', value: `${p.courses.completed} of ${p.courses.total}`, detail: 'Skills academy', tone: 'violet', href: '#/soft-skills/academy' }))),
  todo.length ? el('section.card.section', {}, sectionHead('Assigned to you', { hint: 'Work done after it was assigned is counted' }), el('div.stack-sm', {}, todo.map(assignmentRow))) : null,
  el('section.section', {}, sectionTitle('Choose a skill to practise'),
    el('div.ss-modules', {}, MODULES.map(([path, title, text, glyph, tone]) => el('a.card.ss-module', { href: `#/soft-skills/${path}` }, el(`span.kpi-ico.${tone}`, {}, icon(glyph)), el('div', {}, el('h3', { text: title }), el('p.small.muted', { text })))),
      el('button.card.ss-module', { type: 'button', onclick: p.total.sessions ? downloadReport : () => toast('Complete one practice first, so your report has something in it.', 'error') }, el('span.kpi-ico.green', {}, icon('report')), el('div', {}, el('h3', { text: 'Performance report' }), el('p.small.muted', { text: 'Download your scores as a PDF' }))))),
  el('div.dash.section', {},
    el('section.card.span-6', {}, sectionHead('Today\'s challenges', { action: el('a', { href: '#/soft-skills/challenges', text: 'Open' }) }), el('div.stack-sm', {}, d.challenges.items.map(challengeRow))),
    el('section.card.span-6', {}, sectionHead('Your roadmap', { hint: d.plan?.goal_label, action: d.plan ? el('a', { href: '#/soft-skills/roadmap', text: 'Open' }) : null }),
      d.plan ? [progressBar(d.plan.pct, { label: 'Roadmap progress' }), next ? linkRow({ href: next.href, glyph: ACTIVITY_ICON[next.kind], title: `Next: ${next.title}`, sub: `Week ${next.week}. ${next.why}` }) : el('p.small.muted', { text: 'Every step is finished. Build a new roadmap from your latest results.' })]
        : emptyState('compass', 'No roadmap yet', 'Choose a goal and get a four-week plan.', el('a.btn.btn-primary', { href: '#/soft-skills/roadmap', text: 'Build my roadmap' }))),
    radarCard(p, { span: 6 }), heatCard(p, { span: 6 }),
    weaknessCard(p, 6),
    el('section.card.span-6', {}, sectionHead('Recent practice', { action: el('a', { href: '#/soft-skills/progress', text: 'All practice' }) }), sessionList(p.recent.slice(0, 5)))),
  el('div.section', {}, scoreNote(d.ai)));
}

/* ==========================================================================
   Progress
   ========================================================================== */
export async function progressView() {
  const [d, first] = await Promise.all([api.get('/soft-skills/progress'), api.get('/soft-skills/history')]);
  const p = d.profile;
  const iv = p.interview;
  const need = (title, icon_, text, span) => chartCard({ title, span, empty: { icon: icon_, title: 'Not enough practice yet', text } });
  const line = (rows) => lineChart(rows.map(r => ({ label: shortDay(r.on), full: `${r.title}, ${shortDay(r.on)}`, values: [r.score] })), { series: S1, describe: 'Scores over time' });

  /* A written summary, made when asked for */
  const out = el('div');
  const paint = (s) => out.replaceChildren(s
    ? el('div', {}, el('p.ss-said', { text: s.text }), el('p.tiny.muted', { text: `${s.source === 'ai' ? 'Written by AI from your figures' : 'Written by the portal from your figures'}, ${dateTime(`${s.created_at.replace(' ', 'T')}Z`)}, after ${s.practice_count} scored practices` }))
    : el('p.muted', { text: p.overall === null ? `Available after ${p.scored_needed} scored practices. You have done ${p.scored_count}.` : 'Get a short summary of your strengths and next steps.' }));
  paint(d.summary);
  const write = el('button.btn.btn-sm', { type: 'button', text: d.summary ? 'Update' : 'Write my summary', disabled: p.overall === null });
  write.addEventListener('click', run(async () => { paint((await api.post('/soft-skills/summary', {})).summary); }));

  /* Every finished practice, a page at a time */
  const kinds = [['', 'All activities'], ['speaking', 'Speaking coach'], ['interview', 'Interview practice'], ['gd', 'Group discussion'], ['public_speaking', 'Public speaking'], ['evaluator', 'Communication check'], ['challenge', 'Daily challenges'], ['test', 'Marked tests'], ['readiness', 'Readiness']];
  const kind = select('kind', kinds, '', { 'aria-label': 'Activity' });
  const rows = el('div');
  let at = 1;
  const more = el('button.btn', { type: 'button', text: 'Show more' });
  const add = (h, fresh) => {
    if (fresh) rows.replaceChildren(sessionList(h.sessions, ['history', 'Nothing here yet', 'Finished practice of this kind will appear here.']));
    else rows.firstElementChild.append(...sessionList(h.sessions).children);
    more.hidden = h.page >= h.pages;
  };
  add(first, true);
  kind.addEventListener('change', async () => { at = 1; try { add(await api.get(`/soft-skills/history?kind=${kind.value}`), true); } catch (err) { toast(err.message, 'error'); } });
  more.addEventListener('click', run(async () => { const h = await api.get(`/soft-skills/history?kind=${kind.value}&page=${at + 1}`); at += 1; add(h, false); }));

  const bars = interviewBars(iv);
  const topics = p.topics.filter(t => t.total);
  return page('/progress', { eyebrow: 'Soft skills progress tracker', title: 'Your progress', lede: 'Drawn only from practice you have finished.', actions: [reportButton(p)].filter(Boolean) },
    el('div.kpis', {},
      kpi({ glyph: 'sparkle', label: 'Overall (estimated)', value: p.overall === null ? '—' : `${p.overall}%`, detail: overallNote(p), bar: p.overall ?? 0, show: 'Skill by skill' }),
      kpi({ glyph: 'shield', label: 'Marked tests (verified)', value: p.verified.score === null ? '—' : `${p.verified.score}%`, detail: p.verified.tests ? `${p.verified.tests} test${p.verified.tests === 1 ? '' : 's'} taken` : 'No test taken yet', tone: 'green', href: '#/soft-skills/trainer', bar: p.verified.score ?? 0 }),
      kpi({ glyph: 'activity', label: 'Learning streak', value: days(p.streak.current), detail: `Best: ${days(p.streak.best)}`, tone: 'amber', show: 'Weekly activity' }),
      kpi({ glyph: 'clock', label: 'Practice time', value: `${p.total.minutes} min`, detail: `${p.total.sessions} activities`, tone: 'teal', show: 'All finished practice' }),
      kpi({ glyph: 'quote', label: 'Words practised', value: p.total.words.toLocaleString('en-IN'), detail: 'Spoken and written', tone: 'violet', show: 'All finished practice' })),
    el('div.dash', {},
      radarCard(p, { span: 6, title: 'Communication performance' }),
      el('section.card.span-6', {}, sectionHead('Skill by skill', { hint: 'Estimated. The small number compares with the five practices before.' }), skillBars(p.dimensions)),
      p.fluency.length > 1 ? chartCard({
        title: 'English fluency', span: 6, hint: 'Estimated from spoken answers', chart: line(p.fluency),
        table: { head: ['Practice', 'Fluency', 'Words a minute'], rows: p.fluency.map(r => [`${r.title}, ${shortDay(r.on)}`, `${r.score}%`, r.pace ?? '—']) },
        foot: el('p.small.muted', { text: `Latest pace: ${p.fluency.at(-1).pace ?? 'not measured'}${p.fluency.at(-1).pace ? ' words a minute. A clear pace is 110 to 160.' : ''}` })
      }) : need('English fluency', 'mic', 'Answer aloud in two practices. Typed answers cannot show fluency.', 6),
      p.timeline.length > 1 ? chartCard({
        title: 'Skill improvement timeline', span: 6, hint: 'Estimated score of each practice, latest 20', chart: line(p.timeline),
        table: { head: ['Practice', 'Score'], rows: p.timeline.map(r => [`${r.title}, ${shortDay(r.on)}`, `${r.score}%`]) }
      }) : need('Skill improvement timeline', 'trend', 'Finish two scored practices to see a line.', 6),
      heatCard(p, { span: 6, title: 'Weekly activity' }),
      bars ? chartCard({ title: 'Interview performance', span: 6, hint: `Estimated, from ${iv.mock_count} mock interview${iv.mock_count === 1 ? '' : 's'} and ${iv.question_count} single question${iv.question_count === 1 ? '' : 's'}`, ...bars })
        : need('Interview performance', 'mic', 'Take a mock interview or answer one question.', 6),
      weaknessCard(p, 6),
      topics.length ? chartCard({
        title: 'Test results by topic', span: 6, hint: 'Verified, right answers across all your tests',
        chart: barChart(topics.sort((a, b) => a.pct - b.pct).slice(0, 10).map(t => ({ label: t.topic, values: [t.correct], of: t.total, ofLabel: 'questions' })), { series: [{ label: 'right', color: 'var(--series-2)' }], valueText: (r) => `${r.values[0]}/${r.of}`, describe: 'Test results by topic' }),
        table: { head: ['Topic', 'Right', 'Questions', 'Score'], rows: topics.map(t => [`${t.area_label}: ${t.topic}`, t.correct, t.total, `${t.pct}%`]) }
      }) : need('Test results by topic', 'pencil', 'Take a grammar or vocabulary test.', 6),
      el('section.card.span-6', {}, sectionHead('Milestones'), p.milestones.length ? el('ol.ss-timeline', {}, p.milestones.map(m => el('li', {}, el('span.disc', {}, icon(m.icon)), el('div', {}, el('b', { text: m.title }), el('p.small.muted', { text: [m.detail, m.on ? date(m.on) : null].filter(Boolean).join(', ') })))))
        : emptyState('flag', 'No milestones yet', 'Your first scored practice starts this list.')),
      el('section.card.span-6', {}, sectionHead('Performance summary', { action: write }), out)),
    el('section.card.section', {}, sectionHead('All finished practice', { action: kind }), rows, el('div.career-more', {}, more)),
    el('div.section', {}, scoreNote(d.ai)));
}

/* ==========================================================================
   Roadmap
   ========================================================================== */
export async function roadmapView() {
  const d = await api.get('/soft-skills/roadmap');
  const head = { eyebrow: 'Personal AI learning roadmap', title: d.plan ? d.plan.goal_label : 'Build your roadmap', lede: 'Four weeks of practice chosen from your weak areas. Steps tick themselves when you do the work.' };
  const build = async (goal) => { const r = await api.post('/soft-skills/roadmap', { goal }); toast(r.message); navigate('/soft-skills/roadmap'); };
  const goals = (current) => el('div.grid.grid-2', {}, d.goals.map(g => el(`button.card.ss-goal${g.key === current ? '.on' : ''}`, { type: 'button', onclick: run(() => build(g.key)) }, icon('flag'), el('b', { text: g.label }), icon('arrow-right'))));
  if (!d.plan) {
    return page('/roadmap', head,
      d.scored_count < d.scored_needed ? el('div.notice.notice-info', { text: `You have ${d.scored_count} scored practice${d.scored_count === 1 ? '' : 's'}. The plan works now, and fits you better after ${d.scored_needed}. You can rebuild it at any time.` }) : null,
      el('section.section', {}, sectionTitle('What is your goal?', 'Pick one to get your plan'), goals()));
  }
  const p = d.plan;
  const change = () => modal({ title: 'Build a new roadmap', width: '640px', body: el('div', {}, el('p.muted', { text: 'It replaces this one and starts again from today, using your latest results. Your scores stay.' }),
    el('div.stack-sm', {}, d.goals.map(g => linkRow({ glyph: 'flag', title: g.label, onclick: async () => { try { await build(g.key); document.querySelector('.modal-x')?.click(); } catch (err) { toast(err.message, 'error'); } } })))), actions: [{ label: 'Cancel' }] });
  const nextStep = p.steps.find(s => !s.finished);
  return page('/roadmap', { ...head, actions: [el('button.btn', { type: 'button', text: 'New roadmap', onclick: change })] },
    el('section.card', {}, el('div.row.between.wrap', {}, el('b', { text: `${p.finished} of ${p.total} steps finished` }), el('span.small.muted', { text: `Started ${date(p.created_at.slice(0, 10))}` })), progressBar(p.pct, { label: 'Roadmap progress' })),
    el('div.ss-weeks', {}, [1, 2, 3, 4].map(w => {
      const steps = p.steps.filter(s => s.week === w);
      return el('section.card', {}, sectionHead(`Week ${w}`, { hint: `${steps.filter(s => s.finished).length} of ${steps.length} done` }),
        el('div.stack-sm', {}, steps.map(s => { const row = linkRow({ href: s.href, glyph: s.finished ? 'check-circle' : ACTIVITY_ICON[s.kind], title: s.title, sub: s.why, value: s.times > 1 || s.finished ? el(`span.badge.${s.finished ? 'badge-green' : 'badge-ochre'}`, { text: s.finished ? 'Done' : `${s.done} of ${s.times}` }) : null }); if (s === nextStep) row.classList.add('ss-next'); return row; })));
    })));
}

/* ==========================================================================
   Grammar and vocabulary trainer
   ========================================================================== */
export async function trainerView({ query }) {
  const d = await api.get('/soft-skills/tests');
  const area = select('area', [['grammar', 'Grammar'], ['vocabulary', 'Vocabulary']], query.area === 'vocabulary' ? 'vocabulary' : 'grammar');
  const topic = select('topic', [['', 'All topics']], '');
  const level = select('level', [['', 'All levels'], 'Beginner', 'Intermediate', 'Advanced'], '');
  const count = select('count', [['5', '5 questions'], ['10', '10 questions'], ['15', '15 questions'], ['20', '20 questions']], '10');
  const fill = () => topic.replaceChildren(el('option', { value: '', text: 'All topics' }), ...d.topics.filter(t => t.area === area.value).map(t => el('option', { value: t.topic, text: `${t.topic} (${t.questions})` })));
  area.addEventListener('change', fill);
  fill();
  const begin = (body) => run(async () => navigate(`/soft-skills/session/${(await api.post('/soft-skills/tests', body)).id}`));
  const go = el('button.btn.btn-primary', { type: 'button', text: 'Start the test' });
  go.addEventListener('click', (e) => begin({ area: area.value, topic: topic.value || undefined, level: level.value || undefined, count: Number(count.value) })(e));
  const by = (a) => {
    const names = d.topics.filter(t => t.area === a);
    return el('section.card', {}, sectionHead(a === 'grammar' ? 'Grammar topics' : 'Vocabulary topics', { hint: 'Verified results so far' }), el('div.stack-sm', {}, names.map(t => {
      const r = d.results.find(x => x.area === a && x.topic === t.topic);
      return linkRow({ glyph: 'pencil', title: t.topic, sub: r ? `${r.correct} of ${r.total} right` : `${t.questions} questions, not tried yet`, value: r ? verBadge(r.pct) : null, onclick: begin({ area: a, topic: t.topic, count: 5 }) });
    })));
  };
  return page('/trainer', { eyebrow: 'Grammar and vocabulary trainer', title: 'Test your English', lede: 'Timed tests marked against an answer key. These are your verified scores.' },
    el('section.card', {}, sectionHead('Start a test', { hint: 'One minute for each question. Every answer is explained afterwards.' }),
      el('div.ss-form', {}, field('Area', area), field('Topic', topic), field('Level', level), field('Length', count)), go),
    el('section.section', {}, sectionTitle('Practise one topic', 'Five questions each'), el('div.grid.grid-2', {}, by('grammar'), by('vocabulary'))),
    el('section.card.section', {}, sectionHead('Recent tests'), sessionList(d.recent, ['pencil', 'No tests yet', 'Your marked tests will appear here.'])));
}

/* ==========================================================================
   Interview readiness
   ========================================================================== */
export async function readinessView() {
  const d = await api.get('/soft-skills/readiness');
  const r = d.latest;
  const start = el('button.btn.btn-primary', { type: 'button', text: r ? 'Take it again' : 'Start the assessment' });
  start.addEventListener('click', run(async () => navigate(`/soft-skills/session/${(await api.post('/soft-skills/readiness')).id}`)));
  return page('/readiness', { eyebrow: 'Interview readiness assessment', title: 'Are you ready for the interview?', lede: `Ten marked questions and three answers, in up to ${d.minutes} minutes.` },
    el('div.grid.grid-side', {},
      el('section.card', {}, sectionHead(r ? 'Your latest result' : 'Not taken yet', { hint: r ? date(r.on) : 'Find a quiet place first' }),
        r ? el('div.ss-ready', {}, ringOrDash(r.verified, 'verified'), ringOrDash(r.est, 'estimated'), el('div', {}, r.band ? el('h3', { text: r.band.label }) : null, el('p.small.muted', { text: 'The band follows the weaker score.' }), el('a.small', { href: `#/soft-skills/session/${r.id}`, text: 'See the full result' })))
          : el('p.muted', { text: 'You will answer grammar, vocabulary and workplace questions, then three interview questions aloud or in writing.' }),
        el('div.ss-actions', {}, start)),
      el('aside', {}, el('section.card', {}, sectionHead('What the bands mean'), el('ul.ss-ticks', {},
        [['Interview ready', 'both scores at 70% or more'], ['Nearly ready', 'both at 50% or more'], ['Needs more practice', 'either one under 50%']].map(([b, t]) => el('li', {}, icon('shield'), el('span', {}, el('b', { text: b }), `: ${t}`)))),
        el('p.small.muted', { text: 'This is a practice guide. Companies decide for themselves.' })))),
    el('section.card.section', {}, sectionHead('Past assessments'), sessionList(d.recent, ['shield', 'No assessments yet', 'Your results will be kept here so you can compare them.'])));
}

/* ==========================================================================
   Professional skills academy
   ========================================================================== */
const RES_ICON = { article: 'file', video: 'video', website: 'globe', template: 'clipboard' };
export async function skillsAcademyView() {
  const d = await api.get('/soft-skills/courses');
  const read = (r) => run(async () => {
    const { resource } = await api.get(`/soft-skills/resources/${r.id}`);
    modal({ title: resource.title, width: '720px', body: el('div', {}, markdown(resource.body), resource.url ? el('p', {}, el('a', { href: resource.url, target: '_blank', rel: 'noopener noreferrer', text: 'Open the full resource' }), icon('external')) : null), actions: [{ label: 'Close' }] });
  });
  const resourceRow = (r) => {
    const row = linkRow({ href: r.readable ? null : r.url, glyph: RES_ICON[r.type], title: r.title, sub: `${r.skill}. ${r.summary || ''}`, onclick: r.readable ? read(r) : null });
    if (!r.readable) { row.target = '_blank'; row.rel = 'noopener noreferrer'; row.lastElementChild.replaceWith(icon('external')); }
    return row;
  };
  return page('/academy', { eyebrow: 'Professional skills academy', title: 'Skills for the workplace', lede: 'Short lessons, one exercise each, and a marked test at the end.' },
    d.courses.length ? el('div.grid.grid-3', {}, d.courses.map(c => el('a.card.ss-topic', { href: `#/soft-skills/academy/${c.id}` },
      el('div.row.between', {}, el('span.link-ico', {}, icon(c.icon)), c.completed ? el('span.badge.badge-green', { text: 'Finished' }) : levelBadge(c.level)),
      el('h3', { text: c.title }), el('p.small.muted', { text: c.description }),
      el('div.ss-topic-foot', {}, progressBar(c.lessons ? (c.lessons_done / c.lessons) * 100 : 0), el('div.row.between.wrap', {}, el('span.small.muted', { text: `${c.lessons_done} of ${c.lessons} lessons` }), c.best_test !== null ? verBadge(c.best_test) : c.questions ? el('span.small.muted', { text: 'Test at the end' }) : null)))))
      : emptyState('cap', 'No courses yet', 'The placement cell has not published any courses.'),
    el('section.section', {}, sectionTitle('Learning resources', 'Guides and templates to keep'),
      d.resources.length ? el('div.grid.grid-2', {}, d.resources.map(r => el('div.card.ss-res', {}, resourceRow(r)))) : emptyState('book', 'No resources yet', 'Published resources will appear here.')));
}

export async function skillsCourseView({ params }) {
  const d = await api.get(`/soft-skills/courses/${params.id}`);
  const c = d.course;
  const root = el('div');
  let at = Math.max(0, d.lessons.findIndex(l => !l.completed_at));
  const test = el('button.btn.btn-primary', { type: 'button', text: c.best_test !== null ? 'Take the test again' : 'Take the course test' });
  test.addEventListener('click', run(async () => navigate(`/soft-skills/session/${(await api.post('/soft-skills/tests', { course_id: c.id })).id}`)));
  const draw = () => {
    const l = d.lessons[at];
    const done = d.lessons.filter(x => x.completed_at).length;
    const all = done === d.lessons.length;
    test.disabled = !all;
    const finish = el('button.btn.btn-primary', { type: 'button', text: l.completed_at ? 'Next lesson' : 'Mark as done' });
    finish.addEventListener('click', run(async () => {
      if (!l.completed_at) { await api.post(`/soft-skills/lessons/${l.id}/complete`); l.completed_at = 'now'; }
      at = Math.min(at + 1, d.lessons.length - 1);
      draw();
      root.scrollIntoView({ block: 'start' });
    }));
    root.replaceChildren(el('div.grid.grid-side', {},
      el('article.card', {}, el('span.small.muted', { text: `Lesson ${at + 1} of ${d.lessons.length}, about ${l.minutes} minutes` }), el('h2', { text: l.title }), markdown(l.body),
        l.try_it ? el('div.ss-try', {}, el('h3', {}, icon('pencil'), 'Try it'), el('p', { text: l.try_it }), el('a.small', { href: '#/soft-skills/evaluator', text: 'Write it and get feedback' })) : null,
        el('div.row.between.ss-actions', {}, el('button.btn', { type: 'button', text: 'Previous', disabled: at === 0, onclick: () => { at -= 1; draw(); } }), l.completed_at && at === d.lessons.length - 1 ? el('span.small.muted', { text: all ? (c.questions ? 'All lessons done. The test is open.' : 'You have finished this course.') : 'Lesson done' }) : finish)),
      el('aside.stack', {},
        el('section.card', {}, sectionHead('Lessons', { hint: `${done} of ${d.lessons.length} done` }), progressBar((done / d.lessons.length) * 100),
          el('div.stack-sm', {}, d.lessons.map((x, i) => { const row = linkRow({ glyph: x.completed_at ? 'check-circle' : 'book', title: x.title, sub: `${x.minutes} minutes`, onclick: () => { at = i; draw(); } }); if (i === at) { row.classList.add('ss-next'); row.setAttribute('aria-current', 'true'); } return row; }))),
        c.questions ? el('section.card', {}, sectionHead('Course test', { hint: `Pass mark ${d.pass_mark}%` }), c.best_test !== null ? el('p', {}, 'Your best: ', verBadge(c.best_test)) : null, el('p.small.muted', { text: all ? 'Marked against an answer key.' : 'Opens when every lesson is done.' }), test, d.tests.length ? sessionList(d.tests) : null) : null)));
  };
  if (d.lessons.length) draw();
  else root.append(emptyState('book', 'No lessons yet', 'This course is being prepared.'));
  return page('/academy', { eyebrow: c.skill, title: c.title, lede: c.description, actions: [el('a.btn', { href: '#/soft-skills/academy', text: 'All courses' })] }, root);
}
