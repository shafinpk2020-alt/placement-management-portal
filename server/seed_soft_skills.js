'use strict';
/**
 * Adds the Soft Skills Center's starter content once (marked in
 * officer_activity_logs), so staff edits and deletions are never undone.
 * No student results are ever seeded: every score comes from real practice.
 */
const db = require('./db');
const C = require('./seed_soft_skills_content');
const MORE_COURSES = require('./seed_soft_skills_courses2');

const ACTION = 'soft_skills_content_seeded';
const ACTION_COURSES_2 = 'soft_skills_courses_2_seeded';
const seeded = (action) => !!db.prepare('SELECT 1 FROM officer_activity_logs WHERE action = ?').get(action);

function seedStarterContent() {
  if (seeded(ACTION)) return false;
  const content = db.prepare('INSERT INTO ss_content (kind, title, level, prompt, details_json) VALUES (?, ?, ?, ?, ?)');
  const question = db.prepare('INSERT INTO ss_questions (area, course_id, topic, level, question, options_json, answer_index, explanation) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  const course = db.prepare("INSERT INTO ss_courses (title, skill, level, description, icon, status, sort_order) VALUES (?, ?, ?, ?, ?, 'published', ?)");
  const lesson = db.prepare('INSERT INTO ss_lessons (course_id, title, minutes, body, try_it, sort_order) VALUES (?, ?, ?, ?, ?, ?)');
  const resource = db.prepare("INSERT INTO ss_resources (title, skill, type, level, summary, body, url, status) VALUES (?, ?, ?, ?, ?, ?, ?, 'published')");
  const add = (kind, title, level, prompt, details) => content.run(kind, title, level, prompt, JSON.stringify(details));
  // The content file lists the right answer first; stored positions vary.
  let n = 0;
  const ask = (area, courseId, [topic, level, text, options, why]) => {
    const at = n % options.length;
    n += 1;
    const [right, ...wrong] = options;
    question.run(area, courseId, topic, level, text, JSON.stringify([...wrong.slice(0, at), right, ...wrong.slice(at)]), at, why);
  };

  db.transaction(() => {
    C.SPEAKING.forEach(([title, level, prompt, opening, questions, closing]) => add('speaking', title, level, prompt, { opening, questions, closing }));
    C.INTERVIEW.forEach(([title, level, type, prompt, points, sample]) => add('interview', title, level, prompt, { type, points: C.withSignals(points), sample }));
    C.GD.forEach(([title, level, prompt, pro, con]) => add('gd', title, level, prompt, { pro, con }));
    C.SPEECH.forEach(([title, level, prompt, minutes, points]) => add('public_speaking', title, level, prompt, { minutes, points: C.withSignals(points) }));
    C.CHALLENGES.forEach(([slot, title, prompt, points]) => add('challenge', title, 'Beginner', prompt, { slot, points: C.withSignals(points) }));
    C.READINESS.forEach(([title, prompt, points]) => add('readiness', title, 'Intermediate', prompt, { points: C.withSignals(points) }));
    C.GRAMMAR.forEach(q => ask('grammar', null, q));
    C.VOCABULARY.forEach(q => ask('vocabulary', null, q));
    C.COURSES.forEach((c, i) => {
      const id = course.run(c.title, c.skill, c.level, c.description, c.icon, i).lastInsertRowid;
      c.lessons.forEach(([title, minutes, body, tryIt], k) => lesson.run(id, title, minutes, body, tryIt, k));
      c.questions.forEach(q => ask('workplace', id, q));
    });
    C.RESOURCES.forEach(r => resource.run(...r));
    db.prepare(`INSERT INTO officer_activity_logs (actor_id, actor_role, action, entity_type, entity_id, summary)
                VALUES (NULL, 'system', ?, 'soft_skills', NULL, 'Added the starter content of the Soft Skills Center')`).run(ACTION);
  })();
  return true;
}

/** The second set of courses. A title that staff already use is left alone. */
function seedMoreCourses() {
  if (seeded(ACTION_COURSES_2)) return false;
  const exists = db.prepare('SELECT 1 FROM ss_courses WHERE title = ?');
  const course = db.prepare("INSERT INTO ss_courses (title, skill, level, description, icon, status, sort_order) VALUES (?, ?, ?, ?, ?, 'published', (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM ss_courses))");
  const lesson = db.prepare('INSERT INTO ss_lessons (course_id, title, minutes, body, try_it, sort_order) VALUES (?, ?, ?, ?, ?, ?)');
  const question = db.prepare("INSERT INTO ss_questions (area, course_id, topic, level, question, options_json, answer_index, explanation) VALUES ('workplace', ?, ?, ?, ?, ?, ?, ?)");
  db.transaction(() => {
    let n = 0;
    let added = 0;
    for (const c of MORE_COURSES) {
      if (exists.get(c.title)) continue;
      const id = course.run(c.title, c.skill, c.level, c.description, c.icon).lastInsertRowid;
      c.lessons.forEach(([title, minutes, body, tryIt], k) => lesson.run(id, title, minutes, body, tryIt, k));
      for (const [topic, level, text, [right, ...wrong], why] of c.questions) {
        const at = n % (wrong.length + 1);
        n += 1;
        question.run(id, topic, level, text, JSON.stringify([...wrong.slice(0, at), right, ...wrong.slice(at)]), at, why);
      }
      added += 1;
    }
    db.prepare(`INSERT INTO officer_activity_logs (actor_id, actor_role, action, entity_type, entity_id, summary)
                VALUES (NULL, 'system', ?, 'soft_skills', NULL, ?)`).run(ACTION_COURSES_2, `Added ${added} more soft skills courses`);
  })();
  return true;
}

function ensureSoftSkillsSeeded() {
  const first = seedStarterContent();
  const more = seedMoreCourses();
  return first || more;
}

module.exports = { ensureSoftSkillsSeeded };
