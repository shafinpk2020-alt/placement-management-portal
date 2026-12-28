import { api } from '../api.js';
import {
  el, field, input, select, textarea, readForm, toast, modal, confirmAction, stat, statusBadge, emptyState,
  date, relative, ctcRange, loading, icon, pageHead, sectionHead, sectionTitle, linkRow, words, noteIcon
} from '../ui.js';
import { avatar, person } from '../photo.js';
import { companyLine, companyLogo } from '../company.js';
import { openCompanyMedia } from '../components/company_media.js';
import { kpi } from '../charts.js';
import { academyStaffCard } from './academy_common.js';
import {
  loadInsights, insightsUnavailable, dataNote, successCard, trendCard, departmentCard, companyCard, salaryCard, funnelCard,
  statusCard, skillsCard, academicCard, categoryCard, yearCard, progressCard, activityCard, timeline, lpa
} from './insights.js';
import { conversionCard, ratesCard, comparisonCards, openReports, mayReport } from './placement_reports.js';
import { navigate } from '../router.js';
import { criteriaList } from './components.js';
import { pagedList } from '../components/paged_list.js';
import { ticketStatusBadge, ticketPriorityBadge } from './helpdesk.js';

/* ==========================================================================
   Placement cell dashboard
   ========================================================================== */
export async function adminDashboard() {
  const [s, d, pending, hdRes, inbox, academy] = await Promise.all([
    api.get('/admin/stats'),
    loadInsights('placement'),
    api.get('/admin/drives?status=pending'),
    api.get('/helpdesk/manage/tickets?page=1&page_size=10').catch(() => null),
    api.get('/notifications').catch(() => ({ notifications: [] })),
    api.get('/academy/manage/overview').catch(() => null)
  ]);

  const waiting = [
    s.pending_drives ? `${s.pending_drives} drive${s.pending_drives === 1 ? '' : 's'}` : null,
    s.pending_recruiters ? `${s.pending_recruiters} recruiter account${s.pending_recruiters === 1 ? '' : 's'}` : null
  ].filter(Boolean);
  const hd = hdRes?.stats || {};

  return el('div.page', {},
    pageHead({
      title: 'Placement overview',
      lede: 'How the season is going: students, drives, applications and offers.',
      hero: true,
      actions: [
        el('a.btn', { href: '#/admin/analytics', text: 'Full analytics' }),
        el('button.btn.btn-primary', {
          text: 'Export placement report ↓',
          onclick: () => api.download('/admin/report.csv').catch(e => toast(e.message, 'error'))
        })
      ]
    }),

    waiting.length ? el('div.task', { style: { marginBottom: '18px' } },
      el('span.link-ico', {}, icon('clock')),
      el('div.task-body', {},
        el('b', { text: `${waiting.join(' and ')} waiting for your approval` }),
        el('div.small.muted', { text: 'Students and recruiters cannot continue until these are reviewed.' })
      ),
      s.pending_drives ? el('a.btn.btn-sm', { href: '#/admin/drives', text: 'Review drives' }) : null,
      s.pending_recruiters ? el('a.btn.btn-sm', { href: '#/admin/users?role=recruiter&status=pending', text: 'Review recruiters' }) : null
    ) : null,

    el('div.kpis.six', {},
      kpi({ glyph: 'cap', label: 'Total students', value: s.students, detail: 'Registered and active', href: '#/admin/users?role=student' }),
      kpi({ glyph: 'building', label: 'Companies', value: d ? d.kpis.companies : s.recruiters, detail: `${s.recruiters} recruiter${s.recruiters === 1 ? '' : 's'} active`, tone: 'violet', href: '#/admin/users?role=recruiter' }),
      kpi({ glyph: 'target', label: 'Open drives', value: s.open_drives, detail: s.pending_drives ? `${s.pending_drives} awaiting approval` : 'Accepting applications', href: '#/drives' }),
      kpi({ glyph: 'send', label: 'Applications', value: s.applications, detail: s.students ? `${(s.applications / s.students).toFixed(1)} per student` : 'None yet', tone: 'violet', href: '#/admin/analytics' }),
      kpi({ glyph: 'award', label: 'Offers made', value: s.offers, detail: s.offers_pending === undefined ? 'Pending and accepted' : `${s.offers_pending} waiting for a reply`, tone: 'amber', href: '#/admin/analytics' }),
      kpi({ glyph: 'user-check', label: 'Students placed', value: s.placed, detail: `${s.placement_rate}% of students`, tone: 'teal', bar: s.placement_rate, href: '#/admin/analytics' })
    ),

    d ? el('div.dash', {},
      successCard(d, 4),
      trendCard(d, 8),
      departmentCard(d, { span: 7, limit: 8, action: el('a', { href: '#/admin/analytics', text: 'See all' }) }),
      funnelCard(d, { span: 5 }),
      salaryCard(d, { span: 6, figures: true }),
      companyCard(d, { span: 6, limit: 6 })
    ) : insightsUnavailable(),

    academy ? el('div.dash', { style: { marginTop: '16px' } }, academyStaffCard(academy)) : null,

    pending.drives.length ? el('section.section', {},
      sectionTitle('Waiting for approval', 'Nothing reaches students until you publish it.',
        el('a', { href: '#/admin/drives', text: 'Open the queue →' })),
      el('div.stack', {}, pending.drives.slice(0, 3).map(d => approvalCard(d, () => navigate('/admin/drives'))))
    ) : null,

    d ? el('section.section', {},
      sectionTitle('What is happening', 'Movement in the drives, and messages for you.'),
      el('div.dash', {},
        activityCard(d.activity.slice(0, 7), { span: 7, hrefOf: (x) => `#/drives/${x.drive_id}` }),
        el('div.card.span-5', {},
          sectionHead('Recent notifications', {
            level: 'h3', hint: 'Addressed to your account',
            action: el('a', { href: '#/notifications', text: 'See all' })
          }),
          inbox.notifications.length
            ? timeline(inbox.notifications.slice(0, 6).map(n => ({
              glyph: noteIcon(n), tone: n.is_read ? 'grey' : 'blue', title: n.title, sub: n.body, at: n.created_at, href: n.link || '#/notifications'
            })))
            : el('p.small.muted', { text: 'No notifications yet.' })
        )
      )
    ) : null,

    el('section.section', {},
      sectionTitle('Management tools', 'Everything the placement cell runs, in one place.'),
      el('div.card', {},
        el('div.grid.grid-3', { style: { gap: '4px 28px' } },
          linkRow({ href: '#/admin/drives', glyph: 'check-circle', title: 'Drive approvals', sub: 'Review and publish drives' }),
          linkRow({ href: '#/admin/users', glyph: 'users', title: 'Accounts', sub: 'Students, recruiters and staff' }),
          linkRow({ href: '#/admin/announcements', glyph: 'megaphone', title: 'Announcements', sub: 'Post to the notice board' }),
          linkRow({ href: '#/admin/recommendations', glyph: 'sparkle', title: 'Job recommendations', sub: 'Monitor and tune matching' }),
          linkRow({ href: '#/admin/career-assessment', glyph: 'shield', title: 'Officer and module hub', sub: 'Officers, permissions, activity' }),
          linkRow({ href: '#/cms/career', glyph: 'compass', title: 'Career content', sub: 'Guides, links and roadmaps' }),
          linkRow({ href: '#/cms/assessments', glyph: 'clipboard', title: 'Assessments', sub: 'Build and schedule tests' })
        )
      )
    ),

    hdRes ? el('section.section', {},
      sectionTitle('AI help desk', 'Student questions and complaints.',
        el('div.row.wrap', { style: { gap: '8px' } },
          el('button.btn.btn-sm', {
            text: 'Export CSV',
            onclick: () => api.download('/helpdesk/manage/report.csv').catch(e => toast(e.message, 'error'))
          }),
          el('button.btn.btn-sm', {
            text: 'Export PDF',
            onclick: () => api.download('/helpdesk/manage/report.pdf').catch(e => toast(e.message, 'error'))
          }),
          el('a.btn.btn-sm.btn-primary', { href: '#/helpdesk-manage', text: 'Manage all tickets' })
        )),
      el('div.stat-strip', { style: { marginBottom: '12px' } },
        stat('Unresolved', String(hd.unresolved || 0)),
        stat('Urgent or high, open', String(hd.urgent_open || 0), null, hd.urgent_open ? 'clay' : null),
        stat('Unassigned', String(hd.unassigned || 0)),
        stat('Resolved and closed', String(hd.resolved_total || 0))
      ),
      (hdRes.tickets || []).length
        ? el('div.card', {}, el('div.link-list', {}, hdRes.tickets.slice(0, 4).map(t => linkRow({
          href: `#/helpdesk/${t.id}`, glyph: 'ticket', title: t.subject,
          sub: `${t.ticket_code} · ${t.student_name} (${t.department || 'Student'})`,
          value: el('span.row', { style: { gap: '6px' } }, ticketPriorityBadge(t.priority), ticketStatusBadge(t.status))
        }))))
        : el('div.card', {}, el('p.small.muted', { text: 'No support tickets submitted yet.' }))
    ) : null
  );
}

