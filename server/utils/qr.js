'use strict';
/* ==========================================================================
   QR Code encoder (ISO/IEC 18004), dependency-free.

   Byte mode, error-correction level M, versions 1 to 10 (up to 213 bytes),
   which is ample for a certificate verification address. Used by the
   certificate PDF and the verification page. Structure follows the
   specification: finder, timing and alignment patterns, Reed-Solomon error
   correction over GF(256), format and version information, and the mask
   with the lowest penalty score.
   ========================================================================== */

/* ---- GF(256) arithmetic, primitive polynomial x^8+x^4+x^3+x^2+1 (0x11D) ---- */
const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
})();
const gfMul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

/** Generator polynomial of the given degree; coefficients high to low, leading 1. */
function rsGenerator(degree) {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], EXP[i]);
    }
    poly = next;
  }
  return poly;
}

function rsRemainder(data, degree) {
  const gen = rsGenerator(degree);
  const rem = new Array(degree).fill(0);
  for (const b of data) {
    const factor = b ^ rem.shift();
    rem.push(0);
    for (let j = 0; j < degree; j++) rem[j] ^= gfMul(gen[j + 1], factor);
  }
  return rem;
}

/* ---- Level M block structure: [ec codewords per block, [[blocks, data codewords], ...]] ---- */
const LEVEL_M = {
  1: [10, [[1, 16]]],
  2: [16, [[1, 28]]],
  3: [26, [[1, 44]]],
  4: [18, [[2, 32]]],
  5: [24, [[2, 43]]],
  6: [16, [[4, 27]]],
  7: [18, [[4, 31]]],
  8: [22, [[2, 38], [2, 39]]],
  9: [22, [[3, 36], [2, 37]]],
  10: [26, [[4, 43], [1, 44]]]
};
const ALIGNMENT = {
  1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30], 6: [6, 34],
  7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 50]
};
const dataCapacity = (v) => LEVEL_M[v][1].reduce((n, [blocks, words]) => n + blocks * words, 0);

/* ---- data codewords ---- */
function buildCodewords(bytes, version) {
  const capacityBits = dataCapacity(version) * 8;
  const bits = [];
  const put = (value, length) => { for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1); };
  put(0b0100, 4);                              // byte mode
  put(bytes.length, version <= 9 ? 8 : 16);    // character count
  for (const b of bytes) put(b, 8);
  put(0, Math.min(4, capacityBits - bits.length)); // terminator
  while (bits.length % 8) bits.push(0);
  const words = [];
  for (let i = 0; i < bits.length; i += 8) words.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  for (let pad = 0xec; words.length < capacityBits / 8; pad ^= 0xec ^ 0x11) words.push(pad);

  // Split into blocks, add error correction, interleave.
  const [ecLen, groups] = LEVEL_M[version];
  const blocks = [];
  let at = 0;
  for (const [count, len] of groups) {
    for (let i = 0; i < count; i++) {
      const data = words.slice(at, at + len);
      at += len;
      blocks.push({ data, ec: rsRemainder(data, ecLen) });
    }
  }
  const out = [];
  const maxData = Math.max(...blocks.map(b => b.data.length));
  for (let i = 0; i < maxData; i++) for (const b of blocks) if (i < b.data.length) out.push(b.data[i]);
  for (let i = 0; i < ecLen; i++) for (const b of blocks) out.push(b.ec[i]);
  return out;
}

/* ---- matrix ---- */
function emptyMatrix(size) {
  return {
    size,
    dark: Array.from({ length: size }, () => new Array(size).fill(false)),
    fixed: Array.from({ length: size }, () => new Array(size).fill(false))
  };
}
const setFixed = (m, row, col, isDark) => { m.dark[row][col] = isDark; m.fixed[row][col] = true; };

function drawFunctionPatterns(m, version) {
  const { size } = m;
  for (let i = 0; i < size; i++) {          // timing patterns
    setFixed(m, 6, i, i % 2 === 0);
    setFixed(m, i, 6, i % 2 === 0);
  }
  const finder = (cr, cc) => {              // finder + separator
    for (let dr = -4; dr <= 4; dr++) {
      for (let dc = -4; dc <= 4; dc++) {
        const r = cr + dr;
        const c = cc + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        const d = Math.max(Math.abs(dr), Math.abs(dc));
        setFixed(m, r, c, d !== 2 && d !== 4);
      }
    }
  };
  finder(3, 3);
  finder(3, size - 4);
  finder(size - 4, 3);

  const pos = ALIGNMENT[version];
  const last = pos.length - 1;
  for (let i = 0; i < pos.length; i++) {
    for (let j = 0; j < pos.length; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          setFixed(m, pos[i] + dr, pos[j] + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
        }
      }
    }
  }
  drawFormatBits(m, 0);                     // reserve; real bits are drawn after masking
  if (version >= 7) {
    let rem = version;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    const bits = (version << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const bit = ((bits >>> i) & 1) === 1;
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      setFixed(m, b, a, bit);
      setFixed(m, a, b, bit);
    }
  }
}

/** Format information: level M (00) and the mask, BCH(15,5), XOR 0x5412. */
function formatBits(mask) {
  const data = (0b00 << 3) | mask;
  let rem = data;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  return ((data << 10) | rem) ^ 0x5412;
}

