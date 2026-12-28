'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { pdfText } = require('./pdfText');

const MAX_XML = 12 * 1024 * 1024; // a document that unpacks to more than this is refused

function decodeXmlEntities(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
}

/**
 * Pure-Node ZIP reader using End of Central Directory (EOCD) so DOCX files
 * created with streaming data descriptors (bit 3) extract cleanly.
 */
function extractZipEntry(buf, targetName) {
  // Find EOCD signature 0x06054b50 from the end
  let eocdOffset = -1;
  const minOffset = Math.max(0, buf.length - 65557);
  for (let i = buf.length - 22; i >= minOffset; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) return null;

  const cdOffset = buf.readUInt32LE(eocdOffset + 16);
  const cdEntries = buf.readUInt16LE(eocdOffset + 10);
  let ptr = cdOffset;

  for (let idx = 0; idx < cdEntries && ptr + 46 <= buf.length; idx++) {
    if (buf.readUInt32LE(ptr) !== 0x02014b50) break;
    const method = buf.readUInt16LE(ptr + 10);
    const compSize = buf.readUInt32LE(ptr + 20);
    const nameLen = buf.readUInt16LE(ptr + 28);
    const extraLen = buf.readUInt16LE(ptr + 30);
    const commentLen = buf.readUInt16LE(ptr + 32);
    const localOffset = buf.readUInt32LE(ptr + 42);
    const fileName = buf.toString('utf8', ptr + 46, ptr + 46 + nameLen);

    if (fileName === targetName) {
      if (localOffset + 30 > buf.length || buf.readUInt32LE(localOffset) !== 0x04034b50) return null;
      const lNameLen = buf.readUInt16LE(localOffset + 26);
      const lExtraLen = buf.readUInt16LE(localOffset + 28);
      const dataStart = localOffset + 30 + lNameLen + lExtraLen;
      const slice = buf.subarray(dataStart, dataStart + compSize);
      if (method === 0) return slice;
      if (method === 8) return zlib.inflateRawSync(slice, { maxOutputLength: MAX_XML });
      return null;
    }
    ptr += 46 + nameLen + extraLen + commentLen;
  }
  return null;
}

function extractDocxText(filePath) {
  const buf = fs.readFileSync(filePath);
  const docXml = extractZipEntry(buf, 'word/document.xml');
  if (!docXml) return '';
  const xml = docXml.toString('utf8');
  const withBreaks = xml
    .replace(/<w:p\b(?:(?!<\/w:p>)[\s\S])*?(?:<w:numPr>|<w:pStyle w:val="List\w*"[^>]*>)/g, m => `${m}• `) // list items keep a bullet mark
    .replace(/<w:tab\b[^>]*\/>/g, ' ')
    .replace(/<w:br\b[^>]*\/>/g, '\n')
    .replace(/<\/w:p>/g, '\n')
    .replace(/<\/w:tr>/g, '\n')
    .replace(/<\/w:t>(?:<[^>]+>)*<w:t\b[^>]*>/g, '') // Word splits one word over several runs
    .replace(/<[^>]+>/g, ' ');
  return decodeXmlEntities(withBreaks)
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function decodePdfLiteral(raw) {
  let out = '';
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === '\\' && i + 1 < raw.length) {
      const next = raw[++i];
      if (next === 'n') out += '\n';
      else if (next === 'r') out += '\r';
      else if (next === 't') out += '\t';
      else if (next === 'b') out += '\b';
      else if (next === 'f') out += '\f';
      else if (/[0-7]/.test(next)) {
        let oct = next;
        if (i + 1 < raw.length && /[0-7]/.test(raw[i + 1])) oct += raw[++i];
        if (i + 1 < raw.length && /[0-7]/.test(raw[i + 1])) oct += raw[++i];
        out += String.fromCharCode(parseInt(oct, 8));
      } else {
        out += next;
      }
    } else {
      out += ch;
    }
  }
  return out;
}

function extractTextFromPdfStream(streamText) {
  const chunks = [];
  // Match parenthesized strings inside PDF content streams (handles escaped parens)
  const strRegex = /\((?:\\.|[^\\()])*\)/g;
  const btBlocks = streamText.match(/BT[\s\S]*?ET/g) || [streamText];
  for (const block of btBlocks) {
    const matches = block.match(strRegex);
    if (!matches) continue;
    const lineParts = [];
    for (const m of matches) {
      const inner = decodePdfLiteral(m.slice(1, -1));
      if (/[\x20-\x7E]/.test(inner)) {
        lineParts.push(inner);
      }
    }
    if (lineParts.length) chunks.push(lineParts.join(''));
  }
  return chunks.join('\n');
}

