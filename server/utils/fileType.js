'use strict';
/**
 * Checks that an uploaded file's content matches its extension, by looking at
 * the first bytes ("magic numbers"). The extension and the browser's declared
 * type are both chosen by the uploader; the content is what a recruiter or
 * officer will actually open (BUG-011).
 */
const fs = require('fs');
const path = require('path');

const startsWith = (buf, bytes, at = 0) => bytes.every((b, i) => buf[at + i] === b);
const ascii = (s) => [...s].map(c => c.charCodeAt(0));

const CHECKS = {
  // PDF readers accept the header anywhere in the first 1 KB.
  '.pdf': (buf) => buf.subarray(0, 1024).includes(Buffer.from('%PDF-')),
  // Word 97-2003: an OLE compound file.
  '.doc': (buf) => startsWith(buf, [0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1]),
  // Word 2007+: a ZIP archive with a word/ folder inside.
  '.docx': (buf, full) => startsWith(buf, [0x50, 0x4B, 0x03, 0x04]) && full().includes(Buffer.from('word/')),
  // PowerPoint 2007+: the same, with a ppt/ folder.
  '.pptx': (buf, full) => startsWith(buf, [0x50, 0x4B, 0x03, 0x04]) && full().includes(Buffer.from('ppt/')),
  '.png': (buf) => startsWith(buf, [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]),
  '.jpg': (buf) => startsWith(buf, [0xFF, 0xD8, 0xFF]),
  '.jpeg': (buf) => startsWith(buf, [0xFF, 0xD8, 0xFF]),
  '.gif': (buf) => startsWith(buf, ascii('GIF87a')) || startsWith(buf, ascii('GIF89a')),
  '.webp': (buf) => startsWith(buf, ascii('RIFF')) && startsWith(buf, ascii('WEBP'), 8),
  // MP4 (ISO base media): a box whose type is "ftyp" starts the file.
  '.mp4': (buf) => startsWith(buf, ascii('ftyp'), 4),
  // WebM: an EBML header.
  '.webm': (buf) => startsWith(buf, [0x1A, 0x45, 0xDF, 0xA3]),
  // Plain text: no NUL bytes.
  '.txt': (buf) => !buf.subarray(0, 8192).includes(0)
};

/** True when the file at filePath really is the kind its extension says. */
function contentMatchesExtension(filePath, ext = path.extname(filePath)) {
  const check = CHECKS[String(ext).toLowerCase()];
  if (!check) return false;
  let fd;
  try {
    fd = fs.openSync(filePath, 'r');
    const head = Buffer.alloc(8192);
    const n = fs.readSync(fd, head, 0, head.length, 0);
    const buf = head.subarray(0, n);
    if (!n) return false;
    return !!check(buf, () => fs.readFileSync(filePath));
  } catch (_) {
    return false;
  } finally {
    if (fd !== undefined) try { fs.closeSync(fd); } catch (_) { /* already closed */ }
  }
}

module.exports = { contentMatchesExtension };
