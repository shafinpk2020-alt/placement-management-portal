import { api } from '../api.js';
import { el, input, select, textarea, emptyState, scoreRing, icon } from '../ui.js';
import { formatText, wordCount } from '../components/career_text.js';
import { loadProgress, saveButton } from '../components/career_progress.js';
import { PAGE, careerSubNav, levelBadge, pickRow, matchesWords, moreButton } from './career_common.js';

const TYPES = [
  ['hr', 'HR questions'],
  ['technical', 'Technical questions'],
  ['faq', 'Behavioural questions'],
  ['tips', 'Interview tips'],
  ['mock_guide', 'Checklists'],
  ['common_mistakes', 'Common mistakes']
];
const TYPE_LABEL = Object.fromEntries(TYPES);
const WORDS_PER_MINUTE = 130;          // an easy speaking pace

const isQuestion = (g) => !!(g.question && g.sample_answer);
const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/* ==========================================================================
   Interview Preparation (Student)
   ========================================================================== */
export async function interviewPrepView({ query = {} } = {}) {
  const [{ guides }, progress] = await Promise.all([api.get('/career/interviews'), loadProgress()]);
  guides.sort((a, b) => a.id - b.id);
  const questions = guides.filter(isQuestion);
  const mark = (g) => progress.get('guide', g.id);
  const readyCount = () => questions.filter(g => mark(g).status === 'done').length;

  let type = TYPE_LABEL[query.guide_type] ? query.guide_type : '';
  let openId = Number(query.open) || null;
  let shown = PAGE;

  const home = el('div');
  const stage = el('div', { class: 'hidden' });

  /* ------------------------------------------------ progress and practice */
  const topicSel = select('topic', [
    ['', 'All questions'],
    ...TYPES.filter(([k]) => questions.some(g => g.guide_type === k))
  ], '');
  const sizeSel = select('size', [['5', '5 questions'], ['10', '10 questions'], ['all', 'All questions']], '5');
  const summary = el('div.prep-score');
  function drawSummary() {
    const ready = readyCount();
    const learning = questions.filter(g => mark(g).status === 'learning').length;
    summary.replaceChildren(...(progress.on && questions.length ? [
      scoreRing((ready / questions.length) * 100, { label: 'ready' }),
      el('div.grow', {},
        el('h2', { text: `${ready} of ${questions.length} questions ready` }),
        el('p.small.muted', {
          text: learning ? `${learning} still to work on. Practice shows those first.`
            : ready ? 'Keep going. Practice shows the ones you have not marked ready first.'
              : 'Practise a few questions and mark the ones you can answer well.'
        }))
    ] : [el('div.grow', {},
      el('h2', { text: 'Practise out loud' }),
      el('p.small.muted', { text: 'Answer each question in your own words, then compare with the sample answer.' }))]));
  }

  function startPractice(deck) {
    home.classList.add('hidden');
    stage.classList.remove('hidden');
    practice(stage, deck, progress, () => {
      stage.replaceChildren();
      stage.classList.add('hidden');
      home.classList.remove('hidden');
      refresh();
      home.querySelector('.prep-start .btn-primary')?.focus();
    });
  }
  function begin() {
    // Still learning first, then new ones, then ready ones; mixed inside each group.
    const order = { learning: 0, '': 1, done: 2 };
    const pool = questions.filter(g => !topicSel.value || g.guide_type === topicSel.value)
      .map(g => ({ g, k: order[mark(g).status] + Math.random() }))
      .sort((a, b) => a.k - b.k).map(x => x.g);
    startPractice(sizeSel.value === 'all' ? pool : pool.slice(0, Number(sizeSel.value)));
  }

  /* ------------------------------------------------------------- the list */
  const list = el('div.stack');
  const count = el('p.small.muted.career-count', { role: 'status' });
  const q = input('q', { type: 'search', placeholder: 'Search questions, answers and tips', 'aria-label': 'Search interview preparation', value: query.q || '' });
  const topics = [...new Set(guides.map(g => g.category))].sort();
  const topic = select('category', [['', 'All topics'], ...topics], '', { 'aria-label': 'Topic' });
  const level = select('difficulty', [['', 'All levels'], 'Beginner', 'Intermediate', 'Advanced'], '', { 'aria-label': 'Level' });
  const show = select('show', [['', 'Any progress'], ['learning', 'Still learning'], ['done', 'Ready'], ['new', 'Not marked yet'], ['saved', 'Saved'], ['note', 'With my answer']], '', { 'aria-label': 'My progress' });

  const passes = (g) => {
    const m = mark(g);
    if (topic.value && g.category !== topic.value) return false;
    if (level.value && g.difficulty !== level.value) return false;
    if (show.value === 'saved' && !m.saved) return false;
    if (show.value === 'note' && !m.note) return false;
    if (show.value === 'new' && (m.status || !isQuestion(g))) return false;
    if (['learning', 'done'].includes(show.value) && m.status !== show.value) return false;
    return matchesWords(q.value, [g.title, g.question, g.sample_answer, g.content, g.category]);
  };
  const picks = pickRow('Section', () => {
    const found = guides.filter(passes);
    return [['', 'All', found.length], ...TYPES
      .filter(([k]) => guides.some(g => g.guide_type === k))
      .map(([k, label]) => [k, label, found.filter(g => g.guide_type === k).length])];
  }, () => type, (v) => { type = v; shown = PAGE; drawList(); });

  function drawList() {
    const found = guides.filter(g => (!type || g.guide_type === type) && passes(g));
    count.textContent = found.length === 1 ? '1 result' : `${found.length} results`;
    if (openId) shown = Math.max(shown, found.findIndex(g => g.id === openId) + 1);
    list.replaceChildren(...(found.length ? [...found.slice(0, shown).map(card), more(found)].filter(Boolean) : [
      emptyState('🎤', 'Nothing matches', guides.length ? 'Clear the search or choose another filter.' : 'Interview guides appear here once the career team publishes them.',
        guides.length ? el('button.btn', { type: 'button', text: 'Clear filters', onclick: () => { [q, topic, level, show].forEach(n => { n.value = ''; }); type = ''; shown = PAGE; refresh(); q.focus(); } }) : null)
    ]));
  }
  // Adds the next ones below, so answers that are open stay open.
  function more(found) {
    const box = moreButton(shown, found.length, () => {
      const next = found.slice(shown, shown + PAGE).map(card);
      shown += PAGE;
      box.replaceWith(...next, ...[more(found)].filter(Boolean));
      next[0].querySelector('button').focus();
    });
    return box;
  }
  function refresh() { drawSummary(); picks.draw(); drawList(); }

  function card(g) {
    const body = el('div.prep-body', { id: `guide-${g.id}`, class: 'hidden' });
    const state = el('span.prep-state');
    const drawState = () => {
      const m = mark(g);
      state.replaceChildren(...[
        m.status === 'done' ? el('span.badge.badge-green', {}, icon('check'), 'Ready') : null,
        m.status === 'learning' ? el('span.badge.badge-ochre', { text: 'Still learning' }) : null,
        m.note ? el('span.badge', { text: 'My answer' }) : null
      ].filter(Boolean));
    };
    const toggle = el('button.prep-toggle', {
      type: 'button', 'aria-expanded': 'false', 'aria-controls': body.id,
      onclick: () => setOpen(body.classList.contains('hidden'))
    },
      el('span.grow', {},
        el('span.prep-title', {}, document.createTextNode(g.question || g.title)),
        el('span.prep-meta', { text: [TYPE_LABEL[g.guide_type], g.category].filter(Boolean).join(' · ') })),
      icon('chevron-down'));
    function setOpen(open) {
      if (open && !body.childNodes.length) body.append(...details(g, progress, () => { drawState(); drawSummary(); }));
      body.classList.toggle('hidden', !open);
      toggle.setAttribute('aria-expanded', String(open));
    }
    drawState();
    const node = el('article.card.prep-card', {},
      el('div.prep-head', {}, toggle,
        el('div.prep-side', {}, state, levelBadge(g.difficulty), saveButton(progress, 'guide', g.id, g.title, drawSummary))),
      body);
    if (g.id === openId) {
      openId = null;
      setOpen(true);
      setTimeout(() => node.scrollIntoView({ block: 'center' }), 60);
    }
    return node;
  }

  let timer;
  const filter = () => { shown = PAGE; picks.draw(); drawList(); };
  q.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(filter, 150); });
  [topic, level, show].forEach(n => n.addEventListener('change', filter));
  refresh();

  home.append(
    questions.length ? el('section.card.prep-hero', { 'aria-label': 'Practice' },
      summary,
      el('div.prep-start', {},
        el('div.prep-pick', {},
          el('label', {}, 'Questions', topicSel),
          el('label', {}, 'Length', sizeSel)),
        el('div.row.wrap', {},
          el('button.btn.btn-primary', { type: 'button', text: 'Start practice', onclick: begin }),
          el('a.btn', { href: '#/mock-interviews', text: 'AI mock interview' })))
    ) : null,
    picks.row,
    el('div.filters.career-filters', {}, q, topic, level, progress.on ? show : null),
    count,
    list
  );

  return el('div.page', {},
    el('div.page-head', {},
      el('h1', { text: 'Interview preparation' }),
      el('p.muted', { text: 'Learn the common questions, write your own answers and practise until you are ready.' })
    ),
    careerSubNav('/career/interviews'),
    home,
    stage
  );
}

