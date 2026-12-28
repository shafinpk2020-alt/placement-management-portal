import { api } from '../api.js';
import { el, icon, modal } from '../ui.js';
import { state } from '../store.js';

const PER_GROUP = 5;
const mac = /Mac|iPhone|iPad/.test(navigator.platform || '');
export const SHORTCUT = mac ? '⌘ K' : 'Ctrl K';

const drives = (base) => ({
  group: 'Drives', glyph: 'target', path: (q) => `/drives?q=${q}&page=1&page_size=10`, rows: (r) => r.drives,
  row: (d) => ({ title: d.title, sub: d.company_name, href: `#${base}/${d.id}` })
});
const students = {
  group: 'Students', glyph: 'user', path: (q) => `/explorer/students?q=${q}&page=1&page_size=10`, rows: (r) => r.students,
  row: (s) => ({ title: s.name, sub: [s.roll_no, s.department].filter(Boolean).join(' · '), href: `#/recruiter/talent/${s.id}` })
};
const courseRow = (base) => (c) => ({ title: c.title, sub: [c.code, c.level].filter(Boolean).join(' · '), href: `#${base}/${c.id}` });

/**
 * What each role can look up, besides the pages in its own menu. These are the
 * same requests the role's screens already make, so the server's rules on who
 * sees what apply unchanged.
 */
function sources(pages) {
  const has = (href) => pages.some(p => p.href === href);
  // The course list of the CMS has no search of its own; it is filtered here.
  const cmsCourses = has('#/cms/academy/courses') && {
    group: 'Courses', glyph: 'cap', path: () => '/academy/manage/courses',
    rows: (r, words) => r.courses.filter(c => words.every(w => `${c.title} ${c.code}`.toLowerCase().includes(w))),
    row: courseRow('/cms/academy/courses')
  };
  return {
    student: [drives('/drives'), {
      group: 'Courses', glyph: 'cap', path: (q) => `/academy/courses?q=${q}`, rows: (r) => r.courses, row: courseRow('/academy/courses')
    }],
    recruiter: [drives('/recruiter/drives'), students],
    officer: [students, cmsCourses],
    admin: [drives('/recruiter/drives'), students, cmsCourses]
  }[state.user.role].filter(Boolean);
}

/** The server also matches descriptions and skills; a match in the name itself comes first. */
function rank({ title, sub }, words) {
  const inside = (text) => words.every(w => String(text || '').toLowerCase().includes(w));
  return inside(title) ? 0 : inside(sub) ? 1 : 2;
}

