import { api } from '../api.js';
import { toast, el, icon } from '../ui.js';

/**
 * What the signed-in student saved, finished and wrote, kept on the server.
 * kind is 'guide' or 'resource'. When it cannot be loaded, `on` is false and the
 * pages leave out the buttons that would need it.
 */
export async function loadProgress() {
  const items = new Map();
  let on = true;
  try {
    const res = await api.get('/career/progress');
    res.items.forEach(i => items.set(`${i.kind}:${i.item_id}`, i));
  } catch { on = false; }

  const get = (kind, id) => items.get(`${kind}:${id}`) || { saved: 0, status: '', note: '' };
  const send = (kind, id, patch) => api.put(`/career/progress/${kind}/${id}`, patch)
    .then(({ item }) => { items.set(`${kind}:${id}`, item); return item; });

  return {
    on,
    get,
    /** Saves, and says so if it failed. Resolves to true when it was saved. */
    set: (kind, id, patch) => send(kind, id, patch).then(() => true, (e) => { toast(e.message, 'error'); return false; }),
    send
  };
}

/** The star that saves an item for later. */
export function saveButton(progress, kind, id, title, onChange) {
  if (!progress.on) return null;
  const btn = el('button.star-btn.career-save', { type: 'button' });
  const draw = () => {
    const saved = !!progress.get(kind, id).saved;
    btn.classList.toggle('on', saved);
    btn.setAttribute('aria-pressed', String(saved));
    btn.setAttribute('aria-label', `Save ${title}`);
    btn.title = saved ? 'Saved. Select to remove' : 'Save for later';
    btn.replaceChildren(icon(saved ? 'star-fill' : 'star'));
  };
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    const ok = await progress.set(kind, id, { saved: !progress.get(kind, id).saved });
    btn.disabled = false;
    draw();
    btn.focus({ preventScroll: true });
    if (ok) onChange?.();
  });
  draw();
  return btn;
}
