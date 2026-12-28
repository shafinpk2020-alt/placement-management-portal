import { api } from '../api.js';
import {
  setLabel, el, field, input, select, textarea, toast, modal, confirmAction,
  stat, emptyState, meter, date, dateTime, relative, loading, icon, glyphIcon, linkRow, sectionHead
} from '../ui.js';
import { navigate } from '../router.js';
import { tryLater } from '../connection.js';
import { is } from '../store.js';

function scoreTier(score) {
  const n = Number(score || 0);
  if (n >= 70) return 'high';
  if (n >= 42) return 'mid';
  return 'low';
}

function verdictBadge(verdict) {
  const map = {
    correct: ['badge-green', 'Strong / correct'],
    partially_correct: ['badge-ochre', 'Partially correct'],
    needs_improvement: ['badge-clay', 'Needs improvement'],
    skipped: ['badge', 'Skipped']
  };
  const [cls, label] = map[verdict] || ['badge', verdict || 'Evaluated'];
  return el(`span.badge.${cls}`, { text: label });
}

function interviewSubNav(activePath) {
  const items = [
    ['Interview studio', '#/mock-interviews'],
    ['History and compare', '#/mock-interviews/history'],
    ['Learning roadmap', '#/mock-interviews/roadmap']
  ];
  return el('div.subnav', {}, items.map(([label, href]) => {
    const p = href.slice(1);
    const active = p === '/mock-interviews'
      ? activePath === '/mock-interviews'
      : activePath.startsWith(p);
    return el(`a.subnav-pill${active ? '.active' : ''}`, { href, text: label });
  }));
}

const sentence = (t) => (t ? t[0].toUpperCase() + t.slice(1) : '');

function disclaimerBanner(text) {
  return el('div.notice.notice-info.mi-disclaimer', {},
    el('strong', { text: 'Practice guidance notice: ' }),
    text || 'AI-generated feedback is for learning purposes only and does not represent an official recruitment or placement decision.'
  );
}

/* ==========================================================================
   SVG Visual Charts (CSP-safe, zero external dependencies)
   ========================================================================== */
function svgScoreRing(score, size = 128, label = 'Overall') {
  const val = Math.max(0, Math.min(100, Number(score || 0)));
  const r = (size - 16) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (val / 100) * circ;
  const color = val >= 70 ? 'var(--ok-fill)' : val >= 42 ? 'var(--warn-fill)' : 'var(--bad-fill)';

  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
  svg.classList.add('mi-score-ring');

  const bg = document.createElementNS(ns, 'circle');
  bg.setAttribute('cx', String(size / 2));
  bg.setAttribute('cy', String(size / 2));
  bg.setAttribute('r', String(r));
  bg.setAttribute('fill', 'none');
  bg.setAttribute('stroke', 'var(--track)');
  bg.setAttribute('stroke-width', '10');

  const fg = document.createElementNS(ns, 'circle');
  fg.setAttribute('cx', String(size / 2));
  fg.setAttribute('cy', String(size / 2));
  fg.setAttribute('r', String(r));
  fg.setAttribute('fill', 'none');
  fg.setAttribute('stroke', color);
  fg.setAttribute('stroke-width', '10');
  fg.setAttribute('stroke-linecap', 'round');
  fg.setAttribute('stroke-dasharray', String(circ));
  fg.setAttribute('stroke-dashoffset', String(offset));
  fg.setAttribute('transform', `rotate(-90 ${size / 2} ${size / 2})`);

  const txt = document.createElementNS(ns, 'text');
  txt.setAttribute('x', '50%');
  txt.setAttribute('y', '48%');
  txt.setAttribute('text-anchor', 'middle');
  txt.setAttribute('dominant-baseline', 'middle');
  txt.setAttribute('font-size', '24');
  txt.setAttribute('font-weight', '700');
  txt.setAttribute('fill', 'var(--text)');
  txt.textContent = `${Math.round(val)}`;

  const sub = document.createElementNS(ns, 'text');
  sub.setAttribute('x', '50%');
  sub.setAttribute('y', '66%');
  sub.setAttribute('text-anchor', 'middle');
  sub.setAttribute('font-size', '10');
  sub.setAttribute('fill', 'var(--muted)');
  sub.textContent = `${label} / 100`;

  svg.append(bg, fg, txt, sub);
  return svg;
}

function svgTrendChart(points) {
  if (!points || points.length < 2) {
    return el('p.small.muted', { text: 'Complete at least 2 mock interviews to visualize your score trend over time.' });
  }
  const w = 640;
  const h = 190;
  const padL = 36;
  const padR = 18;
  const padT = 18;
  const padB = 30;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  svg.style.width = '100%';
  svg.style.height = 'auto';

  [0, 25, 50, 75, 100].forEach(val => {
    const y = padT + plotH - (val / 100) * plotH;
    const line = document.createElementNS(ns, 'line');
    line.setAttribute('x1', String(padL));
    line.setAttribute('x2', String(w - padR));
    line.setAttribute('y1', String(y));
    line.setAttribute('y2', String(y));
    line.setAttribute('stroke', 'var(--grid-line)');
    line.setAttribute('stroke-dasharray', val === 0 ? '' : '3 3');

    const lbl = document.createElementNS(ns, 'text');
    lbl.setAttribute('x', String(padL - 6));
    lbl.setAttribute('y', String(y + 3));
    lbl.setAttribute('text-anchor', 'end');
    lbl.setAttribute('font-size', '10');
    lbl.setAttribute('fill', 'var(--muted)');
    lbl.textContent = String(val);

    svg.append(line, lbl);
  });

  const coords = points.map((p, idx) => {
    const x = padL + (idx / Math.max(1, points.length - 1)) * plotW;
    const y = padT + plotH - (Math.max(0, Math.min(100, Number(p.overall_score || 0))) / 100) * plotH;
    return { x, y, p, idx };
  });

  const poly = document.createElementNS(ns, 'polyline');
  poly.setAttribute('fill', 'none');
  poly.setAttribute('stroke', 'var(--series-1)');
  poly.setAttribute('stroke-width', '2.5');
  poly.setAttribute('stroke-linejoin', 'round');
  poly.setAttribute('points', coords.map(c => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' '));
  svg.append(poly);

  for (const c of coords) {
    const dot = document.createElementNS(ns, 'circle');
    dot.setAttribute('cx', c.x.toFixed(1));
    dot.setAttribute('cy', c.y.toFixed(1));
    dot.setAttribute('r', '4.5');
    dot.setAttribute('fill', 'var(--series-1)');
    dot.setAttribute('stroke', '#fff');
    dot.setAttribute('stroke-width', '1.5');
    const title = document.createElementNS(ns, 'title');
    title.textContent = `#${c.idx + 1} ${c.p.category_name}: ${c.p.overall_score}/100`;
    dot.append(title);

    const xLbl = document.createElementNS(ns, 'text');
    xLbl.setAttribute('x', c.x.toFixed(1));
    xLbl.setAttribute('y', String(h - 8));
    xLbl.setAttribute('text-anchor', 'middle');
    xLbl.setAttribute('font-size', '10');
    xLbl.setAttribute('fill', 'var(--muted)');
    xLbl.textContent = `#${c.idx + 1}`;

    svg.append(dot, xLbl);
  }

  return svg;
}

/** How the answer was given: length, pace, filler words and structure. Not part of the score. */
function deliveryBlock(d) {
  if (!d) return null;
  return el('div.mi-eval-block', {},
    el('div.eyebrow', { text: 'How you said it' }),
    el('div.row.wrap', { style: { gap: '6px', margin: '7px 0 0' } },
      el('span.badge', { text: `${d.words} words` }),
      d.pace !== null ? el('span.badge', { text: `${d.pace} words a minute` }) : null,
      d.filler_total ? el('span.badge.badge-ochre', { text: `${d.filler_total} filler word${d.filler_total === 1 ? '' : 's'}` }) : null,
      d.parts.map(p => el(`span.badge.${p.found ? 'badge-green' : 'badge-ochre'}`, { text: p.found ? `✓ ${p.name}` : `No clear ${p.name.toLowerCase()}` }))
    ),
    d.tips.length
      ? el('ul.mi-list', {}, d.tips.map(t => el('li', { text: t })))
      : el('p.small', { style: { margin: '6px 0 0' }, text: 'Good length and structure.' })
  );
}

