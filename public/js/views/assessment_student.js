import { api } from '../api.js';
import {
  setLabel, el, input, select, toast, confirmAction, stat, statusBadge, emptyState, dateTime, loading
} from '../ui.js';
import { navigate } from '../router.js';
import { tryLater } from '../connection.js';
import { is } from '../store.js';

function assessSubNav(activePath) {
  const items = [
    ['Available assessments', '#/assessments'],
    ['My history and results', '#/assessments/history']
  ];
  return el('div.subnav', {}, items.map(([label, href]) => {
    const p = href.slice(1);
    const active = p === '/assessments' ? activePath === '/assessments' : activePath.startsWith(p);
    return el(`a.subnav-pill${active ? '.active' : ''}`, { href, text: label });
  }));
}

function fmtSeconds(sec) {
  const s = Math.max(0, Math.floor(sec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(rem)}` : `${pad(mins)}:${pad(rem)}`;
}

/* ==========================================================================
   Available Assessments (Student)
   ========================================================================== */
/* The menu lists tests by kind. The officer's categories are sorted into them by
   name, and anything that is neither aptitude nor programming is technical. */
const GROUPS = { aptitude: 'Aptitude tests', technical: 'Technical assessments', programming: 'Programming assessments' };
const groupOf = (name) => (/aptitude|reasoning|verbal|quantitative/i.test(name) ? 'aptitude'
  : /programming|python|java|sql|web dev|\bC\b|coding/i.test(name) ? 'programming' : 'technical');

export async function assessmentsListView({ query }) {
  const { categories } = await api.get('/assessments/categories');
  const list = el('div');

  const q = input('q', { type: 'search', placeholder: 'Search assessments…', value: query.q || '', style: { minWidth: '230px' } });
  const cat = select('category_id', [
    ['', 'All categories'],
    ...Object.entries(GROUPS),
    ...categories.map(c => [String(c.id), `${c.icon || '📝'} ${c.name}`])
  ], GROUPS[query.group] ? query.group : query.category_id || '');

  async function run() {
    list.replaceChildren(loading('Loading assessments…'));
    const p = new URLSearchParams();
    if (q.value.trim()) p.set('q', q.value.trim());
    if (cat.value && !GROUPS[cat.value]) p.set('category_id', cat.value);

    try {
      const found = (await api.get(`/assessments?${p}`)).assessments;
      const assessments = GROUPS[cat.value] ? found.filter(a => groupOf(a.category_name) === cat.value) : found;
      if (!assessments.length) {
        list.replaceChildren(emptyState('📝', 'No assessments available', 'Published tests from your Career & Assessment Officer appear here.'));
        return;
      }

      list.replaceChildren(el('div.grid.grid-2', {}, assessments.map(a => {
        const av = a.availability || { open: true, state: 'open' };
        const stateBadge = av.state === 'open'
          ? el('span.badge.badge-green', { text: 'Open now' })
          : av.state === 'upcoming'
            ? el('span.badge.badge-ochre', { text: 'Upcoming' })
            : el('span.badge.badge-clay', { text: 'Closed' });

        return el('article.drive-card', {},
          el('div.row-top', {},
            el('div.logo-chip', { text: a.category_icon || '📝' }),
            el('div.grow', {},
              el('h3', {}, el('a', { href: `#/assessments/${a.id}`, text: a.title })),
              el('div.company-line', { text: a.category_name })
            ),
            stateBadge
          ),
          a.description ? el('p.small.muted', { style: { margin: 0 }, text: a.description }) : null,
          el('div.meta-row', {},
            el('span', {}, '⏱ ', el('b', { text: `${a.duration_minutes} min` })),
            el('span', {}, '❓ ', el('b', { text: `${a.question_count} qs` })),
            el('span', {}, '🏆 ', el('b', { text: `${a.total_marks} marks` })),
            el('span', {}, '🎯 ', el('b', { text: `Pass ${a.passing_marks}` })),
            a.negative_marking > 0 ? el('span', {}, '⚠️ ', el('b', { text: `-${a.negative_marking} neg` })) : null
          ),
          el('div.row.between.wrap', { style: { marginTop: 'auto', paddingTop: '6px' } },
            el('span.tiny.muted', {
              text: a.my_best_result
                ? `Best: ${a.my_best_result.obtained_marks}/${a.my_best_result.total_marks} (${a.my_best_result.percentage}%)`
                : `Attempts: ${a.my_attempts_count}/${a.max_attempts}`
            }),
            el('div.row', { style: { gap: '6px' } },
              a.my_best_result ? el('a.btn.btn-sm', { href: `#/assessments/results/${a.my_best_result.id}`, text: 'Last result' }) : null,
              a.in_progress_attempt_id
                ? el('a.btn.btn-sm.btn-primary', { href: `#/assessments/attempt/${a.in_progress_attempt_id}`, text: 'Resume test →' })
                : el('a.btn.btn-sm.btn-primary', { href: `#/assessments/${a.id}`, text: 'Instructions and start' })
            )
          )
        );
      })));
    } catch (e) {
      list.replaceChildren(el('div.notice.notice-error', { text: e.message }));
    }
  }

  let timer;
  q.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 250); });
  // A new address, so the menu marks the kind on screen.
  cat.addEventListener('change', () => {
    const next = new URLSearchParams({ ...(cat.value && { [GROUPS[cat.value] ? 'group' : 'category_id']: cat.value }), ...(q.value.trim() && { q: q.value.trim() }) }).toString();
    navigate(next ? `/assessments?${next}` : '/assessments');
  });
  run();

  return el('div.page', {},
    el('div.page-head', {},
      el('h1', { text: GROUPS[query.group] || 'Assessments' }),
      el('p.muted', { text: 'Timed aptitude, verbal, programming and technical tests. You get your score as soon as you submit.' })
    ),
    assessSubNav('/assessments'),
    el('div.filters', { style: { marginBottom: '18px' } }, q, cat),
    list
  );
}

