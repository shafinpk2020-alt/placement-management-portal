'use strict';
/**
 * Figures for the Soft Skills Center, worked out from finished practice only.
 * Estimated scores (AI or rubric) and verified scores (answer key) are never mixed.
 */
const db = require('../db');
const { DIMENSIONS, DIM_KEYS } = require('./softSkillsEval');

const LEVELS = ['Beginner', 'Intermediate', 'Advanced'];
/** An overall score needs this many scored practices, so one lucky answer is not a profile. */
const MIN_SCORED = 3;
const PASS_MARK = 60;

const ACTIVITIES = {
  speaking: { label: 'English speaking coach', href: '#/soft-skills/speaking' },
  interview: { label: 'Interview practice', href: '#/soft-skills/interview' },
  gd: { label: 'Group discussion', href: '#/soft-skills/discussion' },
  public_speaking: { label: 'Public speaking', href: '#/soft-skills/public-speaking' },
  evaluator: { label: 'Communication check', href: '#/soft-skills/evaluator' },
  challenge: { label: 'Daily challenge', href: '#/soft-skills/challenges' },
  test: { label: 'Grammar and vocabulary test', href: '#/soft-skills/trainer' },
  readiness: { label: 'Interview readiness assessment', href: '#/soft-skills/readiness' },
  course: { label: 'Course', href: '#/soft-skills/academy' }
};
const AREAS = { grammar: 'Grammar', vocabulary: 'Vocabulary', workplace: 'Workplace skills' };

const parse = (raw, fallback) => { try { return JSON.parse(raw) ?? fallback; } catch { return fallback; } };
const mean = (a) => (a.length ? Math.round(a.reduce((s, x) => s + x, 0) / a.length) : null);
/** The campus day (India) of a stored UTC time. */
const localDay = (utc) => new Date(Date.parse(`${String(utc).replace(' ', 'T')}Z`) + 330 * 60000).toISOString().slice(0, 10);
const today = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
const addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

const q = {
  sessions: db.prepare("SELECT * FROM ss_sessions WHERE student_id = ? AND status = 'completed' ORDER BY completed_at, id"),
  lessons: db.prepare('SELECT completed_at FROM ss_lesson_progress WHERE student_id = ?'),
  topics: db.prepare(`SELECT qn.area, qn.topic, COUNT(*) AS total, SUM(a.is_correct) AS correct
    FROM ss_test_answers a JOIN ss_sessions s ON s.id = a.session_id JOIN ss_questions qn ON qn.id = a.question_id
    WHERE s.student_id = ? AND s.status = 'completed' GROUP BY qn.area, qn.topic`),
  mocks: db.prepare('SELECT * FROM interview_history WHERE student_id = ? ORDER BY recorded_at, id'),
  courses: db.prepare(`SELECT c.*, (SELECT COUNT(*) FROM ss_lessons l WHERE l.course_id = c.id) AS lessons,
      (SELECT COUNT(*) FROM ss_lesson_progress p JOIN ss_lessons l ON l.id = p.lesson_id WHERE l.course_id = c.id AND p.student_id = @me) AS lessons_done,
      (SELECT COUNT(*) FROM ss_questions x WHERE x.course_id = c.id AND x.is_active = 1) AS questions,
      (SELECT MAX(s.verified_score) FROM ss_sessions s WHERE s.course_id = c.id AND s.student_id = @me AND s.kind = 'test' AND s.status = 'completed') AS best_test
    FROM ss_courses c WHERE c.status = 'published' ORDER BY c.sort_order, c.id`)
};

function streaks(days) {
  const set = new Set(days);
  let current = 0;
  let from = set.has(today()) ? today() : addDays(today(), -1);
  while (set.has(from)) { current += 1; from = addDays(from, -1); }
  let best = 0;
  let run = 0;
  let prev = null;
  for (const d of [...set].sort()) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return { current, best, active_today: set.has(today()), days_active: set.size };
}

/** Courses with this student's progress. Finished means every lesson read and the test passed, if there is one. */
function coursesFor(studentId) {
  return q.courses.all({ me: studentId }).map(({ created_by, ...c }) => ({
    ...c, completed: c.lessons > 0 && c.lessons_done >= c.lessons && (!c.questions || (c.best_test ?? 0) >= PASS_MARK)
  }));
}

