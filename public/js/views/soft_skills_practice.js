/* Soft Skills Center: everything a student says or writes, and the feedback on it. */
import { api } from '../api.js';
import { el, icon, clear, field, input, select, toast, confirmAction, emptyState, sectionHead, sectionTitle, linkRow } from '../ui.js';
import { chartCard, lineChart, kpi } from '../charts.js';
import { navigate } from '../router.js';
import { levelBadge, pickRow } from './career_common.js';
import { clock } from './academy_common.js';
import {
  page, subNav, scoreNote, scoreBadges, estBadge, answerBox, skillBars, list, corrections, sessionList, listenButton, readAloud,
  interviewBars, ringOrDash, run, onLeave, heatCard, ACTIVITY_PATH, ACTIVITY_ICON
} from './soft_skills_common.js';

const open = (id) => navigate(`/soft-skills/session/${id}`);
const recentCard = (items) => el('section.card', {}, sectionHead('Your recent practice', { action: el('a', { href: '#/soft-skills/progress', text: 'All practice' }) }),
  sessionList(items, ['activity', 'No practice yet', 'Finish one to see your score and feedback here.']));

/** A card for one topic. The whole card is the link or button. */
function topicCard(c, { href, onclick, glyph, meta, action }) {
  return el(href ? 'a.card.ss-topic' : 'button.card.ss-topic', { href, type: href ? null : 'button', onclick },
    el('div.row.between', {}, el('span.link-ico', {}, icon(glyph)), levelBadge(c.level)),
    el('h3', { text: c.title }),
    el('p.small.muted', { text: c.prompt }),
    el('div.row.between.wrap.ss-topic-foot', {}, el('span.small.muted', { text: meta }),
      c.best !== null && c.best !== undefined ? estBadge(c.best) : el('span.ss-go', { text: action }, icon('arrow-right'))));
}

/** One exercise: the task, what to cover, and the box to answer in. */
function exercise({ kind, back, title, prompt, level, type, points, minutes, aim, body, draft, tips }) {
  const box = answerBox({
    draft, aim, rows: 9,
    onSubmit: async (a) => { const r = await api.post(`/soft-skills/practice/${kind}`, { ...body, ...a }); open(r.id); }
  });
  return el('div.grid.grid-side', {},
    el('section.card', {},
      el('a.small', { href: back, text: '← All topics' }),
      el('div.row.wrap.ss-tags', {}, level ? levelBadge(level) : null, type ? el('span.badge.badge-ink', { text: type }) : null, minutes ? el('span.badge', { text: `${minutes} minute${minutes === 1 ? '' : 's'}` }) : null),
      el('div.row.between', {}, el('h2.ss-prompt', { text: prompt || title }), listenButton(prompt || title)),
      prompt && title && prompt !== title ? el('p.small.muted', { text: title }) : null,
      box.node),
    el('aside.stack', {},
      points?.length ? el('section.card', {}, sectionHead('Points to cover'), el('ul.ss-ticks', {}, points.map(p => el('li', {}, icon('check'), el('span', { text: p }))))) : null,
      el('section.card', {}, sectionHead('Before you start'), el('ul.ss-ticks', {}, tips.map(t => el('li', {}, icon('lightbulb'), el('span', { text: t })))))));
}

/* ==========================================================================
   Speaking coach and group discussion
   ========================================================================== */
async function conversations(kind, { path, eyebrow, title, lede, meta, action, how }) {
  const d = await api.get(`/soft-skills/content/${kind}`);
  const start = (c) => run(async () => open((await api.post('/soft-skills/conversations', { kind, content_id: c.id })).id));
  return page(path, { eyebrow, title, lede },
    el('ol.ss-steps', {}, how.map((t, i) => el('li', {}, el('b', { text: String(i + 1) }), el('span', { text: t })))),
    sectionTitle('Choose a topic', `${d.items.length} to practise`),
    d.items.length ? el('div.grid.grid-3', {}, d.items.map(c => topicCard(c, { glyph: ACTIVITY_ICON[kind], onclick: start(c), meta: meta(c), action })))
      : emptyState('chat', 'No topics yet', 'The placement cell has not published any topics.'),
    el('div.section.stack', {}, recentCard(d.recent), scoreNote(d.ai)));
}