/* ------------------------------------------------- one question, opened up */
function details(g, progress, onChange) {
  return [
    g.sample_answer ? el('section', {}, el('h3', { text: 'Sample answer' }), formatText(g.sample_answer)) : null,
    g.content ? el('section', {}, isQuestion(g) ? el('h3', { text: 'Tips' }) : null, formatText(g.content)) : null,
    progress.on && isQuestion(g) ? ownAnswer(g, progress, onChange) : null,
    progress.on && isQuestion(g) ? readyButtons(g, progress, onChange) : null
  ].filter(Boolean);
}

/** The student's own answer. It saves itself shortly after they stop typing. */
function ownAnswer(g, progress, onChange) {
  const box = textarea('note', { value: progress.get('guide', g.id).note, maxlength: '3000', rows: '4', id: `note-${g.id}`, placeholder: 'Write your answer in your own words' });
  const info = el('span.small.muted');
  const saved = el('span.small.muted', { role: 'status' });
  const length = () => {
    const words = wordCount(box.value);
    const secs = Math.round((words / WORDS_PER_MINUTE) * 60 / 5) * 5;
    info.textContent = !words ? 'Aim for 60 to 120 seconds when spoken.'
      : `${words} word${words === 1 ? '' : 's'}, about ${secs < 60 ? `${Math.max(5, secs)} seconds` : `${clock(secs)} minutes`} spoken`;
  };
  let timer;
  let sent = box.value;
  let chain = Promise.resolve();       // one save at a time, so an older one never lands last
  const save = () => {
    clearTimeout(timer);
    if (box.value === sent) return;
    const value = box.value;
    sent = value;
    saved.textContent = 'Saving…';
    chain = chain.then(() => progress.send('guide', g.id, { note: value })).then(
      () => { if (box.value === value) saved.textContent = 'Saved'; onChange(); },
      (e) => { sent = null; saved.textContent = `Not saved. ${e.message}`; }
    );
  };
  box.addEventListener('input', () => { length(); saved.textContent = ''; clearTimeout(timer); timer = setTimeout(save, 800); });
  box.addEventListener('blur', save);
  length();
  return el('section', {},
    el('h3', {}, el('label', { for: box.id, text: 'Your answer' })),
    box,
    el('div.row.between.wrap.prep-note-foot', {}, info, saved));
}

