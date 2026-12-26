/* ==========================================================================
   Soft Skills Center: pieces shared by its pages.

   Two kinds of score, never mixed:
     Estimated  the evaluator's reading of what a student said or wrote
     Verified   a timed test marked against an answer key
   ========================================================================== */
import { api } from '../api.js';
import { el, icon, toast, textarea, relative, dateTime, scoreRing, linkRow, emptyState, sectionHead, pageHead } from '../ui.js';
import { chartCard, radarChart, barChart, heatmapChart, heatmapKey } from '../charts.js';
import { clock } from './academy_common.js';

const TABS = [
  ['Overview', ''], ['Speaking coach', '/speaking'], ['Interview studio', '/interview'], ['Group discussion', '/discussion'],
  ['Public speaking', '/public-speaking'], ['Communication check', '/evaluator'], ['Grammar and vocabulary', '/trainer'], ['Skills academy', '/academy'],
  ['Daily challenges', '/challenges'], ['Roadmap', '/roadmap'], ['Readiness', '/readiness'], ['Progress', '/progress']
];
export function subNav(active) {
  return el('nav.subnav', { 'aria-label': 'Soft skills center' }, TABS.map(([label, path]) =>
    el(`a.subnav-pill${path === active ? '.active' : ''}`, { href: `#/soft-skills${path}`, text: label, 'aria-current': path === active ? 'page' : null })));
}

/** Every page of the center: heading, tabs, then its content. */
export const page = (active, head, ...children) => el('div.page.ss', {}, pageHead(head), subNav(active), ...children);

export const ACTIVITY_ICON = { speaking: 'chat', interview: 'mic', gd: 'users', public_speaking: 'megaphone', evaluator: 'gauge', challenge: 'puzzle', test: 'pencil', readiness: 'shield', course: 'cap' };
export const ACTIVITY_PATH = { speaking: '/speaking', interview: '/interview', gd: '/discussion', public_speaking: '/public-speaking', evaluator: '/evaluator', challenge: '/challenges', test: '/trainer', readiness: '/readiness' };

const EST_HELP = 'An automatic estimate from your practice. It is guidance, not an official mark.';
const VER_HELP = 'From a timed test marked against an answer key.';
export const estBadge = (score) => el('span.ss-score.est', { title: EST_HELP }, icon('sparkle'), el('b', { text: `${score}%` }), 'Estimated');
export const verBadge = (score) => el('span.ss-score.ver', { title: VER_HELP }, icon('shield'), el('b', { text: `${score}%` }), 'Verified');
export const scoreBadges = (s) => [
  s.verified_score !== null && s.verified_score !== undefined ? verBadge(s.verified_score) : null,
  s.est_score !== null && s.est_score !== undefined ? estBadge(s.est_score) : null,
  s.status === 'expired' ? el('span.badge.badge-clay', { text: 'Time ran out' }) : null,
  s.status === 'completed' && (s.verified_score ?? null) === null && (s.est_score ?? null) === null ? el('span.badge', { text: 'Not scored' }) : null
];

/** Says once, plainly, what the two kinds of score mean and who gives them. */
export function scoreNote(ai) {
  return el('details.ss-note', {},
    el('summary', {}, icon('info'), `Scored by: ${ai.active ? ai.label : 'the portal\'s built-in evaluator'}. How scoring works`),
    el('div', {},
      el('p', {}, el('b', { text: 'Estimated ' }), ai.active
        ? 'scores come from an AI model that reads your answer. It can be wrong, so treat them as guidance.'
        : 'scores come from fixed rules in this portal: grammar patterns, word variety, structure, filler words, speaking pace and the key points of each question. They measure these signs, not everything a person would notice.'),
      el('p', {}, el('b', { text: 'Verified ' }), 'scores come only from timed tests marked against an answer key.'),
      el('p', { text: `Your answers are saved so you can review them. Staff see your scores and activity, never your words.${ai.active ? ' Your answer is sent to the AI service without your name or email.' : ''} Audio is never saved. When you use the microphone, your browser turns speech into text, and some browsers use their maker's online service for that.` })));
}

