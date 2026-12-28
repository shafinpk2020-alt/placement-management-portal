/* Career Development & Events Center: the student's pages. */
import { api } from '../api.js';
import { el, icon, field, input, select, textarea, toast, confirmAction, emptyState, pageHead, sectionHead, sectionTitle, linkRow, loading, scoreRing, date } from '../ui.js';
import { kpi } from '../charts.js';
import { navigate } from '../router.js';
import { certificateImage, certificateActions, certificatePaths, openCertificate } from './academy_common.js';
import {
  eventCard, eventBand, evBadge, factLine, span, moment, plural, placeOf, hostOf, placesText, subnav, stars, starInput, readStars, working, fileSize, sections, MODES
} from './events_common.js';

import { pagedList } from '../components/paged_list.js';

const TABS = [['#/events', 'Overview'], ['#/events/browse', 'Find events'], ['#/events/registrations', 'My registrations'], ['#/events/activities', 'My career activities'], ['#/events/certificates', 'Certificates']];
const fail = (e) => toast(e.message, 'error');
const rerender = () => window.dispatchEvent(new Event('hashchange'));

/* --------------------------------------------------------------- overview */
export async function eventsHubView() {
  const d = await api.get('/events/overview');
  const a = d.activity;
  return el('div.page.ev', {},
    pageHead({ hero: true, eyebrow: 'Career development and events', title: 'Career Development & Events Center', lede: 'Find seminars, workshops, visits and competitions, and build skills your college can confirm.',
      actions: [el('a.btn.btn-primary', { href: '#/events/browse' }, icon('search'), 'Find events'), el('a.btn', { href: '#/events/checkin' }, icon('check-circle'), 'Check in')] }),
    subnav(TABS, '#/events'),
    el('div.kpis.ev-four', {},
      kpi({ glyph: 'calendar-clock', label: 'Coming up for you', value: a.upcoming, detail: a.upcoming ? 'Registered or waiting' : 'Nothing booked', href: '#/events/registrations' }),
      kpi({ glyph: 'user-check', label: 'Events attended', value: a.attended, detail: 'Confirmed attendance', tone: 'green', href: '#/events/activities' }),
      kpi({ glyph: 'award', label: 'Certificates', value: a.certificates, detail: 'Anyone can verify them', tone: 'amber', href: '#/events/certificates' }),
      kpi({ glyph: 'shield', label: 'Verified skills', value: a.skills, detail: 'From completed events', tone: 'violet', href: '#/events/activities' })),
    d.next.length ? el('section.section', {}, sectionTitle('Your next events'), el('div.ev-grid', {}, d.next.map(eventCard))) : null,
    el('section.section', {}, sectionTitle('Suggested for you', d.recommended.length ? 'Chosen by fixed rules from your target job, skills, interests and past events. Open the reason on a card to see its points.' : null, el('a.btn.btn-sm', { href: '#/events/activities?edit=goals', text: 'Set career goals' })),
      d.recommended.length ? el('div.ev-grid', {}, d.recommended.map(eventCard))
        : el('div.card', {}, emptyState('target', 'No suggestions yet', d.based_on.target_role || d.based_on.interests?.length ? 'No upcoming event matches your goals and skills. New events are checked each time you open this page.' : 'Tell us the job you want and your interests, and matching events appear here.'))),
    el('section.section', {}, sectionTitle('Sections'),
      el('div.ev-sections', {}, d.categories.map(c => el(`a.card.ev-section.ev-${c.track}`, { href: `#/events/c/${c.slug}` },
        el('span.ev-section-ico', {}, icon(c.icon)), el('span', {}, el('b', { text: c.name }), el('span.small.muted', { text: c.description }), el('span.small.ev-count', { text: c.upcoming ? `${c.upcoming} upcoming` : 'Nothing upcoming' })))))),
    el('section.section', {}, sectionTitle('Starting soon', null, d.soon.length ? el('a.btn.btn-sm', { href: '#/events/browse', text: 'See all' }) : null),
      d.soon.length ? el('div.ev-grid', {}, d.soon.map(eventCard)) : el('div.card', {}, emptyState('calendar', 'No events yet', 'Published events appear here, and you get a notification when a new one suits you.'))));
}

