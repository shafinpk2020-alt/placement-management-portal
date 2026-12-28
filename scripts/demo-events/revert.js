'use strict';
/** Removes the events apply.js added. Stops if students have used one, unless --with-registrations is given. */
const fs = require('fs');
const path = require('path');
const db = require('../../server/db');

const LIST = path.join(path.dirname(db.name), 'demo-events', 'manifest.json');
if (!fs.existsSync(LIST)) { console.error('There are no demo events to remove.'); process.exit(1); }
const events = JSON.parse(fs.readFileSync(LIST)).events.filter(e => db.prepare('SELECT 1 FROM events WHERE id = ? AND title = ?').get(e.id, e.title));
const count = (table) => events.reduce((n, e) => n + db.prepare(`SELECT COUNT(*) FROM ${table} WHERE event_id = ?`).pluck().get(e.id), 0);
if (count('event_certificates')) { console.error('A certificate was issued for a demo event, so nothing was removed.'); process.exit(1); }
if (count('event_registrations') && !process.argv.includes('--with-registrations')) { console.error(`Students have registered (${count('event_registrations')}), so nothing was removed.`); process.exit(1); }
db.transaction(() => events.forEach(({ id }) => {
  for (const at of [`#/events/${id}`, `#/events/manage/${id}`]) db.prepare("DELETE FROM notifications WHERE link = ? OR link LIKE ? || '?%'").run(at, at);
  db.prepare('DELETE FROM events WHERE id = ?').run(id);
}))();
fs.unlinkSync(LIST);
console.log(`Removed ${events.length} demo events.`);
db.close();
