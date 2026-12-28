import { api } from '../api.js';
import {
  setLabel, el, field, input, select, textarea, toast, modal, stat, statusBadge,
  emptyState, meter, date, relative, ctcRange, loading, daysLeft, scoreRing, sectionHead, sectionTitle, barList, words
} from '../ui.js';
import { state, loadMeta } from '../store.js';
import { person } from '../photo.js';
import { companyLine, companyLogo } from '../company.js';
import { navigate } from '../router.js';
import { learningPlanCard } from '../components/match_advice.js';
import { pagedList } from '../components/paged_list.js';
import { eligibilityLedger } from './components.js';

function scoreTierClass(score) {
  if (score >= 75) return 'high';
  if (score >= 50) return 'mid';
  return 'low';
}

export function openApplyModalForDrive(rec, onSuccess) {
  const note = textarea('cover_note', {
    placeholder: 'Two or three lines on why this role fits you. Optional, but recruiters do read it.',
    maxlength: '800'
  });

  modal({
    title: `Apply to ${rec.company_name}`,
    body: el('div', {},
      el('p.small.muted', { text: `${rec.title} · ${rec.location || 'Location not stated'} · ${Math.round(rec.match_score)}% match` }),
      field('A short note (optional)', note),
      el('div.notice.notice-info', {
        text: 'Your profile and the resume on file are sent with this application.'
      })
    ),
    actions: [
      { label: 'Cancel' },
      {
        label: 'Send application',
        variant: 'primary',
        onClick: async () => {
          try {
            await api.post('/applications', { drive_id: rec.drive_id, cover_note: note.value.trim() || null });
            toast('Application sent.');
            if (onSuccess) onSuccess();
            else navigate('/applications');
          } catch (e) {
            toast(e.message, 'error');
            return false;
          }
        }
      }
    ]
  });
}

function showMatchDetailsModal(rec, studentName) {
  const b = rec.score_breakdown || {};
  const factors = [
    ['Technical Skills', b.skills],
    ['Academic Qualifications', b.academics],
    ['Project Experience', b.projects],
    ['Certifications', b.certifications],
    ['Career Interests', b.interests]
  ].filter(([, v]) => v);

  modal({
    title: studentName ? `${studentName} and ${rec.title}` : `Your match with ${rec.title}`,
    width: '660px',
    body: el('div.stack', {},
      el('div.row.between.wrap', {},
        companyLine(rec.company_name, rec.company_logo,
          el('strong', { text: rec.company_name }),
          el('div.small.muted', { text: `${rec.company_industry || 'Company'}${rec.company_hq ? ' · ' + rec.company_hq : ''}` })
        ),
        el('div.row', { style: { gap: '12px' } },
          rec.eligible
            ? el('span.badge.badge-green', { text: '✓ Eligible' })
            : el('span.badge.badge-clay', { text: '✕ Not eligible' }),
          scoreRing(rec.match_score)
        )
      ),

      el('div.card.card-tight', { style: { background: 'var(--surface-2)' } },
        el('div.eyebrow', { style: { marginBottom: '8px' }, text: 'How the score is made up' }),
        el('div.bars', {}, factors.map(([lbl, v]) =>
          el('div.bar-row', {},
            el('span.small', { text: `${lbl} (${v.weight}%)` }),
            el('div.bar-track', {}, el('div.bar-fill', { style: { width: `${v.score}%` } })),
            el('span.mono.right.small', { text: `${v.score}%` })
          )
        ))
      ),

      el('div.grid.grid-2', {},
        el('div', {},
          el('div.eyebrow', { style: { marginBottom: '6px' }, text: 'Matching skills' }),
          rec.matching_skills?.length
            ? el('div.row.wrap', { style: { gap: '5px' } }, rec.matching_skills.map(s => el('span.badge.badge-green', { text: `✓ ${s}` })))
            : el('p.tiny.muted', { text: 'None of the listed skills match yet.' })
        ),
        el('div', {},
          el('div.eyebrow', { style: { marginBottom: '6px' }, text: 'Missing skills' }),
          rec.missing_skills?.length
            ? el('div.row.wrap', { style: { gap: '5px' } }, rec.missing_skills.map(s => el('span.badge.badge-ochre', { text: s })))
            : el('p.tiny.muted', { text: 'Every listed skill is covered.' })
        )
      ),

      rec.reasons?.length ? el('div', {},
        el('div.eyebrow', { style: { marginBottom: '6px' }, text: 'Why it matched' }),
        el('ul.rec-reasons', {}, rec.reasons.map(r => el('li', { text: r })))
      ) : null,

      el('div', {},
        el('div.eyebrow', { style: { marginBottom: '6px' }, text: 'Eligibility' }),
        eligibilityLedger({ eligible: rec.eligible, checks: rec.eligibility_checks || [] })
      )
    ),
    actions: [{ label: 'Close' }]
  });
}

