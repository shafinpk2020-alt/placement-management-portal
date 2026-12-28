/* MESKC CONNECT: pieces every community page shares. */
import { api } from '../api.js';
import { el, icon, toast, modal, confirmAction, emptyState, field, select, textarea, relative, dateTime, errorText, loading, failed } from '../ui.js';
import { avatar } from '../photo.js';
import { state, is } from '../store.js';
import { navigate } from '../router.js';
import { status, unreadChats, live, onPage } from '../components/connect_live.js';

export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const fail = (e) => toast(errorText(e), 'error');
export const reload = () => window.dispatchEvent(new Event('hashchange'));
export const me = () => state.user.id;
export const here = () => state.connect || {};
/** What someone wrote goes in as plain text. el()'s own text swaps symbols for icons. */
export const say = (spec, text, props = {}) => { const n = el(spec, props); n.textContent = text; return n; };
export const when = (s, spec = 'time.cn-when') => el(spec, { datetime: `${s.replace(' ', 'T')}Z`, title: dateTime(s), text: relative(s) });
export const personHref = (p) => (p.role === 'student' ? `#/connect/people/${p.id}` : null);

/** Runs a button's action once at a time and shows what went wrong. */
export const act = (work) => async (e) => {
  const b = e.currentTarget;
  if (b.getAttribute('aria-busy') === 'true') return;
  b.setAttribute('aria-busy', 'true');
  try { await work(e); } catch (x) { fail(x); } finally { b.removeAttribute('aria-busy'); }
};
export const iconBtn = (name, label, onclick, props = {}) => el('button.icon-btn', { type: 'button', 'aria-label': label, onclick, ...props }, icon(name));

/* ------------------------------------------------- written text, made safe */
const LINKS = /(https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]'’])|(^|[\s(])#([\p{L}\p{M}\p{N}_]{2,40})/gu;
/** Text with its links, #hashtags and @names made clickable. Nothing in it is ever read as HTML. */
export function rich(text, mentions = [], spec = 'div.cn-text') {
  const out = el(spec);
  const plain = (s, to = out) => {
    // Longest name first, so "Anu Thomas" is not taken for "Anu".
    const names = mentions.map(m => ({ ...m, at: s.indexOf(`@${m.name}`) })).filter(m => m.at >= 0).sort((a, b) => a.at - b.at || b.name.length - a.name.length);
    if (!names.length) { to.append(document.createTextNode(s)); return; }
    const m = names[0];
    to.append(document.createTextNode(s.slice(0, m.at)), say('a.cn-mention', `@${m.name}`, { href: `#/connect/people/${m.id}` }));
    plain(s.slice(m.at + m.name.length + 1), to);
  };
  let at = 0;
  for (const m of String(text).matchAll(LINKS)) {
    const lead = m[3] ? m[2] : '';
    if (m.index + lead.length > at) plain(text.slice(at, m.index + lead.length));
    if (m[1]) out.append(outLink(m[1], m[1].length > 60 ? `${m[1].slice(0, 57)}…` : m[1]));
    else out.append(say('a.cn-tag', `#${m[3]}`, { href: `#/connect?tag=${encodeURIComponent(m[3].toLowerCase())}` }));
    at = m.index + m[0].length;
  }
  if (at < text.length) plain(text.slice(at));
  return out;
}
/** A link to another website. */
export const outLink = (url, text, spec = 'a') => say(spec, text, { href: url, target: '_blank', rel: 'noopener noreferrer nofollow ugc' });
export const hostOf = (url) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; } };

/* --------------------------------------------------------------- people */
export function face(p, size = 'md', online) {
  const node = avatar(p.id, p.name, `div.avatar.avatar-${size}`);
  return online === undefined ? node : el('span.cn-face', { 'data-user': p.id }, node, el(`i.cn-dot${online ? '.on' : ''}`, { role: 'img', 'aria-label': online ? 'Online' : 'Offline' }));
}
export const nameLink = (p, spec = '.cn-name') => (personHref(p) ? say(`a${spec}`, p.name, { href: personHref(p) }) : say(`span${spec}`, p.name));
export const badges = (p) => [p.role !== 'student' ? el('span.badge.badge-ink', { text: 'Staff' }) : null, p.moderator ? el('span.badge.badge-ink', { text: 'Moderator' }) : null];
export const aboutPerson = (p) => [p.department, p.batch && `Batch of ${p.batch}`].filter(Boolean).join(' · ');
export const personRow = (p, sub, ...right) => el('div.cn-person', {}, face(p, 'sm', p.online), el('div.cn-person-main', {}, nameLink(p), say('span.cn-sub', sub ?? aboutPerson(p))), ...right);

