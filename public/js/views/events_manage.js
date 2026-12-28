/* Career Development & Events Center for admins, officers and recruiters:
   overview, all events, approvals, sections, certificates and analytics. */
import { api } from '../api.js';
import { el, icon, field, input, select, textarea, toast, modal, confirmAction, emptyState, pageHead, sectionHead, sectionTitle, loading, date, dateTime, relative } from '../ui.js';
import { kpi, jumpTo, chartCard, donutChart, barChart, groupedColumns, lineChart, fillMonthRows } from '../charts.js';
import { state, is, canOpen } from '../store.js';
import { evBadge, span, plural, placeOf, subnav, stars, working, sections, EVENT_STATUS } from './events_common.js';
import { openCertificate } from './academy_common.js';
import { pagedList } from '../components/paged_list.js';

const fail = (e) => toast(e.message, 'error');
const rerender = () => window.dispatchEvent(new Event('hashchange'));
const perm = (key) => is.admin() || !!state.permissions?.[key];
export const staffTabs = () => [
  ['#/events', 'Overview'], [`#/events/manage`, is.recruiter() ? 'Our events' : 'All events'],
  is.admin() && ['#/events/approvals', 'Approvals'], perm('issue_event_certificates') && !is.recruiter() && ['#/events/certificates', 'Certificates'],
  (is.recruiter() || perm('view_event_analytics')) && ['#/events/analytics', 'Analytics'], is.admin() && ['#/events/categories', 'Sections']
].filter(Boolean);
const mayCreate = () => (is.recruiter() ? state.user.status === 'active' : perm('manage_events'));
const newButton = (slug) => (mayCreate() ? el('a.btn.btn-primary', { href: `#/events/new${slug ? `?category=${slug}` : ''}` }, icon('plus'), 'Create event') : null);
const EYEBROW = 'Career development and events';

function eventRows(events, table) {
  return el('div.table-wrap', {}, el('table', table, el('thead', {}, el('tr', {}, ['Event', 'Starts', 'Section', 'Registered', 'Status'].map(h => el('th', { text: h })))),
    el('tbody', {}, events.map(e => el('tr', {},
      el('td', {}, el('a', { href: `#/events/manage/${e.id}`, text: e.title }), el('div.tiny.muted', { text: [e.company_name, e.is_external ? 'External' : null, e.created_role === 'admin' ? null : `by ${e.creator_name || 'a former user'}`].filter(Boolean).join(' · ') })),
      el('td.nowrap', { text: dateTime(e.starts_at) }), el('td', { text: e.category.name }),
      el('td', { text: e.registration_mode === 'external' ? 'On their website' : `${e.registered}${e.capacity ? ` of ${e.capacity}` : ''}${e.waitlisted ? ` (+${e.waitlisted} waiting)` : ''}` }),
      el('td', {}, evBadge(e.status)))))));
}

