import { api } from '../api.js';
import { el, icon, toast, confirmAction, dateTime } from '../ui.js';

/** "Friday, 2 January" and "10:30 am", for a stored '2027-01-02T10:30'. */
export const dayName = (at) => new Date(at).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
export const timeName = (at) => new Date(at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });
export const MODES = { campus: 'On campus', online: 'Online', office: 'At the company office' };
export const placeOf = (s) => [MODES[s.mode] || s.mode, s.venue].filter(Boolean).join(' · ');

/** Splits a list already in time order into [day, items] pairs. */
export function byDay(slots) {
  const days = new Map();
  for (const s of slots) {
    const key = s.starts_at.slice(0, 10);
    if (!days.has(key)) days.set(key, []);
    days.get(key).push(s);
  }
  return [...days.values()].map(list => [dayName(list[0].starts_at), list]);
}

/**
 * One card for a round the student was asked to book. `reload` redraws the page
 * after a change, or after someone else takes the chosen time.
 */
export function slotCard(round, reload) {
  const b = round.booking;
  let chosen = null;

  const send = async (button, work) => {
    button.disabled = true;
    try { toast((await work()).message); } catch (e) { toast(e.message, 'error'); }
    reload();
  };

  const book = el('button.btn.btn-primary', {
    type: 'button', disabled: true, text: b ? 'Move my interview' : 'Book this time',
    onclick: () => chosen && send(book, () => api.post(`/interview-slots/${chosen.id}/book`, {}))
  });
  const picked = el('p.small.muted.slot-picked', { role: 'status', text: 'Select a time to continue.' });

  const option = (s) => {
    const why = !s.places_left ? 'Full' : s.clash ? 'Clashes with another interview' : null;
    return el('label.slot', { class: why ? 'is-off' : '' },
      el('input', {
        type: 'radio', name: `slot-${round.round_name}`, value: s.id, disabled: !!why,
        onchange: () => {
          chosen = s;
          book.disabled = false;
          picked.textContent = `${dayName(s.starts_at)} at ${timeName(s.starts_at)}, ${s.duration_min} minutes. ${placeOf(s)}.`;
        }
      }),
      el('span.slot-time', { text: timeName(s.starts_at) }),
      el('span.slot-note', { text: why || (s.places_left === 1 ? '1 place left' : `${s.places_left} places left`) })
    );
  };

  const others = round.slots.filter(s => s.id !== b?.slot_id);
  const chooser = () => el('div', {},
    byDay(others).map(([day, list]) => el('fieldset.slot-day', {}, el('legend', { text: day }), el('div.slot-grid', {}, list.map(option)))),
    el('div.slot-foot', {}, picked, book)
  );

  if (!b) {
    return el('section.card.slot-card', { 'aria-label': `Choose a time for ${round.round_name}` },
      el('h3', { text: `Choose your time for ${round.round_name}` }),
      others.length
        ? [el('p.small.muted', { text: `First come, first served. You can change your time up to ${round.change_hours} hours before it starts.` }), chooser()]
        : el('p.small.muted', { style: { margin: 0 }, text: 'No times are open at the moment. You will get a notification when the company opens more.' })
    );
  }

  const more = el('div', { style: { display: 'none' } }, others.length ? chooser() : null);
  const change = el('button.btn', {
    type: 'button', text: 'Change time', 'aria-expanded': 'false',
    onclick: () => {
      const open = more.style.display === 'none';
      more.style.display = open ? '' : 'none';
      change.setAttribute('aria-expanded', String(open));
    }
  });
  return el('section.card.slot-card', { 'aria-label': `Your ${round.round_name} time` },
    el('div.row', { style: { alignItems: 'flex-start', gap: '14px' } },
      el('span.link-ico', { 'aria-hidden': 'true' }, icon('calendar')),
      el('div', { style: { minWidth: 0 } },
        el('h3', { text: `${round.round_name}: ${dateTime(b.starts_at)}` }),
        el('p.small.muted', { style: { margin: '4px 0 0', overflowWrap: 'anywhere' }, text: `${b.duration_min} minutes · ${placeOf(b)}` }),
        b.note ? el('p.small', { style: { margin: '8px 0 0', whiteSpace: 'pre-wrap' }, text: b.note }) : null
      )
    ),
    b.can_change
      ? el('div.row.wrap', { style: { marginTop: '14px' } },
        others.length ? change : null,
        el('button.btn.btn-danger', {
          type: 'button', text: 'Cancel booking',
          onclick: (e) => {
            const button = e.currentTarget;
            confirmAction({
              title: 'Cancel this booking?',
              message: `Your place on ${dateTime(b.starts_at)} opens up for someone else. You still need to choose another time for ${round.round_name}.`,
              confirmLabel: 'Cancel booking', variant: 'danger',
              onConfirm: () => { send(button, () => api.del(`/interview-slots/${b.slot_id}/booking`)); }
            });
          }
        }))
      : el('p.small.muted', { style: { margin: '12px 0 0' }, text: `It starts in less than ${round.change_hours} hours, so it can no longer be changed here. Contact the placement cell if you cannot attend.` }),
    more
  );
}
