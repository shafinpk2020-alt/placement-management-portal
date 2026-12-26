import { el, icon, dateTime, sectionHead, linkRow } from '../ui.js';

const LIMIT = 5;
const HOUR = 3600000;

/** Whole calendar days from today to a moment: 0 is today, 1 is tomorrow. */
function daysUntil(at) {
  const day = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.round((day(at) - day(new Date())) / 86400000);
}
/** Accepts '2026-12-24', '2026-12-24T10:00' and '2026-12-24 10:00:00'. A bare date means the end of that day. */
function moment(value) {
  const s = String(value || '');
  const at = new Date(/^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s}T23:59:59` : s.replace(' ', 'T'));
  return Number.isNaN(at.getTime()) ? null : at;
}
const inDays = (n) => (n <= 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`);
const urgency = (n) => (n <= 1 ? 'badge-clay' : n <= 3 ? 'badge-ochre' : 'badge-ink');
const dueBadge = (n) => el(`span.badge.${urgency(n)}`, { text: n <= 0 ? 'Today' : n === 1 ? 'Tomorrow' : `${n} days` });

const PROFILE_FIELDS = [
  ['roll_no', 'roll number'], ['department', 'department'], ['programme', 'programme'], ['batch_year', 'batch'],
  ['cgpa', 'CGPA'], ['tenth_pct', 'Class 10 marks'], ['twelfth_pct', 'Class 12 marks'], ['skills', 'skills'], ['about', 'about you']
];

/**
 * What this student should do now, most pressing first. Built only from what
 * the dashboard has already loaded. Lower `rank` comes first; within a rank,
 * the nearer date does.
 */
export function nextSteps({ me, applications, drives, insights, assessments, tickets, academy, skillGaps }) {
  const s = me.student || {};
  const steps = [];
  const add = (rank, when, step) => steps.push({ rank, when, ...step });

  for (const a of applications.filter(x => x.status === 'offered')) {
    add(0, 0, {
      glyph: 'award', href: `#/applications/${a.id}`, title: `Reply to your offer from ${a.company_name}`,
      sub: `${a.title}. Accept or decline it on the application page.`, value: el('span.badge.badge-green', { text: 'Offer' })
    });
  }

  for (const v of insights?.slot_invites || []) {
    add(1, 0, {
      glyph: 'calendar', href: `#/applications/${v.application_id}`, title: `Choose your time for ${v.round_name}`,
      sub: `${v.company_name} · ${v.title}`, value: el('span.badge.badge-ochre', { text: `${v.open} open` })
    });
  }

  // Booking a round again adds a row, so only the latest booking of each counts.
  const booked = new Map();
  for (const i of insights?.interviews || []) {
    const key = `${i.application_id}|${i.round_name}`;
    if (!booked.has(key) || booked.get(key).id < i.id) booked.set(key, i);
  }
  for (const i of booked.values()) {
    const at = moment(i.scheduled_at);
    if (!at || at < Date.now() - HOUR) continue;
    const n = daysUntil(at);
    if (n > 7) continue;
    add(n <= 1 ? 1 : 3, at.getTime(), {
      glyph: 'calendar', href: `#/applications/${i.application_id}`, title: `${i.round_name} ${inDays(n)}`,
      sub: [i.company_name, dateTime(i.scheduled_at), i.venue || (i.mode === 'online' ? 'Online' : '')].filter(Boolean).join(' · '),
      value: dueBadge(n)
    });
  }

  if (!s.resume_path) {
    add(2, 0, {
      glyph: 'upload', href: '#/profile', title: 'Upload your resume',
      sub: 'You cannot apply to any drive without one.', value: el('span.badge.badge-clay', { text: 'Needed' })
    });
  }

  // One row for each of the two nearest drives, so deadlines never fill the list.
  drives.filter(d => d.status === 'open' && !d.my_status && d.apply_deadline)
    .map(d => ({ d, n: daysUntil(moment(d.apply_deadline)) }))
    .filter(x => x.n >= 0 && x.n <= 7)
    .sort((x, y) => x.n - y.n)
    .slice(0, 2)
    .forEach(({ d, n }) => add(n <= 1 ? 1 : 3, moment(d.apply_deadline).getTime(), {
      glyph: 'target', href: `#/drives/${d.id}`, title: `Apply to ${d.title}`,
      sub: `${d.company_name} · You qualify, and it closes ${inDays(n)}`, value: dueBadge(n)
    }));

  for (const t of tickets.filter(x => x.status === 'Pending').slice(0, 1)) {
    add(3, 0, { glyph: 'headset', href: `#/helpdesk/${t.id}`, title: 'The help desk is waiting for your reply', sub: t.subject });
  }

  for (const a of assessments.filter(x => x.in_progress_attempt_id).slice(0, 1)) {
    add(0, 1, {
      glyph: 'clipboard', href: `#/assessments/${a.id}`, title: `Finish ${a.title}`,
      sub: 'You have started this test and its clock is running.', value: el('span.badge.badge-clay', { text: 'In progress' })
    });
  }

  for (const x of academy?.deadlines || []) {
    const at = moment(x.due_at);
    if (!at || at < Date.now()) continue;
    const n = daysUntil(at);
    if (n > 7) continue;
    add(n <= 1 ? 1 : 3, at.getTime(), { glyph: 'cap', href: `#/academy/courses/${x.course_id}`, title: x.title, sub: `${x.course}, due ${inDays(n)}`, value: dueBadge(n) });
  }

  const missing = PROFILE_FIELDS.filter(([k]) => !String(s[k] ?? '').trim() || String(s[k]) === '0').map(([, name]) => name);
  if (missing.length) {
    add(4, 0, {
      glyph: 'user-check', href: '#/profile', title: 'Complete your profile',
      sub: `Still to add: ${missing.slice(0, 3).join(', ')}${missing.length > 3 ? ` and ${missing.length - 3} more` : ''}.`, value: `${me.completeness}%`
    });
  }

  const course = academy?.continue;
  if (course?.next && !course.next.review) {
    // The next step can be a quiz, which is opened from the course page.
    const lesson = course.next.id;
    add(5, 0, { glyph: 'book', href: lesson ? `#/academy/learn/${lesson}` : `#/academy/courses/${course.course_id}`, title: `Continue ${course.title}`, sub: `Next ${lesson ? 'lesson' : 'quiz'}: ${course.next.title}`, value: `${Math.round(course.progress_pct || 0)}%` });
  }

  if (skillGaps.length) {
    add(6, 0, {
      glyph: 'trend', href: '#/recommendations?tab=skills', title: `Learn ${skillGaps.slice(0, 2).map(g => g.skill).join(' and ')}`,
      sub: `Drives that suit you ask for ${skillGaps.length > 1 ? 'these skills' : 'this skill'}, and your profile does not list ${skillGaps.length > 1 ? 'them' : 'it'}.`
    });
  }

  return steps.sort((a, b) => a.rank - b.rank || a.when - b.when).slice(0, LIMIT);
}

export function nextStepsCard(data) {
  const steps = nextSteps(data);
  return el('section.card.next-steps', { 'aria-label': 'What to do next' },
    sectionHead('What to do next', { hint: steps.length ? 'Most urgent first' : null }),
    steps.length
      ? el('div.link-list', {}, steps.map(({ glyph, href, title, sub, value }) => linkRow({ glyph, href, title, sub, value })))
      : el('p.next-clear', {}, icon('check-circle'), 'You are up to date. New deadlines and interviews will show here.')
  );
}
