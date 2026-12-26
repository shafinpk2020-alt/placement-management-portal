import { api } from '../api.js';
import { el, input, select, toast, modal, emptyState, date, icon } from '../ui.js';
import { formatText, readMinutes } from '../components/career_text.js';
import { loadProgress, saveButton } from '../components/career_progress.js';
import { CONTENT_TYPE_LABEL, PAGE, careerSubNav, levelBadge, pickRow, matchesWords, moreButton } from './career_common.js';

const TYPE_ICON = {
  article: 'book', instructions: 'clipboard', interview_guide: 'mic', technical: 'code', communication: 'chat',
  aptitude: 'brain', gd_tips: 'users', job_application: 'file', professional_dev: 'briefcase', announcement: 'megaphone'
};
const NO_PROGRESS = { on: false, get: () => ({ saved: 0, status: '', note: '' }) };

const added = (r) => r.publish_at || r.created_at || '';
const length = (r) => (r.content && ['Article', 'PDF'].includes(r.resource_format) ? `${readMinutes(r.content)} min read` : r.resource_format);

const pdfButton = (r, cls = '.btn-sm') => (r.file_name ? el(`button.btn${cls}`, {
  type: 'button', text: 'PDF ↓',
  onclick: () => api.download(`/career/resources/${r.id}/file`, r.file_name).catch(e => toast(e.message, 'error'))
}) : null);
const linkButton = (r, cls = '.btn-sm') => (r.external_url
  ? el(`a.btn${cls}`, { href: r.external_url, target: '_blank', rel: 'noopener noreferrer', text: 'Open ↗' }) : null);

/** A resource card. The overview page uses it without progress. */
export function resourceCard(r, { progress = NO_PROGRESS, onOpen = () => openResource(r.id), onChange } = {}) {
  const read = progress.get('resource', r.id).status === 'done';
  return el('article.card.res-card', { 'data-id': r.id },
    el('div.res-top', {},
      el('span.link-ico', {}, icon(TYPE_ICON[r.content_type] || 'book')),
      el('span.small.muted.grow', { text: CONTENT_TYPE_LABEL[r.content_type] || r.content_type }),
      saveButton(progress, 'resource', r.id, r.title, onChange)),
    el('h3', {}, document.createTextNode(r.title)),
    r.summary ? el('p.small.muted', { text: r.summary }) : null,
    el('div.res-foot', {},
      el('div.row.wrap', {},
        read ? el('span.badge.badge-green', {}, icon('check'), 'Read') : null,
        levelBadge(r.skill_level),
        el('span.small.muted', { text: length(r) })),
      el('div.row.wrap', {},
        pdfButton(r), linkButton(r),
        el('button.btn.btn-sm.btn-primary', { type: 'button', text: read ? 'Read again' : 'Read', 'aria-label': `Read ${r.title}`, onclick: onOpen })))
  );
}

/**
 * Opens one resource for reading. `all` lets the reader suggest what comes next;
 * onClose(id) runs once the reader has gone.
 */
