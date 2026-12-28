'use strict';
/**
 * Event files. Banners are public pictures, served by name like company logos,
 * and get an unguessable name. Learning materials are never public: they are
 * sent by a route that checks the reader first.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const { UPLOAD_DIR } = require('../config');
const { EVENT_FILES_DIR } = require('../middleware/upload');
const { inspectImage } = require('./photos');

const BANNER_DIR = path.join(UPLOAD_DIR, 'event_banners');
const BANNER_URL = '/event-banners';
fs.mkdirSync(BANNER_DIR, { recursive: true });

const remove = (dir, name) => { if (name) fs.promises.unlink(path.join(dir, path.basename(name))).catch(() => {}); };
const deleteBanner = (name) => remove(BANNER_DIR, name);
const deleteMaterial = (name) => remove(EVENT_FILES_DIR, name);
const materialPath = (name) => path.join(EVENT_FILES_DIR, path.basename(name));
const bannerUrl = (name) => (name ? `${BANNER_URL}/${name}` : null);

/** Checks the picture itself and saves it. Returns { name } or { error }. */
function saveBanner(buffer) {
  const info = inspectImage(buffer);
  if (!info) return { error: 'That file is not a valid JPG, PNG or WEBP image.' };
  if (info.width < 600 || info.height < 240) return { error: 'Choose a larger picture, at least 600 × 240 pixels.' };
  if (info.width > 8000 || info.height > 8000) return { error: 'That picture is too large. Each side can be at most 8000 pixels.' };
  const name = `b-${crypto.randomBytes(14).toString('hex')}.${info.ext}`;
  fs.writeFileSync(path.join(BANNER_DIR, name), buffer, { flag: 'wx' });
  return { name };
}

const serveBanners = [
  express.static(BANNER_DIR, { index: false, redirect: false, immutable: true, maxAge: '30d' }),
  (_req, res) => res.status(404).end()
];

module.exports = { BANNER_URL, bannerUrl, saveBanner, deleteBanner, deleteMaterial, materialPath, serveBanners };