/** Averages of the latest five results for each skill, and how that compares with the five before. */
function dimensionsOf(scored) {
  return DIM_KEYS.map(key => {
    const values = scored.map(s => s.scores[key]).filter(v => typeof v === 'number');
    const score = mean(values.slice(-5));
    const before = mean(values.slice(-10, -5));
    return { key, label: DIMENSIONS[key], score, count: values.length, change: before === null ? null : score - before, first: mean(values.slice(0, 3)) };
  });
}

const DIM_ACTION = {
  fluency: ['speaking', 'Talk with the speaking coach using your microphone'],
  grammar: ['test', 'Take a short grammar test and read each explanation'],
  vocabulary: ['test', 'Take a vocabulary test, then reuse three new words'],
  structure: ['public_speaking', 'Give a one-minute talk with an opening, points and a close'],
  confidence: ['interview', 'Answer an interview question without "maybe" or "um"'],
  content: ['interview', 'Practise one interview question and cover every key point'],
  teamwork: ['gd', 'Join a group discussion and build on what others say']
};

function weaknessesOf(dims, topics, scored) {
  const out = dims.filter(d => d.score !== null && d.count >= 2 && d.score < 70)
    .map(d => ({ type: 'skill', key: d.key, label: d.label, score: d.score, source: 'estimated', evidence: `Average of your last ${Math.min(5, d.count)} evaluated practices`, action: DIM_ACTION[d.key][1], href: ACTIVITIES[DIM_ACTION[d.key][0]].href }));
  for (const t of topics) {
    const pct = Math.round((t.correct / t.total) * 100);
    if (t.total >= 3 && pct < 70) out.push({ type: 'topic', key: `${t.area}:${t.topic}`, label: `${AREAS[t.area]}: ${t.topic}`, score: pct, source: 'verified', evidence: `${t.correct} of ${t.total} test questions right`, action: 'Practise this topic again', href: t.area === 'workplace' ? ACTIVITIES.course.href : `${ACTIVITIES.test.href}?area=${t.area}&topic=${encodeURIComponent(t.topic)}` });
  }
  out.sort((a, b) => a.score - b.score);
  // Mistakes that keep coming back, whatever the score.
  const seen = new Map();
  for (const s of scored.slice(-15)) {
    for (const c of s.feedback.corrections || []) {
      const e = seen.get(c.rule) || { rule: c.rule, count: 0, example: c };
      e.count += 1;
      seen.set(c.rule, e);
    }
  }
  const habits = [...seen.values()].filter(e => e.count >= 2 && e.rule !== 'grammar').sort((a, b) => b.count - a.count).slice(0, 4);
  return { areas: out.slice(0, 6), habits };
}

function milestonesOf(sessions, courses) {
  const out = [];
  let best = null;
  let bestTest = null;
  for (const s of sessions) {
    const on = localDay(s.completed_at);
    if (s.est_score !== null) {
      if (best === null) out.push({ on, icon: 'play', title: 'First scored practice', detail: `${s.title}: ${s.est_score}% (estimated)` });
      else if (s.est_score >= best + 3) out.push({ on, icon: 'trend', title: `New best practice score: ${s.est_score}%`, detail: `${s.title}, up from ${best}% (estimated)` });
      best = Math.max(best ?? 0, s.est_score);
    }
    if (s.verified_score !== null) {
      if (s.verified_score >= 80 && (bestTest ?? 0) < 80) out.push({ on, icon: 'shield', title: `Scored ${s.verified_score}% in a marked test`, detail: `${s.title} (verified)` });
      bestTest = Math.max(bestTest ?? 0, s.verified_score);
    }
  }
  const finished = courses.filter(c => c.completed).length;
  if (finished) out.push({ on: null, icon: 'cap', title: `${finished} course${finished > 1 ? 's' : ''} finished`, detail: courses.filter(c => c.completed).map(c => c.title).join(', ') });
  return out.slice(-10).reverse();
}