/* ==========================================================================
   Drive approvals
   ========================================================================== */
function approvalCard(d, after) {
  return el('div.card', {},
    el('div.row.wrap.between', {},
      el('div.row-top', {},
        companyLogo(d.company_name, d.company_logo),
        el('div', { style: { minWidth: 0 } },
          el('h3', { text: d.title }),
          el('div.small.muted', { text: `${d.company_name} · ${d.location || 'Location not stated'} · ${ctcRange(d)}` })
        )
      ),
      statusBadge(d.status)
    ),
    d.description ? el('p.small.muted', { style: { margin: '10px 0 0' }, text: d.description.slice(0, 240) }) : null,
    el('div.row.wrap', { style: { marginTop: '12px', gap: '18px' } },
      el('span.tiny.muted', { text: `Min CGPA ${Number(d.min_cgpa || 0).toFixed(2)}` }),
      el('span.tiny.muted', { text: Number(d.max_backlogs) >= 99 ? 'Any backlogs' : `Up to ${d.max_backlogs} backlogs` }),
      el('span.tiny.muted', { text: d.allowed_departments ? d.allowed_departments.split(',').join(', ') : 'All departments' }),
      el('span.tiny.muted', { text: `Closes ${date(d.apply_deadline)}` })
    ),
    d.status === 'pending' ? el('div.row', { style: { marginTop: '14px' } },
      el('button.btn.btn-primary.btn-sm', {
        text: 'Approve and publish',
        onclick: async () => {
          try {
            const r = await api.patch(`/admin/drives/${d.id}/approve`, {});
            toast(`${r.message} ${r.notified} students notified.`);
            after?.();
          } catch (e) { toast(e.message, 'error'); }
        }
      }),
      el('button.btn.btn-danger.btn-sm', {
        text: 'Send back',
        onclick: () => {
          const reason = textarea('reason', { placeholder: 'What needs to change before this can go live?' });
          modal({
            title: 'Send this drive back',
            body: el('div', {}, field('Reason', reason)),
            actions: [
              { label: 'Cancel' },
              {
                label: 'Send back', variant: 'danger',
                onClick: async () => {
                  try {
                    await api.patch(`/admin/drives/${d.id}/reject`, { reason: reason.value.trim() || undefined });
                    toast('Sent back to the recruiter.');
                    after?.();
                  } catch (e) { toast(e.message, 'error'); return false; }
                }
              }
            ]
          });
        }
      }),
      el('button.btn.btn-sm.btn-ghost', {
        text: 'View full criteria',
        onclick: () => modal({ title: d.title, body: criteriaList(d), actions: [{ label: 'Close' }] })
      })
    ) : null
  );
}