function readyButtons(g, progress, onChange) {
  const row = el('div.row.wrap.prep-mark', { role: 'group', 'aria-label': 'How well can you answer this?' });
  const draw = () => {
    const now = progress.get('guide', g.id).status;
    row.replaceChildren(...[['learning', 'Still learning'], ['done', 'I am ready']].map(([value, label]) =>
      el(`button.btn.btn-sm${now === value ? '.prep-on' : ''}`, {
        type: 'button', 'aria-pressed': String(now === value),
        onclick: async (e) => {
          const at = [...row.children].indexOf(e.currentTarget);
          row.querySelectorAll('button').forEach(b => { b.disabled = true; });
          const ok = await progress.set('guide', g.id, { status: now === value ? '' : value });
          draw();
          row.children[at]?.focus({ preventScroll: true });
          if (ok) onChange();
        }
      }, now === value ? icon('check') : null, label)));
  };
  draw();
  return row;
}

/* --------------------------------------------------------- practice session */
function practice(host, deck, progress, leave) {
  const results = new Map();           // guide id -> 'learning' | 'done' | 'skipped'
  let at = 0;
  let ticking;

  function step() {
    clearInterval(ticking);
    if (at >= deck.length) return finish();
    const g = deck[at];
    const heading = el('h2', { tabindex: '-1' }, document.createTextNode(g.question));
    const time = el('b.mono', { text: '0:00' });
    const hint = el('span', { text: 'Answer out loud. Aim for 1 to 2 minutes.' });
    const began = Date.now();
    ticking = setInterval(() => {
      if (!time.isConnected) return clearInterval(ticking);
      const s = Math.floor((Date.now() - began) / 1000);
      time.textContent = clock(s);
      if (s === 120) hint.textContent = 'Two minutes. Try to finish with your result.';
    }, 1000);

    const answer = el('div.prep-body', { class: 'hidden' });
    const next = (result) => { results.set(g.id, result); at += 1; step(); };
    const rate = async (e, value) => {
      const buttons = [...actions.querySelectorAll('button')];
      buttons.forEach(b => { b.disabled = true; });
      if (progress.on && !(await progress.set('guide', g.id, { status: value }))) {
        buttons.forEach(b => { b.disabled = false; });
        return;
      }
      if (host.isConnected) next(value);
    };
    const actions = el('div.row.wrap.prep-actions', {},
      el('button.btn.btn-primary', {
        type: 'button', text: 'Show sample answer',
        onclick: () => {
          clearInterval(ticking);
          hint.textContent = 'Your time';
          const mine = progress.get('guide', g.id).note;
          answer.replaceChildren(...[
            mine ? el('section', {}, el('h3', { text: 'Your written answer' }), formatText(mine)) : null,
            el('section', {}, el('h3', { text: 'Sample answer' }), formatText(g.sample_answer)),
            g.content ? el('section', {}, el('h3', { text: 'Tips' }), formatText(g.content)) : null
          ].filter(Boolean));
          answer.classList.remove('hidden');
          actions.replaceChildren(
            el('span.prep-ask', { text: 'How did it go?' }),
            el('button.btn', { type: 'button', text: 'Still learning', onclick: (e) => rate(e, 'learning') }),
            el('button.btn.btn-primary', { type: 'button', text: 'I am ready', onclick: (e) => rate(e, 'done') }));
          answer.querySelector('h3').tabIndex = -1;
          answer.querySelector('h3').focus({ preventScroll: true });
        }
      }),
      el('button.btn', { type: 'button', text: 'Skip', onclick: () => next('skipped') }));

    host.replaceChildren(el('section.card.prep-stage', { 'aria-label': 'Practice session' },
      el('div.row.between', {},
        el('span.small.muted', { text: `Question ${at + 1} of ${deck.length}` }),
        el('button.btn.btn-sm', { type: 'button', text: 'End practice', onclick: () => { clearInterval(ticking); if (results.size) finish(); else leave(); } })),
      el('div.meter.plain', { role: 'progressbar', 'aria-label': 'Practice progress', 'aria-valuemin': '0', 'aria-valuemax': String(deck.length), 'aria-valuenow': String(at) },
        el('span', { style: { width: `${(at / deck.length) * 100}%` } })),
      el('div.row.wrap', {}, el('span.badge.badge-ink', { text: TYPE_LABEL[g.guide_type] || 'Question' }), el('span.badge', { text: g.category }), levelBadge(g.difficulty)),
      heading,
      el('p.prep-clock', {}, icon('clock'), time, hint),
      answer,
      actions));
    heading.focus({ preventScroll: true });
    host.scrollIntoView({ block: 'nearest' });
  }

  function finish() {
    clearInterval(ticking);
    const pick = (v) => deck.filter(g => results.get(g.id) === v);
    const ready = pick('done');
    const again = [...pick('learning'), ...pick('skipped')];
    const heading = el('h2', { tabindex: '-1', text: again.length ? 'Practice finished' : 'Practice finished. You were ready for every question.' });
    host.replaceChildren(el('section.card.prep-stage', { 'aria-label': 'Practice result' },
      heading,
      el('p.muted', { text: `Ready: ${ready.length}. Still learning: ${pick('learning').length}. Skipped: ${pick('skipped').length}.` }),
      again.length ? el('div', {},
        el('h3', { text: 'Go over these again' }),
        el('ul.prep-again', {}, again.map(g => el('li', {}, document.createTextNode(g.question))))) : null,
      el('div.row.wrap.prep-actions', {},
        again.length ? el('button.btn.btn-primary', { type: 'button', text: 'Practise these again', onclick: () => { deck = again; results.clear(); at = 0; step(); } }) : null,
        el(`button.btn${again.length ? '' : '.btn-primary'}`, { type: 'button', text: 'Back to all questions', onclick: leave }),
        el('a.btn', { href: '#/mock-interviews', text: 'Try an AI mock interview' }))));
    heading.focus({ preventScroll: true });
  }

  step();
}
