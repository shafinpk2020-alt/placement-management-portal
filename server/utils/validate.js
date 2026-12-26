'use strict';
/**
 * Small, shared checks for free-text input. Each returns { value } with the
 * cleaned value, or { error } with a message fit to show the user.
 */

const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/** A person's or company's name: a string of 2 to 100 characters after trimming. */
function cleanName(raw, label = 'Name') {
  if (raw === undefined || raw === null || raw === '') return { error: `${label} is required.` };
  if (typeof raw !== 'string') return { error: `${label} must be text.` };
  const value = raw.replace(CONTROL_CHARS, '').replace(/\s+/g, ' ').trim();
  if (value.length < 2) return { error: `${label} must be at least 2 characters.` };
  if (value.length > 100) return { error: `${label} must be 100 characters or fewer.` };
  if (!/\p{L}/u.test(value)) return { error: `${label} must contain letters.` };
  return { value };
}

/**
 * Optional free text with a length cap. Missing, null or blank gives ''.
 * Numbers are accepted and turned into text; objects and arrays are refused.
 */
function cleanText(raw, label, max) {
  if (raw === undefined || raw === null) return { value: '' };
  if (typeof raw === 'number' && Number.isFinite(raw)) raw = String(raw);
  if (typeof raw !== 'string') return { error: `${label} must be text.` };
  const value = raw.replace(CONTROL_CHARS, '').trim();
  if (value.length > max) return { error: `${label} must be ${max} characters or fewer.` };
  return { value };
}

/**
 * An optional web address. Blank gives ''. Otherwise it must be a full
 * http(s) address; "github.com/x" gets https:// added. Anything else, such as
 * javascript: links, is refused (BUG-024).
 */
function cleanUrl(raw, label, max = 300) {
  if (raw === undefined || raw === null) return { value: '' };
  if (typeof raw !== 'string') return { error: `${label} must be a web address.` };
  let s = raw.trim();
  if (!s) return { value: '' };
  if (s.length > max) return { error: `${label} must be ${max} characters or fewer.` };
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = 'https://' + s;
  try {
    const u = new URL(s);
    if (!['http:', 'https:'].includes(u.protocol) || !u.hostname.includes('.')) throw new Error('bad');
    return { value: u.toString() };
  } catch (_) {
    return { error: `${label} must be a web address starting with https://` };
  }
}

/**
 * Rules for a NEW password (BUG-033): 8 to 72 bytes (bcrypt ignores anything
 * past 72), at least one letter and one number, not a well-known password,
 * not the email address. Existing passwords are not affected.
 * Returns an error message or null.
 */
const COMMON_PASSWORDS = new Set([
  'password', 'password1', 'password123', '12345678', '123456789', '1234567890', 'qwerty123',
  'qwertyuiop', 'abc12345', 'iloveyou1', 'welcome1', 'welcome123', 'admin123', 'letmein1',
  'passw0rd', 'p@ssw0rd', 'india123', 'kerala123', 'student123', 'college123', 'changeme1'
]);
function passwordError(pw, { email } = {}) {
  if (typeof pw !== 'string' || !pw) return 'Enter a password.';
  if (pw.length < 8) return 'Password must be at least 8 characters.';
  if (Buffer.byteLength(pw, 'utf8') > 72) return 'Password must be 72 characters or fewer.';
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return 'Password must include at least one letter and one number.';
  if (COMMON_PASSWORDS.has(pw.toLowerCase())) return 'That password is too common. Choose another.';
  if (email && pw.toLowerCase() === String(email).trim().toLowerCase()) return 'Password cannot be your email address.';
  return null;
}

const fieldLabel = (key) => {
  const s = key.replace(/_/g, ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
};

/**
 * Middleware that checks the types of body fields before the route uses them,
 * so a wrong type gets a clear 400 instead of failing in the code or database.
 *   text:    must be text. A number becomes text; a missing or null field passes.
 *   numbers: must be a number, or text that reads as one. Blank or missing passes.
 *   choices: { field: [allowed values] }. Blank or missing passes.
 *   objects: a list, when given, may hold only objects.
 * Whether a field is required, and its range, stay with the route.
 */
function checkBody({ text = [], numbers = [], choices = {}, objects = [] }) {
  return (req, res, next) => {
    const body = req.body || {};
    const refuse = (key, what) => res.status(400).json({ error: `${fieldLabel(key)} must be ${what}.` });
    for (const key of text) {
      const v = body[key];
      if (v === undefined || v === null || typeof v === 'string') continue;
      if (typeof v !== 'number' || !Number.isFinite(v)) return refuse(key, 'text');
      body[key] = String(v);
    }
    for (const key of numbers) {
      const v = body[key];
      if (v === undefined || v === null || v === '') continue;
      if (!['number', 'string'].includes(typeof v) || !Number.isFinite(Number(v))) return refuse(key.replace(/_id$/, ''), 'a number');
    }
    for (const [key, allowed] of Object.entries(choices)) {
      if (body[key] && !allowed.includes(body[key])) return refuse(key, `one of: ${allowed.join(', ')}`);
    }
    for (const key of objects) {
      const v = body[key];
      if (Array.isArray(v) && v.some(x => !x || typeof x !== 'object' || Array.isArray(x))) return refuse(key, 'a list of items with named fields');
    }
    return next();
  };
}

module.exports = { cleanName, cleanText, cleanUrl, passwordError, checkBody };
