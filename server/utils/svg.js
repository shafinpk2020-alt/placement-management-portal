'use strict';
/**
 * Company logos may be SVG, and an SVG is a document that can carry scripts,
 * links and references to other files. cleanSvg() never passes the upload on.
 * It reads the file tag by tag and writes a new one holding only drawing
 * elements and attributes it knows:
 *
 *   - anything that could run or load something gets the file refused
 *   - harmless extras that drawing programs add (comments, editor notes) are dropped
 *
 * Returns { svg, width, height } or throws an Error whose message can be shown.
 */
const MAX_TAGS = 20000;
const MAX_DEPTH = 60;
const DRAW_SIDE = 512;

const ELEMENTS = new Set([
  'svg', 'g', 'defs', 'title', 'desc', 'symbol', 'use', 'path', 'rect', 'circle', 'ellipse', 'line',
  'polyline', 'polygon', 'text', 'tspan', 'textPath', 'linearGradient', 'radialGradient', 'stop',
  'clipPath', 'mask', 'pattern', 'marker', 'style', 'filter', 'feBlend', 'feColorMatrix',
  'feComponentTransfer', 'feComposite', 'feConvolveMatrix', 'feDiffuseLighting', 'feDistantLight',
  'feDropShadow', 'feFlood', 'feFuncA', 'feFuncB', 'feFuncG', 'feFuncR', 'feGaussianBlur', 'feMerge',
  'feMergeNode', 'feMorphology', 'feOffset', 'fePointLight', 'feSpecularLighting', 'feSpotLight',
  'feTile', 'feTurbulence'
]);
const DROPPED = new Set(['metadata']);
const ATTRIBUTE = /([^\s=<>"'/]{1,100})\s*=\s*(?:"([^"<]*)"|'([^'<]*)')(?:\s+|$)/y;
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

class SvgError extends Error {}
const refuse = (why) => { throw new SvgError(why); };
const UNSAFE = 'This SVG contains scripts, links or outside content, so it cannot be used. Export a plain SVG, or upload a PNG.';

function decode(text) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|\w+);?/gi, (_all, ref) => {
    if (ref[0] !== '#') {
      if (!Object.hasOwn(NAMED, ref)) refuse(UNSAFE);
      return NAMED[ref];
    }
    const code = /^#x/i.test(ref) ? parseInt(ref.slice(2), 16) : parseInt(ref.slice(1), 10);
    if (!(code > 0 && code <= 0x10FFFF)) refuse('This SVG is damaged.');
    return String.fromCodePoint(code);
  });
}
const encode = (text) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** Where the tag that starts at `i` closes. A ">" inside quotes does not count. */
function tagEnd(text, i) {
  for (let quote = ''; i < text.length; i += 1) {
    const c = text[i];
    if (quote) { if (c === quote) quote = ''; } else if (c === '>') return i;
    else if (c === '<') return -1;
    else if (c === '"' || c === "'") quote = c;
  }
  return -1;
}