export async function openResource(id, { progress = NO_PROGRESS, all = [], onClose } = {}) {
  let r;
  try { ({ resource: r } = await api.get(`/career/resources/${id}`)); }
  catch (e) { toast(e.message, 'error'); return; }

  // Close to this one first: same type, then same category, then the rest. Unread only.
  const next = all.filter(x => x.id !== r.id && progress.get('resource', x.id).status !== 'done')
    .map((x, i) => ({ x, k: (x.content_type === r.content_type ? 0 : x.category === r.category ? 1 : 2) * 1000 + i }))
    .sort((a, b) => a.k - b.k).slice(0, 2).map(o => o.x);

  let close = () => {};
  const go = (other) => { close(); openResource(other.id, { progress, all, onClose }); };

  const readBtn = progress.on ? el('button.btn', { type: 'button' }) : null;
  const drawRead = () => {
    const done = progress.get('resource', r.id).status === 'done';
    readBtn.classList.toggle('btn-primary', !done);
    readBtn.setAttribute('aria-pressed', String(done));
    readBtn.replaceChildren(icon('check'), done ? 'Read' : 'Mark as read');
  };
  if (readBtn) {
    drawRead();
    readBtn.addEventListener('click', async () => {
      readBtn.disabled = true;
      const done = progress.get('resource', r.id).status === 'done';
      await progress.set('resource', r.id, { status: done ? '' : 'done' });
      readBtn.disabled = false;
      drawRead();
      readBtn.focus({ preventScroll: true });
    });
  }

  const reader = el('div.res-reader', {},
      el('div.row.wrap', {},
        el('span.badge.badge-ink', { text: CONTENT_TYPE_LABEL[r.content_type] || r.content_type }),
        el('span.badge', { text: r.category }),
        levelBadge(r.skill_level),
        el('span.small.muted', { text: `${length(r)} · ${date(added(r))}` })),
      r.summary ? el('p.res-lede', { text: r.summary }) : null,
      r.content ? formatText(r.content) : null,
      el('div.row.wrap.res-actions', {},
        readBtn,
        pdfButton(r, ''), linkButton(r, ''),
        saveButton(progress, 'resource', r.id, r.title)),
      next.length ? el('section.res-next', {},
        el('h3', { text: 'Read next' }),
        next.map(x => el('button.link-row', { type: 'button', onclick: () => go(x) },
          el('span.link-ico', {}, icon(TYPE_ICON[x.content_type] || 'book')),
          el('span.grow', {}, el('b', {}, document.createTextNode(x.title)), el('span.small.muted', { text: length(x) })),
          icon('chevron-right')))) : null
    );
  close = modal({ title: r.title, width: '760px', body: reader, actions: [{ label: 'Close' }] });
  new MutationObserver((_, watch) => {
    if (reader.isConnected) return;
    watch.disconnect();
    onClose?.(r.id);
  }).observe(document.getElementById('modal-root'), { childList: true });
}

/* ==========================================================================
   Career Development Resources (Student Browser)
   ========================================================================== */
