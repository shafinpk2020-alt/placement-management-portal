'use strict';
/**
 * Removes only what apply.js added. When people have since written, liked or
 * joined something under the demo content, that would go with it, so the script
 * stops and says so; add --with-activity to remove it too.
 */
const fs = require('fs');
const path = require('path');
const db = require('../../server/db');
const { COMMUNITY_FILES_DIR } = require('../../server/middleware/upload');

const LIST = path.join(path.dirname(db.name), 'demo-community', 'manifest.json');
if (!fs.existsSync(LIST)) { console.error('There is no demo community content to remove.'); process.exit(1); }
const m = JSON.parse(fs.readFileSync(LIST, 'utf8'));
const own = (t) => `(${[0, ...m.added[t]].join(', ')})`;
const posts = own('community_posts'), chats = own('community_conversations'), projects = own('community_projects');
const later = {
  comments: db.prepare(`SELECT COUNT(*) FROM community_comments WHERE post_id IN ${posts} AND id NOT IN ${own('community_comments')}`).pluck().get(),
  messages: db.prepare(`SELECT COUNT(*) FROM community_messages WHERE conversation_id IN ${chats} AND id NOT IN ${own('community_messages')}`).pluck().get(),
  'project requests': db.prepare(`SELECT COUNT(*) FROM community_project_applications WHERE project_id IN ${projects} AND id NOT IN ${own('community_project_applications')}`).pluck().get(),
  'project updates': db.prepare(`SELECT COUNT(*) FROM community_project_updates WHERE project_id IN ${projects} AND id NOT IN ${own('community_project_updates')}`).pluck().get()
};
const newer = Object.entries(later).filter(([, n]) => n);
if (newer.length && !process.argv.includes('--with-activity')) {
  console.error(`People have added ${newer.map(([k, n]) => `${n} ${k}`).join(', ')} to the demo content. Nothing was removed. Add --with-activity to remove them too.`);
  process.exit(1);
}
db.transaction(() => {
  const lounge = db.prepare('SELECT COUNT(*) FROM community_messages WHERE conversation_id = ? AND id NOT IN ' + own('community_messages')).pluck().get(m.lounge.id);
  // Notices about content that is going, whoever they were for.
  for (const [table, page] of [['community_posts', 'posts'], ['community_projects', 'projects'], ['community_conversations', 'messages']]) for (const id of m.added[table]) db.prepare("DELETE FROM notifications WHERE link = ? AND category LIKE 'connect:%'").run(`#/connect/${page}/${id}`);
  for (const t of ['notifications', 'community_files', 'community_likes', 'community_reputation', 'community_messages', 'community_comments', 'community_posts', 'community_conversations', 'community_project_applications', 'community_project_updates', 'community_projects']) db.prepare(`DELETE FROM ${t} WHERE id IN ${own(t)}`).run();
  db.prepare(`DELETE FROM community_reputation WHERE (source_type = 'post' AND source_id IN ${posts}) OR (source_type = 'project' AND source_id IN ${projects}) OR (source_type = 'comment' AND source_id NOT IN (SELECT id FROM community_comments))`).run();
  for (const k of m.connections) db.prepare('DELETE FROM community_connections WHERE low_id = ? AND high_id = ?').run(...k.split(':'));
  for (const k of m.follows) db.prepare('DELETE FROM community_memberships WHERE channel_id = ? AND user_id = ?').run(...k.split(':'));
  for (const id of m.lounge.members) if (!db.prepare('SELECT 1 FROM community_messages WHERE conversation_id = ? AND sender_id = ?').get(m.lounge.id, id)) db.prepare('DELETE FROM community_conversation_members WHERE conversation_id = ? AND user_id = ?').run(m.lounge.id, id);
  if (!lounge) db.prepare('UPDATE community_conversations SET last_message_at = ? WHERE id = ?').run(m.lounge.last_message_at, m.lounge.id);
  for (const b of m.members_before) db.prepare('UPDATE community_members SET joined_at = ?, headline = ? WHERE user_id = ?').run(b.joined_at, b.headline, b.user_id);
  // Someone who has written something of their own stays a member.
  for (const id of m.members_added) {
    const wrote = db.prepare('SELECT (SELECT COUNT(*) FROM community_posts WHERE author_id = @id) + (SELECT COUNT(*) FROM community_comments WHERE author_id = @id) + (SELECT COUNT(*) FROM community_projects WHERE owner_id = @id) + (SELECT COUNT(*) FROM community_messages WHERE sender_id = @id)').pluck().get({ id });
    if (!wrote) db.prepare('DELETE FROM community_members WHERE user_id = ?').run(id);
  }
})();
for (const f of m.files) fs.rmSync(path.join(COMMUNITY_FILES_DIR, path.basename(f)), { force: true });
fs.unlinkSync(LIST);
console.log(`Removed ${m.added.community_posts.length} posts, ${m.added.community_projects.length} projects and ${m.added.community_messages.length} messages of the demo community.`);
db.close();
