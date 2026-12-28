'use strict';
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { UPLOAD_DIR, MAX_RESUME_MB } = require('../config');

const RESUME_DIR = path.join(UPLOAD_DIR, 'resumes');
const CAREER_DOCS_DIR = path.join(UPLOAD_DIR, 'career_docs');
const PROJECT_IMG_DIR = path.join(UPLOAD_DIR, 'project_images');
const CAREERBOT_DIR = path.join(UPLOAD_DIR, 'careerbot_resumes');
const HELPDESK_DIR = path.join(UPLOAD_DIR, 'helpdesk_attachments');
const EVENT_FILES_DIR = path.join(UPLOAD_DIR, 'event_files');
const COMMUNITY_FILES_DIR = path.join(UPLOAD_DIR, 'community_files');
fs.mkdirSync(RESUME_DIR, { recursive: true });
fs.mkdirSync(CAREER_DOCS_DIR, { recursive: true });
fs.mkdirSync(PROJECT_IMG_DIR, { recursive: true });
fs.mkdirSync(CAREERBOT_DIR, { recursive: true });
fs.mkdirSync(HELPDESK_DIR, { recursive: true });
fs.mkdirSync(EVENT_FILES_DIR, { recursive: true });
fs.mkdirSync(COMMUNITY_FILES_DIR, { recursive: true });

// Both the extension AND the declared MIME type must check out. Neither is
// trustworthy on its own — a browser sends whatever Content-Type the client
// claims, so a renamed .exe can arrive labelled "application/pdf". Checking
// the extension too means that lie has to be consistent to get through, and
// forces the stored file to end in a harmless extension either way.
const ALLOWED_EXT = ['.pdf', '.doc', '.docx'];
const ALLOWED_MIME = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
]);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, RESUME_DIR),
  filename: (req, file, cb) => {
    const stamp = Date.now();
    const ext = path.extname(file.originalname).toLowerCase();
    const base = path.basename(file.originalname, ext)
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .slice(-50);
    const safeExt = ALLOWED_EXT.includes(ext) ? ext : '.pdf';
    cb(null, `u${req.user.id}-${stamp}-${base}${safeExt}`);
  }
});

const resumeUpload = multer({
  storage,
  limits: { fileSize: MAX_RESUME_MB * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXT.includes(ext) || !ALLOWED_MIME.has(file.mimetype)) {
      return cb(new Error('Resume must be a PDF or Word document (.pdf, .doc, .docx).'));
    }
    cb(null, true);
  }
}).single('resume');

const careerPdfStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, CAREER_DOCS_DIR),
  filename: (req, file, cb) => {
    const stamp = Date.now();
    const ext = path.extname(file.originalname).toLowerCase();
    const base = path.basename(file.originalname, ext)
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .slice(-60);
    cb(null, `doc-${req.user.id}-${stamp}-${base}${ext === '.pdf' ? '.pdf' : '.pdf'}`);
  }
});

const careerPdfUpload = multer({
  storage: careerPdfStorage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ext !== '.pdf' || file.mimetype !== 'application/pdf') {
      return cb(new Error('Only PDF documents (.pdf, up to 10 MB) are allowed.'));
    }
    cb(null, true);
  }
}).single('document');

const IMG_EXT = ['.png', '.jpg', '.jpeg', '.webp', '.gif'];
const IMG_MIME = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

const projectImgStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, PROJECT_IMG_DIR),
  filename: (req, file, cb) => {
    const stamp = Date.now();
    const rand = Math.random().toString(36).slice(2, 7);
    const ext = path.extname(file.originalname).toLowerCase();
    const base = path.basename(file.originalname, ext)
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .slice(-40);
    const safeExt = IMG_EXT.includes(ext) ? ext : '.png';
    cb(null, `proj-${req.user.id}-${stamp}-${rand}-${base}${safeExt}`);
  }
});

const projectImageUpload = multer({
  storage: projectImgStorage,
  limits: { fileSize: 5 * 1024 * 1024, files: 6 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!IMG_EXT.includes(ext) || !IMG_MIME.has(file.mimetype)) {
      return cb(new Error('Screenshots must be PNG, JPG, WEBP, or GIF images (up to 5 MB each).'));
    }
    cb(null, true);
  }
}).array('images', 6);

