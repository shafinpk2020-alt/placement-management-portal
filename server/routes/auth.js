'use strict';
const express = require('express');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const db = require('../db');
const { sign, requireAuth, revokeToken, revokeAllTokens } = require('../middleware/auth');
const { cleanName, cleanText, passwordError } = require('../utils/validate');
const { notifyRole, notify } = require('../utils/notify');
const { logActivity, getOfficerPermissions } = require('../utils/activity');
const { PHOTO_ROLES, photoVersion } = require('../utils/photos');

const router = express.Router();

// A whole campus can share one public IP address, so sign-in limits count
// only FAILED attempts, and mostly per account: 10 wrong passwords for one
// email from one address, or 100 failures in total from one address, within
// 10 minutes. Successful sign-ins never count.
const tooMany = { error: 'Too many attempts. Wait a few minutes and try again.' };
const emailKey = (req) => {
  const email = req.body && typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  return `${req.ip}|${email}`;
};
const loginPerAccount = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  keyGenerator: emailKey,
  message: tooMany
});
const loginPerAddress = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: tooMany
});
const loginLimiter = [loginPerAddress, loginPerAccount];
// New accounts per address: generous enough for a campus registration day.
const registerLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: tooMany
});

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function publicUser(u) {
  return {
    id: u.id, email: u.email, role: u.role, name: u.name, phone: u.phone, status: u.status,
    photo: photoVersion(u.photo_path), can_change_photo: PHOTO_ROLES.includes(u.role)
  };
}

/* ------------------------------------------------------------------ */
/* POST /api/auth/register                                            */
/* ------------------------------------------------------------------ */
router.post('/register', registerLimiter, (req, res) => {
  const { email, password, role } = req.body || {};

  if (!req.body?.name || !email || !password) {
    return res.status(400).json({ error: 'Name, email and password are all required.' });
  }
  const nameCheck = cleanName(req.body.name);
  if (nameCheck.error) return res.status(400).json({ error: nameCheck.error });
  const name = nameCheck.value;
  const phoneCheck = cleanText(req.body.phone, 'Phone', 20);
  if (phoneCheck.error) return res.status(400).json({ error: phoneCheck.error });
  const phone = phoneCheck.value;
  let company = '';
  if (role === 'recruiter' && req.body.company !== undefined && req.body.company !== '') {
    const companyCheck = cleanName(req.body.company, 'Company name');
    if (companyCheck.error) return res.status(400).json({ error: companyCheck.error });
    company = companyCheck.value;
  }
  if (typeof email !== 'string' || !EMAIL_RE.test(email) || email.length > 200) {
    return res.status(400).json({ error: 'Enter a valid email address.' });
  }
  const pwError = passwordError(password, { email });
  if (pwError) return res.status(400).json({ error: pwError });
  if (!['student', 'recruiter'].includes(role)) {
    return res.status(400).json({ error: 'Choose either a student or a recruiter account.' });
  }

  const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (exists) return res.status(409).json({ error: 'An account already uses this email.' });

  // Recruiters wait for placement-cell approval; students are active immediately.
  const status = role === 'recruiter' ? 'pending' : 'active';
  const hash = bcrypt.hashSync(String(password), 10);

  const result = db.transaction(() => {
    const info = db.prepare(
      'INSERT INTO users (email, password_hash, role, name, phone, status) VALUES (?,?,?,?,?,?)'
    ).run(email, hash, role, name, phone || null, status);

    const id = info.lastInsertRowid;

    if (role === 'student') {
      db.prepare('INSERT INTO students (user_id) VALUES (?)').run(id);
      // New students start private: recruiters see them only after the student
      // opts in and the placement cell approves (BUG-038).
      db.prepare('INSERT OR IGNORE INTO student_profile_visibility (student_id, show_to_recruiters, allow_resume_download, allow_contact_enquiry, officer_approved) VALUES (?, 0, 0, 0, 0)').run(id);
    } else {
      db.prepare(
        'INSERT INTO companies (owner_id, name, contact_person) VALUES (?,?,?)'
      ).run(id, company || `${name}'s company`, name);
    }
    return db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  })();

  if (role === 'recruiter') {
    notifyRole('admin', 'New recruiter awaiting approval',
      `${name} registered as a recruiter and needs review.`, '#/admin/users');
    return res.status(201).json({
      pending: true,
      message: 'Registration received. The placement cell will approve your account before you can post drives.'
    });
  }

  notify(result.id, 'Welcome to the MESKC placement portal',
    'Complete your profile and upload a resume to start applying to drives.', '#/profile');

  res.status(201).json({ token: sign(result), user: publicUser(result) });
});

