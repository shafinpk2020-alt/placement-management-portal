'use strict';
/**
 * Soft Skills Center, student side.
 *
 *   practice      one answer marked at once: interview, public speaking, daily challenge, communication check
 *   conversations several turns, marked at the end: speaking coach, group discussion
 *   tests         multiple choice, timed and marked against the answer key: verified scores
 *   readiness     a test plus three answers: one verified and one estimated score, kept apart
 */
const express = require('express');
const rateLimit = require('express-rate-limit');
const db = require('../db');
const { requireRole } = require('../middleware/auth');
const { checkBody } = require('../utils/validate');
const { aiStatus: serviceStatus, canAsk } = require('../utils/ai');
const E = require('../utils/softSkillsEval');
const S = require('../utils/softSkills');
const { buildReportPdf } = require('../utils/softSkillsReport');

const router = express.Router();
router.use(requireRole('student'));

const limiter = rateLimit({
  windowMs: 60 * 1000, max: 30, standardHeaders: true, legacyHeaders: false,
  keyGenerator: (req) => `soft-skills:${req.user.id}`,
  message: { error: 'You are going very fast. Wait a minute and try again.' }
});

const { parse } = S;
const MAX_TEXT = 6000;
const GD_TURNS = 5;
const TEAM = ['Priya', 'Rahul', 'Fathima'];
const GRACE_SECONDS = 45;

const contentById = db.prepare('SELECT * FROM ss_content WHERE id = ? AND kind = ? AND is_active = 1');
const mine = (id, userId) => db.prepare('SELECT * FROM ss_sessions WHERE id = ? AND student_id = ?').get(Number(id) || 0, userId);
const turnsOf = (id) => db.prepare('SELECT * FROM ss_turns WHERE session_id = ? ORDER BY id').all(id);
const int = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(Number(v) || 0)));

const aiStatus = (studentId) => {
  const active = canAsk(studentId);
  return { active, label: active ? `AI (${serviceStatus().model})` : 'Built-in evaluator' };
};

/** What a student may see of a prompt before answering. Model answers come afterwards. */
function publicContent(c) {
  const d = parse(c.details_json, {});
  return {
    id: c.id, kind: c.kind, title: c.title, prompt: c.prompt, level: c.level, type: d.type, minutes: d.minutes, slot: d.slot,
    points: c.kind === 'public_speaking' || c.kind === 'challenge' ? (d.points || []).map(E.pointLabel) : undefined,
    turns: c.kind === 'speaking' ? (d.questions || []).length : c.kind === 'gd' ? GD_TURNS : undefined
  };
}

/* ==========================================================================
   Overview and content
   ========================================================================== */
router.get('/overview', (req, res) => {
  const profile = S.profile(req.user.id);
  const plan = S.planFor(req.user.id);
  res.json({
    ai: aiStatus(req.user.id), profile,
    challenges: todaysChallenges(req.user.id),
    assignments: S.assignmentsFor(req.user.id),
    plan: plan && { goal_label: plan.goal_label, pct: plan.pct, finished: plan.finished, total: plan.total, next: plan.steps.find(s => !s.finished) || null },
    open: db.prepare("SELECT * FROM ss_sessions WHERE student_id = ? AND status = 'in_progress' AND kind IN ('speaking','gd') ORDER BY id DESC LIMIT 3").all(req.user.id).map(S.listItem)
  });
});

router.get('/progress', (req, res) => {
  res.json({
    ai: aiStatus(req.user.id), profile: S.profile(req.user.id), courses: S.coursesFor(req.user.id),
    summary: db.prepare('SELECT text, source, created_at, practice_count FROM ss_summaries WHERE student_id = ?').get(req.user.id) || null
  });
});

router.get('/content/:kind', (req, res) => {
  if (!['speaking', 'interview', 'gd', 'public_speaking'].includes(req.params.kind)) return res.status(404).json({ error: 'That activity does not exist.' });
  const best = new Map(db.prepare("SELECT content_id, MAX(est_score) AS best, COUNT(*) AS n FROM ss_sessions WHERE student_id = ? AND status = 'completed' AND content_id IS NOT NULL GROUP BY content_id").all(req.user.id).map(r => [r.content_id, r]));
  const items = db.prepare("SELECT * FROM ss_content WHERE kind = ? AND is_active = 1 ORDER BY CASE level WHEN 'Beginner' THEN 0 WHEN 'Intermediate' THEN 1 ELSE 2 END, id").all(req.params.kind)
    .map(c => ({ ...publicContent(c), best: best.get(c.id)?.best ?? null, times: best.get(c.id)?.n || 0 }));
  res.json({ ai: aiStatus(req.user.id), items, recent: recentOf(req.user.id, req.params.kind) });
});

const recentOf = (userId, kind) => db.prepare("SELECT * FROM ss_sessions WHERE student_id = ? AND kind = ? AND status = 'completed' ORDER BY completed_at DESC, id DESC LIMIT 6").all(userId, kind).map(S.listItem);

router.get('/history', (req, res) => {
  const kind = S.ACTIVITIES[req.query.kind] ? String(req.query.kind) : null;
  const page = int(req.query.page || 1, 1, 10000);
  const where = `student_id = ? AND status = 'completed' ${kind ? 'AND kind = ?' : ''}`;
  const args = [req.user.id, ...(kind ? [kind] : [])];
  const total = db.prepare(`SELECT COUNT(*) AS n FROM ss_sessions WHERE ${where}`).get(...args).n;
  const rows = db.prepare(`SELECT * FROM ss_sessions WHERE ${where} ORDER BY completed_at DESC, id DESC LIMIT 20 OFFSET ?`).all(...args, (page - 1) * 20);
  res.json({ ai: aiStatus(req.user.id), total, page, pages: Math.max(1, Math.ceil(total / 20)), sessions: rows.map(S.listItem) });
});

