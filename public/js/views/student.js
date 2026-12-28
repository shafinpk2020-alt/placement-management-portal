import { api, token } from '../api.js';
import {
  el, field, input, select, textarea, toast, modal, confirmAction, readForm, statusBadge, emptyState, meter,
  date, dateTime, readableTimes, relative, ctcRange, daysLeft, loading, icon, pageHead, sectionHead, sectionTitle,
  linkRow,
  profileHero, noteIcon
} from '../ui.js';
import { state, loadMeta, loadSession, refreshUnread } from '../store.js';
import { avatar } from '../photo.js';
import { companyCover, companyLine, companyLogo } from '../company.js';
import { editablePhoto, photoButton } from '../components/photo_dialog.js';
import { interviewCalendarButton, deadlineCalendarButton } from '../components/calendar.js';
import { downloadLetter } from '../components/offer_letter.js';
import { navigate } from '../router.js';
import { pagedList } from '../components/paged_list.js';
import { driveCard, eligibilityLedger, pipelineRail, miniRail, criteriaList } from './components.js';
import { recommendationCard } from './recommendations.js';
import { ticketStatusBadge, ticketPriorityBadge } from './helpdesk.js';
import { openCareerBotWithPrompt } from '../components/careerbot.js';
import { kpi, chartCard, donutChart, radarChart, COLOR } from '../charts.js';
import { loadInsights, statusCard, timeline, statusLabel } from './insights.js';
import { academyStudentCard } from './academy_common.js';
import { roadmapProgressCard } from './career_progress.js';
import { slotCard } from '../components/slot_picker.js';
import { matchAdviceCard } from '../components/match_advice.js';
import { aiChoiceCard } from '../components/ai_consent.js';
import { nextStepsCard } from '../components/next_steps.js';
import { celebrateOffer, whatHappensNext } from '../components/offer_celebration.js';

/* ==========================================================================
   Dashboard
   ========================================================================== */
/** Events the student has a place in, nearest first. Nothing booked, no card. */
function myEventsCard(res) {
  const next = (res?.upcoming || []).slice(0, 3);
  return next.length ? el('section.card.span-12', {},
    sectionHead('Your next events', { level: 'h3', action: el('a', { href: '#/events/registrations', text: 'My registrations' }) }),
    el('div.link-list', {}, next.map(e => linkRow({ href: `#/events/${e.id}`, glyph: e.category.icon, title: e.title, sub: `${dateTime(e.starts_at)} · ${e.mode === 'online' ? 'Online' : e.venue}`, value: e.my_status === 'waitlisted' ? 'Waiting list' : 'Registered' })))) : null;
}

export async function studentDashboard() {
  const [stats, me, drivesRes, appsRes, annRes, careerDash, assessRes, histRes, codingRes, projRes, recRes, miDash, helpdeskRes, ins, academy, eventsRes] = await Promise.all([
    api.get('/students/me/stats'),
    api.get('/students/me'),
    api.get('/drives?eligible=true&sort=deadline'),
    api.get('/students/me/applications'),
    api.get('/announcements'),
    api.get('/career/dashboard').catch(() => null),
    api.get('/assessments').catch(() => ({ assessments: [] })),
    api.get('/assessments/my-history').catch(() => ({ results: [], summary: { attempts: 0, passed: 0, average_percentage: 0, best_percentage: 0 } })),
    api.get('/coding/my-stats').catch(() => null),
    api.get('/projects/mine').catch(() => ({ projects: [] })),
    api.get('/recommendations').catch(() => null),
    api.get('/mock-interviews/dashboard').catch(() => null),
    api.get('/helpdesk/my-tickets').catch(() => ({ tickets: [], summary: {} })),
    loadInsights('student'),
    api.get('/academy/overview').catch(() => null),
    api.get('/events/me/registrations').catch(() => null)
  ]);

  const openNow = drivesRes.drives.filter(d => d.status === 'open' && !d.my_status).slice(0, 4);
  const topRecs = (recRes?.recommendations || []).slice(0, 4);
  const topSkillGaps = (recRes?.skill_improvements?.top_missing_skills || []).slice(0, 4);
  const recent = appsRes.applications.slice(0, 5);

  const student = me.student || {};
  const facts = [
    student.programme || student.department,
    student.batch_year ? `Batch ${student.batch_year}` : null,
    student.cgpa ? `CGPA ${Number(student.cgpa).toFixed(2)}` : null
  ].filter(Boolean);

  return el('div.page', {},
    el('div.hello.hero', {},
      el('div.row', { style: { gap: '16px' } },
        avatar(state.user.id, state.user.name, 'div.avatar.avatar-lg'),
        el('div', {},
          el('h1', { text: `Welcome back, ${state.user.name.split(' ')[0]}` }),
          el('p.muted', { text: facts.length ? facts.join(' · ') : 'Complete your profile to see the drives you qualify for.' })
        )
      ),
      el('div.row.wrap.page-actions', {},
        el('a.btn', { href: '#/recommendations', text: `All matches (${recRes?.recommendations?.length || 0})` }),
        el('a.btn.btn-primary', { href: '#/drives', text: 'Browse drives' })
      )
    ),

    nextStepsCard({
      me, applications: appsRes.applications, drives: drivesRes.drives, insights: ins, academy,
      assessments: assessRes.assessments || [], tickets: helpdeskRes.tickets || [], skillGaps: topSkillGaps
    }),

    el('div.kpis', {},
      kpi({ glyph: 'user-check', label: 'Profile completion', value: `${me.completeness}%`, detail: me.completeness >= 90 ? 'Ready to share' : 'Finish it to apply faster', tone: 'teal', bar: me.completeness, href: '#/profile' }),
      kpi({ glyph: 'send', label: 'Applications', value: stats.applied, detail: 'Sent so far', href: '#/applications' }),
      kpi({ glyph: 'list', label: 'In the running', value: stats.shortlisted, detail: 'Shortlisted or in process', tone: 'violet', href: '#/applications' }),
      kpi({ glyph: 'award', label: 'Offers', value: stats.offers, detail: stats.offers ? 'Congratulations' : 'None yet', tone: 'amber', href: '#/applications' }),
      kpi({ glyph: 'target', label: 'Open drives', value: stats.open_drives, detail: 'Across all departments', href: '#/drives' })
    ),

    el('div.dash', {},
      eligibilityCard(student, recRes),
      ins ? statusCard(ins, 4, { title: 'My applications', hint: 'Where each one stands today' }) : null,
      upcomingCard(ins, assessRes, codingRes),
      roadmapProgressCard(careerDash?.roadmaps),
      academyStudentCard(academy),
      myEventsCard(eventsRes)
    ),

    el('div.grid.grid-side', { style: { marginTop: '28px' } },
      el('div', {},
        el('section', {},
          sectionTitle('Recommended for you', 'Ranked by how your skills, marks and projects fit each role.',
            el('a', { href: '#/recommendations', text: 'See all →' })),
          topRecs.length
            ? el('div.stack', {},
              el('div.grid.grid-2', {}, topRecs.map(r => recommendationCard(r, { compact: true, onApplied: () => navigate('/') }))),
              topSkillGaps.length ? el('div.card.card-tight', {},
                el('div.row.between.wrap', {},
                  el('div.row.wrap', { style: { gap: '8px' } },
                    el('span.small', { style: { fontWeight: '600' }, text: 'Skills that would raise your match' }),
                    topSkillGaps.map(g => el('span.badge.badge-ink', { text: g.estimated_boost > 0 ? `${g.skill} · up to +${g.estimated_boost}` : g.skill }))
                  ),
                  el('a.small', { href: '#/recommendations?tab=skills', style: { fontWeight: '600' }, text: 'Skill improvement plan →' })
                )
              ) : null
            )
            : emptyState('sparkle', 'Complete your profile for tailored matches',
              'Add skills, interests, certifications and projects to unlock job recommendations.',
              el('a.btn.btn-primary', { href: '#/profile', text: 'Update profile' }))
        ),

        el('section.section', {},
          sectionTitle('Application tracker', 'Where each application stands right now.',
            el('a', { href: '#/applications', text: 'See all →' })),
          recent.length
            ? el('div.card', {}, recent.map(applicationRow))
            : emptyState('send', 'No applications yet', 'Browse the open drives and apply to the ones you qualify for.',
              el('a.btn.btn-primary', { href: '#/drives', text: 'Browse drives' }))
        ),

        el('section.section', {},
          sectionTitle('Open to you', 'Drives you qualify for and have not applied to yet.',
            el('a', { href: '#/drives', text: 'See all drives →' })),
          openNow.length
            ? el('div.grid.grid-2', {}, openNow.map(d => driveCard(d)))
            : emptyState('target', 'Nothing open for you at the moment',
              'New drives appear here as soon as the placement cell approves them.')
        )
      ),

      el('div.stack', { style: { gap: '16px' } },
        profileOverview(me),
        noticeCard(annRes.announcements),
        careerBotCard(),
        helpDeskCard(helpdeskRes)
      )
    ),

    readinessCard({ me, histRes, assessRes, miDash, codingRes, projRes }),

    ins ? el('section.section', {},
      el('div.dash', {}, demandCard(ins.skill_demand), recentCard(ins.recent))
    ) : null,

    foldedSection('Build your skills', 'Guidance, practice tests, coding and projects that recruiters can see.', 'skills',
      el('div.grid.grid-3', { style: { alignItems: 'start' } },
        careerCard(careerDash),
        assessmentCard(assessRes, histRes),
        codingCard(codingRes)
      ),
      el('div.grid.grid-2', { style: { marginTop: '16px', alignItems: 'start' } },
        mockInterviewCard(miDash),
        projectsCard(projRes)
      )
    )
  );
}