/* --------------------------------------------------------------- overview */
export async function eventsStaffHubView() {
  const d = await api.get('/events/manage/overview');
  const c = d.counts;
  const answer = (i, a) => async (ev) => { const r = await working(ev.currentTarget, () => api.post(`/events/manage/invitations/${i.id}/respond`, { answer: a }), fail); if (r) { toast(r.message); rerender(); } };
  return el('div.page.ev', {},
    pageHead({ hero: true, eyebrow: EYEBROW, title: 'Career Development & Events Center', lede: is.recruiter() ? 'Run webinars, workshops and awareness sessions for students, and see who takes part.' : 'Plan events, approve them, confirm attendance and issue certificates.', actions: [newButton()].filter(Boolean) }),
    subnav(staffTabs(), '#/events'),
    is.officer() && !mayCreate() && !c.upcoming && !c.completed ? el('div.notice.notice-info.section', { text: 'An admin has to give you permission to manage events, or name you as the coordinator of one. Until then this page stays empty.' }) : null,
    d.invitations.length ? el('section.card.section', {}, sectionHead('Invitations to speak'), el('div.ev-rows', {}, d.invitations.map(i => el('div.ev-row', {},
      el('span.ev-row-main', {}, el('b', { text: i.title }), el('span.small.muted', { text: `${dateTime(i.starts_at)} · ${placeOf(i)}${i.invited_by ? ` · invited by ${i.invited_by}` : ''}` }), i.summary ? el('span.small', { text: i.summary }) : null),
      i.status === 'invited' ? [el('button.btn.btn-sm.btn-primary', { type: 'button', text: 'Accept', onclick: answer(i, 'confirmed') }), el('button.btn.btn-sm', { type: 'button', text: 'Decline', onclick: answer(i, 'declined') })] : evBadge(i.status))))) : null,
    el('div.kpis.ev-four', {},
      kpi({ glyph: 'calendar-clock', label: 'Upcoming events', value: c.upcoming, detail: 'Published', href: '#/events/manage?status=published' }),
      kpi({ glyph: 'users', label: 'Registrations', value: c.registrations, detail: c.waitlisted ? `${c.waitlisted} on waiting lists` : 'For upcoming events', tone: 'green', href: '#/events/manage?status=published' }),
      kpi({ glyph: 'clock', label: 'Waiting for approval', value: c.pending, detail: is.admin() ? 'Yours to review' : 'With the admin', tone: 'amber', href: is.admin() ? '#/events/approvals' : '#/events/manage?status=pending' }),
      kpi({ glyph: 'check-circle', label: 'Finished events', value: c.completed, detail: plural(c.drafts, 'draft'), tone: 'violet', href: '#/events/manage?status=completed' })),
    el('div.dash', {},
      el('section.card.span-6', {}, sectionHead('Needs your attention'), d.attention.length ? el('div.ev-rows', {}, d.attention.map(a => el('a.ev-row', { href: `#/events/manage/${a.event.id}${a.kind === 'certificates' ? '?tab=certificates' : ''}` }, el('span.ev-row-main', {}, el('b', { text: a.event.title }), el('span.small.muted', { text: a.text })), icon('arrow-right')))) : emptyState('check-circle', 'Nothing waiting', 'Approvals, change requests and certificates to issue appear here.')),
      el('section.card.span-6', {}, sectionHead('Coming up', { action: el('a.btn.btn-sm', { href: '#/events/manage?status=published', text: 'See all' }) }), d.upcoming.length ? el('div.ev-rows', {}, d.upcoming.map(e => el('a.ev-row', { href: `#/events/manage/${e.id}` }, el('span.ev-row-main', {}, el('b', { text: e.title }), el('span.small.muted', { text: `${dateTime(e.starts_at)} · ${placeOf(e)}` })), el('span.small', { text: e.registration_mode === 'external' ? 'External' : `${e.registered}${e.capacity ? ` of ${e.capacity}` : ''} registered` }), icon('arrow-right')))) : emptyState('calendar', 'No upcoming events', 'Published events appear here.', newButton()))),
    el('section.section', { style: { marginTop: '22px' } }, sectionTitle('Sections'), el('div.ev-sections', {}, sections().map(s => el(`a.card.ev-section.ev-${s.track}`, { href: `#/events/c/${s.slug}` }, el('span.ev-section-ico', {}, icon(s.icon)), el('span', {}, el('b', { text: s.name }), el('span.small.muted', { text: s.description })))))));
}

