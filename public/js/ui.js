/* Small DOM + formatting toolkit. No framework, no build step. */
import { icon, hasIcon, parseGlyphs, glyphIcon } from './icons.js';
import { errorText } from './api.js';
export { icon, glyphIcon, errorText };

/** Where a table has no room, each row becomes a card; its cells need their own heading. */
/** A column of buttons has no visible heading; screen readers still need one. */
function nameHeads(table) {
  for (const th of table.querySelectorAll('thead th')) {
    if (!th.textContent.trim() && !th.querySelector('input, button, [aria-label]')) th.append(el('span.sr-only', { text: 'Actions' }));
  }
}

function labelCells(table) {
  const heads = [...table.querySelectorAll('thead th')].map(th => th.textContent.trim());
  for (const tr of table.querySelectorAll('tbody tr')) {
    [...tr.children].forEach((td, i) => { if (td.colSpan === 1) td.dataset.label = heads[i] || ''; });
  }
}

/**
 * Rows become cards on phones, and on tablets when the table would be squeezed
 * or run out of its frame. On wider screens, half-width cards aside, it stays a table, set closer
 * together when that is enough to show every column without scrolling.
 */
function fitTable(table) {
  const wrap = table.closest('.table-wrap');
  if (!wrap) return;
  const columns = table.tHead?.rows[0]?.cells.length || 0;
  let seen = '';
  const size = () => `${wrap.clientWidth} ${table.offsetWidth}`;
  const watch = new ResizeObserver(() => {
    const width = wrap.clientWidth;
    if (!width || size() === seen) return;
    wrap.classList.remove('as-cards', 'tight');
    if (wrap.scrollWidth > width + 1) wrap.classList.add('tight');
    const cut = wrap.scrollWidth > width + 1;
    wrap.classList.toggle('as-cards', window.innerWidth <= 720
      || (window.innerWidth <= 1100 && (cut || width < columns * 102)) || (cut && width < 700));
    seen = size();
  });
  watch.observe(wrap);
  watch.observe(table);      // logos and the typeface arrive later and change its width
}

/** Tabs wider than the screen fade at the side that has more, and the open one is always in view. */
function fitTabs(strip) {
  const fade = () => {
    strip.classList.toggle('more-left', strip.scrollLeft > 4);
    strip.classList.toggle('more-right', strip.scrollLeft + strip.clientWidth < strip.scrollWidth - 4);
  };
  const reveal = () => {
    const open = strip.querySelector('.active');
    if (open) strip.scrollLeft = open.offsetLeft - strip.offsetLeft - (strip.clientWidth - open.offsetWidth) / 2;
    fade();
  };
  strip.addEventListener('scroll', fade, { passive: true });
  new ResizeObserver(reveal).observe(strip);
  new MutationObserver(reveal).observe(strip, { childList: true });
}

/* ------------------------------------------------ sortable, paged tables */
export const PAGE_SIZES = [10, 25, 50, 100];
const SIZE_KEY = 'meskc.pageSize';
/** Rows per page: one choice for every list, remembered in this browser. */
export function pageSize(set) {
  if (PAGE_SIZES.includes(set)) try { localStorage.setItem(SIZE_KEY, String(set)); } catch (_) { /* private window */ }
  let kept = 0;
  try { kept = Number(localStorage.getItem(SIZE_KEY)); } catch (_) { /* private window */ }
  return PAGE_SIZES.includes(set) ? set : PAGE_SIZES.includes(kept) ? kept : 25;
}

/**
 * The bar under every long list: how many there are, rows per page, and the
 * page buttons. show() takes { page, pages, total, from, to, page_size }.
 * Buttons at either end stay focusable, so the keyboard never loses its place.
 */
