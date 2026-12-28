'use strict';
const express = require('express');
const db = require('../db');
const { requireAuth, requireRole, requirePermission } = require('../middleware/auth');
const { checkBody } = require('../utils/validate');
const { readPage, orderBy, paging } = require('../utils/paginate');
const { logActivity, hasPermission } = require('../utils/activity');
const {
  getAiConfig,
  generateNextQuestion,
  evaluateAnswer,
  analyseDelivery,
  finalizeInterviewReport,
  buildPortalRoadmapLinks,
  buildLearningRecommendations
} = require('../utils/aiInterviewer');
const { canAsk } = require('../utils/ai');

const router = express.Router();
router.use(requireAuth);

const DISCLAIMER = 'AI-generated practice guidance only. This feedback is for learning purposes and is not an official recruitment decision.';

const TARGET_ROLES = [
  'Software Engineer',
  'Full Stack Developer',
  'Frontend Developer',
  'Backend Developer',
  'Cybersecurity Analyst',
  'SOC Analyst',
  'Data Analyst',
  'QA Engineer',
  'Cloud / DevOps Trainee',
  'Business / Management Trainee',
  'Accounts / Finance Trainee',
  'Banking Trainee',
  'Sales / Marketing Trainee'
];

function parseJson(raw, fallback) {
  if (raw === null || raw === undefined) return fallback;
  if (typeof raw !== 'string') return raw;
  try {
    const v = JSON.parse(raw);
    return v ?? fallback;
  } catch {
    return fallback;
  }
}