function interviewStats(studentId, sessions) {
  const mocks = q.mocks.all(studentId).map(m => ({ on: localDay(m.recorded_at), id: m.interview_id, title: m.category_name, role: m.target_role, score: Math.round(m.overall_score), technical: Math.round(m.technical_score), communication: Math.round(m.communication_score), problem_solving: Math.round(m.problem_solving_score) }));
  const single = sessions.filter(s => s.kind === 'interview' && s.est_score !== null);
  const types = {};
  for (const s of single) (types[s.config.type || 'Your own question'] ||= []).push(s.est_score);
  const recent = mocks.slice(-5);
  return {
    mocks: mocks.slice(-12), mock_count: mocks.length,
    averages: recent.length ? { overall: mean(recent.map(m => m.score)), technical: mean(recent.map(m => m.technical)), communication: mean(recent.map(m => m.communication)), problem_solving: mean(recent.map(m => m.problem_solving)) } : null,
    question_count: single.length, question_average: mean(single.slice(-5).map(s => s.est_score)),
    by_type: Object.entries(types).map(([label, v]) => ({ label, count: v.length, average: mean(v) }))
  };
}

/** The band is set by the weaker of the two parts, so one cannot hide the other. */
function readinessBand(est, verified) {
  if (est === null || verified === null) return null;
  const low = Math.min(est, verified);
  return low >= 70 ? { key: 'ready', label: 'Interview ready' } : low >= 50 ? { key: 'near', label: 'Nearly ready' } : { key: 'practise', label: 'Needs more practice' };
}

function profile(studentId) {
  const sessions = q.sessions.all(studentId).map(s => ({ ...s, scores: parse(s.scores_json, {}), feedback: parse(s.feedback_json, {}), config: parse(s.config_json, {}) }));
  const lessonDays = q.lessons.all(studentId).map(l => localDay(l.completed_at));
  const scored = sessions.filter(s => s.est_score !== null);
  const tests = sessions.filter(s => s.verified_score !== null);
  const dims = dimensionsOf(scored);
  const topics = q.topics.all(studentId);
  const courses = coursesFor(studentId);
  const have = dims.filter(d => d.score !== null);
  const ready = [...sessions].reverse().find(s => s.kind === 'readiness');

  const perDay = new Map();
  for (const s of sessions) {
    const d = localDay(s.completed_at);
    const e = perDay.get(d) || { count: 0, minutes: 0 };
    e.count += 1;
    e.minutes += s.seconds / 60;
    perDay.set(d, e);
  }
  for (const d of lessonDays) { const e = perDay.get(d) || { count: 0, minutes: 0 }; e.count += 1; perDay.set(d, e); }
  // Twelve whole weeks, Monday first, ending with this one.
  const weekday = (new Date(`${today()}T00:00:00Z`).getUTCDay() + 6) % 7;
  const start = addDays(today(), -weekday - 77);
  const heat = [];
  for (let d = start; d <= today(); d = addDays(d, 1)) heat.push({ day: d, count: perDay.get(d)?.count || 0, minutes: Math.round(perDay.get(d)?.minutes || 0) });

  const weekAgo = addDays(today(), -6);
  const inWeek = sessions.filter(s => localDay(s.completed_at) >= weekAgo);
  const point = (s, score) => ({ on: localDay(s.completed_at), title: s.title, kind: s.kind, id: s.id, score });
  return {
    overall: scored.length >= MIN_SCORED ? mean(have.map(d => d.score)) : null,
    scored_count: scored.length, scored_needed: MIN_SCORED,
    evaluators: { ai: scored.filter(s => s.evaluator === 'ai').length, rubric: scored.filter(s => s.evaluator !== 'ai').length },
    verified: { score: mean(tests.slice(-5).map(s => s.verified_score)), tests: tests.length },
    topics: topics.map(t => ({ ...t, area_label: AREAS[t.area], pct: Math.round((t.correct / t.total) * 100) })),
    dimensions: dims,
    fluency: scored.filter(s => typeof s.scores.fluency === 'number').slice(-20).map(s => ({ ...point(s, s.scores.fluency), pace: s.feedback.stats?.pace ?? null })),
    timeline: scored.slice(-20).map(s => point(s, s.est_score)),
    tests: tests.slice(-20).map(s => point(s, s.verified_score)),
    heatmap: heat,
    streak: streaks([...perDay.keys()]),
    week: { sessions: inWeek.length, minutes: Math.round(inWeek.reduce((n, s) => n + s.seconds, 0) / 60) },
    total: { sessions: sessions.length, minutes: Math.round(sessions.reduce((n, s) => n + s.seconds, 0) / 60), words: sessions.reduce((n, s) => n + s.word_count, 0) },
    weaknesses: weaknessesOf(dims, topics, scored),
    milestones: milestonesOf(sessions, courses),
    interview: interviewStats(studentId, sessions),
    readiness: ready ? { id: ready.id, on: localDay(ready.completed_at), est: ready.est_score, verified: ready.verified_score, band: readinessBand(ready.est_score, ready.verified_score) } : null,
    courses: { total: courses.length, completed: courses.filter(c => c.completed).length },
    recent: [...sessions].reverse().slice(0, 8).map(listItem)
  };
}