/* ------------------------------------------------------------- all events */
export async function eventsListView({ params, query }) {
  const slug = params.slug || query.category || '';
  const section = params.slug && sections().find(s => s.slug === slug);
  const f = { q: '', category: slug, status: query.status || '', mine: '', external: query.external || '' };
  const box = el('div');
  const { load } = pagedList(box, {
    address: () => `/events/manage?${new URLSearchParams(Object.entries(f).filter(([, v]) => v))}`, rows: 'events',
    sorts: { Event: 'event', Starts: 'starts', Section: 'section', Registered: 'registered', Status: 'status' },
    draw: (events, _, table) => eventRows(events, table),
    empty: () => el('div.card', {}, emptyState('calendar', 'No events here', f.q || f.status || f.mine || f.external ? 'Try fewer filters.' : 'Create the first event of this section.', newButton(slug)))
  });
  let timer;
  const set = (key) => (ev) => { f[key] = ev.target.type === 'checkbox' ? (ev.target.checked ? 'true' : '') : ev.target.value; clearTimeout(timer); timer = setTimeout(load, key === 'q' ? 300 : 0); };
  load();
  return el('div.page.ev', {}, pageHead({ eyebrow: EYEBROW, title: section ? section.name : is.recruiter() ? 'Our events' : 'All events', lede: section ? section.description : 'Every event you can manage, from draft to finished.', actions: [newButton(slug)].filter(Boolean) }), subnav(staffTabs(), '#/events/manage'),
    el('div.filters', {}, input('q', { type: 'search', placeholder: 'Search events', 'aria-label': 'Search events', oninput: set('q') }),
      section ? null : select('category', [['', 'All sections'], ...sections().map(s => [s.slug, s.name])], slug, { 'aria-label': 'Section', onchange: set('category') }),
      select('status', [['', 'Any status'], ...['draft', 'pending', 'changes_requested', 'rejected', 'approved', 'published', 'completed', 'cancelled'].map(k => [k, EVENT_STATUS[k][1]])], f.status, { 'aria-label': 'Status', onchange: set('status') }),
      is.recruiter() ? null : el('label.check', {}, input('mine', { type: 'checkbox', onchange: set('mine') }), el('span', { text: 'Only mine' })),
      el('label.check', {}, input('external', { type: 'checkbox', checked: !!f.external, onchange: set('external') }), el('span', { text: 'External events' }))), box);
}

/* ------------------------------------------------------------- approvals */
export async function eventApprovalsView() {
  const d = await api.get('/events/manage/approvals');
  return el('div.page.ev', {}, pageHead({ eyebrow: EYEBROW, title: 'Event approvals', lede: 'Events from officers and recruiters, and every external event, are checked here before students see them.' }), subnav(staffTabs(), '#/events/approvals'),
    el('section.section', {}, d.waiting.length ? el('div.stack', {}, d.waiting.map(e => el('article.card', {}, el('div.row.between.wrap', {}, el('div', {}, el('div.eyebrow', { text: e.is_external ? `External: ${e.external_type}` : e.category.name }), el('h2', {}, el('a', { href: `#/events/manage/${e.id}`, text: e.title })), el('p.small.muted', { text: `${e.creator_name || 'Former user'}${e.company_name ? `, ${e.company_name}` : ''} · ${span(e.starts_at, e.ends_at)} · ${placeOf(e)}` })), el('a.btn.btn-primary', { href: `#/events/manage/${e.id}`, text: 'Review' })), e.summary ? el('p.small', { text: e.summary }) : null,
      e.source_url ? el('p.small', {}, `Organiser: ${e.organiser}. `, el('a', { href: e.source_url, target: '_blank', rel: 'noopener noreferrer', text: 'Check their page' })) : null,
      e.missing.length ? el('div.notice.notice-warn', { text: `Not ready to publish: ${e.missing.join(' ')}` }) : null))) : el('div.card', {}, emptyState('check-circle', 'Nothing to approve', 'Submitted events appear here, and you get a notification for each.'))),
    d.recent.length ? el('section.card', {}, sectionHead('Recent decisions'), el('div.ev-rows', {}, d.recent.map(r => el('a.ev-row', { href: `#/events/manage/${r.event_id}` }, el('span.ev-row-main', {}, el('b', { text: r.title }), el('span.small.muted', { text: [r.actor, relative(r.created_at), r.note].filter(Boolean).join(' · ') })), evBadge(r.action))))) : null);
}

