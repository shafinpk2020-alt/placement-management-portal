import { api } from '../api.js';
import {
  el, field, input, select, textarea, toast, modal, confirmAction, stat, emptyState,
  date, loading, words, profileHero
} from '../ui.js';
import { loadMeta, state } from '../store.js';
import { avatar, person } from '../photo.js';
import { navigate } from '../router.js';
import { pagedList } from '../components/paged_list.js';
import {
  projectStatusBadge, projectSummaryCard, screenshotGallery,
  renderTechBadges, difficultyBadge
} from '../components/project_media.js';

function openEnquiryModal(studentId, studentName, projectId = null, onDone) {
  const msg = textarea('message', {
    placeholder: `Hi ${studentName}, we reviewed your profile and verified projects on the MESKC Placement Portal and would like to connect regarding...`
  });
  modal({
    title: `Send recruitment enquiry to ${studentName}`,
    body: el('div', {},
      el('p.small.muted', { text: 'The student will receive an instant portal notification with your company name and message.' }),
      field('Message', msg)
    ),
    actions: [
      { label: 'Cancel' },
      {
        label: 'Send enquiry',
        variant: 'primary',
        onClick: async () => {
          if (!msg.value.trim()) {
            toast('Please enter a message.', 'error');
            return false;
          }
          try {
            const r = await api.post('/explorer/enquiries', {
              student_id: studentId,
              project_id: projectId,
              message: msg.value.trim()
            });
            toast(r.message);
            onDone?.();
          } catch (e) {
            toast(e.message, 'error');
            return false;
          }
        }
      }
    ]
  });
}

function openShortlistModal(studentId, studentName, existing = null, projectId = null, onDone) {
  const st = select('status', [
    ['shortlisted', 'Shortlisted'],
    ['contacted', 'Contacted'],
    ['interviewing', 'Interviewing'],
    ['archived', 'Archived']
  ], existing?.status || 'shortlisted');
  const note = textarea('note', {
    value: existing?.note || '',
    placeholder: 'Internal evaluation note (visible only to you)...'
  });

  modal({
    title: `Shortlist ${studentName}`,
    body: el('div', {},
      field('Shortlist stage', st),
      field('Recruiter note', note)
    ),
    actions: [
      { label: 'Cancel' },
      {
        label: 'Save shortlist',
        variant: 'primary',
        onClick: async () => {
          try {
            const r = await api.post('/explorer/shortlists', {
              student_id: studentId,
              project_id: projectId,
              status: st.value,
              note: note.value.trim()
            });
            toast(r.message);
            onDone?.();
          } catch (e) {
            toast(e.message, 'error');
            return false;
          }
        }
      }
    ]
  });
}

/* ==========================================================================
   Student Talent & Project Explorer (Main Recruiter Explorer Page)
   ========================================================================== */