/** A dashboard section that starts closed. This device remembers if it was left open. */
function foldedSection(title, hint, name, ...children) {
  const KEY = `meskc.open.${name}`;
  let open = false;
  try { open = localStorage.getItem(KEY) === '1'; } catch { /* storage is off */ }
  const box = el('details.section.fold', { open: open ? '' : null },
    el('summary', {}, el('div', {}, el('h2', { text: title }), el('p.small.muted.card-hint', { text: hint })), icon('chevron-down')),
    el('div.fold-body', {}, children));
  box.addEventListener('toggle', () => { try { localStorage.setItem(KEY, box.open ? '1' : '0'); } catch { /* storage is off */ } });
  return box;
}

/* --- dashboard pieces ---------------------------------------------------- */

/** How many open drives accept this student, and which rules exclude the rest. */
function eligibilityCard(student, recRes) {
  const sum = recRes?.summary || { total_open: 0, eligible_count: 0, ineligible_count: 0 };
  const reasons = new Map();
  (recRes?.recommendations || []).filter(r => !r.eligible).forEach(r =>
    r.eligibility_checks.filter(c => !c.ok).forEach(c => reasons.set(c.label, (reasons.get(c.label) || 0) + 1)));
  const top = [...reasons].sort((x, y) => y[1] - x[1]).slice(0, 3);
  const title = 'Placement eligibility';
  if (student.placed) {
    return chartCard({
      title, hint: 'Your placement status', span: 4,
      empty: { icon: 'award', title: `Placed at ${student.placed_company || 'a recruiter'}`, text: student.placed_package ? `Package on record: ₹${student.placed_package} LPA.` : 'Congratulations. The placement cell has your placement on record.' }
    });
  }
  return chartCard({
    title, hint: 'Open drives you qualify for right now', span: 4,
    empty: sum.total_open ? null : { icon: 'target', title: 'No open drives', text: 'Your eligibility is checked as soon as a drive opens.' },
    chart: sum.total_open ? donutChart([
      { label: 'Eligible', value: sum.eligible_count, color: COLOR.placed },
      { label: 'Not eligible', value: sum.ineligible_count, color: COLOR.off }
    ], { center: { value: `${sum.eligible_count}/${sum.total_open}`, label: 'eligible' }, unit: 'drives', describe: title }) : null,
    foot: top.length ? el('span', { text: `What rules you out: ${top.map(([k, n]) => `${k.toLowerCase()} (${n})`).join(', ')}.` }) : null,
    table: { head: ['Eligibility', 'Open drives'], rows: [['Eligible', sum.eligible_count], ['Not eligible', sum.ineligible_count], ...top.map(([k, n]) => [`Ruled out by ${k.toLowerCase()}`, n])] }
  });
}

/** Interviews first, then tests that can be taken now, then live contests. */
function upcomingCard(ins, assessRes, codingRes) {
  const soon = (ins?.interviews || []).filter(i => new Date(i.scheduled_at) >= Date.now() - 3600000);
  const tests = (assessRes?.assessments || []).filter(x => x.availability?.open);
  const contests = (codingRes?.competitions || []).filter(c => c.status === 'live');
  const item = (href, day, title, sub, tag) => el('a.agenda-item', { href },
    el('span.agenda-day', {}, day),
    el('span.agenda-main', {}, el('b', { text: title }), el('span', { text: sub })), tag);
  const rows = [
    ...soon.map(i => {
      const when = new Date(i.scheduled_at);
      return item(`#/applications/${i.application_id}`,
        el('span.center', {}, el('strong', { text: String(when.getDate()) }), el('br'), el('small', { text: when.toLocaleDateString('en-IN', { month: 'short' }) })),
        i.round_name, `${i.company_name} · ${dateTime(i.scheduled_at)}${i.venue ? ` · ${i.venue}` : ''}`, el('span.badge.badge-ochre', { text: 'Interview' }));
    }),
    ...tests.map(t => item(`#/assessments/${t.id}`, icon('clipboard'), t.title, `${t.duration_minutes} min · ${t.total_marks} marks`,
      el('span.badge.badge-green', { text: t.end_at ? `Until ${date(t.end_at)}` : 'Open now' }))),
    ...contests.map(c => item(`#/coding/competitions/${c.id}`, icon('trophy'), c.title, 'Coding competition', el('span.badge.badge-ink', { text: 'Live' })))
  ].slice(0, 5);
  return el('div.card.span-4', {},
    sectionHead('Coming up', { level: 'h3', hint: 'Interviews, tests and contests', action: el('a', { href: '#/assessments', text: 'All tests' }) }),
    rows.length ? el('div.agenda', {}, rows) : emptyState('calendar', 'Nothing scheduled', 'Interviews and tests appear here as they are announced.')
  );
}

/** Skills named by open drives, longest bar first, ticked when on the profile. */
function demandCard(demand) {
  const rows = demand.slice(0, 8);
  const max = Math.max(1, ...rows.map(r => r.drives));
  return el('div.card.span-7', {},
    sectionHead('Skills recruiters are asking for', {
      level: 'h3', hint: 'Taken from the drives open now. A tick means it is on your profile.',
      action: el('a', { href: '#/recommendations?tab=skills', text: 'Improvement plan' })
    }),
    rows.length ? el('div', {}, rows.map(r => el(`div.skill-row${r.have ? '.have' : ''}`, { title: `${r.label}: asked for by ${r.drives} open drive${r.drives === 1 ? '' : 's'}. ${r.have ? 'On your profile.' : 'Not on your profile yet.'}` },
      icon(r.have ? 'check-circle' : 'ring'), el('b', { text: r.label }),
      el('div.bar-track', {}, el('div.bar-fill', { style: { width: `${(r.drives / max) * 100}%` } })),
      el('small', { text: `${r.drives} drive${r.drives === 1 ? '' : 's'}` })
    ))) : emptyState('sparkle', 'No skills listed yet', 'Open drives have not named any skills so far.')
  );
}

const RECENT = {
  application: ['send', (r) => `${statusLabel(r.status)}: ${r.title}`, (r) => `#/applications/${r.ref}`],
  assessment: ['clipboard', (r) => `${r.status === 'passed' ? 'Passed' : 'Attempted'}: ${r.title}`, () => '#/assessments/history'],
  coding: ['code', (r) => `${r.status === 'accepted' ? 'Solved' : 'Attempted'}: ${r.title}`, (r) => `#/coding/problems/${r.ref}`],
  interview: ['mic', (r) => `Finished a mock ${r.title.toLowerCase().replace(/^hr/, 'HR')}`, () => '#/mock-interviews/history']
};
const RECENT_TONE = { hired: 'teal', offered: 'amber', shortlisted: 'violet', in_process: 'violet', passed: 'green', accepted: 'green', rejected: 'grey', withdrawn: 'grey' };

function recentCard(recent) {
  return el('div.card.span-5', {},
    sectionHead('Recent activity', { level: 'h3', hint: 'Your applications, tests and practice' }),
    recent.length
      ? timeline(recent.slice(0, 6).map(r => ({
        glyph: RECENT[r.kind][0], tone: RECENT_TONE[r.status] || 'blue', title: RECENT[r.kind][1](r), sub: r.detail, at: r.at, href: RECENT[r.kind][2](r)
      })))
      : emptyState('activity', 'No activity yet', 'Apply to a drive or take a practice test to get started.')
  );
}
const roundsOf = (a) => String(a.rounds || '').split(',').map(r => r.trim()).filter(Boolean);

function applicationRow(a) {
  return el('a.app-item', { href: `#/applications/${a.id}` },
    companyLogo(a.company_name, a.company_logo),
    el('span.link-main', {},
      el('span.link-title', { text: a.title }),
      el('span.link-sub', { text: `${a.company_name} · ${a.current_round || 'Applied'} · updated ${relative(a.updated_at)}` }),
      miniRail(roundsOf(a), a)
    ),
    statusBadge(a.status)
  );
}

