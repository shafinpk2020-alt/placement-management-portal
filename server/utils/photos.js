'use strict';
/**
 * Profile photos: checking, storing and deciding who may see them.
 *
 * users.photo_path holds the file's path inside UPLOAD_DIR. The API never
 * returns that path. It returns a "version" (the random part of the file name),
 * which changes with every upload, so a browser can keep a photo cached and
 * still notice at once when it has been replaced.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const db = require('../db');
const { UPLOAD_DIR } = require('../config');

const PHOTO_ROLES = ['student', 'recruiter', 'officer'];
const PHOTO_DIR = 'profile_photos';
const MIN_SIDE = 160;
const MAX_SIDE = 8000;

fs.mkdirSync(path.join(UPLOAD_DIR, PHOTO_DIR), { recursive: true });

const TYPES = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp'
};

function jpegSize(buf) {
  let i = 2;
  while (i + 9 < buf.length) {
    if (buf[i] !== 0xFF) return null;
    const marker = buf[i + 1];
    if (marker === 0xFF) { i += 1; continue; }
    if (marker === 0x01 || (marker >= 0xD0 && marker <= 0xD8)) { i += 2; continue; }
    const isFrame = marker >= 0xC0 && marker <= 0xCF && ![0xC4, 0xC8, 0xCC].includes(marker);
    if (isFrame) return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    const length = buf.readUInt16BE(i + 2);
    if (length < 2) return null;
    i += 2 + length;
  }
  return null;
}

function webpSize(buf) {
  const kind = buf.toString('latin1', 12, 16);
  if (kind === 'VP8X') return { width: buf.readUIntLE(24, 3) + 1, height: buf.readUIntLE(27, 3) + 1 };
  if (kind === 'VP8 ') return { width: buf.readUInt16LE(26) & 0x3FFF, height: buf.readUInt16LE(28) & 0x3FFF };
  if (kind === 'VP8L' && buf[20] === 0x2F) {
    const bits = buf.readUInt32LE(21);
    return { width: (bits & 0x3FFF) + 1, height: ((bits >> 14) & 0x3FFF) + 1 };
  }
  return null;
}

/**
 * Works out what a file really is from its bytes. The name and the declared
 * type come from the sender and prove nothing. Returns { ext, width, height },
 * or null when it is not a JPG, PNG or WEBP image.
 */
function inspectImage(buf) {
  if (!buf || buf.length < 32) return null;
  let ext = null;
  let size = null;
  if (buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF) {
    ext = 'jpg';
    size = jpegSize(buf);
  } else if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]))) {
    ext = 'png';
    if (buf.toString('latin1', 12, 16) === 'IHDR') size = { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  } else if (buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') {
    ext = 'webp';
    size = webpSize(buf);
  }
  return size && size.width && size.height ? { ext, ...size } : null;
}

/** Why this image cannot be a profile photo, or null when it can. */
function imageProblem(info) {
  if (!info) return 'That file is not a valid JPG, PNG or WEBP image.';
  if (info.width < MIN_SIDE || info.height < MIN_SIDE) return `Choose a larger photo, at least ${MIN_SIDE} × ${MIN_SIDE} pixels.`;
  if (info.width > MAX_SIDE || info.height > MAX_SIDE) return `That photo is too large. Each side can be at most ${MAX_SIDE} pixels.`;
  return null;
}

const photoVersion = (photoPath) => (photoPath ? path.parse(photoPath).name.split('-').pop() : null);
const photoFile = (photoPath) => path.join(UPLOAD_DIR, PHOTO_DIR, path.basename(photoPath));
const photoType = (photoPath) => TYPES[path.extname(photoPath).slice(1)];

function deletePhotoFile(photoPath) {
  if (photoPath) fs.promises.unlink(photoFile(photoPath)).catch(() => {});
}

/** Saves the image, points the user at it and deletes the one it replaces. */
function savePhoto(userId, buf, ext) {
  const photoPath = `${PHOTO_DIR}/u${userId}-${crypto.randomBytes(12).toString('hex')}.${ext}`;
  fs.writeFileSync(photoFile(photoPath), buf, { flag: 'wx' });
  let previous;
  try {
    previous = db.prepare('SELECT photo_path FROM users WHERE id = ?').get(userId)?.photo_path;
    db.prepare('UPDATE users SET photo_path = ? WHERE id = ?').run(photoPath, userId);
  } catch (e) {
    deletePhotoFile(photoPath);
    throw e;
  }
  deletePhotoFile(previous);
  return photoVersion(photoPath);
}

function removePhoto(userId) {
  const previous = db.prepare('SELECT photo_path FROM users WHERE id = ?').get(userId)?.photo_path;
  db.prepare('UPDATE users SET photo_path = NULL WHERE id = ?').run(userId);
  deletePhotoFile(previous);
}

/**
 * The photos among `ids` that `viewer` may see, as [{ id, photo_path }].
 *
 *   Placement cell, officers  everyone's
 *   Recruiters                officers, students who share their profile with
 *                             recruiters, and anyone who applied to their drives
 *   Students                  officers, and in MESKC CONNECT each other: both must
 *                             have joined, and neither has blocked the other
 *   Everyone                  their own
 */
function visiblePhotos(viewer, ids) {
  if (!ids.length) return [];
  const params = [...ids];
  let rule = '1 = 1';
  if (viewer.role === 'recruiter') {
    rule = `(u.id = ? OR u.role = 'officer' OR (u.role = 'student' AND (
      (u.status = 'active' AND COALESCE(v.show_to_recruiters, 1) = 1 AND COALESCE(v.officer_approved, 1) = 1)
      OR EXISTS (SELECT 1 FROM applications a
                 JOIN drives d ON d.id = a.drive_id
                 JOIN companies c ON c.id = d.company_id
                 WHERE a.student_id = u.id AND c.owner_id = ?))))`;
    params.push(viewer.id, viewer.id);
  } else if (viewer.role === 'student') {
    rule = `(u.id = ? OR u.role = 'officer' OR (u.role = 'student' AND u.status = 'active'
      AND EXISTS (SELECT 1 FROM community_members m WHERE m.user_id = u.id AND m.left_at IS NULL)
      AND EXISTS (SELECT 1 FROM community_members m WHERE m.user_id = ? AND m.left_at IS NULL AND m.suspended_at IS NULL)
      AND NOT EXISTS (SELECT 1 FROM community_blocks b WHERE (b.blocker_id = u.id AND b.blocked_id = ?) OR (b.blocker_id = ? AND b.blocked_id = u.id))))`;
    params.push(viewer.id, viewer.id, viewer.id, viewer.id);
  }
  return db.prepare(`
    SELECT u.id, u.photo_path
    FROM users u
    LEFT JOIN student_profile_visibility v ON v.student_id = u.id
    WHERE u.id IN (${ids.map(() => '?').join(',')})
      AND u.photo_path IS NOT NULL
      AND u.role IN ('student', 'recruiter', 'officer')
      AND ${rule}
  `).all(...params);
}

module.exports = {
  PHOTO_ROLES, inspectImage, imageProblem, savePhoto, removePhoto, deletePhotoFile,
  photoVersion, photoFile, photoType, visiblePhotos
};
