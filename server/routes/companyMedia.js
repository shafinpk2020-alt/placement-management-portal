'use strict';
/**
 * Logo and cover image of a company. Part of /api/company.
 *
 *   GET    /api/company/:who/media               current images, and what is set up
 *   POST   /api/company/:who/logo  (or /cover)   upload or replace (field "image")
 *   DELETE /api/company/:who/logo  (or /cover)   remove
 *   GET    /api/company/:who/image-search        suggestions from the web (?kind=logo&q=name)
 *   POST   /api/company/:who/logo/from-web       use a suggestion somebody has checked
 *
 * :who is "me" for a recruiter, who can only ever reach their own company. The
 * placement cell gives a company's id. utils/companyImages.js keeps the files;
 * the companies table holds each image's address and id.
 */
const express = require('express');
const rateLimit = require('express-rate-limit');
const db = require('../db');
const { requireRole, requireApprovedRecruiter } = require('../middleware/auth');
const { companyImageUpload } = require('../middleware/upload');
const { inspectImage } = require('../utils/photos');
const { cleanSvg, SvgError } = require('../utils/svg');
const { logActivity } = require('../utils/activity');
const images = require('../utils/companyImages');
const { searchReady, findImages, readTicket, fetchImage } = require('../utils/imageSearch');

const router = express.Router();
const MAX_BYTES = 5 * 1024 * 1024;
const MIME = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', svg: 'image/svg+xml' };
const KINDS = {
  logo: { label: 'Logo', url: 'logo_url', id: 'logo_public_id', source: 'logo_source', transformation: 'c_limit,h_1200,w_1200' },
  cover: { label: 'Cover image', url: 'cover_url', id: 'cover_public_id', source: 'cover_source', transformation: 'c_limit,h_2400,w_2400' }
};
const bad = (message, status = 400) => Object.assign(new Error(message), { status });

/* ---------------------------------------------------------------- checks */
const perUser = (max, error) => rateLimit({
  windowMs: 10 * 60 * 1000, max, standardHeaders: true, legacyHeaders: false,
  keyGenerator: (req) => `user-${req.user.id}`, message: { error }
});
const changeLimiter = perUser(60, 'Too many image changes. Wait a few minutes and try again.');
const searchLimiter = perUser(25, 'Too many image searches. Wait a few minutes and try again.');

function findCompany(req, res, next) {
  const { who } = req.params;
  if (req.user.role === 'recruiter') {
    req.company = db.prepare('SELECT * FROM companies WHERE owner_id = ?').get(req.user.id);
    if (who !== 'me' && Number(who) !== req.company?.id) {
      return res.status(403).json({ error: 'You can only change your own company.' });
    }
  } else {
    req.company = /^\d+$/.test(who) ? db.prepare('SELECT * FROM companies WHERE id = ?').get(Number(who)) : null;
  }
  if (!req.company) return res.status(404).json({ error: 'No company profile was found.' });
  return next();
}

function findKind(req, res, next) {
  req.kind = Object.hasOwn(KINDS, req.params.kind) ? req.params.kind : null;
  return req.kind ? next() : res.status(404).json({ error: 'That endpoint does not exist.' });
}

const who = [requireRole('recruiter', 'admin'), findCompany];

/** Confirms what the file is from its contents. Returns what to store. */
function checkImage(buffer, kind) {
  const start = buffer.subarray(0, 1024).toString('latin1').replace(/^\xEF\xBB\xBF/, '').trimStart();
  let file;
  if (/^<(\?xml|svg|!--|!doctype\s+svg)/i.test(start)) {
    if (kind === 'cover') throw bad('Cover images must be JPG, PNG or WEBP.');
    if (!images.acceptsSvg()) throw bad('Logos must be JPG, PNG or WEBP.');
    if (buffer.length > 1024 * 1024) throw bad('That SVG is larger than 1 MB. Upload a PNG instead.');
    try {
      const { svg, width, height } = cleanSvg(buffer);
      file = { data: svg, ext: 'svg', width, height };
    } catch (e) {
      throw e instanceof SvgError ? bad(e.message) : e;
    }
  } else {
    const info = inspectImage(buffer);
    if (!info) throw bad(`That file is not a valid JPG, PNG${kind === 'logo' && images.acceptsSvg() ? ', WEBP or SVG' : ' or WEBP'} image.`);
    file = { data: buffer, ...info };
  }

  const { width: w, height: h } = file;
  if (Math.max(w, h) > 8000) throw bad('That image is too large. Each side can be at most 8000 pixels.');
  if (kind === 'logo') {
    if (file.ext !== 'svg' && (Math.max(w, h) < 120 || Math.min(w, h) < 24)) throw bad('Choose a larger logo, at least 120 pixels on its longer side.');
    if (Math.max(w, h) / Math.min(w, h) > 8) throw bad('That image is too long and thin for a logo. Use a more compact version.');
  } else {
    if (w < 800 || h < 200) throw bad('Choose a larger cover image, at least 800 × 200 pixels. 1500 × 500 looks best.');
    if (w <= h) throw bad('Cover images are wide. Choose a picture that is wider than it is tall.');
  }
  return file;
}

