import { el, icon, date } from '../ui.js';

const PIECES = 70;
const LASTS = 3600;      // ms, the longest fall plus its delay
const COLOURS = ['var(--series-1)', 'var(--series-2)', 'var(--series-3)', 'var(--series-4)', 'var(--series-5)'];
const between = (a, b) => a + Math.random() * (b - a);

/** One burst of confetti over the page. It takes no clicks and removes itself. */
function confetti() {
  const layer = el('div.confetti', { 'aria-hidden': 'true' }, Array.from({ length: PIECES }, (_, i) => el('i', {
    style: {
      left: `${between(2, 98)}%`,
      background: COLOURS[i % COLOURS.length],
      '--drift': `${between(-90, 90)}px`,
      '--turn': `${between(360, 1080)}deg`,
      '--fall': `${between(1900, 2900)}ms`,
      '--wait': `${between(0, 600)}ms`
    }
  })));
  const remove = () => { layer.remove(); window.removeEventListener('hashchange', remove); };
  window.addEventListener('hashchange', remove);
  setTimeout(remove, LASTS);
  document.body.append(layer);
}

/**
 * Celebrates an offer the first time its student opens it on this device.
 * `card` is the offer card. Offers released again count as new. Readers who
 * ask their system for less motion get the card without the animation.
 */
export function celebrateOffer(card, application, events) {
  const released = events.filter(e => e.to_status === 'offered' && e.from_status !== 'offered').pop();
  const KEY = `meskc.offer-seen.${application.id}.${released?.id ?? 0}`;
  try { if (localStorage.getItem(KEY)) return; } catch { return; }   // without storage it would replay on every visit

  // The page is put on screen after this runs, and may be in a background tab.
  let tries = 0;
  const start = () => {
    if (!card.isConnected) { if (tries++ < 60) setTimeout(start, 50); return; }
    if (document.hidden) return document.addEventListener('visibilitychange', start, { once: true });
    try { localStorage.setItem(KEY, '1'); } catch { /* storage is full */ }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    card.classList.add('celebrate');
    confetti();
  };
  setTimeout(start, 50);
}

/** The road from offer to first day. Steps already behind the student are ticked. */
export function whatHappensNext(a, letter) {
  const accepted = a.status === 'hired';
  const n = new Date();
  const today = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
  const late = letter?.respond_by && letter.respond_by < today;

  const steps = [
    letter
      ? { title: 'Read your offer letter', text: accepted ? 'You can still download it from this page.' : 'Check the pay, joining date, bond and terms before you decide.', done: accepted }
      : { title: 'Wait for your offer letter', text: `${a.company_name} has not sent it yet. You get a notification when it arrives.`, waiting: true },
    accepted
      ? { title: 'You are hired', text: `${a.company_name} · ${a.title}`, done: true }
      : {
        title: late ? `Reply now: the date was ${date(letter.respond_by)}` : letter?.respond_by ? `Reply by ${date(letter.respond_by)}` : 'Accept or decline',
        text: 'Use the buttons above. Accepting is final, so ask your questions first.', late
      },
    {
      title: accepted ? 'Your placement is recorded' : 'If you accept, your placement is recorded',
      text: accepted ? 'Your other active applications were withdrawn, and you cannot apply to more drives.'
        : 'Your other active applications are withdrawn for you. If you decline, they carry on.', done: accepted
    },
    letter?.joining_date
      ? { title: `Join on ${date(letter.joining_date)}`, text: [letter.designation, letter.location].filter(Boolean).join(' · '), done: accepted && letter.joining_date < today }
      : { title: 'Get your joining date', text: `${a.company_name} confirms the date and place with you.` }
  ];
  // The first step still open is the one to act on; waiting for a letter does not hold up a reply.
  const now = steps.find(s => !s.done && !s.waiting) || null;

  return el('section.card.offer-next', { 'aria-labelledby': 'offer-next-title' },
    el('h3', { id: 'offer-next-title', text: 'What happens next' }),
    el('ol.offer-steps', {}, steps.map((s, i) => el('li', { class: [s.done ? 'done' : '', s === now ? 'now' : '', s.late ? 'late' : ''].filter(Boolean).join(' ') || null, 'aria-current': s === now ? 'step' : null },
      el('span.offer-dot', { 'aria-hidden': 'true' }, s.done ? icon('check') : String(i + 1)),
      el('div', {}, el('b', { text: s.title }), s.done ? el('span.sr-only', { text: ' (done)' }) : null, s.text ? el('p', { text: s.text }) : null)
    ))),
    el('p.small.muted.offer-ask', {}, 'Questions about the offer? ', el('a', { href: '#/helpdesk', text: 'Ask the help desk' }))
  );
}
