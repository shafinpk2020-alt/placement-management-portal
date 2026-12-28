'use strict';
/* ==========================================================================
   Skill Academy certificate PDF (A4 landscape), pure Node.

   Uses the 14 standard PDF fonts with WinAnsi encoding, vector artwork only
   (no images), and a QR code that links to the public verification page.
   Text is centred with the fonts' published character widths. The same
   layout also renders to SVG for the in-portal preview and printing.
   ========================================================================== */
const { encode } = require('./qr');

/* ---- character widths (1/1000 em) for codes 32..126 ---- */
const D10 = (w) => new Array(10).fill(w);
const W = {
  F1: [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, ...D10(556), 278, 278, 584, 584, 584, 556, 1015,
    667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611,
    278, 278, 278, 469, 556, 333,
    556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500,
    334, 260, 334, 584],
  F2: [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, ...D10(556), 333, 333, 584, 584, 584, 611, 975,
    722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611,
    333, 278, 333, 584, 556, 333,
    556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500,
    389, 280, 389, 584],
  F4: [250, 333, 408, 500, 500, 833, 778, 180, 333, 333, 500, 564, 250, 333, 250, 278, ...D10(500), 278, 278, 564, 564, 564, 444, 921,
    722, 667, 667, 722, 611, 556, 722, 722, 333, 389, 722, 611, 889, 722, 722, 556, 722, 667, 556, 611, 722, 722, 944, 722, 722, 611,
    333, 278, 333, 469, 500, 333,
    444, 500, 444, 500, 444, 333, 500, 500, 278, 278, 500, 278, 778, 500, 500, 500, 500, 333, 389, 278, 500, 500, 722, 500, 500, 444,
    480, 200, 480, 541],
  F5: [250, 333, 555, 500, 500, 1000, 833, 278, 333, 333, 500, 570, 250, 333, 250, 278, ...D10(500), 333, 333, 570, 570, 570, 500, 930,
    722, 667, 722, 722, 667, 611, 778, 778, 389, 500, 778, 667, 944, 722, 778, 611, 778, 722, 556, 667, 722, 722, 1000, 722, 722, 667,
    333, 278, 333, 581, 500, 333,
    500, 556, 444, 556, 444, 333, 500, 556, 278, 333, 556, 278, 833, 556, 500, 556, 556, 444, 389, 333, 556, 500, 722, 500, 500, 444,
    394, 220, 394, 520],
  F6: [250, 389, 555, 500, 500, 833, 778, 278, 333, 333, 500, 570, 250, 333, 250, 278, ...D10(500), 333, 333, 570, 570, 570, 500, 832,
    667, 667, 667, 722, 667, 667, 722, 778, 389, 500, 667, 611, 889, 722, 722, 611, 722, 667, 556, 611, 722, 667, 889, 667, 611, 611,
    333, 278, 333, 570, 500, 333,
    500, 500, 444, 500, 444, 333, 500, 556, 278, 278, 500, 278, 778, 556, 500, 500, 500, 389, 389, 278, 556, 444, 667, 500, 444, 389,
    348, 220, 348, 570],
  F7: [250, 333, 420, 500, 500, 833, 778, 214, 333, 333, 500, 675, 250, 333, 250, 278, ...D10(500), 333, 333, 675, 675, 675, 500, 920,
    611, 611, 667, 722, 611, 611, 722, 722, 333, 444, 667, 556, 833, 667, 722, 611, 722, 611, 500, 556, 722, 611, 833, 611, 556, 556,
    389, 278, 389, 422, 500, 333,
    500, 500, 444, 500, 444, 278, 500, 500, 278, 278, 444, 278, 722, 500, 500, 500, 500, 389, 389, 278, 500, 444, 667, 444, 444, 389,
    400, 275, 400, 541]
};
W.F3 = W.F1; // Helvetica-Oblique shares Helvetica's widths

const FONTS = {
  F1: 'Helvetica', F2: 'Helvetica-Bold', F3: 'Helvetica-Oblique',
  F4: 'Times-Roman', F5: 'Times-Bold', F6: 'Times-BoldItalic', F7: 'Times-Italic'
};

/* WinAnsi code points 0x80-0x9F that differ from Latin-1. */
const WIN_ANSI = { '€': 0x80, '‚': 0x82, '„': 0x84, '…': 0x85, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, '™': 0x99 };

/** Text to WinAnsi bytes (as a latin1 string). Accents outside the set are dropped, not the letters. */
function toWinAnsi(text) {
  let out = '';
  for (const ch of String(text ?? '').replace(/\s+/g, ' ')) {
    const cp = ch.codePointAt(0);
    if (WIN_ANSI[ch]) out += String.fromCharCode(WIN_ANSI[ch]);
    else if (cp >= 32 && cp <= 126) out += ch;
    else if (cp >= 0xa0 && cp <= 0xff) out += ch;
    else {
      const base = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      out += base && base.codePointAt(0) < 0x7f ? base : '?';
    }
  }
  return out;
}
const pdfString = (s) => toWinAnsi(s).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