export async function adminDrives({ query }) {
  const list = el('div');
  const filter = select('status', [
    ['pending', 'Awaiting approval'], ['open', 'Live'], ['closed', 'Closed'],
    ['draft', 'Drafts'], ['rejected', 'Sent back'], ['all', 'Everything']
  ], query.status || 'pending');

  const pages = pagedList(list, {
    address: () => `/admin/drives?status=${filter.value}`, rows: 'drives',
    draw: (drives) => el('div.stack', {}, drives.map(d => approvalCard(d, pages.refresh))),
    empty: () => emptyState('check-circle', 'Nothing in this queue', 'Drives appear here as recruiters submit them.')
  });
  const { load } = pages;

  filter.addEventListener('change', load);
  load();

  return el('div.page', {},
    pageHead({ title: 'Drive approvals', lede: 'Check each drive before it goes live. Nothing reaches students until it clears this queue.' }),
    el('div.filters', { style: { marginBottom: '16px' } }, filter),
    list
  );
}

/* ==========================================================================
   User management
   ========================================================================== */
export async function adminUsers({ query }) {
  const list = el('div');
  const q = input('q', { type: 'search', placeholder: 'Search name, email or roll number…', 'aria-label': 'Search accounts' });
  const role = select('role', [['', 'All roles'], ['student', 'Students'], ['recruiter', 'Recruiters'], ['officer', 'Career and assessment officers'], ['admin', 'Placement cell']], query.role || '');
  const st = select('status', [['', 'Any status'], ['active', 'Active'], ['pending', 'Pending'], ['suspended', 'Suspended']], query.status || '');

  async function setStatus(u, status) {
    // Another admin: confirm with your own password first (BUG-036).
    if (u.role === 'admin' && status !== 'active') {
      const pw = input('confirm_password', { type: 'password', autocomplete: 'current-password' });
      const err = el('div.notice.notice-error.hidden');
      modal({
        title: `Suspend ${u.name}?`,
        body: el('div.stack', {},
          el('p.small', { style: { margin: 0 }, text: `${u.name} is a placement cell admin. They will be signed out everywhere and cannot sign in until an admin reactivates the account.` }),
          err,
          field('Your password', pw)),
        actions: [
          { label: 'Cancel' },
          { label: 'Suspend admin', variant: 'danger', keepOpen: true, onClick: async (close) => {
            try {
              const r = await api.patch(`/admin/users/${u.id}/status`, { status, confirm_password: pw.value });
              close(); toast(r.message); refresh();
            } catch (e) { err.textContent = e.message; err.classList.remove('hidden'); }
          } }
        ]
      });
      return;
    }
    try {
      const r = await api.patch(`/admin/users/${u.id}/status`, { status });
      toast(r.message);
      refresh();
    } catch (e) { toast(e.message, 'error'); }
  }

  const pages = pagedList(list, {
    address: () => {
      const p = new URLSearchParams();
      if (q.value.trim()) p.set('q', q.value.trim());
      if (role.value) p.set('role', role.value);
      if (st.value) p.set('status', st.value);
      return `/admin/users?${p}`;
    },
    rows: 'users',
    sorts: { Name: 'name', Role: 'role', Details: 'details', Status: 'status', Joined: 'joined' },
    empty: () => emptyState('🔍', 'No accounts match', 'Try a different filter.'),
    draw: (users, _, table) => el('div.table-wrap', {}, el('table', table,
      el('thead', {}, el('tr', {},
        ['Name', 'Role', 'Details', 'Status', 'Joined', ''].map(h => el('th', { text: h })))),
      el('tbody', {}, users.map(u => el('tr', {},
        el('td', {}, person(u.role === 'admin' ? null : u.id, u.name,
          el('div.name', { text: u.name }),
          el('div.tiny.muted', { text: u.email }))),
        el('td', {}, el('span', {}, el('span.badge', { text: { admin: 'Placement cell', officer: 'Officer', student: 'Student', recruiter: 'Recruiter' }[u.role] || u.role }), u.is_demo ? [' ', el('span.badge.badge-ochre', { text: 'Demo', title: 'A demonstration record, not a real person' })] : null)),
        el('td', { class: 'small muted' },
          u.role === 'student'
            ? `${u.roll_no || '—'} · ${u.department || 'Department not set'}${u.placed ? ` · placed at ${u.placed_company}` : ''}`
            : u.company_id ? companyLine(u.company_name, u.company_logo, el('div', { text: u.company_name }),
              el('button.text-btn', {
                type: 'button', 'aria-label': `Logo and cover image of ${u.company_name}`, text: 'Logo and cover',
                onclick: () => openCompanyMedia(u.company_id, u.company_name, refresh)
              })) : '—'),
        el('td', {}, statusBadge(u.status)),
        el('td', { class: 'small muted nowrap', text: date(u.created_at) }),
        el('td', { class: 'right nowrap' },
          u.status === 'pending'
            ? el('button.btn.btn-sm.btn-primary', { text: 'Approve', onclick: () => setStatus(u, 'active') })
            : u.status === 'active'
              ? el('button.btn.btn-sm', {
                text: 'Suspend',
                // An admin gets one dialog that also asks for your password.
                onclick: () => u.role === 'admin' ? setStatus(u, 'suspended') : confirmAction({
                  title: `Suspend ${u.name}?`,
                  message: 'They will be signed out and cannot sign in again until reinstated.',
                  confirmLabel: 'Suspend', variant: 'danger',
                  onConfirm: () => setStatus(u, 'suspended')
                })
              })
              : el('button.btn.btn-sm', { text: 'Reinstate', onclick: () => setStatus(u, 'active') })
        )
      )))
    ))
  });
  const load = () => pages.load();
  const refresh = () => pages.refresh();

  let timer;
  q.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(load, 280); });
  [role, st].forEach(n => n.addEventListener('change', load));
  load();

  const addUser = el('button.btn.btn-primary', {
    text: '+ Add account',
    onclick: () => {
      const form = el('div', {},
        field('Role', select('role', [['admin', 'Placement cell staff'], ['officer', 'Career and assessment officer'], ['student', 'Student'], ['recruiter', 'Recruiter']], 'admin')),
        field('Full name', input('name')),
        field('Email', input('email', { type: 'email' })),
        field('Temporary password', input('password', { type: 'password' }), 'At least 8 characters, with a letter and a number. Ask them to change it after first sign-in.')
      );
      modal({
        title: 'Add an account',
        body: form,
        actions: [
          { label: 'Cancel' },
          {
            label: 'Create account', variant: 'primary',
            onClick: async () => {
              try {
                await api.post('/admin/users', readForm(form));
                toast('Account created.');
                load();
              } catch (e) { toast(e.message, 'error'); return false; }
            }
          }
        ]
      });
    }
  });

  return el('div.page', {},
    pageHead({
      title: 'Accounts',
      lede: 'Approve recruiters, add staff, and suspend or reinstate access for anyone on the portal.',
      actions: [addUser]
    }),
    el('div.filters', { style: { marginBottom: '16px' } }, q, role, st),
    list
  );
}