export async function recruiterTalentExplorerView({ query }) {
  await loadMeta();
  const projMeta = await api.get('/projects/meta');

  const tabs = [
    ['students', 'Student talent explorer'],
    ['projects', 'Verified project showcase'],
    ['coding', 'Coding performance'],
    ['shortlists', 'Shortlisted candidates']
  ];

  let tab = tabs.some(([k]) => k === query.tab) ? query.tab : 'students';
  const bodyHost = el('div');
  const subnav = el('div.subnav');

  function drawTabs() {
    subnav.replaceChildren(...tabs.map(([k, lbl]) =>
      el('button', {
        class: `subnav-pill${tab === k ? ' active' : ''}`,
        text: lbl,
        onclick: () => {
          if (tab === k) return;
          navigate(k === 'students' ? '/recruiter/talent' : `/recruiter/talent?tab=${k}`);
        }
      })
    ));
  }

  async function renderStudentsTab() {
    const qBox = input('q', { type: 'search', placeholder: 'Search student name, roll no, project…', style: { minWidth: '210px' } });
    const deptSel = select('department', [['', 'All departments'], ...state.meta.departments], '');
    const skillBox = input('skill', { placeholder: 'Technical skill (e.g. React)' });
    const langSel = select('language', [
      ['', 'Any language'],
      ['python', 'Python'], ['javascript', 'JavaScript'], ['java', 'Java'], ['c', 'C'], ['cpp', 'C++']
    ], '');
    const catSel = select('project_category', [['', 'All project categories'], ...projMeta.categories], '');
    const techBox = input('tech_stack', { placeholder: 'Tech stack (e.g. Node.js)' });
    const perfSel = select('coding_perf', [
      ['', 'Any coding performance'],
      ['active', 'Active coders (> 0 pts)'],
      ['intermediate', 'Intermediate (≥ 30 pts)'],
      ['top', 'Top performers (≥ 60 pts)'],
      ['competition_ranked', 'Competition ranked']
    ], '');
    const statusSel = select('project_status', [
      ['Approved', 'Approved projects only'],
      ['has_approved', 'Students with ≥ 1 approved project']
    ], 'Approved');
    const certBox = input('certification', { placeholder: 'Certification (e.g. AWS)' });
    const shortCb = el('input', { type: 'checkbox' });
    const listHost = el('div');

    const pages = pagedList(listHost, {
      waiting: 'Searching verified talent…',
      address: () => {
        const p = new URLSearchParams();
        if (qBox.value.trim()) p.set('q', qBox.value.trim());
        if (deptSel.value) p.set('department', deptSel.value);
        if (skillBox.value.trim()) p.set('skill', skillBox.value.trim());
        if (langSel.value) p.set('language', langSel.value);
        if (catSel.value) p.set('project_category', catSel.value);
        if (techBox.value.trim()) p.set('tech_stack', techBox.value.trim());
        if (perfSel.value) p.set('coding_perf', perfSel.value);
        if (statusSel.value) p.set('project_status', statusSel.value);
        if (certBox.value.trim()) p.set('certification', certBox.value.trim());
        if (shortCb.checked) p.set('shortlisted_only', '1');
        return `/explorer/students?${p}`;
      },
      rows: 'students',
      empty: () => emptyState('🔍', 'No matching talent profiles', 'Try broadening your filters or clearing a search term.'),
      draw: (students) => el('div.grid.grid-2', {}, students.map(s => {
          const codingLine = s.coding
            ? `Coding: ${s.coding.total_score} pts · ${s.coding.solved_count} solved${s.coding.global_rank ? ` · Rank #${s.coding.global_rank}` : ''}`
            : 'Coding stats hidden by student privacy';

          return el('article.card', {},
            el('div.row-top', {},
              avatar(s.id, s.name, 'div.avatar.avatar-lg'),
              el('div.grow', {},
                el('div.row.between.wrap', {},
                  el('h3', {}, el('a', { href: `#/recruiter/talent/${s.id}`, text: s.name })),
                  s.shortlist_status ? el('span.badge.badge-ochre', { text: `★ ${words(s.shortlist_status)}` }) : null
                ),
                el('div.tiny.muted', { text: `${s.roll_no || '—'} · ${s.department || '—'} · CGPA ${Number(s.cgpa || 0).toFixed(2)}` })
              )
            ),

            el('div.notice.notice-info.tiny', { style: { marginTop: '10px', padding: '7px 10px' }, text: codingLine }),

            s.skills.length ? el('div.row.wrap', { style: { gap: '5px', marginTop: '10px' } },
              s.skills.slice(0, 6).map(sk => el('span.badge', { text: sk }))
            ) : null,

            s.languages.length ? el('div.row.wrap', { style: { gap: '5px', marginTop: '6px' } },
              el('span.tiny.faint', { text: 'Languages:' }),
              s.languages.map(l => el('span.badge.badge-green', { text: l }))
            ) : null,

            s.projects.length ? el('div.stack-sm', { style: { marginTop: '10px', paddingTop: '10px', borderTop: '1px solid var(--line-soft)' } },
              el('div.eyebrow', { text: `Verified projects (${s.projects.length})` }),
              s.projects.slice(0, 2).map(pr => el('div.row.between.proj-line', {},
                el('a.small.ellipsis', { href: `#/recruiter/projects/${pr.id}`, style: { fontWeight: '600' }, text: pr.title }),
                el('span.badge', { text: pr.category })
              ))
            ) : el('div.tiny.muted', { style: { marginTop: '10px' }, text: 'No approved projects showcased yet.' }),

            s.academy_certificates?.length ? el('div.row.wrap', { style: { gap: '6px', marginTop: '8px' } }, s.academy_certificates.slice(0, 2).map(c =>
              el('a.badge.badge-green', { href: c.verify_path, target: '_blank', rel: 'noopener', title: `Verify certificate ${c.certificate_code}`, text: `🏆 ${c.course_title}` }))) : null,
            s.certifications.length ? el('div.tiny.muted', { style: { marginTop: '8px' }, text: `Certifications: ${s.certifications.slice(0, 2).join(', ')}` }) : null,

            el('div.row.between.wrap', { style: { marginTop: '14px', paddingTop: '10px', borderTop: '1px solid var(--line-soft)' } },
              el('div.row', { style: { gap: '6px' } },
                el('a.btn.btn-sm.btn-primary', { href: `#/recruiter/talent/${s.id}`, text: 'Full profile →' }),
                s.permissions.allow_resume_download
                  ? el('button.btn.btn-sm', {
                    text: 'Resume',
                    onclick: () => api.download(`/students/${s.id}/resume`, s.resume_name).catch(e => toast(e.message, 'error'))
                  })
                  : null
              ),
              el('div.row', { style: { gap: '6px' } },
                el('button.btn.btn-sm', {
                  text: s.shortlist_status ? '★ Shortlisted' : '☆ Shortlist',
                  onclick: () => openShortlistModal(s.id, s.name, { status: s.shortlist_status, note: s.shortlist_note }, null, pages.refresh)
                }),
                s.permissions.allow_contact_enquiry
                  ? el('button.btn.btn-sm.btn-accent', {
                    text: 'Enquire',
                    onclick: () => openEnquiryModal(s.id, s.name, null, pages.refresh)
                  })
                  : null
              )
            )
          );
        }))
    });
    const { load } = pages;

    let timer;
    [qBox, skillBox, techBox, certBox].forEach(n => n.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(load, 260); }));
    [deptSel, langSel, catSel, perfSel, statusSel, shortCb].forEach(n => n.addEventListener('change', load));
    load();

    bodyHost.replaceChildren(
      el('div.card.card-tight', { style: { marginBottom: '16px' } },
        el('div.filters.filters-many', {},
          qBox, deptSel, langSel, catSel, perfSel, statusSel, skillBox, techBox, certBox,
          el('label.check', {}, shortCb, el('span.small', { text: 'Shortlisted only' }))
        )
      ),
      listHost
    );
  }

  async function renderProjectsTab() {
    const qBox = input('q', { type: 'search', placeholder: 'Search verified projects…', style: { minWidth: '220px' } });
    const catSel = select('category', [['', 'All categories'], ...projMeta.categories], '');
    const deptSel = select('department', [['', 'All departments'], ...state.meta.departments], '');
    const langSel = select('language', [['', 'Any language'], ['python', 'Python'], ['javascript', 'JavaScript'], ['java', 'Java'], ['c', 'C'], ['cpp', 'C++']], '');
    const techBox = input('tech_stack', { placeholder: 'Tech stack (React, SQL…)' });
    const listHost = el('div');

    const { load } = pagedList(listHost, {
      waiting: 'Loading verified project showcase…',
      address: () => {
        const p = new URLSearchParams();
        if (qBox.value.trim()) p.set('q', qBox.value.trim());
        if (catSel.value) p.set('category', catSel.value);
        if (deptSel.value) p.set('department', deptSel.value);
        if (langSel.value) p.set('language', langSel.value);
        if (techBox.value.trim()) p.set('tech_stack', techBox.value.trim());
        return `/explorer/projects?${p}`;
      },
      rows: 'projects',
      empty: () => emptyState('🚀', 'No verified projects match', 'Only Placement Officer approved projects appear here.'),
      draw: (projects) => el('div.grid.grid-2', {}, projects.map(pr => projectSummaryCard(pr, {
        href: `#/recruiter/projects/${pr.id}`,
        actions: [
          pr.github_url ? el('a.btn.btn-sm', { href: pr.github_url, target: '_blank', rel: 'noopener', text: 'GitHub ↗' }) : null,
          el('a.btn.btn-sm.btn-primary', { href: `#/recruiter/projects/${pr.id}`, text: 'Project details →' })
        ]
      })))
    });

    let timer;
    [qBox, techBox].forEach(n => n.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(load, 260); }));
    [catSel, deptSel, langSel].forEach(n => n.addEventListener('change', load));
    load();

    bodyHost.replaceChildren(
      el('div.card.card-tight', { style: { marginBottom: '16px' } },
        el('div.filters', {}, qBox, catSel, deptSel, langSel, techBox)
      ),
      listHost
    );
  }

  async function renderCodingTab() {
    const deptSel = select('department', [['', 'All departments'], ...state.meta.departments], '');
    const langSel = select('language', [
      ['', 'All languages'], ['python', 'Python'], ['javascript', 'JavaScript'], ['java', 'Java'], ['c', 'C'], ['cpp', 'C++']
    ], '');
    const diffSel = select('difficulty', [
      ['', 'All difficulty levels'], ['Easy', 'Solved Easy'], ['Medium', 'Solved Medium'], ['Hard', 'Solved Hard']
    ], '');
    const minScore = select('min_score', [
      ['', 'Any score'], ['10', 'Score ≥ 10'], ['30', 'Score ≥ 30'], ['60', 'Score ≥ 60']
    ], '');
    const host = el('div');

    const { load } = pagedList(host, {
      waiting: 'Loading authorized coding performance…',
      address: () => {
        const p = new URLSearchParams();
        if (deptSel.value) p.set('department', deptSel.value);
        if (langSel.value) p.set('language', langSel.value);
        if (diffSel.value) p.set('difficulty', diffSel.value);
        if (minScore.value) p.set('min_score', minScore.value);
        return `/explorer/coding-performance?${p}`;
      },
      rows: 'candidates',
      sorts: { Rank: 'rank', Student: 'student', Department: 'department', Score: 'score', 'Completed challenges': 'solved' },
      empty: () => emptyState('💻', 'No authorized coding profiles match', 'Only students who opted into sharing coding performance appear here.'),
      draw: (candidates, _, table) => el('div.table-wrap', {}, el('table', table,
        el('thead', {}, el('tr', {},
          ['Rank', 'Student', 'Department', 'Score', 'Difficulty (E/M/H)', 'Completed challenges', 'Competitions', 'Languages', ''].map(h => el('th', { text: h }))
        )),
        el('tbody', {}, candidates.map(c => el('tr', {},
          el('td.mono', { style: { fontWeight: '700' }, text: `#${c.display_rank}` }),
          el('td', {}, person(c.student_id, c.student_name,
            el('a.name', { href: `#/recruiter/talent/${c.student_id}`, text: c.student_name }),
            el('div.tiny.muted', { text: `${c.roll_no || '—'} · CGPA ${Number(c.cgpa || 0).toFixed(2)}` })
          )),
          el('td.small', { text: c.department || '—' }),
          el('td.mono', { style: { fontWeight: '600' }, text: String(c.total_score) }),
          el('td.mono.tiny', { text: `${c.easy_solved} / ${c.medium_solved} / ${c.hard_solved}` }),
          el('td.small', {
            title: c.completed_challenges.map(ch => ch.title).join(', '),
            text: c.completed_challenges.length ? `${c.completed_challenges.length}: ${c.completed_challenges.slice(0, 2).map(ch => ch.title).join(', ')}` : '—'
          }),
          el('td.tiny', {
            text: c.competitions.length ? c.competitions.map(cp => `#${cp.rank_position} ${cp.title}`).join(' · ') : '—'
          }),
          el('td', {}, el('div.row.wrap', { style: { gap: '4px' } }, c.languages_used.map(l => el('span.badge.badge-green', { text: l })))),
          el('td.right.nowrap', {},
            el('a.btn.btn-sm.btn-primary', { href: `#/recruiter/talent/${c.student_id}`, text: 'View profile' })
          )
        )))
      ))
    });

    [deptSel, langSel, diffSel, minScore].forEach(n => n.addEventListener('change', load));
    load();

    bodyHost.replaceChildren(
      el('div.notice.notice-info.small', { style: { marginBottom: '14px' },
        text: 'Showing only verified student coding performance authorized by student privacy controls and the placement cell.' }),
      el('div.filters', { style: { marginBottom: '16px' } }, deptSel, langSel, diffSel, minScore),
      host
    );
  }

  async function renderShortlistsTab() {
    const { shortlists } = await api.get('/explorer/shortlists');
    if (!shortlists.length) {
      bodyHost.replaceChildren(emptyState('⭐', 'No shortlisted candidates yet',
        'Shortlist students from the Talent Explorer or Project Details page to track them here.'));
      return;
    }

    bodyHost.replaceChildren(el('div.table-wrap', {}, el('table', {},
      el('thead', {}, el('tr', {}, ['Student', 'Department', 'CGPA', 'Coding score', 'Stage', 'Note / Enquiry', ''].map(h => el('th', { text: h })))),
      el('tbody', {}, shortlists.map(s => el('tr', {},
        el('td', {}, person(s.student_id, s.student_name,
          el('a.name', { href: `#/recruiter/talent/${s.student_id}`, text: s.student_name }),
          el('div.tiny.muted', { text: s.roll_no || '—' })
        )),
        el('td.small', { text: s.department || '—' }),
        el('td.mono.small', { text: Number(s.cgpa || 0).toFixed(2) }),
        el('td.mono.small', { text: `${s.coding_score} pts (${s.solved_count} solved)` }),
        el('td', {}, el('span.badge.badge-ochre', { text: words(s.status) })),
        el('td.small.muted', { text: s.enquiry_message || s.note || '—' }),
        el('td.right.nowrap', {},
          el('div.row', { style: { justifyContent: 'flex-end', gap: '6px' } },
            el('a.btn.btn-sm', { href: `#/recruiter/talent/${s.student_id}`, text: 'Profile' }),
            el('button.btn.btn-sm.btn-danger', {
              text: 'Remove',
              onclick: () => confirmAction({
                title: 'Remove from your shortlist?',
                message: 'The student’s profile stays available in the talent explorer.',
                confirmLabel: 'Remove', variant: 'danger',
                onConfirm: async () => {
                  await api.del(`/explorer/shortlists/${s.student_id}`);
                  toast('Removed from shortlist.');
                  renderShortlistsTab();
                }
              })
            })
          )
        )
      )))
    )));
  }

  async function loadTab() {
    bodyHost.replaceChildren(loading());
    if (tab === 'students') return renderStudentsTab();
    if (tab === 'projects') return renderProjectsTab();
    if (tab === 'coding') return renderCodingTab();
    return renderShortlistsTab();
  }

  drawTabs();
  loadTab();

  return el('div.page', {},
    el('div.page-head', {},
      el('div.row.between.wrap', {},
        el('div', {},
          el('h1', { text: 'Talent explorer' }),
          el('p.muted', { text: 'Find students by skill, project or coding score, and save the ones you like.' })
        ),
        el('a.btn', { href: '#/', text: '← Back to recruiter dashboard' })
      )
    ),
    subnav,
    bodyHost
  );
}

