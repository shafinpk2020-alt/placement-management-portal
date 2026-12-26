'use strict';
/* ==========================================================================
   MESKC Skill Academy — module study materials (PDF notes and video files)

   Staff upload a file to a module (routes/academyManage.js). Students enrolled
   in the course open it through a signed link that names the material, the
   viewer and an expiry, so a <video> element or a new tab can load it without
   the sign-in header, and a copied link stops working after a few hours.
   Access is checked again when the link is used (routes/academy.js).
   ========================================================================== */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const db = require('../db');
const { UPLOAD_DIR, JWT_SECRET } = require('../config');
const { contentMatchesExtension } = require('./fileType');

const MATERIALS_DIR = path.join(UPLOAD_DIR, 'academy_materials');
fs.mkdirSync(MATERIALS_DIR, { recursive: true });

const MAX_PDF_MB = Number(process.env.ACADEMY_MAX_PDF_MB || 25);
const MAX_VIDEO_MB = Number(process.env.ACADEMY_MAX_VIDEO_MB || 250);
const TYPES = {
  '.pdf': { kind: 'pdf', mime: 'application/pdf', maxMb: MAX_PDF_MB },
  '.mp4': { kind: 'video', mime: 'video/mp4', maxMb: MAX_VIDEO_MB },
  '.webm': { kind: 'video', mime: 'video/webm', maxMb: MAX_VIDEO_MB }
};
const DECLARED = new Set(['application/pdf', 'video/mp4', 'video/webm', 'application/octet-stream']);

/** A safe stored name: never the uploader's own file name. */
function storedName(courseId, ext) {
  return `c${courseId}-${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`;
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, MATERIALS_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, storedName(req.materialCourseId || 0, TYPES[ext] ? ext : '.bin'));
  }
});

const uploader = multer({
  storage,
  limits: { fileSize: MAX_VIDEO_MB * 1024 * 1024, files: 1, fields: 8 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!TYPES[ext] || !DECLARED.has(file.mimetype)) {
      return cb(new Error('Upload a PDF document (.pdf) or a video file (.mp4 or .webm).'));
    }
    cb(null, true);
  }
}).single('file');

/**
 * Receives one material file. The content must match its extension and a PDF
 * must fit its own (smaller) limit; otherwise the file is deleted and the
 * request fails with a message the officer can act on.
 */
function receiveMaterial(req, res) {
  return new Promise((resolve) => {
    uploader(req, res, (err) => {
      if (err) {
        const msg = err.code === 'LIMIT_FILE_SIZE' ? `Files can be at most ${MAX_VIDEO_MB} MB.` : err.message;
        return resolve({ error: msg });
      }
      const f = req.file;
      if (!f) return resolve({ error: 'Choose a PDF or video file to upload.' });
      const ext = path.extname(f.filename).toLowerCase();
      const type = TYPES[ext];
      const drop = (error) => { fs.promises.unlink(f.path).catch(() => {}); resolve({ error }); };
      if (!type) return drop('Upload a PDF document (.pdf) or a video file (.mp4 or .webm).');
      if (f.size > type.maxMb * 1024 * 1024) return drop(`${type.kind === 'pdf' ? 'PDF files' : 'Videos'} can be at most ${type.maxMb} MB.`);
      if (!contentMatchesExtension(f.path, ext)) return drop(`That file is not a real ${type.kind === 'pdf' ? 'PDF document' : ext.slice(1).toUpperCase() + ' video'}.`);
      resolve({ file: f, kind: type.kind, mime: type.mime });
    });
  });
}

/** Writes a generated file (the seeded study notes) into the materials folder. */
function storeBuffer(courseId, ext, buffer) {
  const name = storedName(courseId, ext);
  fs.writeFileSync(path.join(MATERIALS_DIR, name), buffer);
  return name;
}

function removeFile(fileName) {
  if (!fileName) return;
  fs.promises.unlink(path.join(MATERIALS_DIR, path.basename(fileName))).catch(() => {});
}

/* ---------------------------------------------------------------- links */
const LINK_TTL_SECONDS = 6 * 3600;
const key = crypto.createHmac('sha256', JWT_SECRET).update('academy-material-link').digest();
const sign = (materialId, userId, exp) => crypto.createHmac('sha256', key).update(`${materialId}.${userId}.${exp}`).digest('base64url');

/** A link to the file for this viewer, valid for a few hours. */
function signedUrl(materialId, userId, { download = false } = {}) {
  const exp = Math.floor(Date.now() / 1000) + LINK_TTL_SECONDS;
  const q = new URLSearchParams({ u: String(userId), exp: String(exp), sig: sign(materialId, userId, exp) });
  if (download) q.set('download', '1');
  return `/api/academy/materials/${materialId}/file?${q}`;
}

/** The user id a link was issued to, or null when it is forged or expired. */
function verifyLink(materialId, query) {
  const userId = Number(query.u);
  const exp = Number(query.exp);
  const sig = String(query.sig || '');
  if (!Number.isInteger(userId) || userId <= 0 || !Number.isInteger(exp)) return null;
  if (exp < Math.floor(Date.now() / 1000)) return null;
  const want = Buffer.from(sign(materialId, userId, exp));
  const got = Buffer.from(sig);
  if (want.length !== got.length || !crypto.timingSafeEqual(want, got)) return null;
  return userId;
}

/* ---------------------------------------------------------------- rows */
function forModules(moduleIds, { publishedOnly = true } = {}) {
  if (!moduleIds.length) return [];
  return db.prepare(`
    SELECT * FROM course_materials
    WHERE module_id IN (${moduleIds.map(() => '?').join(',')}) ${publishedOnly ? "AND status = 'published'" : ''}
    ORDER BY sort_order, id
  `).all(...moduleIds);
}

/** What a viewer sees of a material; links only when they may open it. */
function present(m, viewerId, { links = true } = {}) {
  return {
    id: m.id, module_id: m.module_id, title: m.title, description: m.description, kind: m.kind,
    size_bytes: m.size_bytes, status: m.status, created_at: m.created_at,
    url: links ? signedUrl(m.id, viewerId) : null,
    download_url: links ? signedUrl(m.id, viewerId, { download: true }) : null,
    file_label: m.kind === 'pdf' ? 'PDF' : (path.extname(m.file_name).slice(1).toUpperCase() || 'Video')
  };
}

module.exports = {
  MATERIALS_DIR, MAX_PDF_MB, MAX_VIDEO_MB,
  receiveMaterial, storeBuffer, removeFile, signedUrl, verifyLink, forModules, present
};
