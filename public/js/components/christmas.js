/* Christmas greeting, 25 December 2026 only (India time).
   Outside that day this file does nothing: no banner, no snow, and the
   stylesheet is not even requested. A page left open past midnight clears
   itself. To delete it for good, remove its <script> line from index.html,
   this file and css/christmas.css. */
const STARTS = Date.parse('2026-12-25T00:00:00+05:30');
const ENDS = Date.parse('2026-12-26T00:00:00+05:30');
const KEY = 'meskc.christmas-2026.closed';
const FLAKES = 46;
const SNOW_FOR = 14000;   // ms
// Timed or graded work, where a greeting would only get in the way.
const QUIET = /^#\/(assessments\/attempt|academy\/attempt|mock-interviews\/session|soft-skills\/session|coding\/problems)\//;

const isChristmas = () => Date.now() >= STARTS && Date.now() < ENDS;
const between = (a, b) => a + Math.random() * (b - a);
const closed = () => { try { return !!localStorage.getItem(KEY); } catch { return false; } };

const FLAKE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 2v20M3.3 7l17.4 10M20.7 7 3.3 17M9.5 3.8 12 6.3l2.5-2.5M9.5 20.2l2.5-2.5 2.5 2.5"/></svg>';
const TREE = '<svg viewBox="0 0 48 56" aria-hidden="true"><path fill="#7c4a21" d="M21 46h6v9h-6z"/><path fill="#1f9d57" d="m24 24 17 23H7z"/><path fill="#27b566" d="m24 15 14 19H10z"/><path fill="#38cc79" d="m24 6 10 15H14z"/><path fill="#ffd25e" d="m24 0 1.9 4 4.3.5-3.2 3 .9 4.3L24 9.7l-3.9 2.1.9-4.3-3.2-3 4.3-.5z"/><g fill="#ff5a5f"><circle cx="20" cy="29" r="2"/><circle cx="33" cy="42" r="2.2"/><circle cx="25" cy="18" r="1.6"/></g><g fill="#ffe29a"><circle cx="29" cy="31" r="1.7"/><circle cx="17" cy="41" r="2"/></g></svg>';

let banner, layer, sheet, timer, snowTimer;

function stopSnow() {
  clearTimeout(snowTimer);
  layer?.remove();
  layer = null;
}

/* Web Animations rather than CSS, so pressing the button still works for
   readers whose system asks for less motion; for them it never starts itself. */
function snow() {
  stopSnow();
  layer = document.createElement('div');
  layer.className = 'xmas-snow';
  layer.setAttribute('aria-hidden', 'true');
  document.body.append(layer);
  for (let i = 0; i < FLAKES; i++) {
    const flake = document.createElement('span');
    const size = between(9, 22);
    flake.style.cssText = `left:${between(0, 98)}%;width:${size}px;height:${size}px`;
    flake.innerHTML = FLAKE;
    layer.append(flake);
    const drift = between(-70, 70);
    const top = between(.5, .95);
    flake.animate([
      { transform: 'translate(0, -30px) rotate(0)', opacity: 0 },
      { opacity: top, offset: .1 },
      { opacity: top, offset: .8 },
      { transform: `translate(${drift}px, ${innerHeight + 30}px) rotate(${between(-240, 240)}deg)`, opacity: 0 }
    ], { duration: between(6000, 9500), delay: between(0, 4500), fill: 'both' });
  }
  snowTimer = setTimeout(stopSnow, SNOW_FOR);
}

function removeAll() {
  stopSnow();
  clearInterval(timer);
  banner?.remove();
  sheet?.remove();
  window.removeEventListener('hashchange', onRoute);
  document.removeEventListener('visibilitychange', check);
}

/** Midnight may pass while the computer sleeps, so the clock is read again on return. */
function check() {
  if (isChristmas()) return;
  removeAll();
  try { localStorage.removeItem(KEY); } catch { /* no storage */ }
}

function onRoute() {
  const quiet = QUIET.test(location.hash);
  banner.hidden = quiet;
  if (quiet) stopSnow();
}

function start() {
  banner = document.createElement('section');
  banner.className = 'xmas';
  banner.setAttribute('aria-label', 'Christmas greeting');
  banner.innerHTML = `
    <div class="xmas-lights" aria-hidden="true">${'<i></i>'.repeat(24)}</div>
    <div class="xmas-in">
      <span class="xmas-tree">${TREE}</span>
      <p><b>Merry Christmas!</b> <span>Warm wishes from the Placement Cell, M.E.S Kalladi College.</span></p>
      <button type="button" class="xmas-snow-btn">Let it snow</button>
      <button type="button" class="xmas-x" aria-label="Close the Christmas greeting"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
    </div>`;
  banner.querySelector('.xmas-snow-btn').addEventListener('click', snow);
  banner.querySelector('.xmas-x').addEventListener('click', () => {
    try { localStorage.setItem(KEY, '1'); } catch { /* closes for this visit only */ }
    removeAll();
  });
  onRoute();
  document.body.prepend(banner);

  window.addEventListener('hashchange', onRoute);
  document.addEventListener('visibilitychange', check);
  timer = setInterval(check, 15000);
  if (!banner.hidden && !matchMedia('(prefers-reduced-motion: reduce)').matches) snow();
}

if (isChristmas() && !closed()) {
  sheet = document.createElement('link');
  sheet.rel = 'stylesheet';
  sheet.href = '/css/christmas.css';
  sheet.onload = start;          // never shown unstyled
  document.head.append(sheet);
}
