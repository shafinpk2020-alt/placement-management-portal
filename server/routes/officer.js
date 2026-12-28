'use strict';
const express = require('express');
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { getOfficerPermissions } = require('../utils/activity');
const { readPage, paging } = require('../utils/paginate');

const router = express.Router();
router.use(requireAuth, requireRole('officer', 'admin'));

const count = (sql, ...p) => db.prepare(sql).get(...p).c;

/* ------------------------------------------------------------------ */
/* GET /api/officer/dashboard                                         */
/* ------------------------------------------------------------------ */
router.get('/dashboard', (req, res) => {
  const totalStudents = count("SELECT COUNT(*) c FROM users WHERE role = 'student' AND status = 'active'");
  const totalResources = count('SELECT COUNT(*) c FROM career_resources');
  const publishedResources = count("SELECT COUNT(*) c FROM career_resources WHERE status = 'published' AND is_visible = 1");
  const publishedLinks = count("SELECT COUNT(*) c FROM learning_links WHERE status = 'published' AND is_visible = 1");
  const publishedGuides = count("SELECT COUNT(*) c FROM interview_guides WHERE status = 'published' AND is_visible = 1");
  const publishedRoadmaps = count("SELECT COUNT(*) c FROM career_roadmaps WHERE status = 'published' AND is_visible = 1");

  const activeAssessments = count("SELECT COUNT(*) c FROM assessments WHERE status = 'published' AND is_available = 1");
  const totalAssessments = count('SELECT COUNT(*) c FROM assessments');
  const totalQuestions = count('SELECT COUNT(*) c FROM questions WHERE is_active = 1');
  const totalAttempts = count('SELECT COUNT(*) c FROM assessment_attempts');

  const perf = db.prepare(`
    SELECT COUNT(*) AS evaluated,
           COALESCE(AVG(percentage), 0) AS avg_percentage,
           COALESCE(MAX(percentage), 0) AS highest_percentage,
           COALESCE(SUM(CASE WHEN passed = 1 THEN 1 ELSE 0 END), 0) AS passed_count
    FROM assessment_results
  `).get();

  const categoryPerf = db.prepare(`
    SELECT c.name AS category,
           COUNT(r.id) AS attempts,
           ROUND(COALESCE(AVG(r.percentage), 0), 1) AS avg_percentage,
           ROUND(COALESCE(100.0 * SUM(CASE WHEN r.passed = 1 THEN 1 ELSE 0 END) / NULLIF(COUNT(r.id), 0), 0), 1) AS pass_rate
    FROM assessment_categories c
    LEFT JOIN assessments a ON a.category_id = c.id
    LEFT JOIN assessment_results r ON r.assessment_id = a.id
    WHERE c.is_active = 1
    GROUP BY c.id
    HAVING attempts > 0
    ORDER BY attempts DESC
    LIMIT 8
  `).all();

  const recentActivities = db.prepare(`
    SELECT l.*, u.name AS actor_name
    FROM officer_activity_logs l
    LEFT JOIN users u ON u.id = l.actor_id
    ORDER BY l.created_at DESC, l.id DESC
    LIMIT 15
  `).all();

  const recentAttempts = db.prepare(`
    SELECT r.id, r.student_id, r.percentage, r.passed, r.obtained_marks, r.total_marks, r.evaluated_at,
           u.name AS student_name, s.roll_no, a.title AS assessment_title
    FROM assessment_results r
    JOIN users u ON u.id = r.student_id
    LEFT JOIN students s ON s.user_id = r.student_id
    JOIN assessments a ON a.id = r.assessment_id
    ORDER BY r.evaluated_at DESC
    LIMIT 10
  `).all();

  res.json({
    generated_at: new Date().toISOString(),
    total_students: totalStudents,
    total_career_resources: totalResources,
    total_published_learning_materials: publishedResources + publishedLinks + publishedGuides + publishedRoadmaps,
    breakdown: {
      published_resources: publishedResources,
      published_links: publishedLinks,
      published_guides: publishedGuides,
      published_roadmaps: publishedRoadmaps
    },
    total_active_assessments: activeAssessments,
    total_assessments: totalAssessments,
    total_assessment_questions: totalQuestions,
    total_student_attempts: totalAttempts,
    performance_stats: {
      evaluated: perf.evaluated || 0,
      average_percentage: Number((perf.avg_percentage || 0).toFixed(1)),
      highest_percentage: Number((perf.highest_percentage || 0).toFixed(1)),
      pass_rate: perf.evaluated ? Math.round((perf.passed_count / perf.evaluated) * 100) : 0
    },
    category_performance: categoryPerf,
    recent_activities: recentActivities,
    recent_attempts: recentAttempts,
    coding_stats: {
      questions: count('SELECT COUNT(*) c FROM coding_questions WHERE is_active = 1'),
      competitions: count('SELECT COUNT(*) c FROM coding_competitions WHERE is_active = 1'),
      submissions: count('SELECT COUNT(*) c FROM coding_submissions WHERE is_run_only = 0'),
      accepted: count("SELECT COUNT(*) c FROM coding_submissions WHERE is_run_only = 0 AND status = 'accepted'")
    },
    project_stats: {
      total: count('SELECT COUNT(*) c FROM student_projects'),
      pending: count("SELECT COUNT(*) c FROM student_projects WHERE verification_status IN ('Pending Review','Under Review')"),
      approved: count("SELECT COUNT(*) c FROM student_projects WHERE verification_status = 'Approved'"),
      revision: count("SELECT COUNT(*) c FROM student_projects WHERE verification_status IN ('Revision Required','Rejected')")
    },
    permissions: req.user.role === 'officer' ? getOfficerPermissions(req.user.id) : null
  });
});

router.get('/activities', (req, res) => {
  const p = readPage(req.query);
  const cut = p ? paging(p, count('SELECT COUNT(*) c FROM officer_activity_logs'))
    : { limit: Math.min(200, Math.max(10, Number(req.query.limit) || 50)), offset: 0 };
  const rows = db.prepare(`
    SELECT l.*, u.name AS actor_name, u.email AS actor_email
    FROM officer_activity_logs l
    LEFT JOIN users u ON u.id = l.actor_id
    ORDER BY l.created_at DESC, l.id DESC
    LIMIT ? OFFSET ?
  `).all(cut.limit, cut.offset);
  res.json({ activities: rows, paging: cut.info });
});

module.exports = router;
