'use strict';
/**
 * Serves the portal's text assets (JS, CSS, HTML, SVG, JSON) compressed with
 * Brotli or gzip, using Node's built-in zlib (BUG-031). Each file is
 * compressed once and kept in memory until it changes on disk.
 *
 * Browsers revalidate with the ETag (Cache-Control: no-cache), so an
 * unchanged file costs a 304 and edits show up at once. Asset names carry no
 * content hash, so a long max-age would serve stale code after an update.
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const TYPES = {
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8'
};
const MIN_BYTES = 1024;
const cache = new Map(); // file|encoding -> { key, body }

function pickEncoding(header) {
  const h = String(header || '');
  if (/\bbr\b/.test(h)) return 'br';
  if (/\bgzip\b/.test(h)) return 'gzip';
  return null;
}

function compressedStatic(rootDir) {
  const root = path.resolve(rootDir);
  return (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    let rel;
    try { rel = decodeURIComponent(req.path); } catch (_) { return next(); }
    if (rel.endsWith('/')) rel += 'index.html';
    const type = TYPES[path.extname(rel).toLowerCase()];
    if (!type) return next();
    const encoding = pickEncoding(req.headers['accept-encoding']);
    if (!encoding) return next();

    const file = path.join(root, rel);
    if (!file.startsWith(root + path.sep)) return next();
    let stat;
    try { stat = fs.statSync(file); } catch (_) { return next(); }
    if (!stat.isFile() || stat.size < MIN_BYTES) return next();

    const etag = `W/"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}-${encoding}"`;
    res.setHeader('Vary', 'Accept-Encoding');
    res.setHeader('ETag', etag);
    res.setHeader('Cache-Control', 'no-cache');
    if (req.headers['if-none-match'] === etag) return res.status(304).end();

    const cacheKey = `${file}|${encoding}`;
    const versionKey = `${stat.size}-${stat.mtimeMs}`;
    let entry = cache.get(cacheKey);
    if (!entry || entry.key !== versionKey) {
      const raw = fs.readFileSync(file);
      const body = encoding === 'br'
        ? zlib.brotliCompressSync(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 9 } })
        : zlib.gzipSync(raw, { level: 9 });
      entry = { key: versionKey, body };
      cache.set(cacheKey, entry);
    }
    res.setHeader('Content-Type', type);
    res.setHeader('Content-Encoding', encoding);
    res.setHeader('Content-Length', entry.body.length);
    if (req.method === 'HEAD') return res.end();
    res.end(entry.body);
  };
}

module.exports = { compressedStatic };
