'use strict';
/** Where a student can learn one skill inside this portal. Only things that exist and are published. */
const db = require('../db');
const { SPELLINGS_OF } = require('./skillWords');

const parseList = (raw) => { try { const v = JSON.parse(raw || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };

const q = {
  courses: db.prepare("SELECT id, title, category, level, duration_hours, outcomes_json FROM courses WHERE status = 'published' ORDER BY id"),
  modules: db.prepare("SELECT course_id, title FROM course_modules WHERE status = 'published' ORDER BY course_id, sort_order"),
  soft: db.prepare("SELECT id, title, skill, level FROM ss_courses WHERE status = 'published' ORDER BY sort_order"),
  links: db.prepare("SELECT id, title, category, url FROM learning_links WHERE status = 'published' AND is_visible = 1 ORDER BY is_recommended DESC, id"),
  resources: db.prepare("SELECT id, title, category FROM career_resources WHERE status = 'published' AND is_visible = 1 ORDER BY is_recommended DESC, id"),
  tests: db.prepare(`SELECT a.id, a.title, c.name AS category FROM assessments a JOIN assessment_categories c ON c.id = a.category_id
    WHERE a.status = 'published' AND a.is_available = 1 AND (a.end_at IS NULL OR datetime(a.end_at) > datetime('now')) ORDER BY a.id`)
};

/** Everything once, so many skills can be looked up without asking the database again. */
function library() {
  const modules = q.modules.all();
  return {
    courses: q.courses.all().map(c => ({ ...c, modules: modules.filter(m => m.course_id === c.id).map(m => m.title), outcomes: parseList(c.outcomes_json).map(String) })),
    soft: q.soft.all(), links: q.links.all(), resources: q.resources.all(), tests: q.tests.all()
  };
}

function learningFor(skill, lib = library()) {
  const says = SPELLINGS_OF(skill);
  const out = [];
  // A course named after the skill comes before one that teaches it in a module, or only mentions it.
  const courses = lib.courses.map(c => {
    const part = c.modules.find(says);
    return [c, says(`${c.title} ${c.category}`) ? 3 : part ? 2 : c.outcomes.some(says) ? 1 : 0, part];
  }).filter(x => x[1]).sort((a, b) => b[1] - a[1]);
  for (const [c, , part] of courses.slice(0, 2)) out.push({ kind: 'course', title: c.title, subtitle: part || `${c.duration_hours} hours`, href: `#/academy/courses/${c.id}` });
  const soft = lib.soft.find(c => says(`${c.title} ${c.skill}`));
  if (soft) out.push({ kind: 'soft_course', title: soft.title, subtitle: 'Soft skills course', href: `#/soft-skills/academy/${soft.id}` });
  const link = lib.links.find(l => says(`${l.title} ${l.category}`));
  if (link) out.push({ kind: 'link', title: link.title, subtitle: link.category, href: '#/career/links' });
  const res = lib.resources.find(r => says(`${r.title} ${r.category}`));
  if (res) out.push({ kind: 'resource', title: res.title, subtitle: res.category, href: '#/career/resources' });
  const t = lib.tests.find(x => says(`${x.title} ${x.category}`));
  if (t) out.push({ kind: 'test', title: t.title, subtitle: 'Test yourself', href: `#/assessments/${t.id}` });
  return out;
}

module.exports = { learningFor, library };
