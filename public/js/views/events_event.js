/* Career Development & Events Center: running one event. The form, the event's
   management page with its tabs, and the check-in screen for the venue. */
import { api } from '../api.js';
import { el, icon, field, input, select, textarea, checkGrid, readChecks, toast, modal, confirmAction, emptyState, pageHead, sectionHead, facts, loading, relative, barList } from '../ui.js';
import { kpi } from '../charts.js';
import { is } from '../store.js';
import { navigate } from '../router.js';
import { evBadge, eventBand, span, moment, plural, placeOf, hostOf, subnav, stars, working, fileSize, MODES, EVENT_STATUS } from './events_common.js';
import { openCertificate } from './academy_common.js';

const fail = (e) => toast(e.message, 'error');
const rerender = () => window.dispatchEvent(new Event('hashchange'));
const EYEBROW = 'Career development and events';
const listText = (s) => String(s || '').split(',').map(x => x.trim()).filter(Boolean);

/* --------------------------------------------------------------- the form */
export async function eventEditorView({ params, query }) {
  const [o, d] = await Promise.all([api.get('/events/manage/options'), params.id ? api.get(`/events/manage/${params.id}`) : null]);
  const e = d?.event || {};
  if (d && !d.actions.edit) return el('div.page', {}, emptyState('lock', 'This event cannot be edited now', e.status === 'pending' ? 'It is waiting for review. Withdraw it first.' : 'You do not have the right to change it.', el('a.btn.btn-primary', { href: `#/events/manage/${e.id}`, text: 'Back to the event' })));
  if (!d && !o.can.create) return el('div.page', {}, emptyState('lock', 'You cannot create events', is.recruiter() ? 'Your company has to be approved first.' : 'An admin has to give you the "manage events" permission.', el('a.btn.btn-primary', { href: '#/events', text: 'Back' })));
  // After approval only the practical details can change; afterwards, only the certificate's.
  const only = e.status === 'completed' ? 'after' : ['approved', 'published'].includes(e.status) && !is.admin() ? 'practical' : null;
  const cats = o.categories.filter(c => c.is_active || c.id === e.category_id);
  const start = cats.find(c => c.slug === query.category)?.id;

  const sessions = el('div.stack', {});
  const addSession = (s = {}) => {
    const row = el('fieldset.ev-session', { 'data-id': s.id || '' }, el('legend.sr-only', { text: 'Session' }),
      field('Session title', input('s_title', { value: s.title || '', maxlength: 120, placeholder: 'Optional' })),
      field('Starts', input('s_start', { type: 'datetime-local', value: s.starts_at || '', required: true })), field('Ends', input('s_end', { type: 'datetime-local', value: s.ends_at || '', required: true })),
      field('Room', input('s_venue', { value: s.venue || '', maxlength: 200, placeholder: 'If different' })),
      el('button.icon-btn', { type: 'button', 'aria-label': 'Remove session', onclick: () => { if (sessions.children.length > 1) row.remove(); else toast('An event needs at least one session.', 'error'); } }, icon('trash')));
    row.querySelector('[name=s_start]').addEventListener('change', (ev) => { const end = row.querySelector('[name=s_end]'); if (ev.target.value && (!end.value || end.value <= ev.target.value)) { const t = new Date(new Date(ev.target.value).getTime() + 3600000); const p = (n) => String(n).padStart(2, '0'); end.value = `${t.getFullYear()}-${p(t.getMonth() + 1)}-${p(t.getDate())}T${p(t.getHours())}:${p(t.getMinutes())}`; } });
    sessions.append(row);
  };
  (d?.sessions || [{}]).forEach(addSession);

  const externalBox = el('div.form-grid', {},
    field('Type', select('external_type', Object.entries(o.external_types), e.external_type)), field('Organiser', input('organiser', { value: e.organiser || '', maxlength: 150 })),
    field('Event page', input('source_url', { type: 'url', value: e.source_url || '', placeholder: 'https://' }), 'The admin checks this page before approving'),
    field('Where do students register?', select('registration_mode', [['external', 'On the organiser\'s website'], ['portal', 'Here in the portal']], e.registration_mode || 'external')),
    field('Registration page', input('registration_url', { type: 'url', value: e.registration_url || '', placeholder: 'https://' }), 'Leave empty to use the event page'));
  const isExternal = input('is_external', { type: 'checkbox', checked: !!e.is_external, onchange: () => externalBox.classList.toggle('hidden', !isExternal.checked) });
  externalBox.classList.toggle('hidden', !e.is_external);
  const mode = select('mode', Object.entries(MODES), e.mode || 'campus');
  const card = (title, hint, ...kids) => el('section.card', {}, sectionHead(title, { hint }), ...kids);
  const g = (...kids) => el('div.form-grid', {}, ...kids);
  const venue = () => field('Venue', input('venue', { value: e.venue || '', maxlength: 200, placeholder: 'Seminar hall' }));
  const meeting = () => field('Meeting link', input('meeting_url', { type: 'url', value: e.meeting_url || '', placeholder: 'https://' }), 'Shown only to students with a confirmed place');
  const places = () => card('Registration', null, g(
    field('Registration closes', input('reg_deadline', { type: 'datetime-local', value: e.reg_deadline || '' }), 'Empty means when the event starts'), field('Places', input('capacity', { type: 'number', min: 0, value: e.capacity ?? 0 }), '0 means no limit'),
    el('label.check', {}, input('waitlist_enabled', { type: 'checkbox', checked: e.waitlist_enabled === undefined ? true : !!e.waitlist_enabled }), el('span', { text: 'Keep a waiting list when it is full' })), field('Waiting list size', input('waitlist_limit', { type: 'number', min: 0, value: e.waitlist_limit ?? 0 }), '0 means no limit')));
  const cert = () => card('Certificate', 'Issued after the event to students who attended enough sessions', el('label.check', { style: { marginBottom: '12px' } }, input('certificate_enabled', { type: 'checkbox', checked: e.certificate_enabled === undefined ? true : !!e.certificate_enabled }), el('span', { text: 'Award a certificate' })),
    g(only ? null : field('Attendance needed (%)', input('min_attendance_pct', { type: 'number', min: 1, max: 100, value: e.min_attendance_pct ?? 75 })), only ? null : el('span'), field('Signed by', input('signatory_name', { value: e.signatory_name || '', maxlength: 100, placeholder: 'Name' })), field('Their position', input('signatory_title', { value: e.signatory_title || '', maxlength: 100, placeholder: 'Placement officer' }))));

  const form = el('form.ev-form.stack-lg', { novalidate: '' },
    only === 'after' ? cert() : only === 'practical' ? [el('div.notice.notice-info', { text: 'This event is approved, so only the practical details can change. Ask an admin to change anything else.' }), card('Place', null, g(venue(), meeting())), places()] : [
      card('About the event', null, g(el('div.full', {}, field('Title', input('title', { value: e.title || '', maxlength: 150, required: true }))),
        field('Section', select('category_id', [['', 'Choose a section'], ...cats.map(c => [c.id, c.name])], e.category_id || start || '')), o.companies.length ? field('Host company', select('company_id', [['', 'The college'], ...o.companies.map(c => [c.id, c.name])], e.company_id || ''), 'A host company can manage the event') : o.company ? field('Host company', input('host', { value: o.company.name, disabled: true })) : el('span'),
        el('div.full', {}, field('Short summary', textarea('summary', { rows: 2, maxlength: 300, value: e.summary || '' }), 'One or two sentences, shown on the card')), el('div.full', {}, field('Description', textarea('description', { rows: 7, maxlength: 8000, value: e.description || '' }), 'Agenda, what to bring, who it is for')))),
      card('Time and place', null, sessions, el('button.btn.btn-sm', { type: 'button', style: { margin: '10px 0 16px' }, onclick: () => addSession({ venue: '' }) }, icon('plus'), 'Add another session'), g(field('Where', mode), venue(), meeting())),
      places(),
      card('Who can join', 'Checked by the server at registration. Choose nothing to open it to everyone.', el('label.ev-label', { text: 'Departments' }), checkGrid('allowed_departments', o.departments, listText(e.allowed_departments)), el('label.ev-label', { text: 'Batches' }), checkGrid('allowed_batches', o.batches.map(String), listText(e.allowed_batches)),
        g(field('Minimum CGPA', input('min_cgpa', { type: 'number', min: 0, max: 10, step: '0.01', value: e.min_cgpa || 0 })), field('Note for students', input('eligibility_note', { value: e.eligibility_note || '', maxlength: 500, placeholder: 'Bring your college ID' })))),
      card('Skills and suggestions', 'Skills are added to a student\'s verified skills on completion. Both are used to suggest the event.', g(field('Skills covered', input('skills', { value: (e.skills || []).join(', '), maxlength: 900, placeholder: 'SQL, Communication' }), 'Separate them with commas, up to 15'), field('Aimed at these jobs', input('target_roles', { value: listText(e.target_roles).join(', '), maxlength: 600, list: 'ev-role-list', placeholder: 'Data Analyst' }), 'Separate them with commas'), el('datalist', { id: 'ev-role-list' }, o.roles.map(r => el('option', { value: r }))))),
      cert(),
      card('External event', 'Run by someone else, such as a conference or a national hackathon. Always checked by an admin before students see it.', el('label.check', { style: { marginBottom: '10px' } }, isExternal, el('span', { text: 'This is an external event' })), externalBox)
    ]);
  const save = el('button.btn.btn-primary', { type: 'submit', text: d ? 'Save changes' : 'Save draft' });
  const error = el('div.notice.notice-error.hidden', { role: 'alert' });
  form.append(error, el('div.row.ev-save', {}, save, el('a.btn', { href: d ? `#/events/manage/${e.id}` : '#/events/manage', text: 'Cancel' })));

  const val = (n) => { const c = form.querySelector(`[name="${n}"]`); return c ? (c.type === 'checkbox' ? c.checked : c.value) : undefined; };
  function payload() {
    const body = {};
    ['title', 'category_id', 'summary', 'description', 'mode', 'venue', 'meeting_url', 'reg_deadline', 'capacity', 'waitlist_enabled', 'waitlist_limit', 'min_cgpa', 'eligibility_note', 'target_roles', 'min_attendance_pct', 'certificate_enabled', 'signatory_name', 'signatory_title', 'company_id', 'skills', 'is_external']
      .forEach(n => { const v = val(n); if (v !== undefined) body[n] = v; });
    if (only) return body;
    body.allowed_departments = readChecks(form, 'allowed_departments'); body.allowed_batches = readChecks(form, 'allowed_batches');
    body.sessions = [...sessions.children].map(r => { const q = (n) => r.querySelector(`[name=${n}]`).value; return { id: Number(r.dataset.id) || null, title: q('s_title'), starts_at: q('s_start'), ends_at: q('s_end'), venue: q('s_venue') }; });
    if (body.is_external) { body.registration_mode = val('registration_mode'); body.external = { external_type: val('external_type'), organiser: val('organiser'), source_url: val('source_url'), registration_url: val('registration_url') }; }
    return body;
  }
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    error.classList.add('hidden');
    form.querySelectorAll('[aria-invalid]').forEach(c => c.removeAttribute('aria-invalid'));
    const r = await working(save, () => (d ? api.put(`/events/manage/${e.id}`, payload()) : api.post('/events/manage', payload())), (x) => {
      error.textContent = x.message; error.classList.remove('hidden');
      const f = x.payload?.field;
      const control = f && (f === 'sessions' ? sessions.querySelector('[name=s_start]') : form.querySelector(`[name="${f}"]`));
      (control || error).scrollIntoView({ block: 'center' });
      if (control) { control.setAttribute('aria-invalid', 'true'); control.focus({ preventScroll: true }); toast(x.message, 'error'); }
    });
    if (r) { toast(r.message); navigate(`/events/manage/${d ? e.id : r.id}`); }
  });
  return el('div.page.ev', {}, el('a.ev-back', { href: d ? `#/events/manage/${e.id}` : '#/events/manage' }, icon('arrow-left'), d ? 'Back to the event' : 'All events'),
    pageHead({ eyebrow: EYEBROW, title: d ? `Edit ${e.title}` : 'Create an event', lede: d ? null : is.admin() ? 'Save a draft, add a banner and speakers, then publish it.' : 'Save a draft, add a banner and speakers, then send it to the admin for approval.' }), form);
}