export function recommendationCard(rec, { compact = false, onApplied } = {}) {
  const canApply = rec.eligible && !rec.my_status && rec.window?.open;

  const applyBtn = rec.my_status
    ? el('a.btn.btn-sm', { href: `#/drives/${rec.drive_id}`, text: 'View application' })
    : canApply
      ? el('button.btn.btn-sm.btn-primary', {
        text: 'Apply now',
        onclick: () => openApplyModalForDrive(rec, onApplied)
      })
      : el('button.btn.btn-sm', {
        text: !rec.eligible ? 'Not eligible' : 'Closed',
        disabled: true,
        title: !rec.eligible ? 'Check eligibility criteria' : (rec.window?.reason || 'Applications closed')
      });

  const descText = (rec.description || '').trim();
  const shortDesc = descText.length > (compact ? 115 : 190) ? `${descText.slice(0, compact ? 115 : 190)}…` : descText;

  return el('article.drive-card.rec-card', {},
    el('div.row-top', {},
      companyLogo(rec.company_name, rec.company_logo),
      el('div.grow', {},
        el('h3', {}, el('a', { href: `#/drives/${rec.drive_id}`, text: rec.title })),
        el('div.company-line', {
          text: `${rec.company_name}${rec.company_industry ? ' · ' + rec.company_industry : ''}${rec.company_hq ? ' · ' + rec.company_hq : ''}`
        })
      ),
      scoreRing(rec.match_score)
    ),

    el('div.meta-row', {},
      rec.eligible
        ? el('span.badge.badge-green', { text: '✓ Eligible' })
        : el('span.badge.badge-clay', { text: '✕ Not eligible' }),
      el('span', {}, '💼 ', el('b', { text: rec.role_type === 'internship' ? 'Internship' : rec.role_type === 'intern+ppo' ? 'Intern + PPO' : 'Full time' })),
      el('span', {}, '📍 ', el('b', { text: rec.location || 'Not stated' })),
      el('span', {}, '💰 ', el('b', { text: ctcRange(rec) })),
      el('span', {}, '🎓 ', el('b', { text: Number(rec.min_cgpa) ? `CGPA ${Number(rec.min_cgpa).toFixed(2)} or above` : 'Any CGPA' })),
      rec.apply_deadline ? el('span', {}, '🗓️ ', el('b', { text: `${daysLeft(rec.apply_deadline) < 0 ? 'Closed' : 'Apply by'} ${date(rec.apply_deadline)}` })) : null
    ),

    shortDesc ? el('p.small.muted', { style: { margin: 0 }, text: shortDesc }) : null,

    el('div.rec-skill-groups', {},
      el('div.rec-skill-row', {},
        el('span.small.muted', { text: 'You have' }),
        rec.matching_skills?.length
          ? rec.matching_skills.slice(0, compact ? 4 : 6).map(s => el('span.badge.badge-green', { text: `✓ ${s}` }))
          : el('span.tiny.muted', { text: 'none of the listed skills yet' })
      ),
      rec.missing_skills?.length ? el('div.rec-skill-row', {},
        el('span.small.muted', { text: 'To learn' }),
        rec.missing_skills.slice(0, compact ? 3 : 5).map(s => el('span.badge.badge-ochre', { text: s })),
        rec.missing_skills.length > (compact ? 3 : 5)
          ? el('span.tiny.muted', { text: `+${rec.missing_skills.length - (compact ? 3 : 5)} more` })
          : null
      ) : null
    ),

    !compact && rec.reasons?.length ? el('div.rec-reason-box', {},
      el('div.small', { style: { marginBottom: '4px', fontWeight: '600' }, text: rec.eligible ? 'Why it matched' : 'About this match' }),
      el('ul.rec-reasons', {}, rec.reasons.slice(0, 3).map(r => el('li', { text: r })))
    ) : null,

    el('div.row.between.wrap.rec-foot', {},
      el('div.row', { style: { gap: '8px' } },
        el('button.btn.btn-sm.btn-ghost', { text: 'Why this match', onclick: () => showMatchDetailsModal(rec) }),
        el('a.btn.btn-sm', { href: `#/drives/${rec.drive_id}`, text: 'Details' })
      ),
      applyBtn
    )
  );
}

/* ==========================================================================
   Student Smart Job Recommendations Hub (#/recommendations)
   ========================================================================== */
