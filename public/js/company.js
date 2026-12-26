/* ==========================================================================
   Company logos and cover images on screen.

   Every company mark in the portal is made by companyLogo(). It shows the
   company's initials, and the logo on top once one has been uploaded. The logo
   belongs to the company, so a drive or an application never needs its own.
   ========================================================================== */
import { el, initials } from './ui.js';

const CLOUD = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(v\d+\/.+)$/;

/**
 * The address of an image at the size it is needed, in the best format the
 * browser takes. Cloud storage makes these copies; an image kept by the portal
 * itself has one size. Drawings (SVG) are always delivered as pictures, so
 * nothing inside one ever reaches a browser.
 */
export function imageAt(url, width, height) {
  const m = CLOUD.exec(url || '');
  if (!m) return url;
  const size = [`c_limit`, height ? `h_${height}` : null, `w_${width}`].filter(Boolean).join(',');
  return `${m[1]}${size},${/\.svg$/i.test(url) ? 'f_png' : 'f_auto'},q_auto/${m[2]}`;
}

/** A company's logo, whole and never stretched, or its initials without one. */
export function companyLogo(name, url, spec = 'div.logo-chip', size = 192) {
  const node = el(spec, { 'aria-hidden': 'true', 'data-initials': initials(name) });
  if (!url) return node;
  const img = el('img', { alt: '', src: imageAt(url, size, size), draggable: 'false', decoding: 'async' });
  img.addEventListener('error', () => img.remove());
  node.append(img);
  return node;
}

/** A company name with its logo, for table cells and lists. */
export function companyLine(name, url, ...lines) {
  return el('div.person', {}, companyLogo(name, url, 'div.logo-chip.logo-chip-sm'), el('div.person-text', {}, lines));
}

/** The wide picture at the top of a company's pages. Nothing without one. */
export function companyCover(url, spec = 'div.company-cover') {
  if (!url) return null;
  const img = el('img', {
    alt: '', decoding: 'async', src: imageAt(url, 1200),
    srcset: CLOUD.test(url) ? [640, 1200, 2000].map(w => `${imageAt(url, w)} ${w}w`).join(', ') : null, sizes: '(max-width: 900px) 100vw, 1100px'
  });
  const node = el(spec, {}, img);
  img.addEventListener('error', () => node.remove());
  return node;
}