/* -------------------------------------------------------- management page */
export async function eventManageView({ params, query }) {
  const d = await api.get(`/events/manage/${params.id}`);
  const e = d.event;
  const base = `/events/manage/${e.id}`;
  const external = e.registration_mode === 'external';
  const tabs = [['overview', 'Overview'], d.access.operate && !external && ['registrations', `Registrations (${e.registered})`], d.access.operate && !external && ['attendance', 'Attendance'], !external && !is.recruiter() && (d.access.issue || d.access.operate) && ['certificates', 'Certificates'],
    d.access.operate && ['materials', 'Speakers and materials'], d.access.operate && !external && ['messages', 'Messages'], d.access.operate && !external && ['feedback', 'Feedback'], ['history', 'History']].filter(Boolean);
  const tab = tabs.some(([k]) => k === query.tab) ? query.tab : 'overview';
  const act = (path, body, opts) => async (ev) => { const r = await working(ev?.currentTarget || {}, () => api.post(`${base}/${path}`, body), fail); if (r) { toast(r.message); rerender(); } return opts; };

  const publishDialog = (title, path, extra = {}) => { const tell = input('notify', { type: 'checkbox', checked: true }); modal({ title, body: el('div', {}, el('p.muted', { text: 'Students can see it and register straight away.' }), el('label.check', {}, tell, el('span', { text: 'Notify every eligible student' }))), actions: [{ label: 'Cancel' }, { label: 'Publish', variant: 'primary', onClick: () => api.post(`${base}/${path}`, { ...extra, notify: tell.checked }).then(r => { toast(r.message); rerender(); return true; }).catch(x => { fail(x); return false; }) }] }); };
  const noteDialog = (title, label, text, button, variant, send) => { const note = textarea('note', { rows: 4, maxlength: 1000 }); modal({ title, body: el('div', {}, el('p.muted', { text }), field(label, note)), actions: [{ label: 'Back' }, { label: button, variant, onClick: () => send(note.value).then(r => { toast(r.message); rerender(); return true; }).catch(x => { fail(x); return false; }) }] }); };
  const a = d.actions;
  const buttons = [
    a.review && el('button.btn.btn-primary', { type: 'button', onclick: () => publishDialog('Approve and publish?', 'review', { decision: 'approve', publish: true }) }, icon('check-circle'), 'Approve and publish'),
    a.review && el('button.btn', { type: 'button', text: 'Approve only', onclick: act('review', { decision: 'approve' }) }),
    a.review && el('button.btn', { type: 'button', text: 'Request changes', onclick: () => noteDialog('Request changes', 'What should change?', 'The organiser sees this note and can send the event again.', 'Send', 'primary', (note) => api.post(`${base}/review`, { decision: 'changes', note })) }),
    a.review && el('button.btn', { type: 'button', text: 'Reject', onclick: () => noteDialog('Reject this event?', 'Reason', 'The organiser sees the reason.', 'Reject', 'danger', (note) => api.post(`${base}/review`, { decision: 'reject', note })) }),
    a.publish && el('button.btn.btn-primary', { type: 'button', onclick: () => publishDialog('Publish this event?', 'publish') }, icon('megaphone'), 'Publish'),
    a.submit && el('button.btn.btn-primary', { type: 'button', onclick: act('submit') }, icon('send'), 'Send for approval'),
    a.withdraw && el('button.btn', { type: 'button', text: 'Withdraw', onclick: act('withdraw') }),
    a.edit && el('a.btn', { href: `#/events/manage/${e.id}/edit` }, icon('pencil'), 'Edit'),
    a.cancel && el('button.btn', { type: 'button', text: 'Cancel event', onclick: () => noteDialog('Cancel this event?', 'Reason', 'Everyone registered or waiting is told, with your reason. This cannot be undone.', 'Cancel event', 'danger', (reason) => api.post(`${base}/cancel`, { reason })) }),
    a.delete && el('button.btn', { type: 'button', onclick: () => confirmAction({ title: 'Delete this event?', message: 'The event and its materials are removed for good.', confirmLabel: 'Delete', variant: 'danger', onConfirm: () => api.del(base).then(r => { toast(r.message); navigate('/events/manage'); }).catch(fail) }) }, icon('trash'), 'Delete')
  ].filter(Boolean);

  const view = { overview: overviewTab, registrations: registrationsTab, attendance: attendanceTab, certificates: certificatesTab, materials: materialsTab, messages: messagesTab, feedback: feedbackTab, history: historyTab }[tab];
  return el('div.page.ev', {}, el('a.ev-back', { href: '#/events/manage' }, icon('arrow-left'), 'All events'),
    pageHead({ eyebrow: e.category_name, title: e.title, lede: `${span(e.starts_at, e.ends_at)} · ${placeOf(e)} · ${hostOf(e)}`, actions: [evBadge(e.status)] }),
    buttons.length ? el('div.row.wrap.ev-actions', {}, buttons) : null,
    e.review_note && ['changes_requested', 'rejected', 'cancelled', 'approved'].includes(e.status) ? el(`div.notice.notice-${e.status === 'approved' ? 'info' : 'warn'}.section`, {}, el('b', { text: e.status === 'cancelled' ? 'Reason: ' : 'Note from the admin: ' }), e.review_note) : null,
    d.missing.length ? el('div.notice.notice-warn.section', {}, el('b', { text: 'Before it can be published: ' }), d.missing.join(' ')) : null,
    subnav(tabs.map(([k, label]) => [`#/events/manage/${e.id}?tab=${k}`, label]), `#/events/manage/${e.id}?tab=${tab}`), await view(d, base, query, tabs.map(([k]) => k)));
}

