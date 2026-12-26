'use strict';
/**
 * ATS-friendly resume builder — MESKC Placement Portal
 * ---------------------------------------------------
 * NEVER run this against your real database. Start a throwaway copy as
 * described at the top of offers-reminders.test.js, then (PowerShell):
 *
 *   $env:QA_BASE_URL="http://localhost:4100"; node --test qa/resume.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('node:zlib');
const ATS = require('../public/js/shared/resume_ats.js');

const BASE = (process.env.QA_BASE_URL || '').replace(/\/$/, '');
if (!BASE || /:4000$/.test(BASE)) throw new Error('Set QA_BASE_URL to a throwaway copy, not the real portal.');
const PW = 'meskc@2026';
let stu; let rec;
async function call(tok, method, url, body) {
  const r = await fetch(`${BASE}/api${url}`, {
    method, headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body)
  });
  const buf = Buffer.from(await r.arrayBuffer());
  let json = null; try { json = JSON.parse(buf); } catch { /* a file */ }
  return { status: r.status, buf, json, type: r.headers.get('content-type') || '', name: r.headers.get('content-disposition') || '' };
}
const login = async (email) => (await call('', 'POST', '/auth/login', { email, password: PW })).json.token;
const pages = (buf) => (buf.toString('latin1').match(/\/Type \/Page /g) || []).length;
const drawn = (buf) => [...buf.toString('latin1').matchAll(/1 0 0 1 ([\d.-]+) ([\d.-]+) Tm\n\(((?:\\.|[^\\()])*)\) Tj/g)]
  .map(m => ({ x: +m[1], y: +m[2], s: m[3].replace(/\\(.)/g, '$1') }));

const full = {
  template: 'classic', full_name: 'José Anjali (QA)', email: 'qa.student@example.com', phone: '+91 98765 43210', location: 'Mannarkkad, Kerala',
  headline: 'Junior Web Developer',
  summary: 'Final year B.Sc Computer Science student who has built two web applications with Node.js and SQL. Comfortable with testing, documentation and team work. Looking for a junior web developer role in Kerala.',
  linkedin: 'https://www.linkedin.com/in/qa-student/', github: 'https://github.com/qa-student', portfolio: '',
  education: [{ degree: 'B.Sc Computer Science', institution: 'M.E.S Kalladi College', period: '2023 – 2026', score: '8.4 CGPA' }, { degree: 'Higher Secondary (Class XII)', institution: 'GHSS Mannarkkad', period: '2023', score: '88%' }],
  technical_skills: 'JavaScript, Node.js, SQL, HTML5, CSS3, Git', soft_skills: 'Communication, Teamwork', languages: 'English, Malayalam',
  experience: [{ role: 'Web Development Intern', company: 'Prodev Info Solutions', period: 'May 2025 – Jul 2025', description: '- Built 6 REST endpoints for the billing module\n• Tested 40 screens and reported 12 bugs\n\nDocumented the setup steps for new interns' }],
  projects: [{ title: 'Campus Library App', tech: 'Node.js, SQLite', link: 'https://github.com/qa-student/library', description: 'Designed a book search used by 60 classmates\nReduced issue time from 5 minutes to 1 by adding barcode entry, a saved list of recent borrowers and a clear confirmation page' }],
  certifications: [{ name: 'Python for Everybody', issuer: 'Coursera', year: '2025' }],
  achievements: [{ title: '1st Prize, District Hackathon', detail: 'attendance app, 30 teams' }]
};

test.before(async () => { stu = await login('student1@meskc.ac.in'); rec = await login('hr@prodevinfo.com'); });