export const speakingView = () => conversations('speaking', {
  path: '/speaking', eyebrow: 'AI English speaking coach', title: 'Hold a real conversation', lede: 'The coach asks, you answer aloud or in writing. Feedback comes at the end.',
  meta: c => `${c.turns} questions`, action: 'Start talking', how: ['Pick a situation', 'Press Speak and answer each question', 'Finish to see your fluency, grammar and word choice']
});
export const discussionView = () => conversations('gd', {
  path: '/discussion', eyebrow: 'AI group discussion arena', title: 'Join a group discussion', lede: 'Priya, Rahul and Fathima are simulated members with different views. Listen, respond and lead.',
  meta: c => `${c.turns} turns`, action: 'Join the group', how: ['Pick a topic', 'Agree, disagree or add a point, and use people\'s names', 'Sum up at the end, then see how well you worked with the group']
});

/* ==========================================================================
   Public speaking
   ========================================================================== */
export async function publicSpeakingView({ query }) {
  const d = await api.get('/soft-skills/content/public_speaking');
  const c = d.items.find(x => String(x.id) === query.id);
  const head = { eyebrow: 'AI public speaking trainer', title: 'Speak to an audience', lede: 'Plan a short talk, deliver it aloud and see your pace, structure and filler words.' };
  if (c) {
    return page('/public-speaking', head, exercise({
      kind: 'public_speaking', back: '#/soft-skills/public-speaking', title: c.title, prompt: c.prompt, level: c.level, minutes: c.minutes, points: c.points, aim: c.minutes * 110,
      body: { content_id: c.id }, draft: `talk.${c.id}`,
      tips: ['Stand up and look at the wall as if it were the audience.', 'Open with a question, a fact or a short story.', 'Aim for 110 to 160 words a minute.', 'Pause instead of saying "um".']
    }), el('div.section', {}, scoreNote(d.ai)));
  }
  return page('/public-speaking', head,
    sectionTitle('Choose a talk', `${d.items.length} topics`),
    d.items.length ? el('div.grid.grid-3', {}, d.items.map(x => topicCard(x, { glyph: 'megaphone', href: `#/soft-skills/public-speaking?id=${x.id}`, meta: `${x.minutes} minute${x.minutes === 1 ? '' : 's'}`, action: 'Give this talk' })))
      : emptyState('megaphone', 'No talks yet', 'The placement cell has not published any topics.'),
    el('div.section.stack', {}, recentCard(d.recent), scoreNote(d.ai)));
}

/* ==========================================================================
   Interview studio
   ========================================================================== */
const GEN_KEY = 'ss.interview.questions';
const saved = () => { try { return JSON.parse(sessionStorage.getItem(GEN_KEY)); } catch { return null; } };
const INTERVIEW_TIPS = ['Set the scene in one line.', 'Say what you did, starting with "I".', 'Finish with the result or what you learned.', 'Aim for 60 to 90 seconds.'];