/* -------------------------------------------------------------- sections */
const TRACK_LABEL = { seminar: 'Seminar', workshop: 'Workshop or training', webinar: 'Webinar or lecture', internship: 'Internship', visit: 'Industrial visit', competition: 'Competition', career: 'Career programme', industry: 'Industry interaction' };
export async function eventCategoriesView() {
  const d = await api.get('/events/manage/categories');
  const refresh = async () => { state.meta.event_sections = (await api.get('/meta')).event_sections; rerender(); };
  const edit = (c) => {
    const body = el('div', {}, field('Name', input('name', { value: c?.name || '', maxlength: 60 })),
      c?.is_builtin ? null : field('Kind of event', select('track', Object.entries(TRACK_LABEL), c?.track || 'seminar'), 'Decides how it counts in progress and on certificates'),
      field('Icon', select('icon', d.icons.map(i => [i, i.replace(/-/g, ' ')]), c?.icon || 'calendar')), field('Description', textarea('description', { rows: 2, maxlength: 300, value: c?.description || '' })),
      el('label.check', {}, input('is_active', { type: 'checkbox', checked: c ? !!c.is_active : true }), el('span', { text: 'Show in the menu and in lists' })));
    const v = (n) => body.querySelector(`[name=${n}]`)?.value;
    modal({ title: c ? 'Edit section' : 'Add section', body, actions: [{ label: 'Cancel' }, { label: 'Save', variant: 'primary', onClick: async () => {
      const data = { name: v('name'), icon: v('icon'), description: v('description'), track: v('track') || c.track, is_active: body.querySelector('[name=is_active]').checked };
      try { const r = c ? await api.put(`/events/manage/categories/${c.id}`, data) : await api.post('/events/manage/categories', data); toast(r.message); await refresh(); return true; } catch (e) { fail(e); return false; }
    } }] });
  };
  return el('div.page.ev', {}, pageHead({ eyebrow: EYEBROW, title: 'Sections', lede: 'Rename, hide or add the sections events belong to. The eight built-in ones can be hidden but not deleted.', actions: [el('button.btn.btn-primary', { type: 'button', onclick: () => edit() }, icon('plus'), 'Add section')] }), subnav(staffTabs(), '#/events/categories'),
    el('div.table-wrap', {}, el('table.plain', {}, el('thead', {}, el('tr', {}, ['Section', 'Kind', 'Events', 'Status', ''].map(h => el('th', { text: h })))),
      el('tbody', {}, d.categories.map(c => el('tr', {}, el('td', {}, el('div.row', { style: { gap: '10px' } }, icon(c.icon), el('div', {}, el('b', { text: c.name }), el('div.tiny.muted', { text: c.description })))), el('td', { text: TRACK_LABEL[c.track] }), el('td', { text: String(c.events) }), el('td', {}, el(`span.badge${c.is_active ? '.badge-green' : ''}`, { text: c.is_active ? 'Shown' : 'Hidden' })),
        el('td.right', {}, el('div.row', { style: { justifyContent: 'flex-end', gap: '4px' } }, el('button.icon-btn', { type: 'button', 'aria-label': `Edit ${c.name}`, onclick: () => edit(c) }, icon('pencil')),
          c.is_builtin || c.events ? null : el('button.icon-btn', { type: 'button', 'aria-label': `Delete ${c.name}`, onclick: () => confirmAction({ title: 'Delete this section?', message: `"${c.name}" has no events. This cannot be undone.`, confirmLabel: 'Delete', variant: 'danger', onConfirm: () => api.del(`/events/manage/categories/${c.id}`).then(r => { toast(r.message); return refresh(); }).catch(fail) }) }, icon('trash'))))))))));
}