/* Widths (sans, serif) of the WinAnsi characters above 126 that certificates use. */
const EXTRA = { 0x95: [350, 350], 0xb7: [278, 250], 0x96: [556, 500], 0x97: [1000, 1000], 0x92: [222, 333], 0xa0: [278, 250] };
const SERIF_FONTS = new Set(['F4', 'F5', 'F6', 'F7']);

function textWidth(text, font, size) {
  const table = W[font] || W.F1;
  let units = 0;
  for (const ch of toWinAnsi(text)) {
    const c = ch.charCodeAt(0);
    units += c >= 32 && c <= 126 ? table[c - 32] : (EXTRA[c]?.[SERIF_FONTS.has(font) ? 1 : 0] ?? 560);
  }
  return (units / 1000) * size;
}


/* ==========================================================================
   Layout

   The certificate is laid out once, as a list of drawing items in PDF
   points (origin bottom left), and rendered twice: to a PDF content stream
   for download and to SVG for the on-screen preview and printing. Both come
   from the same items, so what a student previews is what they download.
   ========================================================================== */
const PAGE_W = 841.89;
const PAGE_H = 595.28;

/** Bump when the design changes: stored PDFs made with an older design are rebuilt on download. */
const DESIGN_VERSION = 'academic-2026.12';

const TEMPLATES = {
  academic: { label: 'Academic navy and gold', description: 'A navy border band with double gold rules, a guilloche watermark and a gold seal.' },
  classic: { label: 'Classic gold frame', description: 'A white page in a double gold frame with corner ornaments and a lighter watermark.' }
};
const templateKey = (k) => (Object.prototype.hasOwnProperty.call(TEMPLATES, k) ? k : 'academic');

/**
 * The words that name the programme. The Skill Academy's are the default;
 * another part of the portal passes its own as cert.wording (utils/eventCertificate.js).
 */
const ACADEMY_WORDING = {
  heading: 'OF COMPLETION',
  programme: 'SKILL ACADEMY',
  seal: 'M.E.S KALLADI COLLEGE • MESKC SKILL ACADEMY • ',
  watermark: 'M.E.S KALLADI COLLEGE • MESKC SKILL ACADEMY • EXCELLENCE IN LEARNING • ',
  statement: 'has successfully completed all requirements of the course',
  detail: 'Modules, assessments, practical project and final examination, offered by the MESKC Skill Academy, Training and Placement Cell',
  coordinatorRole: 'ACADEMY COORDINATOR',
  issuedThrough: 'the MESKC Skill Academy',
  subject: 'MESKC Skill Academy Certificate of Completion'
};

const WHITE = [1, 1, 1];
const NAVY = [0.071, 0.204, 0.353];        // #12345A
const NAVY_DEEP = [0.043, 0.122, 0.227];   // #0B1F3A
const GOLD = [0.776, 0.612, 0.271];        // #C69C45
const GOLD_DARK = [0.612, 0.459, 0.169];   // #9C752B
const GOLD_LIGHT = [0.918, 0.847, 0.682];  // #EAD8AE
const INK = [0.165, 0.212, 0.286];
const MUTED = [0.369, 0.412, 0.486];
const RED = [0.7, 0.1, 0.1];

const f = (n) => Number(n).toFixed(2);
const f4 = (n) => Number(n).toFixed(4);
const rgb = (c) => c.map(v => v.toFixed(3)).join(' ');
const hex = (c) => '#' + c.map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
const K = 0.5523;

function circleSegs(cx, cy, r) {
  const k = K * r;
  return [['M', cx + r, cy],
    ['C', cx + r, cy + k, cx + k, cy + r, cx, cy + r], ['C', cx - k, cy + r, cx - r, cy + k, cx - r, cy],
    ['C', cx - r, cy - k, cx - k, cy - r, cx, cy - r], ['C', cx + k, cy - r, cx + r, cy - k, cx + r, cy], ['Z']];
}

