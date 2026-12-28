'use strict';
/**
 * Reads the text of a PDF page by page, in the order it is drawn.
 *
 * Word, Google Docs and Chrome write letters as font codes, not as readable
 * text. The table that turns those codes back into letters (ToUnicode) sits in
 * the same file, and is used here. A scanned page has no letters, so it gives ''.
 */
const zlib = require('zlib');

const MAX_STREAM = 12 * 1024 * 1024; // an unpacked stream larger than this is refused
const MAX_PAGES = 12;

function inflate(buf) {
  for (const fn of [zlib.inflateSync, zlib.inflateRawSync]) {
    try { return fn(buf, { maxOutputLength: MAX_STREAM, finishFlush: zlib.constants.Z_SYNC_FLUSH }).toString('latin1'); } catch { /* try the next way */ }
  }
  return '';
}

/** Every object in the file: number -> { dict, stream() }. */
function readObjects(buf) {
  const src = buf.toString('latin1');
  const objects = new Map();
  const re = /(?:^|[\r\n\s])(\d{1,7})\s+\d{1,5}\s+obj\b/g;
  let m;
  while ((m = re.exec(src))) {
    const from = re.lastIndex;
    const end = src.indexOf('endobj', from);
    const s = src.indexOf('stream', from);
    let dict = src.slice(from, end < 0 ? src.length : end);
    let raw = null;
    if (s >= 0 && (end < 0 || s < end) && />>\s*$/.test(src.slice(Math.max(from, s - 20), s))) {
      dict = src.slice(from, s);
      let at = s + 6;
      if (src[at] === '\r') at++;
      if (src[at] === '\n') at++;
      const len = Number(/\/Length\s+(\d+)(?!\s+\d+\s+R)/.exec(dict)?.[1]);
      let stop = len && /^\s*endstream/.test(src.slice(at + len, at + len + 12)) ? at + len : src.indexOf('endstream', at);
      if (stop < 0) stop = src.length;
      raw = [at, stop];
      re.lastIndex = stop;
    }
    objects.set(Number(m[1]), {
      dict,
      stream() {
        if (!raw) return '';
        const bytes = buf.subarray(raw[0], raw[1]);
        if (/\/FlateDecode/.test(dict)) return inflate(bytes);
        return /\/Filter/.test(dict) ? '' : bytes.toString('latin1');
      }
    });
  }
  // Newer files pack small objects together inside a stream.
  for (const o of [...objects.values()]) {
    if (!/\/Type\s*\/ObjStm/.test(o.dict)) continue;
    const text = o.stream();
    const first = Number(/\/First\s+(\d+)/.exec(o.dict)?.[1]) || 0;
    const nums = text.slice(0, first).trim().split(/\s+/).map(Number);
    for (let i = 0; i + 1 < nums.length; i += 2) {
      const dict = text.slice(first + nums[i + 1], i + 3 < nums.length ? first + nums[i + 3] : undefined);
      if (!objects.has(nums[i])) objects.set(nums[i], { dict, stream: () => '' });
    }
  }
  return objects;
}

const utf16 = (hex) => (hex.match(/.{1,4}/g) || []).map(h => String.fromCharCode(parseInt(h, 16))).join('');

/** A ToUnicode table: { bytes per code, code -> letters }. */
function readCmap(text) {
  const map = new Map();
  const width = Math.max(1, ((/begincodespacerange\s*<([0-9A-Fa-f]+)>/.exec(text)?.[1].length || 4) / 2));
  for (const [, body] of text.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) {
    for (const [, a, b] of body.matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f\s]*)>/g)) map.set(parseInt(a, 16), utf16(b.replace(/\s/g, '')));
  }
  for (const [, body] of text.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
    for (const [, a, b, one, many] of body.matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*(?:<([0-9A-Fa-f]+)>|\[([^\]]*)\])/g)) {
      const lo = parseInt(a, 16);
      const hi = Math.min(parseInt(b, 16), lo + 65535);
      if (one) {
        const head = utf16(one.slice(0, -4));
        const base = parseInt(one.slice(-4), 16);
        for (let c = lo; c <= hi; c++) map.set(c, head + String.fromCharCode(base + c - lo));
      } else [...many.matchAll(/<([0-9A-Fa-f]+)>/g)].forEach(([, h], i) => map.set(lo + i, utf16(h)));
    }
  }
  return { width, map };
}