/* -------------------------------------------------------------- discovery */
export async function eventsBrowseView({ params, query }) {
  const slug = params.slug || query.category || '';
  const section = sections().find(s => s.slug === slug);
  const f = { q: query.q || '', category: slug, mode: query.mode || '', when: query.when || '', sort: query.sort || '', from: query.from || '', to: query.to || '', eligible: query.eligible || '' };
  const box = el('div');
  const { load } = pagedList(box, {
    waiting: 'Finding events…',
    address: () => `/events?${new URLSearchParams(Object.entries(f).filter(([, v]) => v))}`, rows: 'events',
    draw: (events, d) => [el('p.small.muted', { text: plural(d.total, 'event') }), el('div.ev-grid', {}, events.map(eventCard))],
    empty: () => el('div.card', {}, emptyState('search', 'No events found', f.q || f.mode || f.from || f.to || f.eligible ? 'Try fewer filters.' : f.when === 'past' ? 'Finished events appear here.' : 'New events appear here as soon as they are published.'))
  });
  let timer;
  const set = (key) => (ev) => { f[key] = ev.target.type === 'checkbox' ? (ev.target.checked ? 'true' : '') : ev.target.value; clearTimeout(timer); timer = setTimeout(load, key === 'q' ? 300 : 0); };
  load();
  return el('div.page.ev', {},
    pageHead({ eyebrow: 'Career development and events', title: section ? section.name : 'Find events', lede: section ? section.description : 'Search every seminar, workshop, visit, competition and programme.' }),
    subnav(TABS, '#/events/browse'),
    el('div.card.section.ev-filters', {}, el('div.filters.filters-many', {},
      input('q', { type: 'search', placeholder: 'Search by title, skill or company', 'aria-label': 'Search events', value: f.q, oninput: set('q') }),
      section ? null : select('category', [['', 'All sections'], ...sections().map(s => [s.slug, s.name])], f.category, { 'aria-label': 'Section', onchange: set('category') }),
      select('mode', [['', 'Any place'], ...Object.entries(MODES)], f.mode, { 'aria-label': 'Place', onchange: set('mode') }),
      select('when', [['', 'Upcoming'], ['past', 'Finished']], f.when, { 'aria-label': 'When', onchange: set('when') }),
      select('sort', [['', 'Date'], ['popular', 'Most popular'], ['newest', 'Newest first']], f.sort, { 'aria-label': 'Sort by', onchange: set('sort') }),
      el('label.ev-datef', {}, el('span.small.muted', { text: 'From' }), input('from', { type: 'date', value: f.from, onchange: set('from') })),
      el('label.ev-datef', {}, el('span.small.muted', { text: 'To' }), input('to', { type: 'date', value: f.to, onchange: set('to') })),
      el('label.check', {}, input('eligible', { type: 'checkbox', checked: !!f.eligible, onchange: set('eligible') }), el('span', { text: 'Only events I can join' })))),
    box);
}

