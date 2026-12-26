'use strict';
/**
 * Cloud storage for company logos and cover images, through Cloudinary's REST
 * API. Requests are signed here, so the API secret never reaches a browser.
 * https://cloudinary.com/documentation/authentication_signatures
 */
const crypto = require('crypto');
const { CLOUDINARY } = require('../config');

const ready = () => !!(CLOUDINARY.cloud && CLOUDINARY.key && CLOUDINARY.secret);

class StorageError extends Error {
  constructor(message) { super(message); this.status = 502; }
}

function signed(params) {
  const all = { ...params, timestamp: Math.floor(Date.now() / 1000) };
  const text = Object.keys(all).sort().map(k => `${k}=${all[k]}`).join('&');
  const signature = crypto.createHash('sha256').update(text + CLOUDINARY.secret).digest('hex');
  return { ...all, api_key: CLOUDINARY.key, signature };
}

async function call(action, params, file) {
  const form = new FormData();
  for (const [k, v] of Object.entries(signed(params))) form.append(k, String(v));
  if (file) form.append('file', new Blob([file.data], { type: file.type }), file.name);

  let res;
  try {
    res = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(CLOUDINARY.cloud)}/image/${action}`, {
      method: 'POST', body: form, signal: AbortSignal.timeout(45000)
    });
  } catch (e) {
    console.error(`[cloud storage] ${action} could not be reached: ${e.cause?.code || e.name}`);
    throw new StorageError('Cloud storage could not be reached. Nothing was changed. Try again in a moment.');
  }
  const body = await res.json().catch(() => ({}));
  if (res.ok) return body;
  console.error(`[cloud storage] ${action} was refused (${res.status}): ${body.error?.message || 'no reason given'}`);
  throw new StorageError(res.status === 401 || res.status === 403
    ? 'Cloud storage refused the portal. The placement cell needs to check its Cloudinary settings.'
    : 'Cloud storage could not save this image. Nothing was changed. Try another image.');
}

/** Returns { url, id }. Every upload gets a new id, so no old copy is ever shown. */
async function uploadImage({ data, type, ext, name, transformation }) {
  const publicId = `${CLOUDINARY.folder}/${name}-${crypto.randomBytes(8).toString('hex')}`;
  const body = await call('upload', { public_id: publicId, ...(transformation ? { transformation } : {}) }, { data, type, name: `image.${ext}` });
  if (!/^https:\/\//.test(body.secure_url || '') || !body.public_id) throw new StorageError('Cloud storage gave an unexpected answer. Try again.');
  return { url: body.secure_url, id: body.public_id };
}

/** Best effort: a leftover file costs a little space, but must not undo a saved change. */
async function deleteImage(id) {
  if (!id || !ready()) return false;
  try {
    const { result } = await call('destroy', { public_id: id, invalidate: true });
    if (result !== 'ok' && result !== 'not found') throw new Error(result);
    return true;
  } catch (e) {
    console.error(`[cloud storage] ${id} was not deleted: ${e.message}`);
    return false;
  }
}

module.exports = { ready, uploadImage, deleteImage };