// The letters Windows fonts keep between 0x80 and 0x9F.
const WIN = { 0x80: '€', 0x85: '…', 0x91: '‘', 0x92: '’', 0x93: '“', 0x94: '”', 0x95: '•', 0x96: '–', 0x97: '—', 0x99: '™' };
const plain = (bytes) => [...bytes].map(c => WIN[c.charCodeAt(0)] || c).join('');

/** How wide each code is drawn, in thousandths of the font size. */
function readWidths(dict, below) {
  const widths = new Map();
  const list = (/\/W\s*\[/.test(below) && /\/W\s*(\[(?:[^[\]]|\[[^\]]*\])*\])/.exec(below)?.[1]) || '';
  const t = list.slice(1, -1).match(/\[[^\]]*\]|-?[\d.]+/g) || [];
  for (let i = 0; i < t.length;) {
    const from = Number(t[i]);
    if (t[i + 1]?.[0] === '[') { (t[i + 1].match(/-?[\d.]+/g) || []).forEach((w, k) => widths.set(from + k, Number(w))); i += 2; }
    else { for (let c = from; c <= Math.min(Number(t[i + 1]), from + 65535); c++) widths.set(c, Number(t[i + 2])); i += 3; }
  }
  const first = Number(/\/FirstChar\s+(\d+)/.exec(dict)?.[1]);
  const simple = /\/Widths\s*\[([^\]]*)\]/.exec(dict)?.[1];
  if (simple) (simple.match(/-?[\d.]+/g) || []).forEach((w, k) => widths.set((first || 0) + k, Number(w)));
  return { widths, other: Number(/\/DW\s+(\d+)/.exec(below)?.[1]) || (list ? 1000 : 500) };
}

/** The letters of one piece, and how far it moves the pen (in font sizes). */
function decode(bytes, font) {
  const width = font?.cmap?.width || (font?.wide ? 2 : 1);
  let text = '';
  let far = 0;
  for (let i = 0; i + width <= bytes.length; i += width) {
    let code = 0;
    for (let k = 0; k < width; k++) code = code * 256 + bytes.charCodeAt(i + k);
    text += font?.cmap?.map.get(code) ?? (width === 1 ? plain(bytes[i]) : '');
    far += (font?.widths.get(code) ?? font?.other ?? 500) / 1000;
  }
  return { text, far };
}