/* -------------------------------------------------------------- one event */
export async function eventDetailView({ params }) {
  const d = await api.get(`/events/${params.id}`);
  const e = d.event;
  const reg = d.registration;
  const active = reg && ['registered', 'waitlisted'].includes(reg.my_status);
  const openSession = e.my_status === 'registered' ? d.sessions.find(s => s.checkin.open && s.attendance !== 'present') : null;

  const act = (fn, done) => async (ev) => { const r = await working(ev.currentTarget, fn, (x) => { fail(x); if (x.status === 409) rerender(); }); if (r) { toast(r.message); done?.(); rerender(); } };
  const share = e.company && !e.external ? input('share', { type: 'checkbox' }) : null;
  const joinCard = el('section.card.ev-join', {},
    el('div.row.between.wrap', {}, el('h2', { text: active ? 'Your registration' : 'Registration' }), e.status === 'cancelled' ? evBadge('cancelled') : e.my_status ? evBadge(e.my_status) : null),
    e.status === 'cancelled' ? el('p.small', { text: `Cancelled. ${e.review_note}` }) : el('p', { text: placesText(e) }),
    reg?.position ? el('p.small.muted', { text: `You are number ${reg.position} on the waiting list. If a place opens you get it automatically, with a notification.` }) : null,
    e.status === 'published' && !e.external?.registration_url ? el('p.small.muted', { text: `Closes ${moment(e.reg_deadline)}` }) : null,
    d.eligibility.checks.length ? el('ul.ev-checks', {}, d.eligibility.checks.map(c => el(`li.${c.ok ? 'ok' : 'no'}`, {}, icon(c.ok ? 'check-circle' : 'x'), el('span', {}, el('b', { text: `${c.label}: ` }), c.detail)))) : null,
    e.eligibility_note ? el('p.small', { text: e.eligibility_note }) : null,
    d.clash && !active ? el('div.notice.notice-warn', {}, 'At the same time as ', el('a', { href: `#/events/${d.clash.id}`, text: d.clash.title }), ', which you registered for.') : null,
    openSession ? checkinForm(e.id, `Check in to ${openSession.title}`) : null,
    e.external?.registration_url ? el('a.btn.btn-primary.btn-block', { href: e.external.registration_url, target: '_blank', rel: 'noopener noreferrer' }, icon('external'), 'Register on their website')
      : !active && reg?.my_status !== 'removed' && e.registration.open ? el('div.stack-sm', {},
        share ? el('label.check', {}, share, el('span', { text: `Let ${e.company.name} see my name, department, programme and batch. Never your email, phone or marks.` })) : null,
        el('button.btn.btn-primary.btn-block', { type: 'button', disabled: !d.eligibility.eligible, onclick: act(() => api.post(`/events/${e.id}/register`, { share_profile: !!share?.checked })) }, icon('user-check'), e.registration.waitlist ? 'Join the waiting list' : 'Register')) : null,
    reg?.my_status === 'removed' ? el('p.small', { text: 'The organiser removed your registration. Contact the placement cell to be added again.' }) : null,
    e.meeting_url ? el('a.btn.btn-primary.btn-block', { href: e.meeting_url, target: '_blank', rel: 'noopener noreferrer' }, icon('video'), 'Join online') : e.has_meeting && !active && e.status === 'published' ? el('p.small.muted', { text: 'The meeting link appears here once your place is confirmed.' }) : null,
    active && e.status === 'published' && !d.sessions.some(s => s.attendance === 'present') && new Date(e.starts_at) > new Date() ? el('button.btn.btn-block', { type: 'button', onclick: () => confirmAction({
      title: 'Cancel your registration?', message: 'Your place goes to the next student on the waiting list. You can register again while places are left.', confirmLabel: 'Cancel registration', variant: 'danger',
      onConfirm: () => api.del(`/events/${e.id}/register`).then(r => { toast(r.message); rerender(); }).catch(fail) }) }, 'Cancel registration') : null);

  return el('div.page.ev', {},
    el('a.ev-back', { href: '#/events/browse' }, icon('arrow-left'), 'All events'),
    el('header.card.ev-hero', {}, eventBand(e, e.external ? el('span.badge.badge-ink', { text: `External: ${e.external.type}` }) : null, 'div.ev-band.ev-band-lg'),
      el('div.ev-hero-text', {}, el('div.eyebrow', { text: e.category.name }), el('h1', { text: e.title }), e.summary ? el('p.muted', { text: e.summary }) : null,
        el('ul.ev-facts.wide', {}, factLine('clock', span(e.starts_at, e.ends_at)), factLine(e.mode === 'online' ? 'video' : 'map-pin', `${placeOf(e)}`), factLine('building', hostOf(e)), e.hours ? factLine('calendar-clock', `${plural(d.sessions.length, 'session')}, ${plural(e.hours, 'hour')}`) : null))),
    el('div.grid.grid-side', {},
      el('div.stack-lg', {},
        e.description ? el('section.card', {}, sectionHead('About'), el('p.ev-text', { text: e.description })) : null,
        el('section.card', {}, sectionHead('Schedule', { hint: e.certificate_enabled ? `Attend ${e.needed} of ${plural(d.sessions.length, 'session')} for the certificate` : null }),
          el('ul.ev-schedule', {}, d.sessions.map(s => el('li', {}, el('div', {}, el('b', { text: s.title }), el('span.small.muted', { text: [span(s.starts_at, s.ends_at), s.venue].filter(Boolean).join(' · ') })),
            s.attendance ? evBadge(s.attendance) : null,
            el('button.icon-btn', { type: 'button', 'aria-label': `Add ${s.title} to calendar`, onclick: () => api.download(`/events/sessions/${s.id}/calendar`, 'event.ics').catch(fail) }, icon('calendar')))))),
        e.skills.length ? el('section.card', {}, sectionHead('Skills', { hint: e.external?.registration_url ? 'What this event covers' : 'Added to your verified skills when you complete the event' }), el('div.tag-list', {}, e.skills.map(s => el('span.badge.badge-ink', { text: s })))) : null,
        d.speakers.length ? el('section.card', {}, sectionHead('Speakers'), el('ul.ev-people', {}, d.speakers.map(s => el('li', {}, el('span.link-ico', {}, icon('user')), el('div', {}, el('b', { text: s.name }), el('div.small.muted', { text: [s.title, s.organisation].filter(Boolean).join(', ') }), s.bio ? el('p.small', { text: s.bio }) : null))))) : null,
        d.resources.length ? el('section.card', {}, sectionHead('Learning materials'), el('div.link-list', {}, d.resources.map(materialRow))) : null,
        d.feedback.open ? feedbackCard(e, d.feedback.mine) : null,
        d.feedback.count ? el('section.card', {}, sectionHead('Reviews', { hint: `From ${plural(d.feedback.count, 'student')} who attended` }), el('div.row', { style: { gap: '10px' } }, el('b.ev-big', { text: d.feedback.average }), stars(d.feedback.average)),
          d.feedback.comments.map(c => el('blockquote.ev-quote', {}, stars(c.rating), el('p', { text: c.comment })))) : null),
      el('aside.stack', {}, joinCard,
        reg?.certificate_code ? el('section.card', {}, el('h2', { text: 'Your certificate' }), el('p.small.muted', { text: 'Issued and verified.' }), el('button.btn.btn-block', { type: 'button', onclick: () => openCertificate({ certificate_code: reg.certificate_code, course_title: e.title, status: 'issued' }) }, icon('award'), 'View certificate')) : null,
        e.external ? el('section.card', {}, el('h2', { text: 'External event' }), el('p.small', { text: `Run by ${e.external.organiser}. The placement cell reviewed it, but the organiser is responsible for it.` }), el('a.small', { href: e.external.source_url, target: '_blank', rel: 'noopener noreferrer' }, icon('external'), 'Event page')) : null)));
}