/* ----------------------------------------------------------- certificates */
export async function eventCertificatesStaffView() {
  const f = { q: '', status: '' };
  const box = el('div#ev-certs');
  const checkBox = el('div', { 'aria-live': 'polite' });
  const top = el('div.kpis.ev-three');
  const show = (c) => openCertificate({ ...c, course_title: c.event_title, completed_on: c.ends_on });
  const revoke = (c) => {
    const why = textarea('reason', { rows: 3, maxlength: 300 });
    modal({ title: 'Revoke this certificate?', body: el('div', {}, el('p.muted', { text: `${c.student_name}, ${c.event_title}. The public check will show it as not valid, and the student sees the reason. This cannot be undone; a new certificate can be issued later.` }), field('Reason', why)), actions: [{ label: 'Cancel' }, { label: 'Revoke', variant: 'danger', onClick: () => api.post(`/events/manage/certificates/${c.certificate_code}/revoke`, { reason: why.value }).then(r => { toast(r.message); pages.refresh(); checkBox.replaceChildren(); return true; }).catch(e => { fail(e); return false; }) }] });
  };
  const pickStatus = select('status', [['', 'Valid and revoked'], ['issued', 'Valid'], ['revoked', 'Revoked']], '', { 'aria-label': 'Status', onchange: (e) => { f.status = e.target.value; load(); } });
  const only = (status) => async (ev) => { const page = ev.currentTarget.closest('.page'); f.status = pickStatus.value = status; await load(); jumpTo(page, '#ev-certs'); };
  const pages = pagedList(box, {
    address: () => `/events/manage/certificates?${new URLSearchParams(Object.entries(f).filter(([, v]) => v))}`, rows: 'certificates',
    sorts: { Student: 'student', Event: 'event', 'Certificate ID': 'code', Issued: 'issued', Status: 'status' },
    after: (d) => top.replaceChildren(kpi({ glyph: 'award', label: 'Valid certificates', value: d.counts.issued, detail: 'Issued and not revoked', tone: 'green', onclick: only('issued') }), kpi({ glyph: 'alert', label: 'Revoked', value: d.counts.revoked, detail: 'Shown as not valid', tone: 'amber', onclick: only('revoked') }), kpi({ glyph: 'shield', label: 'Verifications', value: d.counts.checks, detail: 'Public and staff checks', show: 'Verify a certificate' })),
    empty: () => el('div.card', {}, emptyState('award', 'No certificates found', f.q || f.status ? 'Try another search.' : 'Open a finished event to issue its certificates.')),
    draw: (certificates, _, table) => el('div.table-wrap', {}, el('table', table, el('thead', {}, el('tr', {}, ['Student', 'Event', 'Certificate ID', 'Issued', 'Status', ''].map(h => el('th', { text: h })))),
        el('tbody', {}, certificates.map(c => el('tr', {}, el('td', {}, el('b', { text: c.student_name }), el('div.tiny.muted', { text: c.student_roll_no || '' })), el('td', { text: c.event_title }), el('td.mono.small', { text: c.certificate_code }), el('td.nowrap', { text: date(c.issue_date) }), el('td', {}, evBadge(c.status), c.warning ? el('div.tiny.ev-warn', { text: c.warning }) : null),
          el('td.right', {}, el('div.row', { style: { justifyContent: 'flex-end', gap: '4px' } }, el('button.btn.btn-sm', { type: 'button', text: 'View', onclick: () => show(c) }), c.status === 'issued' ? el('button.btn.btn-sm', { type: 'button', text: 'Revoke', onclick: () => revoke(c) }) : null)))))))
  });
  const load = () => pages.load();
  let timer;
  const code = input('code', { placeholder: 'MEVT-2026-XXXXXXXXXX', class: 'mono', spellcheck: 'false', 'aria-label': 'Certificate ID' });
  const check = el('form.row.wrap', { onsubmit: async (ev) => {
    ev.preventDefault();
    try {
      const { certificate: c, still_earned: ok, checks } = await api.get(`/events/manage/certificates/check/${encodeURIComponent(code.value.trim())}`);
      checkBox.replaceChildren(el(`div.notice.notice-${c.status === 'issued' ? (ok === false ? 'warn' : 'info') : 'error'}`, {}, el('b', { text: c.status === 'issued' ? 'Valid certificate. ' : 'Revoked. ' }), `${c.student_name}${c.student_roll_no ? ` (${c.student_roll_no})` : ''}, ${c.event_title}, issued ${date(c.issue_date)} by ${c.issued_by_name}. ${ok === false ? 'The attendance record no longer meets the requirement. ' : ''}Checked ${plural(checks.length, 'time')}.`));
    } catch (e) { checkBox.replaceChildren(el('div.notice.notice-error', { text: e.message })); }
  } }, code, el('button.btn.btn-primary', { type: 'submit', text: 'Verify' }));
  load();
  return el('div.page.ev', {}, pageHead({ eyebrow: EYEBROW, title: 'Event certificates', lede: 'Verify, find and revoke certificates. New ones are issued from the page of a finished event.' }), subnav(staffTabs(), '#/events/certificates'), top,
    el('section.card.section.ev-verify', {}, sectionHead('Verify a certificate'), check, checkBox),
    el('div.filters', {}, input('q', { type: 'search', placeholder: 'Search by student, event or ID', 'aria-label': 'Search certificates', oninput: (e) => { f.q = e.target.value; clearTimeout(timer); timer = setTimeout(load, 300); } }), pickStatus), box);
}

