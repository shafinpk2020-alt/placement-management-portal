/* Career Development & Events Center: pieces every role's pages share. */
import { el, icon, input } from '../ui.js';
import { state } from '../store.js';

export const MODES = { campus: 'On campus', online: 'Online', hybrid: 'Campus and online' };
export const EVENT_STATUS = {
  draft: ['', 'Draft'], pending: ['badge-ochre', 'Waiting for approval'], changes_requested: ['badge-ochre', 'Changes requested'], rejected: ['badge-clay', 'Rejected'],
  approved: ['badge-ink', 'Approved'], published: ['badge-green', 'Published'], cancelled: ['badge-clay', 'Cancelled'], completed: ['badge-ink', 'Finished'],
  registered: ['badge-green', 'Registered'], waitlisted: ['badge-ochre', 'Waiting list'], removed: ['badge-clay', 'Removed'], invited: ['badge-ochre', 'Invited'],
  confirmed: ['badge-green', 'Confirmed'], declined: ['badge-clay', 'Declined'], issued: ['badge-green', 'Valid'], revoked: ['badge-clay', 'Revoked'],
  present: ['badge-green', 'Present'], absent: ['badge-clay', 'Absent']
};
export const evBadge = (key) => { const [cls, label] = EVENT_STATUS[key] || ['', key]; return el(`span.badge${cls ? `.${cls}` : ''}`, { text: label }); };

const day = (s, opts) => new Date(s).toLocaleDateString('en-IN', opts).replace(/, (\d{4})$/, ' $1');
const clock = (s) => new Date(s).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
const LONG = { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' };
/** "Mon, 4 Jan 2027, 10:00 am to 12:00 pm", or both days when it runs longer than one. */
export const span = (a, b) => (a.slice(0, 10) === b.slice(0, 10) ? `${day(a, LONG)}, ${clock(a)} to ${clock(b)}` : `${day(a, LONG)}, ${clock(a)} to ${day(b, LONG)}, ${clock(b)}`);
export const moment = (s) => `${day(s, { day: 'numeric', month: 'short', year: 'numeric' })}, ${clock(s)}`;
export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export const placeOf = (e) => (e.mode === 'online' ? 'Online' : `${e.venue || 'Venue to be announced'}${e.mode === 'hybrid' ? ' and online' : ''}`);
export const hostOf = (e) => e.company?.name || e.company_name || e.external?.organiser || e.organiser || 'M.E.S Kalladi College';

/** Picture, or the section's own colour and icon, with the date on top. */
export function eventBand(e, corner, spec = 'div.ev-band') {
  const icn = e.category?.icon || e.category_icon || 'calendar';
  return el(`${spec}.ev-${e.category?.track || e.track}`, {},
    e.banner_url ? el('img', { src: e.banner_url, alt: '', loading: 'lazy' }) : icon(icn),
    el('span.ev-date', {}, el('b', { text: day(e.starts_at, { day: 'numeric' }) }), el('span', { text: day(e.starts_at, { month: 'short' }) })),
    corner ? el('span.ev-corner', {}, corner) : null);
}
export const factLine = (glyph, text) => el('li', {}, icon(glyph), el('span', { text }));

/** How full it is, in words a student can act on. */
export function placesText(e) {
  if (e.external?.registration_url) return 'Register on the organiser\'s website';
  const r = e.registration;
  if (e.status === 'completed') return e.my_status === 'registered' ? 'You had a place at this event' : r.reason;
  if (e.my_status === 'registered') return 'Your place is confirmed';
  if (e.my_status === 'waitlisted') return 'You are on the waiting list';
  if (!r.open) return r.reason;
  if (r.waitlist) return 'Full. The waiting list is open';
  return r.places_left === null ? 'Places available' : `${plural(r.places_left, 'place')} left`;
}

export function eventCard(e) {
  const corner = e.my_status ? evBadge(e.my_status) : e.external ? el('span.badge.badge-ink', { text: e.external.type }) : null;
  return el('article.card.ev-card', {},
    eventBand(e, corner),
    el('div.ev-body', {},
      el('div.eyebrow', { text: e.category.name }),
      el('h3', {}, el('a', { href: `#/events/${e.id}`, text: e.title })),
      e.summary ? el('p.small.muted.ev-clamp', { text: e.summary }) : null,
      el('ul.ev-facts', {}, factLine('clock', span(e.starts_at, e.ends_at)), factLine(e.mode === 'online' ? 'video' : 'map-pin', placeOf(e)), factLine('building', hostOf(e))),
      e.skills?.length ? el('div.tag-list', {}, e.skills.slice(0, 4).map(s => el('span.badge', { text: s }))) : null,
      e.match ? matchWhy(e.match) : null),
    el('div.ev-foot', {}, el('span.small', { text: e.status === 'completed' ? 'Finished' : placesText(e) }), el('a.btn.btn-sm', { href: `#/events/${e.id}`, 'aria-label': `View ${e.title}`, text: 'View' })));
}

/** Every point behind a suggestion, on demand. */
function matchWhy(m) {
  return el('details.ev-why', {},
    el('summary', {}, icon('lightbulb'), el('span', { text: m.reasons[0] })),
    m.reasons.length > 1 ? el('ul', {}, m.reasons.slice(1).map(r => el('li', { text: r }))) : null,
    el('dl', {}, m.breakdown.map(b => el('div', {}, el('dt', { text: b.label }), el('dd', { text: `${b.got} of ${b.points}` })))),
    el('p.tiny.muted', { text: `Total ${m.score} of 100 points.` }));
}

export const sections = () => state.meta.event_sections || [];

export function subnav(tabs, active) {
  return el('nav.subnav', { 'aria-label': 'Events pages' }, tabs.map(([href, label]) => el(`a.subnav-pill${href === active ? '.active' : ''}`, { href, text: label, 'aria-current': href === active ? 'page' : null })));
}

export const stars = (n) => el('span.ev-stars', { role: 'img', 'aria-label': `${n} of 5 stars` }, [1, 2, 3, 4, 5].map(i => icon(i <= Math.floor(n) ? 'star-fill' : 'star')));
/** Five real radio buttons, so the keyboard works as it should. */
export function starInput(name, label, value, hint) {
  return el('fieldset.ev-rate', {}, el('legend', { text: label }), hint ? el('span.hint', { text: hint }) : null,
    el('div.ev-rate-row', {}, [5, 4, 3, 2, 1].map(n => {
      const id = `rate-${name}-${n}`;
      return [input(`rate_${name}`, { type: 'radio', id, value: String(n), checked: value === n, class: 'sr-only' }), el('label', { for: id, title: plural(n, 'star') }, icon('star-fill'), el('span.sr-only', { text: plural(n, 'star') }))];
    })));
}
export const readStars = (root, name) => Number(root.querySelector(`[name="rate_${name}"]:checked`)?.value) || null;

/** Runs a button's action once at a time and shows what went wrong. */
export async function working(btn, action, onError) {
  btn.disabled = true;
  try { return await action(); } catch (e) { onError(e); return null; } finally { btn.disabled = false; }
}
export const fileSize = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