function materialRow(r) {
  if (r.locked) return el('div.link-row.ev-locked', {}, el('span.link-ico', {}, icon('lock')), el('span.link-main', {}, el('span.link-title', { text: r.title }), el('span.link-sub', { text: r.audience === 'attended' ? 'For students who attended' : 'For registered students' })));
  if (r.kind === 'link') return el('a.link-row', { href: r.url, target: '_blank', rel: 'noopener noreferrer' }, el('span.link-ico', {}, icon('external')), el('span.link-main', {}, el('span.link-title', { text: r.title }), el('span.link-sub', { text: new URL(r.url).hostname })), icon('arrow-right'));
  return linkRow({ glyph: 'file', title: r.title, sub: `${r.original_name} · ${fileSize(r.file_size)}`, onclick: () => api.download(`/events/resources/${r.id}/file`, r.original_name).catch(fail) });
}

function feedbackCard(e, mine) {
  const box = el('form.card', {}, sectionHead(mine ? 'Your feedback' : 'How was it?', { hint: 'Organisers see ratings and reviews without your name.' }),
    el('div.ev-rates', {}, starInput('rating', 'Overall', mine?.rating), starInput('content', 'Content', mine?.content), starInput('speaker', 'Speaker', mine?.speaker), starInput('organisation', 'Organisation', mine?.organisation)),
    field('Would you recommend it to a friend?', select('recommend', [['', 'No answer'], ['1', 'Yes'], ['0', 'No']], mine?.recommend ?? '')),
    field('Your review', textarea('comment', { rows: 3, maxlength: 1500, value: mine?.comment || '' })));
  const save = el('button.btn.btn-primary', { type: 'submit', text: mine ? 'Update feedback' : 'Send feedback' });
  box.append(save);
  box.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (!readStars(box, 'rating')) return toast('Choose an overall rating first.', 'error');
    const rec = box.querySelector('[name=recommend]').value;
    const r = await working(save, () => api.put(`/events/${e.id}/feedback`, { rating: readStars(box, 'rating'), content: readStars(box, 'content'), speaker: readStars(box, 'speaker'), organisation: readStars(box, 'organisation'), recommend: rec === '' ? null : rec === '1', comment: box.querySelector('[name=comment]').value }), fail);
    if (r) { toast(r.message); rerender(); }
    return null;
  });
  return box;
}