/* ==========================================================================
   Practice: one answer, marked straight away
   ========================================================================== */
const ROLE_QUESTIONS = [
  ['HR', (r) => `What interests you about working as a ${r}?`, ['what attracts you to the work | interest, enjoy, like, passion, excit, because, always wanted', 'skills that match the role | skill, good at, strong, experience, knowledge', 'what you have done to prepare | project, internship, course, learn, practis, training, read', 'what you hope to achieve | hope, goal, want to, become, grow, contribute']],
  ['HR', (r) => `Which of your skills would help you most as a ${r}, and how have you used it?`, ['one clear skill | skill, good at, strength, able to', 'an example of using it | project, when i, during, for example, once, internship', 'the result | result, completed, improved, on time, success, achieved', 'how it helps in the job | help, role, job, team, customers, company']],
  ['Situational', (r) => `Imagine it is your first week as a ${r} and you do not understand a task. What do you do?`, ['try to understand it first | read, check, look, notes, try, understand, research', 'ask for help politely | ask, help, question, clarif, senior, manager, colleague', 'confirm what is expected | confirm, deadline, repeat, make sure, expect', 'learn for next time | learn, note, next time, remember, improve']],
  ['Situational', (r) => `As a ${r}, you receive a complaint about your work. How do you respond?`, ['listen calmly | listen, calm, understand, patien', 'thank or apologise | sorry, apolog, thank, appreciate', 'find and fix the problem | fix, correct, solve, check, solution, change', 'follow up | follow, update, inform, again, make sure, prevent']],
  ['Behavioural', (r) => `Tell me about something you did in college that prepared you to be a ${r}.`, ['the activity or project | project, event, club, course, internship, seminar', 'your own part | i led, i made, i worked, i organis, i prepared, i was responsible, i did, i built', 'what you learned | learn, skill, taught, understood, realis', 'the link to the job | job, role, career, work, help me']]
];

router.post('/interview/questions', limiter, checkBody({ text: ['role'], choices: { type: ['Mixed', 'HR', 'Behavioural', 'Situational'], level: S.LEVELS } }), async (req, res) => {
  const role = E.str(req.body.role, 60).replace(/[<>{}]/g, '');
  if (role.length < 2) return res.status(400).json({ error: 'Enter the job role you are preparing for.' });
  const type = req.body.type || 'Mixed';
  const level = req.body.level || 'Intermediate';
  if (E.takeAiCall(req.user.id)) {
    const out = await E.ask(
      req.user.id,
      `You are an experienced campus recruiter in India. Write interview questions that test soft skills, not technical knowledge. ${E.GUARD}`,
      `Write 5 different ${type === 'Mixed' ? 'HR, behavioural and situational' : type} questions at ${level} level for this role: ${E.quoted(role)}`,
      E.S.obj({ questions: E.S.list(E.S.obj({ question: E.S.text, type: E.S.oneOf('HR', 'Behavioural', 'Situational') })) }));
    const questions = (Array.isArray(out?.questions) ? out.questions : []).map(x => ({ question: E.str(x?.question, 300), type: E.str(x?.type, 20) || type })).filter(x => x.question.length > 10).slice(0, 5);
    if (questions.length >= 3) return res.json({ source: 'ai', questions });
  }
  // Without a provider: questions about the role, then bank questions this student has practised least.
  const fits = (t) => type === 'Mixed' || t === type;
  const own = ROLE_QUESTIONS.map(([t, make], i) => ({ question: make(role), type: t, template: i, role })).filter(x => fits(x.type)).sort(() => Math.random() - 0.5).slice(0, 2);
  const bank = db.prepare(`SELECT c.*, (SELECT COUNT(*) FROM ss_sessions s WHERE s.content_id = c.id AND s.student_id = ?) AS n FROM ss_content c
    WHERE c.kind = 'interview' AND c.is_active = 1 ORDER BY n, c.level = ? DESC, RANDOM()`).all(req.user.id, level)
    .filter(c => fits(parse(c.details_json, {}).type)).slice(0, 5 - own.length).map(c => ({ question: c.prompt, type: parse(c.details_json, {}).type, content_id: c.id }));
  res.json({ source: 'bank', questions: [...own, ...bank] });
});

const FORMATS = {
  email: ['Email', 'email'], introduction: ['Self-introduction', 'interview'], message: ['Message to a colleague', null],
  speech: ['Speech or presentation', 'public_speaking'], other: ['Other writing', null]
};
const answerBody = checkBody({ text: ['text', 'question', 'purpose', 'role'], numbers: ['content_id', 'template', 'seconds', 'spoken_words', 'elapsed'], choices: { mode: ['text', 'voice'], format: Object.keys(FORMATS) } });

function readAnswer(body) {
  const text = String(body.text || '').trim();
  if (text.length > MAX_TEXT) return { error: `Keep your answer under ${MAX_TEXT.toLocaleString('en-IN')} characters.` };
  return { text, mode: body.mode === 'voice' ? 'voice' : 'text', seconds: int(body.seconds, 0, 1800), spoken_words: int(body.spoken_words, 0, 4000) };
}