class Scene {
  constructor() { this.items = []; }
  rect(x, y, w, h, style = {}) { this.items.push({ t: 'rect', x, y, w, h, ...style }); }
  path(segs, style = {}) { this.items.push({ t: 'path', segs, ...style }); }
  line(x1, y1, x2, y2, stroke, width = 0.8) { this.path([['M', x1, y1], ['L', x2, y2]], { stroke, width }); }
  circle(cx, cy, r, style = {}) { this.path(circleSegs(cx, cy, r), style); }
  poly(points, style = {}) { this.path([['M', ...points[0]], ...points.slice(1).map(p => ['L', ...p]), ['Z']], style); }
  rects(list, fill) { this.items.push({ t: 'rects', list, fill }); }
  /** Text in one line; shrinks to maxWidth. align: left | center | right. Returns { size, width }. */
  text(str, x, y, { font = 'F1', size = 10, color = NAVY, spacing = 0, align = 'left', maxWidth = 0, minSize = 6, rotate = 0 } = {}) {
    const s0 = String(str ?? '');
    if (!s0) return { size, width: 0 };
    const n = toWinAnsi(s0).length;
    const widthAt = (sz, sp) => textWidth(s0, font, sz) + sp * Math.max(0, n - 1);
    let sz = size, sp = spacing;
    if (maxWidth) while (sz > minSize && widthAt(sz, sp) > maxWidth) { sz -= 0.25; sp = spacing * (sz / size); }
    const w = widthAt(sz, sp);
    const x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
    this.items.push({ t: 'text', str: s0, x: x0, y, font, size: sz, color, spacing: sp, w, rotate });
    return { size: sz, width: w };
  }
}

/* ---- PDF rendering ---- */
const paint = (it) => (it.fill && it.stroke ? 'B' : it.fill ? 'f' : 'S');
function styleOps(it) {
  const o = [];
  if (it.fill) o.push(`${rgb(it.fill)} rg`);
  if (it.stroke) o.push(`${rgb(it.stroke)} RG`, `${f(it.width ?? 1)} w`);
  if (it.round) o.push('1 J', '1 j');
  return o;
}
function toPdfOps(items) {
  const ops = [];
  for (const it of items) {
    if (it.t === 'rect') {
      ops.push('q', ...styleOps(it), `${f(it.x)} ${f(it.y)} ${f(it.w)} ${f(it.h)} re ${paint(it)}`, 'Q');
    } else if (it.t === 'path') {
      const d = it.segs.map(([op, ...a]) => op === 'M' ? `${f(a[0])} ${f(a[1])} m` : op === 'L' ? `${f(a[0])} ${f(a[1])} l`
        : op === 'C' ? `${a.map(f).join(' ')} c` : 'h').join(' ');
      ops.push('q', ...styleOps(it), `${d} ${paint(it)}`, 'Q');
    } else if (it.t === 'rects') {
      ops.push('q', `${rgb(it.fill)} rg`, ...it.list.map(([x, y, w, h]) => `${f(x)} ${f(y)} ${f(w)} ${f(h)} re`), 'f', 'Q');
    } else if (it.t === 'text') {
      const c = Math.cos(it.rotate), s = Math.sin(it.rotate);
      ops.push('BT', `/${it.font} ${f(it.size)} Tf`, `${rgb(it.color)} rg`, `${f4(it.spacing)} Tc`,
        `${f4(c)} ${f4(s)} ${f4(-s)} ${f4(c)} ${f(it.x)} ${f(it.y)} Tm`, `(${pdfString(it.str)}) Tj`, 'ET');
    }
  }
  return ops.join('\n');
}