function profileOverview(me) {
  const s = me.student || {};
  const skills = String(s.skills || '').split(',').map(x => x.trim()).filter(Boolean);
  const certs = String(s.certifications || '').split(',').map(x => x.trim()).filter(Boolean);

  return el('div.card', {},
    sectionHead('Your profile', { action: el('a', { href: '#/profile', text: 'Edit' }) }),
    el('div.row', { style: { marginBottom: '8px' } },
      el('span.small.muted.grow', { text: 'Profile strength' }),
      el('b.small.mono', { text: `${me.completeness}%` })
    ),
    meter(me.completeness, 'Profile strength'),
    el('p.small.muted', { style: { margin: '9px 0 14px' },
      text: me.completeness >= 90
        ? 'Complete. Recruiters can see everything they need.'
        : s.resume_path
          ? 'Fill the remaining fields. Drives check them before you can apply.'
          : 'Upload a resume. Without one you cannot apply to any drive.'
    }),
    skills.length ? el('div', { style: { marginBottom: '14px' } },
      el('div.eyebrow', { style: { marginBottom: '7px' }, text: 'Skills' }),
      el('div.tag-list', {}, skills.slice(0, 8).map(x => el('span.badge.badge-ink', { text: x })))
    ) : null,
    certs.length ? el('div', { style: { marginBottom: '10px' } },
      el('div.eyebrow', { style: { marginBottom: '7px' }, text: 'Certifications' }),
      el('div.tag-list', {}, certs.slice(0, 5).map(x => el('span.badge.badge-green', { text: x })))
    ) : null,
    el('div.link-list', {},
      linkRow({ href: '#/career/resume', glyph: 'file', title: 'Resume builder', sub: s.resume_name ? `On file: ${s.resume_name}` : 'No resume on file yet' }),
      linkRow({ href: '#/profile', glyph: 'lock', title: 'Recruiter privacy', sub: 'Choose what recruiters can see' })
    )
  );
}

function noticeCard(announcements) {
  return el('div.card', {},
    sectionHead('From the placement cell', { action: el('a', { href: '#/announcements', text: 'See all' }) }),
    announcements.length
      ? el('div.stack', { style: { gap: '14px' } }, announcements.slice(0, 3).map(a => el('div', {},
        el('div.small', { style: { fontWeight: '600', lineHeight: '1.4' }, text: a.title }),
        el('div.tiny.faint', { style: { margin: '1px 0 3px' }, text: `${a.pinned ? 'Pinned · ' : ''}${date(a.created_at)}` }),
        a.body ? el('p.small.muted', { text: a.body.length > 110 ? `${a.body.slice(0, 110).trimEnd()}…` : a.body }) : null
      )))
      : el('p.small.muted', { text: 'No announcements yet.' })
  );
}

/* Every tile is a figure the portal already records. There is deliberately no
   combined score: nothing in the data defines one. */
function readinessCard({ me, histRes, assessRes, miDash, codingRes, projRes }) {
  const s = me.student || {};
  const tests = histRes?.summary || {};
  const openTests = (assessRes?.assessments || []).filter(a => a.availability?.open).length;
  const mi = miDash?.summary || {};
  const code = codingRes?.summary || {};
  const projects = projRes?.projects || [];
  const approved = projects.filter(p => p.verification_status === 'Approved').length;
  const reviewing = projects.filter(p => ['Pending Review', 'Under Review'].includes(p.verification_status)).length;

  const tiles = [
    ['Profile', `${me.completeness}%`, me.completeness,
      me.completeness >= 90 ? 'Ready to share' : 'Some fields are still empty', '#/profile'],
    ['Resume', s.resume_path ? 'On file' : 'Missing', s.resume_path ? 100 : 0,
      s.resume_path ? 'Sent with every application' : 'Required before you can apply', s.resume_path ? '#/career/resume' : '#/profile'],
    ['Assessments', tests.attempts ? `${tests.average_percentage}%` : 'Not started', tests.average_percentage || 0,
      tests.attempts ? `${tests.attempts} taken · best ${tests.best_percentage}%` : `${openTests} open to you now`, '#/assessments'],
    ['Mock interviews', mi.completed_attempts ? `${mi.average_score}%` : 'Not started', mi.average_score || 0,
      mi.completed_attempts ? `${mi.completed_attempts} completed · best ${mi.best_score}%` : 'Practise by voice or text', '#/mock-interviews'],
    ['Coding', `${code.solved_count || 0} of ${code.total_questions || 0}`,
      code.total_questions ? (code.solved_count / code.total_questions) * 100 : 0,
      code.global_rank ? `Solved · campus rank ${code.global_rank}` : 'Challenges solved', '#/coding'],
    ['Projects', projects.length ? `${approved} of ${projects.length}` : 'None yet',
      projects.length ? (approved / projects.length) * 100 : 0,
      reviewing ? `${reviewing} in review` : projects.length ? 'Verified by an officer' : 'Showcase your work to recruiters', '#/projects']
  ];

  // Separate measures on one percentage scale, so strengths and gaps show at a glance.
  const pct = (n) => Math.round(Math.max(0, Math.min(100, Number(n) || 0)));
  const axes = [
    ['Academics', (s.cgpa || 0) * 10, `CGPA ${Number(s.cgpa || 0).toFixed(2)} of 10`],
    ['Assessments', tests.average_percentage, tests.attempts ? 'average score' : 'not started'],
    ['Coding', code.total_questions ? (code.solved_count / code.total_questions) * 100 : 0, `${code.solved_count || 0} of ${code.total_questions || 0} solved`],
    ['Projects', projects.length ? (approved / projects.length) * 100 : 0, projects.length ? `${approved} of ${projects.length} verified` : 'none yet'],
    ['Communication', mi.communication_avg, mi.completed_attempts ? 'mock interviews' : 'no mock interview yet'],
    ['Technical', mi.technical_avg, mi.completed_attempts ? 'mock interviews' : 'no mock interview yet']
  ].map(([label, v, detail]) => ({ label, values: [pct(v)], detail: [detail] }));

  return el('section.section', {},
    el('div.card', {},
      sectionHead('Placement readiness', { hint: 'Your progress in each area. Select one to keep going.' }),
      el('div.ready-split', {},
      radarChart(axes, { series: [{ label: 'You', color: 'var(--series-1)' }], max: 100, height: 290, describe: 'Your progress in six areas' }),
      el('div.ready', {}, tiles.map(([label, value, pct, sub, href]) => {
        const bar = meter(pct);
        bar.className = 'meter plain';
        bar.setAttribute('aria-label', label);
        return el('a.ready-item', { href },
          el('div.top', {}, el('span', { text: label }), el('b', { text: value })),
          bar,
          el('div.sub', { text: sub })
        );
      })))
    )
  );
}

function careerCard(careerDash) {
  const recentRes = careerDash?.recent_resources || [];
  const roadmaps = careerDash?.roadmaps || [];
  const careerAnns = careerDash?.career_announcements || [];

  return el('div.card', {},
    sectionHead('Career guidance', { level: 'h3', action: el('a', { href: '#/career', text: 'Open hub' }) }),
    el('div.link-list', {},
      linkRow({ href: '#/career/resume', glyph: 'file', title: 'Resume and CV builder' }),
      linkRow({ href: '#/career/roadmaps', glyph: 'map', title: 'Career roadmaps', value: String(roadmaps.length) }),
      linkRow({ href: '#/career/interviews', glyph: 'mic', title: 'Interview preparation' }),
      linkRow({ href: '#/career/resources?content_type=technical', glyph: 'code', title: 'Technical resources' }),
      linkRow({ href: '#/career/resources?content_type=communication', glyph: 'chat', title: 'Communication skills' }),
      linkRow({ href: '#/career/links', glyph: 'link', title: 'Learning links' })
    ),
    recentRes.length ? el('div', { style: { marginTop: '14px' } },
      el('div.eyebrow', { style: { marginBottom: '6px' }, text: 'Newly added' }),
      recentRes.slice(0, 3).map(r => el('a.row.between.small', { href: '#/career/resources', style: { padding: '5px 0' } },
        el('span.ellipsis', { text: r.title }),
        el('span.badge', { text: r.resource_format })
      ))
    ) : null,
    careerAnns.length
      ? el('div.notice.notice-info.small', { style: { marginTop: '12px' }, text: careerAnns[0].title })
      : null
  );
}

function assessmentCard(assessRes, histRes) {
  const openTests = (assessRes?.assessments || []).filter(a => a.availability?.open);
  const results = histRes?.results || [];

  return el('div.card', {},
    sectionHead('Online assessments', { level: 'h3', action: el('a', { href: '#/assessments', text: 'All tests' }) }),
    el('div.link-list', {},
      linkRow({ href: '#/assessments', glyph: 'clipboard', title: 'Available tests', value: String(openTests.length) }),
      linkRow({ href: '#/assessments?q=Aptitude', glyph: 'brain', title: 'Aptitude tests' }),
      linkRow({ href: '#/assessments?q=Technical', glyph: 'settings', title: 'Technical assessments' }),
      linkRow({ href: '#/assessments?q=Programming', glyph: 'code', title: 'Programming tests' }),
      linkRow({ href: '#/assessments/history', glyph: 'chart', title: 'History and results', value: String(results.length) })
    ),
    openTests.length ? el('div', { style: { marginTop: '14px' } },
      el('div.eyebrow', { style: { marginBottom: '6px' }, text: 'Ready to attempt' }),
      openTests.slice(0, 3).map(t => el('a.row.between.small', { href: `#/assessments/${t.id}`, style: { padding: '5px 0' } },
        el('span.ellipsis', { text: t.title }),
        el('span.tiny.faint.nowrap', { text: `${t.duration_minutes} min · ${t.total_marks} marks` })
      ))
    ) : el('p.small.muted', { style: { marginTop: '12px' }, text: 'No live assessments at the moment.' }),
    results.length
      ? el('div.notice.notice-info.small', { style: { marginTop: '12px' },
        text: `Latest result: ${results[0].assessment_title}, ${results[0].obtained_marks}/${results[0].total_marks} (${results[0].percentage}%)` })
      : null
  );
}

