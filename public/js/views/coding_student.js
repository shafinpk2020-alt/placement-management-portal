import { api } from '../api.js';
import {
  setLabel, el, input, select, textarea, toast, modal, stat, emptyState, dateTime, relative, loading
} from '../ui.js';
import { loadMeta, state, is } from '../store.js';
import { person } from '../photo.js';
import { navigate } from '../router.js';
import { createCodeEditor } from '../components/code_editor.js';
import { difficultyBadge, submissionStatusBadge } from '../components/project_media.js';

function codingSubnav(active) {
  const tabs = [
    ['#/coding', 'Challenges'],
    ['#/coding/competitions', 'Competitions'],
    ['#/coding/leaderboard', 'Leaderboard'],
    ['#/coding/history', 'Submission history']
  ].filter(([href]) => is.student()                       // the hub and history are for students
    || href === '#/coding/leaderboard'
    || (href === '#/coding/competitions' && is.staff()));
  if (tabs.length < 2) return null;
  return el('div.subnav', {}, tabs.map(([href, label]) =>
    el('a', { href, class: `subnav-pill${active === href ? ' active' : ''}`, text: label })
  ));
}

/* ==========================================================================
   Student Coding Hub — Stats + Problems List
   ========================================================================== */
export async function codingHubView({ query }) {
  const [statsRes, qRes] = await Promise.all([
    api.get('/coding/my-stats'),
    api.get('/coding/questions')
  ]);

  const s = statsRes.summary || {};
  const allQuestions = qRes.questions || [];

  const searchBox = input('q', { type: 'search', placeholder: 'Search coding problems or tags…', value: query.q || '', style: { minWidth: '240px' } });
  const diffSel = select('difficulty', [['', 'All difficulties'], 'Easy', 'Medium', 'Hard'], query.difficulty || '');
  const solvedSel = select('solved', [['', 'All status'], ['solved', 'Solved'], ['unsolved', 'Unsolved']], '');
  const listHost = el('div');

  function renderList() {
    const qVal = searchBox.value.trim().toLowerCase();
    const dVal = diffSel.value;
    const sVal = solvedSel.value;

    const filtered = allQuestions.filter(item => {
      if (dVal && item.difficulty !== dVal) return false;
      if (sVal === 'solved' && !item.my_progress?.solved) return false;
      if (sVal === 'unsolved' && item.my_progress?.solved) return false;
      if (qVal) {
        const hay = `${item.title} ${item.tags || ''}`.toLowerCase();
        if (!hay.includes(qVal)) return false;
      }
      return true;
    });

    if (!filtered.length) {
      listHost.replaceChildren(emptyState('💻', 'No coding challenges match', 'Try clearing your filters or check back for new problems.'));
      return;
    }

    listHost.replaceChildren(el('div.table-wrap', {}, el('table', {},
      el('thead', {}, el('tr', {},
        ['Challenge', 'Difficulty', 'Marks', 'Tags', 'Solved by', 'Your status', ''].map(h => el('th', { text: h }))
      )),
      el('tbody', {}, filtered.map(q => {
        const prog = q.my_progress || {};
        return el('tr', {},
          el('td', {},
            el('a.name', { href: `#/coding/problems/${q.id}`, text: q.title }),
            el('div.tiny.muted', { text: `${q.test_case_count} test cases · ${q.time_limit_ms} ms` })
          ),
          el('td', {}, difficultyBadge(q.difficulty)),
          el('td.mono.small', { text: String(q.marks) }),
          el('td.small.muted', { text: q.tags || '—' }),
          el('td.mono.small', { text: `${q.solved_by_count || 0} students` }),
          el('td', {},
            prog.solved
              ? el('span.badge.badge-green', { text: `✓ Solved (${prog.best_score}/${q.marks})` })
              : prog.attempts > 0
                ? el('span.badge.badge-ochre', { text: `Attempted (${prog.best_score}/${q.marks})` })
                : el('span.badge', { text: 'Not attempted' })
          ),
          el('td.right.nowrap', {},
            el('a.btn.btn-sm.btn-primary', { href: `#/coding/problems/${q.id}`, text: prog.solved ? 'Practice' : 'Solve →' })
          )
        );
      }))
    )));
  }

  let timer;
  searchBox.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(renderList, 180); });
  diffSel.addEventListener('change', renderList);
  solvedSel.addEventListener('change', renderList);
  renderList();

  return el('div.page', {},
    el('div.page-head', {},
      el('div.row.between.wrap', {},
        el('div', {},
          el('h1', { text: 'Coding challenges' }),
          el('p.muted', { text: 'Solve problems in Python, JavaScript, Java, C or C++. Your score appears on your recruiter profile.' })
        ),
        el('div.row', {},
          el('a.btn', { href: '#/coding/competitions', text: '🏆 Competitions' }),
          el('a.btn.btn-primary', { href: '#/coding/leaderboard', text: '📊 Leaderboard' })
        )
      )
    ),

    codingSubnav('#/coding'),

    el('div.stat-strip', { style: { marginBottom: '18px' } },
      stat('Coding score', String(s.total_score || 0), s.global_rank ? `Global rank #${s.global_rank}` : 'Unranked yet', 'accent'),
      stat('Problems solved', `${s.solved_count || 0} / ${s.total_questions || allQuestions.length}`, `Easy ${s.easy_solved || 0} · Med ${s.medium_solved || 0} · Hard ${s.hard_solved || 0}`),
      stat('Acceptance rate', `${s.acceptance_rate || 0}%`, `${s.accepted_submissions || 0} / ${s.total_submissions || 0} accepted`),
      stat('Languages used', String((s.languages_used || []).length), (s.languages_used || []).join(', ') || 'None yet')
    ),

    el('div.filters', { style: { marginBottom: '16px' } }, searchBox, diffSel, solvedSel),
    listHost
  );
}

