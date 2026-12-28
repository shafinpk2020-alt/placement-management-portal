'use strict';
/**
 * MESKC CONNECT files. Nothing here is public: every file is sent by a route
 * that first checks the reader may see the post, project or conversation the
 * file belongs to. Names on disk are random; the original name is only shown.
 */
const fs = require('fs');
const path = require('path');
const db = require('../../db');
const C = require('./core');
const { inspectImage } = require('../photos');
const { COMMUNITY_FILES_DIR } = require('../../middleware/upload');

const TYPES = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.pdf': 'application/pdf', '.txt': 'text/plain; charset=utf-8',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
};
const PER_ITEM = 4;
const QUOTA = 200 * 1024 * 1024;     // per person
const onDisk = (name) => path.join(COMMUNITY_FILES_DIR, path.basename(name));
const drop = (name) => fs.promises.unlink(onDisk(name)).catch(() => {});

const shape = (f) => ({ id: f.id, name: f.original_name, size: f.size, image: f.mime.startsWith('image/'), mime: f.mime.split(';')[0], width: f.width, height: f.height });

/** Records an uploaded file that belongs to nothing yet. */
function keep(userId, file) {
  const used = db.prepare('SELECT COALESCE(SUM(size), 0) FROM community_files WHERE uploader_id = ?').pluck().get(userId);
  if (used + file.size > QUOTA) { drop(file.filename); throw C.refuse(413, 'You have used all your space for community files (200 MB). Delete older posts or files first.'); }
  const ext = path.extname(file.filename).toLowerCase();
  let size = null;
  if (TYPES[ext].startsWith('image/')) {
    size = inspectImage(fs.readFileSync(file.path));
    if (!size || size.width > 12000 || size.height > 12000) { drop(file.filename); throw C.refuse(400, 'That picture cannot be read. Save it again as JPG, PNG or WEBP and try once more.'); }
  }
  // Browsers send the name as UTF-8, multer reads it as Latin-1.
  const name = Buffer.from(file.originalname, 'latin1').toString('utf8').replace(/[\u0000-\u001f\u007f<>:"/\\|?*]/g, '_').slice(-120) || `file${ext}`;
  const id = db.prepare('INSERT INTO community_files (uploader_id, file_name, original_name, mime, size, width, height) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(userId, file.filename, name, TYPES[ext], file.size, size?.width || null, size?.height || null).lastInsertRowid;
  return shape(db.prepare('SELECT * FROM community_files WHERE id = ?').get(id));
}

/**
 * Gives a post, project or message its files: `ids` is the whole list after
 * the change. Only the owner's own files that are not used elsewhere are taken.
 */
function attach(column, targetId, userId, ids, limit = PER_ITEM) {
  if (ids === undefined) return;
  if (!Array.isArray(ids)) throw C.refuse(400, 'Files must be a list.');
  const want = [...new Set(ids.map(C.toId))].filter(Boolean);
  if (want.length > limit) throw C.refuse(400, `You can add up to ${limit} files.`);
  for (const id of want) {
    const f = db.prepare('SELECT * FROM community_files WHERE id = ?').get(id);
    const free = f && f.uploader_id === userId && !f.post_id && !f.project_id && !f.message_id;
    if (!f || (!free && f[column] !== targetId)) throw C.refuse(400, 'One of the files is no longer available. Add it again.');
    if (free) db.prepare(`UPDATE community_files SET ${column} = ? WHERE id = ?`).run(targetId, id);
  }
  const gone = db.prepare(`SELECT id, file_name FROM community_files WHERE ${column} = ?`).all(targetId).filter(f => !want.includes(f.id));
  gone.forEach(f => { db.prepare('DELETE FROM community_files WHERE id = ?').run(f.id); drop(f.file_name); });
}

/** The files of many items at once: Map of item id -> list. */
function filesOf(column, ids) {
  const out = new Map(ids.map(id => [id, []]));
  if (ids.length) db.prepare(`SELECT * FROM community_files WHERE ${column} IN (${C.marks(ids)}) ORDER BY id`).all(...ids).forEach(f => out.get(f[column]).push(shape(f)));
  return out;
}

/** Deletes rows and files of something about to be deleted. */
function discard(column, id) {
  db.prepare(`SELECT file_name FROM community_files WHERE ${column} = ?`).all(id).forEach(f => drop(f.file_name));
  db.prepare(`DELETE FROM community_files WHERE ${column} = ?`).run(id);
}

/** May this person open the file? */
function readable(a, f) {
  if (f.post_id) {
    const p = db.prepare('SELECT author_id, status FROM community_posts WHERE id = ?').get(f.post_id);
    return !!p && (p.status === 'visible' ? a.moderator || !C.blocked(a.id, p.author_id) : a.moderator || p.author_id === a.id);
  }
  if (f.project_id) {
    const p = db.prepare('SELECT owner_id, status FROM community_projects WHERE id = ?').get(f.project_id);
    return !!p && (p.status === 'visible' || a.moderator || p.owner_id === a.id);
  }
  if (f.message_id) {
    return !!db.prepare(`SELECT 1 FROM community_messages g JOIN community_conversation_members cm ON cm.conversation_id = g.conversation_id
      WHERE g.id = ? AND g.deleted_at IS NULL AND cm.user_id = ? AND cm.left_at IS NULL`).get(f.message_id, a.id);
  }
  return f.uploader_id === a.id;
}

/** Files added to something that was never posted, and files whose account is gone. */
function sweep() {
  db.prepare("SELECT id, file_name FROM community_files WHERE post_id IS NULL AND project_id IS NULL AND message_id IS NULL AND created_at < datetime('now', '-1 day')").all()
    .forEach(f => { db.prepare('DELETE FROM community_files WHERE id = ?').run(f.id); drop(f.file_name); });
  const known = new Set(db.prepare('SELECT file_name FROM community_files').pluck().all());
  for (const name of fs.readdirSync(COMMUNITY_FILES_DIR)) {
    if (known.has(name) || !/^cm-[0-9a-f]{32}\.\w+$/.test(name)) continue;
    fs.stat(onDisk(name), (e, st) => { if (!e && Date.now() - st.mtimeMs > 86400000) drop(name); });
  }
}

module.exports = { keep, attach, filesOf, discard, readable, sweep, onDisk, drop, shape, PER_ITEM };