/* --------------------------------------------------------------- check-in */
function checkinForm(eventId, title, events) {
  const code = input('code', { placeholder: 'ABC234', maxlength: 8, autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', class: 'mono ev-code-input', 'aria-label': 'Check-in code' });
  const pick = events ? select('event', events.map(e => [e.id, e.title])) : null;
  const go = el('button.btn.btn-primary', { type: 'submit', text: 'Check in' });
  return el('form.ev-checkin', { onsubmit: async (ev) => {
    ev.preventDefault();
    const r = await working(go, () => api.post('/events/checkin', { event_id: pick ? Number(pick.value) : eventId, code: code.value }), fail);
    if (r) { toast(r.message); if (pick) navigate(`/events/${r.event.id}`); else rerender(); }
  } }, el('b', { text: title }), el('p.small.muted', { text: 'Scan the QR code on the screen, or type the six characters below it.' }), pick ? field('Event', pick) : null, el('div.row', {}, code, go));
}

/** Opened by scanning the code: checks in at once. Opened from the menu: asks for the typed code. */
export async function eventCheckinView({ params }) {
  let result = null;
  if (params.token) {
    try { result = { ok: true, ...(await api.post('/events/checkin', { token: params.token })) }; } catch (e) { result = { ok: !!e.payload?.already, message: e.message, event: e.payload?.event_id ? { id: e.payload.event_id } : null }; }
    // A reload must not send the old code again.
    history.replaceState(null, '', '#/events/checkin');
  }
  const mine = (await api.get('/events/me/registrations')).upcoming.filter(e => e.my_status === 'registered');
  return el('div.page.ev', {}, pageHead({ eyebrow: 'Career development and events', title: 'Check in', lede: 'Check-in opens 30 minutes before a session and closes 15 minutes after it.' }),
    result ? el(`section.card.section.ev-result.${result.ok ? 'ok' : 'no'}`, { role: 'status' }, icon(result.ok ? 'check-circle' : 'alert'), el('div', {}, el('h2', { text: result.ok ? 'Checked in' : 'Not checked in' }), el('p', { text: result.message }), result.event ? el('a.btn.btn-sm', { href: `#/events/${result.event.id}`, text: 'Open the event' }) : null)) : null,
    result?.ok ? null : el('section.card.ev-narrow', {}, mine.length ? checkinForm(null, 'Type the code', mine) : emptyState('calendar', 'No registered events', 'Register for an event first. Then you can check in when it starts.', el('a.btn.btn-primary', { href: '#/events/browse', text: 'Find events' }))));
}

/* ------------------------------------------------------- my registrations */
function regRow(r) {
  const facts = r.my_status === 'waitlisted' ? `Number ${r.position} on the waiting list` : r.status === 'completed' && r.my_status === 'registered' ? `Attended ${r.present} of ${plural(r.sessions, 'session')}` : null;
  return el('a.ev-row', { href: `#/events/${r.id}` },
    el('span.ev-date.flat', {}, el('b', { text: new Date(r.starts_at).getDate() }), el('span', { text: new Date(r.starts_at).toLocaleDateString('en-IN', { month: 'short' }) })),
    el('span.ev-row-main', {}, el('b', { text: r.title }), el('span.small.muted', { text: [span(r.starts_at, r.ends_at), placeOf(r)].join(' · ') }), facts ? el('span.small', { text: facts }) : null),
    r.completed ? el('span.badge.badge-green', { text: 'Completed' }) : evBadge(r.status === 'cancelled' ? 'cancelled' : r.my_status),
    r.status === 'completed' && r.present > 0 && !r.feedback_given ? el('span.badge.badge-ochre', { text: 'Give feedback' }) : null, icon('arrow-right'));
}
export async function eventRegistrationsView() {
  const d = await api.get('/events/me/registrations');
  return el('div.page.ev', {}, pageHead({ eyebrow: 'Career development and events', title: 'My registrations', lede: 'You get a reminder the day before and the hour before each session.' }), subnav(TABS, '#/events/registrations'),
    el('section.card.section', {}, sectionHead('Coming up', { hint: d.upcoming.length ? plural(d.upcoming.length, 'event') : null }), d.upcoming.length ? el('div.ev-rows', {}, d.upcoming.map(regRow)) : emptyState('calendar', 'Nothing booked', 'Events you register for appear here with their time, place and meeting link.', el('a.btn.btn-primary', { href: '#/events/browse', text: 'Find events' }))),
    d.past.length ? el('section.card', {}, sectionHead('Finished, cancelled and removed'), el('div.ev-rows', {}, d.past.map(regRow))) : null);
}

/* --------------------------------------------------- my career activities */
export async function eventActivitiesView({ query }) {
  const d = await api.get('/events/me/activities');
  const c = d.counts;
  const listId = 'ev-roles';
  const form = el('form.card', { id: 'goals' }, sectionHead('Career goals', { hint: 'Used only to suggest events to you' }),
    field('Target job', input('target_role', { value: d.goal_settings.target_role, maxlength: 100, list: listId, placeholder: 'Data Analyst' })), el('datalist', { id: listId }, d.roles.map(r => el('option', { value: r }))),
    field('Interests', input('interests', { value: d.goal_settings.interests, maxlength: 1000, placeholder: 'Analytics, public speaking' }), 'Separate them with commas'));
  const save = el('button.btn.btn-primary', { type: 'submit', text: 'Save goals' });
  form.append(save);
  form.addEventListener('submit', async (ev) => { ev.preventDefault(); const r = await working(save, () => api.put('/events/me/goals', { target_role: form.querySelector('[name=target_role]').value, interests: form.querySelector('[name=interests]').value }), fail); if (r) toast(r.message); });
  if (query.edit === 'goals') setTimeout(() => { form.scrollIntoView({ block: 'center' }); form.querySelector('input').focus({ preventScroll: true }); }, 80);

  return el('div.page.ev', {}, pageHead({ eyebrow: 'Career development and events', title: 'My career activities', lede: 'What you took part in, what it earned you, and what to do next. Only confirmed attendance counts.' }), subnav(TABS, '#/events/activities'),
    el('div.kpis', {},
      kpi({ glyph: 'user-check', label: 'Events attended', value: c.attended, detail: 'Checked in', show: 'Participation history' }), kpi({ glyph: 'settings', label: 'Workshops completed', value: c.workshops, detail: 'Attendance met', tone: 'green', show: 'Participation history' }),
      kpi({ glyph: 'trophy', label: 'Competitions', value: c.competitions, detail: 'Took part', tone: 'amber', show: 'Participation history' }), kpi({ glyph: 'award', label: 'Certificates', value: c.certificates, detail: 'Valid', tone: 'violet', href: '#/events/certificates' }),
      kpi({ glyph: 'calendar-clock', label: 'Coming up', value: c.upcoming, detail: 'Registered or waiting', href: '#/events/registrations' })),
    el('div.dash', {},
      el('section.card.span-5', {}, sectionHead('Career development progress', { hint: 'Average of the five goals below' }), el('div.ev-progress', {}, scoreRing(d.progress, { size: 'lg', label: 'of your goals' }),
        el('ul.ev-goals', {}, d.goals.map(g => el('li', {}, el('span', { text: g.label }), el('b', { text: `${g.value} of ${g.target}` }), el('span.progress-track', {}, el('i', { style: { width: `${g.pct}%` } }))))))),
      el('section.card.span-7', {}, sectionHead('Skills', { hint: 'Verified skills come from events you completed. The others are what you wrote in your profile.' }),
        el('h3.ev-sub', {}, icon('shield'), 'Verified by events'),
        d.verified_skills.length ? el('ul.ev-skills', {}, d.verified_skills.map(s => el('li', {}, el('span.badge.badge-green', { text: s.skill }), el('span.small.muted', { text: s.events.map(x => x.title).join(', ') })))) : el('p.small.muted', { text: 'Complete an event to add its skills here.' }),
        el('h3.ev-sub', {}, icon('pencil'), 'Added by you, not verified'),
        d.self_reported.length ? el('div.tag-list', {}, d.self_reported.map(s => el('span.badge', { text: s }))) : el('p.small.muted', {}, 'None yet. ', el('a', { href: '#/profile', text: 'Add skills in your profile' }), '.')),
      el('section.card.span-7', {}, sectionHead('Participation history'), d.history.length ? el('div.ev-rows', {}, d.history.map(regRow)) : emptyState('history', 'No history yet', 'Events you were registered for appear here once they finish.')),
      el('div.span-5.stack', {}, form, d.upcoming.length ? el('section.card', {}, sectionHead('Upcoming'), el('div.ev-rows', {}, d.upcoming.slice(0, 4).map(regRow))) : null)));
}

/* ----------------------------------------------------------- certificates */
export async function eventCertificatesView() {
  const d = await api.get('/events/me/certificates');
  return el('div.page.ev', {}, pageHead({ eyebrow: 'Career development and events', title: 'Certificates and achievements', lede: 'Download your event certificates and share their link. Anyone can check them with the ID or QR code.' }), subnav(TABS, '#/events/certificates'),
    d.waiting.length ? el('div.notice.notice-info.section', {}, 'You met the attendance requirement and the certificate has not been issued yet: ', d.waiting.map((w, i) => [i ? ', ' : '', el('a', { href: `#/events/${w.id}`, text: w.title })]), '.') : null,
    d.certificates.length ? el('div.ac-cert-grid', {}, d.certificates.map(c => {
      const shown = { ...c, course_title: c.event_title, completed_on: c.ends_on };
      return el(`article.card.ac-cert-card.${c.status}`, {},
        el('button.ac-cert-thumb', { type: 'button', 'aria-label': `Preview the certificate for ${c.event_title}`, onclick: () => openCertificate(shown) }, certificateImage(certificatePaths(c.certificate_code).svg, { alt: '' }), el('span.ac-cert-thumb-hint', {}, icon('eye'), 'Preview')),
        el('div.ac-cert-card-body', {}, el('div.row.between.wrap', {}, el('span.eyebrow', { text: c.category_name }), evBadge(c.status)), el('h3', { text: c.event_title }),
          el('dl.ac-cert-facts', {}, [['Certificate ID', c.certificate_code], ['Held on', c.starts_on === c.ends_on ? date(c.starts_on) : `${date(c.starts_on)} to ${date(c.ends_on)}`], ['Issued', date(c.issue_date)]].map(([k, v]) => el('div', {}, el('dt', { text: k }), el('dd', { text: v })))),
          c.status === 'revoked' ? el('div.notice.notice-error', { text: `Revoked: ${c.revoke_reason}` }) : null, certificateActions(shown, { compact: true })));
    })) : el('div.card', {}, emptyState('award', 'No certificates yet', 'Complete an event that awards a certificate. It appears here when the placement cell issues it.', el('a.btn.btn-primary', { href: '#/events/browse', text: 'Find events' }))),
    el('p.small.muted.section', {}, 'Course certificates are in the ', el('a', { href: '#/academy/certificates', text: 'Skill Academy' }), '.'));
}
