import { api } from '../api.js';
import {
  el, field, input, select, textarea, checkGrid, readChecks, toast, modal,
  confirmAction, stat, emptyState, dateTime, relative, loading, words
} from '../ui.js';
import { loadMeta, state } from '../store.js';
import { navigate } from '../router.js';
import { person } from '../photo.js';
import { pagedList } from '../components/paged_list.js';
import {
  difficultyBadge, submissionStatusBadge, projectStatusBadge,
  screenshotGallery, renderTechBadges
} from '../components/project_media.js';

const ALL_LANGS = [
  ['python', 'Python'],
  ['javascript', 'JavaScript'],
  ['java', 'Java'],
  ['c', 'C'],
  ['cpp', 'C++']
];

/* ==========================================================================
   Coding Challenges & Competitions CMS (Officer & Admin)
   ========================================================================== */
export async function cmsCodingView({ query }) {
  let tab = query.tab || 'questions';
  const bodyHost = el('div');
  const subnav = el('div.subnav');

  const tabs = [
    ['questions', 'Coding questions'],
    ['competitions', 'Coding competitions'],
    ['submissions', 'Student submissions']
  ];

  function drawTabs() {
    subnav.replaceChildren(...tabs.map(([k, lbl]) => el('button', {
      class: `subnav-pill${tab === k ? ' active' : ''}`,
      text: lbl,
      onclick: () => navigate(`/cms/coding?tab=${k}`)  // the address changes, so the menu marks the same page
    })));
  }

  /* ---------------- Questions Tab ---------------- */
  async function renderQuestionsTab() {
    const qBox = input('q', { type: 'search', placeholder: 'Search questions…', style: { minWidth: '220px' } });
    const diffSel = select('difficulty', [['', 'All difficulties'], 'Easy', 'Medium', 'Hard'], '');
    const statusSel = select('status', [['', 'All statuses'], ['published', 'Published'], ['draft', 'Draft'], ['archived', 'Archived']], '');
    const listHost = el('div');

    async function load() {
      listHost.replaceChildren(loading());
      const p = new URLSearchParams();
      if (qBox.value.trim()) p.set('q', qBox.value.trim());
      if (diffSel.value) p.set('difficulty', diffSel.value);
      if (statusSel.value) p.set('status', statusSel.value);
      const { questions } = await api.get(`/coding/questions?${p}`);

      if (!questions.length) {
        listHost.replaceChildren(emptyState('💻', 'No coding questions yet', 'Create your first coding challenge with sample and hidden test cases.'));
        return;
      }

      listHost.replaceChildren(el('div.table-wrap', {}, el('table', {},
        el('thead', {}, el('tr', {}, ['Title', 'Difficulty', 'Marks', 'Time', 'Test cases', 'Solved', 'Status', ''].map(h => el('th', { text: h })))),
        el('tbody', {}, questions.map(q => el('tr', {},
          el('td', {}, el('div.name', { text: q.title }), el('div.tiny.muted', { text: q.tags || '—' })),
          el('td', {}, difficultyBadge(q.difficulty)),
          el('td.mono.small', { text: String(q.marks) }),
          el('td.mono.tiny', { text: `${q.time_limit_ms} ms` }),
          el('td.mono.small', { text: String(q.test_case_count) }),
          el('td.mono.small', { text: `${q.solved_by_count} / ${q.total_submissions}` }),
          el('td', {}, el(`span.badge.${q.status === 'published' ? 'badge-green' : 'badge'}`, { text: words(q.status) })),
          el('td.right.nowrap', {},
            el('div.row', { style: { justifyContent: 'flex-end', gap: '6px' } },
              el('button.btn.btn-sm', {
                text: 'Edit',
                onclick: async () => {
                  const full = await api.get(`/coding/questions/${q.id}`);
                  openQuestionModal({ ...full.question, test_cases: full.test_cases });
                }
              }),
              el('button.btn.btn-sm.btn-danger', {
                text: 'Delete',
                onclick: () => confirmAction({
                  title: `Delete "${q.title}"?`,
                  message: 'All test cases and submissions for this question will be removed.',
                  confirmLabel: 'Delete',
                  variant: 'danger',
                  onConfirm: async () => {
                    await api.del(`/coding/questions/${q.id}`);
                    toast('Question deleted.');
                    load();
                  }
                })
              })
            )
          )
        )))
      )));
    }

    function openQuestionModal(existing = null) {
      const q = existing || {};
      const titleBox = input('title', { value: q.title || '', placeholder: 'e.g. Two Sum Indices' });
      const diffBox = select('difficulty', ['Easy', 'Medium', 'Hard'], q.difficulty || 'Easy');
      const marksBox = input('marks', { type: 'number', min: '1', value: q.marks || 10 });
      const timeBox = input('time_limit_ms', { type: 'number', min: '200', max: '10000', value: q.time_limit_ms || 2000 });
      const statusBox = select('status', [['published', 'Published'], ['draft', 'Draft'], ['archived', 'Archived']], q.status || 'published');
      const tagsBox = input('tags', { value: q.tags || '', placeholder: 'Arrays, Hash Map, Strings' });
      const descBox = textarea('description', { value: q.description || '', placeholder: 'Full problem statement…' });
      const inFmtBox = textarea('input_format', { value: q.input_format || '', style: { minHeight: '58px' } });
      const outFmtBox = textarea('output_format', { value: q.output_format || '', style: { minHeight: '58px' } });
      const consBox = input('constraints_text', { value: q.constraints_text || '', placeholder: '1 <= N <= 10^5' });
      const sInBox = textarea('sample_input', { value: q.sample_input || '', style: { minHeight: '58px', fontFamily: 'var(--mono)' } });
      const sOutBox = textarea('sample_output', { value: q.sample_output || '', style: { minHeight: '58px', fontFamily: 'var(--mono)' } });
      const langGrid = checkGrid('languages', ALL_LANGS, q.supported_languages || ALL_LANGS.map(l => l[0]));

      let testCases = (q.test_cases && q.test_cases.length)
        ? q.test_cases.map(tc => ({
          input_data: tc.input_data || '',
          expected_output: tc.expected_output || '',
          is_sample: !!tc.is_sample,
          is_hidden: !!tc.is_hidden,
          weight: Number(tc.weight || 1)
        }))
        : [{ input_data: '', expected_output: '', is_sample: true, is_hidden: false, weight: 1 }];

      const tcHost = el('div.stack-sm');
      function renderTestCases() {
        tcHost.replaceChildren(
          ...testCases.map((tc, idx) => {
            const inEl = textarea(`tc_in_${idx}`, {
              value: tc.input_data,
              placeholder: 'Stdin input',
              style: { minHeight: '54px', fontFamily: 'var(--mono)', fontSize: '.8rem' },
              oninput: (e) => { tc.input_data = e.target.value; }
            });
            const outEl = textarea(`tc_out_${idx}`, {
              value: tc.expected_output,
              placeholder: 'Expected stdout',
              style: { minHeight: '54px', fontFamily: 'var(--mono)', fontSize: '.8rem' },
              oninput: (e) => { tc.expected_output = e.target.value; }
            });
            const sampleCb = el('input', {
              type: 'checkbox',
              checked: tc.is_sample,
              onchange: () => { tc.is_sample = sampleCb.checked; tc.is_hidden = !sampleCb.checked; }
            });
            const weightEl = input(`tc_w_${idx}`, {
              type: 'number', min: '0.1', step: '0.5', value: tc.weight,
              style: { width: '74px' },
              oninput: (e) => { tc.weight = Number(e.target.value || 1); }
            });

            return el('div.card.card-tight', { style: { background: 'var(--surface-2)' } },
              el('div.row.between.wrap', { style: { marginBottom: '8px' } },
                el('strong.small', { text: `Test case #${idx + 1}` }),
                el('div.row', { style: { gap: '10px' } },
                  el('label.check', {}, sampleCb, el('span.tiny', { text: 'Sample (visible)' })),
                  el('span.tiny.muted', { text: 'Weight:' }),
                  weightEl,
                  testCases.length > 1 ? el('button.btn.btn-sm.btn-danger', {
                    type: 'button', text: 'Remove',
                    onclick: () => { testCases.splice(idx, 1); renderTestCases(); }
                  }) : null
                )
              ),
              el('div.grid.grid-2', { style: { gap: '10px' } }, inEl, outEl)
            );
          }),
          el('button.btn.btn-sm', {
            type: 'button', text: '+ Add test case',
            onclick: () => { testCases.push({ input_data: '', expected_output: '', is_sample: false, is_hidden: true, weight: 1 }); renderTestCases(); }
          })
        );
      }
      renderTestCases();

      const body = el('div', {},
        el('div.form-grid', {},
          el('div.full', {}, field('Problem title *', titleBox)),
          field('Difficulty', diffBox),
          field('Marks', marksBox),
          field('Time limit (ms)', timeBox),
          field('Status', statusBox),
          el('div.full', {}, field('Topics / tags', tagsBox))
        ),
        field('Problem description *', descBox),
        el('div.form-grid', {},
          field('Input format', inFmtBox),
          field('Output format', outFmtBox),
          el('div.full', {}, field('Constraints', consBox)),
          field('Sample input', sInBox),
          field('Sample output', sOutBox)
        ),
        field('Supported languages', langGrid),
        field('Test cases (sample and hidden)', tcHost)
      );

      modal({
        title: existing ? `Edit question: ${q.title}` : 'Create coding question',
        width: '780px',
        body,
        actions: [
          { label: 'Cancel' },
          {
            label: existing ? 'Save question' : 'Create question',
            variant: 'primary',
            onClick: async () => {
              const payload = {
                title: titleBox.value.trim(),
                difficulty: diffBox.value,
                marks: Number(marksBox.value || 10),
                time_limit_ms: Number(timeBox.value || 2000),
                status: statusBox.value,
                tags: tagsBox.value.trim(),
                description: descBox.value.trim(),
                input_format: inFmtBox.value.trim(),
                output_format: outFmtBox.value.trim(),
                constraints_text: consBox.value.trim(),
                sample_input: sInBox.value,
                sample_output: sOutBox.value,
                supported_languages: readChecks(body, 'languages'),
                test_cases: testCases
              };
              try {
                const r = existing
                  ? await api.put(`/coding/questions/${q.id}`, payload)
                  : await api.post('/coding/questions', payload);
                toast(r.message);
                load();
              } catch (e) { toast(e.message, 'error'); return false; }
            }
          }
        ]
      });
    }

    let timer;
    qBox.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(load, 250); });
    [diffSel, statusSel].forEach(n => n.addEventListener('change', load));
    load();

    bodyHost.replaceChildren(
      el('div.row.between.wrap', { style: { marginBottom: '14px' } },
        el('div.filters.grow', {}, qBox, diffSel, statusSel),
        el('button.btn.btn-primary', { text: '+ New coding question', onclick: () => openQuestionModal(null) })
      ),
      listHost
    );
  }

  /* ---------------- Competitions Tab ---------------- */
  async function renderCompetitionsTab() {
    const [{ competitions }, { questions }] = await Promise.all([
      api.get('/coding/competitions'),
      api.get('/coding/questions')
    ]);

    function openCompModal(existing = null, preselectedQIds = []) {
      const c = existing || {};
      const titleBox = input('title', { value: c.title || '', placeholder: 'e.g. MESKC Campus CodeSprint 2026' });
      const statusBox = select('status', [
        ['upcoming', 'Upcoming'],
        ['live', 'Live now'],
        ['ended', 'Ended'],
        ['results_published', 'Results published'],
        ['draft', 'Draft']
      ], c.status || 'upcoming');
      const durBox = input('duration_minutes', { type: 'number', min: '10', value: c.duration_minutes || 90 });
      const startBox = input('start_at', { type: 'datetime-local', value: c.start_at ? c.start_at.slice(0, 16) : '' });
      const endBox = input('end_at', { type: 'datetime-local', value: c.end_at ? c.end_at.slice(0, 16) : '' });
      const descBox = textarea('description', { value: c.description || '' });
      const rulesBox = textarea('rules', { value: c.rules || '', style: { minHeight: '64px' } });
      const qGrid = checkGrid('question_ids', questions.map(q => [String(q.id), `${q.title} (${q.difficulty})`]), preselectedQIds);

      const body = el('div', {},
        el('div.form-grid', {},
          el('div.full', {}, field('Competition title *', titleBox)),
          field('Status', statusBox),
          field('Duration (minutes)', durBox),
          field('Start time', startBox),
          field('End time', endBox),
          el('p.tiny.muted.full', { style: { margin: '0 0 14px' }, text: 'An upcoming competition opens by itself at the start time and closes at the end time. Leave a time empty to do that step yourself.' })
        ),
        field('Description', descBox),
        field('Rules and guidelines', rulesBox),
        field('Select competition problems', qGrid)
      );

      modal({
        title: existing ? `Edit competition: ${c.title}` : 'Create coding competition',
        width: '720px',
        body,
        actions: [
          { label: 'Cancel' },
          {
            label: existing ? 'Save changes' : 'Create competition',
            variant: 'primary',
            onClick: async () => {
              const payload = {
                title: titleBox.value.trim(),
                status: statusBox.value,
                duration_minutes: Number(durBox.value || 90),
                start_at: startBox.value || null,
                end_at: endBox.value || null,
                description: descBox.value.trim(),
                rules: rulesBox.value.trim(),
                question_ids: readChecks(body, 'question_ids').map(Number)
              };
              try {
                const r = existing
                  ? await api.put(`/coding/competitions/${c.id}`, payload)
                  : await api.post('/coding/competitions', payload);
                toast(r.message);
                renderCompetitionsTab();
              } catch (e) { toast(e.message, 'error'); return false; }
            }
          }
        ]
      });
    }

    bodyHost.replaceChildren(
      el('div.row.between.wrap', { style: { marginBottom: '14px' } },
        el('p.small.muted', { style: { margin: 0 }, text: 'Create timed coding competitions, attach questions, monitor participation, and publish official rankings.' }),
        el('button.btn.btn-primary', { text: '+ New competition', onclick: () => openCompModal(null, []) })
      ),
      competitions.length
        ? el('div.stack', {}, competitions.map(c => el('div.card', {},
          el('div.row.between.wrap', {},
            el('div', {},
              el('div.row.wrap', {},
                el('h3', { text: c.title }),
                el(`span.badge.${c.status === 'live' ? 'badge-green' : c.status === 'upcoming' ? 'badge-ochre' : 'badge-ink'}`, { style: { textTransform: 'capitalize' }, text: c.status.replace(/_/g, ' ') })
              ),
              el('div.tiny.muted', { style: { marginTop: '4px' },
                text: `${c.question_count} questions · ${c.participant_count} participants · ${c.submission_count} submissions · ${c.duration_minutes} mins${c.start_at ? ` · ${dateTime(c.start_at)}` : ''}${c.end_at ? ` to ${dateTime(c.end_at)}` : ''}` })
            ),
            el('div.row.wrap', { style: { gap: '6px' } },
              el('a.btn.btn-sm', { href: `#/coding/competitions/${c.id}`, text: 'Standings' }),
              !c.results_published ? el('button.btn.btn-sm.btn-primary', {
                text: 'Publish results',
                onclick: () => confirmAction({
                  title: `Publish results for "${c.title}"?`,
                  message: 'Final rankings will be locked, published to participants, and visible to recruiters.',
                  confirmLabel: 'Publish results',
                  onConfirm: async () => {
                    const r = await api.post(`/coding/competitions/${c.id}/publish-results`, {});
                    toast(r.message);
                    renderCompetitionsTab();
                  }
                })
              }) : el('span.badge.badge-green', { text: '✓ Results published' }),
              el('button.btn.btn-sm', {
                text: 'Edit',
                onclick: async () => {
                  const detail = await api.get(`/coding/competitions/${c.id}`);
                  openCompModal(detail.competition, (detail.questions || []).map(q => String(q.id)));
                }
              }),
              el('button.btn.btn-sm.btn-danger', {
                text: 'Delete',
                onclick: () => confirmAction({
                  title: `Delete "${c.title}"?`,
                  message: 'This deletes the competition and its participant records.',
                  confirmLabel: 'Delete',
                  variant: 'danger',
                  onConfirm: async () => {
                    await api.del(`/coding/competitions/${c.id}`);
                    toast('Competition deleted.');
                    renderCompetitionsTab();
                  }
                })
              })
            )
          )
        )))
        : emptyState('🏆', 'No competitions yet', 'Click "+ New Competition" to launch a campus coding contest.')
    );
  }

  /* ---------------- Submissions Tab ---------------- */
  async function renderSubmissionsTab() {
    const qBox = input('q', { type: 'search', placeholder: 'Search student, roll no, or question…', style: { minWidth: '240px' } });
    const langSel = select('language', [['', 'All languages'], ...ALL_LANGS], '');
    const stSel = select('status', [['', 'All statuses'], ['accepted', 'Accepted'], ['partial', 'Partial'], ['wrong_answer', 'Wrong answer'], ['runtime_error', 'Runtime error'], ['compile_error', 'Compile error'], ['time_limit_exceeded', 'TLE']], '');
    const host = el('div');

    async function load() {
      host.replaceChildren(loading());
      const p = new URLSearchParams();
      if (qBox.value.trim()) p.set('q', qBox.value.trim());
      if (langSel.value) p.set('language', langSel.value);
      if (stSel.value) p.set('status', stSel.value);
      const { submissions } = await api.get(`/coding/submissions?${p}`);

      if (!submissions.length) {
        host.replaceChildren(emptyState('📜', 'No matching submissions', 'Student coding submissions appear here.'));
        return;
      }

      host.replaceChildren(el('div.table-wrap', {}, el('table', {},
        el('thead', {}, el('tr', {}, ['Student', 'Problem', 'Lang', 'Status', 'Cases', 'Score', 'When', ''].map(h => el('th', { text: h })))),
        el('tbody', {}, submissions.map(s => el('tr', {},
          el('td', {}, person(s.student_id, s.student_name, el('div.name', { text: s.student_name }), el('div.tiny.muted', { text: `${s.roll_no || '—'} · ${s.department || '—'}` }))),
          el('td', {}, el('div.small', { text: s.question_title }), s.competition_title ? el('div.tiny.muted', { text: s.competition_title }) : null),
          el('td.mono.small', { text: s.language }),
          el('td', {}, submissionStatusBadge(s.status)),
          el('td.mono.small', { text: `${s.passed_cases}/${s.total_cases}` }),
          el('td.mono.small', { text: `${s.score}/${s.max_score}` }),
          el('td.tiny.muted.nowrap', { text: relative(s.submitted_at) }),
          el('td.right', {}, el('button.btn.btn-sm', {
            text: 'Inspect',
            onclick: async () => {
              const { submission } = await api.get(`/coding/submissions/${s.id}`);
              modal({
                title: `${submission.student_name} · ${submission.question_title}`,
                width: '740px',
                body: el('div.stack', {},
                  el('div.row.wrap', {},
                    submissionStatusBadge(submission.status),
                    el('span.mono.small', { text: `${submission.language} · ${submission.passed_cases}/${submission.total_cases} passed · ${submission.execution_time_ms} ms` })
                  ),
                  el('pre.code-out', { style: { maxHeight: '340px' }, text: submission.source_code }),
                  submission.stderr ? el('pre.code-out.err', { text: submission.stderr }) : null
                ),
                actions: [{ label: 'Close' }]
              });
            }
          }))
        )))
      )));
    }

    let timer;
    qBox.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(load, 260); });
    [langSel, stSel].forEach(n => n.addEventListener('change', load));
    load();

    bodyHost.replaceChildren(
      el('div.filters', { style: { marginBottom: '14px' } }, qBox, langSel, stSel),
      host
    );
  }

  async function loadTab() {
    bodyHost.replaceChildren(loading());
    if (tab === 'questions') return renderQuestionsTab();
    if (tab === 'competitions') return renderCompetitionsTab();
    return renderSubmissionsTab();
  }

  drawTabs();
  loadTab();

  return el('div.page', {},
    el('div.page-head', {},
      el('h1', { text: 'Coding challenges' }),
      el('p.muted', { text: 'Write problems and test cases, run campus competitions and publish the rankings.' })
    ),
    subnav,
    bodyHost
  );
}