function codingCard(codingRes) {
  const cs = codingRes?.summary || { total_score: 0, solved_count: 0, total_questions: 0, global_rank: null };

  return el('div.card', {},
    sectionHead('Coding challenges', { level: 'h3', action: el('a', { href: '#/coding', text: 'Open arena' }) }),
    el('div.link-list', {},
      linkRow({ href: '#/coding', glyph: 'code', title: 'Challenges', value: `${cs.solved_count}/${cs.total_questions} solved` }),
      linkRow({ href: '#/coding/competitions', glyph: 'trophy', title: 'Competitions' }),
      linkRow({ href: '#/coding/leaderboard', glyph: 'chart', title: 'Leaderboard', value: cs.global_rank ? `Rank ${cs.global_rank}` : null }),
      linkRow({ href: '#/coding/history', glyph: 'history', title: 'Submissions' })
    ),
    el('div', { style: { marginTop: '14px' } },
      el('div.eyebrow', { style: { marginBottom: '7px' }, text: `Score: ${cs.total_score} points` }),
      el('div.tag-list', {},
        el('span.badge', { text: `Easy ${cs.easy_solved || 0}` }),
        el('span.badge', { text: `Medium ${cs.medium_solved || 0}` }),
        el('span.badge', { text: `Hard ${cs.hard_solved || 0}` })
      )
    )
  );
}

function projectsCard(projRes) {
  const projects = projRes?.projects || [];
  const approved = projects.filter(p => p.verification_status === 'Approved').length;
  const pending = projects.filter(p => ['Pending Review', 'Under Review'].includes(p.verification_status)).length;

  return el('div.card', {},
    sectionHead('Project showcase', {
      level: 'h3',
      hint: `${approved} approved · ${pending} in review`,
      action: el('a.btn.btn-sm', { href: '#/projects/new', text: '+ Submit project' })
    }),
    el('div.link-list', {},
      projects.slice(0, 3).map(p => linkRow({
        href: `#/projects/${p.id}`, glyph: 'rocket', title: p.title, sub: p.category,
        value: el(`span.badge${p.verification_status === 'Approved' ? '.badge-green' : ''}`, { text: p.verification_status })
      })),
      linkRow({
        href: '#/projects', glyph: 'folder', title: 'Full portfolio',
        sub: projects.length ? null : 'Add work with GitHub links and screenshots', value: String(projects.length)
      })
    )
  );
}

function mockInterviewCard(miDash) {
  const s = miDash?.summary || { completed_attempts: 0, average_score: 0, best_score: 0 };
  const active = (miDash?.recent_attempts || [])[0];
  const weak = miDash?.weak_topics || [];
  const kind = (text, href = '#/mock-interviews') => el('a.btn.btn-sm', { href, text });

  return el('div.card', {},
    sectionHead('AI mock interview', {
      level: 'h3',
      hint: s.completed_attempts
        ? `${s.completed_attempts} completed · average ${s.average_score}% · best ${s.best_score}%`
        : 'Answer by text or voice and get feedback on every question.',
      action: active?.status === 'in_progress'
        ? el('a.btn.btn-sm.btn-primary', { href: `#/mock-interviews/session/${active.id}`, text: 'Resume session' })
        : el('a.btn.btn-sm.btn-primary', { href: '#/mock-interviews', text: 'Start interview' })
    }),
    el('div.row.wrap', { style: { gap: '8px' } },
      kind('🤝 HR'), kind('💻 Technical'), kind('🛡️ Cybersecurity'), kind('🧠 Aptitude'),
      kind('🏢 Company-specific', '#/mock-interviews?mode=company')
    ),
    weak.length ? el('div.row.wrap', { style: { gap: '6px', marginTop: '14px' } },
      el('span.small.muted', { text: 'Focus topics' }),
      weak.slice(0, 3).map(t => el('span.badge.badge-ochre', { text: t }))
    ) : null,
    el('div.link-list', { style: { marginTop: '12px' } },
      linkRow({ href: '#/mock-interviews/history', glyph: 'history', title: 'Interview history', value: String(s.completed_attempts) }),
      linkRow({ href: '#/mock-interviews/roadmap', glyph: 'map', title: 'Learning roadmap', sub: 'Built from your weaker answers' })
    )
  );
}

function careerBotCard() {
  const ask = (glyph, title, prompt) => linkRow({ glyph, title, onclick: () => openCareerBotWithPrompt(prompt) });
  return el('div.card.cb-dash-card', {},
    sectionHead('CareerBot AI', { hint: 'Ask in English, മലയാളം or Manglish, by text or voice.' }),
    el('div.link-list', {},
      ask('chart', 'Check my resume ATS score', 'Analyze my resume ATS score'),
      ask('sparkle', 'Find matching jobs', 'Recommend matching jobs from open drives'),
      ask('map', 'Plan my career roadmap', 'Build my personalized career roadmap')
    ),
    el('button.btn.btn-sm.btn-block', {
      type: 'button', style: { marginTop: '10px' }, text: '🤖 Open chat', onclick: () => openCareerBotWithPrompt()
    })
  );
}

function helpDeskCard(helpdeskRes) {
  const summary = helpdeskRes?.summary || { total: 0, unresolved: 0, resolved: 0, closed: 0 };
  const recentTickets = (helpdeskRes?.tickets || []).slice(0, 3);

  return el('div.card', {},
    sectionHead('Help desk', {
      hint: summary.total
        ? `${summary.unresolved || 0} unresolved · ${(summary.resolved || 0) + (summary.closed || 0)} resolved`
        : 'Raise a complaint or placement query at any time.',
      action: el('a', { href: '#/helpdesk', text: `Open (${summary.total || 0})` })
    }),
    recentTickets.length ? el('div.stack', { style: { gap: '12px', marginBottom: '14px' } }, recentTickets.map(t => el('a', {
      href: `#/helpdesk/${t.id}`, style: { color: 'inherit' }
    },
      el('div.small.ellipsis', { style: { fontWeight: '600' }, text: t.subject }),
      el('div.row.wrap', { style: { gap: '6px', marginTop: '4px' } },
        el('span.tiny.faint', { text: t.ticket_code }),
        ticketPriorityBadge(t.priority),
        ticketStatusBadge(t.status)
      )
    ))) : null,
    el('a.btn.btn-sm.btn-block', { href: '#/helpdesk?new=1', text: '+ Raise a ticket' })
  );
}

/* ==========================================================================
   Browse drives
   ========================================================================== */
export async function drivesList({ query }) {
  await loadMeta();
  const results = el('div');

  const q = input('q', { type: 'search', placeholder: 'Search role, company or place…', value: query.q || '', 'aria-label': 'Search drives' });
  const dept = select('department', [['', 'All departments'], ...state.meta.departments], query.department || '');
  const type = select('role_type', [['', 'All types'], ['fulltime', 'Full time'], ['internship', 'Internship'], ['intern+ppo', 'Intern + PPO']], query.role_type || '');
  const sort = select('sort', [['recent', 'Newest first'], ['deadline', 'Closing soonest'], ['ctc', 'Highest package']], query.sort || 'recent');
  // Drives the student can never qualify for (wrong department or batch)
  // are hidden by default on the server. This opts back into seeing them.
  const showAll = el('label.check', {},
    el('input', { type: 'checkbox', name: 'show_all', checked: query.show === 'all' }),
    el('span', { text: 'Include drives outside my department' }));

  const { load: run } = pagedList(results, {
    waiting: 'Fetching drives…',
    address: () => {
      const params = new URLSearchParams();
      if (q.value.trim()) params.set('q', q.value.trim());
      if (dept.value) params.set('department', dept.value);
      if (type.value) params.set('role_type', type.value);
      if (sort.value) params.set('sort', sort.value);
      if (showAll.querySelector('input').checked) params.set('show', 'all');
      return `/drives?${params}`;
    },
    rows: 'drives',
    empty: () => emptyState('🔍', 'No drives match those filters', 'Try widening the search or clearing a filter.'),
    draw: (drives, res) => {
      const open = drives.filter(d => d.status === 'open');
      const past = drives.filter(d => d.status !== 'open');
      return [
        open.length ? el('div.grid.grid-2', {}, open.map(d => driveCard(d)))
          : (res.paging?.page || 1) === 1 ? emptyState('🔍', 'No open drives match those filters', 'Try widening the search or clearing a filter.') : null,
        past.length ? el('div', { style: { marginTop: open.length ? '28px' : '0' } },
          el('h2', { style: { marginBottom: '12px' }, text: 'Closed drives' }),
          el('div.grid.grid-2', {}, past.map(d => driveCard(d)))
        ) : null
      ];
    }
  });

  let timer;
  [dept, type, sort].forEach(n => n.addEventListener('change', run));
  showAll.addEventListener('change', run);
  q.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 280); });

  run();

  return el('div.page', {},
    el('div.page-head', {},
      el('h1', { text: state.user?.role === 'admin' ? 'All drives' : 'Open positions' }),
      el('p.muted', { text: state.user?.role === 'admin'
        ? 'Every approved drive. Open one to see its applicants and details.'
        : 'Drives open to your department, with each card showing which criteria you already clear.' })
    ),
    el('div.card.card-tight', { style: { marginBottom: '18px' } },
      el('div.filters', {}, q, dept, type, sort, showAll)
    ),
    results
  );
}

