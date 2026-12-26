/* ==========================================================================
   Logo and cover image cards. Part of the Company profile page, and the same
   cards in a dialog for the placement cell. The server checks every
   file again before it is stored.
   ========================================================================== */
import { el, icon, input, modal, toast, confirmButton, emptyState, loading } from '../ui.js';
import { api } from '../api.js';
import { companyCover, companyLogo } from '../company.js';

const MAX_BYTES = 5 * 1024 * 1024;
const KIND = {
  logo: {
    title: 'Company logo', name: 'logo', hint: 'Shown on your drives, applications and dashboards.',
    longest: 1000, formats: 'JPG, PNG or WEBP, up to 5 MB. Square logos are easiest to read'
  },
  cover: {
    title: 'Cover image', name: 'cover image', hint: 'Optional. A wide picture above your drives and company details.',
    longest: 2000, formats: 'JPG, PNG or WEBP, up to 5 MB. 1500 × 500 looks best'
  }
};
const PICTURE = { accept: '.jpg,.jpeg,.png,.webp', types: /\.(jpe?g|png|webp)$/i, words: 'JPG, PNG or WEBP' };
const site = (url) => (/^https?:\/\//i.test(url || '') ? url : url ? `https://${url}` : null);
const outLink = (href, text, spec = 'a.btn.btn-sm') => el(spec, { href, target: '_blank', rel: 'noopener noreferrer' }, text, icon('external'));

/** `who` is "me" for a recruiter, or a company id for the placement cell. */
export async function companyMedia({ who = 'me', onChange } = {}) {
  const media = await api.get(`/company/${who}/media`);
  let company = media.company;
  const finderSpot = el('div.media-finder-spot');
  const root = el('section.media', { 'aria-label': 'Logo and cover image' });
  const cards = { logo: imageCard('logo'), cover: imageCard('cover') };

  root.append(
    el('div.media-grid', {}, cards.logo.node, cards.cover.node),
    finderSpot
  );
  return root;

  function changed(res) {
    company = res.company;
    cards.logo.show();
    cards.cover.show();
    toast(res.message);
    onChange?.(company);
  }

  /* ---------------------------------------------------------- one image */
  function imageCard(kind) {
    // SVG logos are taken only when the server can turn them into pictures.
    const svg = kind === 'logo' && media.accepts_svg;
    const files = svg ? { accept: `${PICTURE.accept},.svg`, types: /\.(jpe?g|png|webp|svg)$/i, words: 'JPG, PNG, WEBP or SVG' } : PICTURE;
    const k = { ...KIND[kind], ...files, formats: KIND[kind].formats.replace(PICTURE.words, files.words) };
    const current = () => company[`${kind}_url`];
    let busy = false;
    let preview = null;                    // { file, url } waiting to be saved

    const body = el('div');
    const problem = el('div.notice.notice-error.small.hidden', { role: 'alert' });
    const complain = (text) => { problem.textContent = text || ''; problem.classList.toggle('hidden', !text); };
    const node = el(`div.card.media-card.media-${kind}`, {},
      el('div.card-head', {}, el('div', {}, el('h3', { text: k.title }), el('p.small.muted.card-hint', { text: k.hint }))),
      body, problem);

    /* Dropping a file anywhere on the card counts. */
    const hasFile = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
    node.addEventListener('dragover', (e) => {
      if (!hasFile(e)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = busy ? 'none' : 'copy';
      node.classList.toggle('dragging', !busy);
    });
    node.addEventListener('dragleave', (e) => { if (!node.contains(e.relatedTarget)) node.classList.remove('dragging'); });
    node.addEventListener('drop', (e) => {
      if (!hasFile(e)) return;
      e.preventDefault();
      node.classList.remove('dragging');
      if (!busy) take(e.dataTransfer.files);
    });

    const picker = () => {
      const file = el('input.sr-only', { type: 'file', accept: k.accept, 'aria-label': `Choose a ${k.name}`, onchange: () => { take(file.files); file.value = ''; } });
      return file;
    };

    async function take(files) {
      const file = files?.[0];
      if (!file) return;
      if (files.length > 1) return complain('Choose one image at a time.');
      if (!k.types.test(file.name)) return complain(`${kind === 'logo' ? 'Logos' : 'Cover images'} must be ${k.words} files.`);
      if (file.size > MAX_BYTES) return complain(`That image is ${(file.size / 1048576).toFixed(1)} MB. The limit is 5 MB.`);
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.src = url;
      try { await img.decode(); } catch {
        URL.revokeObjectURL(url);
        return complain('That file could not be opened as an image. Try another one.');
      }
      const { naturalWidth: w, naturalHeight: h } = img;
      const wrong = kind === 'cover'
        ? (w < 800 || h < 200 ? `That image is ${w} × ${h} pixels. Choose one that is at least 800 × 200.`
          : w <= h ? 'Cover images are wide. Choose a picture that is wider than it is tall.' : null)
        : (/\.svg$/i.test(file.name) ? null : Math.max(w, h) < 120 ? `That image is ${w} × ${h} pixels. Choose a logo that is at least 120 pixels on its longer side.` : null);
      if (wrong || busy || !node.isConnected) { URL.revokeObjectURL(url); return complain(wrong); }
      complain('');
      forget();
      preview = { file, url, faint: kind === 'logo' && mostlyWhite(img) };
      return show();
    }
    function forget() {
      if (preview) URL.revokeObjectURL(preview.url);
      preview = null;
    }

    /* What the card shows: the stored image, the chosen one, or a placeholder. */
    function stage(url) {
      if (kind === 'logo') {
        return el('div.media-logo-stage', {},
          companyLogo(company.name, url, 'div.logo-chip.logo-chip-xl', 480),
          el('div.media-samples', {},
            el('div.small.muted', { text: url ? 'On a drive' : 'Shown until you add a logo' }),
            el('div.row', { style: { gap: '10px', flexWrap: 'nowrap' } },
              companyLogo(company.name, url),
              el('div', { style: { minWidth: 0 } }, el('b.small', { text: 'Graduate trainee' }), el('div.company-line', { text: company.name }))),
            el('div.small.muted', { text: 'In a list' }),
            el('div.row', { style: { gap: '9px', flexWrap: 'nowrap' } },
              companyLogo(company.name, url, 'div.logo-chip.logo-chip-sm'), el('div.company-line', { text: company.name }))));
      }
      return companyCover(url, 'div.company-cover.in-card')
        || el('div.company-cover.in-card.empty', { 'aria-hidden': 'true' }, icon('camera'), el('span.small', { text: 'No cover image yet' }));
    }

    function show() {
      const url = preview?.url || current();
      const bar = el('div.media-bar', {}, el('i'));
      const doing = el('span.small.muted', { role: 'status' });
      const progress = (p) => {
        const n = Math.round(p * 100);
        bar.style.setProperty('--done', `${n}%`);
        bar.classList.toggle('waiting', n >= 100);
        doing.textContent = n < 100 ? `Uploading ${n}%` : 'Saving…';
      };

      const actions = preview
          ? el('div.media-actions', {},
            el('button.btn.btn-primary', { type: 'button', text: `Save ${k.name}`, onclick: () => save(progress) }),
            el('button.btn', { type: 'button', text: 'Cancel', onclick: () => { forget(); complain(''); show(); } }))
          : el('div.media-actions', {},
            current() ? el('label.btn', {}, picker(), icon('pencil'), 'Change') : null,
            el('button.btn', { type: 'button', onclick: () => openFinder(kind) }, icon('search'), 'Find online'),
            current() ? confirmButton('button.btn', `Remove ${k.name}`, remove) : null);

      body.replaceChildren(...[
        stage(url),
        preview?.faint ? el('p.notice.notice-warn.small', { text: 'This logo is mostly white, so it will be hard to see. Choose a version made for light backgrounds.' }) : null,
        preview ? el('p.small.muted.media-note', { text: `Preview of ${preview.file.name}. Nothing is saved yet.` }) : null,
        !preview && !current()
          ? el('label.photo-drop.media-drop', {}, picker(), el('span.photo-drop-ico', {}, icon('upload')),
            el('b', { text: `Drag a ${k.name} here, or choose a file` }), el('span.small.muted', { text: k.formats }))
          : null,
        !preview && current() ? el('p.small.muted.media-note', { text: `Drag a new file here to replace it. ${k.formats}.` }) : null,
        actions,
        el('div.media-progress', {}, bar, doing)
      ].filter(Boolean));
    }

    async function during(work) {
      if (busy) return;
      busy = true;
      complain('');
      node.classList.add('saving');
      node.querySelectorAll('button,input').forEach(n => { n.disabled = true; });
      let res = null;
      try { res = await work(); } catch (e) {
        complain(e.message);
        if (!node.isConnected) toast(e.message, 'error');
      }
      busy = false;
      node.classList.remove('saving');
      if (res) { forget(); changed(res); } else show();
    }
    const save = (progress) => during(async () => {
      progress(0);
      return api.uploadWithProgress(`/company/${who}/${kind}`, await fitted(preview.file, k.longest), 'image', progress);
    });
    const remove = () => during(() => api.del(`/company/${who}/${kind}`));

    show();
    return { node, show: () => { if (!preview && !busy) show(); }, clear: forget };
  }

  /* --------------------------------------------------- finding one online */
  function openFinder(kind) {
    const k = KIND[kind];
    const results = el('div.media-results-spot', { 'aria-live': 'polite' });
    const q = input('q', { type: 'search', value: company.name, 'aria-label': 'Company name', maxlength: '80' });
    const google = outLink('', 'Google Images');
    const setGoogle = () => {
      google.href = `https://www.google.com/search?${new URLSearchParams({ udm: '2', q: `${q.value.trim() || company.name} ${kind === 'logo' ? 'official logo' : 'office'}` })}`;
    };
    q.addEventListener('input', setGoogle);
    setGoogle();
    const go = el('button.btn.btn-primary', { type: 'submit', text: 'Search' });
    const close = () => finderSpot.replaceChildren();

    const panel = el('div.card.media-finder', { tabindex: '-1' },
      el('div.card-head', {},
        el('div', {}, el('h3', { text: kind === 'logo' ? 'Find the official logo' : 'Find a cover image' }),
          el('p.small.muted.card-hint', { text: 'Use images from the company itself. Search results can be out of date or protected by copyright, so nothing is used until you have checked it.' })),
        el('button.icon-btn', { type: 'button', 'aria-label': 'Close image search', onclick: close }, icon('x'))),
      media.search_ready
        ? el('form.media-search', { onsubmit: (e) => { e.preventDefault(); search(); } }, q, go)
        : el('p.small', { text: 'Open one of these pages, save the official file to your device, then drag it onto the card above.' }),
      el('div.row.wrap.media-links', {},
        media.search_ready ? el('span.small.muted', { text: 'Or look yourself:' }) : null,
        site(company.website) ? outLink(site(company.website), 'Company website') : null,
        google),
      results);

    async function search() {
      go.disabled = true;
      results.replaceChildren(el('p.small.muted', { text: 'Searching…' }));
      try {
        const res = await api.get(`/company/${who}/image-search?${new URLSearchParams({ kind, q: q.value.trim() })}`);
        results.replaceChildren(res.results.length ? grid(res.results)
          : emptyState('search', 'No images found', 'Try a shorter company name, or save the file from the company website and upload it.'));
      } catch (e) { results.replaceChildren(el('div.notice.notice-error.small', { role: 'alert', text: e.message })); }
      go.disabled = false;
    }

    function badge(r) {
      return r.trust === 'official' ? el('span.badge.badge-green', {}, icon('check'), 'Official website')
        : r.trust === 'brand' ? el('span.badge.badge-ink', { text: r.source })
          : el('span.badge', { text: 'Other website' });
    }

    function grid(list) {
      const detail = el('div');
      const tiles = list.map(r => {
        const pic = el('img', { src: r.preview, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' });
        const tile = el('button.media-result', { type: 'button', 'aria-pressed': 'false', 'aria-label': `${r.title || 'Image'}, from ${r.source}`, onclick: () => choose(r, tile) },
          el('span.media-result-pic', {}, pic),
          el('span.media-result-text', {}, badge(r), el('span.media-result-title', { text: r.title || 'Untitled image' }),
            el('span.tiny.muted', { text: [r.source, r.width && r.height ? `${r.width} × ${r.height}` : null].filter(Boolean).join(' · ') })));
        pic.addEventListener('error', () => tile.remove());
        return tile;
      });

      function choose(r, tile) {
        tiles.forEach(t => t.setAttribute('aria-pressed', String(t === tile)));
        const wrong = el('div.notice.notice-error.small.hidden', { role: 'alert' });
        const use = el('button.btn.btn-primary', { type: 'button', disabled: true, text: `Use this ${k.name}` });
        const sure = el('input', { type: 'checkbox', onchange: () => { use.disabled = !sure.checked; } });
        use.addEventListener('click', async () => {
          use.disabled = sure.disabled = true;
          use.textContent = 'Saving…';
          wrong.classList.add('hidden');
          try {
            const res = await api.post(`/company/${who}/${kind}/from-web`, { ticket: r.ticket, confirmed: sure.checked });
            cards[kind].clear();
            changed(res);
            close();
            cards[kind].node.scrollIntoView({ block: 'center', behavior: 'smooth' });
          } catch (e) {
            wrong.textContent = e.message;
            wrong.classList.remove('hidden');
            use.textContent = `Use this ${k.name}`;
            use.disabled = sure.disabled = false;
          }
        });
        detail.replaceChildren(el('div.media-check', {},
          el('div.media-check-pic', {}, el('img', { src: r.preview, alt: r.title || 'Chosen image', referrerpolicy: 'no-referrer' })),
          el('div.media-check-text', {},
            el('div.row.wrap', { style: { gap: '8px' } }, badge(r), el('span.small.muted', { text: r.source })),
            r.trust === 'official' ? null
              : el('p.small', { text: 'This did not come from the company’s own website. Open the page and check it before you use it.' }),
            el('div', {}, outLink(r.page, 'Open the page it came from')),
            el('label.media-sure', {}, sure, el('span.small', {
              text: kind === 'logo'
                ? `I checked the page. This is the current official logo of ${company.name}, and we are allowed to use it.`
                : `I checked the page. This picture belongs to ${company.name}, and we are allowed to use it.`
            })),
            wrong, el('div', {}, use))));
        detail.firstChild.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
      return el('div', {}, el('div.media-results', { role: 'group', 'aria-label': 'Search results' }, tiles), detail);
    }

    finderSpot.replaceChildren(panel);
    panel.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    (media.search_ready ? q : panel).focus({ preventScroll: true });
  }
}

/** The same cards in a dialog, for the placement cell. */
export async function openCompanyMedia(id, name, onChange) {
  const host = el('div', {}, loading());
  modal({ title: `Logo and cover of ${name}`, body: host, width: '980px' });
  try { host.replaceChildren(await companyMedia({ who: id, onChange })); } catch (e) {
    host.replaceChildren(el('div.notice.notice-error', { text: e.message }));
  }
}

/**
 * The picture at the size the portal needs, so pages stay quick to open.
 * Redrawing also drops what a phone hides in a photo, such as where it was
 * taken. Falls back to the file itself if the browser cannot do this.
 */
async function fitted(file, longest) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return file;
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, longest / Math.max(img.naturalWidth, img.naturalHeight));
    if (k === 1 && file.type === 'image/png') return file;      // already small, and lossless
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * k));
    c.height = Math.max(1, Math.round(img.naturalHeight * k));
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise(done => c.toBlob(done, file.type, 0.92));
    const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[blob?.type];
    return ext && blob.size <= MAX_BYTES ? new File([blob], `image.${ext}`, { type: blob.type }) : file;
  } catch { return file; } finally { URL.revokeObjectURL(url); }
}

/** A see-through logo drawn in white disappears on the white tile behind it. */
function mostlyWhite(img) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0, 64, 64);
  const { data } = g.getImageData(0, 0, 64, 64);
  let ink = 0;
  let light = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 60) continue;
    ink += 1;
    if (Math.min(data[i], data[i + 1], data[i + 2]) > 225) light += 1;
  }
  return ink > 0 && ink < 4096 * 0.97 && light / ink > 0.92;
}