/* ==========================================================================
   Project Verification Workflow (Officer & Admin)
   ========================================================================== */
export async function cmsProjectsVerificationView({ query }) {
  await loadMeta();
  const projMeta = await api.get('/projects/meta');

  const qBox = input('q', { type: 'search', placeholder: 'Search project title or student…', style: { minWidth: '220px' } });
  const statusSel = select('status', [['', 'All statuses'], ...projMeta.statuses], query.status || '');
  const catSel = select('category', [['', 'All categories'], ...projMeta.categories], '');
  const deptSel = select('department', [['', 'All departments'], ...state.meta.departments], '');

  const countsHost = el('div.grid.grid-4', { style: { marginBottom: '18px' } });
  const listHost = el('div');

  async function load() {
    listHost.replaceChildren(loading());
    const p = new URLSearchParams();
    if (qBox.value.trim()) p.set('q', qBox.value.trim());
    if (statusSel.value) p.set('status', statusSel.value);
    if (catSel.value) p.set('category', catSel.value);
    if (deptSel.value) p.set('department', deptSel.value);

    const { projects, counts } = await api.get(`/projects/review/queue?${p}`);
    countsHost.replaceChildren(
      stat('Pending review', String(counts['Pending Review'] || 0), 'Awaiting initial check'),
      stat('Under review', String(counts['Under Review'] || 0), 'Currently evaluating'),
      stat('Approved', String(counts['Approved'] || 0), 'Visible to recruiters', 'accent'),
      stat('Revision / rejected', String((counts['Revision Required'] || 0) + (counts['Rejected'] || 0)), 'Returned to students')
    );

    if (!projects.length) {
      listHost.replaceChildren(emptyState('🚀', 'No projects match these filters', 'Submitted student projects will appear here for verification.'));
      return;
    }

    listHost.replaceChildren(el('div.table-wrap', {}, el('table', {},
      el('thead', {}, el('tr', {}, ['Project', 'Student', 'Category', 'GitHub', 'Status', 'Updated', ''].map(h => el('th', { text: h })))),
      el('tbody', {}, projects.map(pr => el('tr', {},
        el('td', {},
          el('div.name', { text: pr.title }),
          el('div.tiny.muted', { text: pr.all_tech.slice(0, 4).join(', ') || '—' })
        ),
        el('td', {}, person(pr.student_id, pr.student_name,
          el('div.small', { style: { fontWeight: '600' }, text: pr.student_name }),
          el('div.tiny.muted', { text: `${pr.roll_no || '—'} · ${pr.department || '—'}` })
        )),
        el('td.small', { text: pr.category }),
        el('td', {},
          pr.github_url
            ? el('span', {},
                el('a.small', { href: pr.github_url, target: '_blank', rel: 'noopener', text: 'Repo ↗' }),
                pr.github_verified ? el('span.badge.badge-green', { style: { marginLeft: '6px' }, text: '✓' }) : null)
            : el('span.tiny.muted', { text: 'None' })
        ),
        el('td', {}, projectStatusBadge(pr.verification_status)),
        el('td.tiny.muted.nowrap', { text: relative(pr.updated_at) }),
        el('td.right.nowrap', {},
          el('button.btn.btn-sm.btn-primary', { text: 'Review', onclick: () => openReviewModal(pr.id) })
        )
      )))
    )));
  }

  async function openReviewModal(projectId) {
    const data = await api.get(`/projects/${projectId}`);
    const p = data.project;

    const nextStatus = select('verification_status', projMeta.statuses, p.verification_status);
    const ghCb = el('input', { type: 'checkbox', checked: !!p.github_verified });
    const featCb = el('input', { type: 'checkbox', checked: !!p.is_featured });
    const feedbackBox = textarea('officer_feedback', {
      value: p.officer_feedback || '',
      placeholder: 'Provide verification remarks or revision instructions for the student…'
    });
    const ghCheckResult = el('div.tiny.muted');

    const body = el('div.stack', {},
      el('div.row.between.wrap', {},
        el('div', {},
          el('h3', { text: p.title }),
          el('div.small.muted', { text: `${p.student_name} (${p.roll_no || '—'}) · ${p.department || '—'} · ${p.category}` })
        ),
        projectStatusBadge(p.verification_status)
      ),
      el('p.small', { style: { whiteSpace: 'pre-wrap', margin: 0 }, text: p.description }),
      p.contribution ? el('div.notice.notice-info.small', {}, el('strong', { text: 'Contribution: ' }), p.contribution) : null,
      renderTechBadges(p.languages || [], p.technologies || []),
      el('div.row.wrap', { style: { gap: '8px' } },
        p.github_url ? el('a.btn.btn-sm', { href: p.github_url, target: '_blank', rel: 'noopener', text: 'Open GitHub repo ↗' }) : null,
        p.github_url ? el('button.btn.btn-sm', {
          type: 'button',
          text: 'Check GitHub link',
          onclick: async () => {
            ghCheckResult.textContent = 'Checking…';
            try {
              const r = await api.post(`/projects/${p.id}/verify-github`, {});
              ghCheckResult.textContent = r.valid_repo_format
                ? (r.reachable === true ? '✓ Valid GitHub URL and reachable (HTTP ' + r.http_status + ')' : r.reachable === false ? '⚠ Valid format, HTTP ' + r.http_status : '✓ Valid GitHub repository URL format')
                : '✕ URL does not look like a standard github.com/owner/repo path';
            } catch (e) { ghCheckResult.textContent = e.message; }
          }
        }) : null,
        p.live_demo_url ? el('a.btn.btn-sm', { href: p.live_demo_url, target: '_blank', rel: 'noopener', text: 'Open live demo ↗' }) : null
      ),
      ghCheckResult,
      screenshotGallery(p.images || []),
      el('hr.divider'),
      el('div.form-grid', {},
        field('Verification decision', nextStatus),
        el('div.stack-sm', { style: { justifyContent: 'center' } },
          el('label.check', {}, ghCb, el('span.small', { text: 'GitHub repository verified' })),
          el('label.check', {}, featCb, el('span.small', { text: 'Feature in recruiter showcase' }))
        )
      ),
      field('Feedback to student', feedbackBox)
    );

    modal({
      title: 'Verify project submission',
      width: '760px',
      body,
      actions: [
        { label: 'Cancel' },
        {
          label: 'Save verification',
          variant: 'primary',
          onClick: async () => {
            try {
              const r = await api.patch(`/projects/${p.id}/review`, {
                verification_status: nextStatus.value,
                github_verified: ghCb.checked,
                is_featured: featCb.checked,
                officer_feedback: feedbackBox.value.trim()
              });
              toast(r.message);
              load();
            } catch (e) { toast(e.message, 'error'); return false; }
          }
        }
      ]
    });
  }

  let timer;
  qBox.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(load, 260); });
  [statusSel, catSel, deptSel].forEach(n => n.addEventListener('change', load));
  load();

  return el('div.page', {},
    el('div.page-head', {},
      el('h1', { text: 'Project verification' }),
      el('p.muted', { text: 'Check each project and its GitHub link, send feedback, and approve work for recruiters to see.' })
    ),
    countsHost,
    el('div.filters', { style: { marginBottom: '16px' } }, qBox, statusSel, catSel, deptSel),
    listHost
  );
}

