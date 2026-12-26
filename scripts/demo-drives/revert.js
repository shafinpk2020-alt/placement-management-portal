'use strict';
/**
 * Removes only the drives apply.js added. Stops if students have applied to
 * any of them; add --with-applications to remove those applications too.
 *   node scripts/demo-drives/revert.js            the first set
 *   node scripts/demo-drives/revert.js --second   the second set
 *   node scripts/demo-drives/revert.js --third    the drives that suit student3
 */
const fs = require('fs');
const path = require('path');
const db = require('../../server/db');

const MANIFEST = path.join(path.dirname(db.name), 'demo-drives', process.argv.includes('--third') ? 'manifest-3.json' : process.argv.includes('--second') ? 'manifest-2.json' : 'manifest.json');
if (!fs.existsSync(MANIFEST)) { console.error('There are no demo drives to remove.'); process.exit(1); }
const { drives } = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
const ids = drives.map(d => d.id);
const marks = ids.map(() => '?').join(',');
const applied = db.prepare(`SELECT id FROM applications WHERE drive_id IN (${marks})`).all(...ids).map(a => a.id);
if (applied.length && !process.argv.includes('--with-applications')) {
  console.error(`${applied.length} application(s) were made to these drives. Nothing was removed. Add --with-applications to remove them too.`);
  process.exit(1);
}
db.transaction(() => {
  const note = db.prepare('DELETE FROM notifications WHERE link = ? OR link LIKE ?');
  for (const id of ids) { note.run(`#/drives/${id}`, `#/drives/${id}/%`); note.run(`#/recruiter/drives/${id}`, `#/recruiter/drives/${id}/%`); }
  for (const id of applied) note.run(`#/applications/${id}`, `#/applications/${id}/%`);
  db.prepare(`DELETE FROM reminder_log WHERE kind = 'deadline' AND ref_id IN (${marks})`).run(...ids);
  db.prepare(`DELETE FROM drives WHERE id IN (${marks})`).run(...ids);
})();
fs.unlinkSync(MANIFEST);
console.log(`Removed ${ids.length} demo drives and ${applied.length} application(s).`);
db.close();