const listItem = (s) => ({
  id: s.id, kind: s.kind, kind_label: ACTIVITIES[s.kind].label, title: s.title, mode: s.mode, est_score: s.est_score, verified_score: s.verified_score,
  evaluator: s.evaluator, status: s.status, started_at: s.started_at, completed_at: s.completed_at, word_count: s.word_count
});

/* ==========================================================================
   Counting work done: used by the roadmap and by assigned training
   ========================================================================== */
/** How often a student has done this since a moment, at or above a score if one is set. */
function timesDone(studentId, { kind, area, course_id: courseId, min_score: min }, since) {
  if (kind === 'course') return coursesFor(studentId).some(c => c.id === courseId && c.completed) ? 1 : 0;
  // A question sent back unscored does not count as practice.
  const col = kind === 'test' ? 'verified_score' : 'est_score';
  const n = db.prepare(`SELECT COUNT(*) AS n FROM ss_sessions WHERE student_id = ? AND kind = ? AND status = 'completed' AND completed_at >= ?
    AND ${col} IS NOT NULL AND ${col} >= ? ${area ? 'AND area = ?' : ''}`).get(...[studentId, kind, since, min || 0, ...(area ? [area] : [])]).n;
  if (kind !== 'interview') return n;
  return n + db.prepare('SELECT COUNT(*) AS n FROM interview_history WHERE student_id = ? AND recorded_at >= ? AND overall_score >= ?').get(studentId, since, min || 0).n;
}

function assignmentStatus(a, studentId) {
  const done = Math.min(a.times, timesDone(studentId, a, a.created_at));
  const finished = done >= a.times;
  return { done, times: a.times, finished, overdue: !finished && !!a.due_date && a.due_date < today() };
}

const activityLabel = (a) => (a.kind === 'course' ? db.prepare('SELECT title FROM ss_courses WHERE id = ?').get(a.course_id)?.title || 'Course' : a.kind === 'test' && a.area ? `${AREAS[a.area]} test` : ACTIVITIES[a.kind].label);
const activityHref = (a) => (a.kind === 'course' ? `${ACTIVITIES.course.href}/${a.course_id}` : a.kind === 'test' && a.area ? `${ACTIVITIES.test.href}?area=${a.area}` : ACTIVITIES[a.kind].href);

function assignmentsFor(studentId) {
  return db.prepare(`SELECT a.* FROM ss_assignments a JOIN ss_assignment_students x ON x.assignment_id = a.id
    WHERE x.student_id = ? ORDER BY a.due_date IS NULL, a.due_date, a.id DESC`).all(studentId)
    .map(a => ({ id: a.id, title: a.title, note: a.note, due_date: a.due_date, min_score: a.min_score, activity: activityLabel(a), href: activityHref(a), ...assignmentStatus(a, studentId) }));
}

/* ==========================================================================
   Personal roadmap: four weeks, built from this student's own results
   ========================================================================== */
const GOALS = {
  placement: { label: 'Be ready for placement interviews', core: ['interview', 'readiness', 'gd'] },
  english: { label: 'Speak English fluently', core: ['speaking', 'test', 'challenge'] },
  presenting: { label: 'Present with confidence', core: ['public_speaking', 'evaluator', 'speaking'] },
  teamwork: { label: 'Work well in a team', core: ['gd', 'challenge', 'course'] }
};
const STEP_TITLE = {
  speaking: 'Hold a conversation with the speaking coach', interview: 'Practise interview questions', gd: 'Take part in a group discussion', public_speaking: 'Give a short talk',
  evaluator: 'Check an email or message you wrote', challenge: 'Complete daily challenges', readiness: 'Take the interview readiness assessment', test: 'Take a marked test'
};