export async function recommendationsView({ query }) {
  const initialData = await api.get('/recommendations');
  let currentTab = query.tab || 'matches';

  const tabsNode = el('div.subnav');
  const bodyHost = el('div');

  const tabSpecs = [
    ['matches', `Recommended jobs (${initialData.recommendations.length})`],
    ['skills', `Skill improvement (${initialData.skill_improvements?.top_missing_skills?.length || 0})`],
    ['history', 'Recommendation history']
  ];

  function drawTabs() {
    tabsNode.replaceChildren(...tabSpecs.map(([k, lbl]) => el('button', {
      class: `subnav-pill${currentTab === k ? ' active' : ''}`,
      text: lbl,
      onclick: () => navigate(k === 'matches' ? '/recommendations' : `/recommendations?tab=${k}`)  // the menu marks the same page
    })));
  }

  async function renderMatchesTab(data) {
    const listHost = el('div');
    const q = input('q', { type: 'search', placeholder: 'Search role, company or skill…', style: { minWidth: '220px' } });
    const eligSel = select('eligible', [
      ['', 'Any eligibility'],
      ['true', 'Eligible only'],
      ['false', 'Not eligible yet']
    ], query.eligible || '');
    const minScoreSel = select('min_score', [
      ['0', 'Any match %'],
      ['30', '30%+ match'],
      ['50', '50%+ match'],
      ['70', '70%+ match']
    ], '0');

    function drawList(items) {
      if (!items.length) {
        listHost.replaceChildren(emptyState('🎯', 'No matching drives found',
          'Try clearing a filter or updating your skills, interests, and projects in your profile.',
          el('a.btn.btn-primary', { href: '#/profile', text: 'Update my profile', style: { marginTop: '12px' } })));
        return;
      }
      listHost.replaceChildren(el('div.grid.grid-2', {}, items.map(r => recommendationCard(r, {
        onApplied: () => navigate('/recommendations')
      }))));
    }

    function applyFilter() {
      const needle = q.value.trim().toLowerCase();
      const eligVal = eligSel.value;
      const minS = Number(minScoreSel.value || 0);
      const filtered = data.recommendations.filter(r => {
        if (eligVal === 'true' && !r.eligible) return false;
        if (eligVal === 'false' && r.eligible) return false;
        if (r.match_score < minS) return false;
        if (needle) {
          const hit = r.title.toLowerCase().includes(needle) ||
            r.company_name.toLowerCase().includes(needle) ||
            (r.location || '').toLowerCase().includes(needle) ||
            (r.matching_skills || []).some(s => s.toLowerCase().includes(needle)) ||
            (r.missing_skills || []).some(s => s.toLowerCase().includes(needle));
          if (!hit) return false;
        }
        return true;
      });
      drawList(filtered);
    }

    q.addEventListener('input', applyFilter);
    eligSel.addEventListener('change', applyFilter);
    minScoreSel.addEventListener('change', applyFilter);
    applyFilter();

    const w = data.settings?.weights || {};
    bodyHost.replaceChildren(
      el('div', { style: { marginBottom: '16px' } },
        el('div', {},
          el('div.filters', {}, q, eligSel, minScoreSel),
          el('p.small.muted', { style: { margin: '9px 0 0' },
            text: `Match score is made up of skills ${w.skills || 40}%, academics ${w.academics || 20}%, projects ${w.projects || 18}%, certifications ${w.certifications || 12}% and interests ${w.interests || 10}%.`
          })
        )
      ),
      listHost
    );
  }

  function renderSkillsTab(data) {
    const imp = data.skill_improvements || { top_missing_skills: [], profile_actions: [], recommended_roadmaps: [] };
    bodyHost.replaceChildren(
      learningPlanCard(),
      el('div.grid.grid-2.section', { style: { alignItems: 'start' } },
        el('div.card', {},
          el('div.card-head', {},
            el('div', {},
              el('h2', { text: 'Skills worth learning' }),
              el('p.small.muted.card-hint', { text: 'Asked for by open drives and missing from your profile.' })
            )
          ),
          imp.top_missing_skills.length
            ? el('div.stack', {}, imp.top_missing_skills.map(sk =>
              el('div.card.card-tight', { style: { background: 'var(--surface-2)' } },
                el('div.row.between.wrap', {},
                  el('strong', { text: sk.skill }),
                  el('span.badge.badge-ochre', { text: `${sk.estimated_boost > 0 ? `Up to +${sk.estimated_boost} points · ` : ''}${sk.demand_count} drive${sk.demand_count === 1 ? '' : 's'}` })
                ),
                el('div.tiny.muted', {
                  style: { marginTop: '4px' },
                  text: `Requested by: ${sk.drives.map(d => `${d.title} (${d.company_name})`).join(', ')}`
                }),
                sk.learning_suggestions?.length ? el('div.row.wrap', { style: { marginTop: '8px', gap: '6px' } },
                  sk.learning_suggestions.map(ls => el('a.btn.btn-sm', { href: ls.href, text: `📚 ${ls.title}` }))
                ) : null
              )
            ))
            : emptyState('🎉', 'No missing skill gaps found', 'Your profile covers the skills listed on current open drives.')
        ),
        el('div.stack', {},
          el('div.card', {},
            el('div.card-head', {},
              el('div', {},
                el('h2', { text: 'Improve your profile' }),
                el('p.small.muted.card-hint', { text: 'Each step raises your match scores.' })
              )
            ),
            imp.profile_actions.length
              ? el('div.stack-sm', {}, imp.profile_actions.map(act =>
                el('div.notice', {
                  class: act.priority === 'high' ? 'notice notice-warn' : 'notice notice-info'
                },
                  el('div.row.between.wrap', {},
                    el('div.grow', {},
                      el('strong.small', { text: act.title }),
                      el('div.tiny', { text: act.detail })
                    ),
                    el('a.btn.btn-sm', { href: act.href, text: act.action_label })
                  )
                )
              ))
              : el('div.notice.notice-info', { text: 'Your profile, resume, certifications, interests and projects are all filled in.' })
          ),
          imp.recommended_roadmaps?.length ? el('div.card', {},
            el('div.card-head', {},
              el('h3', { text: 'Suggested career roadmaps' }),
              el('a.small', { href: '#/career/roadmaps', text: 'All roadmaps →' })
            ),
            el('div.stack-sm', {}, imp.recommended_roadmaps.map(rm =>
              el('a.row.between.small', {
                href: `#/career/roadmaps?open=${rm.id}`,
                style: { padding: '6px 0', borderBottom: '1px solid var(--line-soft)' }
              },
                el('span', { text: rm.title }),
                el('span.badge', { text: `${rm.estimated_weeks} wks` })
              )
            ))
          ) : null
        )
      )
    );
  }

  async function renderHistoryTab() {
    bodyHost.replaceChildren(loading('Loading recommendation history…'));
    const { history } = await api.get('/recommendations/history');
    if (!history.length) {
      bodyHost.replaceChildren(emptyState('📜', 'No recommendation history yet',
        'Changes to your profile or drive requirements are automatically logged here.'));
      return;
    }

    bodyHost.replaceChildren(el('div.card', {},
      el('div.card-head', {},
        el('div', {},
          el('h2', { text: 'Recommendation history' })
        )
      ),
      el('div.table-wrap', { style: { border: 0 } }, el('table', {},
        el('thead', {}, el('tr', {}, ['Role and company', 'Event', 'Score change', 'Eligibility', 'Summary', 'When'].map(h => el('th', { text: h })))),
        el('tbody', {}, history.map(h => el('tr', {},
          el('td', {}, companyLine(h.company_name, h.company_logo,
            el('a.name', { href: `#/drives/${h.drive_id}`, text: h.drive_title }),
            el('div.tiny.muted', { text: h.company_name })
          )),
          el('td', {}, el('span.badge', { text: words(h.event_type) })),
          el('td.mono.small', {
            text: h.previous_score !== null && h.previous_score !== undefined
              ? `${Math.round(h.previous_score)}% → ${Math.round(h.match_score)}%`
              : `${Math.round(h.match_score)}%`
          }),
          el('td', {}, h.eligible ? el('span.badge.badge-green', { text: 'Eligible' }) : el('span.badge.badge-clay', { text: 'Not eligible' })),
          el('td.small', { text: h.summary }),
          el('td.tiny.muted.nowrap', { text: relative(h.created_at) })
        )))
      ))
    ));
  }

  let latestData = initialData;
  async function renderTab() {
    if (currentTab === 'matches') return renderMatchesTab(latestData);
    if (currentTab === 'skills') return renderSkillsTab(latestData);
    return renderHistoryTab();
  }

  const refreshBtn = el('button.btn.btn-primary', {
    text: '↻ Refresh matches',
    onclick: async () => {
      refreshBtn.disabled = true;
      refreshBtn.textContent = 'Refreshing…';
      try {
        latestData = await api.post('/recommendations/refresh', {});
        toast(latestData.message || 'Recommendations updated.');
        renderTab();
      } catch (e) {
        toast(e.message, 'error');
      } finally {
        refreshBtn.disabled = false;
        setLabel(refreshBtn, '↻ Refresh matches');
      }
    }
  });

  drawTabs();
  renderTab();

  const sum = initialData.summary || {};
  return el('div.page', {},
    el('div.page-head', {},
      el('div.row.between.wrap', {},
        el('div', {},
          el('h1', { text: 'Recommended jobs' }),
          el('p.muted', { text: 'Open drives ranked by how well they fit your skills, marks, projects and interests.' })
        ),
        el('div.row', {},
          el('a.btn', { href: '#/profile', text: 'Edit profile and interests' }),
          refreshBtn
        )
      )
    ),

    el('div.stat-strip', { style: { marginBottom: '20px' } },
      stat('Top match', `${Math.round(sum.top_score || 0)}%`, 'Highest compatibility', 'accent'),
      stat('Eligible drives', String(sum.eligible_count || 0), `Out of ${sum.total_open || 0} open drives`),
      stat('Strong matches', String(sum.strong_matches || 0), `Eligible, ${initialData.settings?.min_match_score || 30}% or above`),
      stat('Average match', `${sum.avg_score || 0}%`, 'Across open opportunities')
    ),

    tabsNode,
    bodyHost
  );
}