const ESC = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' };
const TOKEN = /\((?:\\[\s\S]|[^\\()]|\((?:\\[\s\S]|[^\\()])*\))*\)|<[0-9A-Fa-f\s]*>|<<|>>|\[|\]|\/[^\s/<>[\](){}%]+|[-+]?(?:\d*\.\d+|\d+\.?)|[A-Za-z'"*][A-Za-z0-9'"*]*/g;
const bytesOf = (t) => (t[0] === '<'
  ? ((h) => (h.length % 2 ? `${h}0` : h).replace(/../g, x => String.fromCharCode(parseInt(x, 16))))(t.slice(1, -1).replace(/\s/g, ''))
  : t.slice(1, -1).replace(/\\([0-7]{1,3}|\r\n|[\s\S])/g, (_m, c) => (/^[0-7]/.test(c) ? String.fromCharCode(parseInt(c, 8) & 255) : /^[\r\n]/.test(c) ? '' : ESC[c] || c)));

/** Runs a page's drawing commands, keeping only the text and where each piece starts. */
function draw(content, fonts, forms, out, depth = 0) {
  let args = [];
  let font = null;
  let size = 1;
  let leading = 0;
  let tm = [1, 0, 0, 1, 0, 0]; // where the line starts
  let ctm = [1, 0, 0, 1, 0, 0];
  const saved = [];
  let gap = false;
  let pen = 0; // how far along the line the last piece ended
  const times = (a, b) => [a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3], a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5]];
  const move = (x, y) => { tm = times([1, 0, 0, 1, x, y], tm); gap = true; pen = 0; };
  const show = ({ text, far }) => {
    const at = times([1, 0, 0, 1, pen, 0], times(tm, ctm));
    pen += far * size;
    const end = times([1, 0, 0, 1, pen, 0], times(tm, ctm));
    if (text) { out.push({ x: at[4], y: at[5], end: end[4], size: Math.abs(size * at[3]) || Math.abs(size * at[1]) || 1, text, moved: gap }); gap = false; }
  };
  const num = (i) => Number(args[args.length + i]) || 0;
  for (const [t] of content.matchAll(TOKEN)) {
    if (/^[(<[\]/\d.+-]/.test(t) || t === '>>') { args.push(t); if (args.length > 4000) args = []; continue; }
    if (t === 'q') saved.push(ctm);
    else if (t === 'Q') ctm = saved.pop() || ctm;
    else if (t === 'cm') ctm = times([-6, -5, -4, -3, -2, -1].map(num), ctm);
    else if (t === 'BT') { tm = [1, 0, 0, 1, 0, 0]; gap = true; pen = 0; }
    else if (t === 'Tf') { font = fonts.get(args[args.length - 2]) || null; size = num(-1) || 1; }
    else if (t === 'TL') leading = num(-1);
    else if (t === 'Td') move(num(-2), num(-1));
    else if (t === 'TD') { leading = -num(-1); move(num(-2), num(-1)); }
    else if (t === 'Tm') { tm = [-6, -5, -4, -3, -2, -1].map(num); gap = true; pen = 0; }
    else if (t === 'T*') move(0, -(leading || size));
    else if (t === 'Tj') show(decode(bytesOf(args[args.length - 1] || '()'), font));
    else if (t === "'" || t === '"') { move(0, -(leading || size)); show(decode(bytesOf(args[args.length - 1] || '()'), font)); }
    else if (t === 'TJ') {
      let text = '';
      let far = 0;
      for (const a of args.slice(args.lastIndexOf('[') + 1)) {
        if (a[0] === '(' || a[0] === '<') { const d = decode(bytesOf(a), font); text += d.text; far += d.far; }
        else { far -= Number(a) / 1000 || 0; if (Number(a) < -180 && text && !text.endsWith(' ')) text += ' '; } // a wide step is a space
      }
      show({ text, far });
    } else if (t === 'Do' && depth < 3) forms(args[args.length - 1], (body, f, inner) => draw(body, f, inner, out, depth + 1));
    args = [];
  }
}

/** Pieces on one height are one line. A step sideways between them is a space. */
function toLines(pieces) {
  const lines = [];
  let line = null;
  for (const p of pieces) {
    if (!line || Math.abs(p.y - line.y) > p.size * 0.45) {
      if (line) lines.push(line.text);
      if (line && Math.abs(p.y - line.y) > p.size * 2.2) lines.push('');
      line = { y: p.y, text: p.text };
    } else line.text += (p.moved && !/\s$/.test(line.text) && !/^\s/.test(p.text) && p.x - line.end > p.size * 0.12 ? ' ' : '') + p.text;
    line.end = p.end;
  }
  if (line) lines.push(line.text);
  return lines;
}

