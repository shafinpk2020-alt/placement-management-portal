'use strict';
/**
 * MESKC CONNECT messages. One set of rules, used by the web address API and by
 * the live connection alike.
 *
 * Every function looks up the person's membership of the conversation in the
 * database first. Nobody else can open one: there is no route for staff, and
 * a reported message reaches them only as the words the reporter sent in.
 */
const db = require('../../db');
const C = require('./core');
const F = require('./files');
const { toUsers, isOnline, isReading } = require('./hub');
const { notice, seen } = require('./notices');

const PAGE = 40;
const GROUP_MAX = 50;
const EMOJI = ['👍', '❤️', '😂', '🎉', '😮', '🙏'];
const link = (id) => `#/connect/messages/${id}`;

/* -------------------------------------------------------- membership */
const mineRow = db.prepare(`SELECT v.*, cm.role AS my_role, cm.is_muted, cm.last_read_id, cm.joined_at AS my_joined_at FROM community_conversations v
  JOIN community_conversation_members cm ON cm.conversation_id = v.id AND cm.user_id = ? AND cm.left_at IS NULL WHERE v.id = ?`);
/** The conversation, if this person is in it. The same answer whether it is private or does not exist. */
function mine(a, id) {
  const v = mineRow.get(a.id, id);
  if (!v) throw C.refuse(404, 'That conversation does not exist, or you are not in it.');
  return v;
}
const memberIds = (id) => db.prepare('SELECT user_id FROM community_conversation_members WHERE conversation_id = ? AND left_at IS NULL').pluck().all(id);
/** Everyone in it except those with a block between them and the sender. */
const reachable = (id, from) => db.prepare(`SELECT cm.user_id FROM community_conversation_members cm WHERE cm.conversation_id = @id AND cm.left_at IS NULL AND ${C.notBlocked('cm.user_id')}`).pluck().all({ id, me: from });
const add = db.prepare(`INSERT INTO community_conversation_members (conversation_id, user_id, role, last_read_id) VALUES (@v, @u, @role, (SELECT COALESCE(MAX(id), 0) FROM community_messages WHERE conversation_id = @v))
  ON CONFLICT (conversation_id, user_id) DO UPDATE SET left_at = NULL, joined_at = datetime('now'), role = excluded.role, last_read_id = excluded.last_read_id WHERE left_at IS NOT NULL`);
const drop = db.prepare("UPDATE community_conversation_members SET left_at = datetime('now') WHERE conversation_id = ? AND user_id = ? AND left_at IS NULL");
const otherOf = (v, me) => Number(v.direct_key.split(':').find(x => Number(x) !== me));

/** A line written by the portal, such as "Asha joined the team". */
function systemLine(id, body) {
  const m = db.prepare('INSERT INTO community_messages (conversation_id, body) VALUES (?, ?)').run(id, body).lastInsertRowid;
  db.prepare("UPDATE community_conversations SET last_message_at = datetime('now') WHERE id = ?").run(id);
  toUsers(memberIds(id), 'message', { message: shape(null, [raw(m)])[0], from: null });
}

/* ------------------------------------------------------------ reading */
const MSG = `SELECT g.*, u.name AS sender_name FROM community_messages g LEFT JOIN users u ON u.id = g.sender_id`;
const raw = (id) => db.prepare(`${MSG} WHERE g.id = ?`).get(id);
function shape(me, rows) {
  if (!rows.length) return [];
  const { group } = require('./posts');
  const ids = rows.map(r => r.id);
  const files = F.filesOf('message_id', ids);
  const reactions = group(db.prepare(`SELECT message_id, emoji, user_id FROM community_reactions WHERE message_id IN (${C.marks(ids)}) ORDER BY rowid`).all(...ids), 'message_id');
  const quoted = new Map();
  const wanted = rows.map(r => r.reply_to_id).filter(Boolean);
  if (wanted.length) db.prepare(`${MSG} WHERE g.id IN (${C.marks(wanted)})`).all(...wanted).forEach(q => quoted.set(q.id, q));
  const hidden = me ? new Set(db.prepare('SELECT CASE WHEN blocker_id = @me THEN blocked_id ELSE blocker_id END FROM community_blocks WHERE @me IN (blocker_id, blocked_id)').pluck().all({ me })) : new Set();
  return rows.map(r => {
    const base = { id: r.id, conversation_id: r.conversation_id, created_at: r.created_at, system: !r.sender_id, client_id: r.sender_id === me ? r.client_id : undefined };
    if (hidden.has(r.sender_id)) return { ...base, hidden: true, body: '', sender: null };
    const q = quoted.get(r.reply_to_id);
    const by = {};
    for (const x of reactions.get(r.id) || []) (by[x.emoji] ||= []).push(x.user_id);
    return {
      ...base, sender: r.sender_id ? { id: r.sender_id, name: r.sender_name } : null, deleted: !!r.deleted_at, body: r.deleted_at ? '' : r.body,
      files: r.deleted_at ? [] : files.get(r.id), reactions: Object.entries(by).map(([emoji, users]) => ({ emoji, users })),
      reply_to: q ? { id: q.id, name: hidden.has(q.sender_id) ? '' : q.sender_name || '', body: q.deleted_at || hidden.has(q.sender_id) ? '' : q.body.slice(0, 160) || 'File' } : null
    };
  });
}