export async function interviewStudioView({ query }) {
  const [d, prog] = await Promise.all([api.get('/soft-skills/content/interview'), api.get('/soft-skills/progress')]);
  const iv = prog.profile.interview;
  const head = { eyebrow: 'AI mock interview studio', title: 'Practise interviews', lede: 'Take a full mock interview, or work on one question at a time.', actions: [el('a.btn.btn-primary', { href: '#/mock-interviews' }, icon('mic'), 'Full mock interview')] };
  const gen = saved();
  const back = '#/soft-skills/interview';
  const c = d.items.find(x => String(x.id) === query.id);
  const g = query.g !== undefined ? gen?.questions[Number(query.g)] : null;
  if (c || g) {
    const q = c ? { title: c.title, prompt: c.prompt, level: c.level, type: c.type, body: { content_id: c.id }, draft: `iv.${c.id}` }
      : { prompt: g.question, type: g.type, draft: `iv.g.${g.question.slice(0, 40)}`, body: g.content_id ? { content_id: g.content_id } : g.template !== undefined ? { template: g.template, role: g.role } : { question: g.question } };
    return page('/interview', head, exercise({ kind: 'interview', back, aim: 90, tips: INTERVIEW_TIPS, ...q }), el('div.section', {}, scoreNote(d.ai)));
  }

  /* Questions for a job role */
  const role = input('role', { maxlength: 60, placeholder: 'Accounts trainee', value: gen?.role || '' });
  const type = select('type', ['Mixed', 'HR', 'Behavioural', 'Situational'], 'Mixed');
  const level = select('level', ['Beginner', 'Intermediate', 'Advanced'], 'Beginner');
  const out = el('div');
  const showGenerated = (x) => clear(out).append(...(x ? [
    el('p.small.muted', { text: x.source === 'ai' ? `Written by AI for: ${x.role}` : `For ${x.role}: questions about the role, and ones from the question bank you have practised least` }),
    el('div.stack-sm', {}, x.questions.map((q, i) => linkRow({ href: `#/soft-skills/interview?g=${i}`, glyph: 'mic', title: q.question, sub: q.type })))] : []));
  showGenerated(gen);
  const make = el('button.btn.btn-primary', { type: 'button', text: 'Get questions' });
  make.addEventListener('click', run(async () => {
    const r = await api.post('/soft-skills/interview/questions', { role: role.value, type: type.value, level: level.value });
    const x = { ...r, role: role.value.trim() };
    sessionStorage.setItem(GEN_KEY, JSON.stringify(x));
    showGenerated(x);
  }));
  const own = input('own', { maxlength: 300, placeholder: 'Type a question you were asked' });
  const ownBtn = el('button.btn', { type: 'button', text: 'Practise it', onclick: () => {
    if (own.value.trim().length < 8) { toast('Type the full question first.', 'error'); return; }
    sessionStorage.setItem(GEN_KEY, JSON.stringify({ source: 'own', role: 'your question', questions: [{ question: own.value.trim(), type: 'Your question' }] }));
    navigate('/soft-skills/interview?g=0');
  } });

  /* The bank, by type */
  let show = 'All';
  const grid = el('div.grid.grid-3');
  const types = ['HR', 'Behavioural', 'Situational'];
  const draw = () => grid.replaceChildren(...d.items.filter(x => show === 'All' || x.type === show).map(x => topicCard({ ...x, prompt: x.prompt }, { glyph: 'mic', href: `#/soft-skills/interview?id=${x.id}`, meta: x.times ? `${x.type}, practised ${x.times}×` : x.type, action: 'Answer' })));
  const picks = pickRow('Question type', () => [['All', 'All', d.items.length], ...types.map(t => [t, t, d.items.filter(x => x.type === t).length])], () => show, (v) => { show = v; draw(); });
  draw();

  const bars = interviewBars(iv);
  return page('/interview', head,
    el('div.kpis.ss-kpis', {},
      kpi({ glyph: 'mic', label: 'Mock interviews', value: iv.mock_count, detail: iv.averages ? `Average ${iv.averages.overall}% (estimated)` : 'Take your first one', href: iv.mock_count ? '#/mock-interviews/history' : '#/mock-interviews' }),
      kpi({ glyph: 'chat', label: 'Single questions', value: iv.question_count, detail: iv.question_average !== null ? `Average ${iv.question_average}% (estimated)` : 'Answer one below', tone: 'teal', show: 'Question bank' }),
      kpi({ glyph: 'shield', label: 'Readiness', value: prog.profile.readiness?.band?.label || 'Not tested', detail: 'From the timed assessment', tone: 'violet', href: '#/soft-skills/readiness' })),
    el('div.grid.grid-2', {},
      el('section.card', {}, sectionHead('Questions for a job', { hint: 'Name the role you are applying for' }),
        el('div.form-grid', {}, el('div.full', {}, field('Job role', role)), field('Question type', type), field('Level', level)), make, out),
      el('section.card', {}, sectionHead('Your own question', { hint: 'Practise something you were asked, or fear being asked' }), field('Question', own), ownBtn,
        el('p.small.muted', { style: { marginTop: '12px' }, text: d.ai.active ? 'The AI judges how well you answered it.' : 'Without an AI provider, your language and structure are scored, but not whether the answer fits the question.' }))),
    el('section.section', {}, sectionTitle('Question bank', 'Choose one and answer it aloud'), picks.row, grid),
    el('div.dash.section', {},
      iv.mocks.length > 1 ? chartCard({
        title: 'Mock interview scores', span: 7, hint: 'Estimated, latest 12',
        chart: lineChart(iv.mocks.map(m => ({ label: shortDay(m.on), full: `${m.title}, ${shortDay(m.on)}`, values: [m.score, m.communication] })), { series: MOCK, describe: 'Mock interview scores' }), keys: MOCK,
        table: { head: ['Interview', 'Overall', 'Communication'], rows: iv.mocks.map(m => [`${m.title}, ${shortDay(m.on)}`, `${m.score}%`, `${m.communication}%`]) }
      }) : chartCard({ title: 'Mock interview scores', span: 7, empty: { icon: 'trend', title: 'Not enough to compare', text: 'Finish two mock interviews to see how your score changes.' } }),
      bars ? chartCard({ title: 'By area and question type', span: 5, hint: 'Average of your results, estimated', ...bars })
        : chartCard({ title: 'By area and question type', span: 5, empty: { icon: 'chart', title: 'No results yet', text: 'Answer a question to begin.' } })),
    el('div.section.stack', {}, recentCard(d.recent), scoreNote(d.ai)));
}
const MOCK = [{ label: 'Overall', color: 'var(--series-1)', line: true }, { label: 'Communication', color: 'var(--series-2)', line: true }];
export const shortDay = (d) => new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