/* A simple shape for the answer. It gives away nothing about the content. */
const PLANS = {
  story: ['Situation: where and when was it?', 'Task: what did you have to do?', 'Action: what did you do yourself?', 'Result: how did it end, and what did you learn?'],
  hr: ['Answer the question in one sentence.', 'Give a real example from college, a project or a job.', 'Connect it to this role.'],
  aptitude: ['Say what is given and what is asked.', 'Work through it one step at a time, out loud.', 'State the answer, then check that it makes sense.'],
  general: ['Start with a one-sentence definition or direct answer.', 'Explain how it works, or your steps in order.', 'Give an example from a project or daily work.', 'Finish with a limit, a risk or a trade-off.']
};
function planFor(q, categoryName) {
  if (/tell me about a time|describe a time|describe a challenging/i.test(q.question_text)) return PLANS.story;
  const area = `${q.round_name} ${categoryName}`.toLowerCase();
  if (/aptitude|logic|quant|reasoning/.test(area)) return PLANS.aptitude;
  if (/\bhr\b|behavio/.test(area)) return PLANS.hr;
  return PLANS.general;
}

function renderEvaluationCard(ev, q, delivery) {
  if (!ev) return null;
  if (ev.verdict === 'skipped') {
    return el('div.mi-eval-card.skipped', {},
      el('div.row.between', {},
        el('span.small.muted', { text: 'Question skipped — no score recorded.' }),
        verdictBadge('skipped')
      ),
      ev.stronger_answer ? el('div.mi-eval-block', { style: { marginTop: '8px' } },
        el('div.eyebrow', { text: 'Suggested reference answer' }),
        el('p.small', { style: { margin: '4px 0 0' }, text: ev.stronger_answer })
      ) : null
    );
  }

  const criteria = [
    ['Relevance', ev.relevance_score],
    ['Technical correctness', ev.technical_score],
    ['Explanation quality', ev.explanation_score],
    ['Communication clarity', ev.communication_score],
    ['Problem solving', ev.problem_solving_score]
  ];

  const mistakes = ev.mistakes || [];
  const missing = ev.missing_points || [];
  const improvements = ev.improvements || [];

  return el('div.mi-eval-card', {},
    el('div.row.between.wrap', { style: { marginBottom: '10px' } },
      el('div.row.wrap', { style: { gap: '8px' } },
        el(`span.match-pill.${scoreTier(ev.overall_score)}`, { text: `Score: ${Math.round(ev.overall_score)}/100` }),
        verdictBadge(ev.verdict),
        q?.topic ? el('span.badge', { text: q.topic }) : null
      ),
      el('span.tiny.muted', { text: ev.evaluator_source === 'ai' ? 'AI evaluated' : 'Rubric evaluated' })
    ),

    el('div.bars', { style: { marginBottom: '12px' } }, criteria.map(([lbl, val]) =>
      el('div.bar-row', {},
        el('span.small', { text: lbl }),
        el('div.bar-track', {}, el('div.bar-fill', { style: { width: `${Math.round(val || 0)}%` } })),
        el('span.mono.right.small', { text: `${Math.round(val || 0)}%` })
      )
    )),

    el('div.mi-eval-block', {},
      el('div.eyebrow', { text: 'Positive feedback' }),
      el('p.small', { style: { margin: '4px 0 0' }, text: ev.positive_feedback })
    ),

    mistakes.length ? el('div.mi-eval-block.warn', {},
      el('div.eyebrow', { text: 'Identified mistakes' }),
      el('ul.mi-list', {}, mistakes.map(m => el('li', { text: m })))
    ) : null,

    missing.length ? el('div.mi-eval-block', {},
      el('div.eyebrow', { text: 'Missing important points' }),
      el('ul.mi-list', {}, missing.map(m => el('li', { text: m })))
    ) : null,

    deliveryBlock(delivery),

    improvements.length ? el('div.mi-eval-block', {},
      el('div.eyebrow', { text: 'Suggested improvements' }),
      el('ul.mi-list', {}, improvements.map(m => el('li', { text: m })))
    ) : null,

    ev.stronger_answer ? el('div.mi-eval-block.strong-ex', {},
      el('div.eyebrow', { text: 'Example of a stronger answer' }),
      el('p.small', { style: { margin: '4px 0 0', lineHeight: '1.55' }, text: ev.stronger_answer })
    ) : null
  );
}

/* ==========================================================================
   1. Student AI Mock Interview Hub (#/mock-interviews)
   ========================================================================== */