/* ==========================================================================
   Analytics
   ========================================================================== */
export async function adminAnalytics({ query = {} } = {}) {
  const filters = { academic_year: query.academic_year || '', from: query.from || '', to: query.to || '', job: query.job || '', year: query.year || '', department: query.department || '', company: query.company || '', status: query.status || '', records: ['real', 'demo'].includes(query.records) ? query.records : '' };
  let first = await loadInsights(`placement${toQuery(filters)}`);
  if (!first && toQuery(filters)) { // an address with a filter the portal does not know: show everything instead
    Object.keys(filters).forEach(k => { filters[k] = ''; });
    first = await loadInsights('placement');
  }
  const modern = Boolean(first?.conversion); // false until a server started before this page was updated is restarted

  const head = pageHead({
    title: 'Placement analytics',
    lede: 'The numbers behind the season, ready for the NAAC and NIRF returns. Every chart is counted live from the portal’s records.',
    actions: [el(`button.btn${modern ? '' : '.btn-primary'}`, {
      text: 'Export placement report ↓',
      onclick: () => api.download('/admin/report.csv').catch(e => toast(e.message, 'error'))
    }), modern && mayReport() ? el('button.btn.btn-primary', { type: 'button', text: 'PDF and Excel reports', onclick: () => openReports(first.options, filters) }) : null].filter(Boolean)
  });
  if (!first) return el('div.page', {}, head, insightsUnavailable());

  const { options } = first;
  const jobList = () => options.jobs.filter(j => !filters.company || j.company === options.companies.find(c => String(c.id) === String(filters.company))?.name)
    .map(j => [j.id, `${j.title}, ${j.company}`]);
  const controls = {
    ...(modern ? { academic_year: select('academic_year', [['', 'All academic years'], ...options.academic_years.map(y => [y, `Year ${y}`])], filters.academic_year, { 'aria-label': 'Academic year' }) } : {}),
    year: select('year', [['', 'All batches'], ...options.years.map(y => [y, `Batch ${y}`])], filters.year, { 'aria-label': 'Graduating batch' }),
    department: select('department', [['', 'All departments'], ...options.departments], filters.department, { 'aria-label': 'Department' }),
    company: select('company', [['', 'All companies'], ...options.companies.map(c => [c.id, c.name])], filters.company, { 'aria-label': 'Company' }),
    status: select('status', [['', 'Any placement status'], ['placed', 'Placed'], ['not_placed', 'Not placed yet']], filters.status, { 'aria-label': 'Placement status' }),
    ...(first.data_quality ? { records: select('records', [['', 'All records'], ['real', 'Real records only'], ['demo', 'Demonstration only']], filters.records, { 'aria-label': 'Records' }) } : {}),
    ...(modern ? {
      job: select('job', [['', 'All jobs'], ...jobList()], filters.job, { 'aria-label': 'Job' }),
      from: input('from', { type: 'date', value: filters.from, 'aria-label': 'From date' }),
      to: input('to', { type: 'date', value: filters.to, 'aria-label': 'To date' })
    } : {})
  };
  const inBar = ([k, node]) => (k === 'from' || k === 'to' ? el('label.filter-date', {}, k === 'from' ? 'From' : 'To', node) : node);
  const reset = el('button.btn.btn-ghost', { type: 'button', text: '↺ Reset', onclick: () => apply(Object.fromEntries(Object.keys(filters).map(k => [k, '']))) });
  const note = el('p.filter-note', { role: 'status' });
  const board = el('div');
  let latest = 0;
  /** The comparison for these filters. It works on academic years, so chosen dates and placement status do not apply. */
  const compare = () => (modern ? loadInsights(`compare${toQuery({ ...filters, from: '', to: '', status: '' })}`) : null);
  let years = await compare();

  function draw(d) {
    const on = Object.values(filters).some(Boolean);
    if (controls.job) controls.job.replaceChildren(...[['', 'All jobs'], ...jobList()].map(([v, text]) => el('option', { value: v, text })));
    Object.entries(controls).forEach(([k, node]) => { node.value = filters[k]; node.classList.toggle('on', Boolean(filters[k])); });
    reset.classList.toggle('hidden', !on);
    note.classList.toggle('hidden', !on);
    const k = d.kpis;
    note.textContent = k.students
      ? `Showing ${k.students} student${k.students === 1 ? '' : 's'} and ${k.applications} application${k.applications === 1 ? '' : 's'}.${filters.company ? ' With a company chosen, only its applicants are counted, and “placed” means placed there.' : ''}${d.undated_placed ? ` ${d.undated_placed} placed student${d.undated_placed === 1 ? ' has' : 's have'} no hiring date, so they are not counted as placed in this period.` : ''}`
      : 'No student matches this combination. Change or reset the filters.';
    const pick = (key) => (value) => apply({ [key]: String(value) });
    const sal = d.salary;

    board.replaceChildren(...[
      dataNote(d),
      el('div.kpis', {},
        kpi({ glyph: 'user-check', label: 'Placement rate', value: `${k.rate}%`, detail: `${k.placed} of ${k.students} students`, tone: 'teal', bar: k.rate, show: 'Placement success rate' }),
        kpi({ glyph: 'trend', label: 'Highest salary', value: sal.count ? lpa(sal.highest) : '—', detail: 'Best package on record', tone: 'green', show: 'Salary distribution' }),
        kpi({ glyph: 'salary', label: 'Average salary', value: sal.count ? lpa(sal.average) : '—', detail: sal.count ? `Median ${lpa(sal.median)}` : 'No packages recorded', show: 'Salary distribution' }),
        kpi({ glyph: 'layers', label: 'Lowest salary', value: sal.count ? lpa(sal.lowest) : '—', detail: sal.count ? `Across ${sal.count} package${sal.count === 1 ? '' : 's'}` : 'No packages recorded', tone: 'amber', show: 'Salary distribution' }),
        kpi({ glyph: 'send', label: 'Applications', value: k.applications, detail: `From ${k.applicants} student${k.applicants === 1 ? '' : 's'}`, tone: 'violet', show: 'Applications by status' })
      ),
      el('div.dash', {},
        successCard(d, 4),
        trendCard(d, 8),
        departmentCard(d, { span: 7, onSelect: pick('department') }),
        el('div.stack.span-5', { style: { gap: '16px' } }, funnelCard(d), statusCard(d)),
        ...(d.conversion ? [conversionCard(d, 7), ratesCard(d, 5)] : []),
        ...(years ? comparisonCards(years, { datesIgnored: Boolean(filters.from || filters.to || filters.status) }) : []),
        companyCard(d, { span: 6, onSelect: pick('company') }),
        salaryCard(d, { span: 6 }),
        yearCard(d, 5),
        academicCard(d, 7),
        skillsCard(d, 6),
        categoryCard(d, 6),
        progressCard(d.drives, { span: 6, hrefOf: (r) => `#/drives/${r.id}` }),
        activityCard(d.activity.slice(0, 7), { span: 6, hrefOf: (x) => `#/drives/${x.drive_id}` })
      )
    ].filter(Boolean));
  }

  async function apply(change) {
    const before = { ...filters };
    Object.assign(filters, change);
    if (change.academic_year) filters.from = filters.to = '';
    if (change.from || change.to) filters.academic_year = '';
    if (modern && change.company !== undefined && filters.job && !jobList().some(([id]) => String(id) === filters.job)) filters.job = '';
    const my = ++latest;
    board.classList.add('busy');
    try {
      const [d, c] = await Promise.all([api.get(`/insights/placement${toQuery(filters)}`), compare()]);
      if (my !== latest) return;
      years = c;
      // Keep the address in step, so a filtered view can be reloaded or shared.
      history.replaceState(null, '', `#/admin/analytics${toQuery(filters)}`);
      draw(d);
    } catch (e) {
      if (my === latest) { // go back to the filters the charts still show
        Object.assign(filters, before);
        Object.entries(controls).forEach(([k, node]) => { node.value = filters[k]; });
      }
      toast(e.message, 'error');
    } finally {
      if (my === latest) board.classList.remove('busy');
    }
  }
  Object.entries(controls).forEach(([k, node]) => node.addEventListener('change', () => apply({ [k]: node.value })));
  draw(first);

  return el('div.page', {}, head,
    el('div.filter-bar', { role: 'search', 'aria-label': 'Filter the charts' },
      el('span.filter-title', {}, icon('filter'), 'Filter'), ...Object.entries(controls).map(inBar), reset),
    note, board
  );
}