/* ==========================================================================
   Recruiter Suitable Candidate Matches (#/recruiter/matches & #/recruiter/drives/:id/matches)
   ========================================================================== */
export async function recruiterMatchedCandidatesView({ params, query }) {
  await loadMeta();
  const { drives } = await api.get('/drives');
  if (!drives.length) {
    return el('div.page', {},
      el('div.page-head', {}, el('h1', { text: 'Suitable candidate matches' })),
      emptyState('📣', 'Post a drive first', 'Once you create a job drive with required skills and criteria, matching candidates appear here.',
        el('a.btn.btn-primary', { href: '#/recruiter/new', text: '+ Post a drive', style: { marginTop: '12px' } }))
    );
  }

  let selectedDriveId = Number(params?.id || query?.drive_id || drives[0].id);
  if (!drives.some(d => d.id === selectedDriveId)) selectedDriveId = drives[0].id;

  const driveSel = select('drive_id', drives.map(d => [String(d.id), `${d.title} (${d.status})`]), String(selectedDriveId));
  const eligSel = select('eligible', [['', 'All authorized candidates'], ['true', 'Eligible only'], ['false', 'Not eligible only']], '');
  const deptSel = select('department', [['', 'All departments'], ...state.meta.departments], '');
  const minScoreSel = select('min_score', [['0', 'Any match %'], ['40', '40%+ match'], ['60', '60%+ match'], ['75', '75%+ match']], '0');
  const searchBox = input('q', { type: 'search', placeholder: 'Search candidate or skill…', style: { minWidth: '210px' } });

  const statsHost = el('div');
  const listHost = el('div');

  const candidatesAddress = () => {
    const p = new URLSearchParams();
    if (eligSel.value) p.set('eligible', eligSel.value);
    if (deptSel.value) p.set('department', deptSel.value);
    if (minScoreSel.value !== '0') p.set('min_score', minScoreSel.value);
    if (searchBox.value.trim()) p.set('q', searchBox.value.trim());
    return `/recommendations/drives/${driveSel.value}/candidates?${p}`;
  };

  const { load: loadCandidates } = pagedList(listHost, {
    address: candidatesAddress, rows: 'candidates', waiting: 'Scoring authorized candidates…',
    sorts: { Candidate: 'candidate', 'Match %': 'match', Eligibility: 'eligibility', Academics: 'academics' },
    empty: () => emptyState('🔎', 'No candidate matches under these filters', 'Try lowering the minimum match percentage or clearing filters.'),
    after: (res) => {
      const s = res.summary || {};
      const reqSkills = res.drive?.required_skills || [];

      statsHost.replaceChildren(...[
        el('div.stat-strip', { style: { marginBottom: '16px' } },
          stat('Authorized pool', String(s.total_authorized || 0), 'Permitted by student visibility'),
          stat('Eligible matches', String(s.eligible_count || 0), 'Clears mandatory criteria', 'accent'),
          stat('Strong matches', String(s.strong_matches || 0), 'High skill & profile fit'),
          stat('Already applied', String(s.applied_count || 0), 'In your applicant board')
        ),
        reqSkills.length ? el('div.notice.notice-info', { style: { marginBottom: '16px' } },
          el('strong', { text: 'Evaluated job skills: ' }),
          reqSkills.join(', '),
          res.drive?.preferred_skills?.length ? ` · Preferred: ${res.drive.preferred_skills.join(', ')}` : ''
        ) : null
      ].filter(Boolean));
    },
    draw: (candidates, _, table) => el('div.table-wrap', {}, el('table', table,
        el('thead', {}, el('tr', {},
          ['Candidate', 'Match %', 'Eligibility', 'Academics', 'Matching skills', 'Missing skills', 'Status', ''].map(h => el('th', { text: h }))
        )),
        el('tbody', {}, candidates.map(c => el('tr', {},
          el('td', {}, person(c.student_id, c.name,
            el('div.name', { text: c.name }),
            el('div.tiny.muted', { text: `${c.roll_no || '—'} · ${c.department || '—'}${c.programme ? ' · ' + c.programme : ''}` })
          )),
          el('td', {},
            el(`span.match-pill.${scoreTierClass(c.match_score)}`, { text: `${Math.round(c.match_score)}%` })
          ),
          el('td', {},
            c.eligible
              ? el('span.badge.badge-green', { text: 'Eligible' })
              : el('span.badge.badge-clay', { text: 'Not eligible' })
          ),
          el('td.mono.small', { text: `CGPA ${Number(c.cgpa || 0).toFixed(2)} · BL ${c.backlogs_active ?? 0}` }),
          el('td', {},
            el('div.row.wrap', { style: { gap: '4px' } },
              (c.matching_skills || []).slice(0, 3).map(sk => el('span.badge.badge-green', { text: sk }))
            )
          ),
          el('td', {},
            el('div.row.wrap', { style: { gap: '4px' } },
              (c.missing_skills || []).slice(0, 2).map(sk => el('span.badge.badge-clay', { text: sk }))
            )
          ),
          el('td', {},
            c.application_status
              ? statusBadge(c.application_status)
              : c.shortlist_status
                ? el('span.badge.badge-ochre', { text: words(c.shortlist_status) })
                : el('span.tiny.muted', { text: 'Not applied' })
          ),
          el('td.right.nowrap', {},
            el('div.row', { style: { justifyContent: 'flex-end', gap: '6px' } },
              el('button.btn.btn-sm', {
                text: 'Insights',
                onclick: () => modal({
                  title: `${c.name} — ${Math.round(c.match_score)}% match`,
                  width: '620px',
                  body: el('div.stack', {},
                    el('div.row.wrap', { style: { gap: '8px' } },
                      c.eligible ? el('span.badge.badge-green', { text: 'Eligible' }) : el('span.badge.badge-clay', { text: 'Not eligible' }),
                      el('span.small.muted', { text: `${c.department || '—'} · CGPA ${Number(c.cgpa || 0).toFixed(2)} · Backlogs ${c.backlogs_active ?? 0}` })
                    ),
                    c.reasons?.length ? el('ul.rec-reasons', {}, c.reasons.map(r => el('li', { text: r }))) : null,
                    eligibilityLedger({ eligible: c.eligible, checks: c.eligibility_checks || [] })
                  ),
                  actions: [{ label: 'Close' }]
                })
              }),
              el('a.btn.btn-sm.btn-primary', { href: `#/recruiter/talent/${c.student_id}`, text: 'Profile' })
            )
          )
        )))
      ))
  });

  let t;
  [driveSel, eligSel, deptSel, minScoreSel].forEach(n => n.addEventListener('change', loadCandidates));
  searchBox.addEventListener('input', () => { clearTimeout(t); t = setTimeout(loadCandidates, 260); });
  loadCandidates();

  return el('div.page', {},
    el('div.page-head', {},
      el('div.row.between.wrap', {},
        el('div', {},
          el('h1', { text: 'Suitable candidate matches' }),
          el('p.muted', { text: 'Students ranked against each of your drives. Only profiles you are allowed to see are included.' })
        ),
        el('a.btn', { href: `#/recruiter/drives/${driveSel.value}`, text: 'Open drive details' })
      )
    ),
    el('div.filters', { style: { marginBottom: '16px' } }, driveSel, searchBox, eligSel, deptSel, minScoreSel),
    statsHost,
    listHost
  );
}