export async function mockInterviewHubView({ query }) {
  const [opts, dash] = await Promise.all([
    api.get('/mock-interviews/options'),
    api.get('/mock-interviews/dashboard')
  ]);

  let mode = query.mode === 'company' ? 'company' : 'standard';
  let selectedCatId = opts.categories[0]?.id || null;
  let selectedDriveId = opts.company_drives[0]?.drive_id || null;
  let selectedDiff = 'Intermediate';
  let selectedDuration = Number(opts.settings?.default_duration_minutes || 15);
  let selectedQCount = Number(opts.settings?.default_question_count || 6);
  let feedbackMode = 'each';
  const focusTopics = new Set();

  const rolePreset = select('role_preset', [
    ...opts.target_roles.map(r => [r, r]),
    ['__custom', 'Other / custom role…']
  ], opts.target_roles[0] || 'Software Engineer');
  const customRoleBox = input('custom_role', {
    placeholder: 'Enter target job role (e.g. Cloud Security Intern)',
    class: 'hidden'
  });
  rolePreset.addEventListener('change', () => {
    customRoleBox.classList.toggle('hidden', rolePreset.value !== '__custom');
  });

  const launcherBody = el('div.stack');
  const modeStdBtn = el('button.active', { type: 'button', text: '🎙️ By category' });
  const modeCompBtn = el('button', { type: 'button', text: '🏢 For a company' });
  const step = (n, text) => el('div.step-title', {}, el('span', { text: String(n) }), text);

  const checkMark = () => { const n = icon('check-circle'); n.classList.add('mi-check'); return n; };

  function renderLauncher() {
    modeStdBtn.classList.toggle('active', mode === 'standard');
    modeStdBtn.setAttribute('aria-pressed', String(mode === 'standard'));
    modeCompBtn.setAttribute('aria-pressed', String(mode !== 'standard'));
    modeCompBtn.classList.toggle('active', mode === 'company');

    const diffSel = select('difficulty', opts.difficulties, selectedDiff, {
      onchange: (e) => { selectedDiff = e.target.value; }
    });
    const durSel = select('duration_minutes', opts.durations.map(d => [d, `${d} minutes`]), selectedDuration, {
      onchange: (e) => { selectedDuration = Number(e.target.value); }
    });
    const qCountSel = select('question_count', [
      [4, '4 (quick)'],
      [6, '6 (standard)'],
      [8, '8 (deep)'],
      [10, '10 (full)']
    ], selectedQCount, {
      onchange: (e) => { selectedQCount = Number(e.target.value); }
    });

    const feedbackSel = select('feedback_mode', [
      ['each', 'After every question (learning)'],
      ['end', 'Only at the end (like a real interview)']
    ], feedbackMode, { onchange: (e) => { feedbackMode = e.target.value; } });
    const feedbackField = field('When do you want feedback?', feedbackSel);

    if (mode === 'standard') {
      const topics = opts.categories.find(c => Number(c.id) === Number(selectedCatId))?.subtopics || [];
      const topicPicker = topics.length ? el('div.field', { role: 'group', 'aria-label': 'Topics to focus on' },
        el('span.mi-topics-title', { text: 'Topics to focus on (optional)' }),
        el('div.mi-topics', {}, topics.map(t => el('button', {
          type: 'button',
          class: `mi-topic${focusTopics.has(t) ? ' selected' : ''}`,
          'aria-pressed': String(focusTopics.has(t)),
          text: t,
          onclick: (e) => {
            const on = !focusTopics.has(t);
            if (on) focusTopics.add(t); else focusTopics.delete(t);
            e.currentTarget.classList.toggle('selected', on);
            e.currentTarget.setAttribute('aria-pressed', String(on));
          }
        }))),
        el('span.hint', { text: 'Questions on these topics come first. Choose none to cover everything.' })
      ) : null;
      const catCards = el('div.grid.grid-3', { style: { gap: '12px' } }, opts.categories.map(cat => {
        const isSel = Number(cat.id) === Number(selectedCatId);
        return el('button', {
          type: 'button',
          class: `card card-tight mi-cat-card${isSel ? ' selected' : ''}`,
          'aria-pressed': String(isSel),
          onclick: () => {
            if (Number(selectedCatId) !== Number(cat.id)) focusTopics.clear();
            selectedCatId = cat.id;
            renderLauncher();
          }
        },
          el('span.mi-cat-head', {},
            el('span.link-ico', {}, glyphIcon(cat.icon || '🎙️') || cat.icon),
            el('strong', { text: cat.name }),
            checkMark()
          ),
          cat.description ? el('p.small.muted', { text: cat.description }) : null,
          cat.subtopics?.length ? el('span.tag-list', {},
            cat.subtopics.slice(0, 3).map(st => el('span.badge', { text: st }))
          ) : null
        );
      }));

      launcherBody.replaceChildren(
        step(1, 'Role and settings'),
        el('div.grid.grid-2', {},
          field('Target job role', el('div.stack-sm', {}, rolePreset, customRoleBox)),
          el('div.grid.grid-3', {},
            field('Difficulty', diffSel),
            field('Duration', durSel),
            field('Questions', qCountSel)
          )
        ),
        el('div.grid.grid-2', {}, feedbackField),
        step(2, 'What would you like to practise?'),
        catCards,
        ...(topicPicker ? [topicPicker] : [])
      );
    } else {
      const drives = opts.company_drives || [];
      if (!drives.length) {
        launcherBody.replaceChildren(
          emptyState('🏢', 'No company drives yet',
            'Company interviews use job descriptions from the portal. Practise by category instead.')
        );
        return;
      }

      const driveSel = select('drive_id', drives.map(d => [
        d.drive_id,
        `${d.company_name} — ${d.role_title} (${d.drive_status})`
      ]), selectedDriveId, {
        onchange: (e) => { selectedDriveId = Number(e.target.value); renderLauncher(); }
      });

      const currentDrive = drives.find(d => Number(d.drive_id) === Number(selectedDriveId)) || drives[0];
      const reqSkills = String(currentDrive.required_skills || '').split(/[,;\n|/]+/).map(s => s.trim()).filter(Boolean);

      launcherBody.replaceChildren(
        step(1, 'Company and settings'),
        el('div.grid.grid-2', {},
          field('Company and role', driveSel, 'Questions are practice prompts based on the job description in this portal. They are not real company questions.'),
          el('div.grid.grid-3', {},
            field('Difficulty', diffSel),
            field('Duration', durSel),
            field('Questions', qCountSel)
          )
        ),
        el('div.grid.grid-2', {}, feedbackField),
        el('div.card.card-tight', { style: { background: 'var(--surface-2)' } },
          el('div.row.between.wrap', { style: { marginBottom: '6px' } },
            el('strong', { text: `${currentDrive.company_name} · ${currentDrive.role_title}` }),
            el('span.badge.badge-ink', { text: currentDrive.company_industry || currentDrive.role_type })
          ),
          currentDrive.description ? el('p.small.muted', { text: currentDrive.description.slice(0, 260) }) : null,
          el('div.row.wrap', { style: { gap: '6px', marginBottom: '8px' } },
            el('span.small.muted', { text: 'Rounds' }),
            currentDrive.rounds_list.map((r, i) => el('span.badge.badge-ink', { text: `${i + 1}. ${r}` }))
          ),
          reqSkills.length ? el('div.row.wrap', { style: { gap: '5px' } },
            el('span.small.muted', { text: 'Skills' }),
            reqSkills.map(s => el('span.badge.badge-green', { text: s }))
          ) : null
        )
      );
    }
  }

  modeStdBtn.addEventListener('click', () => { mode = 'standard'; renderLauncher(); });
  modeCompBtn.addEventListener('click', () => { mode = 'company'; renderLauncher(); });
  renderLauncher();

  const startBtn = el('button.btn.btn-primary', {
    text: 'Start interview',
    onclick: async () => {
      const targetRole = rolePreset.value === '__custom' ? customRoleBox.value.trim() : rolePreset.value;
      if (mode === 'standard' && !targetRole) {
        return toast('Please enter your target job role.', 'error');
      }
      startBtn.disabled = true;
      startBtn.textContent = 'Preparing your interviewer…';
      try {
        const res = await api.post('/mock-interviews/start', {
          mode,
          category_id: mode === 'standard' ? selectedCatId : null,
          drive_id: mode === 'company' ? selectedDriveId : null,
          target_role: mode === 'standard' ? targetRole : undefined,
          difficulty: selectedDiff,
          duration_minutes: selectedDuration,
          question_count: selectedQCount,
          feedback_mode: feedbackMode,
          focus_topics: mode === 'standard' ? [...focusTopics] : []
        });
        navigate(`/mock-interviews/session/${res.interview.id}`);
      } catch (e) {
        toast(e.message, 'error');
        startBtn.disabled = false;
        setLabel(startBtn, 'Start interview');
      }
    }
  });

  const s = dash.summary;

  return el('div.page', {},
    el('div.page-head', {},
      el('div.row.between.wrap', {},
        el('div', {},
          el('h1', { text: 'AI mock interview' }),
          el('p.muted', { text: 'Answer by voice or text. Questions get harder or easier to match your answers.' })
        ),
        el('div.row.wrap', {},
          el('span.badge.badge-ink', { text: opts.settings?.ai_active ? '🤖 Live AI connected' : '🧠 Built-in interviewer' }),
          opts.settings?.allow_voice_answers ? el('span.badge.badge-green', { text: '🎙️ Voice answers on' }) : null
        )
      )
    ),

    interviewSubNav('/mock-interviews'),
    disclaimerBanner(opts.disclaimer),

    dash.in_progress ? el('div.notice.notice-warn', { style: { marginBottom: '18px' } },
      el('div.row.between.wrap', {},
        el('span', {},
          el('strong', { text: 'Interview in progress: ' }),
          `${dash.in_progress.category_name} for ${dash.in_progress.target_role}`
        ),
        el('a.btn.btn-sm.btn-primary', { href: `#/mock-interviews/session/${dash.in_progress.id}`, text: 'Resume session →' })
      )
    ) : null,

    el('div.stat-strip', { style: { marginBottom: '22px' } },
      stat('Mock interviews', String(s.completed_attempts), `${s.total_attempts} total started`),
      stat('Average score', `${s.average_score}%`, `Best score: ${s.best_score}%`, 'accent'),
      stat('Technical avg', `${s.technical_avg}%`, `Problem-solving: ${s.problem_solving_avg}%`),
      stat('Communication avg', `${s.communication_avg}%`, 'Clarity and structure')
    ),

    el('div.card', { style: { marginBottom: '22px' } },
      el('div.row.between.wrap', { style: { marginBottom: '12px' } },
        el('div', {},
          el('h2', { text: 'Start an interview' }),
          el('p.small.muted', { style: { margin: '2px 0 0' }, text: 'Practise a topic, or rehearse the rounds for a company hiring on this portal.' })
        ),
        el('div.seg', { role: 'group', 'aria-label': 'Interview type' }, modeStdBtn, modeCompBtn)
      ),
      launcherBody,
      el('div.row.between.wrap', { style: { marginTop: '16px', paddingTop: '12px', borderTop: '1px solid var(--line-soft)' } },
        el('span.small.muted', { text: 'Timed, with follow-up questions. You can skip any question.' }),
        startBtn
      )
    ),

    el('div.grid.grid-2', {},
      el('div.card', {},
        el('div.card-head', {},
          el('h2', { text: 'Recent interviews' }),
          el('a.small', { href: '#/mock-interviews/history', text: 'History and comparison →' })
        ),
        dash.recent_attempts.length
          ? el('div.table-wrap', { style: { border: 0 } }, el('table', {},
            el('thead', {}, el('tr', {}, ['Role / Category', 'Mode', 'Score', 'When', ''].map(h => el('th', { text: h })))),
            el('tbody', {}, dash.recent_attempts.slice(0, 5).map(a => el('tr', {},
              el('td', {},
                el('div.name', { text: a.target_role }),
                el('div.tiny.muted', { text: `${a.category_name} · ${a.difficulty}` })
              ),
              el('td', {}, el('span.badge', { text: a.mode === 'company' ? 'Company' : 'Standard' })),
              el('td.mono', {}, a.status === 'in_progress'
                ? el('span.badge.badge-ochre', { text: 'Active' })
                : el(`span.match-pill.${scoreTier(a.overall_score)}`, { text: `${Math.round(a.overall_score || 0)}%` })),
              el('td.tiny.muted.nowrap', { text: relative(a.created_at) }),
              el('td.right', {},
                a.status === 'in_progress'
                  ? el('a.btn.btn-sm.btn-primary', { href: `#/mock-interviews/session/${a.id}`, text: 'Resume' })
                  : el('a.btn.btn-sm', { href: `#/mock-interviews/report/${a.id}`, text: 'Report' })
              )
            )))
          ))
          : emptyState('🎤', 'No mock interviews yet', 'Start your first session above to track your readiness.')
      ),

      el('div.card', {},
        el('div.card-head', {},
          el('h2', { text: 'What to work on' }),
          el('a.small', { href: '#/mock-interviews/roadmap', text: 'Open roadmap →' })
        ),
        dash.weak_topics.length
          ? el('div.row.wrap', { style: { gap: '6px', marginBottom: '12px' } },
            dash.weak_topics.map(t => el('span.badge.badge-ochre', { text: t }))
          )
          : null,
        el('ul.mi-list', { style: { marginBottom: '12px' } },
          dash.suggestions.map(sg => el('li', { text: sg }))
        ),
        dash.roadmap_links?.length ? el('div.link-list', {},
          dash.roadmap_links.slice(0, 4).map(lk => linkRow({ href: lk.href, glyph: 'book', title: lk.title, sub: sentence(lk.kind) }))
        ) : null
      )
    )
  );
}