function toQuery(filters) {
  const q = new URLSearchParams(Object.entries(filters).filter(([, v]) => v)).toString();
  return q ? `?${q}` : '';
}

/* ==========================================================================
   Post an announcement
   ========================================================================== */
export async function adminAnnouncements() {
  const { announcements } = await api.get('/announcements');
  const form = el('div.card', {},
    el('h2', { style: { marginBottom: '14px' }, text: 'Post an announcement' }),
    field('Title', input('title', { placeholder: 'Pre-placement training starts Monday' })),
    field('Details', textarea('body', { placeholder: 'Where, when, and what students need to bring.' })),
    el('label.check', { style: { marginBottom: '12px' } },
      el('input', { type: 'checkbox', name: 'pinned' }), el('span', { text: 'Pin to the top' })),
    el('label.check', { style: { marginBottom: '14px' } },
      el('input', { type: 'checkbox', name: 'notify_students', checked: true }), el('span', { text: 'Send a notification to every student' })),
    el('button.btn.btn-primary', {
      text: 'Post announcement',
      onclick: async () => {
        const body = readForm(form);
        if (!body.title?.trim()) return toast('Give the announcement a title.', 'error');
        try {
          await api.post('/announcements', body);
          toast('Announcement posted.');
          navigate('/admin/announcements');
        } catch (e) { toast(e.message, 'error'); }
      }
    })
  );

  return el('div.page', {},
    pageHead({ title: 'Post announcements', lede: 'Publish training schedules and drive notices to the student notice board.' }),
    el('div.grid.grid-side', {},
      el('div.stack', {}, announcements.map(a => el('div.card', {},
        el('div.row.between', {},
          el('div.row.wrap', { style: { gap: '4px 10px' } }, el('h3', { text: a.title }), a.pinned ? el('span.badge.badge-ink', { text: '📌 Pinned' }) : null),
          el('button.btn.btn-sm.btn-ghost', {
            text: 'Remove',
            onclick: () => confirmAction({
              title: 'Remove this announcement?',
              message: 'It disappears from every student\u2019s notice board.',
              confirmLabel: 'Remove', variant: 'danger',
              onConfirm: async () => {
                await api.del(`/announcements/${a.id}`);
                toast('Removed.');
                navigate('/admin/announcements');
              }
            })
          })
        ),
        a.body ? el('p.small.muted', { style: { margin: '8px 0 0', whiteSpace: 'pre-wrap' }, text: a.body }) : null,
        el('div.byline', {}, avatar(a.author_role === 'officer' ? a.author_id : null, a.author || 'Placement cell', 'div.avatar.avatar-xs'), el('span.tiny.faint', { text: `${a.author || 'Placement cell'} · ${date(a.created_at)}` }))
      ))),
      form
    )
  );
}