export function pagerBar({ go, resize }) {
  let now = null;
  const range = el('span.pager-range', { role: 'status' });
  const where = el('span.pager-page');
  const size = el('select', {
    'aria-label': 'Rows per page',
    onchange: () => { pageSize(Number(size.value)); resize(Number(size.value)); }
  }, PAGE_SIZES.map(n => el('option', { value: String(n), text: String(n) })));
  const step = (label, glyph, to) => {
    const b = el('button.icon-btn', { type: 'button', 'aria-label': label, onclick: () => { if (b.getAttribute('aria-disabled') !== 'true') go(to(now)); } }, icon(glyph));
    return b;
  };
  const buttons = [
    step('First page', 'chevrons-left', () => 1), step('Previous page', 'chevron-left', p => p.page - 1),
    step('Next page', 'chevron-right', p => p.page + 1), step('Last page', 'chevrons-right', p => p.pages)
  ];
  const node = el('nav.pager.hidden', { 'aria-label': 'Pages of this list' },
    range,
    el('label.pager-size', {}, el('span', { text: 'Rows per page' }), size),
    el('div.pager-steps', {}, buttons[0], buttons[1], where, buttons[2], buttons[3]));
  return {
    node,
    show(p) {
      now = p;
      node.classList.toggle('hidden', p.total <= PAGE_SIZES[0]);
      const text = `${p.from}–${p.to} of ${p.total}`;
      if (range.textContent !== text) range.textContent = text;
      where.textContent = `Page ${p.page} of ${p.pages}`;
      size.value = String(p.page_size);
      const off = [p.page <= 1, p.page <= 1, p.page >= p.pages, p.page >= p.pages];
      buttons.forEach((b, i) => { if (off[i]) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled'); });
    }
  };
}

/** '12 Aug 2026', '86%', '7/14 (50%)' and '₹4.2 LPA' sort by value, words by letter. */
function sortKey(td) {
  const t = (td?.textContent || '').trim();
  if (!t || t === '—') return null;
  const ago = /^(\d+)([mhd]) ago$/.exec(t);
  if (ago) return -Number(ago[1]) * { m: 1, h: 60, d: 1440 }[ago[2]];
  if (t === 'just now') return 0;
  if (/^\d{1,2} [A-Z][a-z]{2,} \d{4}/.test(t)) return Date.parse(t) / 60000 - Date.now() / 60000;
  const n = /^[^\d\-]{0,6}(-?[\d,]+(?:\.\d+)?)/.exec(t);
  return n ? Number(n[1].replace(/,/g, '')) : t.toLowerCase();
}

/**
 * Turns headings into sort buttons, and adds the list and direction button
 * that stand in for them where rows are shown as cards. `can(i)` says which
 * columns sort. Returns mark(i, direction), which shows the current order.
 */
export function sortHeads(table, can, sort) {
  const heads = [...table.querySelectorAll('thead th')];
  const pick = el('select', { 'aria-label': 'Sort by', onchange: () => sort(Number(pick.value), 'ascending') });
  const turn = el('button.icon-btn', {
    type: 'button', 'aria-label': 'Reverse the order',
    onclick: () => pick.value && sort(Number(pick.value), heads[pick.value].getAttribute('aria-sort') === 'ascending' ? 'descending' : 'ascending')
  }, icon('sort'));
  heads.forEach((th, i) => {
    const name = th.textContent.trim();
    if (!name || !can(i, name)) return;
    pick.append(el('option', { value: String(i), text: name }));
    const btn = el('button.th-sort', { type: 'button', title: `Sort by ${name.toLowerCase()}` }, ...th.childNodes, icon('sort'));
    th.append(btn);
    btn.addEventListener('click', () => sort(i, th.getAttribute('aria-sort') === 'ascending' ? 'descending' : 'ascending'));
  });
  if (pick.options.length > 1) {
    pick.prepend(el('option', { value: '', text: 'As listed', disabled: true, selected: true, hidden: true }));
    queueMicrotask(() => table.closest('.table-wrap')?.prepend(el('div.card-sort', {}, el('span', { text: 'Sort by' }), pick, turn)));
  }
  return (i, dir) => {
    heads.forEach((h, n) => {
      h.removeAttribute('aria-sort');
      h.querySelector('.th-sort .i:last-child')?.replaceWith(icon(n !== i ? 'sort' : dir === 'ascending' ? 'sort-up' : 'sort-down'));
    });
    heads[i].setAttribute('aria-sort', dir);
    pick.value = String(i);
    turn.replaceChildren(icon(dir === 'ascending' ? 'sort-up' : 'sort-down'));
  };
}

/* A list drawn again after an edit keeps its order and page. Kept only while
   the reader stays on the page. */
const tableMemory = new Map();
let memoryOf = location.hash;
window.addEventListener('hashchange', () => { if (memoryOf !== location.hash) tableMemory.clear(); memoryOf = location.hash; });

/**
 * Sorting and pages for the rows already here, so a view needs to do nothing.
 * Skipped for tables whose rows are not plain records, and for those marked
 * data-remote, which the server sorts and pages (see pagedList). Rows that can
 * be ticked are not paged here: "select all" must never include unseen rows.
 */
function enhanceTable(table) {
  const body = table.tBodies[0];
  const rows = body ? [...body.rows] : [];
  const heads = [...table.querySelectorAll('thead th')];
  if (table.classList.contains('plain') || 'remote' in table.dataset || rows.length < 4) return;
  if (rows.some(r => r.cells.length !== heads.length)) return;

  const key = heads.map(h => h.textContent.trim()).join('|');
  const kept = tableMemory.get(key);
  const mine = { sort: null, page: 1, count: rows.length };
  tableMemory.set(key, mine);

  let order = rows;
  const paged = rows.length > PAGE_SIZES[0] && !rows.some(r => r.querySelector('input[type="checkbox"]'));
  const go = (page) => { mine.page = page; draw(); table.scrollIntoView({ block: 'nearest' }); };
  const pager = paged ? pagerBar({ go, resize: () => go(1) }) : null;
  const draw = () => {
    if (!paged) return;
    const size = pageSize();
    const pages = Math.ceil(rows.length / size);
    mine.page = Math.min(Math.max(1, mine.page), pages);
    const from = (mine.page - 1) * size;
    rows.forEach(r => r.classList.add('off-page'));
    order.slice(from, from + size).forEach(r => r.classList.remove('off-page'));
    pager.show({ page: mine.page, pages, total: rows.length, from: from + 1, to: Math.min(rows.length, from + size), page_size: size });
  };

  const sortBy = (i, dir) => {
    mine.sort = [i, dir];
    mark(i, dir);
    const sign = dir === 'ascending' ? 1 : -1;
    order = [...rows].sort((a, b) => {
      const x = sortKey(a.cells[i]);
      const y = sortKey(b.cells[i]);
      if (x === null || y === null) return (x === null) - (y === null);
      if (typeof x === typeof y) return (x < y ? -1 : x > y ? 1 : 0) * sign;
      return (typeof x === 'number' ? -1 : 1) * sign;
    });
    body.append(...order);
    mine.page = 1;
    draw();
  };
  const mark = sortHeads(table, (i) => rows.some(r => sortKey(r.cells[i]) !== null), sortBy);

  if (kept?.sort && heads[kept.sort[0]].querySelector('.th-sort')) sortBy(...kept.sort);
  // One row more or less is an edit; any other change is a new filter.
  if (kept && Math.abs(kept.count - rows.length) <= 1) mine.page = kept.page;
  // The pager sits under the table, outside its scrolling frame.
  if (paged) { queueMicrotask(() => (table.closest('.table-wrap') || table).after(pager.node)); draw(); }
}

/** A part of the page that did not load, with a button that tries again. */
export function failed(e, again) {
  const b = el('button.btn.btn-sm', { type: 'button' }, icon('refresh'), 'Try again');
  b.addEventListener('click', async () => {
    b.disabled = true; b.classList.add('is-loading');
    try { await again(); } finally { b.disabled = false; b.classList.remove('is-loading'); }
  });
  return el('div.notice.notice-error.load-failed', { role: 'alert' }, el('span', { text: errorText(e) }), again && e?.kind !== 'refused' ? b : null);
}

/* Text inside these tags is content, not a label: never swap glyphs there. */
const PLAIN_TAGS = new Set(['OPTION', 'TEXTAREA', 'PRE', 'CODE', 'P', 'LI', 'TITLE']);
const PLAIN_CLASS = /\b(cb-msg-text|hd-msg-body|opt-key|rs-|grow)/;

/**
 * Set a label. A leading glyph ('📄 Resume') or trailing arrow ('Open →')
 * becomes an icon from the shared set; everything else is plain text.
 * Use this instead of textContent when changing a button label later on.
 */
export function setLabel(node, value) {
  const parts = PLAIN_TAGS.has(node.tagName) || PLAIN_CLASS.test(node.className) ? null : parseGlyphs(value);
  if (!parts) { node.textContent = value; return node; }
  node.replaceChildren();
  if (parts.lead) node.append(icon(parts.lead));
  if (parts.text) node.append(parts.text);
  // A filled button already reads as "go"; the arrow only helps on text links.
  if (parts.trail && !(parts.trail === 'arrow-right' && node.classList.contains('btn'))) {
    const t = icon(parts.trail);
    t.classList.add('i-end');
    node.append(t);
  }
  if (!parts.text) node.classList.add('icon-only');
  return node;
}

/** el('div.card', { onclick }, child, child…) */
export function el(spec, props = {}, ...children) {
  const [tagPart, ...classes] = String(spec).split('.');
  const [tag, id] = tagPart.split('#');
  const node = document.createElement(tag || 'div');
  if (id) node.id = id;
  if (classes.length) node.className = classes.join(' ');

  let label = null;
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') node.className = [node.className, v].filter(Boolean).join(' ');
    else if (k === 'html') node.innerHTML = v;
    else if (k === 'text') label = v;          // applied last: it depends on the classes
    else if (k === 'style' && typeof v === 'object') {
      for (const [p, val] of Object.entries(v)) {
        if (p.startsWith('--')) node.style.setProperty(p, val); else node.style[p] = val;
      }
    }
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
    else if (k === 'value') node.value = v;
    else if (k === 'checked' || k === 'disabled' || k === 'selected') node[k] = !!v;
    else node.setAttribute(k, v);
  }

  const add = (c) => {
    if (c === null || c === undefined || c === false) return;
    if (Array.isArray(c)) return c.forEach(add);
    if (c instanceof Node) return node.append(c);
    const glyph = parseGlyphs(c);
    node.append(glyph && glyph.lead && !glyph.text ? icon(glyph.lead) : document.createTextNode(String(c)));
  };
  if (label !== null) setLabel(node, label);
  children.forEach(add);
  if (node.tagName === 'TABLE') { labelCells(node); enhanceTable(node); nameHeads(node); queueMicrotask(() => fitTable(node)); }
  if (node.classList.contains('subnav')) fitTabs(node);
  // An icon on its own needs its name on hover as well as for screen readers.
  if (node.classList.contains('icon-btn') && !node.title && node.hasAttribute('aria-label')) node.title = node.getAttribute('aria-label');
  return node;
}

/** Switches between light and dark. Every copy on the page stays in step. */
export function themeButton() {
  const paint = (b) => {
    const dark = document.documentElement.dataset.theme === 'dark';
    b.replaceChildren(icon(dark ? 'sun' : 'moon'));
    b.title = dark ? 'Switch to light mode' : 'Switch to dark mode';
    b.setAttribute('aria-label', b.title);
  };
  const b = el('button.icon-btn.theme-btn', {
    type: 'button',
    onclick: () => { window.portalTheme.toggle(); document.querySelectorAll('.theme-btn').forEach(paint); }
  });
  paint(b);
  return b;
}

export const frag = (...kids) => {
  const f = document.createDocumentFragment();
  kids.flat().forEach(k => k && f.append(k instanceof Node ? k : document.createTextNode(String(k))));
  return f;
};

export function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); return node; }