/** Connect, answer or take back a request. Redraws itself. */
export function connectButton(p, spec = 'btn.btn-sm') {
  const box = el('span.cn-connect');
  const draw = (relation) => {
    const go = (method, body) => act(async () => { const r = await api[method](`/community/people/${p.id}/connect`, body); draw(r.relation); if (r.relation === 'connected') toast(`You and ${p.name} are connected.`); });
    const add = (label, glyph, cls = '') => el(`button.${spec}${cls}`, { type: 'button', 'aria-label': `${label}: ${p.name}`, onclick: go('put', {}) }, icon(glyph), label);
    box.replaceChildren(...{
      none: [add('Connect', 'user-plus', '.btn-accent')],
      received: [add('Accept', 'check', '.btn-primary'), el(`button.${spec}`, { type: 'button', 'aria-label': `Decline ${p.name}`, text: 'Decline', onclick: go('del') })],
      sent: [el(`button.${spec}`, { type: 'button', 'aria-label': `Withdraw the request to ${p.name}`, text: 'Request sent', title: 'Select to withdraw', onclick: go('del') })],
      connected: [el('span.badge.badge-green', {}, icon('user-check'), 'Connected')]
    }[relation] || []);
  };
  draw(p.relation);
  return box;
}
export const messagePerson = (id) => act(async () => { const { conversation } = await api.post('/community/chat/direct', { user_id: id }); navigate(`/connect/messages/${conversation.id}`); });

/* ----------------------------------------------------------------- menus */
let closeMenu = null;
/** Three dots with a short list of actions. items: [glyph, label, action, 'danger'?] */
export function moreMenu(label, items) {
  const list = items.filter(Boolean);
  if (!list.length) return null;
  const b = iconBtn('more', label, () => {
    if (closeMenu?.of === b) return closeMenu();
    closeMenu?.();
    const off = new AbortController();
    const box = el('div.cn-menu', { role: 'menu', 'aria-label': label }, list.map(([glyph, text, go, tone]) =>
      el(`button${tone ? `.is-${tone}` : ''}`, { type: 'button', role: 'menuitem', tabindex: '-1', onclick: () => { close(true); go(); } }, icon(glyph), text)));
    const close = (back) => { off.abort(); box.remove(); closeMenu = null; b.setAttribute('aria-expanded', 'false'); if (back === true) b.focus({ preventScroll: true }); };
    close.of = b;
    closeMenu = close;
    document.body.append(box);
    const r = b.getBoundingClientRect();
    box.style.left = `${Math.max(8, Math.min(r.right - box.offsetWidth, window.innerWidth - box.offsetWidth - 8))}px`;
    box.style.top = `${r.bottom + box.offsetHeight + 8 > window.innerHeight ? Math.max(8, r.top - box.offsetHeight - 4) : r.bottom + 4}px`;
    b.setAttribute('aria-expanded', 'true');
    const all = [...box.children];
    all[0].focus({ preventScroll: true });
    const on = (t, ev, fn, o) => t.addEventListener(ev, fn, { signal: off.signal, ...o });
    on(box, 'keydown', (e) => {
      const i = all.indexOf(document.activeElement);
      const to = { ArrowDown: (i + 1) % all.length, ArrowUp: (i - 1 + all.length) % all.length, Home: 0, End: all.length - 1 }[e.key];
      if (to !== undefined) { e.preventDefault(); all[to].focus(); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); } else if (e.key === 'Tab') close();
    });
    on(document, 'pointerdown', (e) => { if (!box.contains(e.target) && !b.contains(e.target)) close(); });
    on(window, 'scroll', () => close(), { passive: true, capture: true });
    on(window, 'resize', () => close());
    on(window, 'hashchange', () => close());
  }, { 'aria-haspopup': 'menu', 'aria-expanded': 'false' });
  return b;
}