router.post('/practice/:kind', limiter, answerBody, async (req, res) => {
  const { kind } = req.params;
  const b = req.body;
  if (!['interview', 'public_speaking', 'challenge', 'evaluator'].includes(kind)) return res.status(404).json({ error: 'That activity does not exist.' });
  const answer = readAnswer(b);
  if (answer.error) return res.status(400).json({ error: answer.error });

  let task;   // { title, prompt, points, content_id, config }
  if (kind === 'evaluator') {
    const [name, format] = FORMATS[b.format] || FORMATS.other;
    const purpose = E.str(b.purpose, 300);
    task = { title: name, prompt: purpose, points: [], format, config: { format: b.format || 'other' } };
  } else if (b.content_id) {
    const c = contentById.get(Number(b.content_id), kind);
    if (!c) return res.status(404).json({ error: 'That exercise is no longer available.' });
    const d = parse(c.details_json, {});
    task = { title: c.title, prompt: c.prompt, points: d.points || [], content_id: c.id, config: { type: d.type, slot: d.slot, minutes: d.minutes, sample: d.sample } };
  } else if (kind === 'interview' && ROLE_QUESTIONS[b.template]) {
    const [type, make, points] = ROLE_QUESTIONS[b.template];
    const role = E.str(b.role, 60).replace(/[<>{}]/g, '') || 'trainee';
    task = { title: `${role}: ${type.toLowerCase()} question`, prompt: make(role), points, config: { type } };
  } else if (kind === 'interview') {
    const question = E.str(b.question, 300);
    if (question.length < 8) return res.status(400).json({ error: 'Enter the interview question you want to practise.' });
    task = { title: 'Your own question', prompt: question, points: [], config: {} };
  } else {
    return res.status(400).json({ error: 'Choose a topic first.' });
  }
  if (kind === 'challenge' && !todaysChallenges(req.user.id).items.some(c => c.id === task.content_id)) {
    return res.status(409).json({ error: 'A new day has begun. Reload the page to see today\'s challenges.' });
  }

  const target = kind === 'public_speaking' ? (task.config.minutes || 2) * 110 : kind === 'challenge' ? 60 : 90;
  const result = await E.evaluate({ studentId: req.user.id, kind, format: task.format, prompt: task.prompt, points: task.points, targetWords: target, turns: [answer] });
  if (result.reason) return res.status(422).json({ error: result.reason });

  const id = db.prepare(`INSERT INTO ss_sessions (student_id, kind, content_id, title, prompt, config_json, status, mode, est_score, scores_json, feedback_json, evaluator, word_count, seconds, completed_at)
    VALUES (?, ?, ?, ?, ?, ?, 'completed', ?, ?, ?, ?, ?, ?, ?, datetime('now'))`)
    .run(req.user.id, kind, task.content_id || null, task.title, task.prompt, JSON.stringify({ ...task.config, points: task.points.map(E.pointLabel) }), answer.mode, result.overall,
      JSON.stringify(result.scores), JSON.stringify(feedbackOf(result)), result.evaluator, result.stats.words, int(b.elapsed || answer.seconds, 0, 3600)).lastInsertRowid;
  db.prepare('INSERT INTO ss_turns (session_id, speaker, is_student, text, mode, seconds, spoken_words) VALUES (?, ?, 1, ?, ?, ?, ?)').run(id, 'You', answer.text, answer.mode, answer.seconds, answer.spoken_words);
  res.status(201).json({ id, session: view(mine(id, req.user.id)) });
});

const feedbackOf = ({ overall, scores, evaluator, ...rest }) => rest;

/* ==========================================================================
   Conversations: speaking coach and group discussion
   ========================================================================== */
const sayStmt = db.prepare('INSERT INTO ss_turns (session_id, speaker, is_student, text, mode, seconds, spoken_words) VALUES (?, ?, ?, ?, ?, ?, ?)');
const say = (id, speaker, text) => sayStmt.run(id, speaker, 0, text, 'text', 0, 0);

router.post('/conversations', limiter, checkBody({ numbers: ['content_id'], choices: { kind: ['speaking', 'gd'] } }), (req, res) => {
  const kind = req.body.kind;
  const c = kind && contentById.get(Number(req.body.content_id) || 0, kind);
  if (!c) return res.status(404).json({ error: 'Choose a topic to begin.' });
  const d = parse(c.details_json, {});
  const id = db.transaction(() => {
    const sid = db.prepare('INSERT INTO ss_sessions (student_id, kind, content_id, title, prompt, config_json) VALUES (?, ?, ?, ?, ?, ?)')
      .run(req.user.id, kind, c.id, c.title, c.prompt, JSON.stringify({ level: c.level, ...d })).lastInsertRowid;
    if (kind === 'speaking') say(sid, 'Coach', `${d.opening ? `${d.opening} ` : ''}${d.questions[0]}`);
    else {
      say(sid, 'Moderator', `Welcome to the group discussion. The topic is: "${c.prompt}" ${TEAM.join(', ')} and you are in the group. Please listen to each other and share your views.`);
      say(sid, TEAM[0], d.pro[0]);
      say(sid, TEAM[1], `I see it differently. ${d.con[0]}`);
      say(sid, 'Moderator', 'What is your view? You may agree, disagree or add a new point.');
    }
    return sid;
  })();
  res.status(201).json({ id });
});

const busy = new Set();
/** One request at a time per session: a double click must not mark an answer twice. */
function oneAtATime(req, res, next) {
  const key = `${req.user.id}:${req.params.id}`;
  if (busy.has(key)) return res.status(409).json({ error: 'Your last answer is still being read. Wait a moment.' });
  busy.add(key);
  for (const e of ['finish', 'close']) res.on(e, () => busy.delete(key));
  next();
}

