import { api } from '../api.js';
import { el, field, input, select, textarea, toast, modal, confirmAction, statusBadge, emptyState, icon } from '../ui.js';
import { avatar } from '../photo.js';
import { byDay, dayName, timeName, placeOf } from '../components/slot_picker.js';

const pad = (n) => String(n).padStart(2, '0');
const dayValue = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Recruiter page: open interview times for a drive's rounds and see who booked what. */
export async function interviewSlotsView({ params }) {
  const page = el('div.page');
  const url = `/interview-slots/drive/${params.id}`;

  async function load() {
    let d;
    try { d = await api.get(url); } catch (e) {
      page.replaceChildren(
        el('a.small.muted', { href: `#/recruiter/drives/${params.id}`, text: '← Back to drive' }),
        el('div.notice.notice-error', { style: { marginTop: '14px' }, text: e.message === 'That endpoint does not exist.' ? 'Interview times need the updated server. Restart the portal, then refresh this page.' : e.message })
      );
      return;
    }
    draw(d);
  }

  /* ------------------------------------------------ candidate tick list */
  function candidatePicker(list, ticked) {
    const boxes = list.map(c => el('label.check', {},
      el('input', { type: 'checkbox', value: c.id, checked: ticked(c) }),
      el('span', {}, el('b', { text: c.name }), el('span.small.muted', { text: ` · ${c.roll_no || 'No roll number'} · ${c.current_round || 'No round yet'}` }))
    ));
    const all = (on) => { boxes.forEach(b => { b.firstChild.checked = on; }); node.dispatchEvent(new Event('change')); };
    const node = el('div.slot-people', {},
      el('div.row.between', { style: { marginBottom: '6px' } },
        el('strong.small', { text: 'Who can book' }),
        list.length > 1 ? el('span.row', {},
          el('button.btn.btn-sm.btn-ghost', { type: 'button', text: 'Select all', onclick: () => all(true) }),
          el('button.btn.btn-sm.btn-ghost', { type: 'button', text: 'Clear', onclick: () => all(false) })) : null),
      list.length ? el('div.slot-people-list', { role: 'group', 'aria-label': 'Who can book' }, boxes)
        : el('p.small.muted', { style: { margin: 0 }, text: 'Everyone still in the process already has a time or an invitation for this round.' })
    );
    return { node, ids: () => boxes.map(b => b.firstChild).filter(i => i.checked).map(i => Number(i.value)) };
  }
  // Someone with a time already, or invited already, is not asked again.
  const askable = (d, round) => d.candidates.filter(c => !c.invited.includes(round) && !c.arranged.includes(round));
  const waitingFor = (d, round) => d.candidates.filter(c => c.invited.includes(round) && !c.arranged.includes(round));

  /* ------------------------------------------------ open times */
  function openForm(d, startRound) {
    const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);
    const round = select('round_name', d.rounds, startRound || d.rounds[0]);
    const day = input('date', { type: 'date', value: dayValue(tomorrow), min: dayValue(new Date()) });
    const from = input('from', { type: 'time', value: '10:00' });
    const to = input('to', { type: 'time', value: '13:00' });
    const length = input('duration_min', { type: 'number', min: 5, max: 480, value: 30 });
    const gap = input('break_min', { type: 'number', min: 0, max: 240, value: 0 });
    const places = input('capacity', { type: 'number', min: 1, max: 200, value: 1 });
    const mode = select('mode', [['campus', 'On campus'], ['online', 'Online'], ['office', 'At our office']], 'campus');
    const venue = input('venue', { placeholder: 'Seminar Hall / meeting link', maxlength: 200 });
    const note = textarea('note', { placeholder: 'For example: bring two copies of your resume.', maxlength: 500, rows: 2 });
    const sum = el('p.slot-sum', { role: 'status' });
    const people = el('div');
    let picker;

    const mins = (v) => { const [h, m] = String(v).split(':').map(Number); return h * 60 + m; };
    function summary() {
      const len = Number(length.value); const step = len + Number(gap.value || 0);
      const span = from.value && to.value ? mins(to.value) - mins(from.value) : 0;
      const n = len >= 5 && span >= len ? Math.floor((span - len) / step) + 1 : 0;
      const seats = n * Number(places.value || 0);
      const need = picker.ids().length + waitingFor(d, round.value).length;
      sum.textContent = n
        ? `This opens ${count(n, 'time')} with ${count(seats, 'place')} for ${count(need, 'candidate')}.${seats < need ? ' There are not enough places for everyone.' : ''}`
        : 'No interview fits between those times.';
      sum.classList.toggle('is-short', !n || seats < need);
    }
    function renderPeople() {
      picker = candidatePicker(askable(d, round.value), c => c.status !== 'applied' && c.current_round === round.value);
      picker.node.addEventListener('change', summary);
      const waiting = waitingFor(d, round.value).length;
      people.replaceChildren(picker.node, waiting ? el('p.small.muted', { style: { margin: '8px 0 0' }, text: `${count(waiting, 'candidate')} already invited and still without a time will be told as well.` }) : '');
      summary();
    }
    const body = el('div', {},
      field('Round', round),
      el('div.form-grid', {},
        field('Date', day), field('Minutes for each interview', length),
        field('From', from), field('Until', to),
        field('Break between interviews (minutes)', gap), field('Candidates at the same time', places, 'More than 1 for a panel or group round.'),
        field('Mode', mode), field('Venue or link', venue, 'A meeting link is shown only after booking.')
      ),
      field('Note for candidates (optional)', note),
      people, sum
    );
    round.addEventListener('change', renderPeople);
    [from, to, length, gap, places].forEach(n => n.addEventListener('input', summary));
    renderPeople();

    modal({
      title: 'Open interview times', body, width: '640px',
      actions: [{ label: 'Cancel' }, {
        label: 'Open times', variant: 'primary',
        onClick: async () => {
          try {
            const r = await api.post(url, {
              round_name: round.value, date: day.value, from: from.value, to: to.value, duration_min: length.value, break_min: gap.value,
              capacity: places.value, mode: mode.value, venue: venue.value.trim(), note: note.value.trim(), application_ids: picker.ids()
            });
            toast(r.message);
            load();
          } catch (e) { toast(e.message, 'error'); return false; }
        }
      }]
    });
  }

  function inviteForm(d, round) {
    const picker = candidatePicker(askable(d, round), () => false);
    modal({
      title: `Invite more candidates to ${round}`, body: picker.node,
      actions: [{ label: 'Cancel' }, {
        label: 'Send invitations', variant: 'primary',
        onClick: async () => {
          try { toast((await api.post(`${url}/invites`, { round_name: round, application_ids: picker.ids() })).message); load(); }
          catch (e) { toast(e.message, 'error'); return false; }
        }
      }]
    });
  }

  const cancelSlot = (s) => confirmAction({
    title: s.bookings.length ? 'Cancel this interview time?' : 'Remove this time?',
    message: s.bookings.length
      ? `${s.bookings.map(b => b.name).join(', ')} will be told that ${dayName(s.starts_at)} at ${timeName(s.starts_at)} is cancelled, and asked to choose another time.`
      : `${dayName(s.starts_at)} at ${timeName(s.starts_at)} will no longer be offered to candidates.`,
    confirmLabel: s.bookings.length ? 'Cancel this time' : 'Remove', variant: 'danger',
    onConfirm: async () => {
      try { toast((await api.del(`/interview-slots/${s.id}`)).message); } catch (e) { toast(e.message, 'error'); }
      load();
    }
  });

  /* ------------------------------------------------ one round */
  const slotRow = (s) => el('div.slot-row', {},
    el('div.slot-when', {}, el('strong', { text: timeName(s.starts_at) }), el('span.small.muted', { text: `${s.duration_min} min` })),
    el('div.slot-who', {},
      s.bookings.length
        ? el('div.row.wrap', { style: { gap: '6px 14px' } }, s.bookings.map(b => el('span.row', { style: { gap: '7px' } }, avatar(b.student_id, b.name, 'div.avatar.avatar-sm'), el('span', { text: b.name }))))
        : el('span.muted', { text: s.past ? 'Nobody booked this time' : 'Open' }),
      el('div.small.muted.slot-place', { text: placeOf(s) })
    ),
    s.capacity > 1 ? el('span.badge', { text: `${s.bookings.length} of ${s.capacity}` }) : null,
    s.past ? null : el('button.icon-btn', { type: 'button', 'aria-label': `${s.bookings.length ? 'Cancel' : 'Remove'} ${dayName(s.starts_at)} at ${timeName(s.starts_at)}`, onclick: () => cancelSlot(s) }, icon('x'))
  );

  function roundCard(d, round) {
    const slots = d.slots.filter(s => s.round_name === round);
    const next = slots.filter(s => !s.past);
    const past = slots.filter(s => s.past);
    const waiting = waitingFor(d, round);
    const free = next.reduce((n, s) => n + Math.max(0, s.capacity - s.bookings.length), 0);
    const booked = next.reduce((n, s) => n + s.bookings.length, 0);
    const days = (list) => byDay(list).map(([day, items]) => el('div.slot-block', {}, el('h4', { text: day }), items.map(slotRow)));

    return el('section.card', { 'aria-label': round },
      el('div.card-head', {},
        el('div', {}, el('h2', { text: round }),
          el('p.small.muted.card-hint', { text: `${booked} booked · ${count(free, 'place')} open · ${waiting.length} still to choose` })),
        el('div.row.wrap', {},
          next.length && askable(d, round).length ? el('button.btn.btn-sm', { type: 'button', text: 'Invite more', onclick: () => inviteForm(d, round) }) : null,
          el('button.btn.btn-sm', { type: 'button', text: 'Add times', onclick: () => openForm(d, round) }))
      ),
      waiting.length > free ? el('div.notice.notice-warn', { style: { marginBottom: '14px' }, text: `${count(waiting.length, 'candidate')} still to choose, but only ${count(free, 'place')} open. Add more times.` }) : null,
      next.length ? days(next) : el('p.muted', { style: { margin: 0 }, text: 'No upcoming times for this round.' }),
      waiting.length ? el('div.slot-block', {}, el('h4', { text: 'Still to choose a time' }),
        el('div.row.wrap', { style: { gap: '8px' } }, waiting.map(c => el('span.badge', { text: c.name })))) : null,
      past.length ? el('details.slot-past', {}, el('summary', { text: `Earlier times (${past.length})` }), days(past)) : null
    );
  }

  function draw(d) {
    const used = d.rounds.filter(r => d.slots.some(s => s.round_name === r) || waitingFor(d, r).length);
    page.replaceChildren(
      el('a.small.muted', { href: `#/recruiter/drives/${d.drive.id}`, text: '← Back to drive' }),
      el('div.page-head.row.between.wrap', { style: { marginTop: '14px', gap: '14px' } },
        el('div', { style: { minWidth: 0, flex: '1 1 260px' } },
          el('div.row.wrap', {}, el('h1', { text: 'Interview times' }), statusBadge(d.drive.status)),
          el('p.muted', { text: `${d.drive.title} · ${d.drive.company_name}` }),
          el('p.muted', { text: 'Open the times you are free, and candidates choose their own.' })),
        d.candidates.length && used.length ? el('button.btn.btn-primary', { type: 'button', text: 'Open times', onclick: () => openForm(d) }) : null
      ),
      used.length
        ? el('div.stack', {}, used.map(r => roundCard(d, r)))
        : d.candidates.length
          ? emptyState('calendar', 'No interview times yet', 'Choose a round, a day and the hours you are free. Each candidate you invite books one time, and nobody can be double-booked.',
            el('button.btn.btn-primary', { type: 'button', text: 'Open times', onclick: () => openForm(d) }))
          : emptyState('users', 'No candidates to interview yet', 'Interview times can be opened once students have applied to this drive.',
            el('a.btn', { href: `#/recruiter/drives/${d.drive.id}/applicants`, text: 'See candidates' }))
    );
  }

  await load();
  return page;
}
