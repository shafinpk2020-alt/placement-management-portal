/* ==========================================================================
   Is the portal reachable?

   The browser's own online flag only knows about the network cable or Wi-Fi: it
   says "online" when the server is down, and "offline" on a computer that
   runs the portal itself. So requests decide. api.js reports each one that
   reaches the server and each one that does not; after a failure the server
   is asked again, more and more rarely, until it answers.

   States: online, offline (no network) and unreachable (network, no answer).
   ========================================================================== */
const WAITS = [3, 5, 10, 20, 30];        // seconds between checks, the last one repeats
const CHECK_LIMIT = 8000;

export const connection = { state: 'online', checking: false };
const watchers = new Set();
const waiting = new Set();
let timer = null;
let tries = 0;
let running = null;

const tell = () => watchers.forEach(fn => fn(connection));
/** fn(connection) runs whenever the state or a check changes. */
export const watchConnection = (fn) => { watchers.add(fn); return () => watchers.delete(fn); };
/** Run once, when the portal can be reached again. */
export function onRestore(fn) {
  if (connection.state === 'online') queueMicrotask(fn); else waiting.add(fn);
}

function set(state) {
  if (connection.state === state) return;
  const back = state === 'online';
  connection.state = state;
  if (back) { clearTimeout(timer); timer = null; tries = 0; }
  tell();
  if (back) { const jobs = [...waiting]; waiting.clear(); jobs.forEach(fn => fn()); }
}

/** A request got an answer, so the portal is there. */
export const reached = () => set('online');

/** A request got no answer. */
export function lost() {
  set(navigator.onLine === false ? 'offline' : 'unreachable');
  plan();
}

/** Too slow to answer says little: ask before telling anyone the portal is gone. */
export const doubtful = () => { if (connection.state === 'online') check(); };

function plan() {
  if (timer || connection.state === 'online') return;
  const wait = WAITS[Math.min(tries, WAITS.length - 1)];
  tries += 1;
  timer = setTimeout(() => { timer = null; check(); }, wait * 1000);
}

/** Asks the server now. Checks never overlap: a second call joins the first. */
export function check() {
  if (running) return running;
  clearTimeout(timer);
  timer = null;
  connection.checking = true;
  tell();
  const stop = new AbortController();
  const limit = setTimeout(() => stop.abort(), CHECK_LIMIT);
  running = fetch('/api/health', { cache: 'no-store', signal: stop.signal })
    .then(r => r.ok, () => false)
    .then(ok => {
      clearTimeout(limit);
      running = null;
      connection.checking = false;
      if (ok) set('online'); else lost();
      tell();
      return ok;
    });
  return running;
}

window.addEventListener('online', check);
window.addEventListener('offline', check);
document.addEventListener('visibilitychange', () => { if (!document.hidden && connection.state !== 'online') check(); });

/**
 * For work that must get through, such as a finished test: runs fn again when
 * the portal is back, or shortly if it answered but could not cope. Only for
 * requests the server accepts twice without harm.
 */
export function tryLater(e, fn) {
  if (e.kind === 'offline' || e.kind === 'network') onRestore(fn);
  else setTimeout(fn, 6000);
}