function overviewTab(d, base, query, open) {
  const tabLink = (k, more = '') => (open.includes(k) ? `#${base}?tab=${k}${more}` : undefined);
  const e = d.event; const s = d.stats; const external = e.registration_mode === 'external';
  const file = input('banner', { type: 'file', accept: '.jpg,.jpeg,.png,.webp', class: 'sr-only', 'aria-label': 'Banner picture', onchange: () => file.files[0] && api.upload(`${base}/banner`, file.files[0], 'image').then(r => { toast(r.message); rerender(); }).catch(fail) });
  const run = !external && d.access.operate && e.status === 'published' ? d.sessions.filter(x => !x.over) : [];
  return el('div.stack-lg', {},
    external ? null : el('div.kpis.ev-four', {}, kpi({ glyph: 'users', label: 'Registered', value: e.registered, detail: e.capacity ? `Of ${plural(e.capacity, 'place')}` : 'No limit', bar: e.capacity ? (e.registered / e.capacity) * 100 : undefined, href: tabLink('registrations', '&status=registered'), show: 'Details' }), kpi({ glyph: 'clock', label: 'Waiting list', value: e.waitlisted, detail: e.waitlist_enabled ? 'First come, first served' : 'Turned off', tone: 'amber', href: tabLink('registrations', '&status=waitlisted'), show: 'Details' }),
      kpi({ glyph: 'user-check', label: 'Attended', value: s.attended, detail: `${s.completed} met the requirement`, tone: 'green', href: tabLink('attendance'), show: 'Sessions' }), kpi({ glyph: 'award', label: 'Certificates', value: s.certificates, detail: s.rating ? `Rated ${s.rating} of 5` : 'No ratings yet', tone: 'violet', href: tabLink('certificates'), show: 'Sessions' })),
    el('div.grid.grid-side', {}, el('div.stack-lg', {},
      el('section.card.ev-hero', {}, eventBand(e, null, 'div.ev-band.ev-band-lg'), el('div.ev-hero-text', {}, e.summary ? el('p', { text: e.summary }) : el('p.muted', { text: 'No summary yet.' }), e.description ? el('p.ev-text.small', { text: e.description }) : null, e.skills.length ? el('div.tag-list', {}, e.skills.map(k => el('span.badge.badge-ink', { text: k }))) : null,
        d.actions.edit && e.status !== 'completed' ? el('div.row.wrap', { style: { marginTop: '14px' } }, el('button.btn.btn-sm', { type: 'button', onclick: () => file.click() }, icon('upload'), e.banner_url ? 'Replace banner' : 'Upload banner'), e.banner_url ? el('button.btn.btn-sm', { type: 'button', text: 'Remove banner', onclick: () => api.del(`${base}/banner`).then(r => { toast(r.message); rerender(); }).catch(fail) }) : null, file) : null)),
      el('section.card', {}, sectionHead('Sessions', { hint: e.certificate_enabled ? `Attending ${s.needed} of ${plural(d.sessions.length, 'session')} earns the certificate` : null }), el('ul.ev-schedule', {}, d.sessions.map(x => el('li', {}, el('div', {}, el('b', { text: x.title }), el('span.small.muted', { text: [span(x.starts_at, x.ends_at), x.venue, external ? null : `${x.present} present`].filter(Boolean).join(' · ') })), run.includes(x) ? el('a.btn.btn-sm', { href: `#/events/manage/${e.id}/screen/${x.id}` }, icon('expand'), 'Check-in screen') : null))))),
    el('aside.stack', {}, el('section.card', {}, el('h2', { text: 'Details' }), facts([['Created by', e.creator_name || 'Former user'], ['Registration', external ? 'Organiser\'s website' : `Until ${moment(e.reg_deadline)}`], ['Departments', listText(e.allowed_departments).length || 'All'], ['Batches', listText(e.allowed_batches).join(', ') || 'All'], ['Minimum CGPA', e.min_cgpa || 'None'], ...(e.is_external ? [['External type', e.external_label], ['Organiser', e.organiser]] : [])]),
      e.source_url ? el('a.small', { href: e.source_url, target: '_blank', rel: 'noopener noreferrer' }, icon('external'), 'Organiser\'s page') : null, d.access.operate && !external ? el('button.btn.btn-block', { type: 'button', style: { marginTop: '12px' }, onclick: () => api.download(`${base}/report.pdf`, `event-${e.id}-report.pdf`).catch(fail) }, icon('download'), 'Event report (PDF)') : null),
    el('section.card', {}, sectionHead('Coordinators', { hint: 'They run registrations and attendance', action: is.admin() ? el('button.btn.btn-sm', { type: 'button', text: 'Change', onclick: () => coordinators(d, base) }) : null }), d.coordinators.length ? el('ul.ev-plain', {}, d.coordinators.map(c => el('li', {}, icon('user'), c.name))) : el('p.small.muted', { text: 'Nobody assigned.' })))));
}
async function coordinators(d, base) {
  try {
    const { officers } = await api.get('/events/manage/options');
    const body = el('div', {}, officers.length ? checkGrid('officers', officers.map(o => [o.id, o.name]), d.coordinators.map(c => c.id)) : el('p.muted', { text: 'There are no active officers.' }));
    modal({ title: 'Coordinators', body, actions: [{ label: 'Cancel' }, { label: 'Save', variant: 'primary', onClick: () => api.put(`${base}/coordinators`, { user_ids: readChecks(body, 'officers').map(Number) }).then(r => { toast(r.message); rerender(); return true; }).catch(x => { fail(x); return false; }) }] });
  } catch (x) { fail(x); }
}