/* ==========================================================================
   Communication evaluator
   ========================================================================== */
const FORMATS = [['email', 'Email'], ['introduction', 'Self-introduction'], ['message', 'Message to a colleague'], ['speech', 'Speech or presentation'], ['other', 'Other writing']];
export async function evaluatorView() {
  const d = await api.get('/soft-skills/history?kind=evaluator');
  const format = select('format', FORMATS, 'email');
  const purpose = input('purpose', { maxlength: 300, placeholder: 'Asking a company for an internship' });
  const box = answerBox({
    draft: 'evaluator', rows: 10, aim: 80, label: 'Text to check', placeholder: 'Paste or type your text, or press Speak.', submitLabel: 'Check my communication',
    onSubmit: async (a) => open((await api.post('/soft-skills/practice/evaluator', { format: format.value, purpose: purpose.value, ...a })).id)
  });
  return page('/evaluator', { eyebrow: 'AI communication evaluator', title: 'Check how you come across', lede: 'Paste an email or message, or say your introduction. You get corrections and a clearer version of your words.' },
    el('div.grid.grid-side', {},
      el('section.card', {}, el('div.form-grid', {}, field('What is it?', format), field('What is it for? (optional)', purpose)), box.node),
      el('aside', {}, el('section.card', {}, sectionHead('What is checked'), el('ul.ss-ticks', {},
        ['Grammar and common Indian English slips', 'Word choice and variety', 'Structure, such as greeting, purpose and closing', 'Confidence: filler and unsure words', 'Fluency, when you speak'].map(t => el('li', {}, icon('check'), el('span', { text: t }))))))),
    el('div.section.stack', {}, recentCard(d.sessions.slice(0, 6)), scoreNote(d.ai)));
}

/* ==========================================================================
   Daily challenges
   ========================================================================== */
