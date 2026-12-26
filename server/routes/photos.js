'use strict';
/**
 * Profile photos for students, recruiters and career guidance officers.
 *
 *   GET    /api/photos?ids=1,2,3   which of these people have a photo: { photos: { id: version } }
 *   GET    /api/photos/:id?v=...   the photo itself
 *   POST   /api/photos/me          upload or replace your own photo (field "photo")
 *   DELETE /api/photos/me          remove your own photo
 *
 * Uploading and removing only ever act on the signed-in account. No request
 * can name somebody else's, and the placement cell has no photo of its own.
 */
const express = require('express');
const rateLimit = require('express-rate-limit');
const { requireAuth, requireRole } = require('../middleware/auth');
const { profilePhotoUpload } = require('../middleware/upload');
const {
  PHOTO_ROLES, inspectImage, imageProblem, savePhoto, removePhoto,
  photoVersion, photoFile, photoType, visiblePhotos
} = require('../utils/photos');

const router = express.Router();
router.use(requireAuth);

// Counted per account: on campus, many people share one network address.
const perUser = (windowMs, max, error) => rateLimit({
  windowMs, max, standardHeaders: true, legacyHeaders: false,
  keyGenerator: (req) => `user-${req.user.id}`,
  message: { error }
});
const viewLimiter = perUser(60 * 1000, 1500, 'Too many photos requested. Wait a moment and try again.');
const changeLimiter = perUser(10 * 60 * 1000, 30, 'Too many photo changes. Wait a few minutes and try again.');

router.get('/', (req, res) => {
  const ids = [...new Set(String(req.query.ids || '').split(',').map(Number))]
    .filter(n => Number.isInteger(n) && n > 0).slice(0, 300);
  const photos = {};
  for (const p of visiblePhotos(req.user, ids)) photos[p.id] = photoVersion(p.photo_path);
  res.set('Cache-Control', 'no-store').json({ photos });
});

// The role is checked before the upload is read, so nothing sent by any other
// account type is ever processed.
router.post('/me', requireRole(...PHOTO_ROLES), changeLimiter, (req, res, next) => {
  profilePhotoUpload(req, res, (err) => {
    if (err) {
      const tooBig = err.code === 'LIMIT_FILE_SIZE';
      return res.status(tooBig ? 413 : 400).json({
        error: tooBig ? 'That photo is larger than 5 MB. Choose a smaller one.'
          : err.code ? 'Send one photo at a time.' : err.message
      });
    }
    if (!req.file) return res.status(400).json({ error: 'Choose a photo to upload.' });

    const info = inspectImage(req.file.buffer);
    const problem = imageProblem(info);
    if (problem) return res.status(400).json({ error: problem });

    try {
      const photo = savePhoto(req.user.id, req.file.buffer, info.ext);
      res.json({ message: 'Profile photo updated.', photo });
    } catch (e) { next(e); }
  });
});

router.delete('/me', requireRole(...PHOTO_ROLES), changeLimiter, (req, res) => {
  removePhoto(req.user.id);
  res.json({ message: 'Profile photo removed.', photo: null });
});

router.get('/:id', viewLimiter, (req, res) => {
  const id = Number(req.params.id);
  const [found] = Number.isInteger(id) ? visiblePhotos(req.user, [id]) : [];
  const missing = () => {
    if (!res.headersSent) res.status(404).set('Cache-Control', 'no-store').json({ error: 'No photo to show.' });
  };
  if (!found) return missing();

  // A version never changes, so its photo can be kept. Any other request is
  // checked again each time. Vary keeps one account's copy from answering for
  // another on a shared computer.
  const current = req.query.v === photoVersion(found.photo_path);
  res.vary('Authorization');
  res.set('Cache-Control', current ? 'private, max-age=604800, immutable' : 'private, no-cache');
  res.type(photoType(found.photo_path));
  res.sendFile(photoFile(found.photo_path), { cacheControl: false, dotfiles: 'allow' }, (err) => { if (err) missing(); });
});

module.exports = router;
