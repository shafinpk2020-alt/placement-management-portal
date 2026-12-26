'use strict';
/** Removes the portraits added by apply.js. A photo the student has changed since is kept. */
const fs = require('fs');
const path = require('path');
const db = require('../../server/db');
const { DB_PATH } = require('../../server/config');
const { deletePhotoFile } = require('../../server/utils/photos');

const LOG = path.join(path.dirname(path.resolve(DB_PATH)), 'demo-student-photos.json');
let removed = 0;
for (const [id, photo] of Object.entries(fs.existsSync(LOG) ? JSON.parse(fs.readFileSync(LOG, 'utf8')) : {})) {
  if (!db.prepare('UPDATE users SET photo_path = NULL WHERE id = ? AND photo_path = ?').run(id, photo).changes) continue;
  deletePhotoFile(photo);
  removed += 1;
}
fs.rmSync(LOG, { force: true });
console.log(`${removed} portraits removed`);