/* ==========================================================================
   2. Conversational AI Interview Room (#/mock-interviews/session/:id)
   ========================================================================== */
export async function mockInterviewRoomView({ params }) {
  let data = await api.get(`/mock-interviews/${params.id}`);
  if (data.interview.status !== 'in_progress') {
    navigate(`/mock-interviews/report/${params.id}`);
    return loading('Opening final report…');
  }

  let remainingSec = Number(data.remaining_seconds || 0);
  let questionStartTime = Date.now();
  let answerMode = 'text';
  let recognition = null;
  let isRecording = false;
  let rawVoiceTranscript = '';
  let speakingMs = 0;      // time with the microphone on, for the speaking pace
  let speakingSince = 0;
  const pauseSpeaking = () => { if (speakingSince) speakingMs += Date.now() - speakingSince; speakingSince = 0; };
  let lastEvalShownForQ = null;
  let readAloudEnabled = false;

  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition || null;

  const timerNode = el('span.mono.mi-timer');
  const progressText = el('span.small.mono');
  const progressBar = el('div.bar-fill');
  const chatFeed = el('div.mi-chat-feed');
  const consoleHost = el('div.mi-answer-console');

  function formatTime(secs) {
    const s = Math.max(0, Math.floor(secs));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  function speakText(text) {
    if (!('speechSynthesis' in window) || !text) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 1.0;
    window.speechSynthesis.speak(utter);
  }

  function stopVoice() {
    if (recognition && isRecording) {
      try { recognition.stop(); } catch { /* ignore */ }
    }
    isRecording = false;
    pauseSpeaking();
  }

  const cleanup = () => {
    clearInterval(timerId);
    stopVoice();
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    window.removeEventListener('hashchange', cleanup);
  };
  window.addEventListener('hashchange', cleanup);

  const timerId = setInterval(async () => {
    remainingSec = Math.max(0, remainingSec - 1);
    setLabel(timerNode, `⏱ ${formatTime(remainingSec)}`);
    timerNode.className = `mono mi-timer${remainingSec <= 60 ? ' critical' : remainingSec <= 180 ? ' warn' : ''}`;
    if (remainingSec <= 0) {
      cleanup();
      toast('Time is up — finalizing your interview report.');
      const finish = async () => {
        if (!timerNode.isConnected) return;
        try {
          await api.post(`/mock-interviews/${params.id}/finish`, { timed_out: true });
        } catch (e) {
          if (e.unanswered) { setLabel(timerNode, 'Time is up. Waiting for the connection…'); tryLater(e, finish); return; }
        }
        navigate(`/mock-interviews/report/${params.id}`);
      };
      finish();
    }
  }, 1000);
  setLabel(timerNode, `⏱ ${formatTime(remainingSec)}`);

  function renderChatAndControls() {
    const iv = data.interview;
    const qs = data.questions || [];
    const ansMap = data.answers_by_question || {};
    const evalMap = data.evaluations_by_question || {};
    const currentQ = data.current_question;

    const answeredCount = qs.filter(q => q.status !== 'asked').length;
    const totalPlanned = Number(iv.total_questions_planned || qs.length || 1);
    const activeNum = currentQ ? currentQ.question_number : qs.length;
    const pct = Math.min(100, Math.round((answeredCount / totalPlanned) * 100));

    progressText.textContent = `Question ${activeNum} of ${totalPlanned}`;
    progressBar.style.width = `${Math.max(8, pct)}%`;

    chatFeed.replaceChildren();
    qs.forEach(q => {
      const ans = ansMap[q.id];
      const ev = evalMap[q.id];

      // AI Interviewer Bubble
      chatFeed.append(
        el('div.mi-bubble.ai', {},
          el('div.mi-avatar', { 'aria-hidden': 'true' }, icon('bot')),
          el('div.mi-bubble-body', {},
            el('div.row.between.wrap', { style: { marginBottom: '6px' } },
              el('div.row.wrap', { style: { gap: '6px' } },
                el('span.badge.badge-ink', { text: `Q${q.question_number}` }),
                el('span.badge', { text: q.round_name }),
                el('span.badge.badge-ochre', { text: q.topic }),
                q.question_type === 'followup' ? el('span.badge.badge-green', { text: 'Follow-up' }) : null
              ),
              ('speechSynthesis' in window) ? el('button.btn.btn-sm.btn-ghost', {
                text: '🔊 Listen',
                onclick: () => speakText(`${q.interviewer_prompt} ${q.question_text}`)
              }) : null
            ),
            el('p.small.muted', { style: { margin: '0 0 6px' }, text: q.interviewer_prompt }),
            el('div', { style: { fontWeight: '600', fontSize: '1rem', lineHeight: '1.45' }, text: q.question_text })
          )
        )
      );

      // Student Answer Bubble (if answered or skipped)
      if (ans) {
        chatFeed.append(
          el('div.mi-bubble.student', {},
            el('div.mi-bubble-body', {},
              el('div.row.between', { style: { marginBottom: '4px' } },
                el('strong.small', { text: ans.is_skipped ? 'Skipped' : `Your answer (${ans.answer_mode === 'voice' ? 'spoken' : 'typed'})` }),
                el('span.tiny.muted', { text: ans.response_seconds ? `${ans.response_seconds}s` : '' })
              ),
              ans.is_skipped
                ? el('p.small.muted', { style: { margin: 0, fontStyle: 'italic' }, text: 'You skipped this question.' })
                : el('p.small', { style: { margin: 0, whiteSpace: 'pre-wrap' }, text: ans.answer_text })
            )
          )
        );
      }

      // AI Evaluation Card
      if (ev) {
        chatFeed.append(renderEvaluationCard(ev, q, data.delivery_by_question?.[q.id]));
      }
    });

    if (readAloudEnabled && currentQ && !ansMap[currentQ.id]) {
      speakText(`${currentQ.interviewer_prompt} ${currentQ.question_text}`);
    }

    // Answer Console
    if (!currentQ || iv.status !== 'in_progress') {
      consoleHost.replaceChildren(
        el('div.card', { style: { textAlign: 'center' } },
          el('h3', { text: 'Interview complete' }),
          el('p.small.muted', { text: 'You have answered every question. Your report is ready.' }),
          el('a.btn.btn-primary', { href: `#/mock-interviews/report/${iv.id}`, text: 'View report' })
        )
      );
      return;
    }

    // If we just evaluated the previous question and a new next_question is waiting, render active input for currentQ
    const answerBox = textarea('answer_text', {
      rows: 5,
      placeholder: answerMode === 'voice'
        ? 'Speak using the microphone above or edit your transcribed answer here before submitting…'
        : 'Type your structured answer here. Include clear reasoning and an example where helpful…'
    });
    const wordCounter = el('span.tiny.muted', { text: '0 words · 0 chars' });
    const updateCounter = () => {
      const txt = answerBox.value.trim();
      const wc = txt ? txt.split(/\s+/).length : 0;
      wordCounter.textContent = `${wc} word${wc === 1 ? '' : 's'} · ${answerBox.value.length} chars`;
    };
    answerBox.addEventListener('input', updateCounter);

    const textTabBtn = el('button', {
      type: 'button',
      class: answerMode === 'text' ? 'active' : '',
      text: '⌨️ Type'
    });
    const voiceTabBtn = el('button', {
      type: 'button',
      class: answerMode === 'voice' ? 'active' : '',
      text: '🎙️ Speak'
    });

    const voicePanel = el('div.mi-voice-panel');
    const interimLine = el('div.tiny.muted', { style: { minHeight: '18px', fontStyle: 'italic' } });
    const micStatus = el('span.small', { text: SpeechRec ? 'Ready to record' : 'Voice recognition not supported in this browser' });
    const recordBtn = el('button.btn.btn-sm.btn-primary', { type: 'button', text: '🎙️ Start recording' });
    const clearVoiceBtn = el('button.btn.btn-sm', {
      type: 'button',
      text: 'Clear text',
      onclick: () => {
        answerBox.value = '';
        rawVoiceTranscript = '';
        speakingMs = 0;
        if (speakingSince) speakingSince = Date.now();
        interimLine.textContent = '';
        updateCounter();
      }
    });

    function syncVoiceUI() {
      voicePanel.classList.toggle('hidden', answerMode !== 'voice');
      textTabBtn.classList.toggle('active', answerMode === 'text');
      voiceTabBtn.classList.toggle('active', answerMode === 'voice');
      textTabBtn.setAttribute('aria-pressed', String(answerMode === 'text'));
      voiceTabBtn.setAttribute('aria-pressed', String(answerMode === 'voice'));
      if (!SpeechRec) {
        recordBtn.disabled = true;
        micStatus.textContent = 'Web Speech API is unavailable in this browser. Please type or paste your answer below.';
      } else if (isRecording) {
        setLabel(recordBtn, '⏹ Stop recording');
        recordBtn.className = 'btn.btn-sm.btn-danger'.replace(/\./g, ' ');
        micStatus.innerHTML = '<span class="mi-rec-dot"></span> Listening… speak clearly into your microphone';
      } else {
        setLabel(recordBtn, '🎙️ Start recording');
        recordBtn.className = 'btn btn-sm btn-primary';
        micStatus.textContent = answerBox.value.trim()
          ? 'Recording stopped — you can edit the transcription below before submitting.'
          : 'Select Start recording, then speak your answer.';
      }
    }

    recordBtn.addEventListener('click', () => {
      if (!SpeechRec) return;
      if (isRecording) {
        stopVoice();
        syncVoiceUI();
        return;
      }

      try {
        recognition = new SpeechRec();
        recognition.lang = 'en-IN';
        recognition.interimResults = true;
        recognition.continuous = true;

        recognition.onstart = () => {
          isRecording = true;
          speakingSince = Date.now();
          syncVoiceUI();
        };
        recognition.onresult = (event) => {
          let interim = '';
          let finalAddition = '';
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const tr = event.results[i][0]?.transcript || '';
            if (event.results[i].isFinal) {
              finalAddition += (finalAddition ? ' ' : '') + tr.trim();
            } else {
              interim += tr;
            }
          }
          if (finalAddition) {
            rawVoiceTranscript = [rawVoiceTranscript, finalAddition].filter(Boolean).join(' ');
            const cur = answerBox.value.trim();
            answerBox.value = cur ? `${cur} ${finalAddition}` : finalAddition;
            updateCounter();
          }
          interimLine.textContent = interim ? `Hearing: "${interim}"` : '';
        };
        recognition.onerror = (ev) => {
          isRecording = false;
          pauseSpeaking();
          interimLine.textContent = '';
          if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
            toast('Microphone permission was denied. Allow mic access or switch to Text Answer.', 'error');
            micStatus.textContent = 'Microphone permission denied. Type your answer below or enable mic access.';
          } else if (ev.error === 'audio-capture') {
            toast('No microphone detected. Please check your audio device or use Text Answer.', 'error');
          } else if (ev.error !== 'no-speech' && ev.error !== 'aborted') {
            toast(`Voice recognition error (${ev.error}). You can type or edit below.`, 'error');
          }
          syncVoiceUI();
        };
        recognition.onend = () => {
          isRecording = false;
          pauseSpeaking();
          interimLine.textContent = '';
          syncVoiceUI();
        };

        recognition.start();
      } catch (e) {
        isRecording = false;
        toast('Could not start voice recognition. Using text input instead.', 'error');
        syncVoiceUI();
      }
    });

    voicePanel.append(
      el('div.row.between.wrap', {},
        el('div.row', { style: { gap: '8px' } }, recordBtn, clearVoiceBtn),
        micStatus
      ),
      interimLine
    );

    textTabBtn.addEventListener('click', () => { stopVoice(); answerMode = 'text'; syncVoiceUI(); });
    voiceTabBtn.addEventListener('click', () => { answerMode = 'voice'; syncVoiceUI(); });
    syncVoiceUI();

    const submitBtn = el('button.btn.btn-primary', {
      text: 'Submit answer',
      onclick: async () => {
        stopVoice();
        const txt = answerBox.value.trim();
        if (txt.length < 2) return toast('Please enter or record an answer before submitting.', 'error');
        submitBtn.disabled = true;
        skipBtn.disabled = true;
        submitBtn.textContent = iv.feedback_mode === 'end' ? 'Saving answer…' : 'Evaluating answer…';

        try {
          const elapsed = Math.max(1, Math.round((Date.now() - questionStartTime) / 1000));
          const res = await api.post(`/mock-interviews/${iv.id}/answer`, {
            question_id: currentQ.id,
            answer_mode: answerMode,
            answer_text: txt,
            raw_transcript: rawVoiceTranscript,
            response_seconds: elapsed,
            speaking_seconds: Math.round(speakingMs / 1000)
          });

          // Refresh session state
          data = await api.get(`/mock-interviews/${iv.id}`);
          remainingSec = Number(data.remaining_seconds || remainingSec);
          questionStartTime = Date.now();
          rawVoiceTranscript = '';
          speakingMs = 0;
          lastEvalShownForQ = currentQ.id;

          if (res.is_complete) {
            toast('Interview complete! Generating your performance report.');
            cleanup();
            navigate(`/mock-interviews/report/${iv.id}`);
            return;
          }
          renderChatAndControls();
          // Scroll smoothly toward the latest evaluation & new question
          setTimeout(() => consoleHost.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 80);
        } catch (e) {
          toast(e.message, 'error');
          submitBtn.disabled = false;
          skipBtn.disabled = false;
          setLabel(submitBtn, 'Submit answer');
        }
      }
    });

    const skipBtn = el('button.btn', {
      text: 'Skip question',
      onclick: async () => {
        stopVoice();
        skipBtn.disabled = true;
        submitBtn.disabled = true;
        try {
          const res = await api.post(`/mock-interviews/${iv.id}/answer`, {
            question_id: currentQ.id,
            skip: true
          });
          if (res.is_complete) {
            cleanup();
            navigate(`/mock-interviews/report/${iv.id}`);
            return;
          }
          data = await api.get(`/mock-interviews/${iv.id}`);
          questionStartTime = Date.now();
          rawVoiceTranscript = '';
          speakingMs = 0;
          renderChatAndControls();
        } catch (e) {
          toast(e.message, 'error');
          skipBtn.disabled = false;
          submitBtn.disabled = false;
        }
      }
    });

    consoleHost.replaceChildren(
      el('div.card', {},
        el('div.row.between.wrap', { style: { marginBottom: '10px' } },
          el('div.seg', { role: 'group', 'aria-label': 'How to answer' }, textTabBtn, voiceTabBtn),
          wordCounter
        ),
        el('details.mi-plan', {},
          el('summary', { text: 'Help me plan my answer' }),
          el('ol.mi-list', {}, planFor(currentQ, iv.category_name).map(p => el('li', { text: p })))
        ),
        voicePanel,
        answerBox,
        el('div.row.between.wrap', { style: { marginTop: '12px' } },
          el('span.tiny.muted', { text: `Aim for about ${Math.max(1, Math.round(Number(iv.duration_minutes) / totalPlanned))} min on each question. You can edit a spoken answer before you submit it.` }),
          el('div.row', { style: { gap: '8px' } }, skipBtn, submitBtn)
        )
      )
    );
  }

  renderChatAndControls();

  const endBtn = el('button.btn.btn-sm.btn-danger', {
    text: 'Finish early',
    onclick: () => confirmAction({
      title: 'Finish interview early?',
      message: 'Your answered questions will be compiled into your final performance report immediately.',
      confirmLabel: 'Finish and view report',
      variant: 'primary',
      onConfirm: async () => {
        cleanup();
        await api.post(`/mock-interviews/${params.id}/finish`, {});
        navigate(`/mock-interviews/report/${params.id}`);
      }
    })
  });

  const autoVoiceToggle = ('speechSynthesis' in window) ? el('label.check.small', {},
    el('input', {
      type: 'checkbox',
      onchange: (e) => { readAloudEnabled = e.target.checked; }
    }),
    el('span', { text: 'Read questions aloud' })
  ) : null;

  return el('div.page', {},
    el('div.card.card-tight.mi-room-header', { style: { marginBottom: '14px' } },
      el('div.row.between.wrap', { style: { marginBottom: '10px' } },
        el('div', {},
          el('div.eyebrow', { text: `${data.interview.category_name} · ${data.interview.difficulty}` }),
          el('h2', { text: data.interview.target_role })
        ),
        el('div.row.wrap', { style: { gap: '10px' } },
          autoVoiceToggle,
          timerNode,
          endBtn
        )
      ),
      el('div.row.between', { style: { marginBottom: '6px' } },
        progressText,
        el('span.tiny.muted', { text: data.interview.company_name ? `Based on the ${data.interview.company_name} job description` : 'Questions adapt to your answers' })
      ),
      el('div.bar-track', {}, progressBar)
    ),

    disclaimerBanner(data.disclaimer),
    data.interview.feedback_mode === 'end'
      ? el('div.notice.notice-info', { style: { marginBottom: '18px' }, text: 'Real interview mode: your answers are marked now, and you see all the scores and feedback in the report at the end.' })
      : null,
    chatFeed,
    consoleHost
  );
}