/* ==========================================================================
   Full Student Technical Profile View
   ========================================================================== */
export async function recruiterStudentProfileView({ params }) {
  const { student: s } = await api.get(`/explorer/students/${params.id}`);

  const reload = () => navigate(`/recruiter/talent/${s.id}`);
  const isStaff = state.user?.role === 'admin' || state.user?.role === 'officer';
  const canVerify = state.user?.role === 'admin' ||
    (state.user?.role === 'officer' && state.permissions?.manage_student_visibility);
  const verifyButton = canVerify ? el('button.btn', {
    text: s.academic_verified ? 'Unlock academic record' : '✓ Verify academic record',
    title: s.academic_verified
      ? 'Let the student edit their marks, CGPA and backlogs again'
      : 'Confirm the marks, CGPA and backlogs against college records. The student can no longer change them.',
    onclick: async (e) => {
      e.currentTarget.disabled = true;
      try {
        const res = await api.patch(`/students/${s.id}/academic`, { verified: !s.academic_verified });
        toast(res.message);
        reload();
      } catch (err) { toast(err.message, 'error'); e.currentTarget.disabled = false; }
    }
  }) : null;

  return el('div.page', {},
    el('a.small.muted', { href: '#/recruiter/talent', text: '← Back to talent and project explorer' }),

    el('div', { style: { height: '12px' } }),
    profileHero({
      face: avatar(s.id, s.name, 'div.profile-face'),
      name: s.name,
      sub: `${s.roll_no || '—'} · ${s.department || '—'} · ${s.programme || ''} · Batch ${s.batch_year || '—'}`,
      tags: [
        s.shortlist ? el('span.badge.badge-ochre', { text: `★ ${s.shortlist.status}` }) : null,
        s.academic_verified
          ? el('span.badge.badge-green', { text: '✓ Academics verified by placement cell' })
          : (isStaff ? el('span.badge', { text: 'Academics not yet verified' }) : null),
        s.permissions.allow_resume_download ? null : el('span.badge', { text: 'Resume download restricted by student' }),
        s.permissions.allow_contact_enquiry ? null : el('span.badge', { text: 'Enquiries disabled by student' })
      ],
      actions: [
        verifyButton,
        s.permissions.allow_resume_download ? el('button.btn', {
          text: '📄 Download resume',
          onclick: () => api.download(`/students/${s.id}/resume`, s.resume_name).catch(e => toast(e.message, 'error'))
        }) : null,
        el('button.btn', {
          text: s.shortlist ? '★ Update shortlist' : '☆ Shortlist student',
          onclick: () => openShortlistModal(s.id, s.name, s.shortlist, null, reload)
        }),
        s.permissions.allow_contact_enquiry ? el('button.btn.btn-primary', {
          text: '✉ Send recruitment enquiry',
          onclick: () => openEnquiryModal(s.id, s.name, null, reload)
        }) : null
      ],
      facts: [
        ['cap', 'CGPA', s.cgpa ? Number(s.cgpa).toFixed(2) : '—'],
        ['alert', 'Active backlogs', String(s.backlogs_active ?? 0)],
        ['code', 'Coding score', s.coding ? `${s.coding.total_score}${s.coding.global_rank ? ` (rank ${s.coding.global_rank})` : ''}` : 'Private'],
        ['check-circle', s.coding ? `Solved: ${s.coding.easy_solved} easy, ${s.coding.medium_solved} medium, ${s.coding.hard_solved} hard` : 'Challenges solved', s.coding ? String(s.coding.solved_count) : 'Private'],
        ['rocket', 'Verified projects', String(s.projects.length)]
      ]
    }),

    el('div.grid.grid-side', {},
      el('div.stack-lg', {},
        s.about ? el('div.card', {},
          el('h2', { style: { marginBottom: '8px' }, text: 'About' }),
          el('p.muted', { style: { margin: 0, whiteSpace: 'pre-wrap' }, text: s.about })
        ) : null,

        el('div.card', {},
          el('h2', { style: { marginBottom: '12px' }, text: `Verified projects (${s.projects.length})` }),
          s.projects.length
            ? el('div.grid.grid-2', {}, s.projects.map(p => projectSummaryCard(p, {
              href: `#/recruiter/projects/${p.id}`,
              actions: [
                p.github_url ? el('a.btn.btn-sm', { href: p.github_url, target: '_blank', rel: 'noopener', text: 'GitHub ↗' }) : null,
                p.live_demo_url ? el('a.btn.btn-sm', { href: p.live_demo_url, target: '_blank', rel: 'noopener', text: 'Live demo ↗' }) : null,
                el('a.btn.btn-sm.btn-primary', { href: `#/recruiter/projects/${p.id}`, text: 'Details' })
              ]
            })))
            : el('p.small.muted', { text: s.permissions.show_projects ? 'No approved projects yet.' : 'Projects hidden by student privacy settings.' })
        ),

        s.coding ? el('div.card', {},
          el('h2', { style: { marginBottom: '12px' }, text: 'Coding challenge and competition performance' }),
          s.coding.competition_achievements.length ? el('div', { style: { marginBottom: '14px' } },
            el('div.eyebrow', { style: { marginBottom: '6px' }, text: 'Competition achievements' }),
            el('div.row.wrap', { style: { gap: '8px' } }, s.coding.competition_achievements.map(ca =>
              el('span.badge.badge-ochre', { text: `🏆 Rank #${ca.rank_position} · ${ca.title} (${ca.total_score} pts)` })
            ))
          ) : null,
          s.coding.solved_challenges.length
            ? el('div.table-wrap', { style: { border: 0 } }, el('table', {},
              el('thead', {}, el('tr', {}, ['Challenge', 'Difficulty', 'Score', 'Languages'].map(h => el('th', { text: h })))),
              el('tbody', {}, s.coding.solved_challenges.map(ch => el('tr', {},
                el('td.small', { text: ch.title }),
                el('td', {}, difficultyBadge(ch.difficulty)),
                el('td.mono.small', { text: `${ch.best_score}/${ch.marks}` }),
                el('td', {}, el('div.row.wrap', { style: { gap: '4px' } }, ch.languages.map(l => el('span.badge', { text: l }))))
              )))
            ))
            : el('p.small.muted', { text: 'No completed coding challenges yet.' })
        ) : null
      ),

      el('div.stack', {},
        el('div.card', {},
          el('h3', { style: { marginBottom: '10px' }, text: 'Technical skills and languages' }),
          el('div.eyebrow', { style: { marginBottom: '6px' }, text: 'Programming languages' }),
          s.languages.length
            ? el('div.row.wrap', { style: { gap: '5px', marginBottom: '12px' } }, s.languages.map(l => el('span.badge.badge-green', { text: l })))
            : el('p.tiny.muted', { text: 'None recorded yet' }),
          el('div.eyebrow', { style: { marginBottom: '6px' }, text: 'Skills' }),
          s.skills.length
            ? el('div.row.wrap', { style: { gap: '5px' } }, s.skills.map(sk => el('span.badge', { text: sk })))
            : el('p.tiny.muted', { text: 'No skills listed' }),
          s.verified_skills?.length ? [el('div.eyebrow', { style: { margin: '14px 0 6px' }, text: 'Verified by college events' }),
            el('div.row.wrap', { style: { gap: '5px' } }, s.verified_skills.map(sk => el('span.badge.badge-green', { text: sk })))] : null
        ),

        el('div.card', {},
          el('h3', { style: { marginBottom: '10px' }, text: 'Certifications' }),
          s.event_certificates?.length ? el('div.stack-sm', { style: { marginBottom: '12px' } },
            el('div.eyebrow', { text: 'Career Development & Events Center' }),
            s.event_certificates.map(c => el('div.row.between.wrap', { style: { gap: '8px' } },
              el('div', {}, el('b.small', { text: c.event_title }), el('div.tiny.muted', { text: `${c.category_name} · ${c.certificate_code}` })),
              el('a.btn.btn-sm.btn-ghost', { href: c.verify_path, target: '_blank', rel: 'noopener', text: 'Verify ↗' })))) : null,
          s.academy_certificates?.length ? el('div.stack-sm', { style: { marginBottom: '12px' } },
            el('div.eyebrow', { text: 'MESKC Skill Academy' }),
            s.academy_certificates.map(c => el('div.row.between.wrap', { style: { gap: '8px' } },
              el('div', {}, el('b.small', { text: c.course_title }), el('div.tiny.muted', { text: `${c.course_level} · issued ${new Date(c.issue_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })} · ${c.certificate_code}` })),
              el('a.btn.btn-sm.btn-ghost', { href: c.verify_path, target: '_blank', rel: 'noopener', text: 'Verify ↗' })))) : null,
          s.certifications.length
            ? el('ul.rs-list', { style: { paddingLeft: '18px', margin: 0 } }, s.certifications.map(c => el('li.small', { text: c })))
            : s.academy_certificates?.length || s.event_certificates?.length ? null : el('p.small.muted', { text: s.permissions.show_certifications ? 'No certifications listed.' : 'Certifications hidden by student.' })
        ),

        el('div.card', {},
          el('h3', { style: { marginBottom: '10px' }, text: 'Academics and links' }),
          el('div.stack-sm', {},
            el('div.row.between', {}, el('span.small.muted', { text: 'Class 10' }), el('span.mono.small', { text: s.tenth_pct ? `${s.tenth_pct}%` : '—' })),
            el('div.row.between', {}, el('span.small.muted', { text: 'Class 12' }), el('span.mono.small', { text: s.twelfth_pct ? `${s.twelfth_pct}%` : '—' })),
            s.email ? el('div.row.between', {}, el('span.small.muted', { text: 'Email' }), el('a.small', { href: `mailto:${s.email}`, text: s.email })) : null,
            s.phone ? el('div.row.between', {}, el('span.small.muted', { text: 'Phone' }), el('span.mono.small', { text: s.phone })) : null,
            s.github ? el('a.btn.btn-sm', { href: s.github, target: '_blank', rel: 'noopener', text: 'GitHub profile ↗' }) : null,
            s.linkedin ? el('a.btn.btn-sm', { href: s.linkedin, target: '_blank', rel: 'noopener', text: 'LinkedIn profile ↗' }) : null
          )
        )
      )
    )
  );
}