/* ------------------------------------------------------------------ */
/* POST /api/auth/login                                               */
/* ------------------------------------------------------------------ */
function validateLogin(email, password, requiredRole = null) {
  if (!email || !password) return { status: 400, error: 'Enter your email and password.' };
  if (typeof email !== 'string' || typeof password !== 'string') return { status: 400, error: 'Enter your email and password.' };
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user || !bcrypt.compareSync(String(password), user.password_hash)) {
    return { status: 401, error: 'Email or password is incorrect.' };
  }
  if (requiredRole && user.role !== requiredRole) {
    return { status: 403, error: 'This login is restricted to Career & Assessment Officers.' };
  }
  if (user.status === 'suspended') {
    return { status: 403, error: 'This account has been suspended. Contact the placement cell.' };
  }
  if (user.status === 'pending') {
    return { status: 403, error: 'Your account is still awaiting approval from the placement cell.' };
  }
  if (user.role === 'officer') {
    const off = db.prepare('SELECT is_active FROM officers WHERE user_id = ?').get(user.id);
    if (off && off.is_active === 0) {
      return { status: 403, error: 'This officer account is deactivated. Contact the administrator.' };
    }
    db.prepare("UPDATE officers SET last_login_at = datetime('now') WHERE user_id = ?").run(user.id);
    logActivity(user, 'officer_login', 'officer', user.id, `${user.name} signed in to Officer Portal`);
  }
  return { user };
}

router.post('/login', loginLimiter, (req, res) => {
  const { email, password } = req.body || {};
  const result = validateLogin(email, password);
  if (result.error) return res.status(result.status).json({ error: result.error });
  res.json({ token: sign(result.user), user: publicUser(result.user) });
});

/* ------------------------------------------------------------------ */
/* POST /api/auth/officer-login — dedicated Officer Login endpoint    */
/* ------------------------------------------------------------------ */
router.post('/officer-login', loginLimiter, (req, res) => {
  const { email, password } = req.body || {};
  const result = validateLogin(email, password, 'officer');
  if (result.error) return res.status(result.status).json({ error: result.error });
  const officer = db.prepare('SELECT * FROM officers WHERE user_id = ?').get(result.user.id);
  const permissions = getOfficerPermissions(result.user.id);
  res.json({
    token: sign(result.user),
    user: publicUser(result.user),
    officer,
    permissions
  });
});

/* ------------------------------------------------------------------ */
/* POST /api/auth/logout                                              */
/* ------------------------------------------------------------------ */
router.post('/logout', requireAuth, (req, res) => {
  if (req.user.role === 'officer') {
    logActivity(req.user, 'officer_logout', 'officer', req.user.id, `${req.user.name} signed out`);
  }
  revokeToken(req); // this token stops working; other devices stay signed in
  res.json({ message: 'Signed out.' });
});

/* ------------------------------------------------------------------ */
/* GET /api/auth/me                                                   */
/* ------------------------------------------------------------------ */
router.get('/me', requireAuth, (req, res) => {
  const out = { user: publicUser(req.user) };

  if (req.user.role === 'student') {
    out.student = db.prepare('SELECT * FROM students WHERE user_id = ?').get(req.user.id);
  }
  if (req.user.role === 'recruiter') {
    out.company = db.prepare('SELECT * FROM companies WHERE owner_id = ?').get(req.user.id);
  }
  if (req.user.role === 'officer') {
    out.officer = db.prepare('SELECT * FROM officers WHERE user_id = ?').get(req.user.id);
    out.permissions = getOfficerPermissions(req.user.id);
  }
  out.unread = db.prepare(
    'SELECT COUNT(*) c FROM notifications WHERE user_id = ? AND is_read = 0'
  ).get(req.user.id).c;

  res.json(out);
});

/* ------------------------------------------------------------------ */
/* PUT /api/auth/password                                             */
/* ------------------------------------------------------------------ */
router.put('/password', requireAuth, (req, res) => {
  const { current, next } = req.body || {};
  if (!current || !next) return res.status(400).json({ error: 'Enter both your current and new password.' });
  const pwError = passwordError(next, { email: req.user.email });
  if (pwError) return res.status(400).json({ error: pwError.replace(/^Password/, 'New password') });

  const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.user.id);
  if (!bcrypt.compareSync(String(current), row.password_hash)) {
    return res.status(400).json({ error: 'Your current password is incorrect.' });
  }
  if (bcrypt.compareSync(String(next), row.password_hash)) {
    return res.status(400).json({ error: 'Choose a new password that is different from your current one.' });
  }
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?')
    .run(bcrypt.hashSync(String(next), 10), req.user.id);
  // Sign out every other device, and give this one a fresh token.
  revokeAllTokens(req.user.id);
  const fresh = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);

  res.json({ message: 'Password changed. Other devices have been signed out.', token: sign(fresh) });
});

module.exports = router;