/* CareerBot Resume Analyzer upload (.pdf, .doc, .docx, .txt up to MAX_RESUME_MB) */
const CB_RESUME_EXT = ['.pdf', '.doc', '.docx', '.txt'];
const CB_RESUME_MIME = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain'
]);

const careerbotResumeStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, CAREERBOT_DIR),
  filename: (req, file, cb) => {
    const stamp = Date.now();
    const rand = Math.random().toString(36).slice(2, 7);
    const ext = path.extname(file.originalname).toLowerCase();
    const base = path.basename(file.originalname, ext)
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .slice(-45);
    const safeExt = CB_RESUME_EXT.includes(ext) ? ext : '.pdf';
    cb(null, `cb-u${req.user.id}-${stamp}-${rand}-${base}${safeExt}`);
  }
});

const careerbotResumeUpload = multer({
  storage: careerbotResumeStorage,
  limits: { fileSize: MAX_RESUME_MB * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!CB_RESUME_EXT.includes(ext) || !CB_RESUME_MIME.has(file.mimetype)) {
      return cb(new Error('Resume must be PDF, DOC, DOCX, or TXT (up to 5 MB).'));
    }
    cb(null, true);
  }
}).single('resume');

/* Help Desk ticket attachment upload (images, PDF, Word, TXT up to 5 MB each, max 4 files) */
const HD_EXT = ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.pdf', '.doc', '.docx', '.txt'];
const HD_MIME = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain'
]);

const helpdeskStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, HELPDESK_DIR),
  filename: (req, file, cb) => {
    const stamp = Date.now();
    const rand = Math.random().toString(36).slice(2, 7);
    const ext = path.extname(file.originalname).toLowerCase();
    const base = path.basename(file.originalname, ext)
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .slice(-40);
    const safeExt = HD_EXT.includes(ext) ? ext : '.bin';
    cb(null, `hd-u${req.user.id}-${stamp}-${rand}-${base}${safeExt}`);
  }
});

const helpdeskAttachmentUpload = multer({
  storage: helpdeskStorage,
  limits: { fileSize: 5 * 1024 * 1024, files: 4 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!HD_EXT.includes(ext) || !HD_MIME.has(file.mimetype)) {
      return cb(new Error('Attachments must be PNG, JPG, WEBP, GIF, PDF, DOC, DOCX, or TXT (max 5 MB each).'));
    }
    cb(null, true);
  }
}).array('attachments', 4);

/* Profile photo upload (.jpg, .jpeg, .png, .webp up to 5 MB, one at a time).
   Held in memory: routes/photos.js checks the image itself before anything is
   written to disk. */
const PHOTO_EXT = ['.jpg', '.jpeg', '.png', '.webp'];
const PHOTO_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);

const profilePhotoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 5 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!PHOTO_EXT.includes(ext) || !PHOTO_MIME.has(file.mimetype)) {
      return cb(new Error('Profile photos must be JPG, PNG or WEBP images.'));
    }
    cb(null, true);
  }
}).single('photo');

/* Company logo or cover image (.png, .jpg, .jpeg, .webp, .svg up to 5 MB, one at
   a time). Held in memory: routes/companyMedia.js checks the contents
   before the image is stored anywhere. */
const COMPANY_IMG_EXT = [...PHOTO_EXT, '.svg'];
const COMPANY_IMG_MIME = new Set([...PHOTO_MIME, 'image/svg+xml']);

const companyImageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 5 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!COMPANY_IMG_EXT.includes(ext) || !COMPANY_IMG_MIME.has(file.mimetype)) {
      return cb(new Error('Company images must be PNG, JPG, WEBP or SVG files.'));
    }
    cb(null, true);
  }
}).single('image');

/* Event banner (.jpg, .jpeg, .png, .webp up to 5 MB). Held in memory:
   utils/eventFiles.js checks the image itself before anything is written. */
const eventBannerUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 5 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!PHOTO_EXT.includes(ext) || !PHOTO_MIME.has(file.mimetype)) return cb(new Error('Banners must be JPG, PNG or WEBP images.'));
    cb(null, true);
  }
}).single('image');

/* Event learning material (PDF, Word, PowerPoint, text or an image, up to 20 MB). */
const EVENT_FILE_MIME = {
  '.pdf': ['application/pdf'],
  '.docx': ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  '.pptx': ['application/vnd.openxmlformats-officedocument.presentationml.presentation'],
  '.txt': ['text/plain'],
  '.png': ['image/png'], '.jpg': ['image/jpeg'], '.jpeg': ['image/jpeg'], '.webp': ['image/webp']
};
const eventResourceUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, EVENT_FILES_DIR),
    filename: (_req, file, cb) => cb(null, `ev-${crypto.randomBytes(16).toString('hex')}${path.extname(file.originalname).toLowerCase()}`)
  }),
  limits: { fileSize: 20 * 1024 * 1024, files: 1, fields: 10 },
  fileFilter: (_req, file, cb) => {
    const allowed = EVENT_FILE_MIME[path.extname(file.originalname).toLowerCase()];
    if (!allowed || !allowed.includes(file.mimetype)) return cb(new Error('Materials must be PDF, DOCX, PPTX, TXT, PNG, JPG or WEBP files.'));
    cb(null, true);
  }
}).single('file');

// MESKC CONNECT: files in posts, projects and messages. Same kinds as event materials.
const communityFileUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, COMMUNITY_FILES_DIR),
    filename: (_req, file, cb) => cb(null, `cm-${crypto.randomBytes(16).toString('hex')}${path.extname(file.originalname).toLowerCase()}`)
  }),
  limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 5, fieldSize: 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = EVENT_FILE_MIME[path.extname(file.originalname).toLowerCase()];
    if (!allowed || !allowed.includes(file.mimetype)) return cb(new Error('Files must be PDF, DOCX, PPTX, TXT, PNG, JPG or WEBP.'));
    cb(null, true);
  }
}).single('file');

/**
 * Runs a disk-storage uploader, then checks each saved file's content against
 * its extension. A mismatch deletes every file from the request and fails it
 * with the uploader's own message, so the routes need no change.
 */
const { contentMatchesExtension } = require('../utils/fileType');
function checkContent(uploader, message) {
  return (req, res, cb) => uploader(req, res, (err) => {
    if (err) return cb(err);
    const files = req.file ? [req.file] : (Array.isArray(req.files) ? req.files : []);
    const bad = files.find(f => !contentMatchesExtension(f.path, path.extname(f.filename)));
    if (bad) {
      files.forEach(f => fs.promises.unlink(f.path).catch(() => {}));
      req.file = undefined;
      req.files = [];
      return cb(new Error(message));
    }
    cb();
  });
}

module.exports = {
  eventBannerUpload,
  eventResourceUpload: checkContent(eventResourceUpload, 'That file does not match its type. Upload a real PDF, Word, PowerPoint, text or image file.'),
  EVENT_FILES_DIR,
  communityFileUpload: checkContent(communityFileUpload, 'That file does not match its type. Upload a real PDF, Word, PowerPoint, text or image file.'),
  COMMUNITY_FILES_DIR,
  companyImageUpload,
  profilePhotoUpload,
  resumeUpload: checkContent(resumeUpload, 'That file is not a real PDF or Word document. Export your resume as PDF and upload it again.'),
  RESUME_DIR,
  careerPdfUpload: checkContent(careerPdfUpload, 'That file is not a real PDF document.'),
  CAREER_DOCS_DIR,
  projectImageUpload: checkContent(projectImageUpload, 'One of the screenshots is not a real PNG, JPG, WEBP or GIF image.'),
  PROJECT_IMG_DIR,
  careerbotResumeUpload: checkContent(careerbotResumeUpload, 'That file is not a real PDF, Word or text document.'),
  CAREERBOT_DIR,
  helpdeskAttachmentUpload: checkContent(helpdeskAttachmentUpload, 'One of the attachments does not match its file type. Attach real images, PDF, Word or text files.'),
  HELPDESK_DIR
};