/* ==========================================================================
   Career & Assessment Management (Admin Console)
   ========================================================================== */
const PERM_LABELS = {
  manage_career_resources: 'Career Resources',
  manage_learning_links: 'Learning Links',
  manage_interview_guides: 'Interview Guides',
  manage_roadmaps: 'Career Roadmaps',
  manage_assessments: 'Assessments & Categories',
  manage_question_bank: 'Question Bank',
  view_reports: 'Assessment Reports',
  manage_announcements: 'Career Announcements',
  manage_coding_challenges: 'Coding Challenges & Questions',
  manage_coding_competitions: 'Coding Competitions & Results',
  manage_project_verification: 'Project Verification Workflow',
  manage_student_visibility: 'Recruiter Visibility Governance',
  manage_recommendations: 'Smart Job Recommendations',
  manage_mock_interviews: 'AI Mock Interview System',
  manage_helpdesk: 'AI Help Desk Support',
  manage_academy_courses: 'Skill Academy: Courses',
  manage_academy_content: 'Skill Academy: Modules, Lessons & Assignments',
  manage_academy_quizzes: 'Skill Academy: Module Quizzes',
  manage_academy_exams: 'Skill Academy: Final Examinations',
  manage_academy_enrollments: 'Skill Academy: Student Enrolment',
  evaluate_academy_assignments: 'Skill Academy: Assignment & Project Evaluation',
  approve_academy_certificates: 'Skill Academy: Certificate Approval',
  view_academy_reports: 'Skill Academy: Reports & Analytics',
  manage_soft_skills: 'Soft Skills: Courses, Resources & Questions',
  assign_soft_skills: 'Soft Skills: Training Assignment',
  view_soft_skills_reports: 'Soft Skills: Student Progress & Reports',
  manage_events: 'Events Center: Create & Manage Events',
  issue_event_certificates: 'Events Center: Certificates',
  view_event_analytics: 'Events Center: Analytics',
  view_placement_reports: 'Placement Reports: PDF & Excel (names and packages)',
  manage_community: 'MESKC Connect: Community Moderation'
};