/* ==========================================================================
   Recruiter Visibility Governance (Officer & Admin)
   ========================================================================== */
export async function cmsVisibilityView() {
  await loadMeta();
  const qBox = input('q', { type: 'search', placeholder: 'Search student name, roll no, or email…', style: { minWidth: '240px' } });
  const deptSel = select('department', [['', 'All departments'], ...state.meta.departments], '');
  const host = el('div');

  const pages = pagedList(host, {
    address: () => {
      const p = new URLSearchParams();
      if (qBox.value.trim()) p.set('q', qBox.value.trim());
      if (deptSel.value) p.set('department', deptSel.value);
      return `/explorer/visibility/students?${p}`;
    },
    rows: 'students',
    sorts: { Student: 'student', Department: 'department', Coding: 'coding', Projects: 'projects', 'Student consent': 'consent', 'Officer approval': 'approval' },
    empty: () => emptyState('👥', 'No students match', 'Try clearing filters.'),
    draw: (students, _, table) => el('div.table-wrap', {}, el('table', table,
      el('thead', {}, el('tr', {}, ['Student', 'Department', 'Coding', 'Projects', 'Student consent', 'Officer approval', ''].map(h => el('th', { text: h })))),
      el('tbody', {}, students.map(s => el('tr', {},
        el('td', {}, person(s.student_id, s.name, el('div.name', { text: s.name }), el('div.tiny.muted', { text: s.roll_no || s.email }))),
        el('td.small', { text: s.department || '—' }),
        el('td.mono.small', { text: `${s.coding_score} pts (${s.solved_count})` }),
        el('td.mono.small', { text: `${s.approved_projects}/${s.total_projects} approved` }),
        el('td.tiny', {
          text: [
            s.show_to_recruiters ? 'Profile' : 'Hidden',
            s.show_coding_stats ? 'Coding' : null,
            s.show_projects ? 'Projects' : null,
            s.allow_resume_download ? 'Resume' : null
          ].filter(Boolean).join(' · ')
        }),
        el('td', {}, s.officer_approved
          ? el('span.badge.badge-green', { text: 'Authorized' })
          : s.show_to_recruiters
            ? el('span.badge.badge-ochre', { text: 'Awaiting approval' })
            : el('span.badge.badge-clay', { text: 'Not authorized' })),
        el('td.right.nowrap', {}, el('button.btn.btn-sm', {
          text: 'Manage',
          onclick: () => openVisModal(s)
        }))
      )))
    ))
  });
  const { load } = pages;

  function openVisModal(s) {
    const toggles = {
      officer_approved: !!s.officer_approved,
      show_to_recruiters: !!s.show_to_recruiters,
      show_coding_stats: !!s.show_coding_stats,
      show_projects: !!s.show_projects,
      allow_resume_download: !!s.allow_resume_download,
      allow_contact_enquiry: !!s.allow_contact_enquiry,
      show_certifications: !!s.show_certifications
    };
    const labels = {
      officer_approved: 'Placement Cell Authorized for Recruiter Discovery',
      show_to_recruiters: 'Show Profile in Talent Explorer',
      show_coding_stats: 'Show Coding Scores & Rankings',
      show_projects: 'Show Approved Projects',
      allow_resume_download: 'Allow Resume Download',
      allow_contact_enquiry: 'Allow Contact Enquiries',
      show_certifications: 'Show Certifications'
    };
    const noteBox = textarea('officer_note', { value: s.officer_note || '', style: { minHeight: '64px' }, placeholder: 'Optional governance note…' });

    const body = el('div.stack', {},
      el('p.small.muted', { style: { margin: 0 }, text: `Configure recruiter-visible permissions for ${s.name} (${s.roll_no || s.email}).` }),
      el('div.stack-sm', {}, Object.entries(labels).map(([k, lbl]) => {
        const cb = el('input', { type: 'checkbox', checked: toggles[k], onchange: () => { toggles[k] = cb.checked; } });
        return el('label.check', {}, cb, el('span.small', { text: lbl }));
      })),
      field('Officer note', noteBox)
    );

    modal({
      title: `Visibility controls: ${s.name}`,
      body,
      actions: [
        { label: 'Cancel' },
        {
          label: 'Save settings',
          variant: 'primary',
          onClick: async () => {
            try {
              const r = await api.patch(`/explorer/visibility/students/${s.student_id}`, {
                ...toggles,
                officer_note: noteBox.value.trim()
              });
              toast(r.message);
              pages.refresh();
            } catch (e) { toast(e.message, 'error'); return false; }
          }
        }
      ]
    });
  }

  let timer;
  qBox.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(load, 260); });
  deptSel.addEventListener('change', load);
  load();

  return el('div.page', {},
    el('div.page-head', {},
      el('h1', { text: 'Recruiter visibility' }),
      el('p.muted', { text: 'Decide which student profiles recruiters can find, and which details they can see.' })
    ),
    el('div.filters', { style: { marginBottom: '16px' } }, qBox, deptSel),
    host
  );
}