const personCell = (p) => el('td', {}, el('b', { text: p.name }), el('div.tiny.muted', { text: is.recruiter() ? (p.shared ? [p.department, p.programme, p.batch_year].filter(Boolean).join(' · ') : 'Did not share their profile') : [p.roll_no, p.department, p.batch_year].filter(Boolean).join(' · ') }));

async function registrationsTab(d, base, query) {
  const { registrations: all } = await api.get(`${base}/registrations`);
  const over = ['completed', 'cancelled'].includes(d.event.status);
  const change = (r, action) => () => { const go = () => api.post(`${base}/registrations/${r.id}`, { action }).then(x => { toast(x.message); rerender(); }).catch(fail); if (action === 'remove') confirmAction({ title: 'Remove this student?', message: `${r.name} is told, and the place goes to the next student on the waiting list.`, confirmLabel: 'Remove', variant: 'danger', onConfirm: go }); else go(); };
  const box = el('div');
  const draw = (status, q = '') => {
    const rows = all.filter(r => (!status || r.status === status) && (!q || `${r.name} ${r.roll_no || ''} ${r.department || ''}`.toLowerCase().includes(q.toLowerCase())));
    box.replaceChildren(rows.length ? el('div.table-wrap', {}, el('table', {}, el('thead', {}, el('tr', {}, ['Student', 'Registered', 'Status', 'Sessions', ''].map(h => el('th', { text: h })))), el('tbody', {}, rows.map(r => el('tr', {}, personCell(r), el('td.nowrap', { text: relative(r.registered_at) }), el('td', {}, evBadge(r.status), r.position ? el('div.tiny.muted', { text: `Number ${r.position}` }) : null), el('td', { text: `${r.present} of ${d.sessions.length}` }),
      el('td.right', {}, over ? null : el('div.row', { style: { justifyContent: 'flex-end', gap: '6px' } }, ['waitlisted', 'removed'].includes(r.status) ? el('button.btn.btn-sm', { type: 'button', text: 'Confirm', onclick: change(r, 'confirm') }) : null, ['registered', 'waitlisted'].includes(r.status) ? el('button.btn.btn-sm', { type: 'button', text: 'Remove', onclick: change(r, 'remove') }) : null))))))) : el('div.card', {}, emptyState('users', 'Nobody here', all.length ? 'Try another filter.' : 'Registrations appear here once the event is published.')));
  };
  const st = select('status', [['', 'Everyone'], ...['registered', 'waitlisted', 'cancelled', 'removed'].map(k => [k, `${EVENT_STATUS[k][1]} (${all.filter(r => r.status === k).length})`])], ['registered', 'waitlisted', 'cancelled', 'removed'].includes(query.status) ? query.status : '', { 'aria-label': 'Status', onchange: () => draw(st.value, q.value) });
  const q = input('q', { type: 'search', placeholder: 'Search students', 'aria-label': 'Search students', oninput: () => draw(st.value, q.value) });
  draw(st.value);
  return el('div', {}, is.recruiter() ? el('div.notice.notice-info.section', { text: 'You see a student\'s name, department, programme and batch only when they agreed to share it. Contact details are never shown.' }) : null,
    el('div.filters', {}, q, st, el('button.btn', { type: 'button', onclick: () => api.download(`${base}/registrations.csv`, `event-${d.event.id}-registrations.csv`).catch(fail) }, icon('download'), 'CSV')), box);
}