function slugify(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

function getSettings() {
  db.prepare('INSERT OR IGNORE INTO mock_interview_settings (id) VALUES (1)').run();
  return db.prepare('SELECT * FROM mock_interview_settings WHERE id = 1').get();
}

function getRemainingSeconds(interview) {
  if (!interview || interview.status !== 'in_progress') return 0;
  const expMs = new Date(String(interview.expires_at).replace(' ', 'T') + 'Z').getTime();
  if (Number.isNaN(expMs)) return 0;
  return Math.max(0, Math.floor((expMs - Date.now()) / 1000));
}

function checkAndHandleExpiration(interview) {
  if (!interview || interview.status !== 'in_progress') return interview;
  if (getRemainingSeconds(interview) <= 0) {
    finalizeInterviewReport(interview.id, 'timed_out');
    return db.prepare('SELECT * FROM mock_interviews WHERE id = ?').get(interview.id);
  }
  return interview;
}

function requireStaffReportAccess(req, res, next) {
  if (req.user.role === 'admin') return next();
  if (req.user.role === 'officer' && (hasPermission(req.user, 'manage_mock_interviews') || hasPermission(req.user, 'view_reports'))) {
    return next();
  }
  return res.status(403).json({ error: 'You do not have permission to view interview reports.' });
}

function buildConversationState(interviewId, { hidePrivateAnswers = false } = {}) {
  const interview = db.prepare(`
    SELECT mi.*, c.name AS company_name, c.industry AS company_industry,
           d.title AS drive_title, d.description AS drive_description,
           d.responsibilities AS drive_responsibilities, d.required_skills, d.preferred_skills
    FROM mock_interviews mi
    LEFT JOIN companies c ON c.id = mi.company_id
    LEFT JOIN drives d ON d.id = mi.drive_id
    WHERE mi.id = ?
  `).get(interviewId);

  if (!interview) return null;

  // "Feedback at the end" works like a real interview: scores, feedback and
  // expected points stay on the server until the interview is over.
  const holdFeedback = interview.feedback_mode === 'end' && interview.status === 'in_progress';

  // The points a good answer should cover are shown only once the question
  // has been answered (or skipped); before that they would hand the student
  // the answer (BUG-016).
  const answeredIds = new Set(db.prepare('SELECT question_id FROM interview_answers WHERE interview_id = ?')
    .all(interviewId).map(a => a.question_id));
  const questions = db.prepare(`
    SELECT * FROM interview_questions WHERE interview_id = ? ORDER BY question_number ASC
  `).all(interviewId).map(q => {
    const { expected_points_json, ...rest } = q;
    return answeredIds.has(q.id) && !holdFeedback
      ? { ...rest, expected_points: parseJson(expected_points_json, []) }
      : { ...rest, expected_points: [] };
  });

  const answers = db.prepare(`
    SELECT * FROM interview_answers WHERE interview_id = ? ORDER BY id ASC
  `).all(interviewId).map(a => {
    if (!hidePrivateAnswers) return a;
    return {
      ...a,
      answer_text: a.is_skipped ? '' : '[Private — individual answers restricted by placement cell settings]',
      raw_transcript: ''
    };
  });

  const evaluations = holdFeedback ? [] : db.prepare(`
    SELECT * FROM interview_evaluations WHERE interview_id = ? ORDER BY id ASC
  `).all(interviewId).map(e => ({
    ...e,
    mistakes: parseJson(e.mistakes_json, []),
    missing_points: parseJson(e.missing_points_json, []),
    improvements: parseJson(e.improvements_json, [])
  }));

  const reportRaw = db.prepare('SELECT * FROM interview_reports WHERE interview_id = ?').get(interviewId);
  const report = reportRaw ? {
    ...reportRaw,
    category_breakdown: parseJson(reportRaw.category_breakdown_json, []),
    round_breakdown: parseJson(reportRaw.round_breakdown_json, []),
    strengths: parseJson(reportRaw.strengths_json, []),
    weaknesses: parseJson(reportRaw.weaknesses_json, []),
    weak_topics: parseJson(reportRaw.weak_topics_json, []),
    recommendations: parseJson(reportRaw.recommendations_json, {}),
    roadmap_links: parseJson(reportRaw.roadmap_links_json, []),
    company_readiness: parseJson(reportRaw.company_readiness_json, null)
  } : null;

  // Left out for staff when answers are private: it describes the answer text.
  const deliveryByQ = {};
  if (!holdFeedback && !hidePrivateAnswers) {
    const byId = new Map(questions.map(q => [q.id, q]));
    for (const a of answers) {
      if (!a.is_skipped) deliveryByQ[a.question_id] = analyseDelivery({ question: byId.get(a.question_id) || {}, answer: a });
    }
  }

  const ansByQ = Object.fromEntries(answers.map(a => [a.question_id, a]));
  const evalByQ = Object.fromEntries(evaluations.map(e => [e.question_id, e]));

  const currentQuestion = interview.status === 'in_progress'
    ? (questions.find(q => q.status === 'asked') || questions[questions.length - 1] || null)
    : null;

  return {
    interview: {
      ...interview,
      rounds: parseJson(interview.rounds_json, ['Main Round']),
      focus_topics: parseJson(interview.focus_topics_json, [])
    },
    questions,
    answers_by_question: ansByQ,
    evaluations_by_question: evalByQ,
    delivery_by_question: deliveryByQ,
    current_question: currentQuestion,
    report,
    remaining_seconds: getRemainingSeconds(interview),
    disclaimer: DISCLAIMER
  };
}

/* ==========================================================================
   Student Endpoints: Options, Dashboard, History, Roadmap
   ========================================================================== */
router.get('/options', requireRole('student'), (req, res) => {
  const settings = getSettings();
  const aiCfg = getAiConfig();

  const categories = db.prepare(`
    SELECT id, name, slug, description, icon, subtopics_json, sort_order
    FROM interview_categories
    WHERE is_active = 1
    ORDER BY sort_order ASC, id ASC
  `).all().map(c => ({ ...c, subtopics: parseJson(c.subtopics_json, []) }));

  // Only companies & drives stored in the portal database
  const companyDrives = db.prepare(`
    SELECT d.id AS drive_id, d.company_id, d.title AS role_title, d.role_type,
           d.description, d.responsibilities, d.required_skills, d.preferred_skills,
           d.rounds, d.experience_domain, d.status AS drive_status,
           c.name AS company_name, c.industry AS company_industry, c.hq AS company_hq
    FROM drives d
    JOIN companies c ON c.id = d.company_id
    WHERE d.status IN ('open', 'closed', 'completed')
    ORDER BY CASE WHEN d.status = 'open' THEN 0 ELSE 1 END, d.created_at DESC
  `).all().map(d => ({
    ...d,
    rounds_list: String(d.rounds || 'Aptitude Test,Technical Interview,HR Interview')
      .split(',').map(r => r.trim()).filter(Boolean)
  }));

  res.json({
    categories,
    target_roles: TARGET_ROLES,
    difficulties: ['Beginner', 'Intermediate', 'Advanced'],
    durations: [10, 15, 20, 30, 45],
    company_drives: companyDrives,
    settings: {
      default_duration_minutes: settings.default_duration_minutes,
      default_question_count: settings.default_question_count,
      allow_voice_answers: settings.allow_voice_answers === 1,
      allow_skip_question: settings.allow_skip_question === 1,
      ai_active: aiCfg.enabled && canAsk(req.user.id)
    },
    disclaimer: DISCLAIMER
  });
});

router.get('/dashboard', requireRole('student'), (req, res) => {
  const studentId = req.user.id;
  const interviews = db.prepare(`
    SELECT mi.*, c.name AS company_name,
           ir.overall_score, ir.technical_knowledge_score, ir.communication_score, ir.problem_solving_score,
           ir.answered_count, ir.total_questions, ir.weak_topics_json
    FROM mock_interviews mi
    LEFT JOIN companies c ON c.id = mi.company_id
    LEFT JOIN interview_reports ir ON ir.interview_id = mi.id
    WHERE mi.student_id = ?
    ORDER BY mi.created_at DESC, mi.id DESC
  `).all(studentId).map(r => ({
    ...r,
    weak_topics: parseJson(r.weak_topics_json, [])
  }));

  const completed = interviews.filter(i => i.status === 'completed' || i.status === 'timed_out');
  const inProgress = interviews.find(i => i.status === 'in_progress') || null;
  const scores = completed.map(i => Number(i.overall_score || 0));

  const avgScore = scores.length ? Number((scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1)) : 0;
  const bestScore = scores.length ? Math.max(...scores) : 0;
  const avgTech = completed.length
    ? Number((completed.reduce((s, r) => s + Number(r.technical_knowledge_score || 0), 0) / completed.length).toFixed(1)) : 0;
  const avgComm = completed.length
    ? Number((completed.reduce((s, r) => s + Number(r.communication_score || 0), 0) / completed.length).toFixed(1)) : 0;
  const avgPs = completed.length
    ? Number((completed.reduce((s, r) => s + Number(r.problem_solving_score || 0), 0) / completed.length).toFixed(1)) : 0;

  // Aggregate weak topics across latest 5 completed sessions
  const topicCounts = new Map();
  for (const r of completed.slice(0, 5)) {
    for (const wt of r.weak_topics) {
      topicCounts.set(wt, (topicCounts.get(wt) || 0) + 1);
    }
  }
  const weakTopics = [...topicCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([t]) => t);

  const suggestions = weakTopics.length
    ? weakTopics.map(t => `Focus revision on "${t}" to boost upcoming scores.`)
    : ['Start a Technical, HR, Cybersecurity, or Company-Specific mock interview to receive personalized suggestions.'];

  const categoryStats = {};
  for (const r of completed) {
    if (!categoryStats[r.category_name]) categoryStats[r.category_name] = { count: 0, sum: 0 };
    categoryStats[r.category_name].count++;
    categoryStats[r.category_name].sum += Number(r.overall_score || 0);
  }
  const categoryAverages = Object.entries(categoryStats).map(([category, v]) => ({
    category,
    attempts: v.count,
    average_score: Number((v.sum / v.count).toFixed(1))
  }));

  res.json({
    summary: {
      total_attempts: interviews.length,
      completed_attempts: completed.length,
      average_score: avgScore,
      best_score: bestScore,
      technical_avg: avgTech,
      communication_avg: avgComm,
      problem_solving_avg: avgPs
    },
    in_progress: inProgress,
    recent_attempts: interviews.slice(0, 8),
    category_averages: categoryAverages,
    weak_topics: weakTopics,
    suggestions,
    roadmap_links: buildPortalRoadmapLinks(weakTopics, completed[0]?.category_name || 'Technical Interview', completed[0]?.target_role || 'Software Engineer'),
    disclaimer: DISCLAIMER
  });
});

router.get('/history', requireRole('student'), (req, res) => {
  const { category, mode, difficulty, q } = req.query;
  const where = ['mi.student_id = ?'];
  const params = [req.user.id];

  if (category) { where.push('mi.category_name = ?'); params.push(category); }
  if (mode) { where.push('mi.mode = ?'); params.push(mode); }
  if (difficulty) { where.push('mi.difficulty = ?'); params.push(difficulty); }
  if (q) {
    where.push('(mi.target_role LIKE ? OR mi.category_name LIKE ? OR COALESCE(c.name, \'\') LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like);
  }

  const attempts = db.prepare(`
    SELECT mi.*, c.name AS company_name, d.title AS drive_title,
           ir.overall_score, ir.answered_count, ir.total_questions,
           ir.correct_count, ir.partially_correct_count, ir.needs_improvement_count,
           ir.technical_knowledge_score, ir.communication_score, ir.problem_solving_score,
           ir.weak_topics_json, ih.score_delta, ih.duration_used_seconds
    FROM mock_interviews mi
    LEFT JOIN companies c ON c.id = mi.company_id
    LEFT JOIN drives d ON d.id = mi.drive_id
    LEFT JOIN interview_reports ir ON ir.interview_id = mi.id
    LEFT JOIN interview_history ih ON ih.interview_id = mi.id
    WHERE ${where.join(' AND ')}
    ORDER BY mi.created_at DESC, mi.id DESC
    LIMIT 100
  `).all(...params).map(r => ({
    ...r,
    weak_topics: parseJson(r.weak_topics_json, [])
  }));

  const trend = db.prepare(`
    SELECT interview_id, category_name, target_role, overall_score,
           technical_score, communication_score, problem_solving_score, recorded_at
    FROM interview_history
    WHERE student_id = ?
    ORDER BY recorded_at ASC, id ASC
    LIMIT 30
  `).all(req.user.id);

  res.json({ attempts, trend, disclaimer: DISCLAIMER });
});

router.get('/roadmap', requireRole('student'), (req, res) => {
  const reports = db.prepare(`
    SELECT ir.*, mi.category_name, mi.target_role, mi.difficulty
    FROM interview_reports ir
    JOIN mock_interviews mi ON mi.id = ir.interview_id
    WHERE ir.student_id = ?
    ORDER BY ir.generated_at DESC
    LIMIT 8
  `).all(req.user.id);

  const weakMap = new Map();
  let techSum = 0;
  let commSum = 0;
  let psSum = 0;

  for (const r of reports) {
    techSum += Number(r.technical_knowledge_score || 0);
    commSum += Number(r.communication_score || 0);
    psSum += Number(r.problem_solving_score || 0);
    for (const wt of parseJson(r.weak_topics_json, [])) {
      weakMap.set(wt, (weakMap.get(wt) || 0) + 1);
    }
  }

  const n = reports.length || 1;
  const weakTopics = [...weakMap.entries()].sort((a, b) => b[1] - a[1]).map(([t, count]) => ({ topic: t, occurrences: count }));
  const primaryCat = reports[0]?.category_name || 'Technical Interview';
  const primaryRole = reports[0]?.target_role || 'Software Engineer';

  const recommendations = buildLearningRecommendations({
    weakTopics: weakTopics.map(w => w.topic),
    categoryName: primaryCat,
    techScore: reports.length ? techSum / n : 65,
    commScore: reports.length ? commSum / n : 65,
    psScore: reports.length ? psSum / n : 65
  });

  const portalLinks = buildPortalRoadmapLinks(weakTopics.map(w => w.topic), primaryCat, primaryRole);

  // Also include published career_roadmaps directly so students see connected tracks
  const careerRoadmaps = db.prepare(`
    SELECT id, title, role_track, summary, difficulty, estimated_weeks, steps_json
    FROM career_roadmaps
    WHERE status = 'published' AND is_visible = 1
    ORDER BY id ASC LIMIT 8
  `).all().map(r => ({ ...r, steps: parseJson(r.steps_json, []) }));

  res.json({
    analyzed_interviews: reports.length,
    average_scores: {
      technical: reports.length ? Number((techSum / n).toFixed(1)) : 0,
      communication: reports.length ? Number((commSum / n).toFixed(1)) : 0,
      problem_solving: reports.length ? Number((psSum / n).toFixed(1)) : 0
    },
    weak_topics: weakTopics,
    recommendations,
    portal_links: portalLinks,
    career_roadmaps: careerRoadmaps,
    disclaimer: DISCLAIMER
  });
});

/* ==========================================================================
   Student Endpoints: Start, Run, Answer, Skip, Finish, Report
   ========================================================================== */
router.post('/start', requireRole('student'), async (req, res, next) => {
  try {
    const body = req.body || {};
    const settings = getSettings();
    const aiCfg = getAiConfig();

    const mode = body.mode === 'company' ? 'company' : 'standard';
    const difficulty = ['Beginner', 'Intermediate', 'Advanced'].includes(body.difficulty)
      ? body.difficulty
      : 'Intermediate';

    const durationMinutes = Math.min(90, Math.max(5, Number(body.duration_minutes || settings.default_duration_minutes || 15)));
    const questionCount = Math.min(12, Math.max(3, Number(body.question_count || settings.default_question_count || 6)));

    const feedbackMode = body.feedback_mode === 'end' ? 'end' : 'each';
    let focusTopics = [];

    let categoryId = null;
    let categoryName = 'Company-Specific';
    let targetRole = String(body.target_role || '').trim();
    let companyId = null;
    let driveId = null;
    let drive = null;
    let rounds = ['Main Round'];

    if (mode === 'company') {
      driveId = Number(body.drive_id);
      if (!driveId) {
        return res.status(400).json({ error: 'Select a company job role from the portal to start a company-specific interview.' });
      }
      // Only drives the placement cell has approved, the same list the
      // student is offered (BUG-016).
      drive = db.prepare(`
        SELECT d.*, c.name AS company_name, c.industry AS company_industry
        FROM drives d
        JOIN companies c ON c.id = d.company_id
        WHERE d.id = ? AND d.status IN ('open', 'closed', 'completed')
      `).get(driveId);
      if (!drive) return res.status(404).json({ error: 'Selected company drive was not found in the portal.' });

      companyId = drive.company_id;
      targetRole = targetRole || drive.title;
      categoryName = `Company-Specific (${drive.company_name})`;
      rounds = String(drive.rounds || 'Aptitude Screening,Technical Interview,HR Interview')
        .split(',').map(r => r.trim()).filter(Boolean);
      if (!rounds.length) rounds = ['Technical Interview', 'HR Interview'];
    } else {
      const cat = db.prepare('SELECT * FROM interview_categories WHERE id = ? AND is_active = 1').get(Number(body.category_id));
      if (!cat) return res.status(400).json({ error: 'Select a valid active interview category.' });
      categoryId = cat.id;
      categoryName = cat.name;
      rounds = [cat.name];
      // Only topics that belong to the category count; none chosen means all of them.
      const chosen = new Set(Array.isArray(body.focus_topics) ? body.focus_topics.map(String) : []);
      focusTopics = parseJson(cat.subtopics_json, []).filter(t => chosen.has(t));
      if (!targetRole) targetRole = 'Software Engineer';
    }

    if (targetRole.length < 2 || targetRole.length > 100) {
      return res.status(400).json({ error: 'Target job role must be between 2 and 100 characters.' });
    }

    const student = db.prepare(`
      SELECT u.id, u.name, s.department, s.programme, s.skills
      FROM users u LEFT JOIN students s ON s.user_id = u.id
      WHERE u.id = ?
    `).get(req.user.id);

    const info = db.prepare(`
      INSERT INTO mock_interviews (
        student_id, mode, category_id, category_name, target_role, difficulty,
        duration_minutes, company_id, drive_id, rounds_json, current_round_index,
        total_questions_planned, status, ai_mode, focus_topics_json, feedback_mode, expires_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 'in_progress', ?, ?, ?, datetime('now', '+' || ? || ' minutes'))
    `).run(
      req.user.id, mode, categoryId, categoryName, targetRole, difficulty,
      durationMinutes, companyId, driveId, JSON.stringify(rounds),
      questionCount, aiCfg.enabled && canAsk(req.user.id) ? 'ai' : 'hybrid', JSON.stringify(focusTopics), feedbackMode, durationMinutes
    );

    const interviewId = info.lastInsertRowid;
    const interview = db.prepare('SELECT * FROM mock_interviews WHERE id = ?').get(interviewId);

    const q1 = await generateNextQuestion({
      interview,
      student,
      historyRows: [],
      drive,
      settings
    });

    db.prepare(`
      INSERT INTO interview_questions (
        interview_id, bank_question_id, question_number, round_name, topic,
        question_type, parent_question_id, interviewer_prompt, question_text,
        expected_points_json, source, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'asked')
    `).run(
      interviewId,
      q1.bank_question_id || null,
      q1.question_number,
      q1.round_name,
      q1.topic,
      q1.question_type,
      q1.parent_question_id || null,
      q1.interviewer_prompt,
      q1.question_text,
      JSON.stringify(q1.expected_points || []),
      q1.source || 'hybrid'
    );

    const stateData = buildConversationState(interviewId);
    res.status(201).json(stateData);
  } catch (err) {
    next(err);
  }
});

/* ==========================================================================
   Admin & Placement Officer Dashboard, Categories, Question Bank, Settings
   ========================================================================== */
router.get('/admin/overview', requireStaffReportAccess, (_req, res) => {
  const settings = getSettings();
  const aiCfg = getAiConfig();

  const totals = db.prepare(`
    SELECT COUNT(*) AS total_interviews,
           SUM(CASE WHEN status IN ('completed','timed_out') THEN 1 ELSE 0 END) AS completed_interviews,
           SUM(CASE WHEN status = 'in_progress' THEN 1 ELSE 0 END) AS active_interviews,
           COUNT(DISTINCT student_id) AS participating_students
    FROM mock_interviews
  `).get();

  const totalStudents = db.prepare("SELECT COUNT(*) c FROM users WHERE role = 'student' AND status = 'active'").get().c;

  const scoreAgg = db.prepare(`
    SELECT ROUND(COALESCE(AVG(overall_score), 0), 1) AS avg_score,
           ROUND(COALESCE(MAX(overall_score), 0), 1) AS top_score,
           ROUND(COALESCE(AVG(technical_knowledge_score), 0), 1) AS avg_technical,
           ROUND(COALESCE(AVG(communication_score), 0), 1) AS avg_communication,
           ROUND(COALESCE(AVG(problem_solving_score), 0), 1) AS avg_problem_solving
    FROM interview_reports
  `).get();

  const byCategory = db.prepare(`
    SELECT mi.category_name AS category,
           COUNT(mi.id) AS attempts,
           ROUND(COALESCE(AVG(ir.overall_score), 0), 1) AS avg_score
    FROM mock_interviews mi
    LEFT JOIN interview_reports ir ON ir.interview_id = mi.id
    WHERE mi.status IN ('completed','timed_out')
    GROUP BY mi.category_name
    ORDER BY attempts DESC
  `).all();

  const byDepartment = db.prepare(`
    SELECT COALESCE(s.department, 'Not set') AS department,
           COUNT(DISTINCT mi.student_id) AS students,
           COUNT(mi.id) AS attempts,
           ROUND(COALESCE(AVG(ir.overall_score), 0), 1) AS avg_score
    FROM mock_interviews mi
    JOIN students s ON s.user_id = mi.student_id
    LEFT JOIN interview_reports ir ON ir.interview_id = mi.id
    WHERE mi.status IN ('completed','timed_out')
    GROUP BY s.department
    ORDER BY attempts DESC
  `).all();

  const byDifficulty = db.prepare(`
    SELECT mi.difficulty,
           COUNT(mi.id) AS attempts,
           ROUND(COALESCE(AVG(ir.overall_score), 0), 1) AS avg_score
    FROM mock_interviews mi
    LEFT JOIN interview_reports ir ON ir.interview_id = mi.id
    WHERE mi.status IN ('completed','timed_out')
    GROUP BY mi.difficulty
  `).all();

  // Commonly weak skill areas aggregated across reports (no individual private answers exposed)
  const reportRows = db.prepare('SELECT weak_topics_json FROM interview_reports').all();
  const weakFreq = new Map();
  for (const r of reportRows) {
    for (const topic of parseJson(r.weak_topics_json, [])) {
      weakFreq.set(topic, (weakFreq.get(topic) || 0) + 1);
    }
  }
  const commonWeakAreas = [...weakFreq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([topic, count]) => ({ topic, count }));

  const bankStats = db.prepare(`
    SELECT COUNT(*) AS total_questions,
           SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) AS active_questions
    FROM interview_question_bank
  `).get();

  const activeCategories = db.prepare('SELECT COUNT(*) c FROM interview_categories WHERE is_active = 1').get().c;

  res.json({
    stats: {
      total_interviews: totals.total_interviews || 0,
      completed_interviews: totals.completed_interviews || 0,
      active_interviews: totals.active_interviews || 0,
      participating_students: totals.participating_students || 0,
      total_students: totalStudents,
      participation_rate: totalStudents ? Math.round(((totals.participating_students || 0) / totalStudents) * 100) : 0,
      avg_score: scoreAgg.avg_score || 0,
      top_score: scoreAgg.top_score || 0,
      avg_technical: scoreAgg.avg_technical || 0,
      avg_communication: scoreAgg.avg_communication || 0,
      avg_problem_solving: scoreAgg.avg_problem_solving || 0,
      active_categories: activeCategories,
      bank_questions: bankStats.total_questions || 0,
      active_bank_questions: bankStats.active_questions || 0
    },
    by_category: byCategory,
    by_department: byDepartment,
    by_difficulty: byDifficulty,
    common_weak_areas: commonWeakAreas,
    settings: {
      ...settings,
      ai_provider: aiCfg.provider || 'none',
      ai_api_configured: aiCfg.configured
    },
    privacy_notice: settings.allow_staff_answer_review === 1
      ? 'Authorized staff answer review is enabled (access is logged).'
      : 'Student individual interview answers are kept private. Only aggregate scores and summary reports are visible.'
  });
});

const REPORT_SORTS = {
  student: 'u.name COLLATE NOCASE', department: "NULLIF(s.department, '')", role: 'mi.target_role COLLATE NOCASE',
  overall: 'ir.overall_score', scores: 'ir.technical_knowledge_score', completed: 'mi.completed_at'
};
router.get('/admin/reports', requireStaffReportAccess, (req, res) => {
  const p = readPage(req.query, REPORT_SORTS);
  const { category, difficulty, department, q } = req.query;
  const where = ["mi.status IN ('completed','timed_out')"];
  const params = [];

  if (category) { where.push('mi.category_name = ?'); params.push(category); }
  if (difficulty) { where.push('mi.difficulty = ?'); params.push(difficulty); }
  if (department) { where.push('s.department = ?'); params.push(department); }
  if (q) {
    where.push('(u.name LIKE ? OR s.roll_no LIKE ? OR mi.target_role LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like);
  }

  const settings = getSettings();
  const cut = p
    ? paging(p, db.prepare(`SELECT COUNT(*) FROM mock_interviews mi JOIN users u ON u.id = mi.student_id LEFT JOIN students s ON s.user_id = u.id WHERE ${where.join(' AND ')}`).pluck().get(...params))
    : { limit: 200, offset: 0 };
  const rows = db.prepare(`
    SELECT mi.id AS interview_id, mi.mode, mi.category_name, mi.target_role, mi.difficulty,
           mi.duration_minutes, mi.status, mi.created_at, mi.completed_at,
           u.id AS student_id, u.name AS student_name, s.roll_no, s.department,
           c.name AS company_name,
           ir.overall_score, ir.answered_count, ir.total_questions,
           ir.technical_knowledge_score, ir.communication_score, ir.problem_solving_score,
           ir.weak_topics_json
    FROM mock_interviews mi
    JOIN users u ON u.id = mi.student_id
    LEFT JOIN students s ON s.user_id = u.id
    LEFT JOIN companies c ON c.id = mi.company_id
    LEFT JOIN interview_reports ir ON ir.interview_id = mi.id
    WHERE ${where.join(' AND ')}
    ORDER BY ${orderBy(p, REPORT_SORTS, 'mi.completed_at DESC, mi.id DESC')}
    LIMIT ? OFFSET ?
  `).all(...params, cut.limit, cut.offset).map(r => ({
    ...r,
    weak_topics: parseJson(r.weak_topics_json, [])
  }));

  res.json({
    reports: rows,
    paging: cut.info,
    allow_staff_answer_review: settings.allow_staff_answer_review === 1
  });
});

router.get('/admin/categories', requirePermission('manage_mock_interviews'), (_req, res) => {
  const categories = db.prepare(`
    SELECT c.*,
           (SELECT COUNT(*) FROM interview_question_bank q WHERE q.category_id = c.id) AS question_count,
           (SELECT COUNT(*) FROM mock_interviews mi WHERE mi.category_id = c.id) AS interview_count
    FROM interview_categories c
    ORDER BY c.sort_order ASC, c.id ASC
  `).all().map(c => ({ ...c, subtopics: parseJson(c.subtopics_json, []) }));
  res.json({ categories });
});

const categoryBody = checkBody({ text: ['name', 'description', 'icon'] });

router.post('/admin/categories', requirePermission('manage_mock_interviews'), categoryBody, (req, res) => {
  const { name, description, icon, subtopics, is_active } = req.body || {};
  if (!name || !String(name).trim()) return res.status(400).json({ error: 'Category name is required.' });
  const cleanName = String(name).trim();
  const slug = slugify(cleanName);
  const subs = Array.isArray(subtopics)
    ? subtopics.map(s => String(s).trim()).filter(Boolean)
    : String(subtopics || '').split(',').map(s => s.trim()).filter(Boolean);

  if (db.prepare('SELECT id FROM interview_categories WHERE name = ? OR slug = ?').get(cleanName, slug)) {
    return res.status(409).json({ error: 'An interview category with this name already exists.' });
  }

  const maxSort = db.prepare('SELECT COALESCE(MAX(sort_order), 0) m FROM interview_categories').get().m;
  const info = db.prepare(`
    INSERT INTO interview_categories (name, slug, description, icon, subtopics_json, is_active, sort_order, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(cleanName, slug, description || '', icon || '🎙️', JSON.stringify(subs), is_active === false ? 0 : 1, maxSort + 1, req.user.id);

  logActivity(req.user, 'create_interview_category', 'interview_category', info.lastInsertRowid, `Created mock interview category "${cleanName}"`);
  res.status(201).json({ id: info.lastInsertRowid, message: 'Category created.' });
});

router.put('/admin/categories/:catId', requirePermission('manage_mock_interviews'), categoryBody, (req, res) => {
  const existing = db.prepare('SELECT * FROM interview_categories WHERE id = ?').get(req.params.catId);
  if (!existing) return res.status(404).json({ error: 'Category not found.' });

  const { name, description, icon, subtopics, is_active } = req.body || {};
  const cleanName = name !== undefined ? String(name).trim() : existing.name;
  if (!cleanName) return res.status(400).json({ error: 'Category name cannot be empty.' });
  if (db.prepare('SELECT id FROM interview_categories WHERE (name = ? OR slug = ?) AND id != ?').get(cleanName, slugify(cleanName), existing.id)) {
    return res.status(409).json({ error: 'An interview category with this name already exists.' });
  }

  const subs = subtopics !== undefined
    ? (Array.isArray(subtopics) ? subtopics : String(subtopics || '').split(',')).map(s => String(s).trim()).filter(Boolean)
    : parseJson(existing.subtopics_json, []);

  db.prepare(`
    UPDATE interview_categories
    SET name = ?, slug = ?, description = ?, icon = ?, subtopics_json = ?, is_active = ?
    WHERE id = ?
  `).run(
    cleanName,
    slugify(cleanName),
    description !== undefined ? description : existing.description,
    icon !== undefined ? icon : existing.icon,
    JSON.stringify(subs),
    is_active !== undefined ? (is_active ? 1 : 0) : existing.is_active,
    existing.id
  );

  logActivity(req.user, 'update_interview_category', 'interview_category', existing.id, `Updated interview category "${cleanName}"`);
  res.json({ message: 'Category updated.' });
});

router.get('/admin/questions', requirePermission('manage_mock_interviews'), (req, res) => {
  const { category_id, difficulty, q } = req.query;
  const where = [];
  const params = [];

  if (category_id) { where.push('qb.category_id = ?'); params.push(Number(category_id)); }
  if (difficulty) { where.push('qb.difficulty = ?'); params.push(difficulty); }
  if (q) {
    where.push('(qb.question_text LIKE ? OR qb.topic LIKE ? OR qb.target_role LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like);
  }

  const p = readPage(req.query);
  const filter = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const cut = p
    ? paging(p, db.prepare(`SELECT COUNT(*) FROM interview_question_bank qb JOIN interview_categories c ON c.id = qb.category_id ${filter}`).pluck().get(...params))
    : { limit: 300, offset: 0 };
  const questions = db.prepare(`
    SELECT qb.*, c.name AS category_name
    FROM interview_question_bank qb
    JOIN interview_categories c ON c.id = qb.category_id
    ${filter}
    ORDER BY qb.category_id ASC, qb.id DESC
    LIMIT ? OFFSET ?
  `).all(...params, cut.limit, cut.offset).map(r => ({
    ...r,
    expected_points: parseJson(r.expected_points_json, []),
    follow_up_hints: parseJson(r.follow_up_hints_json, [])
  }));

  res.json({ questions, paging: cut.info });
});

const categoryExists = (id) => db.prepare('SELECT id FROM interview_categories WHERE id = ?').get(Number(id));
const bankQuestionBody = checkBody({ text: ['topic', 'target_role', 'question_text', 'sample_answer'], numbers: ['category_id'] });

router.post('/admin/questions', requirePermission('manage_mock_interviews'), bankQuestionBody, (req, res) => {
  const { category_id, topic, target_role, difficulty, question_text, expected_points, follow_up_hints, sample_answer, is_active } = req.body || {};
  if (!category_id || !question_text || !String(question_text).trim()) {
    return res.status(400).json({ error: 'Category and question text are required.' });
  }
  if (!categoryExists(category_id)) return res.status(400).json({ error: 'Choose a valid category.' });
  const diff = ['Beginner', 'Intermediate', 'Advanced'].includes(difficulty) ? difficulty : 'Intermediate';
  const pts = Array.isArray(expected_points)
    ? expected_points
    : String(expected_points || '').split('\n').map(s => s.trim()).filter(Boolean);
  const hints = Array.isArray(follow_up_hints)
    ? follow_up_hints
    : String(follow_up_hints || '').split('\n').map(s => s.trim()).filter(Boolean);

  const info = db.prepare(`
    INSERT INTO interview_question_bank (
      category_id, topic, target_role, difficulty, question_text,
      expected_points_json, follow_up_hints_json, sample_answer, is_active, created_by, updated_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    Number(category_id),
    String(topic || 'General').trim(),
    String(target_role || 'Any').trim(),
    diff,
    String(question_text).trim(),
    JSON.stringify(pts),
    JSON.stringify(hints),
    String(sample_answer || '').trim(),
    is_active === false ? 0 : 1,
    req.user.id,
    req.user.id
  );

  logActivity(req.user, 'create_interview_question', 'interview_question_bank', info.lastInsertRowid, `Added mock interview question (${topic || 'General'})`);
  res.status(201).json({ id: info.lastInsertRowid, message: 'Question added to bank.' });
});

router.put('/admin/questions/:qId', requirePermission('manage_mock_interviews'), bankQuestionBody, (req, res) => {
  const existing = db.prepare('SELECT * FROM interview_question_bank WHERE id = ?').get(req.params.qId);
  if (!existing) return res.status(404).json({ error: 'Question not found.' });

  const b = req.body || {};
  if (b.category_id && !categoryExists(b.category_id)) return res.status(400).json({ error: 'Choose a valid category.' });
  const pts = b.expected_points !== undefined
    ? (Array.isArray(b.expected_points) ? b.expected_points : String(b.expected_points || '').split('\n').map(s => s.trim()).filter(Boolean))
    : parseJson(existing.expected_points_json, []);
  const hints = b.follow_up_hints !== undefined
    ? (Array.isArray(b.follow_up_hints) ? b.follow_up_hints : String(b.follow_up_hints || '').split('\n').map(s => s.trim()).filter(Boolean))
    : parseJson(existing.follow_up_hints_json, []);

  db.prepare(`
    UPDATE interview_question_bank
    SET category_id = ?, topic = ?, target_role = ?, difficulty = ?, question_text = ?,
        expected_points_json = ?, follow_up_hints_json = ?, sample_answer = ?, is_active = ?,
        updated_by = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(
    b.category_id ? Number(b.category_id) : existing.category_id,
    b.topic !== undefined ? String(b.topic).trim() : existing.topic,
    b.target_role !== undefined ? String(b.target_role).trim() : existing.target_role,
    ['Beginner', 'Intermediate', 'Advanced'].includes(b.difficulty) ? b.difficulty : existing.difficulty,
    b.question_text !== undefined ? String(b.question_text).trim() : existing.question_text,
    JSON.stringify(pts),
    JSON.stringify(hints),
    b.sample_answer !== undefined ? String(b.sample_answer).trim() : existing.sample_answer,
    b.is_active !== undefined ? (b.is_active ? 1 : 0) : existing.is_active,
    req.user.id,
    existing.id
  );

  logActivity(req.user, 'update_interview_question', 'interview_question_bank', existing.id, `Updated interview question #${existing.id}`);
  res.json({ message: 'Question updated.' });
});

router.delete('/admin/questions/:qId', requirePermission('manage_mock_interviews'), (req, res) => {
  const existing = db.prepare('SELECT id FROM interview_question_bank WHERE id = ?').get(req.params.qId);
  if (!existing) return res.status(404).json({ error: 'Question not found.' });
  db.prepare('DELETE FROM interview_question_bank WHERE id = ?').run(existing.id);
  logActivity(req.user, 'delete_interview_question', 'interview_question_bank', existing.id, `Deleted interview question #${existing.id}`);
  res.json({ message: 'Question deleted.' });
});

router.get('/admin/settings', requirePermission('manage_mock_interviews'), (_req, res) => {
  const settings = getSettings();
  const aiCfg = getAiConfig();
  res.json({
    settings: {
      ...settings,
      ai_api_configured: aiCfg.configured,
      ai_provider: aiCfg.provider || 'none',
      ai_model: aiCfg.configured ? aiCfg.model : 'Hybrid Local Engine'
    }
  });
});

router.put('/admin/settings', requirePermission('manage_mock_interviews'), (req, res) => {
  const cur = getSettings();
  const b = req.body || {};
  const clamp = (v, min, max, fb) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fb;
  };

  const next = {
    default_duration_minutes: clamp(b.default_duration_minutes, 5, 90, cur.default_duration_minutes),
    default_question_count: clamp(b.default_question_count, 3, 15, cur.default_question_count),
    max_followups_per_topic: clamp(b.max_followups_per_topic, 0, 3, cur.max_followups_per_topic),
    allow_voice_answers: b.allow_voice_answers === undefined ? cur.allow_voice_answers : (b.allow_voice_answers ? 1 : 0),
    allow_skip_question: b.allow_skip_question === undefined ? cur.allow_skip_question : (b.allow_skip_question ? 1 : 0),
    enable_ai_api: b.enable_ai_api === undefined ? cur.enable_ai_api : (b.enable_ai_api ? 1 : 0),
    allow_staff_answer_review: b.allow_staff_answer_review === undefined ? cur.allow_staff_answer_review : (b.allow_staff_answer_review ? 1 : 0)
  };

  db.prepare(`
    UPDATE mock_interview_settings SET
      default_duration_minutes = ?, default_question_count = ?, max_followups_per_topic = ?,
      allow_voice_answers = ?, allow_skip_question = ?, enable_ai_api = ?,
      allow_staff_answer_review = ?, updated_by = ?, updated_at = datetime('now')
    WHERE id = 1
  `).run(
    next.default_duration_minutes,
    next.default_question_count,
    next.max_followups_per_topic,
    next.allow_voice_answers,
    next.allow_skip_question,
    next.enable_ai_api,
    next.allow_staff_answer_review,
    req.user.id
  );

  logActivity(req.user, 'update_mock_interview_settings', 'mock_interview_settings', 1, 'Updated AI Mock Interview configuration settings');
  res.json({ settings: getSettings(), message: 'Interview settings updated.' });
});

/* ==========================================================================
   Parameterized Session & Report Endpoints (must come AFTER static routes)
   ========================================================================== */
router.get('/:id', requireRole('student'), (req, res) => {
  let interview = db.prepare('SELECT * FROM mock_interviews WHERE id = ?').get(req.params.id);
  if (!interview) return res.status(404).json({ error: 'Interview session not found.' });
  if (interview.student_id !== req.user.id) {
    return res.status(403).json({ error: 'You do not have access to another student\'s interview.' });
  }
  interview = checkAndHandleExpiration(interview);
  const stateData = buildConversationState(interview.id);
  res.json(stateData);
});

router.post('/:id/answer', requireRole('student'), async (req, res, next) => {
  try {
    let interview = db.prepare('SELECT * FROM mock_interviews WHERE id = ?').get(req.params.id);
    if (!interview) return res.status(404).json({ error: 'Interview session not found.' });
    if (interview.student_id !== req.user.id) {
      return res.status(403).json({ error: 'You do not have access to another student\'s interview.' });
    }

    interview = checkAndHandleExpiration(interview);
    if (interview.status !== 'in_progress') {
      const stateData = buildConversationState(interview.id);
      return res.status(409).json({ error: 'This interview has already ended.', ...stateData });
    }

    const settings = getSettings();
    const body = req.body || {};
    const questionId = Number(body.question_id);
    const question = db.prepare('SELECT * FROM interview_questions WHERE id = ? AND interview_id = ?')
      .get(questionId, interview.id);

    if (!question) return res.status(404).json({ error: 'Interview question not found.' });
    if (question.status !== 'asked') {
      return res.status(409).json({ error: 'This question has already been answered or skipped.' });
    }

    const isSkipped = Boolean(body.skip);
    if (isSkipped && settings.allow_skip_question !== 1) {
      return res.status(403).json({ error: 'Skipping questions is disabled by placement cell settings.' });
    }

    const answerMode = isSkipped ? 'skipped' : (body.answer_mode === 'voice' ? 'voice' : 'text');
    const answerText = isSkipped ? '' : String(body.answer_text || '').trim();
    const rawTranscript = isSkipped ? '' : String(body.raw_transcript || '').trim();
    const responseSeconds = Math.max(0, Math.round(Number(body.response_seconds || 0)));
    const speakingSeconds = answerMode === 'voice'
      ? Math.min(7200, Math.max(0, Math.round(Number(body.speaking_seconds) || 0))) : 0;

    if (!isSkipped) {
      if (answerText.length < 2) {
        return res.status(400).json({ error: 'Please provide an answer before submitting (or skip the question).' });
      }
      if (answerText.length > 10000) {
        return res.status(400).json({ error: 'Answer exceeds maximum length of 10,000 characters.' });
      }
    }

    const existingAns = db.prepare('SELECT id FROM interview_answers WHERE question_id = ?').get(question.id);
    if (existingAns) return res.status(409).json({ error: 'An answer for this question was already submitted.' });

    const evalResult = await evaluateAnswer({
      interview,
      question,
      answerText,
      answerMode,
      isSkipped
    });

    db.transaction(() => {
      const ansInfo = db.prepare(`
        INSERT INTO interview_answers (
          interview_id, question_id, student_id, answer_mode, answer_text,
          raw_transcript, is_skipped, response_seconds, speaking_seconds
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        interview.id, question.id, req.user.id, answerMode, answerText,
        rawTranscript, isSkipped ? 1 : 0, responseSeconds, speakingSeconds
      );

      db.prepare(`
        INSERT INTO interview_evaluations (
          interview_id, question_id, answer_id, overall_score, relevance_score,
          technical_score, explanation_score, communication_score, problem_solving_score,
          verdict, positive_feedback, mistakes_json, missing_points_json,
          improvements_json, stronger_answer, evaluator_source
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        interview.id,
        question.id,
        ansInfo.lastInsertRowid,
        evalResult.overall_score,
        evalResult.relevance_score,
        evalResult.technical_score,
        evalResult.explanation_score,
        evalResult.communication_score,
        evalResult.problem_solving_score,
        evalResult.verdict,
        evalResult.positive_feedback,
        JSON.stringify(evalResult.mistakes || []),
        JSON.stringify(evalResult.missing_points || []),
        JSON.stringify(evalResult.improvements || []),
        evalResult.stronger_answer || '',
        evalResult.evaluator_source || 'rubric_fallback'
      );

      db.prepare('UPDATE interview_questions SET status = ? WHERE id = ?')
        .run(isSkipped ? 'skipped' : 'answered', question.id);
      db.prepare("UPDATE mock_interviews SET updated_at = datetime('now') WHERE id = ?").run(interview.id);
    })();

    const allQuestions = db.prepare('SELECT * FROM interview_questions WHERE interview_id = ? ORDER BY question_number ASC').all(interview.id);
    const allAnswers = db.prepare('SELECT * FROM interview_answers WHERE interview_id = ?').all(interview.id);
    const allEvals = db.prepare('SELECT * FROM interview_evaluations WHERE interview_id = ?').all(interview.id);

    const ansMap = new Map(allAnswers.map(a => [a.question_id, a]));
    const evalMap = new Map(allEvals.map(e => [e.question_id, e]));
    const historyRows = allQuestions.map(q => ({
      question: q,
      answer: ansMap.get(q.id) || null,
      evaluation: evalMap.get(q.id) || null
    }));

    let nextQuestion = null;
    let isComplete = false;

    if (allQuestions.length >= Number(interview.total_questions_planned)) {
      finalizeInterviewReport(interview.id, 'completed');
      isComplete = true;
    } else {
      const student = db.prepare(`
        SELECT u.id, u.name, s.department, s.programme, s.skills
        FROM users u LEFT JOIN students s ON s.user_id = u.id
        WHERE u.id = ?
      `).get(req.user.id);

      const drive = interview.drive_id
        ? db.prepare(`
            SELECT d.*, c.name AS company_name
            FROM drives d JOIN companies c ON c.id = d.company_id
            WHERE d.id = ?
          `).get(interview.drive_id)
        : null;

      const generated = await generateNextQuestion({
        interview,
        student,
        historyRows,
        drive,
        settings
      });

      const qInfo = db.prepare(`
        INSERT INTO interview_questions (
          interview_id, bank_question_id, question_number, round_name, topic,
          question_type, parent_question_id, interviewer_prompt, question_text,
          expected_points_json, source, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'asked')
      `).run(
        interview.id,
        generated.bank_question_id || null,
        generated.question_number,
        generated.round_name,
        generated.topic,
        generated.question_type,
        generated.parent_question_id || null,
        generated.interviewer_prompt,
        generated.question_text,
        JSON.stringify(generated.expected_points || []),
        generated.source || 'hybrid'
      );

      const { expected_points_json: _hidden, ...nextRow } = db.prepare('SELECT * FROM interview_questions WHERE id = ?').get(qInfo.lastInsertRowid);
      nextQuestion = { ...nextRow, expected_points: [] }; // not until it is answered
    }

    const savedEval = db.prepare('SELECT * FROM interview_evaluations WHERE question_id = ?').get(question.id);
    res.json({
      evaluation: interview.feedback_mode === 'end' && !isComplete ? null : {
        ...savedEval,
        mistakes: parseJson(savedEval.mistakes_json, []),
        missing_points: parseJson(savedEval.missing_points_json, []),
        improvements: parseJson(savedEval.improvements_json, [])
      },
      next_question: nextQuestion,
      is_complete: isComplete,
      remaining_seconds: getRemainingSeconds(interview),
      disclaimer: DISCLAIMER
    });
  } catch (err) {
    next(err);
  }
});

/**
 * Practise one question again after the interview. The new answer is marked in
 * the same way but nothing is saved, so the report and history stay as they were.
 */
router.post('/:id/questions/:questionId/retry', requireRole('student'), async (req, res, next) => {
  try {
    const interview = db.prepare('SELECT * FROM mock_interviews WHERE id = ?').get(req.params.id);
    if (!interview) return res.status(404).json({ error: 'Interview session not found.' });
    if (interview.student_id !== req.user.id) {
      return res.status(403).json({ error: 'You do not have access to another student\'s interview.' });
    }
    if (interview.status === 'in_progress') {
      return res.status(409).json({ error: 'Finish the interview first, then practise its questions again.' });
    }
    const question = db.prepare('SELECT * FROM interview_questions WHERE id = ? AND interview_id = ?')
      .get(req.params.questionId, interview.id);
    if (!question) return res.status(404).json({ error: 'Interview question not found.' });
    const answerText = typeof req.body?.answer_text === 'string' ? req.body.answer_text.trim() : '';
    if (answerText.length < 2) return res.status(400).json({ error: 'Write an answer first.' });
    if (answerText.length > 10000) return res.status(400).json({ error: 'Answer exceeds maximum length of 10,000 characters.' });

    const evaluation = await evaluateAnswer({ interview, question, answerText, answerMode: 'text', isSkipped: false });
    const before = db.prepare('SELECT overall_score, verdict FROM interview_evaluations WHERE question_id = ?').get(question.id);
    res.json({
      evaluation,
      delivery: analyseDelivery({ question, answer: { answer_text: answerText, answer_mode: 'text' } }),
      previous_score: before && before.verdict !== 'skipped' ? before.overall_score : null
    });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/finish', requireRole('student'), (req, res) => {
  const interview = db.prepare('SELECT * FROM mock_interviews WHERE id = ?').get(req.params.id);
  if (!interview) return res.status(404).json({ error: 'Interview session not found.' });
  if (interview.student_id !== req.user.id) {
    return res.status(403).json({ error: 'You do not have access to another student\'s interview.' });
  }

  const finalStatus = req.body?.timed_out ? 'timed_out' : 'completed';
  finalizeInterviewReport(interview.id, finalStatus);
  res.json(buildConversationState(interview.id));
});

router.get('/:id/report', (req, res) => {
  let interview = db.prepare('SELECT * FROM mock_interviews WHERE id = ?').get(req.params.id);
  if (!interview) return res.status(404).json({ error: 'Interview report not found.' });

  const isOwner = req.user.role === 'student' && interview.student_id === req.user.id;
  const isAuthorizedStaff = req.user.role === 'admin' ||
    (req.user.role === 'officer' && (hasPermission(req.user, 'manage_mock_interviews') || hasPermission(req.user, 'view_reports')));

  if (!isOwner && !isAuthorizedStaff) {
    return res.status(403).json({ error: 'You do not have permission to access this interview report.' });
  }

  interview = checkAndHandleExpiration(interview);
  if (interview.status === 'in_progress') {
    return res.status(400).json({ error: 'Interview is still in progress. Finish it first to view the final report.' });
  }

  const settings = getSettings();
  const hidePrivateAnswers = !isOwner && settings.allow_staff_answer_review !== 1;
  if (!isOwner && !hidePrivateAnswers) {
    logActivity(req.user, 'view_mock_interview_answers', 'mock_interview', interview.id,
      `Viewed detailed mock interview report #${interview.id}`);
  }

  const studentInfo = db.prepare(`
    SELECT u.name, u.email, s.roll_no, s.department, s.programme
    FROM users u LEFT JOIN students s ON s.user_id = u.id
    WHERE u.id = ?
  `).get(interview.student_id);

  const stateData = buildConversationState(interview.id, { hidePrivateAnswers });
  res.json({
    ...stateData,
    student: studentInfo,
    answers_private: hidePrivateAnswers
  });
});

module.exports = router;