/** Opens the search box. `pages` are the menu entries this person has: { label, href, icon, section }. */
export function openQuickSearch(pages) {
  // Opening over another dialog would throw away whatever was typed in it.
  if (document.querySelector('#modal-root .modal-back:not(.closing)')) return;

  const box = el('input', {
    type: 'search', placeholder: 'Search pages, drives, courses…', autocomplete: 'off', spellcheck: 'false',
    role: 'combobox', 'aria-label': 'Search the portal', 'aria-expanded': 'true', 'aria-controls': 'qs-list', 'aria-autocomplete': 'list'
  });
  if (state.user.role !== 'student') box.placeholder = state.user.role === 'officer' ? 'Search pages, students, courses…' : 'Search pages, drives, students…';
  const list = el('div.qs-list', { id: 'qs-list', role: 'listbox', 'aria-label': 'Results' });
  const status = el('div.sr-only', { role: 'status' });
  const from = sources(pages);
  let current = -1;
  let moved = false;             // the arrow keys were used, so the choice is the reader's
  let latest = 0;
  let timer;

  const options = () => [...list.querySelectorAll('.qs-row')];
  function pick(i, scroll = true) {
    const all = options();
    current = all.length ? (i + all.length) % all.length : -1;
    all.forEach((n, k) => n.setAttribute('aria-selected', String(k === current)));
    if (current < 0) return box.removeAttribute('aria-activedescendant');
    box.setAttribute('aria-activedescendant', all[current].id);
    if (scroll) all[current].scrollIntoView({ block: 'nearest' });
  }

  function draw(groups, waiting) {
    // Results that arrive late must not move the choice already made.
    const chosen = moved ? options()[current]?.getAttribute('href') : null;
    let n = 0;
    list.replaceChildren(...groups.filter(g => g.rows.length).map(g => el('div', { role: 'group', 'aria-label': g.group },
      el('div.qs-group', { 'aria-hidden': 'true', text: g.group }),
      g.rows.map(r => el('a.qs-row', { id: `qs-${n++}`, href: r.href, role: 'option', 'aria-selected': 'false', onclick: () => close() },
        el('span.link-ico', {}, icon(r.icon || g.glyph)),
        el('span.link-main', {}, el('span.link-title', { text: r.title }), r.sub ? el('span.link-sub', { text: r.sub }) : null)
      ))
    )));
    if (waiting) list.append(el('p.qs-note', { text: 'Searching…' }));
    else if (!n) list.append(el('p.qs-note', { text: `Nothing matches “${box.value.trim()}”. Check the spelling or try fewer words.` }));
    status.textContent = waiting ? '' : `${n} result${n === 1 ? '' : 's'}`;
    const keep = options().findIndex(o => o.getAttribute('href') === chosen);
    pick(keep > 0 ? keep : 0, keep > 0);
  }

  function search() {
    const my = ++latest;
    clearTimeout(timer);
    const text = box.value.trim();
    const words = text.toLowerCase().split(/\s+/).filter(Boolean);
    const found = pages.filter(p => words.every(w => `${p.label} ${p.section || ''}`.toLowerCase().includes(w)));
    // A match in the page's own name beats one in its section heading.
    const named = (p) => (words.every(w => p.label.toLowerCase().includes(w)) ? 0 : 1);
    found.sort((a, b) => named(a) - named(b));
    const pageGroup = { group: 'Pages', rows: found.slice(0, text ? 6 : undefined).map(p => ({ title: p.label, sub: p.section, href: p.href, icon: p.icon })) };
    if (text.length < 2) return draw([pageGroup], false);

    const groups = [pageGroup, ...from.map(s => ({ group: s.group, glyph: s.glyph, rows: [] }))];
    draw(groups, true);
    timer = setTimeout(async () => {
      let left = from.length;
      await Promise.all(from.map(async (s, i) => {
        let rows = [];
        try { rows = s.rows(await api.get(s.path(encodeURIComponent(text))), words).map(s.row).sort((a, b) => rank(a, words) - rank(b, words)).slice(0, PER_GROUP); }
        catch { /* one list failing must not hide the others */ }
        left--;
        if (my !== latest || !list.isConnected) return;
        groups[i + 1].rows = rows;
        draw(groups, left > 0);
      }));
    }, 220);
  }

  box.addEventListener('input', () => { current = -1; moved = false; list.replaceChildren(); search(); });
  box.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); moved = true; pick(current + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); moved = true; pick(current - 1); }
    else if (e.key === 'Enter') { e.preventDefault(); options()[current]?.click(); }
  });

  const close = modal({
    title: 'Search', width: '600px',
    body: el('div.qs', {}, el('div.qs-box', {}, icon('search'), box), list, status,
      el('p.qs-keys', { 'aria-hidden': 'true' }, el('kbd', { html: '↑' }), el('kbd', { html: '↓' }), 'to move', el('kbd', { text: 'Enter' }), 'to open', el('kbd', { text: 'Esc' }), 'to close'))
  });
  search();
}

/** The button in the top bar. */
export const quickSearchButton = (open) => el('button.qs-open', {
  type: 'button', 'aria-label': 'Search the portal', title: `Search (${SHORTCUT})`, 'aria-keyshortcuts': 'Control+K Meta+K', onclick: open
}, icon('search'), el('span', { text: 'Search' }), el('kbd', { text: SHORTCUT }));