/* ==========================================================================
   Problem Solver IDE View
   ========================================================================== */
export async function codingProblemView({ params, query }) {
  const competitionId = query.competition_id ? Number(query.competition_id) : null;
  const data = await api.get(`/coding/questions/${params.id}`);
  const q = data.question;
  const sampleCases = data.test_cases || [];
  let mySubs = data.my_submissions || [];

  const outputHost = el('div.stack-sm');
  const subsHost = el('div');
  const customToggle = el('input', { type: 'checkbox' });
  const customInputBox = textarea('custom_input', {
    placeholder: 'Enter custom stdin input…',
    style: { minHeight: '72px', fontFamily: 'var(--mono)', fontSize: '.82rem' }
  });
  const customWrap = el('div.hidden', { style: { marginTop: '10px' } }, customInputBox);
  customToggle.addEventListener('change', () => {
    customWrap.classList.toggle('hidden', !customToggle.checked);
  });

  // A sample run answers in camelCase and a submission in snake_case; read both.
  const sameShape = (r) => ({
    ...r,
    passed_cases: r.passed_cases ?? r.passedCases ?? 0,
    total_cases: r.total_cases ?? r.totalCases ?? 0,
    execution_time_ms: r.execution_time_ms ?? r.executionTimeMs ?? 0,
    test_results: r.test_results ?? r.testResults
  });

  function renderResultPanel(raw, isRun) {
    const res = sameShape(raw);
    const isOk = res.status === 'accepted' || (isRun && res.custom_mode && !res.stderr && res.status !== 'runtime_error' && res.status !== 'compile_error' && res.status !== 'time_limit_exceeded');
    const noticeCls = isOk ? 'notice-info' : (res.status === 'partial' || res.status === 'time_limit_exceeded' ? 'notice-warn' : 'notice-error');

    const header = el(`div.notice.${noticeCls}`, {},
      el('div.row.between.wrap', {},
        el('div.row', {},
          isRun && res.custom_mode
            ? el('span.badge.badge-ink', { text: 'Custom input run' })
            : submissionStatusBadge(res.status),
          !res.custom_mode ? el('strong.small', { text: `${res.passed_cases}/${res.total_cases} test cases passed` }) : null,
          !isRun && res.score !== undefined ? el('span.mono.small', { text: `Score: ${res.score}/${res.max_score}` }) : null
        ),
        el('span.mono.tiny.muted', { text: `${res.execution_time_ms || 0} ms` })
      )
    );

    const errBlock = res.stderr ? el('pre.code-out.err', { text: res.stderr }) : null;
    const customOut = res.custom_mode
      ? el('div', {},
          el('div.eyebrow', { style: { marginBottom: '4px' }, text: 'Stdout' }),
          el('pre.code-out', { text: res.stdout || '(empty output)' })
        )
      : null;

    const casesList = !res.custom_mode && Array.isArray(res.test_results) && res.test_results.length
      ? el('div.stack-sm', {}, res.test_results.map(tc =>
        el('div.tc-result', { class: `tc-result ${tc.passed ? 'pass' : 'fail'}` },
          el('div.row.between', {},
            el('strong.small', { text: `Test case #${tc.index}${tc.is_hidden ? ' (Hidden)' : ' (Sample)'}` }),
            el('div.row', {},
              el('span.tiny.mono.muted', { text: `${tc.execution_time_ms} ms` }),
              el(`span.badge.${tc.passed ? 'badge-green' : 'badge-clay'}`, { text: tc.passed ? 'Passed' : tc.status.replace(/_/g, ' ') })
            )
          ),
          !tc.is_hidden ? el('div.grid.grid-3', { style: { marginTop: '8px', gap: '8px' } },
            el('div', {}, el('div.tiny.faint', { text: 'Input' }), el('pre.code-mini', { text: tc.input || '—' })),
            el('div', {}, el('div.tiny.faint', { text: 'Expected' }), el('pre.code-mini', { text: tc.expected_output || '—' })),
            el('div', {}, el('div.tiny.faint', { text: 'Your output' }), el('pre.code-mini', { text: tc.actual_output || '—' }))
          ) : null,
          tc.stderr && !tc.is_hidden ? el('pre.code-out.err', { style: { marginTop: '6px' }, text: tc.stderr }) : null
        )
      ))
      : null;

    outputHost.replaceChildren(...[header, errBlock, customOut, casesList].filter(Boolean));
  }

  function renderSubs() {
    if (!mySubs.length) {
      subsHost.replaceChildren(el('p.small.muted', { text: 'No submissions yet for this problem.' }));
      return;
    }
    subsHost.replaceChildren(el('div.table-wrap', { style: { border: 0 } }, el('table', {},
      el('thead', {}, el('tr', {}, ['When', 'Lang', 'Status', 'Cases', 'Score', 'Time', ''].map(h => el('th', { text: h })))),
      el('tbody', {}, mySubs.map(s => el('tr', {},
        el('td.tiny.muted.nowrap', { text: relative(s.submitted_at) }),
        el('td.mono.small', { text: s.language }),
        el('td', {}, submissionStatusBadge(s.status)),
        el('td.mono.small', { text: `${s.passed_cases}/${s.total_cases}` }),
        el('td.mono.small', { text: `${s.score}/${s.max_score}` }),
        el('td.mono.tiny', { text: `${s.execution_time_ms}ms` }),
        el('td.right', {}, el('button.btn.btn-sm', {
          text: 'Load',
          onclick: async () => {
            const full = await api.get(`/coding/submissions/${s.id}`);
            editor.setCode(full.submission.language, full.submission.source_code);
            toast('Loaded submission into editor.');
          }
        }))
      )))
    )));
  }
  renderSubs();

  const runBtn = el('button.btn', { type: 'button', text: '▶ Run code' });
  const submitBtn = el('button.btn.btn-primary', { type: 'button', text: '✓ Submit solution' });

  async function doRun() {
    runBtn.disabled = true;
    runBtn.textContent = 'Running…';
    outputHost.replaceChildren(loading('Executing in isolated sandbox…'));
    try {
      const res = await api.post(`/coding/questions/${q.id}/run`, {
        language: editor.getLanguage(),
        source_code: editor.getCode(),
        custom_input: customToggle.checked ? customInputBox.value : undefined
      });
      renderResultPanel(res, true);
    } catch (e) {
      outputHost.replaceChildren(el('div.notice.notice-error', { text: e.message }));
    } finally {
      runBtn.disabled = false;
      setLabel(runBtn, '▶ Run code');
    }
  }

  async function doSubmit() {
    submitBtn.disabled = true;
    submitBtn.textContent = 'Evaluating…';
    outputHost.replaceChildren(loading('Running all test cases in sandbox…'));
    try {
      const res = await api.post(`/coding/questions/${q.id}/submit`, {
        language: editor.getLanguage(),
        source_code: editor.getCode(),
        competition_id: competitionId || undefined
      });
      renderResultPanel(res, false);
      if (res.status === 'accepted') toast(`Accepted! +${res.score} marks`);
      else toast(`Result: ${res.status.replace(/_/g, ' ')} (${res.passed_cases}/${res.total_cases})`, res.status === 'partial' ? 'ok' : 'error');
      const fresh = await api.get(`/coding/questions/${q.id}`);
      mySubs = fresh.my_submissions || [];
      renderSubs();
    } catch (e) {
      outputHost.replaceChildren(el('div.notice.notice-error', { text: e.message }));
      toast(e.message, 'error');
    } finally {
      submitBtn.disabled = false;
      setLabel(submitBtn, '✓ Submit solution');
    }
  }

  runBtn.addEventListener('click', doRun);
  submitBtn.addEventListener('click', doSubmit);

  const editor = createCodeEditor({
    languages: q.supported_languages,
    initialLanguage: q.supported_languages.includes('python') ? 'python' : q.supported_languages[0],
    starterMap: q.starter_code,
    runtimes: data.runtimes,
    onRun: doRun,
    onSubmit: doSubmit
  });

  let leftTab = 'problem';
  const leftBody = el('div');
  const leftTabs = el('div.tabs', { style: { marginBottom: '14px' } });

  function renderLeft() {
    leftTabs.replaceChildren(
      el('button', { class: leftTab === 'problem' ? 'active' : '', 'aria-pressed': String(leftTab === 'problem'), text: 'Problem', onclick: () => { leftTab = 'problem'; renderLeft(); } }),
      el('button', { class: leftTab === 'submissions' ? 'active' : '', 'aria-pressed': String(leftTab === 'submissions'), text: `Submissions (${mySubs.length})`, onclick: () => { leftTab = 'submissions'; renderLeft(); } })
    );
    if (leftTab === 'submissions') {
      leftBody.replaceChildren(subsHost);
      return;
    }
    leftBody.replaceChildren(
      el('div.stack', {},
        el('div', {},
          el('p', { style: { whiteSpace: 'pre-wrap', margin: 0 }, text: q.description })
        ),
        q.input_format ? el('div', {},
          el('div.eyebrow', { text: 'Input format' }),
          el('p.small.muted', { style: { whiteSpace: 'pre-wrap', marginTop: '4px' }, text: q.input_format })
        ) : null,
        q.output_format ? el('div', {},
          el('div.eyebrow', { text: 'Output format' }),
          el('p.small.muted', { style: { whiteSpace: 'pre-wrap', marginTop: '4px' }, text: q.output_format })
        ) : null,
        q.constraints_text ? el('div', {},
          el('div.eyebrow', { text: 'Constraints' }),
          el('pre.code-mini', { style: { marginTop: '4px' }, text: q.constraints_text })
        ) : null,
        sampleCases.length ? el('div.stack-sm', {},
          el('div.eyebrow', { text: 'Sample test cases' }),
          sampleCases.map((tc, idx) => el('div.grid.grid-2', { style: { gap: '10px' } },
            el('div', {},
              el('div.tiny.faint', { text: `Sample input ${idx + 1}` }),
              el('pre.code-mini', { text: tc.input_data || '(empty)' })
            ),
            el('div', {},
              el('div.tiny.faint', { text: `Sample output ${idx + 1}` }),
              el('pre.code-mini', { text: tc.expected_output || '(empty)' })
            )
          ))
        ) : null
      )
    );
  }
  renderLeft();

  return el('div.page', { style: { maxWidth: '1400px' } },
    el('a.small.muted', {
      href: competitionId ? `#/coding/competitions/${competitionId}` : '#/coding',
      text: competitionId ? '← Back to competition' : '← Back to coding challenges'
    }),
    el('div.page-head', { style: { marginTop: '10px', marginBottom: '16px' } },
      el('div.row.between.wrap', {},
        el('div', {},
          el('div.row.wrap', {},
            el('h1', { text: q.title }),
            difficultyBadge(q.difficulty),
            el('span.badge.badge-ink', { text: `${q.marks} marks` }),
            el('span.badge', { text: `${q.time_limit_ms} ms` }),
            competitionId ? el('span.badge.badge-ochre', { text: 'Competition mode' }) : null
          ),
          q.tags ? el('div.tiny.muted', { style: { marginTop: '6px' }, text: `Topics: ${q.tags}` }) : null
        )
      )
    ),

    el('div.coding-ide-grid', {},
      el('div.card', {}, leftTabs, leftBody),
      el('div.stack', {},
        editor.el,
        el('div.card.card-tight', {},
          el('div.row.between.wrap', {},
            el('label.check', {}, customToggle, el('span.small', { text: 'Test with custom stdin' })),
            el('div.row', {}, runBtn, submitBtn)
          ),
          customWrap
        ),
        outputHost
      )
    )
  );
}

