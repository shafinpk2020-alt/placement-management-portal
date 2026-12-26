'use strict';
/**
 * Draws an illustrated placeholder portrait for each demo student (ids 4-50).
 * They are drawings, not photos of real people. Needs Google Chrome or Edge.
 * Writes images/<user id>.jpg:  node scripts/demo-student-photos/draw.js
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');
const { execFileSync } = require('child_process');

const BACK = [['#dbeafe', '#93c5fd'], ['#e0e7ff', '#a5b4fc'], ['#ccfbf1', '#5eead4'], ['#fef3c7', '#fcd34d'], ['#ffe4e6', '#fda4af'], ['#ede9fe', '#c4b5fd'], ['#dcfce7', '#86efac'], ['#e2e8f0', '#94a3b8']];
const SKIN = [['#e8b98f', '#d69f72'], ['#d9a273', '#c28857'], ['#c68c5c', '#ad7446'], ['#a9714a', '#905b37'], ['#8d5b3a', '#75482c']];
const HAIR = ['#1c1917', '#292018', '#3b2a20', '#17171f'];
const TOP = ['#1d4ed8', '#0f766e', '#be123c', '#4338ca', '#334155', '#b45309', '#15803d', '#7e22ce', '#0e7490'];

// back: drawn behind the head. front: drawn over the forehead.
const STYLES = [
  { front: 'M166 214C158 128 206 92 260 92C318 92 356 130 346 214C340 190 334 176 322 166C290 176 220 172 192 164C178 176 172 194 166 214Z' },
  { front: 'M164 220C150 130 200 86 266 88C326 92 358 136 346 218C340 194 332 180 318 172C270 172 226 156 208 138C204 160 180 182 164 220Z' },
  { front: 'M164 214C140 196 142 160 164 150C160 118 194 100 214 108C230 82 276 80 292 102C322 92 350 116 346 146C372 162 368 200 348 214C346 192 336 178 322 172C304 184 288 168 270 176C250 186 236 168 218 176C204 184 192 170 182 180C172 188 168 200 164 214Z' },
  { back: 'M150 210C140 110 200 78 256 78C316 78 372 112 362 212C360 252 370 286 352 306C320 318 190 318 160 306C142 286 152 250 150 210Z', front: 'M166 220C160 140 204 106 258 106C312 106 352 140 346 220C338 190 312 160 268 142C246 168 196 180 166 220Z' },
  { front: 'M166 210C156 150 176 116 206 108C216 78 306 74 320 112C346 124 354 160 346 210C340 186 334 170 326 158C290 150 222 150 186 158C176 170 170 188 166 210Z' },
  { back: 'M152 214C140 112 200 80 256 80C312 80 372 112 360 214C358 238 362 256 350 270L162 270C150 256 154 238 152 214Z', front: 'M168 206C164 142 206 108 256 108C306 108 348 142 344 206C340 188 334 178 326 172C280 178 232 178 186 172C178 178 172 190 168 206Z' }
];

function portrait(n) {
  // Different steps for each part, so no two of the 47 share the same mix.
  const [b1, b2] = BACK[n % 8], [s1, s2] = SKIN[(n * 2 + Math.floor(n / 8)) % 5];
  const hair = HAIR[(n + Math.floor(n / 6)) % 4], top = TOP[(n * 4) % 9], style = STYLES[(n * 5 + Math.floor(n / 12)) % 6];
  const wear = (n + Math.floor(n / 4)) % 4, glasses = n % 7 === 2 || n % 7 === 5;
  const smile = ['M226 278Q256 304 286 278', 'M228 280Q256 298 284 280', 'M224 276Q256 316 288 276Z'][n % 3];
  const collar = [
    `<path d="M206 356L256 402L230 430L186 368Z" fill="#fff"/><path d="M306 356L256 402L282 430L326 368Z" fill="#fff"/>`,
    `<path d="M200 362Q256 424 312 362" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="12"/>`,
    `<path d="M192 358Q256 440 320 358L340 376Q256 476 172 376Z" fill="#000" fill-opacity=".18"/><path d="M232 424V476M280 424V476" stroke="#fff" stroke-width="7" stroke-linecap="round"/>`,
    `<path d="M208 354L250 396V512H262V396L304 354L318 366L272 414V512H240V414L194 366Z" fill="#fff" fill-opacity=".8"/>`
  ][wear];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${b1}"/><stop offset="1" stop-color="${b2}"/></linearGradient></defs>
<rect width="512" height="512" fill="url(#g)"/><circle cx="${n % 2 ? 400 : 112}" cy="120" r="150" fill="#fff" fill-opacity=".22"/>
${style.back ? `<path d="${style.back}" fill="${hair}"/>` : ''}
<path d="M60 512C64 420 130 384 206 362H306C382 384 448 420 452 512Z" fill="${top}"/>
<path d="M216 290H296V360Q256 412 216 360Z" fill="${s2}"/>${collar}
<ellipse cx="168" cy="226" rx="16" ry="24" fill="${s2}"/><ellipse cx="344" cy="226" rx="16" ry="24" fill="${s2}"/>
<path d="M170 196C170 134 208 112 256 112C304 112 342 134 342 196C342 274 306 328 256 328C206 328 170 274 170 196Z" fill="${s1}"/>
<path d="M204 194Q220 184 236 193M276 193Q292 184 308 194" fill="none" stroke="${hair}" stroke-width="7" stroke-linecap="round"/>
<circle cx="221" cy="219" r="8" fill="#1c1917"/><circle cx="291" cy="219" r="8" fill="#1c1917"/><circle cx="224" cy="216" r="2.5" fill="#fff"/><circle cx="294" cy="216" r="2.5" fill="#fff"/>
<path d="M256 226Q248 250 258 254" fill="none" stroke="${s2}" stroke-width="6" stroke-linecap="round"/>
<path d="${smile}" fill="${n % 3 === 2 ? '#fff' : 'none'}" stroke="#7c2d2d" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
<path d="${style.front}" fill="${hair}"/>
${glasses ? '<g fill="#fff" fill-opacity=".18" stroke="#1e293b" stroke-width="6"><rect x="190" y="198" width="58" height="44" rx="18"/><rect x="264" y="198" width="58" height="44" rx="18"/><path d="M248 216Q256 210 264 216M190 214L172 210M322 214L340 210" fill="none"/></g>' : ''}
</svg>`;
}

const ids = Array.from({ length: 47 }, (_, i) => i + 4);
const browser = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(fs.existsSync);
if (!browser) throw new Error('Google Chrome or Edge is needed to draw the portraits.');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'portraits-'));
const page = path.join(tmp, 'page.html');
// The browser turns every drawing into a JPG and leaves the results in the page.
fs.writeFileSync(page, `<!doctype html><meta charset="utf-8"><body><script>
const list = ${JSON.stringify(ids.map((id, n) => [id, `data:image/svg+xml;base64,${Buffer.from(portrait(n)).toString('base64')}`]))};
for (const [id, src] of list) { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = c.height = 512;
  c.getContext('2d').drawImage(i, 0, 0); const p = document.createElement('p'); p.textContent = id + '|' + c.toDataURL('image/jpeg', 0.9); document.body.append(p); }; i.src = src; }
</script>`);
const html = execFileSync(browser, ['--headless=new', '--disable-gpu', `--user-data-dir=${path.join(tmp, 'profile')}`, '--virtual-time-budget=8000', '--dump-dom', pathToFileURL(page).href],
  { maxBuffer: 64 * 1024 * 1024, timeout: 60000, stdio: ['ignore', 'pipe', 'ignore'] }).toString();
const out = path.join(__dirname, 'images');
fs.mkdirSync(out, { recursive: true });
const found = [...html.matchAll(/<p>(\d+)\|data:image\/jpeg;base64,([^<]+)<\/p>/g)];
for (const [, id, data] of found) fs.writeFileSync(path.join(out, `${id}.jpg`), Buffer.from(data, 'base64'));
console.log(`${found.length} of ${ids.length} portraits drawn`);
if (found.length !== ids.length) process.exitCode = 1;