/* ---- SVG rendering ---- */
const SANS = 'Helvetica, Arial, sans-serif';
const SERIF = "'Times New Roman', Times, serif";
const FONT_CSS = {
  F1: [SANS, 400, 'normal'], F2: [SANS, 700, 'normal'], F3: [SANS, 400, 'italic'],
  F4: [SERIF, 400, 'normal'], F5: [SERIF, 700, 'normal'], F6: [SERIF, 700, 'italic'], F7: [SERIF, 400, 'italic']
};
const xml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function toSvg(items, title) {
  const Y = (y) => f(PAGE_H - y);
  const style = (it) => `fill="${it.fill ? hex(it.fill) : 'none'}"${it.stroke ? ` stroke="${hex(it.stroke)}" stroke-width="${f(it.width ?? 1)}"` : ''}${it.round ? ' stroke-linecap="round" stroke-linejoin="round"' : ''}`;
  const out = [];
  for (const it of items) {
    if (it.t === 'rect') out.push(`<rect x="${f(it.x)}" y="${Y(it.y + it.h)}" width="${f(it.w)}" height="${f(it.h)}" ${style(it)}/>`);
    else if (it.t === 'path') {
      const d = it.segs.map(([op, ...a]) => op === 'Z' ? 'Z' : op + a.map((v, i) => (i % 2 ? Y(v) : f(v))).join(' ')).join('');
      out.push(`<path d="${d}" ${style(it)}/>`);
    } else if (it.t === 'rects') {
      out.push(`<path fill="${hex(it.fill)}" d="${it.list.map(([x, y, w, h]) => `M${f(x)} ${Y(y + h)}h${f(w)}v${f(h)}h${f(-w)}Z`).join('')}"/>`);
    } else if (it.t === 'text') {
      const [family, weight, styleName] = FONT_CSS[it.font] || FONT_CSS.F1;
      const rot = it.rotate ? ` transform="rotate(${f(-it.rotate * 180 / Math.PI)} ${f(it.x)} ${Y(it.y)})"` : '';
      out.push(`<text x="${f(it.x)}" y="${Y(it.y)}" font-family="${xml(family)}" font-size="${f(it.size)}" font-weight="${weight}" font-style="${styleName}" fill="${hex(it.color)}"` +
        `${it.spacing ? ` letter-spacing="${f(it.spacing)}"` : ''} textLength="${f(it.w)}" lengthAdjust="spacingAndGlyphs" xml:space="preserve"${rot}>${xml(it.str)}</text>`);
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${PAGE_W} ${PAGE_H}" width="${PAGE_W}" height="${PAGE_H}" role="img" aria-label="${xml(title)}">` +
    `<title>${xml(title)}</title>${out.join('')}</svg>`;
}

/* ==========================================================================
   Artwork
   ========================================================================== */

/** The portal's brand mark in a navy medallion: a P whose counter is a rising ramp (public/js/brand.js). */
function emblem(sc, cx, cy, r, { tile = NAVY, ring = GOLD, mark = WHITE, accent = GOLD } = {}) {
  sc.circle(cx, cy, r, { fill: tile });
  sc.circle(cx, cy, r - 2.6, { stroke: ring, width: 0.8 });
  const s = (r * 1.2) / 46;
  const X = (x) => cx + (x - 32) * s;
  const Yp = (y) => cy - (y - 32) * s;
  const C = (x1, y1, x2, y2, x, y) => ['C', X(x1), Yp(y1), X(x2), Yp(y2), X(x), Yp(y)];
  sc.path([['M', X(14), Yp(15)], C(14, 15 - 6 * K, 20 - 6 * K, 9, 20, 9), ['L', X(34), Yp(9)],
    C(34 + 16 * K, 9, 50, 25 - 16 * K, 50, 25), C(50, 25 + 16 * K, 34 + 16 * K, 41, 34, 41),
    ['L', X(26), Yp(41)], ['L', X(26), Yp(49)], C(26, 49 + 6 * K, 20 + 6 * K, 55, 20, 55), C(20 - 6 * K, 55, 14, 49 + 6 * K, 14, 49), ['Z']], { fill: mark });
  sc.poly([[X(26), Yp(31)], [X(38), Yp(19)], [X(38), Yp(31)]], { fill: accent });
}

/** Letters set round a circle, reading clockwise over the top. Fills the whole ring when full is set. */
function ringText(sc, str, cx, cy, r, { font = 'F2', size = 6, color = WHITE, full = true, start = Math.PI / 2 } = {}) {
  const chars = [...toWinAnsi(str)];
  const widths = chars.map(ch => textWidth(ch, font, size));
  const total = widths.reduce((a, b) => a + b, 0);
  const gap = full ? Math.max(0, (2 * Math.PI * r - total) / chars.length) : size * 0.08;
  let theta = full ? start : start + (total + gap * chars.length) / (2 * r);
  chars.forEach((ch, i) => {
    const w = widths[i];
    const mid = theta - (w / 2 + gap / 2) / r;
    const px = cx + r * Math.cos(mid), py = cy + r * Math.sin(mid);
    const tx = Math.sin(mid), ty = -Math.cos(mid);
    if (ch !== ' ') sc.text(ch, px - (w / 2) * tx, py - (w / 2) * ty, { font, size, color, rotate: mid - Math.PI / 2 });
    theta -= (w + gap) / r;
  });
}

/** Gold seal with ribbon tails, a serrated edge and the college name round the ring. */
function seal(sc, cx, cy, year, wording) {
  for (const sx of [-1, 1]) {
    sc.poly([[cx + 10 * sx, cy - 24], [cx + 24 * sx, cy - 30], [cx + 34 * sx, cy - 58], [cx + 26 * sx, cy - 54], [cx + 22 * sx, cy - 62]], { fill: GOLD_DARK });
  }
  const pts = [];
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    const r = i % 2 ? 41.5 : 44;
    pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  sc.poly(pts, { fill: GOLD });
  sc.circle(cx, cy, 39, { fill: GOLD_DARK });
  sc.circle(cx, cy, 37.4, { stroke: GOLD_LIGHT, width: 0.7 });
  sc.circle(cx, cy, 25.5, { fill: GOLD });
  sc.circle(cx, cy, 24, { stroke: GOLD_LIGHT, width: 0.6 });
  ringText(sc, wording.seal, cx, cy, 28.6, { size: 5.3, color: WHITE });
  sc.text('MESKC', cx, cy + 4, { font: 'F5', size: 10.5, color: WHITE, spacing: 0.6, align: 'center' });
  sc.line(cx - 13, cy - 0.5, cx + 13, cy - 0.5, GOLD_LIGHT, 0.5);
  sc.text('CERTIFIED', cx, cy - 7.5, { font: 'F2', size: 4.6, color: WHITE, spacing: 0.9, align: 'center' });
  sc.text(String(year || ''), cx, cy - 15.5, { font: 'F5', size: 6.4, color: WHITE, spacing: 0.6, align: 'center' });
}

function diamond(sc, x, y, r, fill) { sc.poly([[x, y + r], [x + r, y], [x, y - r], [x - r, y]], { fill }); }

/** Ornamental divider: gold rules either side of three diamonds. */
function divider(sc, cx, y, half = 130) {
  sc.line(cx - half, y, cx - 16, y, GOLD, 0.8);
  sc.line(cx + 16, y, cx + half, y, GOLD, 0.8);
  sc.line(cx - half + 18, y - 3, cx - 22, y - 3, GOLD_LIGHT, 0.5);
  sc.line(cx + 22, y - 3, cx + half - 18, y - 3, GOLD_LIGHT, 0.5);
  diamond(sc, cx, y, 4.2, GOLD);
  diamond(sc, cx - 10, y, 2.2, GOLD);
  diamond(sc, cx + 10, y, 2.2, GOLD);
}

function corner(sc, x, y, sx, sy, color) {
  // An L of two rules, a diamond at the corner and a small quarter arc.
  sc.line(x, y, x + 46 * sx, y, color, 1.2);
  sc.line(x, y, x, y + 46 * sy, color, 1.2);
  sc.line(x + 6 * sx, y + 6 * sy, x + 30 * sx, y + 6 * sy, color, 0.5);
  sc.line(x + 6 * sx, y + 6 * sy, x + 6 * sx, y + 30 * sy, color, 0.5);
  const r = 14;
  sc.path([['M', x + r * sx, y + 6 * sy], ['C', x + r * sx, y + (6 + r * K) * sy, x + (6 + r * K) * sx, y + r * sy, x + 6 * sx, y + r * sy]], { stroke: color, width: 0.6 });
  diamond(sc, x, y, 3.4, color);
}

function frame(sc, key) {
  if (key === 'classic') {
    sc.rect(18, 18, PAGE_W - 36, PAGE_H - 36, { stroke: GOLD, width: 3 });
    sc.rect(25, 25, PAGE_W - 50, PAGE_H - 50, { stroke: GOLD, width: 0.8 });
    sc.rect(29, 29, PAGE_W - 58, PAGE_H - 58, { stroke: NAVY, width: 0.35 });
    for (const [x, y, sx, sy] of [[36, 36, 1, 1], [PAGE_W - 36, 36, -1, 1], [36, PAGE_H - 36, 1, -1], [PAGE_W - 36, PAGE_H - 36, -1, -1]]) corner(sc, x, y, sx, sy, GOLD);
    return;
  }
  sc.rect(12, 12, PAGE_W - 24, PAGE_H - 24, { fill: NAVY_DEEP });
  sc.rect(16.5, 16.5, PAGE_W - 33, PAGE_H - 33, { stroke: GOLD, width: 0.6 });
  sc.rect(24, 24, PAGE_W - 48, PAGE_H - 48, { fill: WHITE });
  sc.rect(29, 29, PAGE_W - 58, PAGE_H - 58, { stroke: GOLD, width: 1.6 });
  sc.rect(33, 33, PAGE_W - 66, PAGE_H - 66, { stroke: GOLD_LIGHT, width: 0.5 });
  for (const [x, y, sx, sy] of [[38, 38, 1, 1], [PAGE_W - 38, 38, -1, 1], [38, PAGE_H - 38, 1, -1], [PAGE_W - 38, PAGE_H - 38, -1, -1]]) corner(sc, x, y, sx, sy, GOLD);
}

/** A faint guilloche rosette and the college name round it, under the text. */
function watermark(sc, key, wording) {
  const cx = PAGE_W / 2, cy = 292;
  const tint = key === 'classic' ? [0.973, 0.961, 0.929] : [0.957, 0.941, 0.898];
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    sc.circle(cx + 46 * Math.cos(a), cy + 46 * Math.sin(a), 92, { stroke: tint, width: 0.35 });
  }
  sc.circle(cx, cy, 150, { stroke: tint, width: 0.6 });
  sc.circle(cx, cy, 168, { stroke: tint, width: 0.6 });
  ringText(sc, wording.watermark, cx, cy, 156, { font: 'F2', size: 9, color: key === 'classic' ? [0.957, 0.961, 0.973] : [0.937, 0.945, 0.961] });
}

function signature(sc, x, { name, title, role, note }) {
  sc.text(note, x, 126, { font: 'F7', size: 8.2, color: MUTED, align: 'center', maxWidth: 150 });
  sc.line(x - 74, 118, x + 74, 118, NAVY, 0.7);
  sc.text(name, x, 105, { font: 'F2', size: 10.2, color: NAVY, align: 'center', maxWidth: 170 });
  sc.text(title, x, 94, { font: 'F1', size: 7.4, color: MUTED, align: 'center', maxWidth: 176 });
  sc.text(role, x, 83, { font: 'F2', size: 5.8, color: GOLD_DARK, spacing: 1.3, align: 'center' });
}

function formatDate(iso, short = false) {
  if (!iso) return '';
  const d = new Date(String(iso).slice(0, 10) + 'T00:00:00Z');
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: short ? 'short' : 'long', year: 'numeric', timeZone: 'UTC' });
}