/* -------------------------------------------------------------- analytics */
const S1 = 'var(--series-1)'; const S2 = 'var(--series-2)'; const S3 = 'var(--series-3)';
export async function eventAnalyticsView() {
  const f = { from: '', to: '', category_id: '', department: '' };
  const { categories, departments } = await api.get('/events/manage/options');
  const box = el('div', { 'aria-live': 'polite' }, loading('Counting…'));
  const qs = () => new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString();
  const none = (title, text) => ({ icon: 'chart', title, text });
  // The list opens on the section chosen here.
  const eventsLink = (status) => { const name = categories.find(c => String(c.id) === f.category_id)?.name; const slug = name && sections().find(s => s.name === name)?.slug; return `#/events/manage?status=${status}${slug ? `&category=${slug}` : ''}`; };
  async function load() {
    try {
      const d = await api.get(`/events/manage/analytics?${qs()}`);
      const t = d.totals; const s = d.satisfaction;
      const pctText = (v) => (v === null ? 'No data yet' : `${v}%`);
      const months = fillMonthRows(d.months.map(m => ({ label: m.month, registrations: m.registrations, attended: m.attended, certificates: m.certificates })), ['registrations', 'attended', 'certificates']);
      const used = d.categories.filter(c => c.registrations);
      const series = [{ label: 'Registered', color: S1 }, { label: 'Attended', color: S2 }];
      box.replaceChildren(
        el('div.kpis.six', {},
          kpi({ glyph: 'check-circle', label: 'Events conducted', value: t.conducted, detail: 'Finished', href: eventsLink('completed') }), kpi({ glyph: 'calendar-clock', label: 'Upcoming', value: t.upcoming, detail: 'Published', href: eventsLink('published') }),
          kpi({ glyph: 'users', label: 'Registrations', value: t.registrations, detail: `By ${plural(t.students, 'student')}`, tone: 'green', show: 'Participation by month' }), kpi({ glyph: 'user-check', label: 'Attended', value: t.attended, detail: `Of ${t.due} registered for finished events`, tone: 'green', show: 'Registered and attended' }),
          kpi({ glyph: 'gauge', label: 'Attendance rate', value: t.attendance_pct === null ? '—' : `${t.attendance_pct}%`, detail: 'Attended / registered', tone: 'amber', bar: t.attendance_pct ?? 0, show: 'Registered and attended' }), kpi({ glyph: 'award', label: 'Certificates', value: t.certificates, detail: 'Valid', tone: 'violet', href: !is.recruiter() && canOpen('#/events/certificates') ? '#/events/certificates' : undefined, show: 'Participation by month' })),
        el('div.dash', {},
          chartCard({ span: 7, title: 'Participation by month', hint: 'By the month the event starts', keys: [...series, { label: 'Certificates', color: S3 }], empty: months.length ? null : none('No registrations yet', 'The trend appears once students register.'),
            chart: months.length ? lineChart(months, { series: [...series, { label: 'Certificates', color: S3 }], describe: 'Registrations, attendance and certificates by month' }) : null,
            table: { head: ['Month', 'Registered', 'Attended', 'Certificates'], rows: d.months.map(m => [m.month, m.registrations, m.attended, m.certificates]) } }),
          chartCard({ span: 5, title: 'Popular sections', hint: 'Share of registrations', empty: used.length ? null : none('No registrations yet', 'Sections appear here by popularity.'), chart: used.length ? donutChart(used.map(c => ({ label: c.category, value: c.registrations })), { center: { value: t.registrations, label: 'registrations' }, describe: 'Registrations by section' }) : null,
            table: { head: ['Section', 'Events', 'Registered', 'Attended', 'Rate'], rows: d.categories.map(c => [c.category, c.events, c.registrations, c.attended, c.attendance_pct === null ? '—' : `${c.attendance_pct}%`]) } }),
          chartCard({ span: 6, title: 'Participation by department', hint: 'Students taking part, against active students', empty: d.departments.length ? null : none('No participation yet', 'Departments appear once their students register.'),
            chart: d.departments.length ? barChart(d.departments.slice(0, 12).map(x => ({ label: x.department, values: [x.students], of: Math.max(x.strength, x.students) })), { series: [{ label: 'Taking part', color: S1 }], describe: 'Students taking part by department' }) : null,
            table: { head: ['Department', 'Taking part', 'Active students', 'Registered', 'Attended'], rows: d.departments.map(x => [x.department, x.students, x.strength, x.registrations, x.attended]) } }),
          chartCard({ span: 6, title: 'Registered and attended', hint: 'Finished events, by section', keys: series, empty: d.categories.some(c => c.due) ? null : none('No finished events yet', 'Attendance is compared once an event ends.'),
            chart: d.categories.some(c => c.due) ? groupedColumns(d.categories.filter(c => c.due).map(c => ({ label: c.category.split(' ')[0], full: c.category, values: [c.due, c.attended] })), { series, describe: 'Registered and attended by section' }) : null,
            table: { head: ['Section', 'Registered', 'Attended', 'Rate'], rows: d.categories.map(c => [c.category, c.due, c.attended, c.attendance_pct === null ? '—' : `${c.attendance_pct}%`]) } }),
          chartCard({ span: 6, title: 'Workshop and training completion', hint: 'Met the attendance requirement, of those registered', empty: d.workshops.length ? null : none('No finished workshops yet', 'Workshops, internships and career programmes are listed once they end.'),
            chart: d.workshops.length ? barChart(d.workshops.map(w => ({ label: w.title, values: [w.completed], of: w.due, href: `#/events/manage/${w.event_id}` })), { series: [{ label: 'Completed', color: S2 }], describe: 'Completion by workshop' }) : null,
            table: { head: ['Event', 'Registered', 'Completed', 'Rate'], rows: d.workshops.map(w => [w.title, w.due, w.completed, `${w.completion_pct}%`]) } }),
          chartCard({ span: 6, title: 'Satisfaction', hint: s.responses ? `${plural(s.responses, 'answer')}, ${pctText(s.response_pct)} of those who attended` : null, empty: s.responses ? null : none('No feedback yet', 'Students can rate an event after attending it.'),
            chart: s.responses ? el('div', {}, el('div.row', { style: { gap: '10px', marginBottom: '10px' } }, el('b.ev-big', { text: String(s.rating) }), stars(s.rating), s.recommend_pct === null ? null : el('span.small.muted', { text: `${s.recommend_pct}% would recommend` })), barChart(s.spread.map(x => ({ label: plural(x.rating, 'star'), values: [x.count] })), { series: [{ label: 'Answers', color: S3 }], describe: 'Ratings' })) : null,
            table: { head: ['Section', 'Answers', 'Average'], rows: s.categories.map(c => [c.category, c.responses, c.rating]) } })),
        el('p.small.muted.section', { text: 'Counted from the records each time you open this page. Rates use finished events only.' }));
    } catch (e) { box.replaceChildren(el('div.notice.notice-error', { text: e.message })); }
  }
  load();
  const set = (k) => (e) => { f[k] = e.target.value; load(); };
  const save = (ext) => async (ev) => working(ev.currentTarget, () => api.download(`/events/manage/analytics.${ext}?${qs()}`, `event-analytics.${ext}`), fail);
  return el('div.page.ev', {}, pageHead({ eyebrow: EYEBROW, title: 'Event analytics', lede: is.recruiter() ? 'Figures for your company\'s events.' : 'Participation, attendance, certificates and feedback.', actions: [el('button.btn', { type: 'button', onclick: save('csv') }, icon('download'), 'CSV'), el('button.btn', { type: 'button', onclick: save('pdf') }, icon('file'), 'PDF')] }), subnav(staffTabs(), '#/events/analytics'),
    el('div.filters', {}, select('category_id', [['', 'All sections'], ...categories.map(c => [c.id, c.name])], '', { 'aria-label': 'Section', onchange: set('category_id') }), select('department', [['', 'All departments'], ...departments], '', { 'aria-label': 'Department', onchange: set('department') }),
      el('label.ev-datef', {}, el('span.small.muted', { text: 'From' }), input('from', { type: 'date', onchange: set('from') })), el('label.ev-datef', {}, el('span.small.muted', { text: 'To' }), input('to', { type: 'date', onchange: set('to') }))), box);
}
