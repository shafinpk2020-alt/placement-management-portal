/* ==========================================================================
   Profile photo dialog: choose or drop a picture, position it in the circle,
   then save, replace or remove it. For students, recruiters and officers; the
   server enforces the same rule.
   ========================================================================== */
import { el, icon, modal, toast, confirmButton } from '../ui.js';
import { api } from '../api.js';
import { state } from '../store.js';
import { avatar, canChangePhoto, ownPhotoChanged, photoLabel } from '../photo.js';

const MAX_BYTES = 5 * 1024 * 1024;
const MIN_SIDE = 160;             // same limit as the server
const SAVED_SIDE = 512;           // sharp at every size the portal shows
const WORK_SIDE = 2048;           // big pictures are shrunk once, so dragging stays smooth
const MAX_ZOOM = 4;

const ABOUT = {
  student: 'Shown on your profile and dashboard. Recruiters see it if your profile is visible to them, or if you apply to one of their drives.',
  recruiter: 'Use a photo of yourself, not your company logo. The placement cell and officers see it with your account.',
  officer: 'Shown on your profile, announcements and help desk replies, so students know who is helping them.'
};

/** Portrait with a camera button, for the top of your own profile page. */
export function editablePhoto() {
  return el('div.photo-edit', {},
    avatar(state.user.id, state.user.name, 'div.profile-face'),
    el('button.photo-edit-btn', { type: 'button', 'aria-label': 'Change profile photo', title: 'Change profile photo', onclick: openPhotoDialog }, icon('camera'))
  );
}

export const photoButton = () =>
  el('button.btn', { type: 'button', onclick: openPhotoDialog }, icon('camera'), el('span', { 'data-photo-label': '', text: photoLabel() }));