/* --------------------------------------------------- report and moderate */
/** A dialog that stays open, with its text, until the server says yes. */
export function ask({ title, body, label, variant = 'primary', send, width }) {
  const note = el('div.notice.notice-error.hidden', { role: 'alert' });
  modal({
    title, width, body: el('div', {}, body, note), actions: [{ label: 'Cancel' }, {
      label, variant, onClick: async () => {
        note.classList.add('hidden');
        try { return await send(); } catch (e) { note.textContent = errorText(e); note.classList.remove('hidden'); return false; }
      }
    }]
  });
}
export function report(type, id, what) {
  const reason = select('reason', [['', 'Choose a reason'], ...Object.entries(here().report_reasons || {})], '');
  const note = textarea('note', { maxlength: '1000', rows: '3' });
  ask({
    title: `Report this ${what}`, label: 'Send report', body: [
      el('p.small.muted', { text: type === 'message' ? 'The words of this message are sent to the placement cell with your report. They cannot open the rest of the conversation.' : 'A moderator will look at it. The student is not told who reported it.' }),
      field('What is wrong?', reason), field('Details', note, 'Needed when you choose "Something else".')],
    send: async () => { const r = await api.post('/community/reports', { type, id, reason: reason.value, note: note.value }); toast(r.message); }
  });
}
/** Asks for the reason a student will be shown. */
export function reasonDialog({ title, hint, label, extra, path, body = {}, done }) {
  const reason = textarea('reason', { maxlength: '300', rows: '3', placeholder: 'For example: Advertising is not allowed here.' });
  ask({ title, label, variant: 'danger', body: [hint ? el('p.small.muted', { text: hint }) : null, extra?.node, field('Reason', reason, 'The student sees this.')],
    send: async () => { const r = await api.post(path, { ...body, ...extra?.read(), reason: reason.value }); toast(r.message); done?.(); } });
}
export const removeDialog = (type, id, what, done) => reasonDialog({ title: `Remove this ${what}?`, hint: 'Nobody else sees it any more. You can put it back later.', label: `Remove ${what}`, path: `/community/manage/${type}/${id}/remove`, done });