const turnLimit = (s) => (s.kind === 'gd' ? GD_TURNS : parse(s.config_json, {}).questions?.length || 5);
const NODS = ['Thank you, that is helpful.', 'I see. Thank you for explaining.', 'That is interesting.', 'All right, I understand.', 'Good, thank you.'];

async function coachReply(s, userId, turns, said) {
  const { questions, closing } = parse(s.config_json, {});
  const last = said >= questions.length;
  const next = last ? closing || 'Thank you for the conversation.' : questions[said];
  if (E.takeAiCall(userId)) {
    const talk = turns.slice(-6).map(t => `${t.is_student ? 'Student' : 'Coach'}: ${t.text}`).join('\n');
    const out = await E.ask(
      userId,
      `You are playing the other person in an English speaking exercise for a college student. Situation: ${s.prompt} React naturally to the last thing the student said in one short sentence. Do not correct mistakes and do not give scores. Then ${last ? 'close the conversation politely' : `ask this, adapted to what they said: "${next}"`}. Use at most 45 words of simple English. ${E.GUARD}`,
      E.quoted(talk), E.S.obj({ reply: E.S.text }));
    const reply = E.str(out?.reply, 500);
    if (reply) return reply;
  }
  return `${NODS[(said + s.id) % NODS.length]} ${next}`;
}

/** Two members answer the student with points nobody has made yet, closest to what was just said first. */
async function groupReplies(s, userId, turns, said) {
  const { pro = [], con = [] } = parse(s.config_json, {});
  const spoken = turns.filter(t => !t.is_student).map(t => t.text).join(' ');
  const heard = new Set(E.wordsOf(turns[turns.length - 1].text.toLowerCase()).filter(w => w.length > 4));
  const left = (list) => list.filter(p => !spoken.includes(p)).sort((a, b) => near(b) - near(a));
  const near = (p) => E.wordsOf(p.toLowerCase()).filter(w => heard.has(w)).length;
  if (E.takeAiCall(userId)) {
    const out = await E.ask(
      userId,
      `You play two members of a college group discussion on: "${s.prompt}". Priya supports it, Rahul opposes it and Fathima looks for a middle way. Choose the two who would speak next. Each says one or two polite sentences, and at least one refers to what the student ("You") just said. Do not repeat earlier points. ${E.GUARD}`,
      E.quoted(turns.slice(-8).map(t => `${t.speaker}: ${t.text}`).join('\n')),
      E.S.obj({ replies: E.S.list(E.S.obj({ name: E.S.oneOf(...TEAM), text: E.S.text })) }));
    const replies = (Array.isArray(out?.replies) ? out.replies : []).filter(r => TEAM.includes(r?.name)).map(r => [r.name, E.str(r.text, 400)]).filter(r => r[1]).slice(0, 2);
    if (replies.length) return replies;
  }
  const out = [];
  const a = left(pro)[0];
  const b = left(con)[0];
  if (a) out.push([said % 2 ? TEAM[2] : TEAM[0], said % 2 ? `Thank you for that point. I would add this: ${lowerFirst(a)}` : `Let me add something. ${a}`]);
  if (b) out.push([TEAM[1], `${said % 2 ? 'There is another side to this.' : 'I would like us to think about the difficulties too.'} ${b}`]);
  if (!out.length) out.push([TEAM[2], 'I think both sides have made fair points. How can we bring them together?']);
  return out;
}
const lowerFirst = (t) => (/^(I|India|Kerala|[A-Z]{2,})\b/.test(t) ? t : t[0].toLowerCase() + t.slice(1));

router.post('/sessions/:id/turns', limiter, oneAtATime, answerBody, async (req, res) => {
  const s = mine(req.params.id, req.user.id);
  if (!s || !['speaking', 'gd'].includes(s.kind)) return res.status(404).json({ error: 'That conversation was not found.' });
  if (s.status !== 'in_progress') return res.status(409).json({ error: 'This conversation has finished.' });
  const answer = readAnswer(req.body);
  if (answer.error) return res.status(400).json({ error: answer.error });
  if (E.wordsOf(answer.text).length < 3) return res.status(422).json({ error: 'Say or type at least a full sentence.' });
  const before = turnsOf(s.id);
  const limit = turnLimit(s);
  const said = before.filter(t => t.is_student).length + 1;
  if (said > limit) return res.status(409).json({ error: 'You have answered everything. Finish to see your feedback.' });
  const turns = [...before, { speaker: 'You', is_student: 1, text: answer.text }];
  const replies = s.kind === 'speaking'
    ? [['Coach', await coachReply(s, req.user.id, turns, said)]]
    : said >= limit ? [['Moderator', 'Thank you, everyone. That ends our discussion.']] : await groupReplies(s, req.user.id, turns, said);
  if (s.kind === 'gd' && said === limit - 1) replies.push(['Moderator', 'We are nearly out of time. Please sum up the discussion for the group.']);
  db.transaction(() => {
    sayStmt.run(s.id, 'You', 1, answer.text, answer.mode, answer.seconds, answer.spoken_words);
    replies.forEach(([who, text]) => say(s.id, who, text));
  })();
  res.json({ session: view(mine(s.id, req.user.id)) });
});

