'use strict';
require('dotenv').config();
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');
const DB_PATH = process.env.DB_PATH || path.join(ROOT, 'data', 'placement.db');

// Values that must never sign tokens: the old built-in fallback and the
// placeholder shipped in .env.example. Both are public.
const KNOWN_WEAK_SECRETS = new Set([
  'meskc-placement-dev-secret-change-me',
  'change-this-to-a-long-random-string'
]);

/**
 * The key that signs sign-in tokens. Uses JWT_SECRET when it is set to a
 * strong value. Otherwise generates a random key once and keeps it in
 * .jwt-secret next to the database, so sign-ins survive restarts without any
 * setup and nobody can forge a token from a value published in the source.
 */
function jwtSecret() {
  const fromEnv = (process.env.JWT_SECRET || '').trim();
  if (fromEnv) {
    if (KNOWN_WEAK_SECRETS.has(fromEnv) || fromEnv.length < 32) {
      throw new Error(
        'JWT_SECRET is a known placeholder or shorter than 32 characters. ' +
        'Set a long random value, or remove JWT_SECRET to have one generated automatically.'
      );
    }
    return fromEnv;
  }
  const file = path.join(path.dirname(DB_PATH), '.jwt-secret');
  try {
    const saved = fs.readFileSync(file, 'utf8').trim();
    if (saved.length >= 32 && !KNOWN_WEAK_SECRETS.has(saved)) return saved;
  } catch (_) { /* first start: no file yet */ }
  const generated = crypto.randomBytes(48).toString('base64url');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, generated + '\n', { mode: 0o600 });
  console.log(`  Generated a new sign-in key in ${file}`);
  return generated;
}

function cloudinary() {
  const env = (name) => (process.env[name] || '').trim();
  const [, key, secret, cloud] = /^cloudinary:\/\/([^:]+):([^@]+)@([^/?]+)/.exec(env('CLOUDINARY_URL')) || [];
  return {
    cloud: env('CLOUDINARY_CLOUD_NAME') || cloud || '',
    key: env('CLOUDINARY_API_KEY') || key || '',
    secret: env('CLOUDINARY_API_SECRET') || secret || '',
    folder: env('CLOUDINARY_FOLDER').replace(/[^\w/-]/g, '').replace(/^\/+|\/+$/g, '') || 'placement-portal'
  };
}

module.exports = {
  ROOT,
  PORT: Number(process.env.PORT || 4000),
  JWT_SECRET: jwtSecret(),
  JWT_EXPIRES: process.env.JWT_EXPIRES || '7d',
  DB_PATH,
  // Resolved to a full path: file serving needs one (BUG-039).
  UPLOAD_DIR: process.env.UPLOAD_DIR ? path.resolve(process.env.UPLOAD_DIR) : path.join(ROOT, 'uploads'),
  MAX_RESUME_MB: Number(process.env.MAX_RESUME_MB || 5),

  // The portal's public address, printed on Skill Academy certificates and in
  // their QR codes (for example https://placement.meskc.ac.in). When unset,
  // the address the approving officer used to reach the portal is used.
  PUBLIC_BASE_URL: (process.env.PUBLIC_BASE_URL || '').trim().replace(/\/+$/, ''),

  // Company logos and cover images. Accepts the single CLOUDINARY_URL that
  // Cloudinary shows, or the three separate values.
  CLOUDINARY: cloudinary(),
  IMAGE_SEARCH: { key: (process.env.BRAVE_SEARCH_API_KEY || '').trim() },

  COLLEGE: {
    name: 'M.E.S Kalladi College (Autonomous)',
    place: 'Mannarkkad, Palakkad, Kerala - 678583',
    accreditation: 'NAAC A++ | 4th Cycle CGPA 3.51',
    email: 'info@meskc.ac.in',
    phone: '04924 222 377',
    website: 'https://meskc.ac.in/'
  },

  // Departments sourced from the college website department listing.
  DEPARTMENTS: [
    'Computer Science', 'Computer Application', 'Data Science and Analytics',
    'Mathematics', 'Statistics', 'Physics', 'Chemistry', 'Botany', 'Zoology',
    'Forensic Science', 'Food Technology', 'Psychology',
    'Commerce', 'Business Administration',
    'Economics', 'History', 'Islamic History', 'Political Science',
    'Journalism and Mass Communication',
    'English', 'Hindi', 'Arabic', 'Malayalam',
    'Tourism and Hospitality Management', 'Dairy Science and Technology',
    'Physical Education'
  ],

  PROGRAMMES: [
    'FYUG (4 Year UG)', 'B.Sc', 'B.Com', 'BBA', 'BCA', 'BA',
    'M.Sc', 'M.Com', 'MA', 'Integrated PG', 'PhD'
  ],

  APPLICATION_STATUSES: [
    'applied', 'shortlisted', 'in_process', 'offered', 'hired', 'rejected', 'withdrawn', 'declined'
  ],

  DRIVE_STATUSES: ['draft', 'pending', 'open', 'closed', 'completed', 'rejected']
};
