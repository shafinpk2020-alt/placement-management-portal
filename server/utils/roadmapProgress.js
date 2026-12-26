'use strict';
/**
 * A student's progress on career roadmaps, and what the portal has to help with each phase.
 * A finished phase is remembered by its title, so staff can reorder or add phases
 * without moving a student's ticks.
 */
const db = require('../db');
const { hasWords } = require('./recommender');

const parseList = (raw) => { try { const v = JSON.parse(raw || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };

/** One name per phase. A repeated title gets a number, so each can be ticked by itself. */
function phaseKeys(steps) {
  const seen = {};
  return steps.map(s => {
    const title = String(s?.title || 'Phase').trim();
    seen[title] = (seen[title] || 0) + 1;
    return seen[title] > 1 ? `${title} #${seen[title]}` : title;
  });
}

function describe(row, steps) {
  if (!row) return null;
  const saved = new Set(parseList(row.done_json));
  const done = phaseKeys(steps).map((k, i) => (saved.has(k) ? i : -1)).filter(i => i >= 0);
  return { started_at: row.started_at, updated_at: row.updated_at, done, total: steps.length, finished: steps.length > 0 && done.length === steps.length };
}

const rowFor = (studentId, roadmapId) => db.prepare('SELECT * FROM roadmap_progress WHERE student_id = ? AND roadmap_id = ?').get(studentId, roadmapId);

/** Puts `progress` on every roadmap the student has started. */
function addProgress(studentId, roadmaps) {
  const rows = new Map(db.prepare('SELECT * FROM roadmap_progress WHERE student_id = ?').all(studentId).map(r => [r.roadmap_id, r]));
  for (const r of roadmaps) r.progress = describe(rows.get(r.id), r.steps);
}

function start(studentId, roadmap) {
  db.prepare('INSERT INTO roadmap_progress (student_id, roadmap_id) VALUES (?, ?) ON CONFLICT DO NOTHING').run(studentId, roadmap.id);
  return describe(rowFor(studentId, roadmap.id), roadmap.steps);
}

function setPhase(studentId, roadmap, index, done) {
  const key = phaseKeys(roadmap.steps)[index];
  db.transaction(() => {
    const saved = new Set(parseList(rowFor(studentId, roadmap.id).done_json));
    if (done) saved.add(key); else saved.delete(key);
    db.prepare("UPDATE roadmap_progress SET done_json = ?, updated_at = datetime('now') WHERE student_id = ? AND roadmap_id = ?")
      .run(JSON.stringify([...saved]), studentId, roadmap.id);
  })();
  return describe(rowFor(studentId, roadmap.id), roadmap.steps);
}

const stop = (studentId, roadmapId) => db.prepare('DELETE FROM roadmap_progress WHERE student_id = ? AND roadmap_id = ?').run(studentId, roadmapId);

/* ----------------------------------------------- what to use for each phase */

// These words appear in many unrelated titles, so they say nothing about a course.
const TOO_GENERAL = new Set(['collections', 'communication', 'testing', 'portfolio', 'presentation', 'research', 'complexity']);
// A test whose title uses a wider name than the skill.
const TEST_NAMES = { html: 'web development', css: 'web development', javascript: 'web development', grammar: 'verbal ability', 'mock tests': 'general aptitude' };
const WIDER = { 'linux cli': 'linux', 'tcp/ip': 'networking' };
const LANGUAGES = ['python', 'javascript', 'java'];
const PROBLEM_SKILLS = ['dsa', 'algorithms', 'data structures'];

/** "Python 3" and "HTML5" are python and html; "PostgreSQL / SQLite" is two skills. */
const plain = (skill) => String(skill).toLowerCase().split(' / ')
  .map(s => s.replace(/\s+(es)?\d+\+?$/, '').replace(/^(html|css)\d$/, '$1').trim()).filter(Boolean).map(s => WIDER[s] || s);
const letters = (s) => String(s || '').toLowerCase().replace(/[^a-z]/g, '');

/** Puts `links` on every phase: a course, up to two tests and a coding challenge, only where one really fits. */
function addLinks(studentId, roadmaps) {
  const modules = db.prepare("SELECT course_id, title FROM course_modules WHERE status = 'published'").all();
  const courses = db.prepare("SELECT id, title, category, outcomes_json FROM courses WHERE status = 'published' ORDER BY id").all()
    .map(c => ({ ...c, text: [c.title, c.category, ...modules.filter(m => m.course_id === c.id).map(m => m.title), ...parseList(c.outcomes_json)].join('. ') }));
  const tests = db.prepare(`SELECT a.id, a.title, c.name AS category FROM assessments a JOIN assessment_categories c ON c.id = a.category_id
    WHERE a.status = 'published' AND a.is_available = 1 AND (a.end_at IS NULL OR datetime(a.end_at) > datetime('now')) ORDER BY a.id`).all();
  const challenges = db.prepare(`SELECT id, title, supported_languages FROM coding_questions q
    WHERE status = 'published' AND is_active = 1
      AND NOT EXISTS (SELECT 1 FROM coding_submissions s WHERE s.question_id = q.id AND s.student_id = ? AND s.status = 'accepted')
    ORDER BY CASE difficulty WHEN 'Easy' THEN 1 WHEN 'Medium' THEN 2 ELSE 3 END, id`).all(studentId);

  for (const r of roadmaps) {
    const used = new Set(); // each phase gets its own challenge
    for (const step of r.steps) {
      const skills = [...new Set((Array.isArray(step?.skills) ? step.skills : []).flatMap(plain))];
      const links = [];

      const telling = skills.filter(s => !TOO_GENERAL.has(s));
      const best = courses
        .map(c => [c, telling.filter(s => hasWords(c.text, s)).length])
        .filter(([, n]) => n)
        .map(([c, n]) => [c, n + (r.role_track && letters(c.title + c.category).includes(letters(r.role_track)) ? 0.5 : 0)])
        .sort((a, b) => b[1] - a[1])[0]?.[0];
      if (best) {
        const part = modules.find(m => m.course_id === best.id && telling.some(s => hasWords(m.title, s)));
        links.push({ kind: 'course', title: best.title, part: part?.title || null, href: `#/academy/courses/${best.id}` });
      }

      tests.filter(t => telling.some(s => hasWords(`${t.title}. ${t.category}`, TEST_NAMES[s] || s))).slice(0, 2)
        .forEach(t => links.push({ kind: 'test', title: t.title, href: `#/assessments/${t.id}` }));

      const language = LANGUAGES.find(l => skills.includes(l));
      if (language || PROBLEM_SKILLS.some(s => skills.includes(s))) {
        const c = challenges.find(q => !used.has(q.id) && (!language || parseList(q.supported_languages).includes(language)));
        if (c) { used.add(c.id); links.push({ kind: 'challenge', title: c.title, href: `#/coding/problems/${c.id}` }); }
      }
      step.links = links;
    }
  }
}

module.exports = { addProgress, addLinks, start, setPhase, stop, describe, phaseKeys };