/* ==========================================================================
   Drive detail + apply
   ========================================================================== */
export async function driveDetail({ params }) {
  const data = await api.get(`/drives/${params.id}`);
  const d = data.drive;
  const elig = data.eligibility || null;
  const win = data.window || { open: false, reason: 'Applications are handled from the student account.' };
  const mine = data.my_application;
  const left = daysLeft(d.apply_deadline);

  const applyBox = el('div.card', {});

  function renderApplyBox() {
    applyBox.replaceChildren();

    if (mine) {
      applyBox.append(
        el('div.card-head', {}, el('h3', { text: 'Your application' }), statusBadge(mine.status)),
        el('p.small.muted', { text: `Submitted ${date(mine.applied_at)}. Current stage: ${mine.current_round || '—'}.` }),
        el('a.btn.btn-block', { href: `#/applications/${mine.id}`, text: 'Track this application' })
      );
      return;
    }

    if (!win.open) {
      applyBox.append(
        el('h3', { text: 'Applications closed' }),
        el('p.small.muted', { text: win.reason })
      );
      return;
    }

    if (!elig) {
      applyBox.append(el('h3', { text: 'Applications' }), el('p.small.muted', { text: 'Only students can apply to a drive.' }));
      return;
    }

    const btn = el('button.btn.btn-primary.btn-lg.btn-block', {
      text: elig.eligible ? 'Apply to this drive' : 'You do not meet the criteria',
      disabled: !elig.eligible,
      onclick: openApplyModal
    });

    applyBox.append(...[
      el('h3', { text: 'Ready to apply?' }),
      left !== null && left >= 0
        ? el('p.small.muted', { text: `${left} ${left === 1 ? 'day' : 'days'} left. Closes ${date(d.apply_deadline)}.` })
        : null,
      btn,
      elig.eligible && left !== null && left >= 0 ? deadlineCalendarButton(d) : null,
      !elig.eligible
        ? el('p.tiny.muted', { style: { marginTop: '9px', marginBottom: 0 },
            text: 'Fix the items marked in red below. If a number is out of date, update your profile.' })
        : null,
      !elig.eligible
        ? el('a.btn.btn-sm.btn-ghost.btn-block', { href: '#/profile', text: 'Open my profile', style: { marginTop: '6px' } })
        : null
    ].filter(Boolean));
  }

  function openApplyModal() {
    const note = textarea('cover_note', {
      placeholder: 'Two or three lines on why this role fits you. Optional, but recruiters do read it.',
      maxlength: '800'
    });

    modal({
      title: `Apply to ${d.company_name}`,
      body: el('div', {},
        el('p.small.muted', { text: `${d.title} · ${d.location || 'Location not stated'}` }),
        field('A short note (optional)', note),
        el('div.notice.notice-info', {
          text: 'Your profile and the resume on file are sent with this application. Update them first if anything has changed.'
        })
      ),
      actions: [
        { label: 'Cancel' },
        {
          label: 'Send application', variant: 'primary',
          onClick: async () => {
            try {
              await api.post('/applications', { drive_id: d.id, cover_note: note.value.trim() || null });
              toast('Application sent.');
              navigate('/applications');
            } catch (e) {
              toast(e.message, 'error');
              return false;
            }
          }
        }
      ]
    });
  }

  renderApplyBox();

  const rounds = String(d.rounds || '').split(',').map(s => s.trim()).filter(Boolean);

  return el('div.page', {},
    el('a.small.muted', { href: '#/drives', text: '← Back to drives' }),

    companyCover(d.company_cover),
    el('div.row-top', { style: { margin: '14px 0 22px', gap: '16px' } },
      companyLogo(d.company_name, d.company_logo, 'div.logo-chip.logo-chip-lg'),
      el('div.grow', {},
        el('h1', { text: d.title }),
        el('div.row.wrap', { style: { marginTop: '6px' } },
          el('span.muted', { text: d.company_name }),
          statusBadge(d.status),
          d.company_verified ? el('span.badge.badge-green', { text: 'Verified' }) : null
        )
      )
    ),

    el('div.grid.grid-side', {},
      el('div.stack-lg', {},
        el('div.card', {},
          el('div.grid.grid-4', { style: { gap: '14px' } },
            infoBit('Package', ctcRange(d)),
            infoBit('Location', d.location || 'Not stated'),
            infoBit('Type', d.role_type === 'internship' ? 'Internship' : d.role_type === 'intern+ppo' ? 'Intern + PPO' : 'Full time'),
            infoBit('Drive date', date(d.drive_date))
          )
        ),

        d.description ? el('div.card', {},
          el('h2', { style: { marginBottom: '9px' }, text: 'About the role' }),
          el('p', { class: 'muted', style: { whiteSpace: 'pre-wrap' }, text: d.description })
        ) : null,

        d.responsibilities ? el('div.card', {},
          el('h2', { style: { marginBottom: '9px' }, text: 'What you will do' }),
          el('p', { class: 'muted', style: { whiteSpace: 'pre-wrap' }, text: d.responsibilities })
        ) : null,

        d.status === 'open' ? matchAdviceCard(d.id) : null,

        rounds.length ? el('div.card', {},
          el('h2', { style: { marginBottom: '14px' }, text: 'Selection process' }),
          el('div.rail', {}, ['Applied', ...rounds, 'Offer'].map(r =>
            el('div.rail-step', {}, el('div.rail-dot', { text: '●' }), el('div.rail-label', { text: r }))))
        ) : null,

        d.company_about ? el('div.card', {},
          el('div.row', { style: { gap: '12px', marginBottom: '9px', flexWrap: 'nowrap' } },
            companyLogo(d.company_name, d.company_logo),
            el('h2', { style: { margin: 0 }, text: `About ${d.company_name}` })),
          el('p.muted', { text: d.company_about }),
          el('div.row.wrap.small.muted', {},
            d.company_industry ? el('span', { text: d.company_industry }) : null,
            d.company_hq ? el('span', { text: '· ' + d.company_hq }) : null,
            d.company_website ? el('a', { href: d.company_website, target: '_blank', rel: 'noopener', text: 'Website ↗' }) : null
          )
        ) : null
      ),

      el('div.stack', {},
        applyBox,
        elig ? el('div', {},
          el('h3', { style: { margin: '6px 0 10px' }, text: 'Your eligibility' }),
          eligibilityLedger(elig)
        ) : null,
        el('div.card', {},
          el('h3', { style: { marginBottom: '12px' }, text: 'Criteria as posted' }),
          criteriaList(d)
        )
      )
    )
  );
}

function infoBit(label, value) {
  return el('div', {},
    el('div.eyebrow', { text: label }),
    el('div', { style: { fontWeight: '600', marginTop: '2px' }, text: value })
  );
}

/* ==========================================================================
   My applications
   ========================================================================== */
export async function myApplications() {
  const { applications } = await api.get('/students/me/applications');

  if (!applications.length) {
    return el('div.page', {},
      pageHead({ title: 'My applications', lede: 'Follow every application from the day you apply to the final offer.' }),
      emptyState('send', 'You have not applied anywhere yet',
        'Open drives are listed under Drives. Each one shows whether you qualify before you apply.',
        el('a.btn.btn-primary', { href: '#/drives', text: 'Browse drives', style: { marginTop: '12px' } }))
    );
  }

  const groups = {
    live: applications.filter(a => ['applied', 'shortlisted', 'in_process'].includes(a.status)),
    closed: applications.filter(a => ['offered', 'hired', 'rejected', 'withdrawn', 'declined'].includes(a.status))
  };

  const table = (rows) => el('div.table-wrap', {}, el('table', {},
    el('thead', {}, el('tr', {},
      ['Role', 'Progress', 'Package', 'Current stage', 'Status', 'Updated'].map(h => el('th', { text: h })))),
    el('tbody', {}, rows.map(a => el('tr', {
      style: { cursor: 'pointer' },
      onclick: () => navigate(`/applications/${a.id}`)
    },
      el('td', {}, companyLine(a.company_name, a.company_logo,
        el('a.name', { href: `#/applications/${a.id}`, text: a.title }), el('div.small.muted', { text: a.company_name }))),
      el('td', {}, miniRail(roundsOf(a), a)),
      el('td', { class: 'mono small', text: ctcRange(a) }),
      el('td', { class: 'small muted', text: a.current_round || '—' }),
      el('td', {}, statusBadge(a.status)),
      el('td', { class: 'small muted nowrap', text: relative(a.updated_at) })
    )))
  ));

  return el('div.page', {},
    pageHead({
      title: 'My applications',
      lede: `${applications.length} in total, ${groups.live.length} still in progress. Open one to see its rounds and activity.`,
      actions: [el('a.btn', { href: '#/drives', text: 'Browse drives' })]
    }),
    groups.live.length ? el('section', { style: { marginBottom: '26px' } },
      el('h2', { style: { marginBottom: '11px' }, text: 'In progress' }), table(groups.live)) : null,
    groups.closed.length ? el('section', {},
      el('h2', { style: { marginBottom: '11px' }, text: 'Concluded' }), table(groups.closed)) : null
  );
}