function buildPlan(studentId, goal) {
  const p = profile(studentId);
  const weak = p.weaknesses.areas;
  const queue = weak.map(w => {
    if (w.type === 'topic') { const [area] = w.key.split(':'); return area === 'workplace' ? null : { kind: 'test', area, why: `${w.label}: ${w.evidence.toLowerCase()}` }; }
    const kind = DIM_ACTION[w.key][0];
    return { kind, area: kind === 'test' ? w.key : null, why: `${w.label} is at ${w.score}% (estimated)` };
  }).filter(Boolean);
  const courses = coursesFor(studentId).filter(c => !c.completed);
  const why = `Part of your goal: ${GOALS[goal].label.toLowerCase()}`;
  const steps = [];
  for (let week = 1; week <= 4; week += 1) {
    const used = new Set();
    const add = (s) => {
      const id = `${s.kind}:${s.area || s.course_id || ''}`;
      if (used.has(id)) return;
      used.add(id);
      steps.push({ week, kind: s.kind, area: s.area || null, course_id: s.course_id || null, times: s.times || 1, title: s.title || (s.kind === 'test' && s.area ? `Take a ${AREAS[s.area].toLowerCase()} test` : STEP_TITLE[s.kind]), why: s.why || why });
    };
    // The weakest skill comes back every week; the others take turns.
    if (queue[0] && week % 2) add(queue[0]);
    if (queue.length > 1) add(queue[1 + ((week - 1) % (queue.length - 1))]);
    const core = GOALS[goal].core.filter(k => k !== 'course' && k !== 'readiness');
    add({ kind: core[(week - 1) % core.length], times: week > 2 ? 2 : 1 });
    if (courses[week - 1]) add({ kind: 'course', course_id: courses[week - 1].id, title: `Finish the course "${courses[week - 1].title}"`, why: `Builds ${courses[week - 1].skill.toLowerCase()}` });
    add({ kind: 'challenge', times: 3, why: 'Short daily practice builds a habit' });
    if (week === 1 && !p.verified.tests) add({ kind: 'test', area: 'grammar', why: 'Gives your plan a marked starting point' });
    if (week === 4) add({ kind: 'readiness', why: 'Shows how far you have come' });
  }
  return steps;
}

/** The saved plan with ticks. Ticks come from finished practice, never from a click. */
function planFor(studentId) {
  const row = db.prepare('SELECT * FROM ss_plans WHERE student_id = ?').get(studentId);
  if (!row) return null;
  const taken = {};
  const steps = parse(row.steps_json, []).map(s => {
    const key = `${s.kind}:${s.area || ''}:${s.course_id || ''}`;
    const have = timesDone(studentId, s, row.created_at) - (taken[key] || 0);
    const done = Math.max(0, Math.min(s.times, have));
    taken[key] = (taken[key] || 0) + s.times;
    return { ...s, done, finished: done >= s.times, activity: ACTIVITIES[s.kind].label, href: activityHref(s) };
  });
  const finished = steps.filter(s => s.finished).length;
  return { goal: row.goal, goal_label: GOALS[row.goal]?.label || row.goal, created_at: row.created_at, steps, finished, total: steps.length, pct: steps.length ? Math.round((finished / steps.length) * 100) : 0 };
}

/** A plain summary of the figures, used when no AI provider is set. */
function plainSummary(p) {
  if (p.overall === null) return `There are ${p.scored_count} scored practices so far. An overall estimate appears after ${p.scored_needed}.`;
  const by = p.dimensions.filter(d => d.score !== null).sort((a, b) => b.score - a.score);
  const low = by[by.length - 1];
  const up = p.dimensions.filter(d => d.change !== null && d.change >= 3).sort((a, b) => b.change - a.change)[0];
  return [
    `Your practice estimate is ${p.overall}%, from ${p.scored_count} scored activities.`,
    `Your strongest skill is ${by[0].label.toLowerCase()} (${by[0].score}%), and ${low.label.toLowerCase()} (${low.score}%) needs the most attention.`,
    up ? `${up.label} has risen by ${up.change} points compared with your earlier practice.` : null,
    p.verified.score !== null ? `In marked tests you average ${p.verified.score}% (verified).` : 'You have not taken a marked test yet, so none of these figures are verified.',
    p.streak.current > 1 ? `You have practised ${p.streak.current} days in a row.` : null,
    p.weaknesses.areas[0] ? `Next, work on ${p.weaknesses.areas[0].label.toLowerCase()}: ${p.weaknesses.areas[0].action.toLowerCase()}.` : 'Next step: try a harder level to keep improving.'
  ].filter(Boolean).join(' ');
}