/* ---------------------------------------------------------------- toasts */
export function toast(message, kind = 'ok') {
  const host = document.getElementById('toasts');
  const t = el(`div.toast${kind === 'error' ? '.error' : ''}`, { role: kind === 'error' ? 'alert' : 'status' },
    icon(kind === 'error' ? 'alert' : 'check-circle'),
    el('p', { text: message })
  );
  host.append(t);
  setTimeout(() => {
    t.style.transition = 'opacity .25s';
    t.style.opacity = '0';
    setTimeout(() => t.remove(), 260);
  }, kind === 'error' ? 5200 : 3200);
}

/* ---------------------------------------------------------------- modal */
export function modal({ title, body, actions = [], width }) {
  const root = document.getElementById('modal-root');
  const opener = document.activeElement;
  const page = location.hash;
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    // Fade the dialog away, then take it out. Only this dialog is removed, so
    // one opened straight after it is never touched.
    back.classList.add('closing');
    back.inert = true;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) back.remove();
    else setTimeout(() => back.remove(), 180);
    document.removeEventListener('keydown', onKey);
    window.removeEventListener('hashchange', onLeave);
    document.body.classList.remove('modal-open');
    if (opener?.isConnected) opener.focus?.({ preventScroll: true });
  };
  // The Back button must not leave a dialog lying over another page.
  const onLeave = () => { if (location.hash !== page && back.isConnected) close(); };
  const onKey = (e) => {
    if (e.key === 'Escape') return close();
    if (e.key !== 'Tab') return;
    // Keep keyboard focus inside the dialog while it is open.
    const stops = [...box.querySelectorAll('a[href],button,input,select,textarea')].filter(n => !n.disabled && n.offsetParent);
    if (!stops.length) return;
    const first = stops[0];
    const last = stops[stops.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };

  const box = el('div.modal', { role: 'dialog', 'aria-modal': 'true', 'aria-label': title, style: width ? { maxWidth: width } : {} },
    el('div.modal-head', {},
      el('h2', { text: title }),
      el('button.icon-btn.modal-x', { type: 'button', 'aria-label': 'Close dialog', onclick: () => close() }, icon('x'))
    ),
    el('div.modal-body', {}, body),
    actions.length ? el('div.modal-foot', {}, actions.map(a =>
      el(`button.btn${a.variant ? '.btn-' + a.variant : ''}`, {
        text: a.label,
        onclick: async () => {
          if (a.keepOpen) return a.onClick?.(close);
          const ok = await a.onClick?.(close);
          if (ok !== false) close();
        }
      })
    )) : null
  );

  const back = el('div.modal-back', {
    onclick: (e) => { if (e.target === back) close(); }
  }, box);

  clear(root).append(back);
  document.body.classList.add('modal-open');
  document.addEventListener('keydown', onKey);
  window.addEventListener('hashchange', onLeave);
  setTimeout(() => (box.querySelector('.modal-body input,.modal-body textarea,.modal-body select')
    || box.querySelector('.modal-foot .btn-primary,.modal-foot .btn') || box.querySelector('button'))?.focus(), 40);
  return close;
}