/* ==========================================================================
   Application detail (student view)
   ========================================================================== */
export async function applicationDetail({ params }) {
  const data = await api.get(`/applications/${params.id}`);
  const a = data.application;

  const hasOffer = a.status === 'offered';
  const letter = data.offer_letter;
  const letterButton = () => el('button.btn', { type: 'button', onclick: () => downloadLetter(a.id, letter) }, icon('download'), 'Download offer letter');
  const canWithdraw = !['hired', 'withdrawn', 'rejected', 'offered', 'declined'].includes(a.status);
  const mine = state.user?.role === 'student';

  const page = el('div.page', {},
    state.user?.role === 'student'
      ? el('a.small.muted', { href: '#/applications', text: '← Back to my applications' })
      : el('a.small.muted', { href: state.user?.role === 'recruiter' ? `#/recruiter/drives/${a.drive_id}` : `#/drives/${a.drive_id}`, text: '← Back to the drive' }),

    el('div.page-head.row-top', { style: { marginTop: '14px', gap: '16px' } },
      companyLogo(a.company_name, a.company_logo, 'div.logo-chip.logo-chip-lg'),
      el('div', { style: { minWidth: 0 } },
        el('div.eyebrow', { text: a.company_name }),
        el('h1', { text: a.title }),
        el('div.row', { style: { marginTop: '7px' } },
          statusBadge(a.status),
          el('span.small.muted', { text: `Applied ${date(a.applied_at)}` })
        )
      )
    ),

    hasOffer ? el('div.card.offer-card', {
      style: { marginBottom: '20px', borderColor: 'var(--ok-200)', background: 'var(--ok-50)' }
    },
      el('div.row', { style: { alignItems: 'flex-start', gap: '16px' } },
        el('span.offer-medal', { 'aria-hidden': 'true' }, icon('award')),
        el('div', { style: { minWidth: 0 } },
          el('div.eyebrow', { text: mine ? 'Congratulations! You have an offer' : 'You have an offer' }),
          el('h2', { style: { marginTop: '4px' }, text: `${a.company_name} wants to hire you` }),
          a.offer_ctc ? el('div.mono', {
            style: { fontSize: '1.4rem', fontWeight: '600', marginTop: '8px' },
            text: `₹${a.offer_ctc} LPA`
          }) : null,
          letter ? el('p', { style: { margin: '8px 0 0' }, text: [
            letter.stipend_month ? `Stipend ₹${Number(letter.stipend_month).toLocaleString('en-IN')} a month` : null,
            `Joining ${date(letter.joining_date)}`,
            letter.respond_by ? `Reply by ${date(letter.respond_by)}` : null
          ].filter(Boolean).join(' · ') }) : null,
          el('p.small.muted', { style: { marginTop: '10px', maxWidth: '52ch' },
            text: 'Accepting closes your placement for the season — under the one-offer policy you will not be able to apply to further drives. Declining keeps you free to keep applying.' })
        )
      ),
      el('div.row.wrap', { style: { marginTop: '14px' } },
        el('button.btn.btn-primary', {
          text: 'Accept offer',
          onclick: () => confirmAction({
            title: 'Accept this offer?',
            message: `This confirms you are joining ${a.company_name} and ends your placement season under the one-offer policy. This cannot be undone.`,
            confirmLabel: 'Accept offer', variant: 'primary',
            onConfirm: async () => {
              try {
                const r = await api.post(`/applications/${a.id}/accept-offer`, {});
                toast(r.message);
                navigate(`/applications/${a.id}`);
                location.reload();
              } catch (e) { toast(e.message, 'error'); }
            }
          })
        }),
        letter ? letterButton() : null,
        el('button.btn.btn-danger', {
          text: 'Decline offer',
          onclick: () => {
            const reason = textarea('reason', { placeholder: 'Optional — shared with the recruiter.' });
            modal({
              title: 'Decline this offer?',
              body: el('div', {},
                el('p.small.muted', { text: `You will not be able to re-apply to this drive. You can still apply elsewhere.` }),
                field('Reason (optional)', reason)
              ),
              actions: [
                { label: 'Cancel' },
                {
                  label: 'Decline offer', variant: 'danger',
                  onClick: async () => {
                    try {
                      const r = await api.post(`/applications/${a.id}/decline-offer`, { reason: reason.value.trim() || undefined });
                      toast(r.message);
                      navigate('/applications');
                    } catch (e) { toast(e.message, 'error'); return false; }
                  }
                }
              ]
            });
          }
        })
      )
    ) : null,

    mine && (hasOffer || a.status === 'hired') ? whatHappensNext(a, letter) : null,

    (data.slot_rounds || []).map(r => slotCard(r, () => navigate(`/applications/${a.id}`))),

    el('div.card', { style: { marginBottom: '20px' } },
      el('h3', { style: { marginBottom: '14px' }, text: 'Where you stand' }),
      pipelineRail(data.rounds, a)
    ),

    el('div.grid.grid-side', {},
      el('div.stack', {},
        el('div.card', {},
          el('h3', { style: { marginBottom: '14px' }, text: 'Activity' }),
          el('ul.log', {}, data.events.map(e => el('li', {},
            el('div.when', { text: dateTime(e.created_at) }),
            el('div', { style: { fontWeight: '550' }, text: readableTimes(e.note) || `Moved to ${e.to_status}` }),
            e.actor_name ? el('div.small.muted', { text: `by ${e.actor_name}` }) : null
          )))
        ),

        data.interviews.length ? el('div.card', {},
          el('h3', { style: { marginBottom: '12px' }, text: 'Scheduled rounds' }),
          el('div.stack-sm', {}, data.interviews.map(i => el('div.row.between', {},
            el('div', {},
              el('div', { style: { fontWeight: '550' }, text: i.round_name }),
              el('div.small.muted', { text: `${i.mode === 'online' ? 'Online' : 'On campus'}${i.venue ? ' · ' + i.venue : ''}` })
            ),
            el('div.row.wrap', { style: { justifyContent: 'flex-end' } },
              el('span.mono.small', { text: dateTime(i.scheduled_at) }),
              new Date(i.scheduled_at) > new Date() ? interviewCalendarButton(i) : null)
          )))
        ) : null,

        a.cover_note ? el('div.card', {},
          el('h3', { style: { marginBottom: '8px' }, text: 'Your note' }),
          el('p.muted', { style: { whiteSpace: 'pre-wrap', margin: 0 }, text: a.cover_note })
        ) : null
      ),

      el('div.stack', {},
        el('div.card', {},
          el('h3', { style: { marginBottom: '10px' }, text: 'Drive' }),
          el('a.btn.btn-block', { href: `#/drives/${a.drive_id}`, text: 'Open drive details' }),
          !hasOffer && a.offer_ctc ? el('div', { style: { marginTop: '12px' } },
            el('div.eyebrow', { text: 'Offer' }),
            el('div.mono', { style: { fontSize: '1.3rem', fontWeight: '600' }, text: `₹${a.offer_ctc} LPA` })
          ) : null,
          !hasOffer && letter ? el('div', { style: { marginTop: '12px' } }, letterButton()) : null
        ),
        canWithdraw ? el('div.card', {},
          el('h3', { style: { marginBottom: '7px' }, text: 'Withdraw' }),
          el('p.small.muted', { text: 'Pull out of this process. This cannot be undone, and you cannot re-apply to the same drive.' }),
          el('button.btn.btn-danger.btn-block', {
            text: 'Withdraw application',
            onclick: () => confirmAction({
              title: 'Withdraw this application?',
              message: `You will be removed from the ${a.company_name} process for "${a.title}".`,
              confirmLabel: 'Withdraw', variant: 'danger',
              onConfirm: async () => {
                try {
                  await api.post(`/applications/${a.id}/withdraw`, {});
                  toast('Application withdrawn.');
                  navigate('/applications');
                } catch (e) { toast(e.message, 'error'); }
              }
            })
          })
        ) : null
      )
    )
  );
  if (mine && hasOffer) celebrateOffer(page.querySelector('.offer-card'), a, data.events);
  return page;
}

/* ==========================================================================
   Profile
   ========================================================================== */