export function openPhotoDialog() {
  if (!canChangePhoto()) return;
  const host = el('div.photo-dialog');
  const shut = modal({ title: 'Profile photo', body: host, width: '560px' });
  // Closing empties the shared dialog slot, so only do it while this one is in it.
  const close = () => { if (host.isConnected) shut(); };

  let busy = false;
  const problem = el('div.notice.notice-error.small.hidden', { role: 'alert' });
  const complain = (text) => { problem.textContent = text || ''; problem.classList.toggle('hidden', !text); };

  // A file dropped anywhere on the dialog counts, and one that misses the
  // target does not make the browser leave the portal to open it.
  const back = host.closest('.modal-back');
  const hasFile = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  back.addEventListener('dragover', (e) => {
    if (!hasFile(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = busy ? 'none' : 'copy';
    host.classList.toggle('dragging', !busy);
  });
  back.addEventListener('dragleave', (e) => { if (!back.contains(e.relatedTarget)) host.classList.remove('dragging'); });
  back.addEventListener('drop', (e) => {
    if (!hasFile(e)) return;
    e.preventDefault();
    host.classList.remove('dragging');
    if (!busy) take(e.dataTransfer.files);
  });

  function picker() {
    const input = el('input.sr-only', {
      type: 'file', accept: '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp', 'aria-label': 'Choose a photo',
      onchange: () => { take(input.files); input.value = ''; }
    });
    return input;
  }

  async function take(files) {
    const file = files?.[0];
    if (!file) return;
    if (files.length > 1) return complain('Choose one photo at a time.');
    if (!/\.(jpe?g|png|webp)$/i.test(file.name) || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      return complain('Profile photos must be JPG, PNG or WEBP images.');
    }
    if (file.size > MAX_BYTES) {
      return complain(`That photo is ${(file.size / 1048576).toFixed(1)} MB. The limit is 5 MB.`);
    }
    try {
      const picture = await readPicture(file);
      if (!host.isConnected || busy) return;
      complain('');
      edit(picture);
    } catch (e) { complain(e.message); }
  }

  /* --------------------------------------------------------------- step 1 */
  function choose() {
    const input = picker();
    host.replaceChildren(
      el('div.photo-now', {},
        el('div.photo-ring', {}, avatar(state.user.id, state.user.name, 'div.profile-face')),
        el('div', {},
          el('b', { text: state.user.photo ? 'Your current photo' : 'No photo yet' }),
          el('p.small.muted', { text: ABOUT[state.user.role] }))),
      problem,
      el('label.photo-drop', {}, input,
        el('span.photo-drop-ico', {}, icon('upload')),
        el('b', { text: 'Drag a photo here, or choose a file' }),
        el('span.small.muted', { text: 'JPG, PNG or WEBP, up to 5 MB' })),
      el('div.photo-foot', {},
        state.user.photo ? confirmButton('button.btn', 'Remove photo', remove) : el('span'),
        el('button.btn', { type: 'button', text: 'Close', onclick: close }))
    );
  }

  async function remove() {
    if (busy) return;
    busy = true;
    complain('');
    try {
      const res = await api.del('/photos/me');
      ownPhotoChanged(null);
      toast(res.message);
      close();
    } catch (e) { complain(e.message); }
    busy = false;
  }

  /* --------------------------------------------------------------- step 2 */
  function edit(picture) {
    // Where the picture sits: offsets are fractions of the square it is cut to.
    const at = { x: 0, y: 0, zoom: 1, turns: 0 };
    const short = Math.min(picture.width, picture.height);

    const stage = el('canvas.photo-stage', {
      width: '640', height: '640', tabindex: '0', role: 'img',
      'aria-label': 'Photo position. Use the arrow keys to move it, and plus and minus to zoom.'
    });
    const samples = [[96, 'Profile'], [56, 'Dashboard'], [34, 'Lists']].map(([px, label]) => ({
      label, px, canvas: el('canvas', { width: String(px * 2), height: String(px * 2), style: { width: `${px}px`, height: `${px}px` } })
    }));
    const zoom = el('input', { type: 'range', min: '1', max: String(MAX_ZOOM), step: '0.01', value: '1', 'aria-label': 'Zoom' });

    function draw(canvas) {
      const size = canvas.width;
      const g = canvas.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = '#fff';                    // behind see-through pictures
      g.fillRect(0, 0, size, size);
      g.imageSmoothingQuality = 'high';
      g.translate(size * (0.5 + at.x), size * (0.5 + at.y));
      g.rotate(at.turns * Math.PI / 2);
      const scale = (size / short) * at.zoom;
      g.scale(scale, scale);
      g.drawImage(picture, -picture.width / 2, -picture.height / 2);
    }

    let frame = 0;
    function place({ x = at.x, y = at.y, zoom: z = at.zoom, turns = at.turns } = {}) {
      if (busy) return;
      at.turns = turns;
      at.zoom = Math.min(MAX_ZOOM, Math.max(1, z));
      // Never let an edge of the picture come inside the square.
      const [w, h] = turns % 2 ? [picture.height, picture.width] : [picture.width, picture.height];
      const limit = (side) => Math.max(0, (side / short) * at.zoom / 2 - 0.5);
      at.x = Math.min(limit(w), Math.max(-limit(w), x));
      at.y = Math.min(limit(h), Math.max(-limit(h), y));
      zoom.value = at.zoom;
      zoom.style.setProperty('--at', `${(at.zoom - 1) / (MAX_ZOOM - 1) * 100}%`);
      frame ||= requestAnimationFrame(() => { frame = 0; draw(stage); samples.forEach(s => draw(s.canvas)); });
    }
    /** Zoom while keeping the point (px, py) under the finger or pointer still. */
    function zoomAt(z, px = 0, py = 0) {
      const next = Math.min(MAX_ZOOM, Math.max(1, z));
      const k = next / at.zoom;
      place({ zoom: next, x: px + (at.x - px) * k, y: py + (at.y - py) * k });
    }

    /* Drag with one pointer, pinch with two. */
    const held = new Map();
    const spot = (e) => {
      const r = stage.getBoundingClientRect();
      return { x: (e.clientX - r.left) / r.width - 0.5, y: (e.clientY - r.top) / r.height - 0.5 };
    };
    stage.addEventListener('pointerdown', (e) => {
      stage.setPointerCapture(e.pointerId);
      held.set(e.pointerId, spot(e));
      stage.classList.add('held');
    });
    stage.addEventListener('pointermove', (e) => {
      const was = held.get(e.pointerId);
      if (!was) return;
      const now = spot(e);
      const other = [...held].find(([id]) => id !== e.pointerId)?.[1];
      held.set(e.pointerId, now);
      if (!other) return place({ x: at.x + now.x - was.x, y: at.y + now.y - was.y });
      const apart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) || 0.01;
      place({ x: at.x + (now.x - was.x) / 2, y: at.y + (now.y - was.y) / 2 });
      zoomAt(at.zoom * apart(now, other) / apart(was, other), (now.x + other.x) / 2, (now.y + other.y) / 2);
    });
    const release = (e) => {
      if (!held.delete(e.pointerId)) return;
      if (!held.size) stage.classList.remove('held');
      // A drag that ends outside the dialog must not count as a click on the
      // backdrop, which would close it and lose the picture.
      const swallow = (c) => { if (c.target === back) c.stopPropagation(); };
      window.addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 0);
    };
    stage.addEventListener('pointerup', release);
    stage.addEventListener('pointercancel', release);
    stage.addEventListener('wheel', (e) => {
      e.preventDefault();
      const p = spot(e);
      zoomAt(at.zoom * Math.exp(-e.deltaY * 0.0015), p.x, p.y);
    }, { passive: false });
    stage.addEventListener('keydown', (e) => {
      const step = 0.02;
      const move = {
        ArrowLeft: () => place({ x: at.x - step }), ArrowRight: () => place({ x: at.x + step }),
        ArrowUp: () => place({ y: at.y - step }), ArrowDown: () => place({ y: at.y + step }),
        '+': () => zoomAt(at.zoom + 0.1), '=': () => zoomAt(at.zoom + 0.1), '-': () => zoomAt(at.zoom - 0.1)
      }[e.key];
      if (move) { e.preventDefault(); move(); }
    });
    zoom.addEventListener('input', () => zoomAt(Number(zoom.value)));

    /* Saving */
    const percent = el('b', { text: '0%' });
    const doing = el('span', { text: 'Uploading' });
    const meter = el('div.photo-progress', { role: 'progressbar', 'aria-label': 'Upload progress', 'aria-valuemin': '0', 'aria-valuemax': '100' },
      el('div.photo-progress-ring'), el('div.photo-progress-text', {}, percent, doing));
    const progress = (p) => {
      const n = Math.round(p * 100);
      meter.style.setProperty('--done', `${n}%`);
      meter.setAttribute('aria-valuenow', String(n));
      percent.textContent = `${n}%`;
      doing.textContent = n < 100 ? 'Uploading' : 'Saving';
    };

    const save = el('button.btn.btn-primary', { type: 'button', text: 'Save photo' });
    const input = picker();
    const frameBox = el('div.photo-frame', {}, stage, el('div.photo-mask'), meter);
    const controls = el('div.photo-tools', {},
      el('button.icon-btn', { type: 'button', 'aria-label': 'Zoom out', onclick: () => zoomAt(at.zoom - 0.25) }, icon('minus')),
      zoom,
      el('button.icon-btn', { type: 'button', 'aria-label': 'Zoom in', onclick: () => zoomAt(at.zoom + 0.25) }, icon('plus')),
      el('button.icon-btn', { type: 'button', 'aria-label': 'Turn the photo', onclick: () => place({ turns: (at.turns + 1) % 4, x: -at.y, y: at.x }) }, icon('rotate')));
    const foot = el('div.photo-foot', {},
      el('label.btn', {}, input, 'Choose another'),
      el('div.row', { style: { gap: '8px' } }, el('button.btn', { type: 'button', text: 'Cancel', onclick: close }), save));

    const lock = (on) => {
      busy = on;
      frameBox.classList.toggle('busy', on);
      [controls, foot].forEach(box => box.querySelectorAll('button,input').forEach(n => { n.disabled = on; }));
      foot.querySelector('label').classList.toggle('disabled', on);
    };

    save.addEventListener('click', async () => {
      if (busy) return;
      complain('');
      // Saved no larger than the picture supports. Redrawing it also drops what
      // a phone hides in a photo, such as the place it was taken.
      const out = el('canvas');
      out.width = out.height = Math.max(MIN_SIDE, Math.min(SAVED_SIDE, Math.round(short / at.zoom)));
      draw(out);
      lock(true);
      progress(0);
      try {
        const blob = await new Promise(done => out.toBlob(done, 'image/jpeg', 0.9));
        if (!blob) throw new Error('This photo could not be prepared. Try another one.');
        const res = await api.uploadWithProgress('/photos/me', new File([blob], 'photo.jpg', { type: 'image/jpeg' }), 'photo', progress);
        ownPhotoChanged(res.photo);
        toast(res.message);
        close();
      } catch (e) {
        complain(e.message);
        if (!host.isConnected) toast(e.message, 'error');
      }
      lock(false);
    });

    host.replaceChildren(
      problem,
      el('div.photo-edit-grid', {},
        el('div', {}, frameBox, controls),
        el('div.photo-samples', {},
          el('div.small.muted', { text: 'How it will look' }),
          samples.map(s => el('figure', {}, s.canvas, el('figcaption.tiny.muted', { text: s.label }))))),
      el('p.tiny.muted.photo-tip', { text: 'Drag to move the photo. Scroll, pinch or use the slider to zoom.' }),
      foot
    );
    place();
    stage.focus({ preventScroll: true });
  }

  choose();
}

/** Opens the file and returns it as a canvas, upright and at a workable size. */
async function readPicture(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode().catch(() => { throw new Error('That file could not be opened as a picture. Try another one.'); });
    const { naturalWidth: w, naturalHeight: h } = img;
    if (Math.min(w, h) < MIN_SIDE) throw new Error(`Choose a larger photo, at least ${MIN_SIDE} × ${MIN_SIDE} pixels.`);
    const k = Math.min(1, WORK_SIDE / Math.min(w, h));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(w * k);
    canvas.height = Math.round(h * k);
    const g = canvas.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally { URL.revokeObjectURL(url); }
}
