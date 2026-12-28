import { api } from '../api.js';
import { onRestore } from '../connection.js';
import { el, loading, failed, pagerBar, pageSize, sortHeads } from '../ui.js';

/**
 * A list the server searches, sorts and sends one page at a time.
 *
 *   address  () => '/admin/users?role=student', the filters as they stand
 *   rows     the key of the rows in the answer
 *   draw     (rows, answer, table) => what to show; pass `table` as the
 *            properties of the list's el('table', …)
 *   empty    (answer) => what to show when nothing matches
 *   sorts    { 'Heading': 'the server's name for it' }
 *   after    (answer) => anything else on the page that uses it
 *   fetch    (address) => the answer, when it is not a plain GET
 *
 * load() starts at page 1, for a changed filter; refresh() stays on the page,
 * after an edit. A server that sends no page details gets a list paged here.
 */
export function pagedList(host, { address, rows, draw, empty, sorts = {}, after, waiting, fetch = (path) => api.get(path, { background: true }) }) {
  const box = el('div');
  const now = { page: 1, sort: null, dir: 'asc' };
  let turn = 0;
  let drawn = false;
  const pager = pagerBar({ go: (page) => { now.page = page; run(true); }, resize: () => { now.page = 1; run(); } });
  const count = el('p.sr-only', { role: 'status' });
  host.replaceChildren(count, box, pager.node);

  async function run(moved) {
    const my = ++turn;
    if (drawn) { box.classList.add('is-busy'); box.setAttribute('aria-busy', 'true'); }
    else box.replaceChildren(loading(waiting));
    const path = address();
    const ask = new URLSearchParams({ page: now.page, page_size: pageSize() });
    if (now.sort) { ask.set('sort', now.sort); ask.set('dir', now.dir); }
    try {
      const res = await fetch(`${path}${path.includes('?') ? '&' : '?'}${ask}`);
      if (my !== turn) return;
      const held = box.contains(document.activeElement) && document.activeElement.closest('th');
      const heldAt = held ? [...held.parentNode.children].indexOf(held) : -1;
      const list = res[rows];
      const p = res.paging || olderPages(res, list.length);
      after?.(res);
      if (p) now.page = p.page;
      const made = list.length ? draw(list, res, p ? { 'data-remote': '' } : {}) : empty(res);
      box.replaceChildren(...[made].flat().filter(Boolean));
      const table = p && box.querySelector('table[data-remote]');
      if (table) {
        const names = [...table.querySelectorAll('thead th')].map(th => th.textContent.trim());
        const mark = sortHeads(table, (i, name) => res.paging && name in sorts, (i, dir) => {
          now.sort = sorts[names[i]]; now.dir = dir === 'ascending' ? 'asc' : 'desc'; now.page = 1; run();
        });
        const at = now.sort ? names.findIndex(n => sorts[n] === now.sort) : -1;
        if (at >= 0) mark(at, now.dir === 'asc' ? 'ascending' : 'descending');
        if (heldAt >= 0) table.querySelectorAll('thead th')[heldAt]?.querySelector('button')?.focus({ preventScroll: true });
      }
      if (p) pager.show(p); else pager.node.classList.add('hidden');
      count.textContent = p?.total > 10 ? '' : `${list.length} ${list.length === 1 ? 'result' : 'results'}`;
      if (moved) host.scrollIntoView({ block: 'nearest' });
      drawn = true;
    } catch (e) {
      if (my !== turn) return;
      drawn = false;
      pager.node.classList.add('hidden');
      box.replaceChildren(failed(e, () => run()));
      // It loads by itself once the portal is back.
      if (e.kind === 'offline' || e.kind === 'network') onRestore(() => { if (my === turn && host.isConnected) run(); });
    } finally {
      if (my === turn) { box.classList.remove('is-busy'); box.removeAttribute('aria-busy'); }
    }
  }
  return { load: () => { now.page = 1; return run(); }, refresh: () => run() };
}

/** The events lists were sent in pages of a fixed size before `paging` existed. */
function olderPages(res, shown) {
  if (!res.pages) return null;
  const size = res.page < res.pages ? shown : Math.ceil((res.total - shown) / Math.max(1, res.page - 1));
  const from = res.total ? (res.page - 1) * size + 1 : 0;
  return { page: res.page, pages: res.pages, total: res.total, page_size: size, from, to: from ? from + shown - 1 : 0 };
}