function messages(a, id, q = {}) {
  mine(a, id);
  const before = C.toId(q.before) || 1e12;
  const around = C.toId(q.around);
  let rows;
  if (around) rows = [...db.prepare(`${MSG} WHERE g.conversation_id = ? AND g.id <= ? ORDER BY g.id DESC LIMIT ${PAGE / 2}`).all(id, around).reverse(), ...db.prepare(`${MSG} WHERE g.conversation_id = ? AND g.id > ? ORDER BY g.id LIMIT 200`).all(id, around)];
  else rows = db.prepare(`${MSG} WHERE g.conversation_id = ? AND g.id < ? AND g.id > ? ORDER BY g.id DESC LIMIT ${q.after ? 200 : PAGE}`).all(id, before, C.toId(q.after)).reverse();
  const first = rows[0]?.id;
  return { messages: shape(a.id, rows), more: !!first && !!db.prepare('SELECT 1 FROM community_messages WHERE conversation_id = ? AND id < ? LIMIT 1').get(id, first) };
}

/** How a conversation looks to this person: a private one takes the other's name. */
function describe(a, v, { full = false } = {}) {
  const out = { id: v.id, kind: v.kind, title: v.title, project_id: v.project_id, role: v.my_role, muted: !!v.is_muted, last_message_at: v.last_message_at || v.created_at };
  if (v.kind === 'direct') {
    const other = otherOf(v, a.id);
    out.person = C.personById(other);
    out.title = out.person?.name || 'Former member';
    out.online = onlineFor(other);
    out.can_send = !!out.person && C.activeMember(other) && !C.blocked(a.id, other);
    out.blocked_by_me = !!db.prepare('SELECT 1 FROM community_blocks WHERE blocker_id = ? AND blocked_id = ?').get(a.id, other);
  } else out.can_send = true;
  out.unread = db.prepare('SELECT COUNT(*) FROM community_messages WHERE conversation_id = ? AND id > ? AND sender_id IS NOT NULL AND sender_id <> ? AND deleted_at IS NULL').pluck().get(v.id, v.last_read_id, a.id);
  const last = db.prepare(`${MSG} WHERE g.conversation_id = ? ORDER BY g.id DESC LIMIT 1`).get(v.id);
  if (last) {
    const m = shape(a.id, [last])[0];
    out.last = { id: m.id, mine: last.sender_id === a.id, name: m.sender?.name || '', body: m.hidden ? '' : m.deleted ? 'Message deleted' : m.body.slice(0, 120) || (m.files?.length ? `Sent ${m.files.length > 1 ? `${m.files.length} files` : 'a file'}` : ''), created_at: m.created_at, system: m.system };
  }
  if (v.kind !== 'direct') out.member_count = db.prepare('SELECT COUNT(*) FROM community_conversation_members WHERE conversation_id = ? AND left_at IS NULL').pluck().get(v.id);
  if (full) {
    // The community chat can hold the whole college, so it lists nobody and shows no read marks.
    if (v.kind !== 'community') {
      out.members = db.prepare(`SELECT ${C.PERSON}, cm.role, cm.last_read_id FROM community_conversation_members cm JOIN users u ON u.id = cm.user_id LEFT JOIN students s ON s.user_id = u.id
        WHERE cm.conversation_id = ? AND cm.left_at IS NULL ORDER BY cm.role = 'owner' DESC, u.name COLLATE NOCASE`).all(v.id).map(m => ({ ...C.person(m), chat_role: m.role, last_read_id: m.last_read_id, online: onlineFor(m.person_id) }));
    }
    out.last_read_id = v.last_read_id;
  }
  return out;
}
const onlineFor = (id) => isOnline(id) && !!db.prepare('SELECT show_online FROM community_members WHERE user_id = ?').pluck().get(id);

