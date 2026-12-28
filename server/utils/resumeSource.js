'use strict';
/**
 * The resume to analyse: an upload, pasted text, the file on the student's
 * profile, their saved resume builder page, or their profile details.
 * Returns { text, record?, warnings, source, name } or { error }.
 */
const fs = require('fs');
const db = require('../db');
const R = require('../../public/js/shared/resume_ats.js');
const { extractResumeText, layoutWarnings, buildTextFromPortalProfile } = require('./resumeParser');

const parseList = (raw) => { try { const v = JSON.parse(raw || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
const MIN = 40;

function savedBuilder(studentId) {
  const row = db.prepare('SELECT * FROM resume_records WHERE student_id = ?').get(studentId);
  return row && {
    ...row, template: row.template_style || row.template, education: parseList(row.education_json), projects: parseList(row.projects_json),
    experience: parseList(row.experience_json), certifications: parseList(row.certifications_json), achievements: parseList(row.achievements_json)
  };
}
/** The file on the profile, when it is really on disk. Demo accounts only have a name for one. */
function profileFile(studentId) {
  const s = db.prepare('SELECT resume_path, resume_name FROM students WHERE user_id = ?').get(studentId);
  return s?.resume_path && !s.resume_path.startsWith('seed://') && fs.existsSync(s.resume_path) ? { path: s.resume_path, name: s.resume_name || 'Profile resume' } : null;
}

function fromFile(path, name, source) {
  const text = extractResumeText(path);
  if (text.length < MIN) return { error: 'No text could be read from this file. It may be a scan or a picture. Export your resume from Word or Google Docs as a PDF and try again.' };
  return { text: text.slice(0, 30000), warnings: layoutWarnings(path), source, name };
}

const SOURCES = {
  file(studentId) {
    const f = profileFile(studentId);
    return f ? fromFile(f.path, f.name, 'file') : { error: 'There is no resume file on your profile.' };
  },
  builder(studentId) {
    const record = savedBuilder(studentId);
    return record ? { text: R.toText(record), record, warnings: [], source: 'builder', name: 'Resume builder' } : { error: 'You have not saved a resume in the resume builder yet.' };
  },
  profile(studentId) {
    const user = db.prepare('SELECT name, email, phone FROM users WHERE id = ?').get(studentId);
    const s = db.prepare('SELECT * FROM students WHERE user_id = ?').get(studentId) || {};
    const projects = db.prepare(`SELECT sp.title, sp.description, GROUP_CONCAT(pt.name, ', ') AS tech FROM student_projects sp LEFT JOIN project_technologies pt ON pt.project_id = sp.id WHERE sp.student_id = ? GROUP BY sp.id ORDER BY sp.id DESC`).all(studentId);
    // Only what the student or college entered. Nothing is filled in for them.
    const record = {
      full_name: user.name, email: user.email, phone: user.phone, summary: s.about, linkedin: s.linkedin, github: s.github, headline: s.target_role || '',
      education: s.programme || s.department ? [{ degree: [s.programme, s.department].filter(Boolean).join(' '), institution: 'M.E.S Kalladi College', period: s.batch_year ? String(s.batch_year) : '', score: s.cgpa ? `CGPA ${s.cgpa}` : '' }] : [],
      technical_skills: s.skills || '', projects, experience: [], certifications: String(s.certifications || '').split(/[,;\n]+/).map(x => x.trim()).filter(Boolean), achievements: []
    };
    const text = R.toText(record);
    return text.length < MIN ? { error: 'Your profile has too little to check yet. Add your skills, projects and education.' } : { text, record, warnings: [], source: 'profile', name: 'Profile details (not a resume)' };
  }
};

function loadResume(studentId, source, { file, text } = {}) {
  if (file) return fromFile(file.path, file.originalname, 'upload');
  if (source === 'text') return String(text || '').trim().length < MIN ? { error: 'Paste the text of your whole resume.' } : { text: String(text).slice(0, 30000), warnings: [], source: 'text', name: 'Pasted text' };
  if (Object.hasOwn(SOURCES, source)) return SOURCES[source](studentId);
  // No choice made: the most resume-like thing the student has.
  for (const key of ['file', 'builder', 'profile']) { const r = SOURCES[key](studentId); if (!r.error) return r; }
  return { error: 'There is no resume to check yet. Upload one, or build one in the resume builder.' };
}

const available = (studentId) => {
  const file = profileFile(studentId);
  return [file && { key: 'file', label: 'Resume on my profile', detail: file.name }, savedBuilder(studentId) && { key: 'builder', label: 'My resume builder page', detail: 'Last saved version' }, { key: 'profile', label: 'My profile details', detail: 'Not a resume, but shows what is missing' }].filter(Boolean);
};

module.exports = { loadResume, available, buildTextFromPortalProfile };