router.post('/sessions/:id/finish', limiter, oneAtATime, async (req, res) => {
  const s = mine(req.params.id, req.user.id);
  if (!s || !['speaking', 'gd'].includes(s.kind)) return res.status(404).json({ error: 'That conversation was not found.' });
  if (s.status !== 'in_progress') return res.json({ session: view(s) });
  const turns = turnsOf(s.id).filter(t => t.is_student);
  if (!turns.length) return res.status(422).json({ error: 'Answer at least once before you finish.' });
  const r = await E.evaluate({ studentId: req.user.id, kind: s.kind, prompt: s.kind === 'gd' ? s.prompt : `${s.prompt} Questions: ${(parse(s.config_json, {}).questions || []).join(' ')}`, turns, targetWords: turnLimit(s) * 35, names: TEAM });
  // A conversation that is too short is closed without a score, and says why.
  const words = r.stats.words;
  const seconds = int((Date.now() - Date.parse(`${s.started_at.replace(' ', 'T')}Z`)) / 1000, 0, 3600);
  db.prepare("UPDATE ss_sessions SET status = 'completed', completed_at = datetime('now'), est_score = ?, scores_json = ?, feedback_json = ?, evaluator = ?, word_count = ?, seconds = ?, mode = ? WHERE id = ?")
    .run(r.reason ? null : r.overall, JSON.stringify(r.scores || {}), JSON.stringify(feedbackOf(r)), r.evaluator || null, words, seconds, turns.some(t => t.mode === 'voice') ? 'voice' : 'text', s.id);
  res.json({ session: view(mine(s.id, req.user.id)) });
});

router.delete('/sessions/:id', (req, res) => {
  const s = mine(req.params.id, req.user.id);
  if (!s) return res.status(404).json({ error: 'That session was not found.' });
  // Finished work stays, or a low score could simply be erased.
  if (s.status !== 'in_progress') return res.status(409).json({ error: 'Finished practice cannot be deleted.' });
  db.prepare('DELETE FROM ss_sessions WHERE id = ?').run(s.id);
  res.json({ message: 'Practice discarded.' });
});

/* ==========================================================================
   Marked tests and the readiness assessment
   ========================================================================== */
/** Questions this student has met least often come first. */
function pick(userId, { area, topic, level, courseId, count }) {
  const where = ['x.is_active = 1'];
  const args = [userId];
  if (courseId) { where.push('x.course_id = ?'); args.push(courseId); } else if (area) { where.push('x.area = ?'); args.push(area); }
  if (topic) { where.push('x.topic = ?'); args.push(topic); }
  if (level) { where.push('x.level = ?'); args.push(level); }
  return db.prepare(`SELECT x.id, x.options_json, (SELECT COUNT(*) FROM ss_test_answers a JOIN ss_sessions s ON s.id = a.session_id WHERE a.question_id = x.id AND s.student_id = ?) AS seen
    FROM ss_questions x WHERE ${where.join(' AND ')} ORDER BY seen, RANDOM() LIMIT ?`).all(...args, count)
    .map(x => ({ id: x.id, order: parse(x.options_json, []).map((_, i) => i).sort(() => Math.random() - 0.5) }));
}

router.get('/tests', (req, res) => {
  res.json({
    topics: db.prepare("SELECT area, topic, COUNT(*) AS questions FROM ss_questions WHERE is_active = 1 AND area IN ('grammar','vocabulary') GROUP BY area, topic ORDER BY area, topic").all(),
    results: S.profile(req.user.id).topics.filter(t => t.area !== 'workplace'),
    recent: recentOf(req.user.id, 'test')
  });
});

function startTimed(userId, kind, { area = null, courseId = null, title, config }) {
  return db.transaction(() => {
    // An unfinished test of the same kind is replaced, not kept beside the new one.
    db.prepare("DELETE FROM ss_sessions WHERE student_id = ? AND kind = ? AND status = 'in_progress'").run(userId, kind);
    return db.prepare('INSERT INTO ss_sessions (student_id, kind, area, course_id, title, config_json) VALUES (?, ?, ?, ?, ?, ?)').run(userId, kind, area, courseId, title, JSON.stringify(config)).lastInsertRowid;
  })();
}

router.post('/tests', limiter, checkBody({ text: ['topic'], numbers: ['course_id', 'count'], choices: { area: ['grammar', 'vocabulary'], level: S.LEVELS } }), (req, res) => {
  const { topic, level } = req.body;
  const courseId = Number(req.body.course_id) || null;
  const course = courseId && S.coursesFor(req.user.id).find(c => c.id === courseId);
  if (courseId && !course) return res.status(404).json({ error: 'That course was not found.' });
  if (course && course.lessons_done < course.lessons) return res.status(409).json({ error: 'Finish every lesson before you take the course test.' });
  const area = course ? 'workplace' : req.body.area;
  if (!area) return res.status(400).json({ error: 'Choose grammar or vocabulary.' });
  const questions = pick(req.user.id, { area, topic, level, courseId, count: course ? 10 : int(req.body.count || 10, 5, 20) });
  if (questions.length < 3) return res.status(422).json({ error: 'There are not enough questions for that choice yet. Try another topic or level.' });
  const title = course ? `${course.title}: test` : `${S.AREAS[area]} test${topic ? `: ${topic}` : ''}`;
  res.status(201).json({ id: startTimed(req.user.id, 'test', { area, courseId, title, config: { questions, limit: questions.length * 60, topic, level } }) });
});

router.get('/readiness', (req, res) => {
  const last = S.profile(req.user.id);
  res.json({ latest: last.readiness, interview: last.interview, recent: recentOf(req.user.id, 'readiness'), minutes: 25 });
});