export async function adminCareerAssessmentView() {
  const [stats, officersRes] = await Promise.all([
    api.get('/admin/career-assessment-stats'),
    api.get('/admin/officers')
  ]);

  const officersHost = el('div');
  const logsHost = el('div');

  const logs = pagedList(logsHost, {
    address: () => '/admin/officer-activities?limit=30', rows: 'activities',
    sorts: { Actor: 'actor', Action: 'action', Summary: 'summary', When: 'when' },
    empty: () => emptyState('📜', 'No activity logs yet', 'Officer and admin actions appear here automatically.'),
    draw: (activities, _, table) => el('div.table-wrap', { style: { border: 0 } }, el('table', table,
      el('thead', {}, el('tr', {}, ['Actor', 'Action', 'Summary', 'When'].map(h => el('th', { text: h })))),
      el('tbody', {}, activities.map(l => el('tr', {},
        el('td', {}, el('div.name', { text: l.actor_name || 'System' }), el('div.tiny.muted', { text: l.actor_role })),
        el('td', {}, el('span.badge', { text: words(l.action) })),
        el('td.small', { text: l.summary }),
        el('td.tiny.muted.nowrap', { text: relative(l.created_at) })
      )))
    ))
  });

  async function reloadOfficersAndLogs() {
    const oRes = await api.get('/admin/officers');
    renderOfficers(oRes.officers);
    logs.load();
  }

  function openOfficerModal(existing) {
    const o = existing || {};
    const nameBox = input('name', { value: o.name || '', placeholder: 'Dr. Fathima Rahman' });
    const emailBox = input('email', { type: 'email', value: o.email || '', placeholder: 'cao2@meskc.ac.in' });
    const phoneBox = input('phone', { type: 'tel', value: o.phone || '' });
    const empBox = input('employee_id', { value: o.employee_id || '', placeholder: 'MESKC-CAO-02' });
    const desigBox = input('designation', { value: o.designation || 'Career & Assessment Officer' });
    const deptBox = input('department', { value: o.department || 'Training & Placement Cell' });
    const bioBox = textarea('bio', { value: o.bio || '' });
    const pwBox = input('password', { type: 'password', placeholder: 'Minimum 8 characters' });

    const perms = { ...(o.permissions || {}) };
    if (!existing) Object.keys(PERM_LABELS).forEach(k => { perms[k] = k !== 'view_placement_reports'; });
    const permGrid = el('div.checks', {}, Object.entries(PERM_LABELS).map(([k, lbl]) => {
      const cb = el('input', { type: 'checkbox', checked: !!perms[k], onchange: () => { perms[k] = cb.checked; } });
      return el('label.check', {}, cb, el('span', { text: lbl }));
    }));

    modal({
      title: existing ? `Edit officer: ${o.name}` : 'Add a career and assessment officer',
      width: '660px',
      body: el('div', {},
        el('div.form-grid', {},
          field('Full name *', nameBox),
          field('Email *', emailBox),
          field('Phone', phoneBox),
          field('Employee ID', empBox),
          field('Designation', desigBox),
          field('Department', deptBox),
          !existing ? el('div.full', {}, field('Initial password *', pwBox, 'At least 8 characters, with a letter and a number.')) : null
        ),
        field('Bio / responsibilities', bioBox),
        field('Module permissions', permGrid)
      ),
      actions: [
        { label: 'Cancel' },
        {
          label: existing ? 'Save changes' : 'Create officer',
          variant: 'primary',
          onClick: async () => {
            const payload = {
              name: nameBox.value.trim(),
              email: emailBox.value.trim(),
              phone: phoneBox.value.trim() || null,
              employee_id: empBox.value.trim() || null,
              designation: desigBox.value.trim(),
              department: deptBox.value.trim(),
              bio: bioBox.value.trim(),
              permissions: perms
            };
            if (!existing) payload.password = pwBox.value;
            try {
              const res = existing
                ? await api.put(`/admin/officers/${existing.id}`, payload)
                : await api.post('/admin/officers', payload);
              toast(res.message);
              reloadOfficersAndLogs();
            } catch (e) { toast(e.message, 'error'); return false; }
          }
        }
      ]
    });
  }

  function openResetPasswordModal(o) {
    const pw = input('password', { type: 'password', placeholder: 'Enter new password (min 8 chars)' });
    modal({
      title: `Reset password: ${o.name}`,
      body: el('div', {}, field('New password', pw)),
      actions: [
        { label: 'Cancel' },
        {
          label: 'Reset password', variant: 'primary',
          onClick: async () => {
            try {
              const r = await api.post(`/admin/officers/${o.id}/reset-password`, { password: pw.value });
              toast(r.message);
              reloadOfficersAndLogs();
            } catch (e) { toast(e.message, 'error'); return false; }
          }
        }
      ]
    });
  }

  function renderOfficers(officers) {
    officersHost.replaceChildren(
      officers.length
        ? el('div.table-wrap', { style: { border: 0 } }, el('table', {},
          el('thead', {}, el('tr', {}, ['Officer', 'Employee ID', 'Status', 'Last sign-in', 'Actions'].map(h => el('th', { text: h })))),
          el('tbody', {}, officers.map(o => el('tr', {},
            el('td', {}, person(o.id, o.name,
              el('div.name', { text: o.name }),
              el('div.tiny.muted', { text: `${o.email} · ${o.designation || 'Officer'}` })
            )),
            el('td.mono.small', { text: o.employee_id || '—' }),
            el('td', {}, o.is_active
              ? el('span.badge.badge-green', { text: 'Active' })
              : el('span.badge.badge-clay', { text: 'Deactivated' })),
            el('td.tiny.muted.nowrap', { text: o.last_login_at ? relative(o.last_login_at) : 'Never' }),
            el('td.right.nowrap', {},
              el('div.row', { style: { justifyContent: 'flex-end', gap: '6px' } },
                el('button.btn.btn-sm', { text: 'Edit', onclick: () => openOfficerModal(o) }),
                el('button.btn.btn-sm', {
                  text: o.is_active ? 'Deactivate' : 'Activate',
                  onclick: () => {
                    const save = async () => {
                      const r = await api.patch(`/admin/officers/${o.id}/status`, { is_active: !o.is_active });
                      toast(r.message);
                      reloadOfficersAndLogs();
                    };
                    if (!o.is_active) return save();
                    confirmAction({
                      title: `Deactivate ${o.name}?`,
                      message: 'They cannot sign in until you activate the account again. Their work stays in place.',
                      confirmLabel: 'Deactivate', variant: 'danger', onConfirm: save
                    });
                  }
                }),
                el('button.btn.btn-sm', { text: 'Reset password', onclick: () => openResetPasswordModal(o) }),
                el('button.btn.btn-sm.btn-danger', {
                  text: 'Delete',
                  onclick: () => confirmAction({
                    title: `Delete ${o.name}?`,
                    message: 'This permanently deletes the officer account.',
                    confirmLabel: 'Delete', variant: 'danger',
                    onConfirm: async () => {
                      await api.del(`/admin/officers/${o.id}`);
                      toast('Officer deleted.');
                      reloadOfficersAndLogs();
                    }
                  })
                })
              )
            )
          )))
        ))
        : emptyState('👤', 'No officers yet', 'Create an officer account to delegate career guidance and online assessments.')
    );
  }

  renderOfficers(officersRes.officers);
  logs.load();

  return el('div.page', {},
    pageHead({
      title: 'Officer and module hub',
      lede: 'Create and manage officers, follow their activity, and open any module to edit its content.',
      actions: [el('button.btn.btn-primary', { text: '+ Add officer', onclick: () => openOfficerModal(null) })]
    }),

    el('div.stat-strip', { style: { marginBottom: '12px' } },
      stat('Officers', String(stats.officers_total), `${stats.officers_active} active`),
      stat('Career materials', String(stats.career_resources_published + stats.learning_links_published), `${stats.resource_views} views · ${stats.link_clicks} link clicks`),
      stat('Resumes built', String(stats.resumes_built), `${stats.roadmaps_total} roadmaps · ${stats.interview_guides_total} guides`),
      stat('Assessments', String(stats.assessments_published), `${stats.questions_total} questions · ${stats.assessment_categories} categories`)
    ),
    el('div.stat-strip', { style: { marginBottom: '12px' } },
      stat('Test attempts', String(stats.total_attempts), 'Total evaluated'),
      stat('Average score', `${stats.avg_percentage}%`, 'Across all tests'),
      stat('Highest score', `${stats.highest_percentage}%`, 'Top student result'),
      stat('Pass rate', `${stats.pass_rate}%`, 'Students clearing the cut-off')
    ),
    el('div.stat-strip', {},
      stat('Coding questions', String(stats.coding_questions_total || 0), `${stats.coding_competitions_total || 0} competitions`),
      stat('Code submissions', String(stats.coding_submissions_total || 0), 'Evaluated in the sandbox'),
      stat('Student projects', String(stats.projects_total || 0), `${stats.projects_approved || 0} approved for recruiters`),
      stat('Pending verification', String(stats.projects_pending || 0), 'Projects in the review queue')
    ),

    el('section.section', { style: { marginBottom: '32px' } },
      sectionTitle('Modules', 'You have full access to everything officers manage.'),
      el('div.card', {},
        el('div.grid.grid-3', { style: { gap: '4px 28px' } },
          linkRow({ href: '#/cms/career?tab=resources', glyph: 'book', title: 'Career resources' }),
          linkRow({ href: '#/cms/career?tab=links', glyph: 'link', title: 'Learning links' }),
          linkRow({ href: '#/cms/career?tab=interviews', glyph: 'chat', title: 'Interview guides' }),
          linkRow({ href: '#/cms/career?tab=roadmaps', glyph: 'map', title: 'Career roadmaps' }),
          linkRow({ href: '#/cms/assessments', glyph: 'clipboard', title: 'Assessments and categories' }),
          linkRow({ href: '#/cms/questions', glyph: 'help', title: 'Question bank' }),
          linkRow({ href: '#/cms/reports', glyph: 'chart', title: 'Results and reports' }),
          linkRow({ href: '#/cms/coding', glyph: 'code', title: 'Coding challenges' }),
          linkRow({ href: '#/cms/projects', glyph: 'rocket', title: 'Project verification' }),
          linkRow({ href: '#/cms/visibility', glyph: 'lock', title: 'Recruiter visibility' }),
          linkRow({ href: '#/cms/mock-interviews', glyph: 'mic', title: 'AI mock interviews' }),
          linkRow({ href: '#/recruiter/talent', glyph: 'search', title: 'Talent explorer preview' }),
          linkRow({ href: '#/admin/recommendations', glyph: 'sparkle', title: 'Job recommendations' }),
          linkRow({ href: '#/helpdesk-manage', glyph: 'headset', title: 'AI help desk' })
        )
      )
    ),

    el('div.card', { style: { marginBottom: '22px' } },
      el('div.card-head', {},
        el('h2', { text: 'Career and assessment officers' }),
        el('button.btn.btn-sm.btn-primary', { text: '+ New officer', onclick: () => openOfficerModal(null) })
      ),
      officersHost
    ),

    el('div.card', {},
      el('div.card-head', {}, el('h2', { text: 'Recent officer and admin activity' })),
      logsHost
    )
  );
}