export function confirmAction({ title, message, confirmLabel = 'Confirm', variant = 'primary', onConfirm }) {
  modal({
    title,
    body: el('p', { class: 'muted', text: message }),
    actions: [
      { label: 'Cancel' },
      { label: confirmLabel, variant, onClick: onConfirm }
    ]
  });
}

/** Asks for a second click on the spot. For use inside a dialog, which a
    confirmation dialog would replace. */
export function confirmButton(spec, label, onConfirm) {
  let timer;
  const b = el(spec, { type: 'button', text: label });
  const rest = () => { clearTimeout(timer); timer = null; b.textContent = label; b.classList.remove('btn-danger'); };
  b.addEventListener('click', () => {
    if (timer) { rest(); return onConfirm(); }
    b.textContent = `Confirm ${label.toLowerCase()}`;
    b.classList.add('btn-danger');
    timer = setTimeout(rest, 3500);
  });
  return b;
}

/* ------------------------------------------------------------ formatting */
export const money = (n) => {
  const v = Number(n || 0);
  return v ? `₹${v.toFixed(v % 1 ? 2 : 1)} LPA` : '—';
};

export function ctcRange(d) {
  if (d.role_type === 'internship') return d.stipend ? `₹${Number(d.stipend).toLocaleString('en-IN')}/month` : 'Stipend not stated';
  if (!d.ctc_min && !d.ctc_max) return 'Not disclosed';
  if (d.ctc_min && d.ctc_max && d.ctc_min !== d.ctc_max) return `₹${d.ctc_min}–${d.ctc_max} LPA`;
  return money(d.ctc_max || d.ctc_min);
}