router.post('/readiness', limiter, (req, res) => {
  const questions = [...pick(req.user.id, { area: 'grammar', count: 4 }), ...pick(req.user.id, { area: 'vocabulary', count: 3 }), ...pick(req.user.id, { area: 'workplace', count: 3 })];
  const open = db.prepare(`SELECT id FROM ss_content c WHERE kind = 'readiness' AND is_active = 1 ORDER BY
    (SELECT COUNT(*) FROM ss_sessions s WHERE s.student_id = ? AND s.kind = 'readiness' AND s.config_json LIKE '%"o' || c.id || '"%'), RANDOM() LIMIT 3`).all(req.user.id);
  if (questions.length < 5 || !open.length) return res.status(422).json({ error: 'The assessment has too few questions. Ask the placement cell to add more.' });
  res.status(201).json({ id: startTimed(req.user.id, 'readiness', { title: 'Interview readiness assessment', config: { questions, open: open.map(o => `o${o.id}`), limit: 1500 } }) });
});

const elapsedOf = (s) => Math.round((Date.now() - Date.parse(`${s.started_at.replace(' ', 'T')}Z`)) / 1000);
const isLate = (s) => elapsedOf(s) > (parse(s.config_json, {}).limit || 600) + GRACE_SECONDS;

router.post('/sessions/:id/submit', limiter, oneAtATime, async (req, res) => {
  const s = mine(req.params.id, req.user.id);
  if (!s || !['test', 'readiness'].includes(s.kind)) return res.status(404).json({ error: 'That test was not found.' });
  if (s.status !== 'in_progress') return res.json({ session: view(s) });
  const cfg = parse(s.config_json, {});
  const given = req.body.answers && typeof req.body.answers === 'object' && !Array.isArray(req.body.answers) ? req.body.answers : {};
  const written = req.body.responses && typeof req.body.responses === 'object' && !Array.isArray(req.body.responses) ? req.body.responses : {};
  if (isLate(s)) {
    db.prepare("UPDATE ss_sessions SET status = 'expired' WHERE id = ?").run(s.id);
    return res.json({ session: view(mine(s.id, req.user.id)) });
  }
  const key = db.prepare('SELECT id, answer_index FROM ss_questions WHERE id = ?');
  let right = 0;
  let total = 0;
  const rows = [];
  for (const { id, order } of cfg.questions) {
    const x = key.get(id);
    if (!x) continue;                       // removed by staff during the test: not counted
    const at = given[id];
    const chosen = Number.isInteger(at) && at >= 0 && at < order.length ? order[at] : null;
    const ok = chosen === x.answer_index ? 1 : 0;
    total += 1;
    right += ok;
    rows.push([s.id, id, chosen, ok]);
  }
  if (!total) return res.status(409).json({ error: 'These questions were changed by staff. Please start a new test.' });

  let est = null;
  let scores = {};
  let feedback = {};
  let evaluator = 'answer_key';
  let words = 0;
  const said = [];
  if (s.kind === 'readiness') {
    const parts = await Promise.all((cfg.open || []).map(async (key_) => {
      const c = db.prepare('SELECT * FROM ss_content WHERE id = ?').get(Number(key_.slice(1)));
      if (!c) return null;
      const raw = written[c.id] && typeof written[c.id] === 'object' ? written[c.id] : {};
      const a = readAnswer({ ...raw, text: String(typeof raw.text === 'string' ? raw.text : '').slice(0, MAX_TEXT) });
      const r = await E.evaluate({ studentId: req.user.id, kind: 'readiness', prompt: c.prompt, points: parse(c.details_json, {}).points || [], targetWords: 80, turns: [a] });
      return { c, a, r };
    }));
    const have = parts.filter(Boolean);
    // This is an assessment, so an answer that could not be scored counts as zero and says why.
    est = S.mean(have.map(p => (p.r.reason ? 0 : p.r.overall)));
    for (const d of E.DIM_KEYS) {
      const v = have.map(p => p.r.scores?.[d]).filter(x => typeof x === 'number');
      scores[d] = S.mean(v);
    }
    evaluator = have.some(p => p.r.evaluator === 'ai') ? 'ai' : 'rubric';
    words = have.reduce((n, p) => n + p.r.stats.words, 0);
    const uniq = (list) => [...new Set(list)];
    feedback = {
      tips: { strengths: uniq(have.flatMap(p => p.r.tips?.strengths || [])).slice(0, 5), improvements: uniq(have.flatMap(p => p.r.tips?.improvements || [])).slice(0, 6) },
      corrections: have.flatMap(p => p.r.corrections || []).slice(0, 12),
      responses: have.map(p => ({ question: p.c.prompt, score: p.r.reason ? 0 : p.r.overall, reason: p.r.reason || null, missing: p.r.missing_points || [] }))
    };
    have.forEach(p => said.push(p.a));
  }
  db.transaction(() => {
    const add = db.prepare('INSERT OR REPLACE INTO ss_test_answers (session_id, question_id, chosen, is_correct) VALUES (?, ?, ?, ?)');
    rows.forEach(r => add.run(...r));
    said.filter(a => a.text).forEach(a => sayStmt.run(s.id, 'You', 1, a.text, a.mode, a.seconds, a.spoken_words));
    db.prepare("UPDATE ss_sessions SET status = 'completed', completed_at = datetime('now'), verified_score = ?, est_score = ?, scores_json = ?, feedback_json = ?, evaluator = ?, word_count = ?, seconds = ? WHERE id = ?")
      .run(Math.round((right / total) * 100), est, JSON.stringify(scores), JSON.stringify(feedback), evaluator, words, Math.min(elapsedOf(s), cfg.limit), s.id);
  })();
  res.json({ session: view(mine(s.id, req.user.id)) });
});