/* ==========================================================================
   Assessment Detail & Instructions (Student)
   ========================================================================== */
export async function assessmentDetailView({ params }) {
  const data = await api.get(`/assessments/${params.id}`);
  const a = data.assessment;
  const attempts = data.my_attempts || [];
  const av = a.availability || { open: false, reason: 'Unavailable' };
  const inProgress = attempts.find(x => x.status === 'in_progress');
  const canStart = av.open && (inProgress || attempts.length < a.max_attempts) && a.question_count > 0;

  const startBtn = el('button.btn.btn-primary.btn-lg.btn-block', {
    text: inProgress ? 'Resume assessment →' : 'Start assessment now',
    disabled: !canStart,
    onclick: async () => {
      startBtn.disabled = true;
      startBtn.textContent = 'Preparing test…';
      try {
        const started = await api.post(`/assessments/${a.id}/start`, {});
        navigate(`/assessments/attempt/${started.attempt.id}`);
      } catch (e) {
        toast(e.message, 'error');
        startBtn.disabled = false;
        setLabel(startBtn, inProgress ? 'Resume assessment →' : 'Start assessment now');
      }
    }
  });

  return el('div.page', {},
    el('a.small.muted', { href: '#/assessments', text: '← Back to assessments' }),
    el('div.page-head', { style: { marginTop: '12px' } },
      el('div.eyebrow', { text: a.category_name }),
      el('h1', { text: a.title }),
      a.description ? el('p.muted', { text: a.description }) : null
    ),

    el('div.grid.grid-side', {},
      el('div.stack-lg', {},
        el('div.card', {},
          el('h2', { style: { marginBottom: '12px' }, text: 'Test instructions and rules' }),
          el('p', { style: { whiteSpace: 'pre-wrap' }, text: a.instructions || 'Read each multiple-choice question carefully and choose the best answer. You may mark questions for review and jump between questions before final submission.' }),
          el('hr.divider', { style: { margin: '14px 0' } }),
          el('div.grid.grid-3', {},
            stat('Duration', `${a.duration_minutes} min`, 'Timed session'),
            stat('Total marks', String(a.total_marks), `${a.question_count} questions`),
            stat('Passing marks', String(a.passing_marks), a.negative_marking ? `-${a.negative_marking} negative/wrong` : 'No negative marking', 'accent')
          )
        ),

        attempts.length ? el('div.card', {},
          el('h3', { style: { marginBottom: '12px' }, text: 'Your previous attempts' }),
          el('div.table-wrap', { style: { border: 0 } }, el('table', {},
            el('thead', {}, el('tr', {}, ['Attempt', 'Status', 'Score', 'Started', ''].map(h => el('th', { text: h })))),
            el('tbody', {}, attempts.map(att => el('tr', {},
              el('td.mono', { text: `#${att.attempt_number}` }),
              el('td', {}, att.status === 'in_progress'
                ? el('span.badge.badge-ochre', { text: 'In progress' })
                : att.passed ? el('span.badge.badge-green', { text: 'Passed' }) : el('span.badge.badge-clay', { text: 'Failed' })),
              el('td.mono', { text: att.result_id ? `${att.obtained_marks}/${att.total_marks} (${att.percentage}%)` : '—' }),
              el('td.small.muted', { text: dateTime(att.started_at) }),
              el('td.right', {},
                att.status === 'in_progress'
                  ? el('a.btn.btn-sm.btn-primary', { href: `#/assessments/attempt/${att.id}`, text: 'Resume' })
                  : att.result_id
                    ? el('a.btn.btn-sm', { href: `#/assessments/results/${att.result_id}`, text: 'View result' })
                    : null
              )
            )))
          ))
        ) : null
      ),

      el('div.stack', {},
        el('div.card', {},
          el('h3', { style: { marginBottom: '10px' }, text: 'Ready to begin?' }),
          el('div.stack-sm', { style: { marginBottom: '14px' } },
            el('div.row.between', {}, el('span.small.muted', { text: 'Attempts used' }), el('strong.mono.small', { text: `${attempts.length} / ${a.max_attempts}` })),
            a.start_at ? el('div.row.between', {}, el('span.small.muted', { text: 'Opens' }), el('span.small', { text: dateTime(a.start_at) })) : null,
            a.end_at ? el('div.row.between', {}, el('span.small.muted', { text: 'Closes' }), el('span.small', { text: dateTime(a.end_at) })) : null,
            el('div.row.between', {}, el('span.small.muted', { text: 'Answer review' }), el('span.small', { text: a.show_answers_after ? 'Enabled after submit' : 'Score only' }))
          ),
          !av.open ? el('div.notice.notice-warn', { style: { marginBottom: '12px' }, text: av.reason }) : null,
          av.open && !inProgress && attempts.length >= a.max_attempts
            ? el('div.notice.notice-info', { style: { marginBottom: '12px' }, text: 'You have completed the maximum allowed attempts for this test.' })
            : null,
          startBtn
        )
      )
    )
  );
}