function list(a, q = {}) {
  const rows = db.prepare(`SELECT v.*, cm.role AS my_role, cm.is_muted, cm.last_read_id FROM community_conversations v JOIN community_conversation_members cm ON cm.conversation_id = v.id AND cm.user_id = ? AND cm.left_at IS NULL
    WHERE v.kind <> 'direct' OR v.last_message_at IS NOT NULL ORDER BY COALESCE(v.last_message_at, v.created_at) DESC, v.id DESC LIMIT 200`).all(a.id);
  let out = rows.map(v => describe(a, v));
  if (q.kind === 'groups') out = out.filter(v => v.kind !== 'direct');
  const words = String(q.q || '').trim().toLowerCase();
  const lounge = db.prepare("SELECT v.id, (SELECT COUNT(*) FROM community_conversation_members cm WHERE cm.conversation_id = v.id AND cm.left_at IS NULL) AS members FROM community_conversations v WHERE v.kind = 'community' ORDER BY v.id LIMIT 1").get();
  const extra = { lounge: lounge ? { ...lounge, joined: rows.some(v => v.id === lounge.id) } : null, emoji: EMOJI };
  if (words.length < 2) return { conversations: words ? out.filter(v => v.title.toLowerCase().includes(words)) : out, ...extra };
  // Names first, then words inside the messages of one's own conversations.
  const found = db.prepare(`${MSG} JOIN community_conversation_members cm ON cm.conversation_id = g.conversation_id AND cm.user_id = @me AND cm.left_at IS NULL
    WHERE g.deleted_at IS NULL AND g.sender_id IS NOT NULL AND g.body LIKE @q ESCAPE '\\' AND ${C.notBlocked('g.sender_id')} ORDER BY g.id DESC LIMIT 30`).all({ me: a.id, q: C.like(words) });
  const title = new Map(out.map(v => [v.id, v.title]));
  return { conversations: out.filter(v => v.title.toLowerCase().includes(words)), matches: shape(a.id, found).filter(m => title.has(m.conversation_id)).map(m => ({ id: m.id, conversation_id: m.conversation_id, title: title.get(m.conversation_id), name: m.sender.name, body: m.body, created_at: m.created_at })), ...extra };
}
/** Unread conversations, for the number in the menu. Muted ones do not count. */
const unread = (userId) => db.prepare(`SELECT COUNT(*) FROM community_conversation_members cm WHERE cm.user_id = @me AND cm.left_at IS NULL AND cm.is_muted = 0
  AND EXISTS (SELECT 1 FROM community_messages g WHERE g.conversation_id = cm.conversation_id AND g.id > cm.last_read_id AND g.sender_id <> @me AND g.deleted_at IS NULL AND ${C.notBlocked('g.sender_id')})`).pluck().get({ me: userId });