function extractPdfText(filePath) {
  const buf = fs.readFileSync(filePath);
  try {
    const text = pdfText(buf);
    if (text.length >= 40) return text;
  } catch { /* fall back to the simple reader below */ }
  const latin = buf.toString('latin1');
  const collected = [];

  // Scan stream ... endstream blocks
  let pos = 0;
  while (pos < latin.length) {
    const sIdx = latin.indexOf('stream', pos);
    if (sIdx === -1) break;
    let dataStart = sIdx + 6;
    if (latin[dataStart] === '\r' && latin[dataStart + 1] === '\n') dataStart += 2;
    else if (latin[dataStart] === '\n' || latin[dataStart] === '\r') dataStart += 1;

    const eIdx = latin.indexOf('endstream', dataStart);
    if (eIdx === -1) break;

    let dataEnd = eIdx;
    if (latin[dataEnd - 1] === '\n') dataEnd--;
    if (latin[dataEnd - 1] === '\r') dataEnd--;

    const headerLookback = latin.slice(Math.max(0, sIdx - 300), sIdx);
    const rawSlice = buf.subarray(dataStart, dataEnd);
    let streamStr = '';

    if (/FlateDecode/i.test(headerLookback)) {
      try {
        streamStr = zlib.inflateSync(rawSlice, { maxOutputLength: MAX_XML }).toString('latin1');
      } catch {
        try {
          streamStr = zlib.inflateRawSync(rawSlice, { maxOutputLength: MAX_XML }).toString('latin1');
        } catch {
          streamStr = '';
        }
      }
    } else if (!/\/Subtype\s*\/Image/i.test(headerLookback)) {
      streamStr = rawSlice.toString('latin1');
    }

    if (streamStr && (streamStr.includes('Tj') || streamStr.includes('TJ') || streamStr.includes('BT'))) {
      const extracted = extractTextFromPdfStream(streamStr);
      if (extracted.trim()) collected.push(extracted);
    }
    pos = eIdx + 9;
  }

  let text = collected.join('\n').replace(/[^\x09\x0A\x0D\x20-\x7E]/g, ' ').replace(/[ \t]+/g, ' ').trim();

  // Fallback for uncompressed/minimal PDFs
  if (text.length < 40) {
    const direct = extractTextFromPdfStream(latin).replace(/[^\x09\x0A\x0D\x20-\x7E]/g, ' ').trim();
    if (direct.length > text.length) text = direct;
  }
  return text;
}

function extractLegacyDocText(filePath) {
  const buf = fs.readFileSync(filePath);
  const asciiRuns = buf.toString('latin1').match(/[A-Za-z0-9@.,:;()\/+\-#\s]{6,}/g) || [];
  return asciiRuns
    .map(s => s.replace(/\s+/g, ' ').trim())
    .filter(s => /[A-Za-z]{3,}/.test(s))
    .join('\n')
    .slice(0, 30000);
}

function extractResumeText(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return '';
  const ext = path.extname(filePath).toLowerCase();
  try {
    if (ext === '.txt') return fs.readFileSync(filePath, 'utf8').trim();
    if (ext === '.docx') return extractDocxText(filePath);
    if (ext === '.pdf') return extractPdfText(filePath);
    if (ext === '.doc') return extractLegacyDocText(filePath);
  } catch {
    return '';
  }
  return '';
}

/** Things in the file itself that can stop an ATS from reading it. */
function layoutWarnings(filePath) {
  const ext = path.extname(filePath || '').toLowerCase();
  const out = [];
  try {
    if (ext === '.docx') {
      const buf = fs.readFileSync(filePath);
      const xml = String(extractZipEntry(buf, 'word/document.xml') || '');
      if (/<w:tbl[ >]/.test(xml)) out.push('The file uses a table. Some systems read table cells in the wrong order.');
      if (/<w:txbxContent/.test(xml)) out.push('The file uses text boxes. Many systems skip the text inside them.');
      const header = ['word/header1.xml', 'word/header2.xml', 'word/header3.xml'].map(n => String(extractZipEntry(buf, n) || '').replace(/<[^>]+>/g, ' ')).join(' ');
      if (/@|\d{10}/.test(header)) out.push('Your contact details are in the page header. Many systems skip headers, so move them into the page.');
    }
    if (ext === '.doc') out.push('The file is in the old .doc format. Save it as PDF or .docx, which more systems can read.');
  } catch { /* no warning rather than a wrong one */ }
  return out;
}

function buildTextFromPortalProfile(user, student, resumeRecord, projects = []) {
  const parts = [];
  if (user?.name) parts.push(user.name);
  if (user?.email) parts.push(user.email);
  if (user?.phone) parts.push(user.phone);
  if (resumeRecord) {
    if (resumeRecord.headline) parts.push(`Headline: ${resumeRecord.headline}`);
    if (resumeRecord.summary) parts.push(`Summary: ${resumeRecord.summary}`);
    if (resumeRecord.linkedin) parts.push(resumeRecord.linkedin);
    if (resumeRecord.github) parts.push(resumeRecord.github);
    if (resumeRecord.portfolio) parts.push(resumeRecord.portfolio);
    if (resumeRecord.technical_skills) parts.push(`Technical Skills: ${resumeRecord.technical_skills}`);
    if (resumeRecord.soft_skills) parts.push(`Soft Skills: ${resumeRecord.soft_skills}`);
    if (resumeRecord.languages) parts.push(`Languages: ${resumeRecord.languages}`);
    for (const key of ['education_json', 'projects_json', 'experience_json', 'certifications_json', 'achievements_json']) {
      try {
        const arr = JSON.parse(resumeRecord[key] || '[]');
        if (Array.isArray(arr) && arr.length) {
          parts.push(arr.map(item => typeof item === 'string' ? item : Object.values(item || {}).join(' ')).join('\n'));
        }
      } catch { /* ignore */ }
    }
  }
  if (student) {
    if (student.department || student.programme) {
      parts.push(`Education: ${student.programme || ''} ${student.department || ''} CGPA ${student.cgpa || ''}`);
    }
    if (student.skills) parts.push(`Skills: ${student.skills}`);
    if (student.certifications) parts.push(`Certifications: ${student.certifications}`);
    if (student.about) parts.push(`About: ${student.about}`);
    if (student.github) parts.push(student.github);
    if (student.linkedin) parts.push(student.linkedin);
  }
  if (projects.length) {
    parts.push('Projects:\n' + projects.map(p => `${p.title} - ${p.description} (${p.technologies || ''})`).join('\n'));
  }
  return parts.join('\n').trim();
}

module.exports = {
  extractResumeText,
  layoutWarnings,
  buildTextFromPortalProfile
};