function splitCollege(college) {
  const full = String(college.name || 'M.E.S Kalladi College (Autonomous)');
  const m = full.match(/^(.*?)\s*\(([^)]*)\)\s*$/);
  return { name: (m ? m[1] : full).toUpperCase(), status: m ? m[2] : '' };
}

/**
 * Lays out one certificate.
 * cert: certificate_code, student_name, student_roll_no, course_title, course_level,
 *       duration_hours, started_on, completed_on (or completed_at), issue_date,
 *       signatory_name/title, coordinator_name/title, template_key, is_demo, status,
 *       and optionally wording (see ACADEMY_WORDING; `facts` replaces the line under the title).
 * college: config COLLEGE. verifyUrl: public verification address (in the QR code).
 * showStatus: marks a revoked certificate across the page (previews only).
 */
function layout(cert, college, verifyUrl, { showStatus = false } = {}) {
  const sc = new Scene();
  const key = templateKey(cert.template_key);
  const words = { ...ACADEMY_WORDING, ...cert.wording };
  const cx = PAGE_W / 2;
  const top = PAGE_H;

  sc.rect(0, 0, PAGE_W, PAGE_H, { fill: WHITE });
  frame(sc, key);
  watermark(sc, key, words);
  if (cert.is_demo) {
    const a = Math.atan2(PAGE_H, PAGE_W);
    const word = 'DEMONSTRATION';
    const size = 68;
    const w = textWidth(word, 'F2', size) + 6 * (word.length - 1);
    const c = Math.cos(a), s = Math.sin(a);
    sc.text(word, cx - (w / 2) * c + (size / 3) * s, PAGE_H / 2 - (w / 2) * s - (size / 3) * c, { font: 'F2', size, color: [0.985, 0.9, 0.9], spacing: 6, rotate: a });
  }

  // Header: the college (left) and the Skill Academy (right)
  emblem(sc, 92, top - 92, 27);
  const col = splitCollege(college);
  sc.text(col.name, 130, top - 86, { font: 'F5', size: 14.5, color: NAVY, spacing: 1.1, maxWidth: 250 });
  sc.text([col.status, String(college.place || '').split(' - ')[0]].filter(Boolean).join('  |  ').toUpperCase(), 130, top - 99,
    { font: 'F1', size: 6.6, color: MUTED, spacing: 0.9, maxWidth: 250 });
  if (college.accreditation) sc.text(String(college.accreditation).toUpperCase(), 130, top - 110, { font: 'F2', size: 6, color: GOLD_DARK, spacing: 0.9, maxWidth: 250 });

  const bx = PAGE_W - 92, by = top - 92;
  sc.circle(bx, by, 27, { fill: NAVY });
  sc.circle(bx, by, 24.4, { stroke: GOLD, width: 0.8 });
  for (const sx of [-1, 1]) { // an open book
    sc.poly([[bx + 1.2 * sx, by + 6.5], [bx + 12.5 * sx, by + 9], [bx + 12.5 * sx, by - 6.5], [bx + 1.2 * sx, by - 9]], { fill: WHITE });
    sc.line(bx + 3.6 * sx, by + 4, bx + 10 * sx, by + 5.4, NAVY, 0.6);
    sc.line(bx + 3.6 * sx, by + 0.5, bx + 10 * sx, by + 1.9, NAVY, 0.6);
    sc.line(bx + 3.6 * sx, by - 3, bx + 10 * sx, by - 1.6, NAVY, 0.6);
  }
  sc.poly([[bx, by + 15.5], [bx + 2.2, by + 11.8], [bx, by + 8.1], [bx - 2.2, by + 11.8]], { fill: GOLD });
  sc.text('MESKC', bx - 38, top - 86, { font: 'F5', size: 18, color: NAVY, spacing: 2.6, align: 'right' });
  sc.text(words.programme, bx - 38, top - 99, { font: 'F2', size: 7, color: GOLD_DARK, spacing: 2.4, align: 'right', maxWidth: 190 });
  sc.line(bx - 150, top - 105, bx - 38, top - 105, GOLD, 0.7);
  sc.text('TRAINING AND PLACEMENT CELL', bx - 38, top - 114, { font: 'F1', size: 5.6, color: MUTED, spacing: 1.1, align: 'right' });

  // Title
  sc.text('CERTIFICATE', cx, top - 168, { font: 'F5', size: 42, color: NAVY, spacing: 7, align: 'center' });
  sc.text(words.heading, cx, top - 190, { font: 'F2', size: 11, color: GOLD_DARK, spacing: 6, align: 'center' });
  divider(sc, cx, top - 205, 140);

  // Recipient and course
  sc.text('This is to certify that', cx, top - 231, { font: 'F7', size: 13.5, color: MUTED, align: 'center' });
  const nameW = sc.text(cert.student_name, cx, top - 270, { font: 'F6', size: 36, color: NAVY, align: 'center', maxWidth: 600, minSize: 18 }).width;
  const under = Math.max(230, nameW / 2 + 24);
  sc.line(cx - under, top - 282, cx + under, top - 282, GOLD, 0.8);
  if (cert.student_roll_no) sc.text(`STUDENT ID  ${cert.student_roll_no}`, cx, top - 297, { font: 'F2', size: 7.4, color: MUTED, spacing: 1.4, align: 'center' });
  sc.text(cert.is_demo ? 'has completed the course (demonstration record)' : words.statement, cx, top - 320,
    { font: 'F7', size: 12.5, color: MUTED, align: 'center' });
  sc.text(cert.course_title, cx, top - 349, { font: 'F5', size: 22, color: NAVY, align: 'center', maxWidth: 620, minSize: 12 });
  const completed = cert.completed_on || cert.completed_at || null;
  const period = cert.started_on && completed ? `${formatDate(cert.started_on, true)} to ${formatDate(completed, true)}` : null;
  sc.text(words.facts || [
    cert.course_level ? `Level: ${cert.course_level}` : null,
    cert.duration_hours ? `${cert.duration_hours} learning hours` : null,
    period ? `Course period: ${period}` : null
  ].filter(Boolean).join('   •   '), cx, top - 370, { font: 'F1', size: 9, color: INK, align: 'center', maxWidth: 640 });
  sc.text(words.detail,
    cx, top - 385, { font: 'F1', size: 7.8, color: MUTED, align: 'center', maxWidth: 640 });

  if (cert.is_demo) {
    sc.rect(cx - 250, 176, 500, 16, { fill: [0.996, 0.93, 0.93], stroke: [0.78, 0.16, 0.16], width: 0.7 });
    sc.text('DEMONSTRATION CERTIFICATE  -  TEST DATA FOR A PROJECT PRESENTATION  -  NOT AN EARNED CREDENTIAL', cx, 181,
      { font: 'F2', size: 7.4, color: RED, spacing: 0.4, align: 'center', maxWidth: 490 });
  }

  // Details (left)
  const rows = [['CERTIFICATE ID', cert.certificate_code], [completed ? 'COMPLETED ON' : 'ISSUED ON', formatDate(completed || cert.issue_date)]];
  if (completed) rows.push(['ISSUED ON', formatDate(cert.issue_date)]);
  rows.forEach(([label, value], i) => {
    const y = 160 - i * 30;
    sc.text(label, 62, y, { font: 'F2', size: 6, color: GOLD_DARK, spacing: 1.3 });
    sc.text(value, 62, y - 11, { font: 'F2', size: 9, color: NAVY, maxWidth: 150 });
  });
  const shortUrl = String(verifyUrl).replace(/^https?:\/\//, '');
  sc.text('VERIFY ONLINE', 62, 160 - rows.length * 30, { font: 'F2', size: 6, color: GOLD_DARK, spacing: 1.3 });
  sc.text(shortUrl, 62, 149 - rows.length * 30, { font: 'F1', size: 7, color: [0.039, 0.4, 0.761], maxWidth: 300, minSize: 5 });

  // Signatures either side of the seal
  const approved = `Approved electronically, ${formatDate(cert.issue_date, true)}`;
  const signer = { name: cert.signatory_name, title: cert.signatory_title, role: 'AUTHORISED SIGNATORY', note: approved };
  const year = String(cert.issue_date || '').slice(0, 4);
  if (cert.coordinator_name) {
    signature(sc, 292, { name: cert.coordinator_name, title: cert.coordinator_title || 'Coordinator, MESKC Skill Academy', role: words.coordinatorRole, note: approved });
    seal(sc, cx, 128, year, words);
    signature(sc, 551, signer);
  } else {
    seal(sc, 330, 128, year, words);
    signature(sc, 520, signer);
  }

  // QR code (right)
  const qx = PAGE_W - 156, qy = 84, qs = 82;
  sc.rect(qx - 4, qy - 4, qs + 8, qs + 8, { stroke: GOLD, width: 0.7 });
  qrInto(sc, verifyUrl, qx, qy, qs);
  sc.text('SCAN TO VERIFY', qx + qs / 2, 69, { font: 'F2', size: 5.8, color: MUTED, spacing: 1.2, align: 'center' });

  sc.text(cert.is_demo
    ? 'Demonstration certificate generated from test data in the MESKC Placement Portal for a college project presentation. It is not an earned credential and carries no academic or professional standing.'
    : `Issued by ${college.name || 'M.E.S Kalladi College (Autonomous)'} through ${words.issuedThrough}. Confirm it online with the certificate ID or the QR code. It does not by itself confer an academic degree.`,
  cx, 45, { font: cert.is_demo ? 'F2' : 'F1', size: 6.2, color: cert.is_demo ? RED : [0.45, 0.5, 0.58], align: 'center', maxWidth: 700, minSize: 5 });

  if (showStatus && (cert.status === 'revoked' || cert.status === 'sample')) {
    const a = Math.atan2(PAGE_H, PAGE_W);
    const word = cert.status === 'revoked' ? 'REVOKED' : 'SAMPLE';
    const w = textWidth(word, 'F2', 90) + 10 * (word.length - 1);
    const c = Math.cos(a), s = Math.sin(a);
    sc.text(word, cx - (w / 2) * c + 30 * s, PAGE_H / 2 - (w / 2) * s - 30 * c,
      { font: 'F2', size: 90, color: cert.status === 'revoked' ? [0.86, 0.2, 0.2] : [0.8, 0.84, 0.9], spacing: 10, rotate: a });
  }
  return sc;
}

function qrInto(sc, text, x, y, size) {
  const { size: n, modules } = encode(text);
  const quiet = 1;
  const cell = size / (n + quiet * 2);
  sc.rect(x, y, size, size, { fill: WHITE });
  const list = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!modules[r][c]) continue;
      let run = 1;
      while (c + run < n && modules[r][c + run]) run++;
      list.push([x + (c + quiet) * cell, y + size - (r + quiet + 1) * cell, run * cell + 0.05, cell + 0.05]);
      c += run - 1;
    }
  }
  sc.rects(list, NAVY_DEEP);
}