export async function studentProfile() {
  await loadMeta();
  const [data, visRes, certRes, eventAct, eventCerts] = await Promise.all([
    api.get('/students/me'),
    api.get('/explorer/visibility/me').catch(() => ({ visibility: {} })),
    api.get('/academy/certificates').catch(() => null),
    api.get('/events/me/activities').catch(() => null),
    api.get('/events/me/certificates').catch(() => null)
  ]);
  const s = data.student || {};
  const vis = visRes.visibility || {};
  const form = el('div');

  /* --- Skill Academy certificates (issued only after every course requirement is met) --- */
  const certs = certRes?.certificates || [];
  const certDate = (d) => d ? new Date(String(d).replace(' ', 'T')).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
  const certCard = certRes ? el('div.card', {},
    el('div.card-head', {}, el('h3', { text: 'Skill Academy certificates' }),
      el('a.small', { href: '#/academy/certificates', text: 'View all' })),
    certs.length
      ? el('div.stack-sm', {}, certs.map(c => el('div.profile-cert', {},
          el('div', {},
            el('b.small', { text: c.course_title }),
            el('div.tiny.muted', { text: `${c.duration_hours ? c.duration_hours + ' hours · ' : ''}issued ${certDate(c.issue_date)}` }),
            el('div.tiny.mono.muted', { text: c.certificate_code })),
          c.status === 'issued'
            ? el('div.row', { style: { gap: '6px', marginTop: '6px' } },
                el('button.btn.btn-sm', {
                  text: 'Download PDF',
                  onclick: () => api.download(`/academy/certificates/${c.certificate_code}/pdf`, `${c.certificate_code}.pdf`).catch(e => toast(e.message, 'error'))
                }),
                el('a.btn.btn-sm.btn-ghost', { href: c.verify_path, target: '_blank', rel: 'noopener', text: 'Verify' }))
            : el('span.badge.badge-clay', { style: { marginTop: '6px' }, text: 'Revoked' }))))
      : el('p.small.muted', { style: { margin: 0 } }, 'No certificates yet. Complete every requirement of a Skill Academy course to earn one. ',
          el('a', { href: '#/academy/courses', text: 'Explore courses' }))
  ) : null;

  /* --- What events have confirmed: kept apart from the skills typed in below --- */
  const eventIssued = (eventCerts?.certificates || []).filter(c => c.status === 'issued');
  const eventCard = eventAct ? el('div.card', {},
    el('div.card-head', {}, el('h3', { text: 'Events and verified skills' }), el('a.small', { href: '#/events/activities', text: 'View all' })),
    eventAct.verified_skills.length
      ? el('div.tag-list', {}, eventAct.verified_skills.map(k => el('span.badge.badge-green', { title: `Verified by ${k.events.map(x => x.title).join(', ')}`, text: k.skill })))
      : el('p.small.muted', { style: { margin: 0 } }, 'Complete an event to have its skills verified here. ', el('a', { href: '#/events', text: 'Find events' })),
    eventIssued.map(c => el('div.profile-cert', { style: { marginTop: '10px' } }, el('div', {}, el('b.small', { text: c.event_title }), el('div.tiny.muted', { text: `issued ${certDate(c.issue_date)}` }), el('div.tiny.mono.muted', { text: c.certificate_code })),
      el('a.btn.btn-sm.btn-ghost', { href: `/verify/${c.certificate_code}`, target: '_blank', rel: 'noopener', text: 'Verify' })))) : null;

  const meterBox = el('div.card', {},
    el('div.card-head', {}, el('h3', { text: 'Profile strength' }),
      el('span.mono', { style: { fontWeight: '600' }, text: `${data.completeness}%` })),
    meter(data.completeness, 'Profile strength'),
    el('p.small.muted', { style: { marginTop: '10px', marginBottom: 0 },
      text: 'Drives read these fields directly. An out-of-date CGPA or a missing resume will block your application.' })
  );

  /* --- resume ------------------------------------------------------- */
  const fileInput = el('input', { type: 'file', accept: '.pdf,.doc,.docx', style: { display: 'none' } });
  const resumeName = el('div.small', {
    text: s.resume_name ? s.resume_name : 'No resume uploaded yet',
    class: s.resume_name ? 'small' : 'small muted'
  });

  fileInput.addEventListener('change', async () => {
    const f = fileInput.files[0];
    if (!f) return;
    try {
      const r = await api.upload('/students/me/resume', f);
      resumeName.textContent = r.resume_name;
      resumeName.className = 'small';
      toast('Resume uploaded.');
      await loadSession().catch(() => {});
    } catch (e) { toast(e.message, 'error'); }
  });

  const resumeCard = el('div.card', {},
    el('h3', { style: { marginBottom: '8px' }, text: 'Resume' }),
    resumeName,
    el('div.row', { style: { marginTop: '11px' } },
      el('button.btn.btn-sm', { text: s.resume_name ? 'Replace file' : 'Upload file', onclick: () => fileInput.click() }),
      s.resume_name ? el('button.btn.btn-sm.btn-ghost', {
        text: 'Download',
        onclick: () => api.download(`/students/${state.user.id}/resume`, s.resume_name).catch(e => toast(e.message, 'error'))
      }) : null
    ),
    el('p.tiny.muted', { style: { marginTop: '9px', marginBottom: 0 }, text: 'PDF or Word, up to 5 MB.' }),
    fileInput
  );

  /* --- password ----------------------------------------------------- */
  const pwCard = el('div.card', {},
    el('h3', { style: { marginBottom: '10px' }, text: 'Password' }),
    el('button.btn.btn-sm.btn-block', {
      text: 'Change password',
      onclick: () => {
        const cur = input('current', { type: 'password' });
        const nxt = input('next', { type: 'password' });
        modal({
          title: 'Change password',
          body: el('div', {}, field('Current password', cur), field('New password', nxt, 'At least 8 characters, with a letter and a number.')),
          actions: [
            { label: 'Cancel' },
            {
              label: 'Save password', variant: 'primary',
              onClick: async () => {
                try {
                  const r = await api.put('/auth/password', { current: cur.value, next: nxt.value });
                  // The server signed out every session; keep this one with the new token.
                  if (r?.token) token.set(r.token);
                  toast(r?.message || 'Password changed.');
                } catch (e) { toast(e.message, 'error'); return false; }
              }
            }
          ]
        });
      }
    })
  );

  /* --- recruiter visibility & consent controls ---------------------- */
  const visToggles = [
    ['show_to_recruiters', 'Visible in the recruiter talent explorer'],
    ['show_coding_stats', 'Share coding scores and rankings'],
    ['show_projects', 'Share approved projects'],
    ['show_certifications', 'Share certifications'],
    ['allow_resume_download', 'Allow resume downloads'],
    ['allow_contact_enquiry', 'Allow direct recruiter enquiries']
  ];
  const visState = {
    show_to_recruiters: vis.show_to_recruiters !== 0,
    show_coding_stats: vis.show_coding_stats !== 0,
    show_projects: vis.show_projects !== 0,
    show_certifications: vis.show_certifications !== 0,
    allow_resume_download: vis.allow_resume_download !== 0,
    allow_contact_enquiry: vis.allow_contact_enquiry !== 0
  };
  const privacyCard = el('div.card', {},
    el('h3', { style: { marginBottom: '6px' }, text: 'Recruiter privacy and consent' }),
    el('p.tiny.muted', { style: { marginBottom: '10px' }, text: 'Control what verified recruiters can see in the talent explorer.' }),
    vis.officer_approved === 0 ? el('div.notice.notice-warn.tiny', { style: { marginBottom: '10px' }, text: vis.show_to_recruiters
      ? 'Recruiters cannot see your profile until the placement cell approves your visibility.'
      : 'Your profile is private. Turn on "Visible in the recruiter talent explorer" to share it; the placement cell approves it before recruiters can see you.' }) : null,
    el('div.stack-sm', {}, visToggles.map(([key, label]) => {
      const cb = el('input', {
        type: 'checkbox',
        checked: visState[key],
        onchange: () => { visState[key] = cb.checked; }
      });
      return el('label.check', {}, cb, el('span.small', { text: label }));
    })),
    el('button.btn.btn-sm.btn-primary.btn-block', {
      style: { marginTop: '12px' },
      text: 'Save privacy preferences',
      onclick: async () => {
        try {
          const r = await api.put('/explorer/visibility/me', visState);
          toast(r.message);
        } catch (e) { toast(e.message, 'error'); }
      }
    })
  );

  /* --- main form ---------------------------------------------------- */
  const ACADEMIC_KEYS = ['roll_no', 'department', 'programme', 'batch_year', 'cgpa', 'tenth_pct', 'twelfth_pct', 'backlogs_active', 'backlogs_history'];
  const locked = !!s.academic_verified;
  const save = el('button.btn.btn-primary', { text: 'Save profile' });
  save.addEventListener('click', async () => {
    save.disabled = true;
    save.textContent = 'Saving…';
    try {
      const body = readForm(form);
      // A verified academic record can only be changed by the placement cell.
      if (locked) ACADEMIC_KEYS.forEach(k => delete body[k]);
      ['cgpa', 'tenth_pct', 'twelfth_pct', 'backlogs_active', 'backlogs_history', 'batch_year']
        .forEach(k => { if (body[k] !== undefined && body[k] !== '') body[k] = Number(body[k]); });
      const res = await api.put('/students/me', body);
      toast(res.message);
      await loadSession().catch(() => {});
      navigate('/profile');
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      save.disabled = false;
      save.textContent = 'Save profile';
    }
  });

  form.append(
    el('div.card', {},
      el('div.fieldset-title', { text: 'Identity' }),
      el('div.form-grid', {},
        field('Full name', input('name', { autocomplete: 'name', value: state.user.name })),
        field('Phone', input('phone', { type: 'tel', autocomplete: 'tel', value: state.user.phone || '' })),
        field('Roll number', input('roll_no', { value: s.roll_no || '', placeholder: 'MESKC2023101' })),
        field('Date of birth', input('dob', { type: 'date', value: s.dob || '' })),
        field('Gender', select('gender', ['', 'Female', 'Male', 'Other'], s.gender || '')),
        field('Batch (year of passing)', select('batch_year', ['', ...state.meta.batches], s.batch_year || ''))
      ),

      el('div.fieldset-title', { text: 'Academics' }),
      el('div.form-grid', {},
        field('Department', select('department', ['', ...state.meta.departments], s.department || '')),
        field('Programme', select('programme', ['', ...state.meta.programmes], s.programme || '')),
        field('Current CGPA', input('cgpa', { type: 'number', step: '0.01', min: '0', max: '10', value: s.cgpa || '' }), 'On a 10-point scale.'),
        field('Active backlogs', input('backlogs_active', { type: 'number', min: '0', value: s.backlogs_active ?? 0 })),
        field('Class 10 (%)', input('tenth_pct', { type: 'number', step: '0.1', min: '0', max: '100', value: s.tenth_pct || '' })),
        field('Class 12 (%)', input('twelfth_pct', { type: 'number', step: '0.1', min: '0', max: '100', value: s.twelfth_pct || '' }))
      ),

      el('div.fieldset-title', { text: 'How you present yourself' }),
      el('div.form-grid', {},
        el('div.full', {}, field('Skills', input('skills', { value: s.skills || '', placeholder: 'Java, SQL, React, Advanced Excel' }), 'Comma separated. Recruiters search on these.')),
        el('div.full', {}, field('Career and role interests', input('interests', { value: s.interests || '', placeholder: 'Web Development, Data Analytics, Cloud Computing, Cybersecurity' }), 'Comma separated. Used to rank your job recommendations.')),
        el('div.full', {}, field('Certifications', input('certifications', { value: s.certifications || '', placeholder: 'AWS Cloud Practitioner, Python for Everybody, CCNA' }), 'Comma separated. Also synced from your resume builder.')),
        el('div.full', {}, field('About you', textarea('about', { value: s.about || '', placeholder: 'Three or four lines: what you study, what you have built, what you want to do next.' }))),
        field('GitHub', input('github', { type: 'url', value: s.github || '', placeholder: 'https://github.com/…' })),
        field('LinkedIn', input('linkedin', { type: 'url', value: s.linkedin || '', placeholder: 'https://linkedin.com/in/…' }))
      ),

      el('div.row', { style: { marginTop: '18px' } }, save)
    )
  );
  if (locked) {
    ACADEMIC_KEYS.forEach(k => {
      const node = form.querySelector(`[name="${k}"]`);
      if (node) { node.disabled = true; node.title = 'Verified by the placement cell'; }
    });
  }

  return el('div.page', {},
    profileHero({
      face: editablePhoto(),
      name: state.user.name,
      sub: [s.programme, s.department, s.batch_year && `Batch ${s.batch_year}`, s.roll_no].filter(Boolean).join(' · ') || 'Add your programme and department below',
      tags: [
        el(`span.badge.${s.placed ? 'badge-green' : 'badge-ink'}`, { text: s.placed ? `Placed at ${s.placed_company || 'a recruiter'}` : 'Open to placements' }),
        vis.show_to_recruiters !== 0 && vis.officer_approved !== 0 ? el('span.badge', { text: 'Visible to recruiters' }) : el('span.badge', { text: 'Hidden from recruiters' })
      ],
      actions: [photoButton(), el('a.btn', { href: '#/career/resume', text: 'Resume builder' })],
      facts: [
        ['cap', 'CGPA', s.cgpa ? Number(s.cgpa).toFixed(2) : 'Not added'],
        ['chart', 'Class 12', s.twelfth_pct ? `${s.twelfth_pct}%` : 'Not added'],
        ['alert', 'Active backlogs', String(s.backlogs_active ?? 0)],
        ['puzzle', 'Skills', String((s.skills || '').split(',').filter(x => x.trim()).length)],
        ['user-check', 'Profile strength', `${data.completeness}%`]
      ]
    }),
    el('p.muted', { style: { margin: '0 0 16px' }, text: 'Keep this accurate. Eligibility for every drive is calculated from these numbers.' }),
    locked ? el('div.notice.notice-info', { style: { marginBottom: '18px' },
      text: `The placement cell verified your academic details${s.academic_verified_at ? ` on ${date(s.academic_verified_at)}` : ''}. They are locked; contact the placement cell to correct them.` }) : null,
    s.placed ? el('div.notice.notice-info', { style: { marginBottom: '18px' },
      text: `You are marked as placed at ${s.placed_company}. Under the one-offer policy you cannot apply to further drives.` }) : null,
    el('div.grid.grid-side', {}, form, el('div.stack', {}, meterBox, eventCard, certCard, resumeCard, privacyCard, await aiChoiceCard(), pwCard))
  );
}

