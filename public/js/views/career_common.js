import { el } from '../ui.js';

export const CONTENT_TYPE_LABEL = {
  article: 'Career Article',
  instructions: 'Career Instructions',
  interview_guide: 'Interview Guide',
  technical: 'Technical Learning',
  communication: 'Communication Skills',
  aptitude: 'Aptitude Prep',
  gd_tips: 'Group Discussion Tips',
  job_application: 'Job Application Guide',
  professional_dev: 'Professional Development',
  announcement: 'Career Announcement'
};

export function levelBadge(level) {
  const cls = level === 'Advanced' ? 'badge-clay' : level === 'Intermediate' ? 'badge-ochre' : 'badge-green';
  return el(`span.badge.${cls}`, { text: level });
}

export function careerSubNav(activePath) {
  const items = [
    ['Overview', '#/career'],
    ['Resume builder', '#/career/resume'],
    ['Resume analysis', '#/career/resume-analysis'],
    ['Resources', '#/career/resources'],
    ['Learning links', '#/career/links'],
    ['Interview prep', '#/career/interviews'],
    ['Career roadmaps', '#/career/roadmaps']
  ];
  return el('div.subnav', {}, items.map(([label, href]) => {
    const p = href.slice(1);
    const active = activePath === p || (p !== '/career' && activePath.startsWith(`${p}/`));
    return el(`a.subnav-pill${active ? '.active' : ''}`, { href, text: label });
  }));
}

/**
 * A row of choices with a count each; one is always on.
 * options() gives [[value, label, count]]; call draw() when the counts change.
 */
export function pickRow(label, options, current, onPick) {
  const row = el('div.pick-row', { role: 'group', 'aria-label': label });
  const draw = () => {
    const had = row.contains(document.activeElement);
    const at = row.scrollLeft;          // on a phone the row scrolls sideways
    row.replaceChildren(...options().map(([value, text, count]) => {
      const on = value === current();
      return el(`button.pick${on ? '.on' : ''}`, {
        type: 'button', 'aria-pressed': String(on), onclick: () => { onPick(value); draw(); }
      }, el('span', { text }), el('b', { text: String(count) }));
    }));
    row.scrollLeft = at;
    if (had) row.querySelector('.on')?.focus({ preventScroll: true });
  };
  draw();
  // A link can open the page with a type chosen that is out of sight.
  new ResizeObserver(() => {
    if (!row.clientWidth || row.scrollLeft) return;     // not on the page yet, or already moved
    const on = row.querySelector('.on');
    if (on && on.offsetLeft + on.offsetWidth > row.offsetLeft + row.clientWidth) row.scrollLeft = on.offsetLeft - row.offsetLeft - 20;
  }).observe(row);
  return { row, draw };
}

export const PAGE = 20;

/** "Show more" under a long list, or nothing when all of it is on the page. */
export function moreButton(shown, total, onMore) {
  return total > shown ? el('div.career-more', {},
    el('button.btn', { type: 'button', text: `Show ${Math.min(PAGE, total - shown)} more`, onclick: onMore })) : null;
}

/** True when every word typed appears somewhere in the fields. */
export function matchesWords(query, fields) {
  const hay = fields.filter(Boolean).join(' ').toLowerCase();
  return query.toLowerCase().split(/\s+/).filter(Boolean).every(w => hay.includes(w));
}