/* --------------------------------------------------------------- saving */
const view = (c) => ({
  id: c.id, name: c.name, website: c.website,
  logo_url: c.logo_url, cover_url: c.cover_url, logo_source: c.logo_source, cover_source: c.cover_source
});

/** Points the company at an image (or none) and deletes the one it replaces. */
function point(companyId, kind, image, source) {
  const k = KINDS[kind];
  const before = db.prepare(`SELECT ${k.id} AS id FROM companies WHERE id = ?`).get(companyId);
  const { changes } = db.prepare(`UPDATE companies SET ${k.url} = ?, ${k.id} = ?, ${k.source} = ? WHERE id = ?`)
    .run(image?.url ?? null, image?.id ?? null, source ?? null, companyId);
  if (!changes) throw bad('No company profile was found.', 404);
  if (before.id && before.id !== image?.id) images.deleteImage(before.id);
}

async function store(req, buffer, source) {
  const { company, kind } = req;
  const file = checkImage(buffer, kind);
  const image = await images.saveImage({
    companyId: company.id, kind, file, type: MIME[file.ext],
    // For the cloud: stored at a sensible size. This also drops what a camera
    // hides in a photo, such as the place it was taken. Drawings stay as they are.
    transformation: file.ext === 'svg' ? null : KINDS[kind].transformation
  });
  try {
    point(company.id, kind, image, source);
  } catch (e) {
    images.deleteImage(image.id);
    throw e;
  }
  logActivity(req.user, `update_company_${kind}`, 'company', company.id,
    `${KINDS[kind].label} of ${company.name} ${source ? 'chosen from an image search and confirmed' : 'uploaded'}`, source ? { source } : null);
  return { message: `${KINDS[kind].label} saved.`, company: view(db.prepare('SELECT * FROM companies WHERE id = ?').get(company.id)) };
}

const answer = (work) => async (req, res, next) => {
  try { res.json(await work(req)); } catch (e) {
    if (!e.status) return next(e);
    res.status(e.status).json({ error: e.message });
  }
  return undefined;
};

/* --------------------------------------------------------------- routes */
router.get('/:who/media', who, (req, res) => {
  res.json({
    company: view(req.company),
    accepts_svg: images.acceptsSvg(),
    search_ready: searchReady()
  });
});

// Searching costs the college part of a paid quota, so a recruiter has to be
// approved by the placement cell first.
router.get('/:who/image-search', who, requireApprovedRecruiter, (req, res, next) => {
  if (!searchReady()) return res.status(503).json({ error: 'Image search is not set up yet.', code: 'search_not_configured' });
  return next();
}, searchLimiter, answer(async (req) => {
  const kind = Object.hasOwn(KINDS, String(req.query.kind)) ? String(req.query.kind) : 'logo';
  const query = String(req.query.q || req.company.name).replace(/[^\p{L}\p{M}\p{N}\s&.,'’+-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
  if (query.length < 2) throw bad('Type the company name to search for.');
  return { query, results: await findImages({ query, kind, company: req.company }) };
}));

router.post('/:who/:kind/from-web', who, findKind, requireApprovedRecruiter, changeLimiter, answer(async (req) => {
  if (req.body?.confirmed !== true) throw bad('Confirm that you have checked this image before using it.');
  const { image, page } = readTicket(req.body.ticket, req.kind, req.company);
  return store(req, await fetchImage(image, MAX_BYTES), page);
}));

// The role and the company are settled before the upload is read.
router.post('/:who/:kind', who, findKind, changeLimiter, (req, res, next) => {
  companyImageUpload(req, res, (err) => {
    if (err) {
      const tooBig = err.code === 'LIMIT_FILE_SIZE';
      return res.status(tooBig ? 413 : 400).json({
        error: tooBig ? 'That image is larger than 5 MB. Choose a smaller one.' : err.code ? 'Send one image at a time.' : err.message
      });
    }
    if (!req.file) return res.status(400).json({ error: 'Choose an image to upload.' });
    return next();
  });
}, answer((req) => store(req, req.file.buffer, null)));

router.delete('/:who/:kind', who, findKind, changeLimiter, answer(async (req) => {
  const { company, kind } = req;
  point(company.id, kind, null, null);
  logActivity(req.user, `remove_company_${kind}`, 'company', company.id, `${KINDS[kind].label} of ${company.name} removed`);
  return { message: `${KINDS[kind].label} removed.`, company: view({ ...company, [KINDS[kind].url]: null, [KINDS[kind].source]: null }) };
}));

module.exports = router;