/* ==========================================================================
   Recruiter Verified Project Details View
   ========================================================================== */
export async function recruiterProjectDetailView({ params }) {
  const data = await api.get(`/projects/${params.id}`);
  const p = data.project;
  const cs = data.coding_stats;
  const reload = () => navigate(`/recruiter/projects/${p.id}`);

  return el('div.page', {},
    el('a.small.muted', { href: '#/recruiter/talent?tab=projects', text: '← Back to verified project showcase' }),

    el('div.page-head', { style: { marginTop: '12px' } },
      el('div.row.between.wrap', {},
        el('div', {},
          el('div.row.wrap', {},
            el('h1', { text: p.title }),
            projectStatusBadge(p.verification_status),
            p.github_verified ? el('span.badge.badge-green', { text: '✓ GitHub verified' }) : null
          ),
          el('div.small.muted', {
            style: { marginTop: '6px' },
            text: `${p.category} · ${p.project_type === 'team' ? `Team Project (${p.team_size})` : 'Individual project'}${p.completion_date ? ` · Completed ${date(p.completion_date)}` : ''}`
          })
        ),
        el('div.row.wrap', {},
          p.github_url ? el('a.btn', { href: p.github_url, target: '_blank', rel: 'noopener', text: 'GitHub repository ↗' }) : null,
          p.live_demo_url ? el('a.btn.btn-primary', { href: p.live_demo_url, target: '_blank', rel: 'noopener', text: 'Live demo ↗' }) : null
        )
      )
    ),

    el('div.grid.grid-side', {},
      el('div.stack-lg', {},
        el('div.card', {},
          el('h2', { style: { marginBottom: '12px' }, text: 'Project screenshots' }),
          screenshotGallery(p.images || [])
        ),
        el('div.card', {},
          el('h2', { style: { marginBottom: '8px' }, text: 'Complete description' }),
          el('p', { style: { whiteSpace: 'pre-wrap', margin: 0 }, text: p.description })
        ),
        p.contribution ? el('div.card', {},
          el('h2', { style: { marginBottom: '8px' }, text: 'Student contribution and responsibilities' }),
          el('p.muted', { style: { whiteSpace: 'pre-wrap', margin: 0 }, text: p.contribution })
        ) : null
      ),

      el('div.stack', {},
        el('div.card', {},
          el('div.eyebrow', { style: { marginBottom: '8px' }, text: 'Associated student' }),
          el('div.row', { style: { marginBottom: '10px' } },
            avatar(p.student_id, p.student_name, 'div.avatar.avatar-lg'),
            el('div', {},
              el('a', { href: `#/recruiter/talent/${p.student_id}`, style: { fontWeight: '700', fontSize: '1.02rem' }, text: p.student_name }),
              el('div.tiny.muted', { text: `${p.roll_no || '—'} · ${p.department || '—'}` }),
              el('div.tiny.muted', { text: `CGPA ${Number(p.cgpa || 0).toFixed(2)} · Batch ${p.batch_year || '—'}` })
            )
          ),
          cs ? el('div.notice.notice-info.tiny', { style: { marginBottom: '12px' },
            text: `Coding score: ${cs.total_score} pts · ${cs.solved_count} solved${cs.global_rank ? ` · Rank #${cs.global_rank}` : ''}` }) : null,
          el('div.stack-sm', {},
            el('a.btn.btn-sm.btn-primary.btn-block', { href: `#/recruiter/talent/${p.student_id}`, text: 'Open full technical profile' }),
            el('button.btn.btn-sm.btn-block', {
              text: data.shortlist ? `★ Shortlisted (${data.shortlist.status})` : '☆ Shortlist candidate',
              onclick: () => openShortlistModal(p.student_id, p.student_name, data.shortlist, p.id, reload)
            }),
            p.allow_contact_enquiry
              ? el('button.btn.btn-sm.btn-primary.btn-block', {
                text: '✉ Contact / recruitment enquiry',
                onclick: () => openEnquiryModal(p.student_id, p.student_name, p.id, reload)
              })
              : null,
            p.allow_resume_download
              ? el('button.btn.btn-sm.btn-block', {
                text: '📄 Download resume',
                onclick: () => api.download(`/students/${p.student_id}/resume`, p.resume_name).catch(e => toast(e.message, 'error'))
              })
              : null
          )
        ),

        el('div.card', {},
          el('h3', { style: { marginBottom: '10px' }, text: 'Technologies used' }),
          renderTechBadges(p.languages || [], p.technologies || [])
        ),

        p.project_type === 'team' && p.team_members ? el('div.card', {},
          el('h3', { style: { marginBottom: '6px' }, text: 'Team members' }),
          el('p.small.muted', { style: { margin: 0 }, text: p.team_members })
        ) : null
      )
    )
  );
}