/* ------------------------------------------------- opening and groups */
/** May `a` start a private conversation with this student? Throws the reason why not. */
function mayWrite(a, userId) {
  if (userId === a.id) throw C.refuse(400, 'Choose somebody else.');
  if (!C.activeMember(userId) || C.blocked(a.id, userId)) throw C.refuse(404, 'This student cannot be reached in the community.');
  const allow = C.member(userId).allow_messages;
  if (allow === 'nobody' || (allow === 'connections' && !C.connected(a.id, userId))) throw C.refuse(403, allow === 'nobody' ? 'This student does not take private messages.' : 'This student takes messages only from connections. Send a connection request first.');
}
function direct(a, userId) {
  const key = [a.id, userId].sort((x, y) => x - y).join(':');
  const old = db.prepare('SELECT id FROM community_conversations WHERE direct_key = ?').pluck().get(key);
  if (!old || !db.prepare('SELECT 1 FROM community_messages WHERE conversation_id = ? AND sender_id = ?').get(old, userId)) mayWrite(a, userId);   // someone who wrote to you can be answered
  if (old) return old;
  return db.transaction(() => {
    const id = db.prepare("INSERT INTO community_conversations (kind, direct_key, created_by) VALUES ('direct', ?, ?)").run(key, a.id).lastInsertRowid;
    [a.id, userId].forEach(u => add.run({ v: id, u, role: 'member' }));
    return id;
  })();
}
function pickPeople(a, ids) {
  if (!Array.isArray(ids)) throw C.refuse(400, 'Choose the people from the list.');
  const people = [...new Set(ids.map(C.toId))].filter(u => u && u !== a.id);
  for (const u of people) {
    try { mayWrite(a, u); } catch (e) { const p = C.activeMember(u) && !C.blocked(a.id, u) ? C.personById(u) : null; throw C.refuse(e.status, p ? `${p.name} cannot be added. ${e.message}` : 'One of the people cannot be added.'); }
  }
  return people;
}
function createGroup(a, b) {
  const title = C.text(b.title, 'Group name', 60, { required: true, min: 3 }).replace(/\s+/g, ' ');
  const people = pickPeople(a, b.members || []);
  if (!people.length) throw C.refuse(400, 'Choose at least one person.');
  if (people.length >= GROUP_MAX) throw C.refuse(400, `A group can have up to ${GROUP_MAX} people.`);
  if (db.prepare("SELECT COUNT(*) FROM community_conversation_members cm JOIN community_conversations v ON v.id = cm.conversation_id WHERE cm.user_id = ? AND cm.role = 'owner' AND cm.left_at IS NULL AND v.kind = 'group'").pluck().get(a.id) >= 20) throw C.refuse(409, 'You already run 20 groups. Leave one first.');
  const id = db.transaction(() => {
    const v = db.prepare("INSERT INTO community_conversations (kind, title, created_by) VALUES ('group', ?, ?)").run(title, a.id).lastInsertRowid;
    add.run({ v, u: a.id, role: 'owner' });
    people.forEach(u => add.run({ v, u, role: 'member' }));
    return v;
  })();
  systemLine(id, `${a.user.name} created the group`);
  people.forEach(u => notice(u, 'group', { title: `${a.user.name} added you to ${title}`, body: '', link: link(id), from: a.id }));
  return id;
}
function groupOwned(a, id) {
  const v = mine(a, id);
  if (v.kind !== 'group') throw C.refuse(409, v.kind === 'project' ? 'The team of this chat follows the project. Change it on the project page.' : 'This conversation cannot be changed.');
  if (v.my_role !== 'owner') throw C.refuse(403, 'Only the group owner can do this.');
  return v;
}
function rename(a, id, title) {
  groupOwned(a, id);
  const name = C.text(title, 'Group name', 60, { required: true, min: 3 }).replace(/\s+/g, ' ');
  db.prepare('UPDATE community_conversations SET title = ? WHERE id = ?').run(name, id);
  systemLine(id, `${a.user.name} renamed the group to ${name}`);
}
function addPeople(a, id, ids) {
  const v = groupOwned(a, id);
  const people = pickPeople(a, ids).filter(u => !mineRow.get(u, id));
  if (memberIds(id).length + people.length > GROUP_MAX) throw C.refuse(400, `A group can have up to ${GROUP_MAX} people.`);
  if (!people.length) return;
  db.transaction(() => people.forEach(u => add.run({ v: id, u, role: 'member' })))();
  systemLine(id, `${a.user.name} added ${people.map(u => C.personById(u).name).join(', ')}`);
  people.forEach(u => notice(u, 'group', { title: `${a.user.name} added you to ${v.title}`, body: '', link: link(id), from: a.id }));
}
function removePerson(a, id, userId) {
  groupOwned(a, id);
  if (userId === a.id) throw C.refuse(400, 'To go yourself, leave the group.');
  if (!drop.run(id, userId).changes) throw C.refuse(404, 'That student is not in the group.');
  toUsers([userId], 'conversation:gone', { id });
  systemLine(id, `${C.personById(userId).name} was removed`);
}
function leave(a, id) {
  const v = mine(a, id);
  if (v.kind === 'direct') throw C.refuse(409, 'A private conversation cannot be left. You can mute it, or block the student.');
  if (v.kind === 'project') throw C.refuse(409, 'Leave the project team to leave this chat.');
  db.transaction(() => {
    drop.run(id, a.id);
    // The person who has been there longest takes over.
    if (v.my_role === 'owner') db.prepare("UPDATE community_conversation_members SET role = 'owner' WHERE conversation_id = @id AND user_id = (SELECT user_id FROM community_conversation_members WHERE conversation_id = @id AND left_at IS NULL ORDER BY joined_at, user_id LIMIT 1)").run({ id });
  })();
  if (v.kind === 'group' && memberIds(id).length) systemLine(id, `${a.user.name} left the group`);
}
/** The community chat: open to every member, joined by choice. */
function joinLounge(a) {
  const id = db.prepare("SELECT id FROM community_conversations WHERE kind = 'community' ORDER BY id LIMIT 1").pluck().get();
  if (!id) throw C.refuse(404, 'There is no community chat.');
  add.run({ v: id, u: a.id, role: 'member' });
  return id;
}
/** Makes a project's chat match its team. The chat starts when the second person joins. */
function syncProject(projectId, line) {
  const team = db.prepare('SELECT user_id, role FROM community_project_members WHERE project_id = ? AND left_at IS NULL').all(projectId);
  let id = db.prepare('SELECT id FROM community_conversations WHERE project_id = ?').pluck().get(projectId);
  if (!id && team.length < 2) return;
  const gone = db.transaction(() => {
    if (!id) id = db.prepare("INSERT INTO community_conversations (kind, title, project_id, created_by) SELECT 'project', title, id, owner_id FROM community_projects WHERE id = ?").run(projectId).lastInsertRowid;
    team.forEach(t => { add.run({ v: id, u: t.user_id, role: t.role }); db.prepare('UPDATE community_conversation_members SET role = ? WHERE conversation_id = ? AND user_id = ?').run(t.role, id, t.user_id); });
    const extra = memberIds(id).filter(u => !team.some(t => t.user_id === u));
    extra.forEach(u => drop.run(id, u));
    return extra;
  })();
  toUsers(gone, 'conversation:gone', { id });
  if (line) systemLine(id, line);
}
function setMuted(a, id, on) { mine(a, id); db.prepare('UPDATE community_conversation_members SET is_muted = ? WHERE conversation_id = ? AND user_id = ?').run(on ? 1 : 0, id, a.id); }