export function date(s) {
  if (!s) return '—';
  const d = new Date(s.length <= 10 ? s + 'T00:00:00' : s);
  if (Number.isNaN(d.getTime())) return s;
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function dateTime(s) {
  if (!s) return '—';
  const d = new Date(s.length <= 10 ? s + 'T00:00:00' : s);
  if (Number.isNaN(d.getTime())) return s;
  return d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

/** Older notes hold times as 2026-12-26T11:30; show them the way the rest of the portal does. */
export const readableTimes = (text) => String(text || '').replace(/\b\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2})?\b/g, m => dateTime(m.replace(' ', 'T')));

export function relative(s) {
  if (!s) return '';
  const then = new Date(s.replace(' ', 'T') + (s.includes('Z') ? '' : 'Z')).getTime();
  const diff = Date.now() - then;
  const mins = Math.round(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.round(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return date(s);
}

export function daysLeft(deadline) {
  if (!deadline) return null;
  const end = new Date(deadline + 'T23:59:59').getTime();
  return Math.ceil((end - Date.now()) / 86400000);
}

export const initials = (name) => String(name || '?')
  .split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();

/* --------------------------------------------------------- shared bits */
export const STATUS_STYLE = {
  applied:     ['badge-ink',   'Applied'],
  shortlisted: ['badge-ochre', 'Shortlisted'],
  in_process:  ['badge-ochre', 'In process'],
  offered:     ['badge-green', 'Offer released'],
  hired:       ['badge-green', 'Hired'],
  rejected:    ['badge-clay',  'Not selected'],
  withdrawn:   ['badge',       'Withdrawn'],
  declined:    ['badge-clay',  'Offer declined'],

  draft:     ['badge',       'Draft'],
  pending:   ['badge-ochre', 'Awaiting approval'],
  open:      ['badge-green', 'Open'],
  closed:    ['badge',       'Closed'],
  completed: ['badge-ink',   'Completed'],
  active:    ['badge-green', 'Active'],
  suspended: ['badge-clay',  'Suspended']
};

export function statusBadge(status) {
  const [cls, label] = STATUS_STYLE[status] || ['badge', status];
  return el(`span.badge.${cls}`, { text: label });
}

export function emptyState(glyph, title, message, action) {
  return el('div.empty', {},
    el('div.empty-art', { 'aria-hidden': 'true' },
      el('span.sheet'), el('span.sheet'),
      el('span.disc', {}, hasIcon(glyph) ? icon(glyph) : glyphIcon(glyph) || icon('folder'))
    ),
    el('h3', { text: title }),
    el('p', { class: 'small', text: message }),
    action || null
  );
}

export function stat(label, value, detail, variant) {
  return el(`div.stat${variant ? '.' + variant : ''}`, {},
    el('div.k', { text: label, title: label }),
    el('div.v', { text: value }),
    detail ? el('div.d', { text: detail, title: detail }) : null
  );
}

let fieldSeq = 0;
export function field(label, control, hint) {
  // Tie the visible label to its control so clicking it focuses the field and
  // screen readers announce it.
  const single = /^(INPUT|SELECT|TEXTAREA)$/.test(control?.tagName || '') ? control : null;
  if (single && !single.id) single.id = `f-${++fieldSeq}`;
  const note = hint ? el('span.hint', { text: hint }) : null;
  if (note && single) { note.id = `${single.id}-hint`; single.setAttribute('aria-describedby', note.id); }
  return el('div.field', {},
    el('label', { text: label, for: single ? single.id : null }),
    control,
    note
  );
}

/** Gives every control without a visible label a name that screen readers can announce. */
export function nameFields(root) {
  root.querySelectorAll('input:not([type=hidden]), select, textarea').forEach(c => {
    if (c.labels?.length || c.title || c.hasAttribute('aria-label') || c.hasAttribute('aria-labelledby')) return;
    const near = c.previousElementSibling?.tagName === 'LABEL' ? c.previousElementSibling
      : c.parentElement?.querySelector(':scope > label') || c.closest('.field')?.querySelector(':scope > label');
    const words = String(c.name || c.type || '').replace(/[_-]+/g, ' ').trim();
    const name = near?.textContent.trim() || c.placeholder || words;
    if (name) c.setAttribute('aria-label', name[0].toUpperCase() + name.slice(1));
  });
}

/** Shows each message under its field and clears the rest. `errors` is { name: message }. */
export function fieldErrors(root, errors) {
  root.querySelectorAll('.field').forEach(box => {
    const control = box.querySelector(':scope > [name]');
    if (!control) return;
    const message = errors[control.name];
    let note = box.querySelector(':scope > .field-error');
    if (!message) {
      note?.remove();
      control.removeAttribute('aria-invalid');
      const hint = box.querySelector(':scope > .hint[id]');
      if (hint) control.setAttribute('aria-describedby', hint.id); else control.removeAttribute('aria-describedby');
      return;
    }
    if (!note) {
      note = el('span.field-error', { id: `${control.id}-error` });
      control.after(note);
    }
    if (note.textContent !== message) note.textContent = message;
    control.setAttribute('aria-invalid', 'true');
    control.setAttribute('aria-describedby', [note.id, box.querySelector(':scope > .hint[id]')?.id].filter(Boolean).join(' '));
  });
}

export function input(name, props = {}) {
  return el('input', { name, type: 'text', ...props });
}

export function select(name, options, value, props = {}) {
  const s = el('select', { name, ...props });
  options.forEach(o => {
    const [val, text] = Array.isArray(o) ? o : [o, o];
    s.append(el('option', { value: val, text, selected: String(val) === String(value ?? '') }));
  });
  return s;
}

export function textarea(name, props = {}) {
  return el('textarea', { name, ...props });
}

/** Multi-select checkbox grid; returns the container. Read with readChecks(). */
export function checkGrid(name, options, selected = []) {
  const set = new Set(selected.map(String));
  return el('div.checks', { 'data-checks': name },
    options.map(o => {
      const [val, text] = Array.isArray(o) ? o : [o, o];
      return el('label.check', {},
        el('input', { type: 'checkbox', value: val, checked: set.has(String(val)) }),
        el('span', { text })
      );
    })
  );
}

export function readChecks(root, name) {
  const box = root.querySelector(`[data-checks="${name}"]`);
  if (!box) return [];
  return [...box.querySelectorAll('input:checked')].map(i => i.value);
}

/** Read every named control inside a container into a plain object. */
export function readForm(root) {
  const out = {};
  root.querySelectorAll('[name]').forEach(node => {
    if (node.type === 'checkbox' && !node.name) return;
    out[node.name] = node.type === 'checkbox' ? node.checked : node.value;
  });
  return out;
}

export function meter(pct, label = 'Completed') {
  const cls = pct < 40 ? 'low' : pct < 75 ? 'mid' : 'high';
  return el(`div.meter.${cls}`, { role: 'progressbar', 'aria-label': label, 'aria-valuenow': String(Math.round(pct)), 'aria-valuemin': '0', 'aria-valuemax': '100' }, el('span', { style: { width: `${Math.max(pct, 3)}%` } }));
}

export function loading(text = 'Loading…') {
  return el('div.loading', { role: 'status' },
    el('div.skel.skel-title'),
    el('div.skel-grid', {}, ...[1, 2, 3, 4].map(() => el('div.skel'))),
    el('div.skel-cols', {}, el('div.skel.skel-block'), el('div.skel.skel-block')),
    el('span.sr-only', { text })
  );
}

/* --------------------------------------------------- page composition */

/** Cover, portrait and key figures at the top of a person's profile. `face` is the portrait. */
export function profileHero({ face, name, sub, tags = [], facts = [], actions = [] }) {
  return el('section.card.profile-hero', {},
    el('div.profile-cover', { 'aria-hidden': 'true' }),
    el('div.profile-id', {},
      face,
      el('div.profile-name', {}, el('h1', { text: name }), el('p', { text: sub }),
        tags.some(Boolean) ? el('div.profile-tags', {}, tags) : null),
      actions.some(Boolean) ? el('div.profile-actions', {}, actions) : null),
    el('dl.profile-facts', {}, facts.map(([glyph, label, value]) =>
      el('div', {}, icon(glyph), el('div', {}, el('dt', { text: label }), el('dd', { text: value })))))
  );
}

/** Icon for a notification, taken from the page it links to. */
export function noteIcon(n) {
  const link = n.link || '';
  return [[/#\/connect\/messages/, 'chat'], [/#\/connect\/projects/, 'rocket'], [/#\/connect\/manage/, 'shield'], [/#\/connect\/people/, 'user-plus'], [/#\/connect/, 'share'], [/#\/events/, 'calendar'], [/soft-skills/, 'chat'], [/academy/, 'cap'], [/coding/, 'code'], [/assessments/, 'clipboard'], [/mock-interviews/, 'mic'], [/projects/, 'rocket'], [/announcements/, 'megaphone'],
    [/helpdesk/, 'headset'], [/applications/, 'send'], [/admin\/users/, 'users'], [/career/, 'compass'], [/profile/, 'user'], [/drives/, 'briefcase']]
    .find(([path]) => path.test(link))?.[1] || 'bell';
}

/** Standard page header: title, one-line purpose, and the page's actions. */
/** A page's heading. Dashboards pass hero to show it as the dark welcome banner. */
export function pageHead({ face, eyebrow, title, lede, actions = [], hero = false }) {
  return el(`div.page-head${hero ? '.hero' : ''}`, {},
    el('div.row.between.wrap', {},
      el(`div.page-title${face ? '.with-face' : ''}`, {},
        face || null,
        el('div', {},
          eyebrow ? el('div.eyebrow', { text: eyebrow }) : null,
          el('h1', { text: title }),
          lede ? el('p.muted', { text: lede }) : null
        )
      ),
      actions.length ? el('div.row.wrap.page-actions', {}, actions) : null
    )
  );
}

/** Card/section header: title, optional helper text, and a link or button. */
export function sectionHead(title, { hint, action, level = 'h2' } = {}) {
  return el('div.card-head', {},
    el('div', {}, el(level, { text: title }), hint ? el('p.small.muted.card-hint', { text: hint }) : null),
    action || null
  );
}

/** Title row for a dashboard section that is not itself a card. */
export function sectionTitle(title, hint, action) {
  return el('div.section-head', {},
    el('div', {}, el('h2', { text: title }), hint ? el('p', { text: hint }) : null),
    action || null
  );
}

/**
 * Keeps the heading outline whole for screen readers without changing how any
 * heading looks: a page without a title gets a hidden one, and a level that was
 * skipped (h1 then h3) is announced as the next level down.
 */
export function outline(main, title) {
  if (!main) return;
  const own = main.querySelector('h1.page-name');
  const others = [...main.querySelectorAll('h1')].filter(h => h !== own);
  if (others.length) own?.remove();
  else if (!own && !main.querySelector('.loading, .skel')) main.prepend(el('h1.sr-only.page-name', { text: title }));
  const open = [];
  for (const h of main.querySelectorAll('h1, h2, h3, h4, h5, h6')) {
    const tag = Number(h.tagName[1]);
    while (open.length && open[open.length - 1] >= tag) open.pop();
    open.push(tag);
    if (open.length < tag) h.setAttribute('aria-level', String(open.length)); else h.removeAttribute('aria-level');
  }
}

/** Compact navigation row: icon, title, supporting line, optional value. */
export function linkRow({ href, glyph, mark, title, sub, value, onclick }) {
  return el(href ? 'a.link-row' : 'button.link-row', { href, type: href ? null : 'button', onclick },
    mark || (glyph ? el('span.link-ico', {}, icon(glyph)) : null),
    el('span.link-main', {},
      el('span.link-title', { text: title }),
      sub ? el('span.link-sub', { text: sub }) : null
    ),
    value ? (value instanceof Node ? value : el('span.link-val', { text: value })) : null,
    icon('arrow-right')
  );
}

/** Percentage dial used wherever the portal scores a match or an answer. */
export function scoreRing(pct, { label = 'match', size = 'md' } = {}) {
  const v = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
  const tier = v >= 75 ? 'high' : v >= 50 ? 'mid' : 'low';
  return el(`div.ring.${tier}.ring-${size}`, { role: 'img', 'aria-label': `${v}% ${label}`, style: { '--p': v } },
    el('b', { text: `${v}%` }),
    size === 'sm' ? null : el('span', { text: label })
  );
}

/** Label/value pairs. rows: [[label, value, note?]] */
export function facts(rows) {
  return el('div.facts', {}, rows.map(([label, value, note]) => el('div', {},
    el('span', { text: label }, note ? el('small', { text: note }) : null),
    el('b', { text: String(value) })
  )));
}

/** Horizontal bar list. rows: [{ label, pct, value, title, node }] */
export function barList(rows, { alt = false } = {}) {
  return el('div.bars', {}, rows.map(r => el('div.bar-row', { title: r.title || (r.label ? `${r.label}: ${r.value}` : null) },
    r.node ? el('span', {}, r.node) : el('span.small', { text: r.label }),
    el('div.bar-track', {}, el(`div.bar-fill${alt ? '.alt' : ''}`, { style: { width: `${Math.max(0, Math.min(100, r.pct || 0))}%` } })),
    el('span.mono.right.small', { text: String(r.value) })
  )));
}

/** Turns a stored key such as 'common_mistakes' into words: 'Common mistakes'. */
export const words = (key) => {
  const t = String(key || '').replace(/_/g, ' ').toLowerCase();
  return t ? t[0].toUpperCase() + t.slice(1) : '';
};