function pdfText(buf) {
  const objects = readObjects(buf);
  const get = (n) => objects.get(Number(n));
  /** The value of a key: a dictionary written in place, or the one it points to. */
  const sub = (dict, key) => {
    const at = dict.search(new RegExp(`/${key}(?![A-Za-z])`));
    if (at < 0) return '';
    const rest = dict.slice(at + key.length + 1).trimStart();
    const ref = /^(\d+)\s+\d+\s+R/.exec(rest);
    if (ref) return get(ref[1])?.dict || '';
    if (!rest.startsWith('<<')) return rest;
    let depth = 0;
    for (const m of rest.matchAll(/<<|>>/g)) { depth += m[0] === '<<' ? 1 : -1; if (!depth) return rest.slice(0, m.index + 2); }
    return rest;
  };
  const refs = (text) => [...text.matchAll(/\/([^\s/<>[\]()]+)\s+(\d+)\s+\d+\s+R/g)].map(m => [`/${m[1]}`, m[2]]);
  const fontCache = new Map();
  const fontsOf = (resources) => new Map(refs(sub(resources, 'Font')).map(([name, n]) => {
    if (!fontCache.has(n)) {
      const dict = get(n)?.dict || '';
      const uni = /\/ToUnicode\s+(\d+)\s+\d+\s+R/.exec(dict);
      const cmap = uni ? readCmap(get(uni[1])?.stream() || '') : null;
      const below = /\/DescendantFonts\s*\[?\s*(\d+)\s+\d+\s+R/.exec(dict);
      let child = below ? get(below[1])?.dict || '' : '';
      if (/^\s*\[/.test(child)) child = get(/(\d+)\s+\d+\s+R/.exec(child)?.[1])?.dict || '';
      const far = (d, key) => d.replace(new RegExp(`/${key}\\s+(\\d+)\\s+\\d+\\s+R`), (_m, k) => `/${key} ${get(k)?.dict || ''}`); // the list may be an object of its own
      fontCache.set(n, { ...readWidths(far(dict, 'Widths'), far(child, 'W')), wide: /\/Type0\b/.test(dict), cmap: cmap?.map.size ? cmap : null });
    }
    return [name, fontCache.get(n)];
  }));
  const formsOf = (resources) => {
    const byName = new Map(refs(sub(resources, 'XObject')));
    return (name, run) => {
      const o = get(byName.get(name));
      if (!o || !/\/Subtype\s*\/Form/.test(o.dict)) return;
      const inner = sub(o.dict, 'Resources') || resources;
      run(o.stream(), fontsOf(inner), formsOf(inner));
    };
  };
  const inherited = (dict, key) => {
    for (let i = 0, d = dict; d && i < 8; i++) { const v = sub(d, key); if (v) return v; d = sub(d, 'Parent'); }
    return '';
  };
  // The page tree gives the reading order; the file may store pages in any order.
  const order = [];
  const walk = (n, depth) => {
    const d = get(n)?.dict || '';
    if (/\/Type\s*\/Pages\b/.test(d) && depth < 12) for (const k of (/\/Kids\s*\[([^\]]*)\]/.exec(d)?.[1] || '').matchAll(/(\d+)\s+\d+\s+R/g)) walk(k[1], depth + 1);
    else if (/\/Type\s*\/Page\b/.test(d)) order.push(d);
  };
  for (const o of objects.values()) if (/\/Type\s*\/Catalog\b/.test(o.dict)) { const root = /\/Pages\s+(\d+)\s+\d+\s+R/.exec(o.dict); if (root) walk(root[1], 0); if (order.length) break; }
  const pages = order.length ? order : [...objects.values()].filter(o => /\/Type\s*\/Page\b/.test(o.dict)).map(o => o.dict);

  return pages.slice(0, MAX_PAGES).map(page => {
    const resources = inherited(page, 'Resources');
    const at = /\/Contents\s*(\[[^\]]*\]|\d+\s+\d+\s+R)/.exec(page)?.[1] || '';
    let ids = [...at.matchAll(/(\d+)\s+\d+\s+R/g)].map(m => m[1]);
    if (ids.length === 1 && /^\s*\[/.test(get(ids[0])?.dict || '')) ids = [...get(ids[0]).dict.matchAll(/(\d+)\s+\d+\s+R/g)].map(m => m[1]);
    const pieces = [];
    draw(ids.map(n => get(n)?.stream() || '').join('\n'), fontsOf(resources), formsOf(resources), pieces);
    return toLines(pieces).join('\n');
  }).join('\n').replace(/\u0000/g, '').replace(/[\uFB00-\uFB06]/g, c => c.normalize('NFKC')).replace(/[ \t\u00A0]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

module.exports = { pdfText };
