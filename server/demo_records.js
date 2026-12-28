'use strict';
/**
 * users.is_demo and drives.is_demo separate demonstration records from real
 * ones, so sample figures are never read as the college's own results.
 *
 * Runs at every start. The columns are added, and existing records marked,
 * only the first time. No existing value is changed.
 */
const SEED_RECRUITERS = ['hr@prodevinfo.com', 'careers@gtec.in', 'talent@infoparkworks.in', 'hiring@southledger.co.in', 'jobs@zenithanalytics.ai'];

/** Marks what server/seed.js creates: student1..student48 with its roll numbers, and its five recruiters. */
function markSeedRecords(db) {
  const students = db.prepare(`
    SELECT u.id, u.email, s.roll_no FROM users u JOIN students s ON s.user_id = u.id
    WHERE u.role = 'student' AND u.email LIKE 'student%@meskc.ac.in'`).all();
  const mark = db.prepare('UPDATE users SET is_demo = 1 WHERE id = ?');
  for (const s of students) {
    const n = Number(/^student(\d+)@meskc\.ac\.in$/i.exec(s.email)?.[1]);
    if (n >= 1 && n <= 48 && s.roll_no === `MESKC${2023 + ((n - 1) % 2)}${99 + n}`) mark.run(s.id);
  }
  db.prepare(`UPDATE users SET is_demo = 1 WHERE role = 'recruiter' AND email IN (${SEED_RECRUITERS.map(() => '?').join(',')})`).run(...SEED_RECRUITERS);
  // Drives posted for a demonstration company, or labelled as demonstrations.
  db.prepare(`
    UPDATE drives SET is_demo = 1
    WHERE COALESCE(description, '') LIKE '%(Demo drive)%'
       OR company_id IN (SELECT c.id FROM companies c JOIN users u ON u.id = c.owner_id WHERE u.is_demo = 1)`).run();
}

module.exports = (db) => {
  const has = (table) => db.prepare(`PRAGMA table_info(${table})`).all().some(c => c.name === 'is_demo');
  if (has('users') && has('drives')) return;
  db.transaction(() => {
    for (const table of ['users', 'drives']) {
      if (!has(table)) db.exec(`ALTER TABLE ${table} ADD COLUMN is_demo INTEGER NOT NULL DEFAULT 0`);
    }
    markSeedRecords(db);
  })();
};
module.exports.markSeedRecords = markSeedRecords;