test('PDF: standard headings in order, real text, nothing of the portal in it', async () => {
  assert.equal((await call(stu, 'PUT', '/career/resume', full)).status, 200);
  const base = 'summary education skills experience projects certifications achievements'.split(' ');
  assert.ok(Object.keys(ATS.TEMPLATES).length >= 12);
  for (const template of Object.keys(ATS.TEMPLATES)) {
    const t = ATS.templateOf(template);
    assert.deepEqual([...t.order].sort(), [...base].sort(), `${template} shows every section once`);
    const r = await call(stu, 'GET', `/career/resume/pdf?template=${template}`);
    assert.equal(r.status, 200); assert.match(r.type, /application\/pdf/); assert.match(r.name, /-resume\.pdf"/);
    const lines = drawn(r.buf).map(d => d.s);
    const heads = t.order.map(k => (k === 'experience' ? 'Work Experience' : k[0].toUpperCase() + k.slice(1))).map(h => (t.caps ? h.toUpperCase() : h));
    assert.equal(pages(r.buf), 1);
    assert.equal(/BaseFont \/Times-Roman/.test(r.buf.toString('latin1')), Boolean(t.serif));
    assert.deepEqual(lines.filter(l => heads.includes(l)), heads);
    assert.equal(lines[0], 'José Anjali (QA)');
    assert.ok(!lines.some(l => /MESKC Placement/.test(l)), 'no portal footer');
    assert.ok(lines.some(l => l === '\x95 Tested 40 screens and reported 12 bugs'), 'one bullet per line, typed marks removed');
    assert.ok(lines.some(l => l.includes('May 2025 \x96 Jul 2025')));
    assert.ok(!/\/Subtype \/Image/.test(r.buf.toString('latin1')));
  }
});

test('PDF: long and odd input stays on the page', async () => {
  const { textWidth } = require('../server/utils/certificatePdf');
  const long = 'Implemented a very detailed reporting module for the college office '.repeat(6);
  const odd = { ...full, full_name: 'അഞ്ജലി Anjali 😀 \\ ) (', portfolio: `https://example.com/${'x'.repeat(220)}`, headline: 'Developer '.repeat(25),
    projects: Array.from({ length: 12 }, (_, i) => ({ title: `Project ${i} ${'Long title '.repeat(12)}`, tech: 'SQL', link: '', description: `${long}\n${long}` })),
    education: [null, 'text', {}, { degree: 'B.Com', institution: 5 }], experience: [{}], certifications: ['Plain text certificate', null], achievements: ['₹5000 prize'] };
  assert.equal((await call(stu, 'PUT', '/career/resume', odd)).status, 200);
  for (const template of Object.keys(ATS.TEMPLATES)) {
  const { serif } = ATS.templateOf(template);
  const r = await call(stu, 'GET', `/career/resume/pdf?template=${template}`);
  assert.equal(r.status, 200);
  assert.ok(pages(r.buf) > 1);
  const d = drawn(r.buf);
  assert.ok(d.every(t => t.x >= 40 && t.y >= 40 && t.y < 842), 'inside the top, bottom and left edges');
  const smallest = d.filter(t => t.x + textWidth(t.s, serif ? 'F4' : 'F1', 10) > 595 - 40);
  assert.deepEqual(smallest, [], 'nothing runs off the right edge');
  assert.ok(d.some(t => t.s.includes('Rs. 5000 prize')));
  assert.equal(d[0].s, 'Anjali \\ ) (');
  assert.ok(!d.some(t => /undefined|\[object/.test(t.s)));
  }
  const w = await call(stu, 'GET', '/career/resume/docx');
  assert.equal(w.status, 200);
});

test('Word file: valid parts, headings and bullets as styles, text escaped', async () => {
  await call(stu, 'PUT', '/career/resume', { ...full, headline: 'R&D <Engineer>' });
  const r = await call(stu, 'GET', '/career/resume/docx?template=modern');
  assert.equal(r.status, 200); assert.match(r.type, /wordprocessingml/); assert.match(r.name, /-resume\.docx"/);
  assert.equal(r.buf.toString('latin1', 0, 2), 'PK');
  const files = {};
  for (let p = 0; r.buf.readUInt32LE(p) === 0x04034b50;) {
    const size = r.buf.readUInt32LE(p + 18); const n = r.buf.readUInt16LE(p + 26);
    files[r.buf.toString('utf8', p + 30, p + 30 + n)] = zlib.inflateRawSync(r.buf.subarray(p + 30 + n, p + 30 + n + size)).toString('utf8');
    p += 30 + n + size;
  }
  const doc = files['word/document.xml'];
  assert.ok(doc.includes('R&amp;D &lt;Engineer&gt;'));
  assert.equal((doc.match(/"Heading1"/g) || []).length, 7);
  assert.equal((doc.match(/"ListBullet"/g) || []).length, 7);
  assert.ok(!Object.values(files).some(f => f.includes('${')), 'no unfilled values');
  assert.ok(!/<w:tbl|<w:drawing|<w:txbx/.test(doc));
});

test('Only students can use the resume endpoints; bad types are refused', async () => {
  for (const u of ['/career/resume', '/career/resume/pdf', '/career/resume/docx']) {
    assert.equal((await call(rec, 'GET', u)).status, 403, u);
    assert.equal((await call('', 'GET', u)).status, 401, u);
  }
  assert.equal((await call(stu, 'PUT', '/career/resume', { ...full, summary: { a: 1 } })).status, 400);
  const keep = await call(stu, 'PUT', '/career/resume', { ...full, template: 'nope' });
  assert.equal(keep.json.resume.template, 'classic');
  assert.equal((await call(stu, 'PUT', '/career/resume', { ...full, template: 'constructor' })).json.resume.template, 'classic');
  for (const template of Object.keys(ATS.TEMPLATES)) {
    await call(stu, 'PUT', '/career/resume', { ...full, template });
    const got = (await call(stu, 'GET', '/career/resume')).json;
    assert.equal(got.resume.template, template, 'the chosen template is remembered');
    assert.deepEqual(got.formats, ['pdf', 'docx']);
    assert.deepEqual(got.templates, Object.keys(ATS.TEMPLATES));
    assert.equal((await call(stu, 'GET', '/career/dashboard')).json.resume_status.template, template);
  }
});

test('Checks: a complete resume passes, an empty one names what is missing', () => {
  const failed = (r) => ATS.runChecks(r).filter(c => !c.ok).map(c => c.label);
  assert.deepEqual(failed({ ...full, full_name: 'Jose Anjali' }).filter(l => !/150 and 800/.test(l)), []);
  const empty = ATS.runChecks({});
  assert.equal(ATS.readiness(empty).label, 'Essentials missing');
  assert.ok(empty.filter(c => !c.ok && c.essential).length >= 5);
  assert.ok(failed({ ...full, summary: `I am ${'good '.repeat(25)}` }).some(l => /No “I”/.test(l)));
  assert.ok(failed({ ...full, full_name: 'അഞ്ജലി' }).includes('Only characters a PDF can read'));
  assert.ok(failed({ ...full, phone: '12345' }).includes('Phone number'));
});

test('Keywords: spellings match, lookalikes do not', () => {
  const m = ATS.matchKeywords(full, ['HTML', 'Node', 'Java', 'C', 'GitHub', 'React.js', 'react', 'SQL.']);
  assert.deepEqual(m.missing, ['Java', 'C', 'React.js']);
  assert.deepEqual(m.found, ['HTML', 'Node', 'GitHub', 'SQL']);
  assert.deepEqual(ATS.keywordsIn('We need JavaScript, Tally Prime and MS Excel.').sort(), ['Excel', 'JavaScript', 'Tally']);
});

test('Every heading colour is readable on white and on its band', () => {
  const lum = (rgb) => rgb.map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
  for (const [key, t] of Object.entries(ATS.TEMPLATES)) {
    const c = [1, 3, 5].map(i => parseInt(t.accent.slice(i, i + 2), 16) / 255);
    const band = c.map(v => 1 - (1 - v) * 0.11);
    assert.ok((lum(band) + 0.05) / (lum(c) + 0.05) >= 4.5, key);
  }
});