/* ==========================================================================
   Competitions List & Detail
   ========================================================================== */
export async function codingCompetitionsView() {
  const { competitions } = await api.get('/coding/competitions');

  return el('div.page', {},
    el('div.page-head', {},
      el('h1', { text: 'Coding competitions' }),
      el('p.muted', { text: 'Timed campus contests. Recruiters can see your final ranking.' })
    ),
    codingSubnav('#/coding/competitions'),

    competitions.length
      ? el('div.grid.grid-2', {}, competitions.map(c => {
        const reg = c.my_participation;
        const badgeCls = c.status === 'live' ? 'badge-green' : c.status === 'upcoming' ? 'badge-ochre' : 'badge-ink';
        return el('article.card', {},
          el('div.row.between.wrap', {},
            el('h3', {}, el('a', { href: `#/coding/competitions/${c.id}`, text: c.title })),
            el(`span.badge.${badgeCls}`, { style: { textTransform: 'capitalize' }, text: c.status.replace(/_/g, ' ') })
          ),
          c.description ? el('p.small.muted', { style: { margin: '8px 0 12px' }, text: c.description }) : null,
          el('div.meta-row', { style: { marginBottom: '12px' } },
            el('span', {}, '⏱ ', el('b', { text: `${c.duration_minutes} mins` })),
            el('span', {}, '💻 ', el('b', { text: `${c.question_count} problems` })),
            el('span', {}, '👥 ', el('b', { text: `${c.participant_count} joined` })),
            c.status === 'live' && c.end_at ? el('span', {}, '📅 ', el('b', { text: `Closes ${dateTime(c.end_at)}` }))
              : c.start_at ? el('span', {}, '📅 ', el('b', { text: dateTime(c.start_at) })) : null
          ),
          reg ? el('div.notice.notice-info.small', { style: { marginBottom: '12px' } },
            `Joined · Score: ${reg.total_score} · Solved: ${reg.solved_count}${reg.rank_position ? ` · Rank #${reg.rank_position}` : ''}`) : null,
          el('div.row.between', {},
            !reg && ['upcoming', 'live'].includes(c.status)
              ? el('button.btn.btn-sm.btn-primary', {
                text: 'Register / join',
                onclick: async () => {
                  try {
                    const r = await api.post(`/coding/competitions/${c.id}/join`, {});
                    toast(r.message);
                    navigate(`/coding/competitions/${c.id}`);
                  } catch (e) { toast(e.message, 'error'); }
                }
              })
              : el('span'),
            el('a.btn.btn-sm', { href: `#/coding/competitions/${c.id}`, text: c.status === 'live' ? 'Enter arena →' : 'View details →' })
          )
        );
      }))
      : emptyState('🏆', 'No coding competitions scheduled yet', 'Upcoming campus coding contests will appear here.')
  );
}

export async function codingCompetitionDetailView({ params }) {
  const data = await api.get(`/coding/competitions/${params.id}`);
  const c = data.competition;
  const reg = data.my_participation;

  return el('div.page', {},
    el('a.small.muted', { href: '#/coding/competitions', text: '← Back to competitions' }),
    el('div.page-head', { style: { marginTop: '12px' } },
      el('div.row.between.wrap', {},
        el('div', {},
          el('div.row.wrap', {},
            el('h1', { text: c.title }),
            el(`span.badge.${c.status === 'live' ? 'badge-green' : c.status === 'upcoming' ? 'badge-ochre' : 'badge-ink'}`, { style: { textTransform: 'capitalize' }, text: c.status.replace(/_/g, ' ') })
          ),
          c.description ? el('p.muted', { style: { marginTop: '6px' }, text: c.description }) : null
        ),
        !reg && ['upcoming', 'live'].includes(c.status) && state.user.role === 'student'
          ? el('button.btn.btn-primary', {
            text: 'Register and join contest',
            onclick: async () => {
              const r = await api.post(`/coding/competitions/${c.id}/join`, {});
              toast(r.message);
              navigate(`/coding/competitions/${c.id}`);
            }
          })
          : null
      )
    ),

    el('div.stat-strip', { style: { marginBottom: '20px' } },
      stat('Duration', `${c.duration_minutes} min`, c.status === 'live' && c.end_at ? `Closes ${dateTime(c.end_at)}` : c.start_at ? `Starts ${dateTime(c.start_at)}` : 'Flexible window'),
      stat('Participants', String(c.participant_count || 0), 'Registered students'),
      stat('Your score', reg ? String(reg.total_score || 0) : '—', reg ? `${reg.solved_count} solved` : 'Not registered', 'accent'),
      stat('Your rank', reg?.rank_position ? `#${reg.rank_position}` : '—', c.results_published ? 'Official result' : 'Live standing')
    ),

    c.rules ? el('div.card', { style: { marginBottom: '20px' } },
      el('h3', { style: { marginBottom: '8px' }, text: 'Rules and instructions' }),
      el('p.small.muted', { style: { whiteSpace: 'pre-wrap', margin: 0 }, text: c.rules })
    ) : null,

    el('div.grid.grid-2', {},
      el('div.card', {},
        el('h2', { style: { marginBottom: '12px' }, text: 'Competition problems' }),
        data.questions.length
          ? el('div.stack-sm', {}, data.questions.map(q =>
            el('div.row.between.wrap', { style: { padding: '10px 0', borderBottom: '1px solid var(--line-soft)' } },
              el('div', {},
                el('a', { href: `#/coding/problems/${q.id}?competition_id=${c.id}`, style: { fontWeight: '600' }, text: q.title }),
                el('div.row', { style: { marginTop: '4px', gap: '6px' } },
                  difficultyBadge(q.difficulty),
                  el('span.mono.tiny.muted', { text: `${q.marks} marks` }),
                  q.my_progress?.solved ? el('span.badge.badge-green', { text: '✓ Solved' }) : null
                )
              ),
              el('a.btn.btn-sm.btn-primary', { href: `#/coding/problems/${q.id}?competition_id=${c.id}`, text: 'Solve →' })
            )
          ))
          : el('p.small.muted', { text: 'Problems unlock when the competition goes live.' })
      ),

      el('div.card', {},
        el('h2', { style: { marginBottom: '12px' }, text: c.results_published ? 'Final standings' : 'Live standings' }),
        data.leaderboard.length
          ? el('div.table-wrap', { style: { border: 0 } }, el('table', {},
            el('thead', {}, el('tr', {}, ['#', 'Student', 'Solved', 'Score'].map(h => el('th', { text: h })))),
            el('tbody', {}, data.leaderboard.map(r => el('tr', {},
              el('td.mono', { text: `#${r.rank_position}` }),
              el('td', {}, person(r.student_id, r.student_name, el('div.name', { text: r.student_name }), el('div.tiny.muted', { text: r.department || '' }))),
              el('td.mono.small', { text: String(r.solved_count) }),
              el('td.mono.small', { text: String(r.total_score) })
            )))
          ))
          : el('p.small.muted', { text: 'Standings appear once participants join or results are published.' })
      )
    )
  );
}

/* ==========================================================================
   Leaderboard & Submission History
   ========================================================================== */
export async function codingLeaderboardView() {
  await loadMeta();
  const { competitions } = await api.get('/coding/competitions');
  const compSel = select('competition_id', [['', 'Global Coding Leaderboard'], ...competitions.map(c => [String(c.id), c.title])], '');
  const deptSel = select('department', [['', 'All departments'], ...state.meta.departments], '');
  const langSel = select('language', [['', 'All languages'], ['python', 'Python'], ['javascript', 'JavaScript'], ['java', 'Java'], ['c', 'C'], ['cpp', 'C++']], '');
  const host = el('div');

  async function load() {
    host.replaceChildren(loading());
    const p = new URLSearchParams();
    if (compSel.value) p.set('competition_id', compSel.value);
    if (deptSel.value) p.set('department', deptSel.value);
    if (langSel.value) p.set('language', langSel.value);
    const { leaderboard, hidden } = await api.get(`/coding/leaderboard?${p}`);

    if (!leaderboard.length) {
      host.replaceChildren(hidden
        ? emptyState('🏆', 'Standings are not public yet', 'They appear while the competition is live, or once results are published.')
        : emptyState('🏆', 'No leaderboard entries yet', 'Submit solutions to coding challenges to claim a spot.'));
      return;
    }

    host.replaceChildren(el('div.table-wrap', {}, el('table', {},
      el('thead', {}, el('tr', {},
        ['Rank', 'Student', 'Department', 'Score', 'Solved', 'E / M / H', 'Languages'].map(h => el('th', { text: h }))
      )),
      el('tbody', {}, leaderboard.map(r => el('tr', {},
        el('td.mono', { style: { fontWeight: '700' }, text: `#${r.display_rank}` }),
        el('td', {}, person(r.student_id, r.student_name,
          el('div.name', { text: r.student_name }),
          r.roll_no ? el('div.tiny.muted', { text: r.roll_no }) : null
        )),
        el('td.small', { text: r.department || '—' }),
        el('td.mono', { style: { fontWeight: '600' }, text: String(r.total_score) }),
        el('td.mono.small', { text: String(r.solved_count) }),
        el('td.mono.tiny', { text: `${r.easy_solved} / ${r.medium_solved} / ${r.hard_solved}` }),
        el('td', {}, el('div.row.wrap', { style: { gap: '4px' } }, (r.languages_used || []).map(l => el('span.badge', { text: l }))))
      )))
    )));
  }

  [compSel, deptSel, langSel].forEach(n => n.addEventListener('change', load));
  load();

  return el('div.page', {},
    el('div.page-head', {},
      el('h1', { text: 'Coding leaderboard' }),
      el('p.muted', { text: 'Where everyone stands across practice challenges and competitions.' })
    ),
    codingSubnav('#/coding/leaderboard'),
    el('div.filters', { style: { marginBottom: '16px' } }, compSel, deptSel, langSel),
    host
  );
}

export async function codingHistoryView() {
  const { submissions } = await api.get('/coding/submissions');

  function inspectSub(s) {
    api.get(`/coding/submissions/${s.id}`).then(({ submission }) => {
      modal({
        title: `${submission.question_title} · ${submission.language}`,
        width: '740px',
        body: el('div.stack', {},
          el('div.row.wrap', {},
            submissionStatusBadge(submission.status),
            el('span.mono.small', { text: `${submission.passed_cases}/${submission.total_cases} passed` }),
            el('span.mono.small', { text: `Score ${submission.score}/${submission.max_score}` }),
            el('span.mono.small.muted', { text: `${submission.execution_time_ms} ms` })
          ),
          el('pre.code-out', { style: { maxHeight: '340px' }, text: submission.source_code }),
          submission.stderr ? el('pre.code-out.err', { text: submission.stderr }) : null
        ),
        actions: [
          { label: 'Close' },
          { label: 'Open problem', variant: 'primary', onClick: () => navigate(`/coding/problems/${submission.question_id}`) }
        ]
      });
    }).catch(e => toast(e.message, 'error'));
  }

  return el('div.page', {},
    el('div.page-head', {},
      el('h1', { text: 'Submission history' }),
      el('p.muted', { text: 'Every solution you have submitted, with its result and score.' })
    ),
    codingSubnav('#/coding/history'),
    submissions.length
      ? el('div.table-wrap', {}, el('table', {},
        el('thead', {}, el('tr', {}, ['Problem', 'Difficulty', 'Language', 'Status', 'Cases', 'Score', 'Time', 'Submitted', ''].map(h => el('th', { text: h })))),
        el('tbody', {}, submissions.map(s => el('tr', {},
          el('td', {}, el('a.name', { href: `#/coding/problems/${s.question_id}`, text: s.question_title })),
          el('td', {}, difficultyBadge(s.difficulty)),
          el('td.mono.small', { text: s.language }),
          el('td', {}, submissionStatusBadge(s.status)),
          el('td.mono.small', { text: `${s.passed_cases}/${s.total_cases}` }),
          el('td.mono.small', { text: `${s.score}/${s.max_score}` }),
          el('td.mono.tiny', { text: `${s.execution_time_ms} ms` }),
          el('td.tiny.muted.nowrap', { text: relative(s.submitted_at) }),
          el('td.right', {}, el('button.btn.btn-sm', { text: 'Inspect', onclick: () => inspectSub(s) }))
        )))
      ))
      : emptyState('📝', 'No code submissions yet', 'Solve your first coding challenge to track your progress.',
        el('a.btn.btn-primary', { href: '#/coding', text: 'Browse challenges', style: { marginTop: '12px' } }))
  );
}