function drawFormatBits(m, mask) {
  const { size } = m;
  const bits = formatBits(mask);
  const bit = (i) => ((bits >>> i) & 1) === 1;
  for (let i = 0; i <= 5; i++) setFixed(m, i, 8, bit(i));
  setFixed(m, 7, 8, bit(6));
  setFixed(m, 8, 8, bit(7));
  setFixed(m, 8, 7, bit(8));
  for (let i = 9; i < 15; i++) setFixed(m, 8, 14 - i, bit(i));
  for (let i = 0; i < 8; i++) setFixed(m, 8, size - 1 - i, bit(i));
  for (let i = 8; i < 15; i++) setFixed(m, size - 15 + i, 8, bit(i));
  setFixed(m, size - 8, 8, true);           // the dark module
}

function placeCodewords(m, codewords) {
  const { size } = m;
  let i = 0;
  const total = codewords.length * 8;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;              // skip the vertical timing column
    for (let vert = 0; vert < size; vert++) {
      for (let j = 0; j < 2; j++) {
        const col = right - j;
        const upward = ((right + 1) & 2) === 0;
        const row = upward ? size - 1 - vert : vert;
        if (m.fixed[row][col] || i >= total) continue;
        m.dark[row][col] = ((codewords[i >>> 3] >>> (7 - (i & 7))) & 1) === 1;
        i++;
      }
    }
  }
}

const MASKS = [
  (r, c) => (r + c) % 2 === 0,
  (r) => r % 2 === 0,
  (r, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
  (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0
];

function applyMask(m, mask) {
  const f = MASKS[mask];
  for (let r = 0; r < m.size; r++) {
    for (let c = 0; c < m.size; c++) if (!m.fixed[r][c] && f(r, c)) m.dark[r][c] = !m.dark[r][c];
  }
}

/** Penalty score (rules N1 to N4) used to choose the mask. */
function penalty(m) {
  const { size, dark } = m;
  let score = 0;
  const line = (get) => {
    let s = 0;
    for (let a = 0; a < size; a++) {
      let run = 1;
      for (let b = 1; b <= size; b++) {
        if (b < size && get(a, b) === get(a, b - 1)) { run++; continue; }
        if (run >= 5) s += 3 + (run - 5);
        run = 1;
      }
      for (let b = 0; b + 7 <= size; b++) {   // 1:1:3:1:1 finder-like pattern with 4 light on a side
        const p = [1, 0, 1, 1, 1, 0, 1].every((v, k) => get(a, b + k) === !!v);
        if (!p) continue;
        const before = b - 4 >= 0 && [0, 1, 2, 3].every(k => !get(a, b - 1 - k));
        const after = b + 11 <= size && [0, 1, 2, 3].every(k => !get(a, b + 7 + k));
        if (before || after) s += 40;
      }
    }
    return s;
  };
  score += line((r, c) => dark[r][c]);
  score += line((c, r) => dark[r][c]);
  for (let r = 0; r + 1 < size; r++) {
    for (let c = 0; c + 1 < size; c++) {
      const v = dark[r][c];
      if (dark[r][c + 1] === v && dark[r + 1][c] === v && dark[r + 1][c + 1] === v) score += 3;
    }
  }
  let darkCount = 0;
  for (const row of dark) for (const v of row) if (v) darkCount++;
  const pct = (darkCount * 100) / (size * size);
  score += Math.floor(Math.abs(pct - 50) / 5) * 10;
  return score;
}

/**
 * Encodes text and returns { version, size, modules } where modules[row][col]
 * is true for a dark module.
 */
function encode(text) {
  const bytes = [...Buffer.from(String(text), 'utf8')];
  let version = 0;
  for (let v = 1; v <= 10; v++) {
    if (4 + (v <= 9 ? 8 : 16) + bytes.length * 8 <= dataCapacity(v) * 8) { version = v; break; }
  }
  if (!version) throw new Error('Text is too long for a version 1-10 QR code.');
  const codewords = buildCodewords(bytes, version);
  const size = 17 + version * 4;

  let best = null;
  for (let mask = 0; mask < 8; mask++) {
    const m = emptyMatrix(size);
    drawFunctionPatterns(m, version);
    placeCodewords(m, codewords);
    applyMask(m, mask);
    drawFormatBits(m, mask);
    const p = penalty(m);
    if (!best || p < best.p) best = { p, m, mask };
  }
  return { version, size, mask: best.mask, modules: best.m.dark, fixed: best.m.fixed };
}

/** Standalone SVG for a QR code (4-module quiet zone). */
function toSvg(text, { dark = '#0b1f3a', light = '#ffffff', margin = 4, title = 'QR code' } = {}) {
  const { size, modules } = encode(text);
  const full = size + margin * 2;
  let d = '';
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!modules[r][c]) continue;
      let run = 1;
      while (c + run < size && modules[r][c + run]) run++;
      d += `M${c + margin} ${r + margin}h${run}v1h-${run}z`;
      c += run - 1;
    }
  }
  const esc = (s) => String(s).replace(/[<>&"]/g, ch => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[ch]));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${full} ${full}" shape-rendering="crispEdges" role="img" aria-label="${esc(title)}">`
    + `<rect width="${full}" height="${full}" fill="${light}"/><path fill="${dark}" d="${d}"/></svg>`;
}

module.exports = { encode, toSvg, formatBits, rsRemainder, LEVEL_M, ALIGNMENT, gfMul, EXP, LOG };
