'use strict';
/**
 * Adds the demo events in events.js as published events, without notifying students.
 * They go through the same checks as the event form. A backup and a list of the
 * new events are kept in data/demo-events. The DB_PATH setting decides the database.
 */
const fs = require('fs');
const path = require('path');
const db = require('../../server/db');
const E = require('../../server/utils/events');
const { readEvent, saveEvent, missingForPublish } = require('../../server/utils/eventForm');

const DIR = path.join(path.dirname(db.name), 'demo-events');
const LIST = path.join(DIR, 'manifest.json');

(async () => {
  if (fs.existsSync(LIST)) throw new Error('The demo events are already there.');
  const admin = db.prepare("SELECT id, role, name FROM users WHERE role = 'admin' AND status = 'active' ORDER BY id").get();
  fs.mkdirSync(DIR, { recursive: true });
  await db.backup(path.join(DIR, `placement-before-${new Date().toISOString().replace(/[:.]/g, '-')}.db`));
  const added = db.transaction(() => require('./events').map(({ section, company, ...body }) => {
    const category = db.prepare('SELECT id FROM event_categories WHERE slug = ? AND is_active = 1').get(section);
    if (!category) { console.log(`Skipped "${body.title}": its section is hidden or deleted.`); return null; }
    if (company) body.company_id = db.prepare('SELECT id FROM companies WHERE name LIKE ?').get(`${company}%`)?.id;
    const { id } = saveEvent(readEvent({ ...body, category_id: category.id }, admin), admin);
    const event = E.getEvent(id);
    const missing = missingForPublish(event);
    if (missing.length) throw new Error(`${body.title}: ${missing.join(' ')}`);
    E.setStatus(event, 'published', 'published', admin, 'Demo event');
    return { id, title: body.title };
  }).filter(Boolean))();
  fs.writeFileSync(LIST, JSON.stringify({ added_at: new Date().toISOString(), events: added }, null, 2));
  for (const e of added) console.log(e.id, e.title);
})().catch(e => { console.error(e.message); process.exitCode = 1; }).finally(() => db.close());