/* ==========================================================================
   Student Live Timed Assessment Interface
   ========================================================================== */
export async function assessmentRunnerView({ params }) {
  const initial = await api.get(`/assessments/attempts/${params.attemptId}`);
  if (initial.finished) {
    navigate(initial.result_id ? `/assessments/results/${initial.result_id}` : '/assessments/history');
    return el('div.page', {}, loading('Redirecting to your result…'));
  }

  const { attempt, assessment, questions } = initial;
  const answers = { ...(initial.answers || {}) };
  const markedSet = new Set(initial.marked_review || []);
  let currentIndex = 0;
  let remaining = initial.remaining_seconds;
  let submitting = false;

  const timerNode = el('span.timer-pill.mono', { text: fmtSeconds(remaining) });
  const statusNode = el('span.tiny.muted', { text: 'All answers auto-saved' });
  const paletteHost = el('div.q-palette');
  const qCardHost = el('div');

  const interval = setInterval(async () => {
    if (!document.body.contains(timerNode)) {
      clearInterval(interval);
      return;
    }
    remaining = Math.max(0, remaining - 1);
    timerNode.textContent = fmtSeconds(remaining);
    if (remaining <= 60) timerNode.classList.add('urgent');
    if (remaining <= 0 && !submitting) {
      clearInterval(interval);
      await submitNow(true);
    }
  }, 1000);

  const unsaved = new Map();     // question -> what to send again once the portal is back
  let waiting = false;

  async function saveAnswer(qid, optionId, reviewFlag) {
    statusNode.textContent = 'Saving…';
    unsaved.set(qid, [optionId, reviewFlag]);
    try {
      await api.post(`/assessments/attempts/${attempt.id}/answer`, {
        question_id: qid,
        selected_option_id: optionId,
        is_marked_review: reviewFlag
      });
      const last = unsaved.get(qid);
      if (last && last[0] === optionId && last[1] === reviewFlag) unsaved.delete(qid);
      statusNode.textContent = unsaved.size ? notSaved() : 'Saved';
    } catch (e) {
      statusNode.textContent = e.unanswered ? notSaved() : e.message;
      if (e.unanswered) {
        if (!waiting) { waiting = true; tryLater(e, saveAgain); }
        return;
      }
      unsaved.delete(qid);
      if (e.payload?.result_id) {
        clearInterval(interval);
        navigate(`/assessments/results/${e.payload.result_id}`);
      }
    }
  }

  const notSaved = () => `${unsaved.size} answer${unsaved.size === 1 ? '' : 's'} not saved yet. Sent again by itself.`;
  async function saveAgain() {
    waiting = false;
    if (submitting || !timerNode.isConnected) return;
    for (const [qid, [optionId, reviewFlag]] of [...unsaved]) await saveAnswer(qid, optionId, reviewFlag);
  }

  async function submitNow(auto = false) {
    if (submitting || !timerNode.isConnected) return;
    submitting = true;
    try {
      const res = await api.post(`/assessments/attempts/${attempt.id}/submit`, { answers });
      clearInterval(interval);
      toast(auto ? 'Time expired — assessment submitted automatically.' : res.message);
      navigate(`/assessments/results/${res.result.id}`);
    } catch (e) {
      submitting = false;
      if (auto && e.unanswered) {
        statusNode.textContent = 'Time is up. Not submitted yet: this is sent again by itself. Keep this page open.';
        tryLater(e, () => submitNow(true));
      } else toast(e.message, 'error');
    }
  }

  function renderPalette() {
    paletteHost.replaceChildren(
      ...questions.map((q, idx) => {
        const cls = ['q-num'];
        if (idx === currentIndex) cls.push('current');
        if (answers[q.id]) cls.push('answered');
        if (markedSet.has(q.id)) cls.push('marked');
        return el('button', {
          class: cls.join(' '),
          text: String(idx + 1),
          title: `Question ${idx + 1}`,
          'aria-label': `Question ${idx + 1}${answers[q.id] ? ', answered' : ', not answered'}${markedSet.has(q.id) ? ', marked for review' : ''}`,
          'aria-current': idx === currentIndex ? 'true' : null,
          onclick: () => { currentIndex = idx; renderQuestion(); renderPalette(); paletteHost.children[idx].focus(); }
        });
      })
    );
  }

  /* After Next or Previous the reader starts at the new question, not at the top of the page. */
  const toQuestion = () => qCardHost.querySelector('.q-text')?.focus({ preventScroll: true });

  function renderQuestion() {
    const q = questions[currentIndex];
    if (!q) return;
    const chosen = answers[q.id] || null;
    const isMarked = markedSet.has(q.id);

    const optNodes = q.options.map((opt, oi) => {
      const letter = String.fromCharCode(65 + oi);
      const active = Number(chosen) === Number(opt.id);
      return el('label', {
        class: `option-card${active ? ' selected' : ''}`
      },
        el('input', {
          type: 'radio', name: `q_${q.id}`, checked: active,
          onchange: () => {
            answers[q.id] = opt.id;
            renderQuestion();
            renderPalette();
            qCardHost.querySelector('input:checked')?.focus({ preventScroll: true });   // the arrow keys go on from here
            saveAnswer(q.id, opt.id, markedSet.has(q.id));
          }
        }),
        el('span.opt-key.mono', { text: letter }),
        el('span.grow', { text: opt.option_text })
      );
    });

    qCardHost.replaceChildren(
      el('div.card', {},
        el('div.row.between.wrap', { style: { marginBottom: '12px' } },
          el('div.row.wrap', { style: { gap: '8px' } },
            el('span.badge.badge-ink', { text: `Question ${currentIndex + 1} of ${questions.length}` }),
            el('span.badge', { text: q.subject }),
            el('span.badge.badge-ochre', { text: `${q.marks} ${q.marks === 1 ? 'mark' : 'marks'}` })
          ),
          el('button.btn.btn-sm', {
            class: isMarked ? 'btn-accent' : '',
            text: isMarked ? '⚑ Marked for review' : '⚐ Mark for review',
            onclick: () => {
              if (markedSet.has(q.id)) markedSet.delete(q.id);
              else markedSet.add(q.id);
              renderQuestion();
              renderPalette();
              saveAnswer(q.id, answers[q.id] ?? null, markedSet.has(q.id));
            }
          })
        ),
        el('h2.q-text', { tabindex: '-1', style: { marginBottom: '16px', fontSize: '1.12rem', lineHeight: '1.45' }, text: q.question_text }),
        el('div.stack-sm', { role: 'radiogroup', 'aria-label': `Answers for question ${currentIndex + 1}` }, optNodes),
        el('div.row.between.wrap', { style: { marginTop: '20px', paddingTop: '14px', borderTop: '1px solid var(--line-soft)' } },
          el('div.row', {},
            el('button.btn', {
              text: '← Previous',
              disabled: currentIndex === 0,
              onclick: () => { currentIndex--; renderQuestion(); renderPalette(); toQuestion(); }
            }),
            chosen ? el('button.btn.btn-ghost', {
              text: 'Clear choice',
              onclick: () => {
                delete answers[q.id];
                renderQuestion();
                renderPalette();
                saveAnswer(q.id, null, markedSet.has(q.id));
              }
            }) : null
          ),
          el('div.row', {},
            currentIndex < questions.length - 1
              ? el('button.btn.btn-primary', {
                text: 'Next →',
                onclick: () => { currentIndex++; renderQuestion(); renderPalette(); toQuestion(); }
              })
              : el('button.btn.btn-primary', {
                text: 'Finish and submit',
                onclick: () => promptSubmit()
              })
          )
        )
      )
    );
  }

  function promptSubmit() {
    const answeredCount = Object.keys(answers).filter(k => answers[k]).length;
    confirmAction({
      title: 'Submit assessment?',
      message: `You have answered ${answeredCount} of ${questions.length} questions (${markedSet.size} marked for review). Once submitted, your score is calculated immediately.`,
      confirmLabel: 'Submit now',
      variant: 'primary',
      onConfirm: () => submitNow(false)
    });
  }

  renderPalette();
  renderQuestion();

  return el('div.page', {},
    el('div.card.card-tight', { style: { marginBottom: '16px', position: 'sticky', top: '66px', zIndex: '20' } },
      el('div.row.between.wrap', {},
        el('div', {},
          el('div.eyebrow', { text: `${assessment.category_name} · Attempt #${attempt.attempt_number}` }),
          el('strong', { text: assessment.title })
        ),
        el('div.row.wrap', {},
          statusNode,
          el('div.row', { style: { gap: '6px' } }, el('span.small.muted', { text: 'Time left:' }), timerNode),
          el('button.btn.btn-danger.btn-sm', { text: 'Submit test', onclick: promptSubmit })
        )
      )
    ),
    el('div.grid.grid-side', {},
      qCardHost,
      el('div.card', {},
        el('h3', { style: { marginBottom: '10px' }, text: 'Question navigator' }),
        paletteHost,
        el('div.stack-sm', { style: { marginTop: '14px', fontSize: '.76rem' } },
          el('div.row', {}, el('span.q-dot.answered'), el('span.muted', { text: 'Answered' })),
          el('div.row', {}, el('span.q-dot.marked'), el('span.muted', { text: 'Marked for review' })),
          el('div.row', {}, el('span.q-dot'), el('span.muted', { text: 'Unanswered' }))
        )
      )
    )
  );
}