/* ------------------------------------------------------------ writing */
function send(a, id, b) {
  const v = mine(a, id);
  if (v.kind === 'direct') {
    const other = otherOf(v, a.id);
    if (!C.activeMember(other)) throw C.refuse(409, 'This student is not in the community any more.');
    if (C.blocked(a.id, other)) throw C.refuse(403, 'You cannot write to this student.');
  }
  const client = b.client_id === undefined ? null : String(b.client_id).slice(0, 60);
  if (client) {
    const same = db.prepare(`${MSG} WHERE g.sender_id = ? AND g.client_id = ?`).get(a.id, client);
    if (same) return shape(a.id, [same])[0];       // sent again after a dropped connection
  }
  const body = C.text(b.body, 'Message', 4000);
  const files = Array.isArray(b.files) ? b.files : [];
  if (!body && !files.length) throw C.refuse(400, 'Write a message or add a file.');
  const reply = b.reply_to ? C.toId(b.reply_to) : null;
  if (reply && !db.prepare('SELECT 1 FROM community_messages WHERE id = ? AND conversation_id = ? AND deleted_at IS NULL').get(reply, id)) throw C.refuse(400, 'The message you are answering is gone.');
  const made = db.transaction(() => {
    const m = db.prepare('INSERT INTO community_messages (conversation_id, sender_id, body, reply_to_id, client_id) VALUES (?, ?, ?, ?, ?)').run(id, a.id, body, reply, client).lastInsertRowid;
    F.attach('message_id', m, a.id, files);
    db.prepare("UPDATE community_conversations SET last_message_at = datetime('now') WHERE id = ?").run(id);
    db.prepare('UPDATE community_conversation_members SET last_read_id = ? WHERE conversation_id = ? AND user_id = ?').run(m, id, a.id);
    return m;
  })();
  const row = raw(made);
  const to = reachable(id, a.id);
  toUsers(to, 'message', { message: { ...shape(null, [row])[0], client_id: client }, from: a.id });
  if (v.kind !== 'community') {
    const quiet = new Set(db.prepare('SELECT user_id FROM community_conversation_members WHERE conversation_id = ? AND is_muted = 1').pluck().all(id));
    for (const u of to) {
      if (u === a.id || quiet.has(u) || isReading(u, id)) continue;
      notice(u, v.kind === 'direct' ? 'message' : 'group', { title: v.kind === 'direct' ? `New message from ${a.user.name}` : `New messages in ${v.title}`, body: v.kind === 'direct' ? body || 'Sent a file' : `${a.user.name}: ${body || 'sent a file'}`, link: link(id), from: a.id, fold: true });
    }
  }
  return shape(a.id, [row])[0];
}
function own(a, messageId) {
  const g = raw(messageId);
  if (!g) throw C.refuse(404, 'That message does not exist.');
  mine(a, g.conversation_id);
  if (g.deleted_at) throw C.refuse(409, 'That message was deleted.');
  return g;
}
function react(a, messageId, emoji) {
  const g = own(a, messageId);
  if (!g.sender_id) throw C.refuse(400, 'You cannot react to this line.');
  C.oneOf(emoji, EMOJI, 'Choose a reaction from the list.');
  if (!db.prepare('DELETE FROM community_reactions WHERE message_id = ? AND user_id = ? AND emoji = ?').run(messageId, a.id, emoji).changes) db.prepare('INSERT INTO community_reactions (message_id, user_id, emoji) VALUES (?, ?, ?)').run(messageId, a.id, emoji);
  const { reactions } = shape(null, [g])[0];
  toUsers(reachable(g.conversation_id, a.id), 'message:reactions', { id: g.id, conversation_id: g.conversation_id, reactions });
  return reactions;
}
function removeMessage(a, messageId) {
  const g = own(a, messageId);
  if (g.sender_id !== a.id) throw C.refuse(403, 'You can only delete your own messages.');
  db.transaction(() => {
    F.discard('message_id', messageId);
    db.prepare('DELETE FROM community_reactions WHERE message_id = ?').run(messageId);
    db.prepare("UPDATE community_messages SET deleted_at = datetime('now'), body = '' WHERE id = ?").run(messageId);
  })();
  toUsers(memberIds(g.conversation_id), 'message:deleted', { id: g.id, conversation_id: g.conversation_id });
}
/** Read up to a message. Read marks only ever move forward. */
function read(a, id, upto) {
  const v = mine(a, id);
  const last = db.prepare('SELECT COALESCE(MAX(id), 0) FROM community_messages WHERE conversation_id = ? AND id <= ?').pluck().get(id, C.toId(upto) || 1e12);
  seen(a.id, ['message', 'group'], link(id));
  if (last <= v.last_read_id) return last;
  db.prepare('UPDATE community_conversation_members SET last_read_id = ? WHERE conversation_id = ? AND user_id = ?').run(last, id, a.id);
  toUsers(v.kind === 'community' ? [a.id] : memberIds(id), 'read', { conversation_id: id, user_id: a.id, last_read_id: last });
  return last;
}
function typing(a, id, on) {
  const v = mine(a, id);
  if (v.kind === 'direct' && C.blocked(a.id, otherOf(v, a.id))) return;
  toUsers(reachable(id, a.id).filter(u => u !== a.id), 'typing', { conversation_id: id, user_id: a.id, name: a.user.name, on: !!on });
}
const open = (a, id) => describe(a, mine(a, id), { full: true });

module.exports = {
  EMOJI, open, list, messages, unread, direct, createGroup, rename, addPeople, removePerson, leave, joinLounge, syncProject, setMuted, send, react, removeMessage, read, typing, mine, raw, memberIds, onlineFor, link
};