const SLOT_ICON = { speak: 'mic', write: 'pencil', workplace: 'briefcase' };
export function challengeRow(c) {
  return linkRow({
    href: c.done ? `#/soft-skills/session/${c.session_id}` : `#/soft-skills/challenges?id=${c.id}`, glyph: SLOT_ICON[c.slot], title: c.title,
    sub: c.done ? `${c.slot_label}, done today` : `${c.slot_label}, about 3 minutes`, value: c.done ? (c.score !== null ? estBadge(c.score) : el('span.badge.badge-green', { text: 'Done' })) : null
  });
}
export async function challengesView({ query }) {
  const d = await api.get('/soft-skills/challenges');
  const head = { eyebrow: 'Daily soft skills challenges', title: 'Three small tasks a day', lede: 'New ones appear at midnight. Do one a day to keep your streak.' };
  const c = d.items.find(x => String(x.id) === query.id);
  if (c?.done) { open(c.session_id); return page('/challenges', head); }
  if (c) {
    return page('/challenges', head, exercise({
      kind: 'challenge', back: '#/soft-skills/challenges', title: c.title, prompt: c.prompt, level: c.level, type: c.slot_label, points: c.points, aim: 60, body: { content_id: c.id }, draft: `day.${c.id}`,
      tips: ['Read the task twice.', 'Answer in full sentences.', 'Two or three minutes is enough.']
    }), el('div.section', {}, scoreNote(d.ai)));
  }
  const n = d.items.filter(x => x.done).length;
  return page('/challenges', head,
    el('div.kpis.ss-kpis', {},
      kpi({ glyph: 'check-circle', label: 'Today', value: `${n} of ${d.items.length}`, detail: n === d.items.length ? 'All done. Well done!' : 'Challenges finished', bar: d.items.length ? (n / d.items.length) * 100 : 0, tone: 'teal', show: "Today's challenges" }),
      kpi({ glyph: 'activity', label: 'Current streak', value: `${d.streak.current} day${d.streak.current === 1 ? '' : 's'}`, detail: d.streak.active_today ? 'Counted for today' : d.streak.current ? 'Practise today to keep it' : 'Starts with one activity', tone: 'amber', show: 'Practice activity' }),
      kpi({ glyph: 'trophy', label: 'Longest streak', value: `${d.streak.best} day${d.streak.best === 1 ? '' : 's'}`, detail: `${d.streak.days_active} active days in all`, tone: 'violet', show: 'Practice activity' })),
    el('div.dash', {},
      el('section.card.span-6', {}, sectionHead('Today\'s challenges'), d.items.length ? el('div.stack-sm', {}, d.items.map(challengeRow)) : emptyState('puzzle', 'No challenges today', 'The placement cell has not published any.')),
      heatCard(d, { span: 6 })),
    el('div.section.stack', {}, recentCard(d.recent), scoreNote(d.ai)));
}

/* ==========================================================================
   A session: conversation, test in progress, or finished result
   ========================================================================== */
export async function sessionView({ params }) {
  const { session, ai } = await api.get(`/soft-skills/sessions/${params.id}`);
  const root = el('div.page.ss');
  const show = (s) => {
    root.replaceChildren(subNav(ACTIVITY_PATH[s.kind]),
      ...(s.status !== 'in_progress' ? result(s, ai) : s.questions ? testRunner(s, show) : conversation(s, show, ai)).filter(Boolean));
    window.scrollTo({ top: 0 });
  };
  show(session);
  return root;
}

/** Leaves an unfinished session, after asking. */
const discard = (s) => el('button.btn.btn-ghost', { type: 'button', text: s.questions ? 'Give up' : 'Discard', onclick: () => confirmAction({
  title: s.questions ? 'Give up this test?' : 'Discard this conversation?', message: 'It will not be scored or kept.', confirmLabel: s.questions ? 'Give up' : 'Discard', variant: 'danger',
  onConfirm: async () => { try { await api.del(`/soft-skills/sessions/${s.id}`); navigate(`/soft-skills${ACTIVITY_PATH[s.kind]}`); } catch (err) { toast(err.message, 'error'); return false; } return true; }
}) });

const TONE = { Priya: 'a', Rahul: 'b', Fathima: 'c' };
function bubble(t) {
  return el(`div.mi-bubble${t.is_student ? '.student' : ''}`, {},
    t.is_student ? null : el(`div.mi-avatar.ss-face${TONE[t.speaker] ? `.${TONE[t.speaker]}` : ''}`, { 'aria-hidden': 'true' }, t.speaker === 'Coach' ? icon('bot') : t.speaker[0]),
    el('div.mi-bubble-body', {}, el('div.row.between', {}, el('b.small', { text: t.speaker }), t.is_student ? null : listenButton(t.text)), el('p.ss-said', { text: t.text })));
}

