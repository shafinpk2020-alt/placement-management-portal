/* ==========================================================================
   MES Placement Portal brand mark.

   A solid P (Placement) whose counter is a rising ramp, an up-right arrow for
   career growth. Drawn inline so it themes with CSS and needs no request:
     --logo-tile  the rounded square   (default Deep Blue #0A66C2)
     --logo-p     the P                (default white)
     --logo-up    the rising counter   (default Sky Blue #4DA3FF)
   The same geometry is in public/assets/brand/*.svg and in the certificate
   PDF (server/utils/certificatePdf.js). Change all three together.
   ========================================================================== */
import { el } from './ui.js';

const NS = 'http://www.w3.org/2000/svg';
const P = 'M14 15a6 6 0 0 1 6-6h14a16 16 0 0 1 0 32h-8v8a6 6 0 0 1-12 0z';
const UP = 'M26 31 38 19v12z';

/** The app-icon mark: the P on its rounded tile. Decorative; the words beside it name the portal. */
export function logoMark() {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 64 64');
  svg.setAttribute('class', 'logo-mark');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.innerHTML =
    '<rect class="lm-tile" width="64" height="64" rx="14.5"/>' +
    `<g transform="translate(6.4 6.4) scale(.8)"><path class="lm-p" d="${P}"/><path class="lm-up" d="${UP}"/></g>`;
  return svg;
}

/** The wordmark: "MES Placement Portal" over a smaller line (the college, by default). */
export function brandWords(sub = 'M.E.S Kalladi College') {
  return el('div.brand-words', {},
    el('div.mark', {}, el('b', { text: 'MES' }), ' Placement Portal'),
    el('div.sub', { text: sub })
  );
}