/* ==========================================================================
   3. Final Interview Performance Report (#/mock-interviews/report/:id)
   ========================================================================== */
export async function mockInterviewReportView({ params }) {
  const data = await api.get(`/mock-interviews/${params.id}/report`);
  const iv = data.interview;
  const r = data.report;

  if (!r) {
    return el('div.page', {},
      emptyState('📊', 'Report not available yet', 'Complete the interview session first.',
        el('a.btn.btn-primary', { href: `#/mock-interviews/session/${iv.id}`, text: 'Return to interview' }))
    );
  }

  const qs = data.questions || [];
  const ansMap = data.answers_by_question || {};
  const evalMap = data.evaluations_by_question || {};
  const recs = r.recommendations || {};
  const mine = is.student();
  const deliveries = Object.values(data.delivery_by_question || {});
  const average = (list) => Math.round(list.reduce((a, b) => a + b, 0) / list.length);
  const paces = deliveries.map(d => d.pace).filter(p => p !== null);
  const fillerCount = deliveries.reduce((n, d) => n + d.filler_total, 0);
  const examples = deliveries.flatMap(d => d.parts).filter(p => p.name === 'Example');
  const commonTips = [...new Set(deliveries.flatMap(d => d.tips))].slice(0, 4);

  /** Answer one question again. The new score is shown here only; the report does not change. */
  function openRetry(q) {
    const box = textarea('retry_answer', { rows: 7, placeholder: 'Write your improved answer…' });
    const result = el('div', { 'aria-live': 'polite', style: { marginTop: '14px' } });
    const check = el('button.btn.btn-primary', {
      type: 'button', text: 'Check my answer',
      onclick: async () => {
        if (box.value.trim().length < 2) return toast('Write an answer first.', 'error');
        check.disabled = true;
        try {
          const res = await api.post(`/mock-interviews/${iv.id}/questions/${q.id}/retry`, { answer_text: box.value });
          const now = Math.round(res.evaluation.overall_score);
          const was = res.previous_score === null ? null : Math.round(res.previous_score);
          result.replaceChildren(
            el(`div.notice.${was === null || now >= was ? 'notice-ok' : 'notice-warn'}`, { style: { marginBottom: '12px' } },
              was === null ? `This answer scores ${now}/100. You skipped the question in the interview.`
                : now > was ? `Better: ${now}/100, up from ${was}.`
                  : now === was ? `Same score as before: ${now}/100.`
                    : `This answer scores ${now}/100. Your interview answer scored ${was}.`),
            renderEvaluationCard(res.evaluation, q, res.delivery)
          );
        } catch (e) { toast(e.message, 'error'); }
        check.disabled = false;
      }
    });
    modal({
      title: 'Try this question again', width: '720px',
      body: el('div.mi-retry', {},
        el('p', { style: { fontWeight: '600' }, text: q.question_text }),
        el('details.mi-plan', {},
          el('summary', { text: 'Help me plan my answer' }),
          el('ol.mi-list', {}, planFor(q, iv.category_name).map(p => el('li', { text: p })))),
        field('Your new answer', box, 'This is for practice. Your report and history stay the same.'),
        check, result),
      actions: [{ label: 'Close' }]
    });
  }

  const retakeBtn = el('button.btn.btn-primary', {
    text: '↻ Retake',
    onclick: async () => {
      try {
        const res = await api.post('/mock-interviews/start', {
          mode: iv.mode,
          category_id: iv.category_id,
          drive_id: iv.drive_id,
          target_role: iv.target_role,
          difficulty: iv.difficulty,
          duration_minutes: iv.duration_minutes,
          question_count: iv.total_questions_planned,
          feedback_mode: iv.feedback_mode,
          focus_topics: iv.focus_topics
        });
        navigate(`/mock-interviews/session/${res.interview.id}`);
      } catch (e) { toast(e.message, 'error'); }
    }
  });

  return el('div.page', {},
    el('div.page-head', {},
      el('div.row.between.wrap', {},
        el('div', {},
          el('h1', { text: 'Interview report' }),
          el('p.muted', { text: `${iv.target_role} · ${iv.category_name} · ${iv.difficulty} · ${dateTime(iv.completed_at || r.generated_at)}` })
        ),
        el('div.row.wrap', {},
          mine ? el('a.btn', { href: '#/mock-interviews/history', text: '← Interview history' }) : null,
          el('button.btn', { text: '🖨 Print', onclick: () => window.print() }),
          mine ? retakeBtn : null
        )
      )
    ),

    disclaimerBanner(r.disclaimer),

    data.answers_private ? el('div.notice.notice-warn', { style: { marginBottom: '16px' } },
      'Individual student answers are hidden by placement cell privacy settings. Aggregate scores and feedback remain visible.'
    ) : null,

    // Hero Score Card + Breakdown
    el('div.card', { style: { marginBottom: '20px' } },
      el('div.mi-report-hero', {},
        el('div.center', {},
          svgScoreRing(r.overall_score, 144, 'Overall'),
          el('div', { style: { marginTop: '8px' } },
            el(`span.match-pill.${scoreTier(r.overall_score)}`, {
              text: r.overall_score >= 75 ? 'Strong readiness' : r.overall_score >= 50 ? 'Developing readiness' : 'Needs focused practice'
            })
          )
        ),
        el('div.grow.stack', {},
          el('p', { style: { fontWeight: '550', margin: 0 }, text: r.summary_text }),
          el('div.stat-strip', {},
            stat('Answered', `${r.answered_count}/${r.total_questions}`, `${r.skipped_count} skipped`),
            stat('Strong answers', String(r.correct_count), '70% or above', 'accent'),
            stat('Partial', String(r.partially_correct_count), '42% to 69%'),
            stat('Needs work', String(r.needs_improvement_count), 'Below 42%')
          ),
          el('div.bars', {}, [
            ['Technical knowledge', r.technical_knowledge_score],
            ['Communication clarity', r.communication_score],
            ['Problem solving', r.problem_solving_score]
          ].map(([lbl, val]) => el('div.bar-row', {},
            el('span.small', { text: lbl }),
            el('div.bar-track', {}, el('div.bar-fill', { style: { width: `${Math.round(val || 0)}%` } })),
            el('span.mono.right.small', { text: `${Math.round(val || 0)}%` })
          )))
        )
      )
    ),

    // Company-Specific Readiness (if applicable)
    r.company_readiness ? el('div.card', { style: { marginBottom: '20px' } },
      el('div.card-head', {},
        el('div', {},
          el('div.eyebrow', { text: 'Company-specific preparation' }),
          el('h2', { text: `${r.company_readiness.company_name} — ${r.company_readiness.drive_title}` })
        ),
        el(`span.match-pill.${scoreTier(r.overall_score)}`, { text: r.company_readiness.readiness_level })
      ),
      el('div.grid.grid-2', {},
        el('div', {},
          el('div.eyebrow', { style: { marginBottom: '6px' }, text: 'Round-by-round simulation scores' }),
          el('div.bars', {}, (r.round_breakdown || []).map(rb => el('div.bar-row', {},
            el('span.small', { text: rb.round }),
            el('div.bar-track', {}, el('div.bar-fill', { style: { width: `${rb.average_score}%` } })),
            el('span.mono.right.small', { text: `${rb.average_score}%` })
          )))
        ),
        el('div', {},
          el('div.eyebrow', { style: { marginBottom: '6px' }, text: 'Required skills from portal JD' }),
          r.company_readiness.required_skills?.length
            ? el('div.row.wrap', { style: { gap: '6px' } },
              r.company_readiness.required_skills.map(sk => el('span.badge.badge-ink', { text: sk })))
            : el('p.small.muted', { text: 'No specific skill tags listed on the portal drive.' })
        )
      )
    ) : null,

    // Topic Performance & Per-Question Chart
    el('div.grid.grid-2', { style: { marginBottom: '20px' } },
      el('div.card', {},
        el('h2', { style: { marginBottom: '12px' }, text: 'Score by topic' }),
        r.category_breakdown?.length
          ? el('div.bars', {}, r.category_breakdown.map(tb => el('div.bar-row', {},
            el('span.small', { text: tb.topic, title: tb.topic }),
            el('div.bar-track', {}, el('div.bar-fill', { style: { width: `${tb.average_score}%` } })),
            el('span.mono.right.small', { text: `${tb.average_score}%` })
          )))
          : el('p.small.muted', { text: 'No topic breakdown recorded.' })
      ),

      el('div.card', {},
        el('h2', { style: { marginBottom: '12px' }, text: 'Score by question' }),
        el('div.bars', {}, qs.map(q => {
          const ev = evalMap[q.id];
          const sc = ev && ev.verdict !== 'skipped' ? Math.round(ev.overall_score) : 0;
          return el('div.bar-row', {},
            el('span.small', { text: `Q${q.question_number} · ${q.topic}` }),
            el('div.bar-track', {}, el('div.bar-fill', { style: { width: `${sc}%` } })),
            el('span.mono.right.small', { text: q.status === 'skipped' ? 'Skip' : `${sc}%` })
          );
        }))
      )
    ),

    // Strengths, Weaknesses, Topics Requiring Improvement
    el('div.grid.grid-2', { style: { marginBottom: '20px' } },
      el('div.card', {},
        el('h2', { style: { marginBottom: '10px' }, text: 'Strengths' }),
        r.strengths?.length
          ? el('ul.mi-list', {}, r.strengths.map(s => el('li', { text: s })))
          : el('p.small.muted', { text: 'Keep practicing to build clear strengths.' })
      ),
      el('div.card', {},
        el('h2', { style: { marginBottom: '10px' }, text: 'Areas to improve' }),
        r.weak_topics?.length ? el('div.row.wrap', { style: { gap: '6px', marginBottom: '10px' } },
          r.weak_topics.map(t => el('span.badge.badge-ochre', { text: t }))
        ) : null,
        r.weaknesses?.length
          ? el('ul.mi-list', {}, r.weaknesses.map(w => el('li', { text: w })))
          : el('p.small.muted', { text: 'No major weak topics in this interview.' })
      )
    ),

    // Delivery: how the answers were given
    deliveries.length ? el('div.card', { style: { marginBottom: '20px' } },
      el('h2', { style: { marginBottom: '4px' }, text: 'How you answered' }),
      el('p.small.muted', { style: { marginBottom: '12px' }, text: 'Advice on length, pace and structure. It does not change your score.' }),
      el('div.stat-strip', {},
        stat('Average length', `${average(deliveries.map(d => d.words))} words`, 'Aim for 60 to 150'),
        stat('Speaking pace', paces.length ? `${average(paces)} wpm` : '—', paces.length ? '110 to 160 is easy to follow' : 'Answer by voice to measure it'),
        stat('Filler words', String(fillerCount), 'Such as "basically" and "you know"'),
        stat('Gave an example', examples.length ? `${examples.filter(p => p.found).length}/${examples.length}` : '—', examples.length ? 'Answers with an example' : 'Only story questions this time')
      ),
      commonTips.length ? el('ul.mi-list', { style: { marginTop: '12px' } }, commonTips.map(t => el('li', { text: t }))) : null
    ) : null,

    // Personalized Learning Recommendations & Portal Roadmap Connections
    el('div.card', { style: { marginBottom: '20px' } },
      el('div.card-head', {},
        el('h2', { text: 'What to study next' }),
        mine ? el('a.btn.btn-sm.btn-primary', { href: '#/mock-interviews/roadmap', text: 'Open learning roadmap' }) : null
      ),
      el('div.grid.grid-2', { style: { marginBottom: '16px' } },
        [
          ['Technical topics to study', recs.technical_topics],
          [/business|finance/i.test(iv.category_name) ? 'Practical work' : 'Programming practice', recs.programming_practice],
          ['Cybersecurity activities', recs.cybersecurity_activities],
          ['Communication and HR', [...(recs.communication_exercises || []), ...(recs.hr_preparation || [])]]
        ].filter(([, list]) => Array.isArray(list) && list.length).map(([title, list]) =>
          el('div.card.card-tight', { style: { background: 'var(--surface-2)' } },
            el('h3', { style: { marginBottom: '6px' }, text: title }),
            el('ul.mi-list', {}, list.map(item => el('li', { text: item })))
          )
        )
      ),
      r.roadmap_links?.length ? el('div', {},
        el('div.eyebrow', { style: { marginBottom: '8px' }, text: 'Useful pages on this portal' }),
        el('div.grid.grid-3', {}, r.roadmap_links.slice(0, 6).map(lk => el('a.card.card-tight.tile-link', {
          href: lk.external_url || lk.href,
          target: lk.external_url ? '_blank' : undefined,
          rel: lk.external_url ? 'noopener noreferrer' : undefined
        },
          el('span.badge.badge-ink', { style: { marginBottom: '6px' }, text: sentence(lk.kind) }),
          el('div', { style: { fontWeight: '600', fontSize: '.9rem' }, text: lk.title }),
          el('div.tiny.muted', { text: lk.subtitle })
        )))
      ) : null
    ),

    // Detailed Question-by-Question Review
    el('div.card', {},
      el('h2', { style: { marginBottom: '14px' }, text: 'Your answers and feedback' }),
      el('div.stack-lg', {}, qs.map(q => {
        const ans = ansMap[q.id];
        const ev = evalMap[q.id];
        return el('div.mi-review-item', {},
          el('div.row.between.wrap', { style: { marginBottom: '6px' } },
            el('div.row', { style: { gap: '6px' } },
              el('span.badge.badge-ink', { text: `Q${q.question_number}` }),
              el('span.badge', { text: q.topic }),
              q.question_type === 'followup' ? el('span.badge.badge-green', { text: 'Follow-up' }) : null
            ),
            el('div.row', { style: { gap: '8px' } },
              ev ? verdictBadge(ev.verdict) : null,
              mine && ev ? el('button.btn.btn-sm.no-print', { type: 'button', text: 'Try again', 'aria-label': `Try question ${q.question_number} again`, onclick: () => openRetry(q) }) : null)
          ),
          el('div', { style: { fontWeight: '600', marginBottom: '8px' }, text: q.question_text }),
          ans ? el('div.card.card-tight', { style: { marginBottom: '10px', background: 'var(--surface-2)' } },
            el('div.eyebrow', { text: ans.is_skipped ? 'Skipped' : `Your answer (${ans.answer_mode === 'voice' ? 'spoken' : 'typed'})` }),
            el('p.small', { style: { margin: '4px 0 0', whiteSpace: 'pre-wrap' }, text: ans.is_skipped ? 'Question was skipped.' : ans.answer_text })
          ) : null,
          ev ? renderEvaluationCard(ev, q, data.delivery_by_question?.[q.id]) : null
        );
      }))
    )
  );
}