/* ==========================================================================
   Announcements & notifications (shared by all roles)
   ========================================================================== */
export async function announcementsView() {
  const { announcements } = await api.get('/announcements');
  return el('div.page', {},
    pageHead({ title: 'Announcements', lede: 'Training schedules, drive notices and updates from the placement cell.' }),
    announcements.length
      ? el('div.stack', {}, announcements.map(a => el('div.card', {},
        el('div.row.between.wrap', { style: { gap: '4px 12px' } },
          el('h3', { text: a.title }),
          el('div.row', { style: { gap: '10px' } },
            a.pinned ? el('span.badge.badge-ink', { text: '📌 Pinned' }) : null,
            el('span.small.muted', { text: date(a.created_at) })
          )
        ),
        a.body ? el('p.muted', { style: { margin: '9px 0 0', whiteSpace: 'pre-wrap' }, text: a.body }) : null,
        a.author ? el('div.byline', {}, avatar(a.author_role === 'officer' ? a.author_id : null, a.author, 'div.avatar.avatar-xs'), el('span.tiny.faint', { text: `Posted by ${a.author}` })) : null
      )))
      : emptyState('📌', 'No announcements yet', 'The placement cell posts training schedules and drive notices here.')
  );
}

/** Today, this week, and everything before that. */
function byDay(list) {
  const midnight = new Date().setHours(0, 0, 0, 0);
  const groups = [['Today', midnight], ['This week', midnight - 6 * 86400000], ['Earlier', -Infinity]];
  const out = groups.map(([label]) => [label, []]);
  list.forEach(n => {
    const at = new Date(String(n.created_at).replace(' ', 'T')).getTime();
    const i = groups.findIndex(([, from]) => at >= from);
    out[i < 0 ? 2 : i][1].push(n);
  });
  return out.filter(([, items]) => items.length);
}

export async function notificationsView() {
  const { notifications } = await api.get('/notifications');

  const markAll = el('button.btn.btn-sm', {
    text: 'Mark all as read',
    onclick: async () => {
      await api.post('/notifications/read-all', {});
      await refreshUnread();
      navigate('/notifications');
      toast('All caught up.');
    }
  });

  return el('div.page', {},
    pageHead({
      title: 'Notifications',
      lede: 'Updates on your applications, drives and account. Select one to open it.',
      actions: notifications.some(n => !n.is_read) ? [markAll] : []
    }),
    notifications.length
      ? el('div.card', {}, byDay(notifications).map(([day, list]) => el('div', {}, el('h2.note-day', { text: day }), el('div.link-list.note-list', {}, list.map(n => el(`button.link-row.note-row${n.is_read ? '' : '.unread'}`, {
        type: 'button',
        onclick: async (e) => {
          const row = e.currentTarget;
          if (!n.is_read) {
            await api.patch(`/notifications/${n.id}/read`, {});
            n.is_read = 1;
            row.classList.remove('unread');
          }
          // Recruiter messages have no page of their own, so show them in full.
          if (n.link && n.link !== '#/notifications') location.hash = n.link.replace('#', '');
          else modal({ title: n.title, body: el('p', { style: { margin: 0, whiteSpace: 'pre-wrap' }, text: readableTimes(n.body) }) });
        }
      },
        el('span.link-ico', {}, icon(noteIcon(n))),
        el('span.link-main', {},
          el('span.link-title', { text: n.title }),
          n.body ? el('span.link-sub', { text: readableTimes(n.body) }) : null,
          el('span.note-when', { text: relative(n.created_at) })
        ),
        el('span.note-dot', { title: 'Unread' })
      ))))))
      : emptyState('🔔', 'Nothing here yet', 'Updates on your applications and new drives will land here.')
  );
}
