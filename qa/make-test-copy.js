'use strict';
// Makes a throwaway copy of the database and uploads in qa/.tmp so the QA
// suite never touches real data. Uses SQLite's online backup, so it is safe
// even while the real server is running. Re-run it to reset the copy.
const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');

const ROOT = path.resolve(__dirname, '..');
const SRC = process.env.DB_PATH ? path.resolve(process.env.DB_PATH) : path.join(ROOT, 'data', 'placement.db');
const OUT = path.join(__dirname, '.tmp');

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
fs.cpSync(path.join(ROOT, 'uploads'), path.join(OUT, 'uploads'), { recursive: true });

const src = new Database(SRC, { readonly: true });
src.backup(path.join(OUT, 'placement.db'))
  .then(() => { src.close(); isolateFiles(); console.log('Test copy ready in', OUT); })
  .catch((e) => { console.error(e); process.exit(1); });

// Stored paths are absolute and point at real files. Point them at this copy,
// so deleting a resume or screenshot in a test can never delete the real one.
function isolateFiles() {
  const copy = new Database(path.join(OUT, 'placement.db'));
  const tables = copy.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all();
  for (const { name } of tables) {
    for (const col of copy.pragma(`table_info("${name}")`)) {
      if (!/path|file/i.test(col.name)) continue;
      const rows = copy.prepare(`SELECT rowid AS rid, "${col.name}" AS p FROM "${name}" WHERE typeof("${col.name}") = 'text'`).all();
      for (const { rid, p } of rows) {
        if (!path.isAbsolute(p)) continue;
        const kept = path.join(OUT, 'uploads', path.basename(path.dirname(p)), path.basename(p));
        copy.prepare(`UPDATE "${name}" SET "${col.name}" = ? WHERE rowid = ?`).run(kept, rid);
      }
    }
  }
  copy.close();
}
