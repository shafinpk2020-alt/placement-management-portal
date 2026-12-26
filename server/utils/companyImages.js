'use strict';
/**
 * Where company logos and cover images are kept: in UPLOAD_DIR beside the
 * profile photos, or in Cloudinary once its keys are set.
 *
 * The companies table stores each image's address and an id. Ids of images kept
 * here start with "local:", so a later switch to Cloudinary still finds and
 * deletes the old file.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const cloud = require('./cloudinary');
const { UPLOAD_DIR } = require('../config');

const DIR = path.join(UPLOAD_DIR, 'company_images');
const URL_BASE = '/company-images';
const LOCAL = 'local:';
fs.mkdirSync(DIR, { recursive: true });

/** SVG needs the cloud, which turns it into a picture before anyone sees it. */
const acceptsSvg = () => cloud.ready();

/** Returns { url, id }. Every upload gets a new name, so no old copy is ever shown. */
async function saveImage({ companyId, kind, file, type, transformation }) {
  if (cloud.ready()) {
    return cloud.uploadImage({ data: file.data, type, ext: file.ext, name: `company-${companyId}/${kind}`, transformation });
  }
  const name = `c${companyId}-${kind}-${crypto.randomBytes(12).toString('hex')}.${file.ext}`;
  try {
    await fs.promises.writeFile(path.join(DIR, name), file.data, { flag: 'wx' });
  } catch (e) {
    console.error(`[company images] could not save: ${e.message}`);
    throw Object.assign(new Error('The image could not be saved. Nothing was changed. Try again in a moment.'), { status: 500 });
  }
  return { url: `${URL_BASE}/${name}`, id: `${LOCAL}${name}` };
}

/** Best effort: a leftover file must not undo a saved change. */
async function deleteImage(id) {
  if (!id) return;
  if (!id.startsWith(LOCAL)) { await cloud.deleteImage(id); return; }
  await fs.promises.unlink(path.join(DIR, path.basename(id.slice(LOCAL.length)))).catch((e) => {
    if (e.code !== 'ENOENT') console.error(`[company images] ${id} was not deleted: ${e.code}`);
  });
}

/** Serves the images kept here. A name is never reused, so browsers may keep them. */
const serveImages = [
  express.static(DIR, { index: false, dotfiles: 'allow', redirect: false, immutable: true, maxAge: '30d' }),
  (_req, res) => res.status(404).end()
];

module.exports = { URL_BASE, acceptsSvg, saveImage, deleteImage, serveImages };