/** One session as its owner may see it. Answers appear only once it is over. */
function view(s) {
  const cfg = parse(s.config_json, {});
  const over = s.status !== 'in_progress';
  const out = {
    ...S.listItem(s), prompt: s.prompt, area: s.area, course_id: s.course_id, content_id: s.content_id, seconds: s.seconds,
    scores: E.DIM_KEYS.map(k => ({ key: k, label: E.DIMENSIONS[k], score: parse(s.scores_json, {})[k] ?? null })), feedback: parse(s.feedback_json, {})
  };
  if (cfg.questions && Array.isArray(cfg.questions) && s.kind !== 'speaking') {
    const get = db.prepare('SELECT * FROM ss_questions WHERE id = ?');
    const chosen = new Map(db.prepare('SELECT question_id, chosen, is_correct FROM ss_test_answers WHERE session_id = ?').all(s.id).map(a => [a.question_id, a]));
    out.questions = cfg.questions.map(({ id, order }) => {
      const x = get.get(id);
      if (!x) return null;
      const options = parse(x.options_json, []);
      const a = chosen.get(id);
      return { id, topic: x.topic, area: S.AREAS[x.area], question: x.question, options: order.map(i => options[i]), ...(over ? { answer: order.indexOf(x.answer_index), chosen: a && a.chosen !== null ? order.indexOf(a.chosen) : null, correct: !!a?.is_correct, explanation: x.explanation } : {}) };
    }).filter(Boolean);
    out.seconds_left = over ? 0 : Math.max(0, cfg.limit - elapsedOf(s));
    out.limit = cfg.limit;
    if (cfg.open) out.open = cfg.open.map(k => db.prepare('SELECT id, title, prompt FROM ss_content WHERE id = ?').get(Number(k.slice(1)))).filter(Boolean);
    out.band = s.kind === 'readiness' ? S.readinessBand(s.est_score, s.verified_score) : null;
    out.passed = s.kind === 'test' && s.verified_score !== null ? s.verified_score >= S.PASS_MARK : undefined;
  }
  if (!['test', 'readiness'].includes(s.kind)) {
    out.turns = turnsOf(s.id).map(t => ({ speaker: t.speaker, is_student: !!t.is_student, text: t.text, mode: t.mode }));
    if (['speaking', 'gd'].includes(s.kind)) out.turn_limit = turnLimit(s);
    if (over) { out.sample = cfg.sample || null; out.points = cfg.points || []; }
    out.type = cfg.type;
    out.minutes = cfg.minutes;
  }
  return out;
}

router.get('/sessions/:id', (req, res) => {
  let s = mine(req.params.id, req.user.id);
  if (!s) return res.status(404).json({ error: 'That session was not found.' });
  if (s.status === 'in_progress' && ['test', 'readiness'].includes(s.kind) && isLate(s)) {
    db.prepare("UPDATE ss_sessions SET status = 'expired' WHERE id = ?").run(s.id);
    s = mine(s.id, req.user.id);
  }
  res.json({ ai: aiStatus(req.user.id), session: view(s) });
});

/* ==========================================================================
   Daily challenges
   ========================================================================== */
const SLOTS = { speak: 'Speak', write: 'Write', workplace: 'Workplace' };

function todaysChallenges(userId) {
  const day = S.today();
  // One hidden by staff during the day is replaced.
  db.prepare('DELETE FROM ss_daily WHERE day = ? AND content_id IN (SELECT id FROM ss_content WHERE is_active = 0)').run(day);
  const all = db.prepare("SELECT * FROM ss_content WHERE kind = 'challenge' AND is_active = 1 ORDER BY id").all();
  const n = Math.floor(Date.parse(`${day}T00:00:00Z`) / 86400000);
  for (const slot of Object.keys(SLOTS)) {
    const list = all.filter(c => parse(c.details_json, {}).slot === slot);
    if (list.length) db.prepare('INSERT OR IGNORE INTO ss_daily (day, slot, content_id) VALUES (?, ?, ?)').run(day, slot, list[n % list.length].id);
  }
  const items = db.prepare('SELECT d.slot, c.* FROM ss_daily d JOIN ss_content c ON c.id = d.content_id WHERE d.day = ? ORDER BY d.slot').all(day);
  const done = db.prepare("SELECT id, content_id, est_score, completed_at FROM ss_sessions WHERE student_id = ? AND kind = 'challenge' AND status = 'completed' ORDER BY id DESC LIMIT 60").all(userId)
    .filter(s => S.localDay(s.completed_at) === day);
  return { day, items: items.map(c => { const d = done.find(x => x.content_id === c.id); return { ...publicContent(c), slot: c.slot, slot_label: SLOTS[c.slot], done: !!d, session_id: d?.id || null, score: d?.est_score ?? null }; }) };
}

router.get('/challenges', (req, res) => {
  const p = S.profile(req.user.id);
  res.json({ ai: aiStatus(req.user.id), ...todaysChallenges(req.user.id), streak: p.streak, heatmap: p.heatmap, recent: recentOf(req.user.id, 'challenge') });
});

/* ==========================================================================
   Academy: courses, lessons, resources
   ========================================================================== */