/* ==========================================================================
   Student Assessment History
   ========================================================================== */
export async function assessmentHistoryView() {
  const { results, summary } = await api.get('/assessments/my-history');

  return el('div.page', {},
    el('div.page-head', {},
      el('h1', { text: 'Assessment results' }),
      el('p.muted', { text: 'Your completed tests, with scores and an explanation for every answer.' })
    ),
    assessSubNav('/assessments/history'),

    el('div.stat-strip', { style: { marginBottom: '22px' } },
      stat('Tests completed', String(summary.attempts), 'Total evaluated'),
      stat('Passed', String(summary.passed), 'Cleared cut-off', 'accent'),
      stat('Average score', `${summary.average_percentage}%`, 'Across attempts'),
      stat('Best score', `${summary.best_percentage}%`, 'Personal highest')
    ),

    results.length
      ? el('div.table-wrap', {}, el('table', {},
        el('thead', {}, el('tr', {}, ['Assessment', 'Category', 'Score', '%', 'Status', 'Date', ''].map(h => el('th', { text: h })))),
        el('tbody', {}, results.map(r => el('tr', {},
          el('td', {}, el('span.name', { text: r.assessment_title })),
          el('td.small.muted', { text: r.category_name }),
          el('td.mono', { text: `${r.obtained_marks} / ${r.total_marks}` }),
          el('td.mono', { text: `${r.percentage}%` }),
          el('td', {}, r.passed ? el('span.badge.badge-green', { text: 'Passed' }) : el('span.badge.badge-clay', { text: 'Failed' })),
          el('td.small.muted.nowrap', { text: dateTime(r.evaluated_at) }),
          el('td.right', {}, el('a.btn.btn-sm.btn-primary', { href: `#/assessments/results/${r.id}`, text: 'View report' }))
        )))
      ))
      : emptyState('📊', 'No assessment attempts yet', 'Take a practice or mock test from Available Assessments.',
        el('a.btn.btn-primary', { href: '#/assessments', text: 'Browse assessments', style: { marginTop: '12px' } }))
  );
}