/* ----------------------------------------------------------------- files */
const sizeText = (n) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(1)} MB`);
const pictures = new Map();                       // file id -> address in this browser
async function picture(id) {
  if (!pictures.has(id)) {
    pictures.set(id, api.blob(`/community/files/${id}`).then(b => URL.createObjectURL(b)).catch((e) => { pictures.delete(id); throw e; }));
    // Old ones are let go; they load again when needed.
    if (pictures.size > 80) { const [first, url] = pictures.entries().next().value; pictures.delete(first); url.then(u => URL.revokeObjectURL(u)).catch(() => {}); }
  }
  return pictures.get(id);
}
const near = new IntersectionObserver((entries) => entries.forEach(({ isIntersecting, target }) => { if (isIntersecting) { near.unobserve(target); target.load(); } }), { rootMargin: '300px' });
function pictureTile(f) {
  const img = el('img', { alt: '' });
  const b = el('button.cn-pic', { type: 'button', 'aria-label': `Open picture ${f.name}`, style: f.width ? { aspectRatio: `${f.width} / ${f.height}` } : {}, onclick: () => showPicture(f) }, img);
  b.load = () => picture(f.id).then(u => { img.src = u; b.classList.add('ready'); }).catch(() => { b.classList.add('gone'); b.append(icon('image')); });
  near.observe(b);
  return b;
}
function showPicture(f) {
  const img = el('img.cn-pic-full', { alt: f.name });
  picture(f.id).then(u => { img.src = u; }).catch(fail);
  modal({ title: f.name, width: '920px', body: img, actions: [{ label: 'Download', keepOpen: true, onClick: () => save(f) }, { label: 'Close', variant: 'primary' }] });
}
const save = (f) => api.download(`/community/files/${f.id}`, f.name).catch(fail);
export function fileList(files) {
  if (!files?.length) return null;
  const pics = files.filter(f => f.image); const docs = files.filter(f => !f.image);
  return el('div.cn-files', {},
    pics.length ? el(`div.cn-pics.n${Math.min(4, pics.length)}`, {}, pics.map(pictureTile)) : null,
    docs.map(f => el('button.cn-doc', { type: 'button', onclick: () => save(f), 'aria-label': `Download ${f.name}` }, icon('file'), say('span.cn-doc-name', f.name), el('span.cn-sub', { text: sizeText(f.size) }), icon('download'))));
}

/** Makes a photo smaller and drops what the camera wrote in it, such as the place. */
async function smaller(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const k = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const type = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
    const blob = await new Promise(done => c.toBlob(done, type, 0.86));
    return new File([blob], file.name.replace(/\.\w+$/, type === 'image/png' ? '.png' : '.jpg'), { type });
  } catch { return file; }                        // the server checks it and says what is wrong
}
const ACCEPT = '.pdf,.docx,.pptx,.txt,.png,.jpg,.jpeg,.webp';
/** Chooses and uploads files. ids() is what to send; busy() is true while one is on its way. */
export function filePicker({ max = 4, files = [], label = 'Add file', spec = 'button.btn.btn-sm.btn-ghost', onchange = () => {} } = {}) {
  const list = files.map(f => ({ ...f, done: true, old: true }));
  const tray = el('div.cn-tray');
  const chooser = el('input', { type: 'file', accept: ACCEPT, multiple: '', hidden: '', 'aria-label': label, onchange: () => { add([...chooser.files]); chooser.value = ''; } });
  const button = el(spec, { type: 'button', 'aria-label': label, title: `${label}: PDF, Word, PowerPoint, text or picture, up to 10 MB`, onclick: () => chooser.click() }, icon('paperclip'), spec.includes('icon-btn') ? null : label);
  const draw = () => {
    tray.replaceChildren(...list.map(f => el('div.cn-tray-item', {}, icon(f.image || /^image/.test(f.type || '') ? 'image' : 'file'), say('span.cn-doc-name', f.name),
      f.done ? null : el('progress', { max: '1', value: String(f.at || 0), 'aria-label': `Uploading ${f.name}` }), iconBtn('x', `Remove ${f.name}`, () => drop(f)))));
    button.disabled = list.length >= max;
    if (ready) onchange();
  };
  let ready = false;
  const drop = (f) => { list.splice(list.indexOf(f), 1); draw(); if (f.done && !f.old) api.del(`/community/files/${f.id}`).catch(() => {}); f.gone = true; };
  async function add(chosen) {
    if (list.length + chosen.length > max) toast(`You can add up to ${max} files.`, 'error');
    await Promise.all(chosen.slice(0, max - list.length).map(async (raw) => {
      const f = { name: raw.name, type: raw.type, at: 0 };
      list.push(f); draw();
      try {
        const file = await smaller(raw);
        if (file.size > 10 * 1024 * 1024) throw new Error(`${raw.name} is larger than 10 MB.`);
        const r = await api.uploadWithProgress('/community/files', file, 'file', (at) => { f.at = at; const p = tray.children[list.indexOf(f)]?.querySelector('progress'); if (p) p.value = at; });
        Object.assign(f, r.file, { done: true });
        if (f.gone) return api.del(`/community/files/${f.id}`).catch(() => {});
      } catch (e) { fail(e); if (list.includes(f)) list.splice(list.indexOf(f), 1); }
      draw();
    }));
  }
  draw();
  ready = true;
  return { button, chooser, tray, add, ids: () => list.filter(f => f.done).map(f => f.id), busy: () => list.some(f => !f.done), count: () => list.length, reset: () => { list.length = 0; draw(); } };
}

/* -------------------------------------------------------------- mentions */
/** Offers names after "@" in a text box. ids(text) gives the people still named in it. */
export function mentions(area, known = []) {
  const picked = new Map(known.map(m => [m.id, m.name]));
  const list = el('div.cn-names.hidden', { role: 'listbox', 'aria-label': 'People to mention' });
  const wrap = el('div.cn-mentions', {}, area, list);
  let turn = 0; let options = []; let at = 0;
  const id = `names-${Math.random().toString(36).slice(2, 8)}`;
  list.id = id;
  const hide = () => { options = []; list.classList.add('hidden'); area.removeAttribute('aria-activedescendant'); };
  const mark = (i) => { at = i; [...list.children].forEach((n, k) => { n.setAttribute('aria-selected', String(k === i)); }); area.setAttribute('aria-activedescendant', `${id}-${i}`); list.children[i]?.scrollIntoView({ block: 'nearest' }); };
  const start = () => /(?:^|\s)@([\p{L}\p{M}. ]{0,30})$/u.exec(area.value.slice(0, area.selectionStart));
  const pick = (p) => {
    const m = start(); if (!m) return hide();
    const from = area.selectionStart - m[1].length;
    area.setRangeText(`${p.name} `, from, area.selectionStart, 'end');
    picked.set(p.id, p.name); hide(); area.focus(); area.dispatchEvent(new Event('input', { bubbles: true }));
  };
  area.setAttribute('aria-autocomplete', 'list'); area.setAttribute('aria-controls', id);
  area.addEventListener('input', async () => {
    const m = start(); const my = ++turn;
    if (!m || [...picked.values()].some(n => m[1].startsWith(`${n} `))) return hide();
    await new Promise(r => setTimeout(r, 160));
    if (my !== turn) return;
    try {
      const { people } = await api.get(`/community/people/lookup?q=${encodeURIComponent(m[1].trim())}`, { background: true });
      if (my !== turn || !people.length) return hide();
      options = people;
      list.replaceChildren(...people.map((p, i) => el('div.cn-option', { role: 'option', id: `${id}-${i}`, onpointerdown: (e) => { e.preventDefault(); pick(p); } }, face(p, 'xs'), say('span', p.name), say('span.cn-sub', p.department))));
      list.classList.remove('hidden'); mark(0);
    } catch { hide(); }
  });
  area.addEventListener('keydown', (e) => {
    if (!options.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); mark((at + (e.key === 'ArrowDown' ? 1 : options.length - 1)) % options.length); }
    else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); e.stopImmediatePropagation(); pick(options[at]); }
    else if (e.key === 'Escape') { e.stopPropagation(); hide(); }
  });
  area.addEventListener('blur', () => setTimeout(hide, 120));
  return { node: wrap, ids: () => [...picked].filter(([, n]) => area.value.includes(`@${n}`)).map(([i]) => i), add: (p) => picked.set(p.id, p.name) };
}

/* -------------------------------------------------- the frame of a page */
const badge = (attr) => { const n = attr ? unreadChats() : here().reports || 0; return el(`span.pill${n ? '' : '.hidden'}`, { [attr ? 'data-connect-unread' : 'data-connect-reports']: '', text: n > 99 ? '99+' : String(n) }); };
const LEFT = () => [
  ['Community home', '#/connect', 'home'], !is.student() ? null : ['My discussions', '#/connect/discussions', 'quote'], ['Project collaboration', '#/connect/projects', 'rocket'], ['Channels', '#/connect/channels', 'hash'],
  !is.student() ? null : ['Messages', '#/connect/messages', 'chat', () => badge(true)], !is.student() ? null : ['My groups', '#/connect/messages?kind=groups', 'users'], ['People', '#/connect/people', 'user-plus'],
  !is.student() ? null : ['Saved posts', '#/connect/saved', 'bookmark'], ['Leaderboard', '#/connect/leaderboard', 'trophy'], ['Discover', '#/connect/discover', 'compass', null, 'cn-narrow'],
  here().moderator ? ['Moderation', '#/connect/manage', 'shield', () => badge(false)] : null, !is.student() ? null : ['Settings', '#/connect/settings', 'settings']
].filter(Boolean);

/** Name, tagline and search, the same on every community page. */
function masthead(q = '') {
  const box = el('input', { type: 'search', name: 'q', placeholder: 'Search posts, projects and people', 'aria-label': 'Search MESKC CONNECT', value: q, maxlength: '80', autocomplete: 'off' });
  return el('header.cn-mast', {},
    el('a.cn-brand', { href: '#/connect' }, el('span.cn-mark', { 'aria-hidden': 'true' }, icon('share')), el('span', {}, el('b', { text: 'MESKC CONNECT' }), el('span.cn-tagline', { text: 'Connect. Share. Learn. Grow Together.' }))),
    el('form.cn-search', { role: 'search', onsubmit: (e) => { e.preventDefault(); if (box.value.trim().length > 1) navigate(`/connect/search?q=${encodeURIComponent(box.value.trim())}`); } }, icon('search'), box));
}
/**
 * The three columns: where to go, the page itself, and what is happening.
 * On narrow screens the first becomes a row of tabs and the last a page, Discover.
 */
export function frame({ active, main, side = true, q, wide = false }) {
  const page = el(`div.page.cn${wide ? '.cn-wide' : ''}`, {},
    masthead(q),
    el(`div.cn-cols${side ? '' : '.no-side'}`, {},
      el('nav.subnav.cn-left', { 'aria-label': 'MESKC CONNECT' }, LEFT().map(([label, href, glyph, extra, cls]) =>
        el(`a.subnav-pill${href === active ? '.active' : ''}${cls ? `.${cls}` : ''}`, { href, 'aria-current': href === active ? 'page' : null }, icon(glyph), label, extra?.()))),
      el('div.cn-main', {}, main),
      side ? el('aside.cn-side', { 'aria-label': 'Happening in the community' }, sidePanels()) : null));
  onPage(page, {
    ended: reload,
    presence: ({ user_id, online }) => page.querySelectorAll(`.cn-face[data-user="${user_id}"] .cn-dot`).forEach(d => { d.classList.toggle('on', online); d.setAttribute('aria-label', online ? 'Online' : 'Offline'); })
  });
  return page;
}
export const heading = (title, lede, ...actions) => el('div.cn-head', {}, el('div', {}, say('h1', title), lede ? say('p.muted', lede) : null), actions.some(Boolean) ? el('div.row.wrap', {}, actions) : null);

/* ------------------------------------------------ what is happening: right */
let homeCache = { at: 0, who: 0, data: null };
/** The side panels are the same on every page, so they are asked for at most once a minute. */
export async function homeData(fresh) {
  if (fresh || homeCache.who !== me() || Date.now() - homeCache.at > 60000) homeCache = { at: Date.now(), who: me(), data: await api.get('/community/home', { background: true }) };
  return homeCache.data;
}
const panel = (title, more, ...body) => el('section.card.card-tight.cn-panel', {}, el('div.cn-panel-head', {}, el('h2', { text: title }), more ? el('a.small', { href: more, 'aria-label': `See all: ${title}`, text: 'See all' }) : null), body);
const none = (text) => el('p.small.muted', { text });
const startText = (e) => (e.live ? 'Open now' : new Date(e.starts_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }));
export function panels(d) {
  return [
    panel('Trending topics', null, d.tags.length ? el('div.tag-list', {}, d.tags.map(t => el('a.badge.cn-topic', { href: `#/connect?tag=${encodeURIComponent(t.tag)}`, title: plural(t.posts, 'post') }, document.createTextNode(`#${t.tag}`), el('span', { text: String(t.posts) })))) : none('Hashtags people use appear here.')),
    is.student() ? panel('Suggested connections', '#/connect/people', d.suggestions.length ? d.suggestions.map(p => personRow(p, p.why, connectButton(p))) : none('Add skills and interests to your profile to get suggestions.')) : null,
    panel('Active discussions', '#/connect?sort=discussed', d.active.length ? el('ul.cn-lines', {}, d.active.map(p => el('li', {}, say('a', p.title || p.body || 'Post', { href: `#/connect/posts/${p.id}` }), say('span.cn-sub', `${plural(p.comments, 'comment')} in ${p.channel}`)))) : none('Posts with new comments appear here.')),
    d.projects.length ? panel('Popular project ideas', '#/connect/projects', el('ul.cn-lines', {}, d.projects.map(p => el('li', {}, say('a', p.title, { href: `#/connect/projects/${p.id}` }), say('span.cn-sub', `${plural(p.places, 'place')} open · ${p.skills.slice(0, 3).join(', ')}`))))) : null,
    panel('Coming up', '#/events', d.upcoming.length ? el('ul.cn-lines', {}, d.upcoming.map(e => el('li', {}, say('a', e.title, { href: e.link }), say('span.cn-sub', `${e.kind} · ${startText(e)}`)))) : none('Events and competitions appear here.')),
    d.leaders.length ? panel('Top contributors this month', '#/connect/leaderboard', d.leaders.map(l => personRow(l.person, plural(l.points, 'point')))) : null,
    panel(`Online now (${d.online.count})`, '#/connect/people?view=online', d.online.people.length ? el('div.cn-online', {}, d.online.people.map(p => el('a', { href: personHref(p), title: p.name, 'aria-label': p.name }, face(p, 'md', true)))) : none('Nobody else is online right now.'))
  ].filter(Boolean);
}
function sidePanels() {
  const box = el('div.cn-side-in', {}, el('div.skel.skel-block'), el('div.skel.skel-block'));
  const show = async (fresh) => { try { const d = await homeData(fresh); box.replaceChildren(...panels(d)); } catch (e) { if (e.payload?.code) return; box.replaceChildren(failed(e, () => show(true))); } };
  show();
  return box;
}