/* ------------------------------------------------------------ answer box */
const Speech = () => window.SpeechRecognition || window.webkitSpeechRecognition || null;
const countWords = (t) => (t.match(/[A-Za-z0-9']+/g) || []).length;

export function readAloud(text) {
  if (!('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'en-IN';
  speechSynthesis.speak(u);
}
export const listenButton = (text) => ('speechSynthesis' in window
  ? el('button.icon-btn', { type: 'button', 'aria-label': 'Listen', onclick: () => readAloud(text) }, icon('volume')) : null);

/** Runs fn once, when the page changes. */
export function onLeave(fn) {
  const from = location.hash;
  const go = () => { if (location.hash === from) return; window.removeEventListener('hashchange', go); fn(); };
  window.addEventListener('hashchange', go);
}

/**
 * Speak or type an answer. The words arrive in the text box, so a student can
 * correct them. Speaking time and spoken words are measured from the microphone
 * only; they are what the fluency score is based on.
 *   draft: a key that keeps unfinished text if the page is left
 *   onSubmit: async (answer) => {}; leave it out inside a longer form
 */
export function answerBox({ draft, placeholder = 'Type your answer, or press Speak.', submitLabel = 'Get feedback', busyLabel = 'Reading your answer…', aim = 60, rows = 7, onSubmit, voice = true, label = 'Your answer' }) {
  const key = draft ? `ss.draft.${draft}` : null;
  const box = textarea('answer', { rows, placeholder, maxlength: 6000, 'aria-label': label });
  const counter = el('span.small.muted');
  const live = el('p.ss-hearing.small.muted', { 'aria-live': 'polite' });
  const time = el('span.mono.small');
  const mic = el('button.btn.ss-mic', { type: 'button' }, icon('mic'), 'Speak');
  const error = el('p.ss-error.small', { role: 'alert' });
  const opened = Date.now();
  let spokenWords = 0;
  let spokenMs = 0;
  let since = 0;
  let rec = null;
  let wanted = false;     // the student pressed Speak and has not pressed Stop
  let tick = null;

  const seconds = () => Math.round((spokenMs + (since ? Date.now() - since : 0)) / 1000);
  const count = () => {
    const n = countWords(box.value);
    counter.textContent = `${n} word${n === 1 ? '' : 's'}, aim for about ${aim}`;
    counter.classList.toggle('ok', n >= aim * 0.7);
    if (key) { if (box.value) sessionStorage.setItem(key, box.value); else sessionStorage.removeItem(key); }
  };
  const paint = () => {
    mic.replaceChildren(icon(wanted ? 'stop' : 'mic'), wanted ? 'Stop' : seconds() ? 'Speak again' : 'Speak');
    mic.classList.toggle('btn-danger', wanted);
    mic.setAttribute('aria-pressed', String(wanted));
    time.replaceChildren(...(wanted ? [el('span.mi-rec-dot')] : []), seconds() ? clock(seconds()) : '');
  };
  const pause = () => { if (since) spokenMs += Date.now() - since; since = 0; };
  const stop = () => {
    wanted = false;
    pause();
    clearInterval(tick);
    try { rec?.stop(); } catch { /* already stopped */ }
    live.textContent = '';
    paint();
  };
  const fail = (message) => { stop(); error.textContent = message; };

  function start() {
    error.textContent = '';
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    rec = new (Speech())();
    rec.lang = 'en-IN';
    rec.interimResults = true;
    rec.continuous = true;
    rec.onstart = () => { if (!since) since = Date.now(); paint(); };
    rec.onresult = (e) => {
      let hearing = '';
      for (let i = e.resultIndex; i < e.results.length; i += 1) {
        const said = e.results[i][0].transcript.trim();
        if (!e.results[i].isFinal) { hearing += ` ${said}`; continue; }
        if (!said) continue;
        spokenWords += countWords(said);
        box.value = box.value.trim() ? `${box.value.trim()} ${said}` : said;
        count();
      }
      live.textContent = hearing ? `Hearing:${hearing}` : '';
    };
    rec.onerror = (e) => {
      if (e.error === 'no-speech' || e.error === 'aborted') return;
      fail({ 'not-allowed': 'The microphone is blocked. Allow it in your browser\'s address bar, or type your answer.', 'audio-capture': 'No microphone was found. You can type your answer.', network: 'Speech recognition could not reach its online service. Check your connection, or type your answer.' }[e.error]
        || 'Speech recognition stopped. You can type your answer.');
    };
    // Browsers end recognition after a silence; carry on until Stop is pressed.
    rec.onend = () => { if (wanted) { try { rec.start(); } catch { stop(); } } };
    wanted = true;
    try { rec.start(); } catch { fail('The microphone could not start. You can type your answer.'); return; }
    tick = setInterval(paint, 500);
    paint();
  }
  mic.addEventListener('click', () => (wanted ? stop() : start()));
  if (voice && !Speech()) {
    mic.disabled = true;
    mic.title = 'This browser cannot turn speech into text. Chrome and Edge can.';
  }
  onLeave(() => { stop(); if ('speechSynthesis' in window) speechSynthesis.cancel(); });

  const reset = () => { box.value = ''; spokenWords = 0; spokenMs = 0; since = 0; error.textContent = ''; count(); paint(); };
  const read = () => {
    const words = countWords(box.value);
    const spoken = Math.min(spokenWords, words);
    return { text: box.value.trim(), mode: spoken > words / 2 ? 'voice' : 'text', seconds: seconds(), spoken_words: spokenWords, elapsed: Math.round((Date.now() - opened) / 1000) };
  };
  const send = onSubmit ? el('button.btn.btn-primary', { type: 'button', text: submitLabel }) : null;
  send?.addEventListener('click', async () => {
    stop();
    error.textContent = '';
    if (!box.value.trim()) { error.textContent = 'Say or type your answer first.'; box.focus(); return; }
    send.disabled = true;
    mic.disabled = true;
    send.textContent = busyLabel;
    try {
      await onSubmit(read());
      reset();
    } catch (err) { error.textContent = err.message; }
    send.disabled = false;
    mic.disabled = voice && !Speech();
    send.textContent = submitLabel;
  });

  box.addEventListener('input', count);
  if (key) box.value = sessionStorage.getItem(key) || '';
  count();
  paint();
  const clearBtn = el('button.btn.btn-ghost', { type: 'button', text: 'Clear', onclick: () => { stop(); reset(); box.focus(); } });
  const node = el('div.ss-answer', {}, box, live, error,
    el('div.row.between.wrap', {},
      el('div.row.wrap', {}, voice ? mic : null, clearBtn, time, counter),
      send));
  return { node, read, stop, reset, box };
}

/* ---------------------------------------------------------------- results */
const DIM_NOTE = { fluency: 'Needs a spoken answer', content: 'Needs an exercise with key points', teamwork: 'Group discussion only' };

/** One bar for each skill. A skill that was not measured says so instead of showing a number. */
export function skillBars(dims) {
  return el('div.ss-skills', {}, dims.map(d => el('div.ss-skill', {},
    el('span', { text: d.label }),
    d.score === null
      ? el('small.muted', { text: DIM_NOTE[d.key] || 'Not measured yet' })
      : [el('span.ss-track', {}, el('i', { style: { width: `${d.score}%` } })), el('b.mono', { text: `${d.score}%` }),
        d.change ? el(`small.${d.change > 0 ? 'ss-up' : 'ss-down'}`, { title: 'Compared with your five practices before', text: `${d.change > 0 ? '+' : ''}${d.change}` }) : null])));
}

export function list(title, glyph, items, tone) {
  return items?.length ? el(`section.ss-list.${tone}`, {}, el('h3', {}, icon(glyph), title), el('ul', {}, items.map(t => el('li', { text: t })))) : null;
}

export function corrections(rows) {
  if (!rows?.length) return null;
  return el('section.card', {}, sectionHead('Language corrections', { hint: 'What you wrote or said, and a better form' }),
    el('ul.ss-fixes', {}, rows.map(c => el('li', {},
      el('div', {}, el('del', { text: c.wrong }), icon('arrow-right'), el('ins', { text: c.right })),
      el('p.small.muted', { text: c.why })))));
}

/** Finished practice as a list of links. */
export function sessionList(items, empty = ['activity', 'Nothing here yet', 'Your finished practice will appear here.']) {
  if (!items.length) return emptyState(...empty);
  return el('div.stack-sm', {}, items.map(s => linkRow({
    href: `#/soft-skills/session/${s.id}`, glyph: ACTIVITY_ICON[s.kind], title: s.title,
    sub: `${s.kind_label}, ${relative(s.completed_at || s.started_at)}`, value: el('span.ss-scores', {}, scoreBadges(s)) })));
}

/* ----------------------------------------------------------------- charts */
export function radarCard(p, { span, who = 'your', title = 'Communication profile' } = {}) {
  const have = p.dimensions.filter(d => d.score !== null);
  if (have.length < 3) {
    return chartCard({ title, span, empty: { icon: 'radar', title: 'No skills measured yet', text: 'Finish one speaking or writing practice to draw this chart.' } });
  }
  const compare = p.scored_count >= 6;
  const series = [{ label: 'Now', color: 'var(--series-1)' }, ...(compare ? [{ label: 'First practices', color: 'var(--series-3)' }] : [])];
  return chartCard({
    title, span, hint: `Estimated, average of ${who} last five practices in each skill`,
    chart: radarChart(have.map(d => ({ label: d.label, values: compare ? [d.score, d.first] : [d.score] })), { series, max: 100, describe: 'Communication skills' }),
    keys: compare ? series : null,
    table: { head: ['Skill', 'Now', 'First practices', 'Times measured'], rows: p.dimensions.map(d => [d.label, d.score === null ? 'Not measured' : `${d.score}%`, d.first === null ? '—' : `${d.first}%`, d.count]) }
  });
}

export function heatCard(p, { span, title = 'Practice activity' } = {}) {
  const total = p.heatmap.reduce((n, d) => n + d.count, 0);
  return chartCard({
    title, span, hint: 'Each square is a day, over the last 12 weeks',
    chart: heatmapChart(p.heatmap, { describe: 'Practice by day' }),
    foot: el('div.row.between.wrap', {}, el('span.small.muted', { text: total ? `${total} activit${total === 1 ? 'y' : 'ies'} in 12 weeks` : 'No practice in the last 12 weeks' }), heatmapKey()),
    table: { head: ['Day', 'Activities', 'Minutes'], rows: p.heatmap.filter(d => d.count).reverse().map(d => [d.day, d.count, d.minutes]) }
  });
}

/** Mock interviews and single questions side by side, from finished work only. */
export function interviewBars(iv) {
  const rows = [
    ...(iv.averages ? [['Mock: overall', iv.averages.overall], ['Mock: technical', iv.averages.technical], ['Mock: communication', iv.averages.communication], ['Mock: problem solving', iv.averages.problem_solving]] : []),
    ...iv.by_type.map(t => [`${t.label} (${t.count})`, t.average])
  ];
  return rows.length ? {
    chart: barChart(rows.map(([label, v]) => ({ label, values: [v], of: 100, ofLabel: 'possible' })), { series: [{ label: 'average (estimated)', color: 'var(--series-1)' }], format: v => `${v}%`, describe: 'Interview averages' }),
    table: { head: ['Area', 'Average'], rows: rows.map(([l, v]) => [l, `${v}%`]) }
  } : null;
}

export const ringOrDash = (score, label, size = 'lg') => (score === null
  ? el('div.ss-ring-empty', { role: 'img', 'aria-label': `No ${label} yet` }, el('b', { text: '—' }), el('span', { text: label }))
  : scoreRing(score, { label, size }));

/** Wraps a request for a button: disables it, reports problems, then carries on. */
export const run = (fn) => async (e) => {
  const b = e.currentTarget;
  b.disabled = true;
  try { await fn(); } catch (err) { toast(err.message, 'error'); }
  b.disabled = false;
};
export const downloadReport = run(() => api.download('/soft-skills/report.pdf', 'soft-skills-report.pdf'));
export { dateTime };
