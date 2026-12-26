/* ==========================================================================
   Profile photos on screen.

   Every portrait in the portal is made by avatar(). It shows the person's
   initials at once, then their photo if they have one the viewer may see.

   A photo is known by its owner's id and a version that changes with each
   upload. Avatars built together ask the server for their versions in one
   request, so each page shows the latest photo, while an unchanged photo comes
   from the browser's cache. Changing your own photo repaints every copy
   straight away, in this tab and in any other that is open.
   ========================================================================== */
import { el, initials } from './ui.js';
import { api, token } from './api.js';
import { state, subscribe } from './store.js';

const BATCH = 200;                // people per request; the server accepts 300
const known = new Map();          // id -> { v: version or null, url, loading }
const changed = new Map();        // id -> when this browser last changed it
let wanted = new Set();
let timer = null;
let owner = null;

const nodesFor = (id) => document.querySelectorAll(`[data-photo-of="${id}"]`);
const channel = 'BroadcastChannel' in window ? new BroadcastChannel('meskc.photo') : null;

/** A round portrait. Leave `id` empty for someone who cannot have a photo. */
export function avatar(id, name, spec = 'div.avatar') {
  const node = el(spec, { 'aria-hidden': 'true', 'data-initials': initials(name) });
  if (!id) return node;
  node.dataset.photoOf = id;
  paint(node);
  ask(id);
  return node;
}

/** A name with its portrait, for table cells and lists. */
export function person(id, name, ...lines) {
  return el('div.person', {}, avatar(id, name, 'div.avatar.avatar-sm'), el('div.person-text', {}, lines));
}

/* --------------------------------------------------------------- painting */
/** Photos load as they come near the screen, so a long list stays light. */
const watcher = new IntersectionObserver((entries) => {
  for (const { isIntersecting, target } of entries) {
    if (!isIntersecting) continue;
    watcher.unobserve(target);
    load(target.dataset.photoOf);
  }
}, { rootMargin: '250px' });

function paint(node) {
  const photo = known.get(String(node.dataset.photoOf));
  if (!photo?.v) { node.replaceChildren(); return; }
  if (!photo.url) { watcher.observe(node); return; }
  if (node.firstElementChild?.src === photo.url) return;
  const img = el('img', { alt: '', src: photo.url, draggable: 'false' });
  img.addEventListener('error', () => img.remove());
  node.replaceChildren(img);
}

async function load(id) {
  const photo = known.get(id);
  if (!photo?.v || photo.url || photo.loading) return;
  photo.loading = true;
  try {
    const res = await fetch(`/api/photos/${id}?v=${photo.v}`, { headers: { Authorization: `Bearer ${token.get()}` } });
    if (!res.ok) throw new Error('unavailable');
    const blob = await res.blob();
    if (known.get(id) !== photo) return;       // replaced or signed out meanwhile
    photo.url = URL.createObjectURL(blob);
  } catch {
    if (known.get(id) === photo) photo.v = null;
  }
  photo.loading = false;
  nodesFor(id).forEach(paint);
}

/** Records the latest version. The old picture stays up until the new one is in. */
function learn(id, v) {
  const before = known.get(id);
  if (before && before.v === v) return;
  known.set(id, { v, url: null, loading: false });
  nodesFor(id).forEach(paint);
  if (before?.url) setTimeout(() => URL.revokeObjectURL(before.url), 30000);
}

/* ---------------------------------------------------------------- lookups */
function ask(id) {
  wanted.add(String(id));
  timer ??= setTimeout(lookUp, 15);
}

async function lookUp() {
  timer = null;
  const ids = [...wanted];
  wanted = new Set();
  const asked = Date.now();
  const who = owner;
  for (let i = 0; i < ids.length; i += BATCH) {
    const some = ids.slice(i, i + BATCH);
    try {
      const { photos } = await api.get(`/photos?ids=${some.join(',')}`, { quiet: true });
      if (who !== owner) return;
      for (const id of some) if (!(changed.get(id) >= asked)) learn(id, photos[id] || null);
    } catch { /* initials stay up; the next page asks again */ }
  }
}

/** Ask again about everyone on the page: people change their photos too. */
export function refreshPhotos() {
  document.querySelectorAll('[data-photo-of]').forEach(n => ask(n.dataset.photoOf));
}

let lastSeen = Date.now();
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !state.user || Date.now() - lastSeen < 10000) return;
  lastSeen = Date.now();
  refreshPhotos();
});

/* --------------------------------------------------------- your own photo */
function setOwn(v) {
  const id = String(state.user.id);
  state.user.photo = v;
  changed.set(id, Date.now());
  learn(id, v);
  document.querySelectorAll('[data-photo-label]').forEach(n => { n.textContent = photoLabel(); });
}

export const canChangePhoto = () => !!state.user?.can_change_photo;
export const photoLabel = () => (state.user?.photo ? 'Change photo' : 'Add a photo');

/** Call after the server has stored or removed the signed-in person's photo. */
export function ownPhotoChanged(v) {
  if (!state.user) return;
  setOwn(v);
  channel?.postMessage({ id: state.user.id, v });
}

channel?.addEventListener('message', ({ data }) => {
  if (state.user && data?.id === state.user.id) setOwn(data.v);
});

// Signing in or out starts clean: what one account may see, the next may not.
subscribe(() => {
  const id = state.user?.id ?? null;
  if (id !== owner) {
    for (const { url } of known.values()) if (url) URL.revokeObjectURL(url);
    known.clear();
    changed.clear();
    wanted.clear();
    owner = id;
  }
  if (id && canChangePhoto()) learn(String(id), state.user.photo || null);
});