async function attendanceTab(d, base) {
  const [a, { log }] = await Promise.all([api.get(`${base}/attendance`), api.get(`${base}/attendance/log`)]);
  if (!a.people.length) return el('div.card', {}, emptyState('user-check', 'Nobody to mark', 'Students with a confirmed place appear here.'));
  const send = (p, s, status, reason) => api.put(`${base}/sessions/${s.id}/attendance`, { registration_id: p.id, status, reason });
  const mark = (p, s) => {
    const now = p.marks[s.id];
    const pick = select('status', [['present', 'Present'], ['absent', 'Absent']], now?.status === 'present' ? 'absent' : 'present');
    const late = Date.now() > new Date(s.checkin.until).getTime();
    const why = input('reason', { maxlength: 300 });
    modal({ title: `${p.name}, ${s.title}`, body: el('div', {}, now ? el('p.muted', { text: `Now ${now.status}${now.at ? `, checked in at ${moment(now.at)}` : ''} (${{ qr: 'QR code', code: 'typed code', manual: 'marked by staff' }[now.method]}).` }) : null, field('Attendance', pick), field('Reason', why, now || late ? 'Needed, and kept in the log' : 'Optional')),
      actions: [{ label: 'Cancel' }, { label: 'Save', variant: 'primary', onClick: () => send(p, s, pick.value, why.value).then(r => { toast(r.message); rerender(); return true; }).catch(x => { fail(x); return false; }) }] });
  };
  return el('div.stack-lg', {}, el('p.small.muted', { style: { margin: 0 }, text: `Students check in with the code on the screen at the venue. To mark or correct one yourself, choose the cell. ${plural(a.needed, 'session')} of ${a.sessions.length} needed to complete the event.` }),
    d.event.status === 'published' ? el('div.row.wrap', {}, a.sessions.filter(s => new Date(s.checkin.until) > new Date()).map(s => el('a.btn', { href: `#/events/manage/${d.event.id}/screen/${s.id}` }, icon('expand'), `Check-in screen: ${s.title}`))) : null,
    el('div.table-wrap', {}, el('table', {}, el('thead', {}, el('tr', {}, el('th', { text: 'Student' }), a.sessions.map(s => el('th', { text: s.title, title: span(s.starts_at, s.ends_at) })), el('th', { text: 'Requirement' }))),
      el('tbody', {}, a.people.map(p => el('tr', {}, personCell(p), a.sessions.map(s => { const m = p.marks[s.id]; const early = Date.now() < new Date(s.checkin.from).getTime(); return el('td', {}, el(`button.ev-mark${m ? `.${m.status}` : ''}`, { type: 'button', disabled: early, title: early ? `Opens ${moment(s.checkin.from)}` : 'Mark or correct', 'aria-label': `${p.name}, ${s.title}: ${m ? m.status : early ? 'not open yet' : 'not marked'}`, onclick: () => mark(p, s) }, m ? icon(m.status === 'present' ? 'check' : 'x') : null, m ? EVENT_STATUS[m.status][1] : early ? 'Not open yet' : 'Mark')); }), el('td', {}, p.completed ? el('span.badge.badge-green', { text: 'Met' }) : el('span.small.muted', { text: `${p.present} of ${a.needed}` }))))))),
    el('section.card', {}, sectionHead('Attendance log', { hint: 'Every check-in and correction. Entries cannot be edited or deleted.' }), log.length ? el('div.table-wrap', {}, el('table', {}, el('thead', {}, el('tr', {}, ['When', 'Student', 'Session', 'Change', 'By', 'Reason'].map(h => el('th', { text: h })))), el('tbody', {}, log.map(l => el('tr', {}, el('td.nowrap', { text: relative(l.at) }), el('td', { text: l.student }), el('td', { text: l.session }), el('td', { text: l.from ? `${l.from} to ${l.to}` : l.to }), el('td', { text: l.by }), el('td.small', { text: l.reason || '—' })))))) : el('p.small.muted', { text: 'Nothing recorded yet.' })));
}