/* ==========================================================================
   Staff view: scores and activity, never what a student wrote or said
   ========================================================================== */
function cohort({ department, batch, search } = {}) {
  const where = ["u.role = 'student'", "u.status = 'active'"];
  const args = [];
  if (department) { where.push('s.department = ?'); args.push(department); }
  if (batch) { where.push('s.batch_year = ?'); args.push(Number(batch)); }
  if (search) { where.push("(u.name LIKE ? ESCAPE '\\' OR s.roll_no LIKE ? ESCAPE '\\')"); const like = `%${search.replace(/[\\%_]/g, '\\$&')}%`; args.push(like, like); }
  const students = db.prepare(`SELECT u.id, u.name, s.roll_no, s.department, s.programme, s.batch_year FROM users u JOIN students s ON s.user_id = u.id WHERE ${where.join(' AND ')} ORDER BY u.name`).all(...args);
  const by = new Map(students.map(s => [s.id, { ...s, scored: [], tests: [], sessions: 0, seconds: 0, last: null, days: [] }]));
  for (const r of db.prepare("SELECT student_id, est_score, verified_score, scores_json, seconds, completed_at FROM ss_sessions WHERE status = 'completed' ORDER BY completed_at, id").iterate()) {
    const s = by.get(r.student_id);
    if (!s) continue;
    s.sessions += 1;
    s.seconds += r.seconds;
    s.last = r.completed_at;
    s.days.push(localDay(r.completed_at));
    if (r.est_score !== null) s.scored.push({ scores: parse(r.scores_json, {}) });
    if (r.verified_score !== null) s.tests.push(r.verified_score);
  }
  return [...by.values()].map(({ scored, tests, seconds, days, ...s }) => {
    const dims = dimensionsOf(scored).filter(d => d.score !== null);
    return {
      ...s, minutes: Math.round(seconds / 60), last_active: s.last, scored_count: scored.length,
      estimated: scored.length >= MIN_SCORED ? mean(dims.map(d => d.score)) : null,
      verified: mean(tests.slice(-5)), tests: tests.length,
      dimensions: Object.fromEntries(dims.map(d => [d.key, d.score])),
      active_30: days.some(d => d >= addDays(today(), -29)),
      weakest: scored.length >= MIN_SCORED ? [...dims].sort((a, b) => a.score - b.score)[0]?.label || null : null
    };
  });
}

function departments(rows) {
  const by = {};
  for (const r of rows) (by[r.department || 'Not stated'] ||= []).push(r);
  return Object.entries(by).map(([department, list]) => ({
    department, students: list.length, active: list.filter(s => s.sessions).length, sessions: list.reduce((n, s) => n + s.sessions, 0),
    estimated: mean(list.map(s => s.estimated).filter(v => v !== null)), estimated_students: list.filter(s => s.estimated !== null).length,
    verified: mean(list.map(s => s.verified).filter(v => v !== null)), verified_students: list.filter(s => s.verified !== null).length
  })).sort((a, b) => b.active - a.active || a.department.localeCompare(b.department));
}

const dimensionAverages = (rows) => DIM_KEYS.map(key => {
  const v = rows.map(r => r.dimensions[key]).filter(x => x !== undefined);
  return { key, label: DIMENSIONS[key], score: mean(v), students: v.length };
});

module.exports = {
  LEVELS, ACTIVITIES, AREAS, GOALS, PASS_MARK, MIN_SCORED, parse, mean, localDay, today, addDays, profile, listItem, coursesFor, readinessBand,
  assignmentStatus, assignmentsFor, activityLabel, buildPlan, planFor, plainSummary, cohort, departments, dimensionAverages
};
