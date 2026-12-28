import { api } from '../api.js';
import {
  el, field, input, select, textarea, toast, modal, confirmAction,
  stat, emptyState, dateTime, relative, loading
} from '../ui.js';
import { person } from '../photo.js';
import { pagedList } from '../components/paged_list.js';

function scoreTier(score) {
  const n = Number(score || 0);
  if (n >= 70) return 'high';
  if (n >= 42) return 'mid';
  return 'low';
}

export async function cmsMockInterviewsView({ query }) {
  let tab = query.tab || 'overview';
  const tabsHost = el('div.subnav');
  const bodyHost = el('div');

  const tabSpecs = [
    ['overview', 'Analytics and weak areas'],
    ['reports', 'Participation and reports'],
    ['categories', 'Interview categories'],
    ['questions', 'Question bank'],
    ['settings', 'Interview settings']
  ];

  function drawTabs() {
    tabsHost.replaceChildren(...tabSpecs.map(([k, lbl]) => el('button', {
      type: 'button',
      class: `subnav-pill${tab === k ? ' active' : ''}`,
      text: lbl,
      onclick: () => { tab = k; drawTabs(); loadTab(); }
    })));
  }

  async function renderOverviewTab() {
    const d = await api.get('/mock-interviews/admin/overview');
    const s = d.stats;

    bodyHost.replaceChildren(
      el('div.notice.notice-info', { style: { marginBottom: '18px' }, text: d.privacy_notice }),

      el('div.stat-strip', { style: { marginBottom: '16px' } },
        stat('Total interviews', String(s.total_interviews), `${s.completed_interviews} completed · ${s.active_interviews} active`),
        stat('Student participation', String(s.participating_students), `${s.participation_rate}% of ${s.total_students} active students`, 'accent'),
        stat('Average score', `${s.avg_score}%`, `Highest: ${s.top_score}%`),
        stat('Question bank', String(s.active_bank_questions), `${s.bank_questions} total · ${s.active_categories} active categories`)
      ),

      el('div.grid.grid-3', { style: { marginBottom: '22px' } },
        stat('Technical knowledge avg', `${s.avg_technical}%`, 'Cohort technical average'),
        stat('Communication avg', `${s.avg_communication}%`, 'Clarity & structure average', 'accent'),
        stat('Problem-solving avg', `${s.avg_problem_solving}%`, 'Analytical reasoning average')
      ),

      el('div.grid.grid-2', { style: { marginBottom: '22px' } },
        el('div.card', {},
          el('h2', { style: { marginBottom: '12px' }, text: 'Performance by interview category' }),
          d.by_category.length
            ? el('div.bars', {}, d.by_category.map(c => el('div.bar-row', {},
              el('span.small', { text: `${c.category} (${c.attempts})`, title: c.category }),
              el('div.bar-track', {}, el('div.bar-fill', { style: { width: `${c.avg_score}%` } })),
              el('span.mono.right.small', { text: `${c.avg_score}%` })
            )))
            : el('p.small.muted', { text: 'No completed mock interviews yet.' })
        ),

        el('div.card', {},
          el('h2', { style: { marginBottom: '12px' }, text: 'Commonly weak skill areas' }),
          d.common_weak_areas.length
            ? el('div.bars', {}, d.common_weak_areas.map(w => {
              const maxC = Math.max(1, d.common_weak_areas[0]?.count || 1);
              const pct = Math.round((w.count / maxC) * 100);
              return el('div.bar-row', {},
                el('span.small', { text: w.topic, title: w.topic }),
                el('div.bar-track', {}, el('div.bar-fill', { style: { width: `${pct}%`, background: 'var(--ochre)' } })),
                el('span.mono.right.small', { text: `${w.count}x` })
              );
            }))
            : el('p.small.muted', { text: 'Weak skill trends appear once students complete interviews.' })
        )
      ),

      el('div.grid.grid-2', {},
        el('div.card', {},
          el('h2', { style: { marginBottom: '12px' }, text: 'Department participation and scores' }),
          d.by_department.length
            ? el('div.table-wrap', { style: { border: 0 } }, el('table', {},
              el('thead', {}, el('tr', {}, ['Department', 'Students', 'Attempts', 'Avg score'].map(h => el('th', { text: h })))),
              el('tbody', {}, d.by_department.map(dep => el('tr', {},
                el('td.small', { text: dep.department }),
                el('td.mono.small', { text: String(dep.students) }),
                el('td.mono.small', { text: String(dep.attempts) }),
                el('td.mono.small', { text: `${dep.avg_score}%` })
              )))
            ))
            : el('p.small.muted', { text: 'No department participation data yet.' })
        ),

        el('div.card', {},
          el('h2', { style: { marginBottom: '12px' }, text: 'Performance by difficulty level' }),
          d.by_difficulty.length
            ? el('div.bars', {}, d.by_difficulty.map(df => el('div.bar-row', {},
              el('span.small', { text: `${df.difficulty} (${df.attempts})` }),
              el('div.bar-track', {}, el('div.bar-fill', { style: { width: `${df.avg_score}%` } })),
              el('span.mono.right.small', { text: `${df.avg_score}%` })
            )))
            : el('p.small.muted', { text: 'No difficulty breakdown available yet.' })
        )
      )
    );
  }

  async function renderReportsTab() {
    const qBox = input('q', { type: 'search', placeholder: 'Search student, roll no, role…', style: { minWidth: '220px' } });
    const diffSel = select('difficulty', [['', 'All difficulties'], 'Beginner', 'Intermediate', 'Advanced'], '');
    const noteHost = el('div');
    const tableHost = el('div');

    const address = () => {
      const p = new URLSearchParams();
      if (qBox.value.trim()) p.set('q', qBox.value.trim());
      if (diffSel.value) p.set('difficulty', diffSel.value);
      return `/mock-interviews/admin/reports?${p}`;
    };
    const { load: run } = pagedList(tableHost, {
      address, rows: 'reports',
      sorts: { Student: 'student', Department: 'department', 'Category and role': 'role', Overall: 'overall', 'Tech / Comm / PS': 'scores', Completed: 'completed' },
      empty: () => emptyState('📊', 'No completed interview reports match', 'Completed student mock interviews will appear here.'),
      after: (res) => noteHost.replaceChildren(
        el('div.notice.notice-info', { style: { marginBottom: '14px' } },
          res.allow_staff_answer_review
            ? 'Authorized answer review is enabled in settings. Opening a report logs staff access.'
            : 'Privacy mode active: student individual answers are hidden. Only summary scores and topic metrics are shown.'
        )),
      draw: (reports, _, table) => el('div.table-wrap', {}, el('table', table,
            el('thead', {}, el('tr', {}, ['Student', 'Department', 'Category and role', 'Overall', 'Tech / Comm / PS', 'Completed', ''].map(h => el('th', { text: h })))),
            el('tbody', {}, reports.map(r => el('tr', {},
              el('td', {}, person(r.student_id, r.student_name,
                el('div.name', { text: r.student_name }),
                el('div.tiny.mono.muted', { text: r.roll_no || '—' })
              )),
              el('td.small', { text: r.department || '—' }),
              el('td', {},
                el('div.small', { style: { fontWeight: '550' }, text: r.target_role }),
                el('div.tiny.muted', { text: `${r.category_name} · ${r.difficulty}` })
              ),
              el('td.mono', {}, el(`span.match-pill.${scoreTier(r.overall_score)}`, { text: `${Math.round(r.overall_score || 0)}%` })),
              el('td.mono.tiny', { text: `${Math.round(r.technical_knowledge_score || 0)}% · ${Math.round(r.communication_score || 0)}% · ${Math.round(r.problem_solving_score || 0)}%` }),
              el('td.tiny.muted.nowrap', { text: relative(r.completed_at) }),
              el('td.right', {},
                el('a.btn.btn-sm', { href: `#/mock-interviews/report/${r.interview_id}`, text: 'View report' })
              )
            )))
          ))
    });

    let timer;
    qBox.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 250); });
    diffSel.addEventListener('change', run);
    run();

    bodyHost.replaceChildren(
      el('div.filters', { style: { marginBottom: '16px' } }, qBox, diffSel),
      noteHost,
      tableHost
    );
  }

  async function renderCategoriesTab() {
    const { categories } = await api.get('/mock-interviews/admin/categories');

    function openCatModal(existing) {
      const c = existing || {};
      const nameBox = input('name', { value: c.name || '', placeholder: 'e.g. System Design Interview' });
      const iconBox = input('icon', { value: c.icon || '🎙️', placeholder: '🎙️' });
      const descBox = textarea('description', { value: c.description || '', rows: 2 });
      const subBox = textarea('subtopics', {
        value: (c.subtopics || []).join(', '),
        rows: 2,
        placeholder: 'Comma-separated subtopics (e.g. Caching, Load Balancing, Databases)'
      });
      const activeBox = el('input', { type: 'checkbox', checked: c.is_active !== 0 });

      modal({
        title: existing ? `Edit category: ${c.name}` : 'New interview category',
        body: el('div.stack', {},
          el('div.form-grid', {},
            field('Category name *', nameBox),
            field('Icon emoji', iconBox)
          ),
          field('Description', descBox),
          field('Subtopics (comma-separated)', subBox),
          el('label.check', {}, activeBox, el('span', { text: 'Active for students' }))
        ),
        actions: [
          { label: 'Cancel' },
          {
            label: existing ? 'Save changes' : 'Create category',
            variant: 'primary',
            onClick: async () => {
              const payload = {
                name: nameBox.value.trim(),
                icon: iconBox.value.trim() || '🎙️',
                description: descBox.value.trim(),
                subtopics: subBox.value,
                is_active: activeBox.checked
              };
              try {
                const res = existing
                  ? await api.put(`/mock-interviews/admin/categories/${existing.id}`, payload)
                  : await api.post('/mock-interviews/admin/categories', payload);
                toast(res.message);
                renderCategoriesTab();
              } catch (e) { toast(e.message, 'error'); return false; }
            }
          }
        ]
      });
    }

    bodyHost.replaceChildren(
      el('div.row.between.wrap', { style: { marginBottom: '14px' } },
        el('p.small.muted', { style: { margin: 0 }, text: 'Manage interview categories and subtopic coverage available to students.' }),
        el('button.btn.btn-sm.btn-primary', { text: '+ Add category', onclick: () => openCatModal(null) })
      ),
      el('div.grid.grid-2', {}, categories.map(c => el('div.card', {},
        el('div.row.between', { style: { marginBottom: '8px' } },
          el('div.row', { style: { gap: '8px' } },
            el('span', { style: { fontSize: '1.3rem' }, text: c.icon }),
            el('h3', { text: c.name })
          ),
          c.is_active ? el('span.badge.badge-green', { text: 'Active' }) : el('span.badge.badge-clay', { text: 'Inactive' })
        ),
        el('p.small.muted', { text: c.description }),
        c.subtopics?.length ? el('div.row.wrap', { style: { gap: '4px', marginBottom: '10px' } },
          c.subtopics.map(st => el('span.badge', { text: st }))
        ) : null,
        el('div.row.between', {},
          el('span.tiny.mono.muted', { text: `${c.question_count} bank qs · ${c.interview_count} sessions` }),
          el('button.btn.btn-sm', { text: 'Edit', onclick: () => openCatModal(c) })
        )
      )))
    );
  }

  async function renderQuestionsTab() {
    const { categories } = await api.get('/mock-interviews/admin/categories');

    const catFilter = select('cat', [['', 'All categories'], ...categories.map(c => [c.id, c.name])], '');
    const diffFilter = select('diff', [['', 'All difficulties'], 'Beginner', 'Intermediate', 'Advanced'], '');
    const qFilter = input('q', { type: 'search', placeholder: 'Search question or topic…', style: { minWidth: '210px' } });
    const listHost = el('div');

    const address = () => {
      const p = new URLSearchParams();
      if (catFilter.value) p.set('category_id', catFilter.value);
      if (diffFilter.value) p.set('difficulty', diffFilter.value);
      if (qFilter.value.trim()) p.set('q', qFilter.value.trim());
      return `/mock-interviews/admin/questions?${p}`;
    };

    function openQModal(existing) {
      const q = existing || {};
      const catSel = select('category_id', categories.map(c => [c.id, c.name]), q.category_id || categories[0]?.id);
      const topicBox = input('topic', { value: q.topic || '', placeholder: 'e.g. SQL Injection' });
      const roleBox = input('target_role', { value: q.target_role || 'Any', placeholder: 'Any or specific role' });
      const diffSel = select('difficulty', ['Beginner', 'Intermediate', 'Advanced'], q.difficulty || 'Intermediate');
      const qText = textarea('question_text', { value: q.question_text || '', rows: 3, placeholder: 'Enter interview question…' });
      const ptsBox = textarea('expected_points', {
        value: (q.expected_points || []).join('\n'),
        rows: 3,
        placeholder: 'One expected key point per line'
      });
      const hintsBox = textarea('follow_up_hints', {
        value: (q.follow_up_hints || []).join('\n'),
        rows: 2,
        placeholder: 'Optional follow-up question prompts (one per line)'
      });
      const sampleBox = textarea('sample_answer', { value: q.sample_answer || '', rows: 3, placeholder: 'Strong reference answer…' });
      const activeBox = el('input', { type: 'checkbox', checked: q.is_active !== 0 });

      modal({
        title: existing ? `Edit question #${q.id}` : 'Add question to fallback and curated bank',
        width: '680px',
        body: el('div.stack', {},
          el('div.form-grid', {},
            field('Category *', catSel),
            field('Topic *', topicBox),
            field('Target role', roleBox),
            field('Difficulty', diffSel)
          ),
          field('Question text *', qText),
          field('Expected key points (one per line)', ptsBox),
          field('Follow-up hints (one per line)', hintsBox),
          field('Strong sample answer', sampleBox),
          el('label.check', {}, activeBox, el('span', { text: 'Active in question bank' }))
        ),
        actions: [
          { label: 'Cancel' },
          {
            label: existing ? 'Save question' : 'Add question',
            variant: 'primary',
            onClick: async () => {
              const payload = {
                category_id: Number(catSel.value),
                topic: topicBox.value.trim() || 'General',
                target_role: roleBox.value.trim() || 'Any',
                difficulty: diffSel.value,
                question_text: qText.value.trim(),
                expected_points: ptsBox.value,
                follow_up_hints: hintsBox.value,
                sample_answer: sampleBox.value.trim(),
                is_active: activeBox.checked
              };
              try {
                const res = existing
                  ? await api.put(`/mock-interviews/admin/questions/${existing.id}`, payload)
                  : await api.post('/mock-interviews/admin/questions', payload);
                toast(res.message);
                questions.refresh();
              } catch (e) { toast(e.message, 'error'); return false; }
            }
          }
        ]
      });
    }

    const questions = pagedList(listHost, {
      address, rows: 'questions',
      empty: () => emptyState('❓', 'No bank questions match', 'Add questions or clear filters.'),
      draw: (list) => el('div.stack', {}, list.map(q => el('div.card.card-tight', {},
            el('div.row.between.wrap', { style: { marginBottom: '6px' } },
              el('div.row.wrap', { style: { gap: '6px' } },
                el('span.badge.badge-ink', { text: q.category_name }),
                el('span.badge.badge-ochre', { text: q.topic }),
                el('span.badge', { text: q.difficulty }),
                el('span.badge', { text: `Role: ${q.target_role}` }),
                !q.is_active ? el('span.badge.badge-clay', { text: 'Inactive' }) : null
              ),
              el('div.row', { style: { gap: '6px' } },
                el('button.btn.btn-sm', { text: 'Edit', onclick: () => openQModal(q) }),
                el('button.btn.btn-sm.btn-danger', {
                  text: 'Delete',
                  onclick: () => confirmAction({
                    title: 'Delete bank question?',
                    message: 'This removes the question from the fallback/curated bank.',
                    confirmLabel: 'Delete',
                    variant: 'danger',
                    onConfirm: async () => {
                      await api.del(`/mock-interviews/admin/questions/${q.id}`);
                      toast('Question deleted.');
                      questions.refresh();
                    }
                  })
                })
              )
            ),
            el('div', { style: { fontWeight: '600', marginBottom: '4px' }, text: q.question_text }),
            q.expected_points?.length
              ? el('div.tiny.muted', { text: `Key points: ${q.expected_points.join(' · ')}` })
              : null
          )))
    });

    let timer;
    qFilter.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(questions.load, 250); });
    [catFilter, diffFilter].forEach(n => n.addEventListener('change', questions.load));
    questions.load();

    bodyHost.replaceChildren(
      el('div.row.between.wrap', { style: { marginBottom: '12px' } },
        el('div.row.wrap', {}, qFilter, catFilter, diffFilter),
        el('button.btn.btn-sm.btn-primary', { text: '+ Add question', onclick: () => openQModal(null) })
      ),
      listHost
    );
  }

  async function renderSettingsTab() {
    const { settings } = await api.get('/mock-interviews/admin/settings');

    const durBox = input('default_duration_minutes', { type: 'number', min: 5, max: 90, value: settings.default_duration_minutes });
    const qCntBox = input('default_question_count', { type: 'number', min: 3, max: 15, value: settings.default_question_count });
    const followBox = input('max_followups_per_topic', { type: 'number', min: 0, max: 3, value: settings.max_followups_per_topic });

    const voiceCb = el('input', { type: 'checkbox', checked: settings.allow_voice_answers === 1 });
    const skipCb = el('input', { type: 'checkbox', checked: settings.allow_skip_question === 1 });
    const aiCb = el('input', { type: 'checkbox', checked: settings.enable_ai_api === 1 });
    const privacyCb = el('input', { type: 'checkbox', checked: settings.allow_staff_answer_review === 1 });

    const saveBtn = el('button.btn.btn-primary', {
      text: 'Save interview settings',
      onclick: async () => {
        try {
          const res = await api.put('/mock-interviews/admin/settings', {
            default_duration_minutes: Number(durBox.value),
            default_question_count: Number(qCntBox.value),
            max_followups_per_topic: Number(followBox.value),
            allow_voice_answers: voiceCb.checked,
            allow_skip_question: skipCb.checked,
            enable_ai_api: aiCb.checked,
            allow_staff_answer_review: privacyCb.checked
          });
          toast(res.message);
          renderSettingsTab();
        } catch (e) { toast(e.message, 'error'); }
      }
    });

    bodyHost.replaceChildren(
      el('div.card', {},
        el('div.row.between.wrap', { style: { marginBottom: '14px' } },
          el('div', {},
            el('h2', { text: 'AI mock interview configuration' }),
            el('p.small.muted', { style: { margin: '2px 0 0' }, text: 'Control session defaults, AI backend usage, voice/skip options, and student answer privacy.' })
          ),
          el('span.badge', {
            text: settings.ai_api_configured ? `AI service: ${settings.ai_provider} · ${settings.ai_model}` : 'Built-in questions and scoring'
          })
        ),

        el('div.grid.grid-3', { style: { marginBottom: '16px' } },
          field('Default duration (minutes)', durBox, '5 to 90 minutes'),
          field('Default question count', qCntBox, '3 to 15 questions'),
          field('Max follow-ups per topic', followBox, '0 to 3 follow-up questions')
        ),

        el('div.stack', { style: { marginBottom: '18px' } },
          el('label.check', {}, voiceCb, el('span', { text: 'Enable voice answer mode (Web Speech API)' })),
          el('label.check', {}, skipCb, el('span', { text: 'Allow students to skip difficult questions' })),
          el('label.check', {}, aiCb, el('span', { text: 'Use external AI API when backend key is configured (automatically falls back to hybrid engine on error)' })),
          el('label.check', {}, privacyCb, el('span', { text: 'Allow authorized staff to view individual student answer transcripts in detailed reports (OFF by default to preserve student privacy)' }))
        ),

        saveBtn
      )
    );
  }

  async function loadTab() {
    bodyHost.replaceChildren(loading());
    try {
      if (tab === 'overview') await renderOverviewTab();
      else if (tab === 'reports') await renderReportsTab();
      else if (tab === 'categories') await renderCategoriesTab();
      else if (tab === 'questions') await renderQuestionsTab();
      else if (tab === 'settings') await renderSettingsTab();
    } catch (e) {
      bodyHost.replaceChildren(el('div.notice.notice-error', { text: e.message }));
    }
  }

  drawTabs();
  loadTab();

  return el('div.page', {},
    el('div.page-head', {},
      el('h1', { text: 'AI mock interviews' }),
      el('p.muted', { text: 'See who is practising and where they struggle, and manage categories, questions and settings.' })
    ),
    tabsHost,
    bodyHost
  );
}