export async function careerResourcesView({ query = {} } = {}) {
  const [{ resources: all }, progress] = await Promise.all([api.get('/career/resources'), loadProgress()]);
  const isRead = (r) => progress.get('resource', r.id).status === 'done';
  const isSaved = (r) => !!progress.get('resource', r.id).saved;

  let type = CONTENT_TYPE_LABEL[query.content_type] ? query.content_type : '';
  let shown = PAGE;
  const list = el('div');
  const hero = el('div');
  const count = el('p.small.muted.career-count', { role: 'status' });
  const q = input('q', { type: 'search', placeholder: 'Search guides and articles', 'aria-label': 'Search career resources', value: query.q || '' });
  const level = select('skill_level', [['', 'All levels'], 'Beginner', 'Intermediate', 'Advanced'], query.skill_level || '', { 'aria-label': 'Level' });
  const formats = [...new Set(all.map(r => r.resource_format))].sort();
  const fmt = select('resource_format', [['', 'All formats'], ...formats], query.resource_format || '', { 'aria-label': 'Format' });
  const show = select('show', [['', 'Read and unread'], ['unread', 'Unread'], ['read', 'Read'], ['saved', 'Saved']], '', { 'aria-label': 'My progress' });
  const sort = select('sort', [['', 'Recommended first'], ['new', 'Newest first'], ['short', 'Shortest first'], ['name', 'Name']], '', { 'aria-label': 'Sort by' });

  const passes = (r) => (!level.value || r.skill_level === level.value)
    && (!fmt.value || r.resource_format === fmt.value)
    && (show.value !== 'unread' || !isRead(r))
    && (show.value !== 'read' || isRead(r))
    && (show.value !== 'saved' || isSaved(r))
    && matchesWords(q.value, [r.title, r.summary, r.category, r.content, CONTENT_TYPE_LABEL[r.content_type]]);
  const orders = {
    '': () => 0,                       // the server already puts recommended ones first
    new: (a, b) => added(b).localeCompare(added(a)) || b.id - a.id,
    short: (a, b) => readMinutes(a.content) - readMinutes(b.content),
    name: (a, b) => a.title.localeCompare(b.title)
  };
  const picks = pickRow('Type', () => {
    const found = all.filter(passes);
    return [['', 'All', found.length], ...Object.entries(CONTENT_TYPE_LABEL)
      .filter(([k]) => k === type || all.some(r => r.content_type === k))
      .map(([k, label]) => [k, label, found.filter(r => r.content_type === k).length])];
  }, () => type, (v) => { type = v; shown = PAGE; drawList(); });

  // The list is redrawn after reading, so put the keyboard back on the same card.
  const open = (r) => openResource(r.id, { progress, all, onClose: (id) => {
    if (!list.isConnected) return;
    refresh();
    if (!document.querySelector('.modal')) list.querySelector(`[data-id="${id}"] .btn-primary`)?.focus({ preventScroll: true });
  } });

  function drawHero() {
    const read = all.filter(isRead).length;
    const next = all.find(r => !isRead(r));
    hero.replaceChildren(...(progress.on && all.length ? [el('section.card.res-hero', { 'aria-label': 'Your reading' },
      el('div', {},
        el('h2', { text: `${read} of ${all.length} read` }),
        el('div.meter.plain', { role: 'progressbar', 'aria-label': 'Resources read', 'aria-valuemin': '0', 'aria-valuemax': String(all.length), 'aria-valuenow': String(read) },
          el('span', { style: { width: `${(read / all.length) * 100}%` } })),
        el('p.small.muted', { text: `${all.filter(isSaved).length} saved for later` })),
      next ? el('div.res-hero-next', {},
        el('div.grow', {},
          el('span.small.muted', { text: read ? 'Next for you' : 'Start here' }),
          el('b', {}, document.createTextNode(next.title)),
          el('span.small.muted', { text: length(next) })),
        el('button.btn.btn-primary', { type: 'button', text: 'Read', 'aria-label': `Read ${next.title}`, onclick: () => open(next) }))
        : el('p.muted', { text: 'You have read everything here. New articles will show up as the career team adds them.' })
    )] : []));
  }
  function drawList() {
    const found = all.filter(r => (!type || r.content_type === type) && passes(r)).sort(orders[sort.value]);
    count.textContent = found.length === 1 ? '1 resource' : `${found.length} resources`;
    list.replaceChildren(...(found.length ? [
      el('div.res-grid', {}, found.slice(0, shown).map(r => resourceCard(r, { progress, onOpen: () => open(r), onChange: () => { drawHero(); picks.draw(); } }))),
      moreButton(shown, found.length, () => {
        const at = shown;
        shown += PAGE;
        drawList();
        list.querySelectorAll('.res-card')[at]?.querySelector('.btn-primary').focus();
      })
    ].filter(Boolean) : [emptyState('📚', 'Nothing matches', all.length ? 'Clear the search or choose another filter.' : 'Articles appear here once the career team publishes them.',
        all.length ? el('button.btn', { type: 'button', text: 'Clear filters', onclick: () => { [q, level, fmt, show].forEach(n => { n.value = ''; }); type = ''; shown = PAGE; refresh(); q.focus(); } }) : null)]));
  }
  function refresh() { drawHero(); picks.draw(); drawList(); }

  let timer;
  const filter = () => { shown = PAGE; picks.draw(); drawList(); };
  q.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(filter, 150); });
  [level, fmt, show, sort].forEach(n => n.addEventListener('change', filter));
  refresh();

  const wanted = all.find(r => r.id === Number(query.open));
  if (wanted) setTimeout(() => open(wanted), 60);

  return el('div.page', {},
    el('div.page-head', {},
      el('h1', { text: 'Career resources' }),
      el('p.muted', { text: 'Short guides on resumes, aptitude, communication and technical topics.' })
    ),
    careerSubNav('/career/resources'),
    hero,
    picks.row,
    el('div.filters.career-filters', {}, q, level, formats.length > 1 ? fmt : null, progress.on ? show : null, sort),
    count,
    list
  );
}