router.get('/courses', (req, res) => {
  res.json({
    courses: S.coursesFor(req.user.id),
    resources: db.prepare("SELECT id, title, skill, type, level, summary, url, body <> '' AS readable FROM ss_resources WHERE status = 'published' ORDER BY skill, id").all()
  });
});

router.get('/courses/:id', (req, res) => {
  const course = S.coursesFor(req.user.id).find(c => c.id === Number(req.params.id));
  if (!course) return res.status(404).json({ error: 'That course was not found.' });
  const lessons = db.prepare(`SELECT l.*, p.completed_at FROM ss_lessons l LEFT JOIN ss_lesson_progress p ON p.lesson_id = l.id AND p.student_id = ? WHERE l.course_id = ? ORDER BY l.sort_order, l.id`).all(req.user.id, course.id);
  const tests = db.prepare("SELECT * FROM ss_sessions WHERE student_id = ? AND course_id = ? AND status = 'completed' ORDER BY id DESC LIMIT 5").all(req.user.id, course.id).map(S.listItem);
  res.json({ course, lessons, tests, pass_mark: S.PASS_MARK });
});

router.post('/lessons/:id/complete', (req, res) => {
  const l = db.prepare("SELECT l.id, l.course_id FROM ss_lessons l JOIN ss_courses c ON c.id = l.course_id WHERE l.id = ? AND c.status = 'published'").get(Number(req.params.id) || 0);
  if (!l) return res.status(404).json({ error: 'That lesson was not found.' });
  db.prepare('INSERT OR IGNORE INTO ss_lesson_progress (student_id, lesson_id) VALUES (?, ?)').run(req.user.id, l.id);
  res.json({ message: 'Lesson completed.' });
});

router.get('/resources/:id', (req, res) => {
  const r = db.prepare("SELECT id, title, skill, type, level, summary, body, url FROM ss_resources WHERE id = ? AND status = 'published'").get(Number(req.params.id) || 0);
  if (!r) return res.status(404).json({ error: 'That resource was not found.' });
  res.json({ resource: r });
});

/* ==========================================================================
   Roadmap, summary and report
   ========================================================================== */
const goalList = Object.entries(S.GOALS).map(([key, g]) => ({ key, label: g.label }));
router.get('/roadmap', (req, res) => {
  const p = S.profile(req.user.id);
  res.json({ goals: goalList, plan: S.planFor(req.user.id), weaknesses: p.weaknesses, scored_count: p.scored_count, scored_needed: p.scored_needed });
});

router.post('/roadmap', limiter, checkBody({ choices: { goal: Object.keys(S.GOALS) } }), (req, res) => {
  const { goal } = req.body;
  if (!goal) return res.status(400).json({ error: 'Choose a goal for your roadmap.' });
  db.prepare("INSERT INTO ss_plans (student_id, goal, steps_json, created_at) VALUES (?, ?, ?, datetime('now')) ON CONFLICT (student_id) DO UPDATE SET goal = excluded.goal, steps_json = excluded.steps_json, created_at = excluded.created_at")
    .run(req.user.id, goal, JSON.stringify(S.buildPlan(req.user.id, goal)));
  res.json({ message: 'Your roadmap is ready.', plan: S.planFor(req.user.id) });
});

router.post('/summary', limiter, async (req, res) => {
  const p = S.profile(req.user.id);
  if (p.overall === null) return res.status(409).json({ error: `Complete ${p.scored_needed} scored practices first. You have done ${p.scored_count}.` });
  let text = null;
  if (E.takeAiCall(req.user.id)) {
    const facts = { practice_estimate: p.overall, scored_practices: p.scored_count, skills: p.dimensions.filter(d => d.score !== null).map(d => ({ skill: d.label, score: d.score, change: d.change })), marked_tests: p.verified, weak_areas: p.weaknesses.areas.map(w => `${w.label} ${w.score}%`), streak_days: p.streak.current };
    const out = await E.ask(req.user.id, 'You are a kind, honest placement coach. Write a performance summary for a college student from the figures given. Use only these figures, invent nothing, and say that practice scores are estimates. Use 80 to 120 words of simple English, addressed as "you", ending with two next steps.', JSON.stringify(facts), E.S.obj({ summary: E.S.text }));
    text = E.str(out?.summary, 1500) || null;
  }
  const source = text ? 'ai' : 'rubric';
  db.prepare("INSERT INTO ss_summaries (student_id, text, source, practice_count, created_at) VALUES (?, ?, ?, ?, datetime('now')) ON CONFLICT (student_id) DO UPDATE SET text = excluded.text, source = excluded.source, practice_count = excluded.practice_count, created_at = excluded.created_at")
    .run(req.user.id, text || S.plainSummary(p), source, p.scored_count);
  res.json({ summary: db.prepare('SELECT text, source, created_at, practice_count FROM ss_summaries WHERE student_id = ?').get(req.user.id) });
});

router.get('/report.pdf', (req, res) => {
  const student = db.prepare('SELECT u.name, s.roll_no, s.department, s.programme, s.batch_year FROM users u LEFT JOIN students s ON s.user_id = u.id WHERE u.id = ?').get(req.user.id);
  const profile = S.profile(req.user.id);
  if (!profile.total.sessions) return res.status(409).json({ error: 'Your report is empty. Complete one practice first.' });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', 'attachment; filename="soft-skills-report.pdf"');
  res.send(buildReportPdf({ student, profile, summary: S.plainSummary(profile), courses: S.coursesFor(req.user.id) }));
});

module.exports = router;