async function certificatesTab(d, base) {
  const c = await api.get(`${base}/certificates`);
  if (!c.enabled) return el('div.card', {}, emptyState('award', 'No certificate for this event', 'Turn on "Award a certificate" when you edit the event.'));
  const may = d.access.issue && c.status === 'completed';
  const ready = c.rows.filter(r => r.completed_at && !r.certificate_code);
  const name = input('signatory_name', { value: c.signatory_name, maxlength: 100 }); const title = input('signatory_title', { value: c.signatory_title, maxlength: 100 });
  const issue = (ids) => async (ev) => { const r = await working(ev.currentTarget, () => api.post(`${base}/certificates`, { student_ids: ids, signatory_name: name.value, signatory_title: title.value }), fail); if (r) { toast(r.message); rerender(); } };
  const first = ready.filter(r => !r.revoked);
  return el('div.stack-lg', {}, el('section.card', {}, sectionHead('Issue certificates', { hint: `For students who attended at least ${c.needed} of ${plural(c.total_sessions, 'session')}` }),
    c.status !== 'completed' ? el('p.small.muted', { text: 'Certificates can be issued once the event has finished.' }) : !d.access.issue ? el('p.small.muted', { text: 'You need the "issue event certificates" permission to issue them.' })
      : [el('div.form-grid', {}, field('Signed by', name), field('Their position', title)), el('button.btn.btn-primary', { type: 'button', disabled: !first.length, onclick: issue() }, icon('award'), first.length ? `Issue ${plural(first.length, 'certificate')}` : 'Everyone has theirs')]),
  c.rows.length ? el('div.table-wrap', {}, el('table', {}, el('thead', {}, el('tr', {}, ['Student', 'Attended', 'Certificate', ''].map(h => el('th', { text: h })))), el('tbody', {}, c.rows.map(r => el('tr', {}, personCell(r), el('td', { text: `${r.present} of ${c.total_sessions}` }),
    el('td', {}, r.certificate_code ? el('span.mono.small', { text: r.certificate_code }) : el('span.small.muted', { text: r.completed_at ? (r.revoked ? 'Revoked. Can be issued again' : 'Ready to issue') : 'Requirement not met' })),
    el('td.right', {}, r.certificate_code ? el('button.btn.btn-sm', { type: 'button', text: 'View', disabled: !d.access.issue, onclick: () => openCertificate({ certificate_code: r.certificate_code, course_title: d.event.title, student_name: r.name, status: 'issued' }) }) : may && r.completed_at ? el('button.btn.btn-sm', { type: 'button', text: 'Issue', onclick: issue([r.student_id]) }) : null)))))) : el('div.card', {}, emptyState('users', 'No participants', 'Students with a confirmed place appear here.')));
}

