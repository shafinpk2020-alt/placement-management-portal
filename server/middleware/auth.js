'use strict';
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const db = require('../db');
const { JWT_SECRET, JWT_EXPIRES } = require('../config');
const { hasPermission } = require('../utils/activity');

/**
 * A token names the user, carries the user's current token_version (raised to
 * sign them out everywhere) and its own id (jti, so "Sign out" can end just
 * this one).
 */
function sign(user) {
  return jwt.sign(
    { id: user.id, role: user.role, tv: Number(user.token_version || 0) },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES, jwtid: crypto.randomBytes(16).toString('hex') }
  );
}

const isRevoked = db.prepare('SELECT 1 FROM revoked_tokens WHERE jti = ?');
const insertRevoked = db.prepare('INSERT OR IGNORE INTO revoked_tokens (jti, expires_at) VALUES (?, ?)');
const pruneRevoked = db.prepare('DELETE FROM revoked_tokens WHERE expires_at < ?');
const bumpVersion = db.prepare('UPDATE users SET token_version = token_version + 1 WHERE id = ?');

/** Ends the token on this request (used by Sign out). */
function revokeToken(req) {
  const p = req.tokenPayload;
  if (!p || !p.jti) return;
  const now = Math.floor(Date.now() / 1000);
  insertRevoked.run(p.jti, Number(p.exp) || now + 7 * 24 * 3600);
  pruneRevoked.run(now);
}

/** Ends every token the user holds (password change, reset, suspension). */
function revokeAllTokens(userId) {
  bumpVersion.run(userId);
}

/**
 * The account a sign-in token belongs to, as { user, payload }, or null when
 * the token is not valid any more. Used for every API request and for the
 * community's live connections (realtime.js), so both follow the same rules.
 */
function userFromToken(token) {
  if (!token || typeof token !== 'string') return null;
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    if (payload.jti && isRevoked.get(payload.jti)) return null;
    const user = db.prepare(
      'SELECT id, email, role, name, phone, status, photo_path, created_at, token_version FROM users WHERE id = ?'
    ).get(payload.id);
    if (!user || Number(payload.tv || 0) !== Number(user.token_version || 0)) return null;
    let signedIn = false;
    if (user.status === 'active') {
      if (user.role === 'officer') {
        const off = db.prepare('SELECT is_active FROM officers WHERE user_id = ?').get(user.id);
        if (!off || off.is_active === 1) signedIn = true;
      } else {
        signedIn = true;
      }
    } else if (user.status === 'pending' && user.role !== 'officer') {
      // Preserve existing behavior where pending non-suspended users remain visible if needed
      signedIn = true;
    }
    if (!signedIn) return null;
    delete user.token_version;
    return { user, payload };
  } catch (_) { return null; /* invalid or expired token -> stay anonymous */ }
}

/** Attaches req.user when a valid token is present. Does not reject. */
function readToken(req, _res, next) {
  const header = req.headers.authorization || '';
  const found = userFromToken(header.startsWith('Bearer ') ? header.slice(7) : null);
  if (found) {
    req.user = found.user;
    req.tokenPayload = found.payload;
  }
  next();
}

function requireAuth(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Sign in to continue.' });
  next();
}

/** requireRole('admin') or requireRole('recruiter','admin') */
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Sign in to continue.' });
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'This area is not available for your account type.' });
    }
    next();
  };
}

/** Requires admin OR officer with the given module permission key. */
function requirePermission(permissionKey) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Sign in to continue.' });
    if (req.user.role === 'admin') return next();
    if (req.user.role === 'officer' && hasPermission(req.user, permissionKey)) return next();
    return res.status(403).json({ error: 'You do not have permission to perform this action.' });
  };
}

/** Recruiters must be approved by the placement cell before posting. */
function requireApprovedRecruiter(req, res, next) {
  if (req.user.role === 'admin') return next();
  if (req.user.status !== 'active') {
    return res.status(403).json({
      error: 'Your recruiter account is awaiting approval from the placement cell.'
    });
  }
  next();
}

module.exports = {
  sign, readToken, userFromToken, requireAuth, requireRole, requirePermission, requireApprovedRecruiter,
  revokeToken, revokeAllTokens
};