/* ==========================================================================
   Admin & Placement Officer Recommendation Console (#/admin/recommendations)
   ========================================================================== */
export async function adminRecommendationsView({ query }) {
  await loadMeta();
  const overview = await api.get('/recommendations/admin/overview');
  let tab = query.tab || 'monitor';

  const tabsNode = el('div.subnav');
  const host = el('div');

  const tabSpecs = [
    ['monitor', 'Student-job matching'],
    ['drives', 'Drive and department stats'],
    ['settings', 'Recommendation settings'],
    ['history', 'Refresh history']
  ];

  function drawTabs() {
    tabsNode.replaceChildren(...tabSpecs.map(([k, lbl]) => el('button', {
      class: `subnav-pill${tab === k ? ' active' : ''}`,
      text: lbl,
      onclick: () => { tab = k; drawTabs(); loadTab(); }
    })));
  }

  async function renderMonitorTab() {
    const listHost = el('div');
    const driveSel = select('drive_id', [['', 'All open drives'], ...overview.by_drive.map(d => [String(d.drive_id), `${d.title} (${d.company_name})`])], '');
    const eligSel = select('eligible', [['', 'Any eligibility'], ['true', 'Eligible students only'], ['false', 'Not eligible only']], '');
    const deptSel = select('department', [['', 'All departments'], ...state.meta.departments], '');
    const minScoreSel = select('min_score', [['0', 'Any match %'], ['30', '30%+'], ['50', '50%+'], ['75', '75%+']], '0');
    const qBox = input('q', { type: 'search', placeholder: 'Search student, roll no, or drive…', style: { minWidth: '220px' } });

    const address = () => {
      const p = new URLSearchParams();
      if (driveSel.value) p.set('drive_id', driveSel.value);
      if (eligSel.value) p.set('eligible', eligSel.value);
      if (deptSel.value) p.set('department', deptSel.value);
      if (minScoreSel.value !== '0') p.set('min_score', minScoreSel.value);
      if (qBox.value.trim()) p.set('q', qBox.value.trim());
      return `/recommendations/admin/matches?${p}`;
    };
    const { load: fetchMatches } = pagedList(listHost, {
      address, rows: 'matches', waiting: 'Loading student-job matches…',
      sorts: { Student: 'student', 'Drive and company': 'drive', 'Match %': 'match', Eligibility: 'eligibility', Applied: 'applied' },
      empty: () => emptyState('🔍', 'No matches found', 'Adjust filters or recalculate recommendations.'),
      draw: (matches, _, table) => el('div.table-wrap', {}, el('table', table,
        el('thead', {}, el('tr', {},
          ['Student', 'Drive and company', 'Match %', 'Eligibility', 'Matching skills', 'Missing skills', 'Applied', ''].map(h => el('th', { text: h }))
        )),
        el('tbody', {}, matches.map(m => el('tr', {},
          el('td', {}, person(m.student_id, m.student_name,
            el('div.name', { text: m.student_name }),
            el('div.tiny.muted', { text: `${m.roll_no || '—'} · ${m.department || '—'} · CGPA ${Number(m.cgpa || 0).toFixed(2)}` })
          )),
          el('td', {},
            el('div.name', { text: m.drive_title }),
            el('div.tiny.muted', { text: m.company_name })
          ),
          el('td', {}, el(`span.match-pill.${scoreTierClass(m.match_score)}`, { text: `${Math.round(m.match_score)}%` })),
          el('td', {}, m.eligible ? el('span.badge.badge-green', { text: 'Eligible' }) : el('span.badge.badge-clay', { text: 'Not eligible' })),
          el('td', {}, el('div.row.wrap', { style: { gap: '4px' } }, (m.matching_skills || []).slice(0, 3).map(s => el('span.badge.badge-green', { text: s })))),
          el('td', {}, el('div.row.wrap', { style: { gap: '4px' } }, (m.missing_skills || []).slice(0, 2).map(s => el('span.badge.badge-clay', { text: s })))),
          el('td', {}, m.application_status ? statusBadge(m.application_status) : el('span.tiny.muted', { text: '—' })),
          el('td.right.nowrap', {},
            el('button.btn.btn-sm', {
              text: 'Inspect',
              onclick: () => showMatchDetailsModal({ ...m, title: m.drive_title }, m.student_name)
            })
          )
        )))
      ))
    });

    let timer;
    [driveSel, eligSel, deptSel, minScoreSel].forEach(n => n.addEventListener('change', fetchMatches));
    qBox.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(fetchMatches, 250); });
    fetchMatches();

    host.replaceChildren(
      el('div.filters', { style: { marginBottom: '16px' } }, qBox, driveSel, eligSel, deptSel, minScoreSel),
      listHost
    );
  }

  function renderStatsTab() {
    host.replaceChildren(
      el('div.grid.grid-wide', { style: { marginBottom: '18px' } },
        el('div.card', {},
          el('h2', { style: { marginBottom: '12px' }, text: 'Open drive matching summary' }),
          overview.by_drive.length
            ? el('div.table-wrap', { style: { border: 0 } }, el('table', {},
              el('thead', {}, el('tr', {}, ['Drive', 'Eligible', 'Not eligible', 'Strong', 'Avg %', 'Applied'].map(h => el('th', { text: h })))),
              el('tbody', {}, overview.by_drive.map(d => el('tr', {},
                el('td', {}, companyLine(d.company_name, d.company_logo, el('div.name', { text: d.title }), el('div.tiny.muted', { text: d.company_name }))),
                el('td.mono.small', { text: String(d.eligible_count || 0) }),
                el('td.mono.small', { text: String(d.ineligible_count || 0) }),
                el('td.mono.small', { text: String(d.strong_matches || 0) }),
                el('td.mono.small', { text: `${d.avg_score || 0}%` }),
                el('td.mono.small', { text: String(d.applicant_count || 0) })
              )))
            ))
            : el('p.small.muted', { text: 'No open drives yet.' })
        ),
        el('div.stack', {},
          el('div.card', {},
            el('h2', { style: { marginBottom: '12px' }, text: 'Average match by department' }),
            overview.by_department.length
              ? el('div.bars', {}, overview.by_department.slice(0, 10).map(d => el('div.bar-row', {},
                el('span.small', { text: d.department, title: d.department }),
                el('div.bar-track', {}, el('div.bar-fill', { style: { width: `${d.avg_score || 0}%` } })),
                el('span.mono.right.small', { text: `${d.avg_score || 0}%` })
              )))
              : el('p.small.muted', { text: 'No department stats yet.' })
          ),
          el('div.card', {},
            el('h2', { style: { marginBottom: '12px' }, text: 'Most common missing skills' }),
            overview.top_missing_skills.length
              ? el('div.row.wrap', { style: { gap: '8px' } }, overview.top_missing_skills.map(sk =>
                el('span.badge.badge-ochre', { text: `${sk.skill} (${sk.count})` })
              ))
              : el('p.small.muted', { text: 'No missing skill trends yet.' })
          )
        )
      )
    );
  }

  async function renderSettingsTab() {
    const { settings: s } = await api.get('/recommendations/settings');
    const wSkills = input('weight_skills', { type: 'number', min: '0', max: '100', step: '1', value: s.weight_skills });
    const wAcad = input('weight_academics', { type: 'number', min: '0', max: '100', step: '1', value: s.weight_academics });
    const wProj = input('weight_projects', { type: 'number', min: '0', max: '100', step: '1', value: s.weight_projects });
    const wCert = input('weight_certifications', { type: 'number', min: '0', max: '100', step: '1', value: s.weight_certifications });
    const wInt = input('weight_interests', { type: 'number', min: '0', max: '100', step: '1', value: s.weight_interests });
    const minMatch = input('min_match_score', { type: 'number', min: '0', max: '100', value: s.min_match_score });
    const notifyThr = input('notify_threshold', { type: 'number', min: '0', max: '100', value: s.notify_threshold });
    const incInelig = el('input', { type: 'checkbox', checked: !!s.include_ineligible });
    const autoRef = el('input', { type: 'checkbox', checked: !!s.auto_refresh_on_change });

    const sumNote = el('div.notice.notice-info', { style: { marginBottom: '14px' } });
    function updateSum() {
      const total = [wSkills, wAcad, wProj, wCert, wInt].reduce((a, i) => a + Number(i.value || 0), 0);
      sumNote.textContent = `Total raw weight: ${total}. It is scaled to 100% when scores are worked out.`;
    }
    [wSkills, wAcad, wProj, wCert, wInt].forEach(i => i.addEventListener('input', updateSum));
    updateSum();

    host.replaceChildren(el('div.card', { style: { maxWidth: '760px' } },
      el('div.card-head', {},
        el('div', {},
          el('h2', { text: 'Weighted matching algorithm settings' })
        )
      ),
      sumNote,
      el('div.form-grid', {},
        field('Technical skills weight (%)', wSkills),
        field('Academic qualifications weight (%)', wAcad),
        field('Project experience weight (%)', wProj),
        field('Certifications weight (%)', wCert),
        field('Interests and alignment weight (%)', wInt),
        field('Strong match threshold (%)', minMatch, 'Used in dashboards and strong-match analytics.'),
        field('Notification threshold (%)', notifyThr, 'Eligible students at or above this score receive job match notifications.')
      ),
      el('div.stack-sm', { style: { margin: '10px 0 18px' } },
        el('label.check', {}, incInelig, el('span', { text: 'Show ineligible jobs to students with improvement feedback' })),
        el('label.check', {}, autoRef, el('span', { text: 'Automatically recalculate recommendations when profiles or jobs change' }))
      ),
      el('button.btn.btn-primary', {
        text: 'Save settings and recalculate all',
        onclick: async () => {
          try {
            const r = await api.put('/recommendations/settings', {
              weight_skills: Number(wSkills.value),
              weight_academics: Number(wAcad.value),
              weight_projects: Number(wProj.value),
              weight_certifications: Number(wCert.value),
              weight_interests: Number(wInt.value),
              min_match_score: Number(minMatch.value),
              notify_threshold: Number(notifyThr.value),
              include_ineligible: incInelig.checked,
              auto_refresh_on_change: autoRef.checked
            });
            toast(r.message);
            navigate('/admin/recommendations?tab=settings');
          } catch (e) { toast(e.message, 'error'); }
        }
      })
    ));
  }

  async function renderHistoryTab() {
    return pagedList(host, {
      address: () => '/recommendations/admin/history', rows: 'history', waiting: 'Loading refresh history…',
      sorts: { Student: 'student', Drive: 'drive', Event: 'event', Score: 'score', Eligibility: 'eligibility', When: 'when' },
      empty: () => emptyState('📜', 'No history events yet', 'Events are recorded when recommendations are generated or refreshed.'),
      draw: (history, _, table) => el('div.card', {}, el('div.table-wrap', { style: { border: 0 } }, el('table', table,
        el('thead', {}, el('tr', {}, ['Student', 'Drive', 'Event', 'Score', 'Eligibility', 'Summary', 'When'].map(h => el('th', { text: h })))),
        el('tbody', {}, history.map(h => el('tr', {},
          el('td', {}, person(h.student_id, h.student_name, el('div.name', { text: h.student_name }), el('div.tiny.muted', { text: h.roll_no || '—' }))),
          el('td', {}, el('div.name', { text: h.drive_title }), el('div.tiny.muted', { text: h.company_name })),
          el('td', {}, el('span.badge', { text: words(h.event_type) })),
          el('td.mono.small', {
            text: h.previous_score !== null && h.previous_score !== undefined
              ? `${Math.round(h.previous_score)}% → ${Math.round(h.match_score)}%`
              : `${Math.round(h.match_score)}%`
          }),
          el('td', {}, h.eligible ? el('span.badge.badge-green', { text: 'Eligible' }) : el('span.badge.badge-clay', { text: 'Not eligible' })),
          el('td.small', { text: h.summary }),
          el('td.tiny.muted.nowrap', { text: relative(h.created_at) })
        )))
      )))
    }).load();
  }

  async function loadTab() {
    if (tab === 'monitor') return renderMonitorTab();
    if (tab === 'drives') return renderStatsTab();
    if (tab === 'settings') return renderSettingsTab();
    return renderHistoryTab();
  }

  const recalcBtn = el('button.btn.btn-primary', {
    text: '↻ Recalculate all',
    onclick: async () => {
      recalcBtn.disabled = true;
      recalcBtn.textContent = 'Recalculating…';
      try {
        const r = await api.post('/recommendations/admin/recalculate', {});
        toast(r.message);
        navigate('/admin/recommendations');
      } catch (e) { toast(e.message, 'error'); }
      finally {
        recalcBtn.disabled = false;
        setLabel(recalcBtn, '↻ Recalculate all');
      }
    }
  });

  drawTabs();
  loadTab();

  const st = overview.stats || {};
  return el('div.page', {},
    el('div.page-head', {},
      el('div.row.between.wrap', {},
        el('div', {},
          el('h1', { text: 'Job recommendations' }),
          el('p.muted', { text: 'See how students match open drives, and adjust how the score is worked out.' })
        ),
        recalcBtn
      )
    ),

    el('div.stat-strip', { style: { marginBottom: '20px' } },
      stat('Evaluated pairs', String(st.total_pairs || 0), `${st.open_drives || 0} open drives`),
      stat('Eligible matches', String(st.eligible_pairs || 0), `${st.ineligible_pairs || 0} ineligible pairs`, 'accent'),
      stat('Strong matches', String(st.strong_matches || 0), `Eligible, ${overview.settings?.min_match_score || 30}% or above`),
      stat('Avg match score', `${st.avg_score || 0}%`, `Eligible avg: ${st.avg_eligible_score || 0}%`)
    ),

    tabsNode,
    host
  );
}