function materialsTab(d, base) {
  const e = d.event; const open = !['cancelled', 'completed'].includes(e.status);
  const addSpeaker = async () => {
    const { experts } = await api.get('/events/manage/options').catch(x => { fail(x); return { experts: [] }; });
    const who = select('user_id', [['', 'Someone without an account'], ...experts.map(x => [x.id, `${x.name}, ${x.company}`])], '');
    const byName = el('div', {}, field('Name', input('name', { maxlength: 100 })), field('Organisation', input('organisation', { maxlength: 150 })), el('label.check', { style: { marginBottom: '12px' } }, input('confirmed', { type: 'checkbox' }), el('span', { text: 'They already accepted' })));
    who.addEventListener('change', () => byName.classList.toggle('hidden', !!who.value));
    const body = el('div', {}, experts.length ? field('Expert', who, 'Recruiters get the invitation in the portal and answer it themselves') : null, byName, field('Job title', input('title', { maxlength: 100 })), field('About them', textarea('bio', { rows: 3, maxlength: 800 })));
    const v = (n) => body.querySelector(`[name=${n}]`);
    modal({ title: 'Add a speaker', body, actions: [{ label: 'Cancel' }, { label: 'Add', variant: 'primary', onClick: () => api.post(`${base}/speakers`, { user_id: who.value || undefined, name: v('name').value, organisation: v('organisation').value, title: v('title').value, bio: v('bio').value, confirmed: v('confirmed').checked }).then(r => { toast(r.message); rerender(); return true; }).catch(x => { fail(x); return false; }) }] });
  };
  const addMaterial = () => {
    const kind = select('kind', [['file', 'A file'], ['link', 'A link']], 'file'); const file = input('file', { type: 'file', accept: '.pdf,.docx,.pptx,.txt,.png,.jpg,.jpeg,.webp' }); const url = input('url', { type: 'url', placeholder: 'https://' });
    const fileBox = field('File', file, 'PDF, Word, PowerPoint, text or picture, up to 20 MB'); const urlBox = field('Link', url); urlBox.classList.add('hidden');
    kind.addEventListener('change', () => { fileBox.classList.toggle('hidden', kind.value !== 'file'); urlBox.classList.toggle('hidden', kind.value !== 'link'); });
    const title = input('title', { maxlength: 150 }); const audience = select('audience', [['registered', 'Registered students'], ['everyone', 'Everyone who can see the event'], ['attended', 'Only students who attended']], 'registered');
    modal({ title: 'Add learning material', body: el('div', {}, field('Title', title), field('Kind', kind), fileBox, urlBox, field('Who can open it', audience)), actions: [{ label: 'Cancel' }, { label: 'Add', variant: 'primary', onClick: () => {
      const f = new FormData(); f.append('title', title.value); f.append('audience', audience.value);
      if (kind.value === 'link') f.append('url', url.value); else if (file.files[0]) f.append('file', file.files[0]);
      return api.uploadForm(`${base}/resources`, f).then(r => { toast(r.message); rerender(); return true; }).catch(x => { fail(x); return false; });
    } }] });
  };
  const drop = (path, title, message) => () => confirmAction({ title, message, confirmLabel: 'Remove', variant: 'danger', onConfirm: () => api.del(`${base}/${path}`).then(r => { toast(r.message); rerender(); }).catch(fail) });
  return el('div.dash', {}, el('section.card.span-6', {}, sectionHead('Speakers and experts', { hint: 'Students see a speaker once they have confirmed', action: open ? el('button.btn.btn-sm', { type: 'button', onclick: addSpeaker }, icon('plus'), 'Add') : null }),
    d.speakers.length ? el('div.ev-rows', {}, d.speakers.map(s => el('div.ev-row', {}, el('span.ev-row-main', {}, el('b', { text: s.name }), el('span.small.muted', { text: [s.title, s.organisation].filter(Boolean).join(', ') })),
      open && !s.user_id ? select('speaker_status', ['invited', 'confirmed', 'declined'].map(k => [k, EVENT_STATUS[k][1]]), s.status, { 'aria-label': `Answer of ${s.name}`, onchange: (ev) => api.patch(`${base}/speakers/${s.id}`, { status: ev.target.value }).then(r => toast(r.message)).catch(fail) }) : evBadge(s.status),
      open ? el('button.icon-btn', { type: 'button', 'aria-label': `Remove ${s.name}`, onclick: drop(`speakers/${s.id}`, 'Remove this speaker?', s.name) }, icon('trash')) : null))) : emptyState('mic', 'No speakers yet', 'Invite a recruiter from the portal, or add someone by name.')),
  el('section.card.span-6', {}, sectionHead('Learning materials', { action: e.status !== 'cancelled' ? el('button.btn.btn-sm', { type: 'button', onclick: addMaterial }, icon('plus'), 'Add') : null }),
    d.resources.length ? el('div.ev-rows', {}, d.resources.map(r => el('div.ev-row', {}, el('span.ev-row-main', {}, el('b', { text: r.title }), el('span.small.muted', { text: `${r.kind === 'file' ? `${r.original_name}, ${fileSize(r.file_size)}` : 'Link'} · ${{ everyone: 'everyone', registered: 'registered students', attended: 'students who attended' }[r.audience]}` })),
      r.kind === 'file' ? el('button.icon-btn', { type: 'button', 'aria-label': `Download ${r.title}`, onclick: () => api.download(`/events/resources/${r.id}/file`, r.original_name).catch(fail) }, icon('download')) : el('a.icon-btn', { href: r.url, target: '_blank', rel: 'noopener noreferrer', 'aria-label': `Open ${r.title}` }, icon('external')), el('button.icon-btn', { type: 'button', 'aria-label': `Remove ${r.title}`, onclick: drop(`resources/${r.id}`, 'Remove this material?', r.title) }, icon('trash'))))) : emptyState('book', 'No materials yet', 'Share slides, notes or links with the participants.')));
}

function messagesTab(d, base) {
  const can = ['published', 'completed'].includes(d.event.status);
  const form = el('form.card.span-5', {}, sectionHead('Send a message', { hint: 'Arrives as a portal notification' }), field('To', select('audience', [['registered', 'Registered students'], ['waitlisted', 'Waiting list'], ['attended', 'Students who attended']])), field('Title', input('title', { maxlength: 120 })), field('Message', textarea('body', { rows: 5, maxlength: 1000 })));
  const go = el('button.btn.btn-primary', { type: 'submit', disabled: !can }, icon('send'), 'Send');
  form.append(go, can ? '' : el('p.small.muted', { text: 'Messages can be sent once the event is published.' }));
  form.addEventListener('submit', async (ev) => { ev.preventDefault(); const v = (n) => form.querySelector(`[name=${n}]`).value; const r = await working(go, () => api.post(`${base}/messages`, { audience: v('audience'), title: v('title'), body: v('body') }), fail); if (r) { toast(r.message); rerender(); } });
  return el('div.dash', {}, form, el('section.card.span-7', {}, sectionHead('Sent for this event'), d.messages.length ? el('div.ev-rows', {}, d.messages.map(m => el('div.ev-row', {}, el('span.ev-row-main', {}, el('b', { text: m.title }), el('span.small', { text: m.body }), el('span.tiny.muted', { text: `${relative(m.created_at)} · ${plural(m.recipients, 'student')} · ${m.sent_by || 'sent automatically'}` }))))) : emptyState('send', 'Nothing sent', 'Announcements, changes and your messages are listed here.')));
}

