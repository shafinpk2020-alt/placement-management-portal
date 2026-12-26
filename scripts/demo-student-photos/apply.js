'use strict';
/**
 * Gives each demo student (student2 to student48) an illustrated placeholder
 * portrait. Anyone who already has a photo is skipped, and so is every account
 * that is not a demo student. What was added is listed in applied.json, beside
 * the database, so revert.js removes only that. Uses DB_PATH and UPLOAD_DIR.
 */
const fs = require('fs');
const path = require('path');
const db = require('../../server/db');
const { DB_PATH } = require('../../server/config');
const { inspectImage, imageProblem, savePhoto } = require('../../server/utils/photos');

const LOG = path.join(path.dirname(path.resolve(DB_PATH)), 'demo-student-photos.json');
const log = fs.existsSync(LOG) ? JSON.parse(fs.readFileSync(LOG, 'utf8')) : {};
let added = 0;
for (let id = 4; id <= 50; id++) {
  const user = db.prepare("SELECT id, photo_path FROM users WHERE id = ? AND role = 'student' AND email = ?").get(id, `student${id - 2}@meskc.ac.in`);
  if (!user || user.photo_path) continue;
  const image = fs.readFileSync(path.join(__dirname, 'images', `${id}.jpg`));
  const info = inspectImage(image);
  const problem = imageProblem(info);
  if (problem) throw new Error(`${id}: ${problem}`);
  savePhoto(id, image, info.ext);
  log[id] = db.prepare('SELECT photo_path FROM users WHERE id = ?').get(id).photo_path;
  fs.writeFileSync(LOG, JSON.stringify(log, null, 1));
  added += 1;
}
console.log(`${added} portraits added`);