/* ==========================================================================
   4. AI Interview History & Score Comparison (#/mock-interviews/history)
   ========================================================================== */
export async function mockInterviewHistoryView() {
  const { attempts, trend, disclaimer } = await api.get('/mock-interviews/history');
  const completed = attempts.filter(a => a.status === 'completed' || a.status === 'timed_out');

  const compareHost = el('div');
  const listHost = el('div');

  const qInput = input('q', { type: 'search', placeholder: 'Search role, company, category…', style: { minWidth: '220px' } });
  const catSel = select('cat', [
    ['', 'All categories'],
    ...([...new Set(attempts.map(a => a.category_name))].map(c => [c, c]))
  ], '');

  function renderList() {
    const needle = qInput.value.trim().toLowerCase();
    const cat = catSel.value;
    const filtered = attempts.filter(a => {
      if (cat && a.category_name !== cat) return false;
      if (needle) {
        const hay = `${a.target_role} ${a.category_name} ${a.company_name || ''}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });

    if (!filtered.length) {
      listHost.replaceChildren(emptyState('📜', 'No interview attempts found', 'Start one from the interview studio and it will be listed here.'));
      return;
    }

    listHost.replaceChildren(
      el('div.table-wrap', {}, el('table', {},
        el('thead', {}, el('tr', {}, ['Role and category', 'Mode', 'Difficulty', 'Score', 'Change', 'Date', 'Actions'].map(h => el('th', { text: h })))),
        el('tbody', {}, filtered.map(a => el('tr', {},
          el('td', {},
            el('div.name', { text: a.target_role }),
            el('div.tiny.muted', { text: a.company_name ? `${a.company_name} · ${a.category_name}` : a.category_name })
          ),
          el('td', {}, el('span.badge', { text: a.mode === 'company' ? 'Company' : 'Standard' })),
          el('td', {}, el('span.badge', { text: a.difficulty })),
          el('td.mono', {}, a.status === 'in_progress'
            ? el('span.badge.badge-ochre', { text: 'In progress' })
            : el(`span.match-pill.${scoreTier(a.overall_score)}`, { text: `${Math.round(a.overall_score || 0)}%` })),
          el('td.mono.small', {}, a.score_delta !== null && a.score_delta !== undefined
            ? el('span', {
              style: { color: a.score_delta >= 0 ? 'var(--ok)' : 'var(--clay)', fontWeight: '600' },
              text: `${a.score_delta >= 0 ? '+' : ''}${a.score_delta}%`
            })
            : '—'),
          el('td.tiny.muted.nowrap', { text: dateTime(a.created_at) }),
          el('td.right.nowrap', {},
            el('div.row', { style: { justifyContent: 'flex-end', gap: '6px' } },
              a.status === 'in_progress'
                ? el('a.btn.btn-sm.btn-primary', { href: `#/mock-interviews/session/${a.id}`, text: 'Resume' })
                : el('a.btn.btn-sm', { href: `#/mock-interviews/report/${a.id}`, text: 'Review and report' }),
              el('button.btn.btn-sm.btn-ghost', {
                text: 'Retake',
                onclick: async () => {
                  try {
                    const res = await api.post('/mock-interviews/start', {
                      mode: a.mode,
                      category_id: a.category_id,
                      drive_id: a.drive_id,
                      target_role: a.target_role,
                      difficulty: a.difficulty,
                      duration_minutes: a.duration_minutes,
                      question_count: a.total_questions_planned
                    });
                    navigate(`/mock-interviews/session/${res.interview.id}`);
                  } catch (e) { toast(e.message, 'error'); }
                }
              })
            )
          )
        )))
      ))
    );
  }

  // Score Comparison Widget
  if (completed.length >= 2) {
    const opts = completed.map(a => [a.id, `#${a.id} · ${a.target_role} (${Math.round(a.overall_score || 0)}%)`]);
    const selA = select('cmp_a', opts, completed[1].id);
    const selB = select('cmp_b', opts, completed[0].id);
    const cmpGrid = el('div');

    function drawCompare() {
      const a = completed.find(x => String(x.id) === String(selA.value));
      const b = completed.find(x => String(x.id) === String(selB.value));
      if (!a || !b) return;
      const metrics = [
        ['Overall score', a.overall_score, b.overall_score],
        ['Technical knowledge', a.technical_knowledge_score, b.technical_knowledge_score],
        ['Communication', a.communication_score, b.communication_score],
        ['Problem solving', a.problem_solving_score, b.problem_solving_score]
      ];
      cmpGrid.replaceChildren(
        el('div.table-wrap', { style: { border: 0, marginTop: '10px' } }, el('table', {},
          el('thead', {}, el('tr', {},
            el('th', { text: 'Metric' }),
            el('th', { text: `Attempt #${a.id} (${a.category_name})` }),
            el('th', { text: `Attempt #${b.id} (${b.category_name})` }),
            el('th', { text: 'Change' })
          )),
          el('tbody', {}, metrics.map(([lbl, va, vb]) => {
            const diff = Number(((vb || 0) - (va || 0)).toFixed(1));
            return el('tr', {},
              el('td', { style: { fontWeight: '550' }, text: lbl }),
              el('td.mono', { text: `${Math.round(va || 0)}%` }),
              el('td.mono', { text: `${Math.round(vb || 0)}%` }),
              el('td.mono', {}, el('span', {
                style: { color: diff >= 0 ? 'var(--ok)' : 'var(--clay)', fontWeight: '600' },
                text: `${diff >= 0 ? '+' : ''}${diff}%`
              }))
            );
          }))
        ))
      );
    }

    selA.addEventListener('change', drawCompare);
    selB.addEventListener('change', drawCompare);
    drawCompare();

    compareHost.append(
      el('div.card', { style: { marginBottom: '20px' } },
        el('h2', { style: { marginBottom: '10px' }, text: 'Compare two attempts' }),
        el('div.grid.grid-2', {}, field('Baseline attempt', selA), field('Comparison attempt', selB)),
        cmpGrid
      )
    );
  }

  qInput.addEventListener('input', renderList);
  catSel.addEventListener('change', renderList);
  renderList();

  return el('div.page', {},
    el('div.page-head', {},
      el('div.row.between.wrap', {},
        el('div', {},
          el('h1', { text: 'Interview history' }),
          el('p.muted', { text: 'Reopen past interviews, compare two attempts and see how your scores are moving.' })
        ),
        el('a.btn.btn-primary', { href: '#/mock-interviews', text: '+ Start new interview' })
      )
    ),
    interviewSubNav('/mock-interviews/history'),
    disclaimerBanner(disclaimer),

    el('div.card', { style: { marginBottom: '20px' } },
      el('h2', { style: { marginBottom: '10px' }, text: 'Overall score over time' }),
      svgTrendChart(trend)
    ),

    compareHost,

    el('div.filters', { style: { marginBottom: '16px' } }, qInput, catSel),
    listHost
  );
}