/* ==========================================================================
   Assessment Result Scorecard & Breakdown
   ========================================================================== */
export async function assessmentResultView({ params }) {
  const { result: r, breakdown, answers_hidden_reason: hiddenReason } = await api.get(`/assessments/results/${params.resultId}`);

  return el('div.page', {},
    is.student()
      ? el('a.small.muted', { href: '#/assessments/history', text: '← Back to assessment history' })
      : el('a.small.muted', { href: '#/cms/reports', text: '← Back to assessment reports' }),
    el('div.page-head', { style: { marginTop: '12px' } },
      el('div.row.between.wrap', {},
        el('div', {},
          el('div.eyebrow', { text: `${r.category_name} · Attempt #${r.attempt_number}` }),
          el('h1', { text: r.assessment_title }),
          el('p.muted', { text: `Evaluated ${dateTime(r.evaluated_at)} · Time taken: ${fmtSeconds(r.time_taken_seconds)}` })
        ),
        r.passed
          ? el('span.badge.badge-green', { style: { fontSize: '.85rem', padding: '7px 14px' }, text: 'Passed' })
          : el('span.badge.badge-clay', { style: { fontSize: '.85rem', padding: '7px 14px' }, text: 'Not passed' })
      )
    ),

    el('div.stat-strip', { style: { marginBottom: '22px' } },
      stat('Obtained marks', `${r.obtained_marks} / ${r.total_marks}`, `Passing: ${r.passing_marks}`, r.passed ? '' : 'clay'),
      stat('Percentage', `${r.percentage}%`, r.negative_deducted > 0 ? `-${r.negative_deducted} negative` : 'No negative deduction', 'accent'),
      stat('Correct / wrong', `${r.correct_count} / ${r.wrong_count}`, `${r.unanswered_count} unanswered`),
      stat('Questions', String(r.total_questions), `${r.answered_count} answered`)
    ),

    breakdown && breakdown.length
      ? el('section', {},
        el('h2', { style: { marginBottom: '12px' }, text: 'Question-by-question review' }),
        el('div.stack', {}, breakdown.map((item, idx) => {
          const ok = item.is_correct === 1;
          return el('div.card', {
            style: { borderLeft: `4px solid ${ok ? 'var(--moss)' : item.selected_option_id ? 'var(--clay)' : 'var(--line)'}` }
          },
            el('div.row.between.wrap', { style: { marginBottom: '8px' } },
              el('div.row.wrap', { style: { gap: '6px' } },
                el('span.badge.badge-ink', { text: `Q${idx + 1}` }),
                el('span.badge', { text: item.subject }),
                ok ? el('span.badge.badge-green', { text: `+${item.marks_awarded}` })
                  : item.selected_option_id ? el('span.badge.badge-clay', { text: `${item.marks_awarded}` })
                    : el('span.badge', { text: 'Unanswered (0)' })
              )
            ),
            el('p', { style: { fontWeight: '600', marginBottom: '10px' }, text: item.question_text }),
            el('div.stack-sm', {}, item.options.map((opt, oi) => {
              const isChosen = Number(opt.id) === Number(item.selected_option_id);
              const isRight = opt.is_correct === 1;
              let bg = 'var(--surface-2)';
              let border = 'var(--line)';
              let tag = '';
              if (isRight) { bg = 'var(--moss-wash)'; border = 'var(--moss)'; tag = '✓ Correct answer'; }
              else if (isChosen && !isRight) { bg = 'var(--clay-wash)'; border = 'var(--clay)'; tag = '✕ Your choice'; }
              return el('div', {
                style: {
                  padding: '8px 11px', borderRadius: 'var(--r)',
                  border: `1px solid ${border}`, background: bg,
                  display: 'flex', justifyContent: 'space-between', gap: '10px', fontSize: '.86rem'
                }
              },
                el('span', { text: `${String.fromCharCode(65 + oi)}. ${opt.option_text}` }),
                tag ? el('span.mono.tiny', { style: { fontWeight: '600' }, text: tag }) : null
              );
            })),
            item.explanation ? el('div.notice.notice-info', { style: { marginTop: '10px' } },
              el('strong', { text: 'Explanation: ' }), item.explanation
            ) : null
          );
        }))
      )
      : el('div.notice.notice-info', { text: hiddenReason === 'attempts_left'
        ? 'The question-by-question review opens after your last attempt, or when this assessment closes.'
        : 'Detailed answer keys are hidden for this assessment by the officer.' })
  );
}