async function feedbackTab(d, base) {
  const f = await api.get(`${base}/feedback`);
  if (!f.responses) return el('div.card', {}, emptyState('star', 'No feedback yet', d.event.status === 'completed' ? 'Students who attended were asked for feedback. Answers appear here without names.' : 'Students who attend are asked for feedback when the event ends.'));
  const bar = (label, v) => ({ label, pct: (v || 0) * 20, value: v ? `${v} of 5` : 'No answers' });
  return el('div.dash', {}, el('section.card.span-5', {}, sectionHead('Satisfaction', { hint: `${f.responses} of ${plural(f.attended, 'student')} who attended answered` }), el('div.row', { style: { gap: '10px', marginBottom: '14px' } }, el('b.ev-big', { text: String(f.rating) }), stars(f.rating)),
    barList([bar('Content', f.content), bar('Speaker', f.speaker), bar('Organisation', f.organisation)]), f.recommend_pct === null ? null : el('p.small', { style: { marginTop: '12px' }, text: `${f.recommend_pct}% would recommend it to a friend.` }), el('h3.ev-sub', { text: 'Ratings' }), barList(f.spread.map(s => ({ label: plural(s.rating, 'star'), pct: (s.count / f.responses) * 100, value: s.count })))),
  el('section.card.span-7', {}, sectionHead('Reviews', { hint: 'Shown without names' }), f.comments.length ? f.comments.map(c => el('blockquote.ev-quote', {}, stars(c.rating), el('p', { text: c.comment }))) : el('p.small.muted', { text: 'Nobody wrote a review.' })));
}

const STEP = { created: 'Created', submitted: 'Sent for approval', withdrawn: 'Withdrawn', approved: 'Approved', changes_requested: 'Changes requested', rejected: 'Rejected', published: 'Published', cancelled: 'Cancelled', completed: 'Finished' };
const historyTab = (d) => el('section.card', {}, sectionHead('History'), el('ol.ev-history', {}, d.history.map(h => el('li', {}, el('b', { text: STEP[h.action] || h.action }), el('span.small.muted', { text: `${h.actor || 'Automatically'} · ${relative(h.created_at)}` }), h.note ? el('p.small', { text: h.note }) : null))));

/* --------------------------------------------------- the check-in screen */
export async function eventScreenView({ params }) {
  const url = `/events/manage/${params.id}/sessions/${params.sid}/code`;
  const box = el('div.ev-screen', { 'aria-live': 'off' });
  const here = location.hash;
  let timer; let left = 0; let last = null;
  const alive = () => location.hash === here;
  const count = el('span');
  function paint(d) {
    last = d;
    const head = [d.event.title === d.session.title ? null : el('p.eyebrow', { text: d.event.title }), el('h1', { text: d.session.title }), el('p.muted', { text: span(d.session.starts_at, d.session.ends_at) })];
    if (!d.open) { box.replaceChildren(...head.filter(Boolean), emptyState('clock', 'Check-in is closed', `It is open from ${moment(d.window.from)} to ${moment(d.window.until)}, once the event is published.`)); return; }
    const pic = el('div.ev-qr'); pic.append(new DOMParser().parseFromString(d.qr, 'image/svg+xml').documentElement);
    box.replaceChildren(...head.filter(Boolean), pic, el('p.small', { text: 'Scan with your phone camera, or open the event in the portal and type:' }), el('p.ev-code.mono', { text: d.code }), el('div.row.wrap.ev-screen-foot', {}, el('b', { text: `${d.present} of ${d.registered} checked in` }), count));
  }
  async function tick() {
    if (!alive()) return clearInterval(timer);
    left -= 1;
    if (left <= 0) { left = 15; try { const d = await api.get(url); left = d.open ? Math.min(15, d.expires_in) : 30; if (alive()) { paint(d); expires = d.expires_in || 0; } } catch (e) { if (!last) box.replaceChildren(el('div.notice.notice-error', { text: e.message })); else count.textContent = 'Connection lost. Trying again…'; return null; } } else expires -= 1;
    if (last?.open) count.textContent = `New code in ${Math.max(1, expires)} seconds`;
    return null;
  }
  let expires = 0;
  box.append(loading()); setTimeout(tick, 0); timer = setInterval(tick, 1000);
  const page = el('div.page.ev.ev-screen-page', {}, el('div.row.between.wrap', {}, el('a.ev-back', { href: `#/events/manage/${params.id}?tab=attendance` }, icon('arrow-left'), 'Back to attendance'), el('div.row', {}, el('button.btn.btn-sm', { type: 'button', onclick: () => confirmAction({ title: 'Replace the code?', message: 'Use this if the code was shared outside the room. The code on the screen stops working at once.', confirmLabel: 'Replace code', onConfirm: () => api.post(url.replace(/code$/, 'reset')).then(r => { toast(r.message); left = 0; }).catch(fail) }) }, icon('refresh'), 'Replace code'), el('button.btn.btn-sm', { type: 'button', onclick: () => (document.fullscreenElement ? document.exitFullscreen() : box.requestFullscreen?.().catch(() => {})) }, icon('expand'), 'Full screen'))), box);
  return page;
}
