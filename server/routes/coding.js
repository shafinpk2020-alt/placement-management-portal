'use strict';
const express = require('express');
const rateLimit = require('express-rate-limit');
const db = require('../db');
const { requireAuth, requireRole, requirePermission } = require('../middleware/auth');
const { checkBody } = require('../utils/validate');
const { notify, notifyRole } = require('../utils/notify');
const { logActivity } = require('../utils/activity');
const { syncCompetitions, scheduleProblem } = require('../utils/competitionLifecycle');
const { SUPPORTED_LANGUAGES, detectRuntimes, evaluateTestCases } = require('../utils/codeRunner');
const { refreshStudentRecommendations } = require('../utils/recommender');

const router = express.Router();
router.use(requireAuth);

const isStaff = (u) => u && (u.role === 'admin' || u.role === 'officer');

function slugify(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

function parseJson(raw, fallback) {
  try { return JSON.parse(raw); } catch { return fallback; }
}

function defaultStarterCode(title = 'Solution') {
  return {
    python: `# ${title}\nimport sys\n\ndef solve():\n    data = sys.stdin.read().strip().split()\n    if not data:\n        return\n    # Write your solution here\n    print(data[0])\n\nif __name__ == '__main__':\n    solve()\n`,
    javascript: `// ${title}\nconst fs = require('fs');\nconst input = fs.readFileSync(0, 'utf8').trim().split(/\\s+/).filter(Boolean);\n\nfunction solve() {\n  if (!input.length) return;\n  // Write your solution here\n  console.log(input[0]);\n}\n\nsolve();\n`,
    java: `// ${title}\nimport java.util.*;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        if (!sc.hasNext()) return;\n        // Write your solution here\n        System.out.println(sc.next());\n    }\n}\n`,
    c: `// ${title}\n#include <stdio.h>\n\nint main(void) {\n    // Write your solution here\n    return 0;\n}\n`,
    cpp: `// ${title}\n#include <iostream>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n    // Write your solution here\n    return 0;\n}\n`
  };
}

/**
 * Recompute leaderboard aggregates and rank positions for either global scope
 * ('global') or a specific competition ('comp_<id>').
 */
function recomputeLeaderboard(scopeKey, competitionId = null) {
  const isComp = Boolean(competitionId);
  const rows = isComp
    ? db.prepare(`
        SELECT s.student_id, s.question_id, q.difficulty,
               MAX(s.score) AS best_score,
               MAX(CASE WHEN s.status = 'accepted' THEN 1 ELSE 0 END) AS is_solved,
               MIN(CASE WHEN s.status = 'accepted' THEN s.submitted_at END) AS first_ac,
               MAX(s.submitted_at) AS last_sub
        FROM coding_submissions s
        JOIN coding_questions q ON q.id = s.question_id
        WHERE s.competition_id = ? AND s.is_run_only = 0
        GROUP BY s.student_id, s.question_id
      `).all(competitionId)
    : db.prepare(`
        SELECT s.student_id, s.question_id, q.difficulty,
               MAX(s.score) AS best_score,
               MAX(CASE WHEN s.status = 'accepted' THEN 1 ELSE 0 END) AS is_solved,
               MIN(CASE WHEN s.status = 'accepted' THEN s.submitted_at END) AS first_ac,
               MAX(s.submitted_at) AS last_sub
        FROM coding_submissions s
        JOIN coding_questions q ON q.id = s.question_id
        WHERE s.is_run_only = 0
        GROUP BY s.student_id, s.question_id
      `).all();

  const subMeta = isComp
    ? db.prepare(`
        SELECT student_id, COUNT(*) AS cnt, GROUP_CONCAT(DISTINCT language) AS langs
        FROM coding_submissions
        WHERE competition_id = ? AND is_run_only = 0
        GROUP BY student_id
      `).all(competitionId)
    : db.prepare(`
        SELECT student_id, COUNT(*) AS cnt, GROUP_CONCAT(DISTINCT language) AS langs
        FROM coding_submissions
        WHERE is_run_only = 0
        GROUP BY student_id
      `).all();

  const metaByStu = Object.fromEntries(subMeta.map(m => [
    m.student_id,
    {
      cnt: m.cnt,
      langs: String(m.langs || '').split(',').filter(Boolean)
    }
  ]));

  const byStudent = new Map();
  for (const r of rows) {
    if (!byStudent.has(r.student_id)) {
      byStudent.set(r.student_id, {
        student_id: r.student_id,
        total_score: 0,
        solved_count: 0,
        easy_solved: 0,
        medium_solved: 0,
        hard_solved: 0,
        last_accepted_at: null
      });
    }
    const agg = byStudent.get(r.student_id);
    agg.total_score += Number(r.best_score || 0);
    if (r.is_solved) {
      agg.solved_count++;
      if (r.difficulty === 'Easy') agg.easy_solved++;
      else if (r.difficulty === 'Medium') agg.medium_solved++;
      else if (r.difficulty === 'Hard') agg.hard_solved++;
      if (!agg.last_accepted_at || (r.first_ac && r.first_ac > agg.last_accepted_at)) {
        agg.last_accepted_at = r.first_ac;
      }
    }
  }

  // Ensure registered competition participants without submissions still appear on comp leaderboard
  if (isComp) {
    const parts = db.prepare('SELECT student_id FROM coding_participants WHERE competition_id = ?').all(competitionId);
    for (const p of parts) {
      if (!byStudent.has(p.student_id)) {
        byStudent.set(p.student_id, {
          student_id: p.student_id,
          total_score: 0,
          solved_count: 0,
          easy_solved: 0,
          medium_solved: 0,
          hard_solved: 0,
          last_accepted_at: null
        });
      }
    }
  }

  const list = [...byStudent.values()].map(agg => {
    const m = metaByStu[agg.student_id] || { cnt: 0, langs: [] };
    return {
      ...agg,
      total_score: Number(agg.total_score.toFixed(2)),
      submissions_count: m.cnt,
      languages_used: JSON.stringify(m.langs)
    };
  });

  list.sort((a, b) => {
    if (b.total_score !== a.total_score) return b.total_score - a.total_score;
    if (b.solved_count !== a.solved_count) return b.solved_count - a.solved_count;
    if (a.last_accepted_at && b.last_accepted_at) return a.last_accepted_at.localeCompare(b.last_accepted_at);
    return a.student_id - b.student_id;
  });

  const upsert = db.prepare(`
    INSERT INTO coding_leaderboard (
      scope_key, competition_id, student_id, total_score, solved_count,
      easy_solved, medium_solved, hard_solved, submissions_count,
      languages_used, rank_position, last_accepted_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(scope_key, student_id) DO UPDATE SET
      total_score       = excluded.total_score,
      solved_count      = excluded.solved_count,
      easy_solved       = excluded.easy_solved,
      medium_solved     = excluded.medium_solved,
      hard_solved       = excluded.hard_solved,
      submissions_count = excluded.submissions_count,
      languages_used    = excluded.languages_used,
      rank_position     = excluded.rank_position,
      last_accepted_at  = excluded.last_accepted_at,
      updated_at        = datetime('now')
  `);

  const updatePart = isComp ? db.prepare(`
    UPDATE coding_participants
    SET total_score = ?, solved_count = ?, last_submission_at = COALESCE(?, last_submission_at)
    WHERE competition_id = ? AND student_id = ?
  `) : null;

  db.transaction(() => {
    list.forEach((item, idx) => {
      const rank = idx + 1;
      upsert.run(
        scopeKey,
        isComp ? competitionId : null,
        item.student_id,
        item.total_score,
        item.solved_count,
        item.easy_solved,
        item.medium_solved,
        item.hard_solved,
        item.submissions_count,
        item.languages_used,
        rank,
        item.last_accepted_at
      );
      if (updatePart) {
        updatePart.run(item.total_score, item.solved_count, item.last_accepted_at, competitionId, item.student_id);
      }
    });
  })();
}

/* ==========================================================================
   GET /api/coding/runtimes
   ========================================================================== */
// Competitions open and close on time even if the page is loaded or code is sent at that very moment.
router.use((_req, _res, next) => { syncCompetitions(); next(); });

router.get('/runtimes', (_req, res) => {
  res.json({ runtimes: detectRuntimes() });
});

/* ==========================================================================
   Coding Questions (Practice Bank + CMS)
   ========================================================================== */
/**
 * Students can open published problems. A draft opens to them only through a
 * competition that has started, so contest problems stay secret until then.
 */
function studentCanOpen(q) {
  if (q.status === 'published') return true;
  return q.status === 'draft' && Boolean(db.prepare(`
    SELECT 1 FROM competition_questions cq
    JOIN coding_competitions c ON c.id = cq.competition_id
    WHERE cq.question_id = ? AND c.is_active = 1 AND c.status IN ('live', 'ended', 'results_published')
  `).get(q.id));
}

router.get('/questions', (req, res) => {
  const { q, difficulty, tag, status } = req.query;
  const where = ['q.is_active = 1'];
  const params = [];

  if (!isStaff(req.user)) {
    where.push("q.status = 'published'");
  } else if (status) {
    where.push('q.status = ?');
    params.push(status);
  }

  if (difficulty && ['Easy', 'Medium', 'Hard'].includes(difficulty)) {
    where.push('q.difficulty = ?');
    params.push(difficulty);
  }
  if (tag) {
    where.push('q.tags LIKE ?');
    params.push(`%${tag}%`);
  }
  if (q) {
    where.push('(q.title LIKE ? OR q.description LIKE ? OR q.tags LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like);
  }

  const rows = db.prepare(`
    SELECT q.id, q.title, q.slug, q.difficulty, q.marks, q.time_limit_ms, q.memory_limit_mb,
           q.tags, q.status, q.supported_languages, q.created_at, q.updated_at,
           (SELECT COUNT(*) FROM coding_test_cases tc WHERE tc.question_id = q.id) AS test_case_count,
           (SELECT COUNT(*) FROM coding_submissions cs WHERE cs.question_id = q.id AND cs.is_run_only = 0) AS total_submissions,
           (SELECT COUNT(DISTINCT cs.student_id) FROM coding_submissions cs WHERE cs.question_id = q.id AND cs.status = 'accepted' AND cs.is_run_only = 0) AS solved_by_count
    FROM coding_questions q
    WHERE ${where.join(' AND ')}
    ORDER BY CASE q.difficulty WHEN 'Easy' THEN 1 WHEN 'Medium' THEN 2 ELSE 3 END, q.id ASC
  `).all(...params);

  let myByQ = {};
  if (req.user.role === 'student') {
    const mine = db.prepare(`
      SELECT question_id,
             COUNT(*) AS attempts,
             MAX(score) AS best_score,
             MAX(CASE WHEN status = 'accepted' THEN 1 ELSE 0 END) AS solved
      FROM coding_submissions
      WHERE student_id = ? AND is_run_only = 0
      GROUP BY question_id
    `).all(req.user.id);
    myByQ = Object.fromEntries(mine.map(m => [m.question_id, m]));
  }

  const questions = rows.map(r => ({
    ...r,
    supported_languages: parseJson(r.supported_languages, SUPPORTED_LANGUAGES),
    my_progress: myByQ[r.id] || { attempts: 0, best_score: 0, solved: 0 }
  }));

  res.json({ questions });
});

router.get('/questions/:id', (req, res) => {
  const q = db.prepare('SELECT * FROM coding_questions WHERE id = ? AND is_active = 1').get(req.params.id);
  if (!q) return res.status(404).json({ error: 'Coding question not found.' });
  if (!isStaff(req.user) && !studentCanOpen(q)) {
    return res.status(403).json({ error: 'This coding challenge is not published yet.' });
  }

  const testCases = isStaff(req.user)
    ? db.prepare('SELECT * FROM coding_test_cases WHERE question_id = ? ORDER BY sort_order ASC, id ASC').all(q.id)
    : db.prepare('SELECT id, input_data, expected_output, is_sample, weight, sort_order FROM coding_test_cases WHERE question_id = ? AND (is_sample = 1 OR is_hidden = 0) ORDER BY sort_order ASC, id ASC').all(q.id);

  const totalCases = db.prepare('SELECT COUNT(*) c FROM coding_test_cases WHERE question_id = ?').get(q.id).c;

  let mySubmissions = [];
  if (req.user.role === 'student') {
    mySubmissions = db.prepare(`
      SELECT id, language, status, passed_cases, total_cases, score, max_score, execution_time_ms, submitted_at, competition_id
      FROM coding_submissions
      WHERE question_id = ? AND student_id = ? AND is_run_only = 0
      ORDER BY submitted_at DESC, id DESC
      LIMIT 25
    `).all(q.id, req.user.id);
  }

  res.json({
    question: {
      ...q,
      supported_languages: parseJson(q.supported_languages, SUPPORTED_LANGUAGES),
      starter_code: { ...defaultStarterCode(q.title), ...parseJson(q.starter_code_json, {}) },
      total_test_cases: totalCases
    },
    test_cases: testCases,
    my_submissions: mySubmissions,
    runtimes: detectRuntimes()
  });
});

const questionBody = checkBody({
  text: ['title', 'description', 'input_format', 'output_format', 'constraints_text', 'sample_input', 'sample_output', 'tags'],
  numbers: ['marks', 'time_limit_ms', 'memory_limit_mb'],
  objects: ['test_cases']
});

router.post('/questions', requirePermission('manage_coding_challenges'), questionBody, (req, res) => {
  const b = req.body || {};
  if (!b.title?.trim() || !b.description?.trim()) {
    return res.status(400).json({ error: 'Title and problem description are required.' });
  }
  const difficulty = ['Easy', 'Medium', 'Hard'].includes(b.difficulty) ? b.difficulty : 'Easy';
  const marks = Math.max(1, Number(b.marks || 10));
  const timeLimit = Math.min(10000, Math.max(200, Number(b.time_limit_ms || 2000)));
  const memoryLimit = Math.max(32, Number(b.memory_limit_mb || 256));
  const status = ['draft', 'published', 'archived'].includes(b.status) ? b.status : 'published';
  const langs = Array.isArray(b.supported_languages) && b.supported_languages.length
    ? b.supported_languages.filter(l => SUPPORTED_LANGUAGES.includes(l))
    : SUPPORTED_LANGUAGES;
  const starter = typeof b.starter_code === 'object' && b.starter_code ? b.starter_code : defaultStarterCode(b.title.trim());

  const testCases = Array.isArray(b.test_cases) ? b.test_cases : [];
  if (!testCases.length && b.sample_output === undefined) {
    return res.status(400).json({ error: 'Add at least one test case.' });
  }

  const baseSlug = slugify(b.title) || 'challenge';
  const slug = `${baseSlug}-${Date.now().toString(36)}`;

  const id = db.transaction(() => {
    const info = db.prepare(`
      INSERT INTO coding_questions (
        title, slug, description, difficulty, marks, time_limit_ms, memory_limit_mb,
        input_format, output_format, constraints_text, sample_input, sample_output,
        supported_languages, starter_code_json, tags, status, is_active, created_by, updated_by
      ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1,?,?)
    `).run(
      b.title.trim(), slug, b.description.trim(), difficulty, marks, timeLimit, memoryLimit,
      b.input_format || '', b.output_format || '', b.constraints_text || '',
      b.sample_input || '', b.sample_output || '',
      JSON.stringify(langs), JSON.stringify(starter), b.tags || '',
      status, req.user.id, req.user.id
    );
    const qid = info.lastInsertRowid;

    const insTc = db.prepare(`
      INSERT INTO coding_test_cases (question_id, input_data, expected_output, is_sample, is_hidden, weight, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const casesToInsert = testCases.length
      ? testCases
      : [{ input_data: b.sample_input || '', expected_output: b.sample_output || '', is_sample: 1, is_hidden: 0, weight: 1 }];
    casesToInsert.forEach((tc, idx) => {
      insTc.run(
        qid,
        String(tc.input_data ?? ''),
        String(tc.expected_output ?? ''),
        tc.is_sample ? 1 : 0,
        tc.is_hidden === false || tc.is_hidden === 0 || tc.is_sample ? 0 : 1,
        Math.max(0.1, Number(tc.weight || 1)),
        idx
      );
    });
    return qid;
  })();

  logActivity(req.user, 'create_coding_question', 'coding_question', id, `Created coding question "${b.title.trim()}" (${difficulty})`);
  res.status(201).json({ id, message: 'Coding question created.' });
});

router.put('/questions/:id', requirePermission('manage_coding_challenges'), questionBody, (req, res) => {
  const existing = db.prepare('SELECT * FROM coding_questions WHERE id = ? AND is_active = 1').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Coding question not found.' });

  const b = req.body || {};
  const title = (b.title || existing.title).trim();
  const description = (b.description || existing.description).trim();
  const difficulty = ['Easy', 'Medium', 'Hard'].includes(b.difficulty) ? b.difficulty : existing.difficulty;
  const marks = b.marks !== undefined ? Math.max(1, Number(b.marks)) : existing.marks;
  const timeLimit = b.time_limit_ms !== undefined ? Math.min(10000, Math.max(200, Number(b.time_limit_ms))) : existing.time_limit_ms;
  const memoryLimit = b.memory_limit_mb !== undefined ? Math.max(32, Number(b.memory_limit_mb)) : existing.memory_limit_mb;
  const status = ['draft', 'published', 'archived'].includes(b.status) ? b.status : existing.status;
  const langs = Array.isArray(b.supported_languages) && b.supported_languages.length
    ? JSON.stringify(b.supported_languages.filter(l => SUPPORTED_LANGUAGES.includes(l)))
    : existing.supported_languages;
  const starter = b.starter_code ? JSON.stringify(b.starter_code) : existing.starter_code_json;

  db.transaction(() => {
    db.prepare(`
      UPDATE coding_questions SET
        title = ?, description = ?, difficulty = ?, marks = ?, time_limit_ms = ?, memory_limit_mb = ?,
        input_format = ?, output_format = ?, constraints_text = ?, sample_input = ?, sample_output = ?,
        supported_languages = ?, starter_code_json = ?, tags = ?, status = ?, updated_by = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(
      title, description, difficulty, marks, timeLimit, memoryLimit,
      b.input_format ?? existing.input_format, b.output_format ?? existing.output_format,
      b.constraints_text ?? existing.constraints_text, b.sample_input ?? existing.sample_input,
      b.sample_output ?? existing.sample_output, langs, starter,
      b.tags ?? existing.tags, status, req.user.id, existing.id
    );

    if (Array.isArray(b.test_cases) && b.test_cases.length) {
      db.prepare('DELETE FROM coding_test_cases WHERE question_id = ?').run(existing.id);
      const insTc = db.prepare(`
        INSERT INTO coding_test_cases (question_id, input_data, expected_output, is_sample, is_hidden, weight, sort_order)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      b.test_cases.forEach((tc, idx) => {
        insTc.run(
          existing.id,
          String(tc.input_data ?? ''),
          String(tc.expected_output ?? ''),
          tc.is_sample ? 1 : 0,
          tc.is_hidden === false || tc.is_hidden === 0 || tc.is_sample ? 0 : 1,
          Math.max(0.1, Number(tc.weight || 1)),
          idx
        );
      });
    }
  })();

  logActivity(req.user, 'update_coding_question', 'coding_question', existing.id, `Updated coding question "${title}"`);
  res.json({ message: 'Coding question updated.' });
});

router.delete('/questions/:id', requirePermission('manage_coding_challenges'), (req, res) => {
  const existing = db.prepare('SELECT * FROM coding_questions WHERE id = ? AND is_active = 1').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Coding question not found.' });

  db.prepare('DELETE FROM coding_questions WHERE id = ?').run(existing.id);
  recomputeLeaderboard('global', null);
  logActivity(req.user, 'delete_coding_question', 'coding_question', existing.id, `Deleted coding question "${existing.title}"`);
  res.json({ message: 'Coding question deleted.' });
});

/* ==========================================================================
   Run Sample & Submit Code
   ========================================================================== */

// Running code costs real CPU on this server, so only the roles that use the
// coding module may do it, each user at most RUNS_PER_MINUTE times a minute and
// one run at a time.
const RUNS_PER_MINUTE = 20;
const canRunCode = requireRole('student', 'officer', 'admin');
const runLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: RUNS_PER_MINUTE,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => `user:${req.user.id}`,
  message: { error: 'Too many code runs. Wait a minute and try again.' }
});
const runningUsers = new Set();
function oneRunAtATime(req, res, next) {
  const key = req.user.id;
  if (runningUsers.has(key)) {
    return res.status(429).json({ error: 'Your previous run is still in progress. Wait for it to finish.' });
  }
  runningUsers.add(key);
  let released = false;
  const release = () => { if (!released) { released = true; runningUsers.delete(key); } };
  res.on('finish', release);
  res.on('close', release);
  next();
}
const codeRunGuards = [canRunCode, runLimiter, oneRunAtATime];

router.post('/questions/:id/run', codeRunGuards, async (req, res) => {
  const q = db.prepare('SELECT * FROM coding_questions WHERE id = ? AND is_active = 1').get(req.params.id);
  if (!q) return res.status(404).json({ error: 'Coding question not found.' });
  if (!isStaff(req.user) && !studentCanOpen(q)) {
    return res.status(403).json({ error: 'This coding challenge is not published.' });
  }

  const { language, source_code, custom_input } = req.body || {};
  const allowedLangs = parseJson(q.supported_languages, SUPPORTED_LANGUAGES);
  if (!allowedLangs.includes(language)) {
    return res.status(400).json({ error: `Language "${language}" is not enabled for this problem.` });
  }

  let cases = [];
  if (custom_input !== undefined && custom_input !== null && String(custom_input) !== '') {
    cases = [{ id: 0, input_data: String(custom_input), expected_output: '', is_sample: 1, is_hidden: 0, weight: 1 }];
  } else {
    cases = db.prepare('SELECT * FROM coding_test_cases WHERE question_id = ? AND (is_sample = 1 OR is_hidden = 0) ORDER BY sort_order ASC, id ASC').all(q.id);
    if (!cases.length) {
      cases = [{ id: 0, input_data: q.sample_input || '', expected_output: q.sample_output || '', is_sample: 1, is_hidden: 0, weight: 1 }];
    }
  }

  const result = await evaluateTestCases({
    language,
    sourceCode: source_code,
    testCases: cases,
    timeLimitMs: q.time_limit_ms
  });

  res.json({
    run_only: true,
    custom_mode: custom_input !== undefined && custom_input !== null && String(custom_input) !== '',
    ...result
  });
});

router.post('/questions/:id/submit', codeRunGuards, async (req, res) => {
  const q = db.prepare('SELECT * FROM coding_questions WHERE id = ? AND is_active = 1').get(req.params.id);
  if (!q) return res.status(404).json({ error: 'Coding question not found.' });
  if (!isStaff(req.user) && !studentCanOpen(q)) {
    return res.status(403).json({ error: 'This coding challenge is not published.' });
  }

  const { language, source_code, competition_id } = req.body || {};
  const allowedLangs = parseJson(q.supported_languages, SUPPORTED_LANGUAGES);
  if (!allowedLangs.includes(language)) {
    return res.status(400).json({ error: `Language "${language}" is not enabled for this problem.` });
  }

  // Absent, null or '' means a practice submission; anything else must be a
  // real competition id. A boolean or object here used to crash the server.
  const hasCompetition = competition_id !== undefined && competition_id !== null && competition_id !== '';
  const competitionId = hasCompetition ? Number(competition_id) : null;
  if (hasCompetition && (typeof competition_id === 'boolean' || !Number.isInteger(competitionId) || competitionId <= 0)) {
    return res.status(400).json({ error: 'Choose a valid competition.' });
  }

  let comp = null;
  let maxMarks = Number(q.marks || 10);
  if (competitionId) {
    comp = db.prepare('SELECT * FROM coding_competitions WHERE id = ? AND is_active = 1').get(competitionId);
    if (!comp) return res.status(404).json({ error: 'Competition not found.' });
    if (!isStaff(req.user) && comp.status !== 'live') {
      return res.status(400).json({ error: `Submissions are closed; competition status is "${comp.status}".` });
    }
    const cq = db.prepare('SELECT marks FROM competition_questions WHERE competition_id = ? AND question_id = ?').get(comp.id, q.id);
    if (!cq) return res.status(400).json({ error: 'This question is not part of the selected competition.' });
    if (cq.marks) maxMarks = Number(cq.marks);

    if (req.user.role === 'student') {
      db.prepare(`
        INSERT OR IGNORE INTO coding_participants (competition_id, student_id, status)
        VALUES (?, ?, 'active')
      `).run(comp.id, req.user.id);
      db.prepare(`
        UPDATE coding_participants SET status = 'active'
        WHERE competition_id = ? AND student_id = ? AND status = 'registered'
      `).run(comp.id, req.user.id);
    }
  }

  let testCases = db.prepare('SELECT * FROM coding_test_cases WHERE question_id = ? ORDER BY sort_order ASC, id ASC').all(q.id);
  if (!testCases.length) {
    testCases = [{ id: 0, input_data: q.sample_input || '', expected_output: q.sample_output || '', is_sample: 1, is_hidden: 0, weight: 1 }];
  }

  const evalRes = await evaluateTestCases({
    language,
    sourceCode: source_code,
    testCases,
    timeLimitMs: q.time_limit_ms
  });

  const totalWeight = testCases.reduce((acc, tc) => acc + Number(tc.weight || 1), 0) || 1;
  const passedWeight = evalRes.testResults.reduce((acc, tr) => acc + (tr.passed ? Number(tr.weight || 1) : 0), 0);
  const score = evalRes.status === 'accepted'
    ? maxMarks
    : Number(((passedWeight / totalWeight) * maxMarks).toFixed(2));

  const subId = db.prepare(`
    INSERT INTO coding_submissions (
      question_id, competition_id, student_id, language, source_code, status,
      passed_cases, total_cases, score, max_score, execution_time_ms,
      stdout, stderr, test_results_json, is_run_only
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
  `).run(
    q.id,
    comp ? comp.id : null,
    req.user.id,
    language,
    String(source_code || ''),
    evalRes.status,
    evalRes.passedCases,
    evalRes.totalCases,
    score,
    maxMarks,
    evalRes.executionTimeMs,
    evalRes.stdout,
    evalRes.stderr,
    JSON.stringify(evalRes.testResults)
  ).lastInsertRowid;

  if (req.user.role === 'student') {
    recomputeLeaderboard('global', null);
    if (comp) {
      recomputeLeaderboard(`comp_${comp.id}`, comp.id);
    }
    if (evalRes.status === 'accepted') {
      try {
        refreshStudentRecommendations(req.user.id, 'profile_updated', `Accepted coding solution in ${language}.`);
      } catch (e) { console.error('Coding recommendation refresh failed:', e); }
    }
  }

  res.status(201).json({
    submission_id: subId,
    status: evalRes.status,
    passed_cases: evalRes.passedCases,
    total_cases: evalRes.totalCases,
    score,
    max_score: maxMarks,
    execution_time_ms: evalRes.executionTimeMs,
    stdout: evalRes.stdout,
    stderr: evalRes.stderr,
    test_results: evalRes.testResults
  });
});

/* ==========================================================================
   Student Stats & Submissions History
   ========================================================================== */
router.get('/my-stats', requireRole('student'), (req, res) => {
  const lb = db.prepare(`
    SELECT total_score, solved_count, easy_solved, medium_solved, hard_solved,
           submissions_count, languages_used, rank_position
    FROM coding_leaderboard
    WHERE scope_key = 'global' AND student_id = ?
  `).get(req.user.id);

  const subStats = db.prepare(`
    SELECT COUNT(*) AS total,
           SUM(CASE WHEN status = 'accepted' THEN 1 ELSE 0 END) AS accepted
    FROM coding_submissions
    WHERE student_id = ? AND is_run_only = 0
  `).get(req.user.id);

  const comps = db.prepare(`
    SELECT c.id, c.title, c.status, c.results_published, cp.total_score, cp.solved_count,
           cl.rank_position
    FROM coding_participants cp
    JOIN coding_competitions c ON c.id = cp.competition_id
    LEFT JOIN coding_leaderboard cl ON cl.scope_key = ('comp_' || c.id) AND cl.student_id = cp.student_id
    WHERE cp.student_id = ?
    ORDER BY c.created_at DESC
  `).all(req.user.id);

  const recentSubmissions = db.prepare(`
    SELECT s.id, s.question_id, q.title AS question_title, q.difficulty,
           s.competition_id, s.language, s.status, s.passed_cases, s.total_cases,
           s.score, s.max_score, s.execution_time_ms, s.submitted_at
    FROM coding_submissions s
    JOIN coding_questions q ON q.id = s.question_id
    WHERE s.student_id = ? AND s.is_run_only = 0
    ORDER BY s.submitted_at DESC, s.id DESC
    LIMIT 30
  `).all(req.user.id);

  const totalPublished = db.prepare("SELECT COUNT(*) c FROM coding_questions WHERE status = 'published' AND is_active = 1").get().c;
  const totalSubs = subStats?.total || 0;
  const acceptedSubs = subStats?.accepted || 0;

  res.json({
    summary: {
      total_score: lb?.total_score || 0,
      solved_count: lb?.solved_count || 0,
      easy_solved: lb?.easy_solved || 0,
      medium_solved: lb?.medium_solved || 0,
      hard_solved: lb?.hard_solved || 0,
      global_rank: lb?.rank_position || null,
      total_questions: totalPublished,
      total_submissions: totalSubs,
      accepted_submissions: acceptedSubs,
      acceptance_rate: totalSubs ? Math.round((acceptedSubs / totalSubs) * 100) : 0,
      languages_used: parseJson(lb?.languages_used || '[]', [])
    },
    competitions: comps,
    recent_submissions: recentSubmissions
  });
});

router.get('/submissions', (req, res) => {
  const where = ['s.is_run_only = 0'];
  const params = [];

  if (req.user.role === 'student') {
    where.push('s.student_id = ?');
    params.push(req.user.id);
  } else if (!isStaff(req.user)) {
    return res.status(403).json({ error: 'Not available for your account type.' });
  }

  if (req.query.question_id) { where.push('s.question_id = ?'); params.push(Number(req.query.question_id)); }
  if (req.query.competition_id) { where.push('s.competition_id = ?'); params.push(Number(req.query.competition_id)); }
  if (req.query.student_id && isStaff(req.user)) { where.push('s.student_id = ?'); params.push(Number(req.query.student_id)); }
  if (req.query.language) { where.push('s.language = ?'); params.push(req.query.language); }
  if (req.query.status) { where.push('s.status = ?'); params.push(req.query.status); }
  if (req.query.q && isStaff(req.user)) {
    where.push('(u.name LIKE ? OR st.roll_no LIKE ? OR q.title LIKE ?)');
    const like = `%${req.query.q}%`;
    params.push(like, like, like);
  }

  const limit = Math.min(200, Math.max(10, Number(req.query.limit || 80)));

  const rows = db.prepare(`
    SELECT s.id, s.question_id, s.competition_id, s.student_id, s.language, s.status,
           s.passed_cases, s.total_cases, s.score, s.max_score, s.execution_time_ms, s.submitted_at,
           q.title AS question_title, q.difficulty,
           c.title AS competition_title,
           u.name AS student_name, st.roll_no, st.department
    FROM coding_submissions s
    JOIN coding_questions q ON q.id = s.question_id
    LEFT JOIN coding_competitions c ON c.id = s.competition_id
    JOIN users u ON u.id = s.student_id
    LEFT JOIN students st ON st.user_id = s.student_id
    WHERE ${where.join(' AND ')}
    ORDER BY s.submitted_at DESC, s.id DESC
    LIMIT ?
  `).all(...params, limit);

  res.json({ submissions: rows });
});

router.get('/submissions/:id', (req, res) => {
  const sub = db.prepare(`
    SELECT s.*, q.title AS question_title, q.difficulty,
           u.name AS student_name, st.roll_no, st.department
    FROM coding_submissions s
    JOIN coding_questions q ON q.id = s.question_id
    JOIN users u ON u.id = s.student_id
    LEFT JOIN students st ON st.user_id = s.student_id
    WHERE s.id = ?
  `).get(req.params.id);

  if (!sub) return res.status(404).json({ error: 'Submission not found.' });
  if (!isStaff(req.user) && sub.student_id !== req.user.id) {
    return res.status(403).json({ error: 'You cannot inspect another student’s submission.' });
  }

  let testResults = parseJson(sub.test_results_json, []);
  if (!isStaff(req.user)) {
    testResults = testResults.map(tr => tr.is_hidden
      ? { ...tr, input: null, expected_output: null, actual_output: null }
      : tr);
  }

  res.json({
    submission: {
      ...sub,
      test_results: testResults
    }
  });
});

/* ==========================================================================
   Coding Competitions
   ========================================================================== */
router.get('/competitions', (req, res) => {
  const where = ['c.is_active = 1'];
  if (!isStaff(req.user)) {
    where.push("c.status <> 'draft'");
  }

  const rows = db.prepare(`
    SELECT c.*,
           (SELECT COUNT(*) FROM competition_questions cq WHERE cq.competition_id = c.id) AS question_count,
           (SELECT COUNT(*) FROM coding_participants cp WHERE cp.competition_id = c.id) AS participant_count,
           (SELECT COUNT(*) FROM coding_submissions cs WHERE cs.competition_id = c.id AND cs.is_run_only = 0) AS submission_count
    FROM coding_competitions c
    WHERE ${where.join(' AND ')}
    ORDER BY CASE c.status WHEN 'live' THEN 1 WHEN 'upcoming' THEN 2 WHEN 'results_published' THEN 3 WHEN 'ended' THEN 4 ELSE 5 END,
             c.created_at DESC
  `).all();

  let myRegs = {};
  if (req.user.role === 'student') {
    const regs = db.prepare(`
      SELECT cp.competition_id, cp.status, cp.total_score, cp.solved_count, cl.rank_position
      FROM coding_participants cp
      LEFT JOIN coding_leaderboard cl ON cl.scope_key = ('comp_' || cp.competition_id) AND cl.student_id = cp.student_id
      WHERE cp.student_id = ?
    `).all(req.user.id);
    myRegs = Object.fromEntries(regs.map(r => [r.competition_id, r]));
  }

  res.json({
    competitions: rows.map(r => ({
      ...r,
      my_participation: myRegs[r.id] || null
    }))
  });
});

router.get('/competitions/:id', (req, res) => {
  const c = db.prepare('SELECT * FROM coding_competitions WHERE id = ? AND is_active = 1').get(req.params.id);
  if (!c) return res.status(404).json({ error: 'Competition not found.' });
  if (!isStaff(req.user) && c.status === 'draft') {
    return res.status(403).json({ error: 'Competition is not published yet.' });
  }

  const canSeeQuestions = isStaff(req.user) || ['live', 'ended', 'results_published'].includes(c.status);
  const questions = canSeeQuestions
    ? db.prepare(`
        SELECT q.id, q.title, q.difficulty, COALESCE(cq.marks, q.marks) AS marks, q.time_limit_ms, q.tags, cq.sort_order
        FROM competition_questions cq
        JOIN coding_questions q ON q.id = cq.question_id
        WHERE cq.competition_id = ? AND q.is_active = 1
        ORDER BY cq.sort_order ASC, q.id ASC
      `).all(c.id)
    : [];

  let myParticipation = null;
  let mySolvedMap = {};
  if (req.user.role === 'student') {
    myParticipation = db.prepare(`
      SELECT cp.*, cl.rank_position
      FROM coding_participants cp
      LEFT JOIN coding_leaderboard cl ON cl.scope_key = ('comp_' || cp.competition_id) AND cl.student_id = cp.student_id
      WHERE cp.competition_id = ? AND cp.student_id = ?
    `).get(c.id, req.user.id);

    const subs = db.prepare(`
      SELECT question_id, MAX(score) AS best_score, MAX(CASE WHEN status = 'accepted' THEN 1 ELSE 0 END) AS solved
      FROM coding_submissions
      WHERE competition_id = ? AND student_id = ? AND is_run_only = 0
      GROUP BY question_id
    `).all(c.id, req.user.id);
    mySolvedMap = Object.fromEntries(subs.map(s => [s.question_id, s]));
  }

  const canSeeLeaderboard = isStaff(req.user) || c.status === 'live' || c.results_published === 1;
  const leaderboard = canSeeLeaderboard
    ? db.prepare(`
        SELECT cl.*, u.name AS student_name, st.roll_no, st.department
        FROM coding_leaderboard cl
        JOIN users u ON u.id = cl.student_id
        LEFT JOIN students st ON st.user_id = cl.student_id
        WHERE cl.scope_key = ?
        ORDER BY cl.rank_position ASC, cl.total_score DESC
        LIMIT 100
      `).all(`comp_${c.id}`).map(r => ({
        ...r,
        languages_used: parseJson(r.languages_used, [])
      }))
    : [];

  const participantCount = db.prepare('SELECT COUNT(*) cnt FROM coding_participants WHERE competition_id = ?').get(c.id).cnt;

  res.json({
    competition: { ...c, participant_count: participantCount },
    questions: questions.map(q => ({ ...q, my_progress: mySolvedMap[q.id] || { best_score: 0, solved: 0 } })),
    my_participation: myParticipation,
    leaderboard
  });
});

router.post('/competitions/:id/join', requireRole('student'), (req, res) => {
  const c = db.prepare('SELECT * FROM coding_competitions WHERE id = ? AND is_active = 1').get(req.params.id);
  if (!c) return res.status(404).json({ error: 'Competition not found.' });
  if (!['upcoming', 'live'].includes(c.status)) {
    return res.status(400).json({ error: 'Registration is closed for this competition.' });
  }

  db.prepare(`
    INSERT OR IGNORE INTO coding_participants (competition_id, student_id, status)
    VALUES (?, ?, ?)
  `).run(c.id, req.user.id, c.status === 'live' ? 'active' : 'registered');

  recomputeLeaderboard(`comp_${c.id}`, c.id);
  res.json({ message: `Registered for "${c.title}".` });
});

const questionExists = (id) => db.prepare('SELECT id FROM coding_questions WHERE id = ?').get(id);
const competitionBody = checkBody({ text: ['title', 'description', 'rules', 'start_at', 'end_at'], numbers: ['duration_minutes'] });

router.post('/competitions', requirePermission('manage_coding_competitions'), competitionBody, (req, res) => {
  const b = req.body || {};
  if (!b.title?.trim()) return res.status(400).json({ error: 'Competition title is required.' });
  const status = ['draft', 'upcoming', 'live', 'ended', 'results_published'].includes(b.status) ? b.status : 'upcoming';
  const duration = Math.max(10, Number(b.duration_minutes || 90));
  const questionIds = Array.isArray(b.question_ids) ? b.question_ids.map(Number).filter(Boolean) : [];
  if (questionIds.some(qid => !questionExists(qid))) {
    return res.status(400).json({ error: 'One of the chosen questions no longer exists. Reload the list and try again.' });
  }

  const problem = scheduleProblem(status, b.start_at, b.end_at);
  if (problem) return res.status(400).json({ error: problem });

  const id = db.transaction(() => {
    const info = db.prepare(`
      INSERT INTO coding_competitions (
        title, description, rules, start_at, end_at, duration_minutes,
        status, results_published, is_active, created_by, updated_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `).run(
      b.title.trim(), b.description || '', b.rules || '',
      b.start_at || null, b.end_at || null, duration,
      status, status === 'results_published' ? 1 : 0, req.user.id, req.user.id
    );
    const cid = info.lastInsertRowid;
    const addQ = db.prepare('INSERT OR IGNORE INTO competition_questions (competition_id, question_id, sort_order) VALUES (?,?,?)');
    questionIds.forEach((qid, idx) => addQ.run(cid, qid, idx));
    return cid;
  })();

  logActivity(req.user, 'create_coding_competition', 'coding_competition', id, `Created competition "${b.title.trim()}"`);
  if (['upcoming', 'live'].includes(status)) {
    notifyRole('student', `New Coding Competition: ${b.title.trim()}`,
      status === 'live' ? 'The coding competition is live now. Join from the Coding Challenges section.' : 'Registration is now open in Coding Challenges.',
      `#/coding/competitions/${id}`);
  }
  res.status(201).json({ id, message: 'Coding competition created.' });
});

router.put('/competitions/:id', requirePermission('manage_coding_competitions'), competitionBody, (req, res) => {
  const existing = db.prepare('SELECT * FROM coding_competitions WHERE id = ? AND is_active = 1').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Competition not found.' });

  const b = req.body || {};
  const questionIds = Array.isArray(b.question_ids) ? b.question_ids.map(Number).filter(Boolean) : [];
  if (questionIds.some(qid => !questionExists(qid))) {
    return res.status(400).json({ error: 'One of the chosen questions no longer exists. Reload the list and try again.' });
  }
  const status = ['draft', 'upcoming', 'live', 'ended', 'results_published'].includes(b.status) ? b.status : existing.status;
  const problem = scheduleProblem(status,
    b.start_at !== undefined ? b.start_at : existing.start_at, b.end_at !== undefined ? b.end_at : existing.end_at);
  if (problem) return res.status(400).json({ error: problem });

  db.transaction(() => {
    db.prepare(`
      UPDATE coding_competitions SET
        title = ?, description = ?, rules = ?, start_at = ?, end_at = ?,
        duration_minutes = ?, status = ?, results_published = ?, updated_by = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(
      (b.title || existing.title).trim(),
      b.description ?? existing.description,
      b.rules ?? existing.rules,
      b.start_at !== undefined ? (b.start_at || null) : existing.start_at,
      b.end_at !== undefined ? (b.end_at || null) : existing.end_at,
      b.duration_minutes ? Math.max(10, Number(b.duration_minutes)) : existing.duration_minutes,
      status,
      status === 'results_published' ? 1 : existing.results_published,
      req.user.id,
      existing.id
    );

    if (Array.isArray(b.question_ids)) {
      db.prepare('DELETE FROM competition_questions WHERE competition_id = ?').run(existing.id);
      const addQ = db.prepare('INSERT OR IGNORE INTO competition_questions (competition_id, question_id, sort_order) VALUES (?,?,?)');
      questionIds.forEach((qid, idx) => addQ.run(existing.id, qid, idx));
    }
  })();

  logActivity(req.user, 'update_coding_competition', 'coding_competition', existing.id, `Updated competition "${b.title || existing.title}"`);
  res.json({ message: 'Competition updated.' });
});

router.delete('/competitions/:id', requirePermission('manage_coding_competitions'), (req, res) => {
  const existing = db.prepare('SELECT * FROM coding_competitions WHERE id = ? AND is_active = 1').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Competition not found.' });

  db.prepare('DELETE FROM coding_competitions WHERE id = ?').run(existing.id);
  logActivity(req.user, 'delete_coding_competition', 'coding_competition', existing.id, `Deleted competition "${existing.title}"`);
  res.json({ message: 'Competition deleted.' });
});

router.post('/competitions/:id/publish-results', requirePermission('manage_coding_competitions'), (req, res) => {
  const existing = db.prepare('SELECT * FROM coding_competitions WHERE id = ? AND is_active = 1').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Competition not found.' });

  recomputeLeaderboard(`comp_${existing.id}`, existing.id);
  db.prepare(`
    UPDATE coding_competitions
    SET status = 'results_published', results_published = 1, updated_by = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(req.user.id, existing.id);

  const standings = db.prepare(`
    SELECT student_id, rank_position, total_score
    FROM coding_leaderboard
    WHERE scope_key = ?
  `).all(`comp_${existing.id}`);

  for (const row of standings) {
    notify(
      row.student_id,
      `Results Published: ${existing.title}`,
      `You placed #${row.rank_position} with ${row.total_score} points.`,
      `#/coding/competitions/${existing.id}`
    );
  }

  logActivity(req.user, 'publish_competition_results', 'coding_competition', existing.id,
    `Published results for "${existing.title}" (${standings.length} participants)`);
  res.json({ message: 'Competition results published and participants notified.', participants: standings.length });
});

/* ==========================================================================
   Leaderboards (Global & Competition, Privacy-aware for Recruiters)
   ========================================================================== */
router.get('/leaderboard', (req, res) => {
  const compId = req.query.competition_id ? Number(req.query.competition_id) : null;
  const scopeKey = compId ? `comp_${compId}` : 'global';
  const staff = isStaff(req.user);

  // A competition's standings follow the same rule as its detail page:
  // visible while live or once results are published (BUG-015).
  if (compId && !staff) {
    const comp = db.prepare('SELECT status, results_published FROM coding_competitions WHERE id = ? AND is_active = 1').get(compId);
    if (!comp || !(comp.status === 'live' || comp.results_published === 1)) {
      return res.json({ leaderboard: [], scope: scopeKey, hidden: true });
    }
  }

  const where = ['cl.scope_key = ?', "u.status = 'active'"];
  const params = [scopeKey];

  if (req.user.role === 'recruiter') {
    where.push('COALESCE(v.show_to_recruiters, 0) = 1');
    where.push('COALESCE(v.show_coding_stats, 0) = 1');
    where.push('COALESCE(v.officer_approved, 0) = 1');
  }
  if (req.query.department) {
    where.push('st.department = ?');
    params.push(req.query.department);
  }
  if (req.query.language) {
    where.push('cl.languages_used LIKE ?');
    params.push(`%"${req.query.language}"%`);
  }

  const rows = db.prepare(`
    SELECT cl.*, u.name AS student_name, st.roll_no, st.department
    FROM coding_leaderboard cl
    JOIN users u ON u.id = cl.student_id
    LEFT JOIN students st ON st.user_id = cl.student_id
    LEFT JOIN student_profile_visibility v ON v.student_id = cl.student_id
    WHERE ${where.join(' AND ')}
    ORDER BY cl.total_score DESC, cl.solved_count DESC, cl.last_accepted_at ASC
    LIMIT 100
  `).all(...params).map((r, idx) => ({
    // Only what the leaderboard shows. CGPA and batch never leave the
    // server here, and roll numbers only go to staff (BUG-015).
    student_id: r.student_id,
    student_name: r.student_name,
    department: r.department,
    roll_no: staff ? r.roll_no : undefined,
    total_score: r.total_score,
    solved_count: r.solved_count,
    easy_solved: r.easy_solved,
    medium_solved: r.medium_solved,
    hard_solved: r.hard_solved,
    rank_position: r.rank_position,
    display_rank: idx + 1,
    languages_used: parseJson(r.languages_used, [])
  }));

  res.json({ leaderboard: rows, scope: scopeKey });
});

module.exports = router;
module.exports.recomputeLeaderboard = recomputeLeaderboard;
