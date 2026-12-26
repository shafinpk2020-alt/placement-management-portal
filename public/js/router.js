const routes = [];

/**
 * define('/drives/:id', handler, { roles: ['student'] })
 * The handler gets ({ params, query }) and returns a DOM node (or a promise of one).
 */
export function define(pattern, handler, opts = {}) {
  const keys = [];
  const rx = new RegExp('^' + pattern
    .replace(/\/:([A-Za-z0-9_]+)/g, (_m, k) => { keys.push(k); return '/([^/]+)'; })
    .replace(/\*/g, '.*') + '$');
  routes.push({ rx, keys, handler, ...opts });
}

export function match(path) {
  for (const r of routes) {
    const m = r.rx.exec(path);
    if (!m) continue;
    const params = {};
    try {
      r.keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1]); });
    } catch (_) {
      return null; // a malformed address such as #/drives/% shows the not-found page (BUG-030)
    }
    return { route: r, params };
  }
  return null;
}

export function parseHash() {
  const raw = (location.hash || '#/').slice(1);
  const [path, qs] = raw.split('?');
  const query = Object.fromEntries(new URLSearchParams(qs || ''));
  return { path: path || '/', query };
}

export const navigate = (to) => {
  const next = to.startsWith('#') ? to : `#${to}`;
  // Setting an identical hash fires no event, so "save and reload this page"
  // used to leave stale content on screen. Announce it ourselves.
  if (location.hash === next) window.dispatchEvent(new Event('hashchange'));
  else location.hash = next;
};

export function onNavigate(fn) {
  window.addEventListener('hashchange', fn);
  return () => window.removeEventListener('hashchange', fn);
}
