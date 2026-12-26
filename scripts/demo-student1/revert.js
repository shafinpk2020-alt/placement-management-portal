#!/usr/bin/env node
/* ==========================================================================
   Reverses scripts/demo-student1/apply.js after the presentation.

   Using the manifest that apply.js wrote, it deletes exactly the rows the
   demonstration created (attempts, submissions and reviews, the project and
   its review, the certificate request, the demonstration certificate and its
   PDF, the related notifications and log entries) and puts Student 1's
   enrolment, lesson progress and module progress back to their values
   before the demonstration. Nothing else is touched.

   Usage:  node scripts/demo-student1/revert.js           (shows what it will do)
           node scripts/demo-student1/revert.js --yes     (does it)

   A full backup taken just before apply.js ran is kept in data/demo-student1/
   in case you would rather restore the whole file (stop the server first).
   ========================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const Database = require(path.join(ROOT, 'node_modules', 'better-sqlite3'));
const OUT_DIR = process.env.DEMO_OUT_DIR ? path.resolve(process.env.DEMO_OUT_DIR) : path.join(ROOT, 'data', 'demo-student1');
const MANIFEST = path.join(OUT_DIR, 'manifest.json');

if (!fs.existsSync(MANIFEST)) { console.error('No demonstration manifest found: nothing to revert.'); process.exit(1); }
const m = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
const go = process.argv.includes('--yes');

// Children before parents.
const DELETE_ORDER = [
  'certificates', 'certificate_requests', 'course_project_reviews', 'course_projects',
  'assignment_reviews', 'assignment_submissions', 'course_exam_attempts', 'course_quiz_attempts',
  'course_attempt_grants', 'module_progress', 'course_progress', 'course_enrollments',
  'course_activity_logs', 'notifications', 'officer_activity_logs'
];

console.log(`Demonstration applied ${m.applied_at} for ${m.student.name} <${m.student.email}> (user id ${m.student.user_id}), course ${m.course.code}.`);
console.log('Rows to delete:');
for (const t of DELETE_ORDER) if (m.rows_created[t]?.length) console.log(`  ${t}: ${m.rows_created[t].length}`);
console.log('Rows to restore to their earlier values:');
for (const [t, ids] of Object.entries(m.rows_updated)) console.log(`  ${t}: ids ${ids.join(', ') || '(none)'}`);
if (!go) { console.log('\nNothing changed. Run again with --yes to revert.'); process.exit(0); }

const db = new Database(m.database);
db.pragma('busy_timeout = 10000');
db.pragma('foreign_keys = ON');

function restore(table, row) {
  const cols = Object.keys(row).filter(c => c !== 'id');
  db.prepare(`UPDATE ${table} SET ${cols.map(c => `${c} = @${c}`).join(', ')} WHERE id = @id`).run(row);
}

const run = db.transaction(() => {
  const sid = m.student.user_id;
  for (const t of DELETE_ORDER) {
    const ids = m.rows_created[t] || [];
    // Every Academy row is also checked against the student, so a reused id can never hit someone else.
    const guard = {
      module_progress: 'AND enrollment_id IN (SELECT id FROM course_enrollments WHERE student_id = @sid)',
      assignment_reviews: 'AND submission_id IN (SELECT id FROM assignment_submissions WHERE student_id = @sid)',
      course_project_reviews: 'AND project_id IN (SELECT id FROM course_projects WHERE student_id = @sid)',
      notifications: '',
      officer_activity_logs: "AND action LIKE 'academy%'"
    }[t] ?? 'AND student_id = @sid';
    const del = db.prepare(`DELETE FROM ${t} WHERE id = @id ${guard}`);
    for (const id of ids) del.run({ id, sid });
  }
  for (const t of ['course_enrollments', 'module_progress', 'course_progress']) {
    for (const row of m.snapshot_before[t] || []) restore(t, row);
  }
});
run();
db.close();

try { fs.unlinkSync(m.certificate.pdf); } catch (_) { /* already gone */ }
fs.renameSync(MANIFEST, path.join(OUT_DIR, `manifest-reverted-${new Date().toISOString().replace(/[:.]/g, '-')}.json`));
console.log('\nReverted. Student 1 is back to the state before the demonstration.');
