'use strict';
const db = require('../db');

const DEFAULT_OFFICER_PERMISSIONS = [
  'manage_career_resources',
  'manage_learning_links',
  'manage_interview_guides',
  'manage_roadmaps',
  'manage_assessments',
  'manage_question_bank',
  'view_reports',
  'manage_announcements',
  'manage_coding_challenges',
  'manage_coding_competitions',
  'manage_project_verification',
  'manage_student_visibility',
  'manage_recommendations',
  'manage_mock_interviews',
  'manage_helpdesk',
  // AI Soft Skills Development Center. Denied until granted, like the Academy.
  'manage_soft_skills',
  'assign_soft_skills',
  'view_soft_skills_reports',
  // Career Development & Events Center. Denied until granted.
  'manage_events',
  'issue_event_certificates',
  'view_event_analytics',
  // MESKC Skill Academy. Like every key, these are denied until granted, so
  // officers created before the Academy existed get them only when an admin
  // ticks them on the officer's permission screen.
  'manage_academy_courses',
  'manage_academy_content',
  'manage_academy_quizzes',
  'manage_academy_enrollments',
  'evaluate_academy_assignments',
  'manage_academy_exams',
  'approve_academy_certificates',
  'view_academy_reports',
  // Placement reports hold student names and packages. Never granted by itself.
  'view_placement_reports',
  // MESKC CONNECT: moderating the student community. Never granted by itself.
  'manage_community'
];
/** Offered on the permission screen, but only an admin's own tick grants them, for new officers too. */
const NEVER_BY_DEFAULT = ['view_placement_reports', 'manage_community'];

const ACADEMY_PERMISSIONS = DEFAULT_OFFICER_PERMISSIONS.filter(k => k.includes('academy'));

const insertLog = db.prepare(`
  INSERT INTO officer_activity_logs (actor_id, actor_role, action, entity_type, entity_id, summary, metadata)
  VALUES (?, ?, ?, ?, ?, ?, ?)
`);

function logActivity(user, action, entityType, entityId, summary, metadata = null) {
  if (!user) return;
  insertLog.run(
    user.id || null,
    user.role || 'system',
    action,
    entityType || null,
    entityId || null,
    summary,
    metadata ? JSON.stringify(metadata) : null
  );
}

function grantDefaultPermissions(officerId, grantedBy = null) {
  const stmt = db.prepare(`
    INSERT OR IGNORE INTO officer_permissions (officer_id, permission_key, granted, granted_by)
    VALUES (?, ?, 1, ?)
  `);
  db.transaction(() => {
    for (const key of DEFAULT_OFFICER_PERMISSIONS.filter(k => !NEVER_BY_DEFAULT.includes(k))) {
      stmt.run(officerId, key, grantedBy);
    }
  })();
}

function getOfficerPermissions(officerId) {
  const rows = db.prepare(
    'SELECT permission_key, granted FROM officer_permissions WHERE officer_id = ?'
  ).all(officerId);
  const map = {};
  for (const k of DEFAULT_OFFICER_PERMISSIONS) map[k] = false;
  for (const r of rows) map[r.permission_key] = !!r.granted;
  return map;
}

function hasPermission(user, permissionKey) {
  if (!user) return false;
  if (user.role === 'admin') return true;
  if (user.role !== 'officer') return false;
  const row = db.prepare(
    'SELECT granted FROM officer_permissions WHERE officer_id = ? AND permission_key = ?'
  ).get(user.id, permissionKey);
  // Deny by default: a module is usable only when it was explicitly granted.
  // This matches what the officer's sidebar and the admin's permission screen
  // show (getOfficerPermissions also treats a missing row as "not granted").
  return !!(row && row.granted);
}

module.exports = {
  DEFAULT_OFFICER_PERMISSIONS,
  NEVER_BY_DEFAULT,
  ACADEMY_PERMISSIONS,
  logActivity,
  grantDefaultPermissions,
  getOfficerPermissions,
  hasPermission
};