/* ==========================================================================
   5. Personalized Learning Roadmap (#/mock-interviews/roadmap)
   ========================================================================== */
export async function mockInterviewRoadmapView() {
  const data = await api.get('/mock-interviews/roadmap');
  const recs = data.recommendations || {};

  return el('div.page', {},
    el('div.page-head', {},
      el('div.row.between.wrap', {},
        el('div', {},
          el('h1', { text: 'Your learning roadmap' }),
          el('p.muted', { text: 'What to work on next, based on how your mock interviews went.' })
        ),
        el('a.btn.btn-primary', { href: '#/career/roadmaps', text: 'Explore all career roadmaps →' })
      )
    ),

    interviewSubNav('/mock-interviews/roadmap'),
    disclaimerBanner(data.disclaimer),

    el('div.stat-strip', { style: { marginBottom: '22px' } },
      stat('Interviews analyzed', String(data.analyzed_interviews), 'Recent completed sessions'),
      stat('Technical avg', `${data.average_scores.technical}%`, 'Subject depth', 'accent'),
      stat('Communication avg', `${data.average_scores.communication}%`, 'Clarity and structure'),
      stat('Problem-solving avg', `${data.average_scores.problem_solving}%`, 'Analytical reasoning')
    ),

    data.weak_topics?.length ? el('div.card', { style: { marginBottom: '20px' } },
      el('h2', { style: { marginBottom: '10px' }, text: 'Focus on these first' }),
      el('div.row.wrap', { style: { gap: '8px' } },
        data.weak_topics.map(w => el('span.badge.badge-ochre', { text: w.occurrences > 1 ? `${w.topic} · came up ${w.occurrences} times` : w.topic }))
      )
    ) : null,

    el('h2', { style: { margin: '28px 0 14px' }, text: 'Your path' }),
    el('ol.path', { style: { marginBottom: '26px' } },
      [
        ['Technical topics to study', recs.technical_topics],
        ['Programming practice', recs.programming_practice],
        ['Cybersecurity learning activities', recs.cybersecurity_activities],
        ['Communication exercises', recs.communication_exercises],
        ['HR interview preparation', recs.hr_preparation],
        ['Recommended certifications and credentials', recs.certifications]
      ].filter(([, items]) => Array.isArray(items) && items.length).map(([title, items], i) =>
        el('li.path-step', {},
          el('span.path-num', { 'aria-hidden': 'true', text: String(i + 1) }),
          el('div.card', {},
            el('h3', { style: { marginBottom: '8px' }, text: title }),
            el('ul.mi-list', {}, items.map(it => el('li', { text: it })))
          )
        )
      )
    ),

    el('div.card', { style: { marginBottom: '22px' } },
      el('div.card-head', {},
        el('h2', { text: 'Practise on this portal' }),
        el('a.small', { href: '#/coding', text: 'Coding challenges →' })
      ),
      el('div.grid.grid-3', {}, (data.portal_links || []).map(lk => el('a.card.card-tight.tile-link', {
        href: lk.external_url || lk.href,
        target: lk.external_url ? '_blank' : undefined,
        rel: lk.external_url ? 'noopener noreferrer' : undefined
      },
        el('span.badge.badge-ink', { style: { marginBottom: '6px' }, text: sentence(lk.kind) }),
        el('div', { style: { fontWeight: '600' }, text: lk.title }),
        el('div.tiny.muted', { text: lk.subtitle })
      )))
    ),

    data.career_roadmaps?.length ? el('div.card', {},
      el('div.card-head', {},
        el('h2', { text: 'Related career roadmaps' }),
        el('a.small', { href: '#/career/roadmaps', text: 'View full tracks →' })
      ),
      el('div.grid.grid-2', {}, data.career_roadmaps.slice(0, 4).map(rm => el('div.card.card-tight', {},
        el('div.row.between', {},
          el('span.badge.badge-green', { text: rm.role_track }),
          el('span.mono.tiny.muted', { text: `${rm.estimated_weeks} weeks` })
        ),
        el('h3', { style: { marginTop: '8px' }, text: rm.title }),
        el('p.small.muted', { style: { margin: '4px 0 8px' }, text: rm.summary }),
        el('a.btn.btn-sm', { href: '#/career/roadmaps', text: `View ${rm.steps.length} phases` })
      )))
    ) : null
  );
}