function conversation(s, show, ai) {
  let now = s;
  const feed = el('div.mi-chat-feed', { role: 'log', 'aria-label': 'Conversation' });
  const status = el('span.badge.badge-ink');
  const foot = el('div');
  let aloud = localStorage.getItem('ss.aloud') === '1';
  const sayNew = (turns) => { if (aloud) readAloud(turns.filter(t => !t.is_student).map(t => t.text).join(' ')); };
  const finish = el('button.btn.btn-primary', { type: 'button', text: 'Finish and get feedback' });
  const early = el('button.btn', { type: 'button', text: 'Finish now' });
  for (const b of [finish, early]) b.addEventListener('click', run(async () => { box.stop(); show((await api.post(`/soft-skills/sessions/${s.id}/finish`)).session); }));
  const box = answerBox({
    draft: `s.${s.id}`, rows: 4, aim: 35, submitLabel: 'Send', busyLabel: s.kind === 'gd' ? 'The group is thinking…' : 'The coach is thinking…', label: 'Your reply',
    onSubmit: async (a) => {
      const before = now.turns.length;
      now = (await api.post(`/soft-skills/sessions/${s.id}/turns`, a)).session;
      draw();
      sayNew(now.turns.slice(before));
      feed.lastElementChild.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
  });
  function draw() {
    const said = now.turns.filter(t => t.is_student).length;
    status.textContent = `${said} of ${now.turn_limit} replies`;
    feed.replaceChildren(...now.turns.map(bubble));
    early.hidden = !said;
    if (said >= now.turn_limit) foot.replaceChildren(el('div.notice.notice-ok', { text: 'That was the last question. Finish to see your feedback.' }), el('div.row.ss-actions', {}, finish));
    else if (!foot.contains(box.node)) foot.replaceChildren(box.node);
  }
  draw();
  const speak = el('label.check', {}, el('input', { type: 'checkbox', checked: aloud, onchange: (e) => { aloud = e.target.checked; localStorage.setItem('ss.aloud', aloud ? '1' : '0'); if (aloud) sayNew(now.turns.slice(-1)); else speechSynthesis.cancel(); } }), el('span', { text: 'Read replies aloud' }));
  return [
    el('section.card.ss-room', {},
      el('div.row.between.wrap', {}, el('div', {}, el('h1', { text: s.title }), el('p.muted', { text: s.prompt })), el('div.row.wrap', {}, status, early, discard(s))),
      'speechSynthesis' in window ? speak : null),
    feed, el('section.card.ss-reply', {}, foot), el('div.section', {}, scoreNote(ai))
  ];
}

/* ------------------------------------------------------------------- tests */
function testRunner(s, show) {
  const key = `ss.test.${s.id}`;
  let answers = {};
  try { answers = JSON.parse(sessionStorage.getItem(key)) || {}; } catch { /* start clean */ }
  const ends = Date.now() + s.seconds_left * 1000;
  const timer = el('span.mono.mi-timer', { role: 'timer' });
  const done = el('span.badge.badge-ink');
  const boxes = (s.open || []).map(o => [o, answerBox({ draft: `t.${s.id}.${o.id}`, rows: 5, aim: 80, label: o.prompt })]);
  const count = () => { done.textContent = `${Object.keys(answers).length} of ${s.questions.length} answered`; };
  let sent = false;
  const send = async () => {
    if (sent) return;
    sent = true;
    submit.disabled = true;
    submit.textContent = 'Marking…';
    boxes.forEach(([, b]) => b.stop());
    try {
      const r = await api.post(`/soft-skills/sessions/${s.id}/submit`, { answers, responses: Object.fromEntries(boxes.map(([o, b]) => [o.id, b.read()])) });
      clearInterval(tick);
      sessionStorage.removeItem(key);
      boxes.forEach(([, b]) => b.reset());
      show(r.session);
    } catch (err) { sent = false; submit.disabled = false; submit.textContent = 'Submit'; toast(err.message, 'error'); }
  };
  const submit = el('button.btn.btn-primary', { type: 'button', text: 'Submit', onclick: () => {
    const left = s.questions.length - Object.keys(answers).length + boxes.filter(([, b]) => !b.read().text).length;
    if (!left) { send(); return; }
    confirmAction({ title: 'Submit now?', message: `${left} question${left === 1 ? ' has' : 's have'} no answer and will score zero.`, confirmLabel: 'Submit', onConfirm: () => { send(); } });
  } });
  let retryAt = 0;
  const draw = () => {
    const left = Math.max(0, Math.round((ends - Date.now()) / 1000));
    timer.replaceChildren(icon('clock'), clock(left));
    timer.className = `mono mi-timer${left <= 30 ? ' critical' : left <= 120 ? ' warn' : ''}`;
    if (!left && !sent && Date.now() > retryAt) { retryAt = Date.now() + 8000; toast('Time is up. Your answers are being marked.'); send(); }
  };
  const tick = setInterval(draw, 1000);
  onLeave(() => clearInterval(tick));
  draw();
  count();
  return [
    el('section.card.ss-room.mi-room-header', {}, el('div.row.between.wrap', {},
      el('div', {}, el('h1', { text: s.title }), el('p.small.muted', { text: 'Marked against an answer key. You see the answers after you submit.' })), el('div.row.wrap', {}, done, timer, discard(s)))),
    ...s.questions.map((q, i) => el('fieldset.card.ss-q', {},
      el('legend', {}, el('span.small.muted', { text: `Question ${i + 1}, ${q.topic}` }), el('span', { text: q.question })),
      q.options.map((o, n) => el('label.ss-opt', {},
        el('input', { type: 'radio', name: `q${q.id}`, checked: answers[q.id] === n, onchange: () => { answers[q.id] = n; sessionStorage.setItem(key, JSON.stringify(answers)); count(); } }),
        el('span', { text: o }))))),
    ...boxes.map(([o, b], i) => el('section.card.ss-q', {}, el('span.small.muted', { text: `Spoken or written answer ${i + 1} of ${boxes.length}` }), el('h2.ss-prompt', { text: o.prompt }), b.node)),
    el('div.row.ss-actions', {}, submit)
  ];
}

/* ----------------------------------------------------------------- results */
const BAND = { ready: 'badge-green', near: 'badge-ochre', practise: 'badge-clay' };

function result(s, ai) {
  const f = s.feedback;
  const again = s.course_id ? `#/soft-skills/academy/${s.course_id}` : `#/soft-skills${ACTIVITY_PATH[s.kind]}${s.content_id && ['interview', 'public_speaking'].includes(s.kind) ? `?id=${s.content_id}` : ''}`;
  const actions = el('div.row.wrap.page-actions', {},
    el('a.btn.btn-primary', { href: again, text: s.course_id ? 'Back to the course' : s.kind === 'challenge' ? 'Today\'s challenges' : 'Practise again' }), el('a.btn', { href: '#/soft-skills/progress', text: 'See my progress' }));
  const head = (title, text) => el('section.card.ss-result', {},
    el('div.ss-rings', {},
      s.verified_score !== null ? ringOrDash(s.verified_score, 'verified') : null,
      s.est_score !== null ? ringOrDash(s.est_score, 'estimated') : null),
    el('div.grow', {}, el('div.eyebrow', { text: s.kind_label }), el('h1', { text: title }), el('p.muted', { text }),
      el('div.row.wrap', {}, scoreBadges(s), s.band ? el(`span.badge.${BAND[s.band.key]}`, { text: s.band.label }) : null, s.passed !== undefined ? el(`span.badge.${s.passed ? 'badge-green' : 'badge-clay'}`, { text: s.passed ? 'Passed' : 'Not passed yet' }) : null,
        s.est_score !== null ? el('span.small.muted', { text: `Estimated by ${s.evaluator === 'ai' ? 'an AI model' : 'the built-in evaluator'}` }) : null)),
    actions);

  if (s.status === 'expired') return [head(s.title, 'Time ran out before the answers were sent, so this was not scored.')];

  const review = s.questions ? el('section.section', {}, sectionTitle('Your answers', `${s.questions.filter(q => q.correct).length} of ${s.questions.length} right`),
    el('div.stack', {}, s.questions.map((q, i) => el(`article.card.ss-review.${q.correct ? 'right' : 'wrong'}`, {},
      el('div.row.between.wrap', {}, el('b', { text: `${i + 1}. ${q.question}` }), el(`span.badge.${q.correct ? 'badge-green' : 'badge-clay'}`, { text: q.correct ? 'Right' : q.chosen === null ? 'Not answered' : 'Wrong' })),
      el('p.small', {}, 'Answer: ', el('b', { text: q.options[q.answer] }), !q.correct && q.chosen !== null ? el('span.muted', { text: `. You chose: ${q.options[q.chosen]}` }) : null),
      q.explanation ? el('p.small.muted', { text: q.explanation }) : null)))) : null;

  if (s.kind === 'test') {
    const topics = [...new Set(s.questions.filter(q => !q.correct).map(q => q.topic))];
    return [head(s.title, topics.length ? `Look again at: ${topics.join(', ')}.` : 'Every answer was right.'), review];
  }
  if (f.reason) return [head(s.title, f.reason), transcript(s)];

  const st = f.stats || {};
  const measured = [
    st.words !== undefined ? ['Words', st.words] : null, st.pace ? ['Speaking pace', `${st.pace} words a minute`] : null,
    st.words !== undefined ? ['Filler words', st.filler_total ? `${st.filler_total} (${st.fillers.map(x => x.word).join(', ')})` : 'None found'] : null
  ].filter(Boolean);
  const own = s.turns?.length === 1 ? s.turns[0].text : null;
  return [
    head(s.title, s.kind === 'readiness' ? 'The band follows the weaker of your two scores, so neither can hide the other.' : f.summary || s.prompt || 'Your communication check'),
    el('div.dash.section', {},
      el('section.card.span-6', {}, sectionHead('Skill by skill', { hint: 'Estimated from this practice only' }), skillBars(s.scores),
        measured.length ? el('dl.ss-measured', {}, measured.map(([k, v]) => el('div', {}, el('dt', { text: k }), el('dd', { text: String(v) })))) : null),
      el('section.card.span-6.ss-tips', {}, list('What worked', 'check-circle', f.tips?.strengths, 'good'), list('Improve next', 'trend', f.tips?.improvements, 'better'),
        list('Points you could add', 'plus', f.missing_points, 'more'))),
    f.responses ? el('section.card.section', {}, sectionHead('Your three answers'), el('div.stack', {}, f.responses.map(r => el('div.ss-response', {}, el('div.row.between.wrap', {}, el('b', { text: r.question }), estBadge(r.score)),
      r.reason ? el('p.small.muted', { text: r.reason }) : r.missing.length ? el('p.small.muted', { text: `Not covered: ${r.missing.join('; ')}` }) : null)))) : null,
    el('div.stack.section', {},
      corrections(f.corrections),
      f.word_upgrades?.length ? el('section.card', {}, sectionHead('Stronger words'), el('ul.ss-fixes', {}, f.word_upgrades.map(w => el('li', {}, el('div', {}, el('b', { text: w.word }), w.count ? el('span.small.muted', { text: `${w.count}×` }) : null, icon('arrow-right'), el('span', { text: w.better })))))) : null,
      own ? el('div.grid.grid-2.ss-compare', {}, textCard('Your answer', own),
        f.better_answer ? textCard('Improved by AI', f.better_answer, 'Your own ideas, said more clearly. Check every fact before you use it.')
          : f.corrected_text ? textCard('With corrections', f.corrected_text, 'Your answer with the mistakes above fixed.') : null,
        s.sample ? textCard('Example answer', s.sample, 'Written for this question. Use its shape, not its words.') : null) : transcript(s)),
    review ? el('div', {}, review) : null,
    el('div.section', {}, scoreNote(ai))
  ];
}
const textCard = (title, text, hint) => el('section.card', {}, sectionHead(title, { hint, action: listenButton(text) }), el('p.ss-said', { text }));
const transcript = (s) => (s.turns?.length > 1 ? el('details.card.ss-transcript', {}, el('summary', { text: 'Read the conversation again' }), el('div.mi-chat-feed', {}, s.turns.map(bubble))) : null);
