/* ==========================================================================
   Motion. Purely visual: cards and sections ease in one after another,
   figures count up to their real value, and the menu highlight slides to the
   page you chose. Nothing here changes data, text, routes or handlers: every
   figure ends on exactly the text the page put there, and nothing runs at all
   when the reader's system asks for reduced motion.
   ========================================================================== */

const still = matchMedia('(prefers-reduced-motion: reduce)');
const phone = matchMedia('(max-width: 720px)');   // the menu is a drawer there

/* Blocks that ease in: the page's own sections, the cards in its grids, and
   the first rows of each table. */
const BLOCKS = [
  ':scope > :not(.loading)',
  ':scope :is(.kpis, .dash, .grid, .stat-strip, .dash > .stack) > *',
  ':scope tbody > tr:nth-child(-n + 12)'
].join(', ');
/* Figures that count up from zero to the value already on the page. */
const FIGURES = '.kpi .v, .stat .v, .donut-center b, .ring b';
const MONTHS = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/i;

let shown = null;            // { hash, loading } of the page last put on screen
const seen = new WeakSet();     // figures already counted

/* ------------------------------------------------------------ entrances */

const watcher = 'IntersectionObserver' in window ? new IntersectionObserver((entries) => {
  let k = 0;
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    watcher.unobserve(e.target);
    begin(e.target, (k++) * 60);
  }
}, { rootMargin: '0px 0px -6% 0px' }) : null;

/** Start one block's entrance after `delay` ms; its own figures count with it. */
function begin(node, delay, figures = true) {
  node.style.setProperty('--d', `${delay}ms`);
  node.classList.remove('m-wait');
  node.classList.add('m-in');
  if (figures) node.querySelectorAll(FIGURES).forEach(f => { if (f.closest('.m-in, .m-wait') === node) countUp(f, delay + 120); });
}

/** Once a block and the charts in it have arrived, drop the classes, so a
    later change inside it (a new chart, say) shows at once. */
function settle(e) {
  const node = e.target;
  if (e.animationName !== 'm-enter' || !node.classList.contains('m-in')) return;
  setTimeout(() => {
    node.classList.remove('m-in');
    node.style.removeProperty('--d');
  }, 1400);
}

function enter(page) {
  const view = window.innerHeight || 800;
  let k = 0;
  const blocks = [...page.querySelectorAll(BLOCKS)].slice(0, 160);
  for (const node of blocks) {
    // Leave alone anything that already has an animation of its own.
    const own = getComputedStyle(node).animationName;
    if (own && own !== 'none' && !/^(rise|fade|page-in)$/.test(own)) continue;
    if (node.offsetParent === null && getComputedStyle(node).position !== 'fixed') continue;
    const top = node.getBoundingClientRect().top;
    if (top < view || !watcher) begin(node, Math.min(k++ * 45, 420), false);
    else { node.classList.add('m-wait'); watcher.observe(node); }
  }
  // Each figure counts with the card it sits in; one in a card further down
  // the page waits until that card scrolls into view.
  page.querySelectorAll(FIGURES).forEach(f => {
    const block = f.closest('.m-in, .m-wait');
    if (!block) countUp(f, 160);
    else if (block.classList.contains('m-in')) countUp(f, parseFloat(block.style.getPropertyValue('--d')) + 120);
  });
}

/* -------------------------------------------------------------- counters */