/** CSS, in a <style> block or in any attribute a browser reads as CSS. */
function checkCss(text) {
  // Checked with and without comments: either form could hide something.
  const parts = text.split('/*');
  const plain = parts[0] + parts.slice(1).map(p => { const i = p.indexOf('*/'); return i < 0 ? p : p.slice(i + 2); }).join('');
  for (const css of parts.length > 1 ? [text, plain] : [text]) {
    // A backslash can spell out a blocked word, and no logo needs one.
    if (/\\|@import|@font-face|image-set|expression\s*\(|behaviou?r\s*:|-moz-binding|(^|[^-\w])(src|image|cross-fade)\s*\(/i.test(css)) refuse(UNSAFE);
    if (/script\s*:|data\s*:/i.test(css)) refuse(UNSAFE);
    for (const [, target] of css.matchAll(/url\s*\(\s*["']?\s*([^"')]*)/gi)) {
      if (!target.startsWith('#')) refuse(UNSAFE);
    }
  }
}

function readAttributes(source) {
  const out = new Map();
  const text = source.trim();
  ATTRIBUTE.lastIndex = 0;
  while (ATTRIBUTE.lastIndex < text.length) {
    const m = ATTRIBUTE.exec(text);
    if (!m || out.size > 200) refuse('This SVG is damaged.');
    const name = m[1];
    const value = decode(m[2] ?? m[3] ?? '');
    if (out.has(name)) refuse('This SVG is damaged.');
    if (/^on/i.test(name)) refuse(UNSAFE);
    if (name === 'href' || name === 'xlink:href') {
      if (!/^#[^\s]+$/.test(value.trim())) refuse(UNSAFE);
      out.set('href', value.trim());
      continue;
    }
    if (name.includes(':') || name === 'xmlns' || !/^[A-Za-z][\w-]*$/.test(name)) continue;   // editor notes and namespaces
    checkCss(value);
    out.set(name, value);
  }
  return out;
}

const length = (v) => {
  const m = /^(\d+(?:\.\d*)?|\.\d+)(px|pt|mm|cm|in|pc)?$/i.exec((v || '').trim().slice(0, 40));
  return m ? Number(m[1]) : null;
};

function drawingSize(attrs) {
  const box = (attrs.get('viewBox') || '').trim().split(/[\s,]+/).map(Number);
  if (box.length === 4 && box.every(Number.isFinite) && box[2] > 0 && box[3] > 0) return { box, w: box[2], h: box[3] };
  const w = length(attrs.get('width'));
  const h = length(attrs.get('height'));
  if (w > 0 && h > 0) return { box: [0, 0, w, h], w, h };
  return refuse('This SVG does not state its size. Export it again with a view box, or upload a PNG.');
}

function cleanSvg(buffer) {
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(buffer); } catch { refuse('This SVG is damaged.'); }
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(text)) refuse('This SVG is damaged.');
  text = text.replace(/^\uFEFF?\s*(<\?xml\s[^?]*\?>)?/, '');

  const out = [];
  const open = [];          // { name, keep }
  let size = null;
  let tags = 0;
  let at = 0;
  const keeping = () => !open.length || open[open.length - 1].keep;

  const addText = (raw, literal) => {
    if (!open.length) { if (raw.trim()) refuse('That file is not an SVG image.'); return; }
    if (!keeping()) return;
    const value = literal ? raw : decode(raw);
    if (open[open.length - 1].name === 'style') checkCss(value);
    out.push(encode(value));
  };

  while (at < text.length) {
    const lt = text.indexOf('<', at);
    if (lt < 0) { addText(text.slice(at)); break; }
    if (lt > at) addText(text.slice(at, lt));

    if (text.startsWith('<!--', lt)) {
      const end = text.indexOf('-->', lt + 4);
      if (end < 0) refuse('This SVG is damaged.');
      at = end + 3;
      continue;
    }
    if (text.startsWith('<![CDATA[', lt)) {
      const end = text.indexOf(']]>', lt);
      if (end < 0) refuse('This SVG is damaged.');
      addText(text.slice(lt + 9, end), true);
      at = end + 3;
      continue;
    }
    if (/^<!doctype/i.test(text.slice(lt, lt + 9))) {
      const end = text.indexOf('>', lt);
      // Square brackets hold entity definitions, which can pull in other files.
      if (end < 0 || open.length || size || text.slice(lt, end).includes('[')) refuse(UNSAFE);
      at = end + 1;
      continue;
    }

    if (/[!?]/.test(text[lt + 1] || '')) refuse(UNSAFE);
    const end = tagEnd(text, lt + 1);
    const m = end > 0 && /^(\/?)([A-Za-z_][\w.:-]*)/.exec(text.slice(lt + 1, end));
    if (!m) refuse('This SVG is damaged.');
    at = end + 1;
    const [start, closing, name] = m;
    const selfClosing = !closing && text[end - 1] === '/';
    const inside = text.slice(lt + 1 + start.length, selfClosing ? end - 1 : end);
    if (inside && !/^\s/.test(inside)) refuse('This SVG is damaged.');

    if (closing) {
      const last = open.pop();
      if (!last || last.name !== name || inside.trim()) refuse('This SVG is damaged.');
      if (last.keep) out.push(`</${name}>`);
      continue;
    }
    if (++tags > MAX_TAGS || open.length > MAX_DEPTH) refuse('This SVG is too complex. Upload a PNG instead.');
    if (!open.length && (name !== 'svg' || size)) refuse('That file is not an SVG image.');

    // A prefix can stand for any kind of document, so prefixed tags never pass.
    const local = name.split(':').pop().toLowerCase();
    if (['script', 'foreignobject', 'iframe', 'object', 'embed', 'handler', 'listener'].includes(local)) refuse(UNSAFE);
    const keep = keeping() && !name.includes(':') && !DROPPED.has(name);
    if (keep && !ELEMENTS.has(name)) {
      refuse(local === 'image' ? 'This SVG has a picture inside it. Upload the logo as a PNG instead.' : UNSAFE);
    }
    const attrs = readAttributes(inside);

    if (keep) {
      if (!open.length) {
        size = drawingSize(attrs);
        // State a generous size, so even a tiny icon is drawn sharply.
        const k = DRAW_SIDE / Math.max(size.w, size.h);
        attrs.set('viewBox', size.box.join(' '));
        attrs.set('width', String(Math.max(1, Math.round(size.w * k))));
        attrs.set('height', String(Math.max(1, Math.round(size.h * k))));
        attrs.delete('style');
      }
      const list = [...attrs].map(([k, v]) => ` ${k}="${encode(v)}"`).join('');
      out.push(`<${name}${open.length ? '' : ' xmlns="http://www.w3.org/2000/svg"'}${list}${selfClosing ? '/' : ''}>`);
    }
    if (!selfClosing) open.push({ name, keep });
  }
  if (open.length || !size) refuse('That file is not an SVG image.');
  return { svg: Buffer.from(out.join(''), 'utf8'), width: size.w, height: size.h };
}

module.exports = { cleanSvg, SvgError };