const titleOf = (cert) => `${cert.course_title} - Certificate ${cert.certificate_code}`;

function buildCertificatePdf(cert, college, verifyUrl, opts = {}) {
  return assemble(toPdfOps(layout(cert, college, verifyUrl, opts).items), {
    Title: titleOf(cert),
    Author: college.name,
    Subject: cert.is_demo ? 'DEMONSTRATION - MESKC Skill Academy Certificate of Completion (test data, not an earned credential)' : { ...ACADEMY_WORDING, ...cert.wording }.subject,
    Keywords: `${cert.certificate_code} ${DESIGN_VERSION}`
  });
}

/** The same certificate as SVG, for the on-screen preview and printing. */
function buildCertificateSvg(cert, college, verifyUrl, opts = {}) {
  return toSvg(layout(cert, college, verifyUrl, opts).items, titleOf(cert));
}

function assemble(stream, info) {
  const objects = [];
  const add = (body) => { objects.push(body); return objects.length; };
  const fontIds = {};
  for (const [key, base] of Object.entries(FONTS)) {
    fontIds[key] = add(`<< /Type /Font /Subtype /Type1 /BaseFont /${base} /Encoding /WinAnsiEncoding >>`);
  }
  const content = add(`<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`);
  const pagesId = objects.length + 2;
  const fontDict = Object.entries(fontIds).map(([k, id]) => `/${k} ${id} 0 R`).join(' ');
  const page = add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << ${fontDict} >> >> /Contents ${content} 0 R >>`);
  add(`<< /Type /Pages /Kids [${page} 0 R] /Count 1 >>`);
  const catalog = add(`<< /Type /Catalog /Pages ${pagesId} 0 R /ViewerPreferences << /PrintScaling /None >> >>`);
  const infoStr = Object.entries(info).map(([k, v]) => `/${k} (${pdfString(v)})`).join(' ');
  const infoId = add(`<< ${infoStr} /Producer (MESKC Placement Portal) >>`);

  let out = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n';
  const offsets = [];
  objects.forEach((body, i) => {
    offsets.push(Buffer.byteLength(out, 'latin1'));
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const o of offsets) out += `${String(o).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R /Info ${infoId} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

module.exports = { buildCertificatePdf, buildCertificateSvg, DESIGN_VERSION, TEMPLATES, templateKey, textWidth, toWinAnsi };