function countUp(node, delay) {
  if (seen.has(node)) return;
  seen.add(node);
  const text = node.textContent;
  if (!text || text.length > 28 || MONTHS.test(text) || /[:@]/.test(text)) return;
  const parts = text.split(/(\d[\d,]*(?:\.\d+)?)/);
  const nums = [];
  for (let i = 1; i < parts.length; i += 2) {
    const raw = parts[i];
    const value = Number(raw.replace(/,/g, ''));
    if (!Number.isFinite(value)) return;
    if (!raw.includes(',') && !raw.includes('.') && value >= 1900 && value <= 2100) return;   // a year
    const decimals = (raw.split('.')[1] || '').length;
    const indian = /^\d{1,2}(,\d\d)+,\d{3}/.test(raw);
    nums.push({ i, value, decimals, commas: raw.includes(','), indian });
  }
  if (!nums.length || nums.every(n => n.value === 0)) return;
  if (text.replace(/[\d,.\s%₹$+\-–/]/g, '').length > 12) return;   // mostly words, not a figure

  const show = (t) => {
    const out = parts.slice();
    for (const n of nums) {
      const v = n.value * t;
      out[n.i] = n.commas
        ? v.toLocaleString(n.indian ? 'en-IN' : 'en-US', { minimumFractionDigits: n.decimals, maximumFractionDigits: n.decimals })
        : v.toFixed(n.decimals);
    }
    return out.join('');
  };
  const ease = (t) => 1 - (1 - t) ** 3;
  const time = Math.min(1400, 700 + Math.log10(Math.max(...nums.map(n => n.value)) + 1) * 120);
  let wrote = show(0);
  node.textContent = wrote;
  const start = performance.now() + delay;
  const step = (now) => {
    // The page changed this figure itself: its text wins, stop counting.
    if (!node.isConnected || node.textContent !== wrote) return;
    const t = Math.max(0, Math.min(1, (now - start) / time));
    wrote = t < 1 ? show(ease(t)) : text;
    node.textContent = wrote;
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/* ------------------------------------------------------- menu highlight */

let from = null;     // where the highlight was before this navigation
let glide = null;    // the slide in progress: { href, dx, dy, start }
let intro = null;    // when the menu first appeared, for its one-time entrance
const GLIDE = 420;

function activeBox() {
  const a = document.querySelector('.sidebar .nav a.active');
  if (!a || phone.matches || !a.offsetHeight || a.closest('[inert]')) return null;
  return { top: a.offsetTop, left: a.offsetLeft, slim: !!window.portalMenu?.isSlim?.(), scroll: a.closest('.nav').scrollTop };
}

function slide(side) {
  const a = side.querySelector('.nav a.active');
  if (!a || phone.matches || !a.offsetHeight || a.closest('[inert]')) { from = null; return; }
  const href = a.getAttribute('href');
  const now = performance.now();
  if (glide && glide.href === href && now - glide.start < GLIDE) {
    // The page arrived mid-slide and rebuilt the menu: carry on where it was.
    run(a, glide, now - glide.start);
  } else if (from) {
    const nav = a.closest('.nav');
    const dx = from.left - a.offsetLeft;
    const dy = (from.top - from.scroll) - (a.offsetTop - nav.scrollTop);
    if (from.slim === !!window.portalMenu?.isSlim?.() && (Math.abs(dy) > 2 || Math.abs(dx) > 2)) {
      glide = { href, dx, dy, start: now };
      run(a, glide, 0);
    }
  }
  from = null;
}

function run(a, g, elapsed) {
  a.style.setProperty('--gx', `${g.dx}px`);
  a.style.setProperty('--gy', `${g.dy}px`);
  a.style.setProperty('--gt', `${-elapsed}ms`);
  a.classList.add('m-glide');
  a.addEventListener('animationend', (e) => {
    if (e.animationName !== 'm-glide') return;
    a.classList.remove('m-glide');
    a.classList.add('m-landed');
  });
}

function menuIntro(side) {
  const now = performance.now();
  if (intro === null) intro = now;
  const elapsed = now - intro;
  if (elapsed > 1200) return;
  side.classList.add('m-intro');
  side.style.setProperty('--t0', `${-elapsed}ms`);
  [...side.querySelectorAll('.nav > *')].forEach((n, k) => n.style.setProperty('--k', Math.min(k, 24)));
}

/* --------------------------------------------------------------- wiring */

function mounted(node) {
  if (still.matches) return;
  const side = node.matches?.('.sidebar') ? node : node.querySelector?.('.sidebar');
  if (side) { menuIntro(side); slide(side); }

  const page = node.matches?.('.page') ? node : node.querySelector?.('.main > .page, .page');
  if (!page) return;
  const hash = location.hash || '#/';
  const loading = !!page.querySelector(':scope > .loading');
  // Refreshing the page already on screen (after a save, say): no fanfare.
  const refresh = shown && shown.hash === hash && !shown.loading && !loading;
  shown = { hash, loading };
  if (loading || refresh) return;
  enter(page);
}

window.addEventListener('hashchange', () => { from = activeBox(); });
document.addEventListener('animationend', settle);

new MutationObserver((records) => {
  for (const r of records) {
    for (const n of r.addedNodes) if (n.nodeType === 1) mounted(n);
  }
}).observe(document.getElementById('app') || document.body, { childList: true });