/* ------------------------------------------------- joining and suspension */
export const GUIDELINES = [
  ['Be kind', 'Disagree with ideas, never attack people. No bullying, hate or harassment, in public or in messages.'],
  ['Be honest', 'Post your own work and say where other work comes from. No fake offers, false news or pretending to be someone else.'],
  ['Keep it useful', 'Choose the right channel. No advertising, chain messages or the same post again and again.'],
  ['Protect privacy', 'Do not post phone numbers, addresses, marks or photos of others without their permission.'],
  ['Stay safe', 'Never share passwords or pay anyone for a job. Report what worries you.']
];
export const guidelineList = () => el('ul.cn-rules', {}, GUIDELINES.map(([a, b]) => el('li', {}, el('b', { text: a }), ` ${b}`)));
function joinView(s) {
  const agree = el('input', { type: 'checkbox', name: 'agree' });
  const button = el('button.btn.btn-primary.btn-lg', { type: 'button', disabled: true, onclick: act(async () => { const r = await api.post('/community/join', { agree: true }); toast(r.message); await status(true); reload(); }) }, 'Join MESKC CONNECT');
  agree.addEventListener('change', () => { button.disabled = !agree.checked; });
  return el('div.page.cn', {}, el('section.card.cn-join', {},
    el('div.cn-join-top', {}, el('span.cn-mark', { 'aria-hidden': 'true' }, icon('share')), el('div', {}, el('h1', { text: 'MESKC CONNECT' }), el('p.muted', { text: 'Connect. Share. Learn. Grow Together.' }))),
    el('p', { text: s.was_member ? 'Welcome back. Join again to take part. Your earlier posts are still here.' : 'A place for students of the college to talk, share what they learn, find a project team and help each other.' }),
    el('div.cn-join-cols', {},
      el('div', {}, el('h2', { text: 'Community guidelines' }), guidelineList()),
      el('div', {}, el('h2', { text: 'What other members can see' }), el('ul.cn-rules', {},
        el('li', { text: 'Your name, photo, department and batch, and the skills, interests, about text and career goal from your profile.' }),
        el('li', { text: 'Your GitHub and LinkedIn links, whether you are online, and your contribution points. You can hide each of these in Settings.' }),
        el('li', { text: 'Your verified projects, issued certificates, public posts, comments and community projects.' }),
        el('li', { text: 'Never your marks, roll number, email, phone, resume or placement details.' })),
      el('p.small.muted', { text: 'Private messages can be read only by the people in the conversation. The placement cell sees a message only if someone in it reports it. Recruiters have no access. You can leave at any time.' }))),
    el('label.check', {}, agree, el('span', { text: 'I have read the guidelines and will follow them.' })), button));
}
const suspendedView = (s) => el('div.page.cn', {}, el('section.card.cn-join', {}, emptyState('ban', 'Your access is suspended', `Reason: ${s.suspended?.reason || 'not given'}. ${s.suspended?.until ? `It ends on ${dateTime(s.suspended.until)}.` : 'No end date is set.'} The rest of the portal works as before.`,
  is.student() ? el('a.btn', { href: '#/helpdesk', text: 'Ask the placement cell' }) : null)));

/** Every community page goes through here: join first, or see why not. */
export const community = (view) => async (ctx) => {
  let s = await status();
  const screen = () => ({ new: joinView, suspended: suspendedView, none: () => el('div.page', {}, emptyState('lock', 'Not available for your account', 'MESKC CONNECT is for students. Officers need permission from the placement cell.', el('a.btn.btn-primary', { href: '#/', text: 'Go to dashboard' }))) })[s.state];
  if (screen()) { s = await status(true); if (screen()) return screen()(s); }     // it may have changed since
  try { return await view(ctx); } catch (e) {
    if (!e.payload?.code) throw e;
    s = await status(true);
    if (screen()) return screen()(s);
    throw e;
  }
};
export { el, icon, api, toast, modal, confirmAction, emptyState, field, select, textarea, loading, failed, live, onPage, navigate, is, state };
