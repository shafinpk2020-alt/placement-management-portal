'use strict';
/** MESKC CONNECT: finding people, topics, projects and events; profiles and connections. */
const db = require('../../db');
const C = require('./core');
const P = require('./posts');
const J = require('./projects');
const R = require('./reputation');
const Chat = require('./chat');
const { notice, seen } = require('./notices');
const { onlineIds, toUsers } = require('./hub');
const { canonicalSkill, skillFamilyMatch } = require('../recommender');
const E = require('../events');

const PAGE = 24;
const profileLink = (id) => `#/connect/people/${id}`;
const split = (v) => String(v || '').split(/[,;\n]+/).map(x => x.trim()).filter(x => x.length > 1);
const FROM = 'FROM community_members m JOIN users u ON u.id = m.user_id JOIN students s ON s.user_id = u.id';

/** How two students stand to each other: none, connected, sent, received or me. */
function relation(me, id) {
  if (me === id) return 'me';
  const c = C.connection(me, id);
  return !c ? 'none' : c.status === 'accepted' ? 'connected' : c.requested_by === me ? 'sent' : 'received';
}
const card = (a, r) => ({ ...C.person(r), headline: r.headline || '', skills: split(r.skills).slice(0, 8), relation: a.member ? relation(a.id, r.person_id) : 'staff', online: Chat.onlineFor(r.person_id) });

/* ------------------------------------------------------------- people */
function people(a, q = {}) {
  const where = [C.ACTIVE, C.notBlocked('u.id')];
  const args = { me: a.id };
  const view = q.view || 'all';
  const link = (extra) => `EXISTS (SELECT 1 FROM community_connections k WHERE ((k.low_id = @me AND k.high_id = u.id) OR (k.high_id = @me AND k.low_id = u.id)) AND ${extra})`;
  if (view === 'connections') where.push(link("k.status = 'accepted'"));
  else if (view === 'requests') { where.push(link("k.status = 'pending' AND k.requested_by <> @me")); seen(a.id, ['connection'], '#/connect/people?view=requests'); }
  else if (view === 'online') { const ids = onlineIds(); where.push(`m.show_online = 1 AND u.id IN (${ids.length ? ids.map(Number).join(',') : '0'})`); }
  else if (view === 'blocked') { where.length = 0; where.push('EXISTS (SELECT 1 FROM community_blocks b WHERE b.blocker_id = @me AND b.blocked_id = u.id)'); }
  else if (view !== 'all') throw C.refuse(400, 'That list does not exist.');
  if (view !== 'requests' && view !== 'connections') where.push('u.id <> @me');
  if (q.department) { where.push('s.department = @department'); args.department = String(q.department); }
  String(q.q || '').trim().split(/\s+/).filter(Boolean).slice(0, 5).forEach((w, i) => {
    args[`w${i}`] = C.like(w);
    where.push(`(u.name LIKE @w${i} ESCAPE '\\' OR s.skills LIKE @w${i} ESCAPE '\\' OR s.interests LIKE @w${i} ESCAPE '\\' OR s.department LIKE @w${i} ESCAPE '\\' OR m.headline LIKE @w${i} ESCAPE '\\')`);
  });
  const page = Math.max(1, Math.min(500, C.toId(q.page) || 1));
  const cond = where.join(' AND ');
  const total = db.prepare(`SELECT COUNT(*) ${FROM} WHERE ${cond}`).pluck().get(args);
  const rows = db.prepare(`SELECT ${C.PERSON}, m.headline, s.skills ${FROM} WHERE ${cond} ORDER BY u.name COLLATE NOCASE LIMIT ${PAGE} OFFSET @skip`).all({ ...args, skip: (page - 1) * PAGE });
  const requests = a.member ? db.prepare("SELECT COUNT(*) FROM community_connections WHERE status = 'pending' AND requested_by <> @me AND @me IN (low_id, high_id)").pluck().get({ me: a.id }) : 0;
  return { people: rows.map(r => card(a, r)), total, next: total > page * PAGE ? page + 1 : null, requests };
}

/** Names for @mentions and for choosing people to write to. */
function lookup(a, q) {
  const words = String(q || '').trim().replace(/^@/, '');
  const rows = db.prepare(`SELECT ${C.PERSON} ${FROM} WHERE ${C.ACTIVE} AND u.id <> @me AND ${C.notBlocked('u.id')} AND (u.name LIKE @start ESCAPE '\\' OR u.name LIKE @word ESCAPE '\\')
    ORDER BY EXISTS (SELECT 1 FROM community_connections k WHERE k.status = 'accepted' AND ((k.low_id = @me AND k.high_id = u.id) OR (k.high_id = @me AND k.low_id = u.id))) DESC, u.name COLLATE NOCASE LIMIT 8`)
    .all({ me: a.id, start: C.like(words).slice(1), word: `% ${C.like(words).slice(1)}` });
  return rows.map(C.person);
}

/** Students with shared skills, interests, department or connections. Fixed rules, no AI; each says why. */
function suggestions(a, limit = 5) {
  if (!a.member) return [];
  const me = P.interestsOf(a.id);
  const mine = me.skills.map(canonicalSkill);
  const friends = new Set(C.connectionIds(a.id));
  const rows = db.prepare(`SELECT ${C.PERSON}, m.headline, s.skills, s.interests,
      (SELECT COUNT(*) FROM community_connections k WHERE k.status = 'accepted' AND u.id IN (k.low_id, k.high_id) AND CASE WHEN k.low_id = u.id THEN k.high_id ELSE k.low_id END IN (${friends.size ? [...friends].map(Number).join(',') : '0'})) AS common
    ${FROM} WHERE ${C.ACTIVE} AND u.id <> @me AND ${C.notBlocked('u.id')} AND NOT EXISTS (SELECT 1 FROM community_connections k WHERE k.low_id = min(u.id, @me) AND k.high_id = max(u.id, @me))
    ORDER BY m.last_seen_at DESC LIMIT 400`).all({ me: a.id });
  return rows.map(r => {
    const skills = split(r.skills).filter(s => mine.some(k => skillFamilyMatch(k, canonicalSkill(s)) >= 0.85)).slice(0, 3);
    const liked = split(r.interests).filter(i => me.interests.some(x => x.toLowerCase() === i.toLowerCase())).slice(0, 2);
    const same = me.department && r.person_department === me.department;
    const why = r.common ? `${r.common} shared connection${r.common > 1 ? 's' : ''}` : skills.length ? `Also knows ${skills.join(', ')}` : liked.length ? `Also likes ${liked.join(', ')}` : same ? 'Same department' : '';
    return { r, why, score: r.common * 3 + skills.length * 2 + liked.length * 2 + (same ? 1 : 0) };
  }).filter(x => x.score).sort((x, y) => y.score - x.score || x.r.person_name.localeCompare(y.r.person_name)).slice(0, limit).map(x => ({ ...card(a, x.r), why: x.why }));
}

/* -------------------------------------------------------- connections */
function connect(a, id) {
  if (id === a.id) throw C.refuse(400, 'Choose somebody else.');
  if (!C.activeMember(id) || C.blocked(a.id, id)) throw C.refuse(404, 'This student cannot be reached in the community.');
  const pair = { low: Math.min(a.id, id), high: Math.max(a.id, id) };
  const now = C.connection(a.id, id);
  if (now?.status === 'accepted') return 'connected';
  if (now && now.requested_by === a.id) return 'sent';
  if (now) {       // they had asked first: this is a yes
    db.prepare("UPDATE community_connections SET status = 'accepted', accepted_at = datetime('now') WHERE low_id = @low AND high_id = @high").run(pair);
    notice(id, 'connection', { title: `${a.user.name} accepted your connection request`, link: profileLink(a.id), from: a.id });
    return 'connected';
  }
  if (db.prepare("SELECT COUNT(*) FROM community_connections WHERE requested_by = ? AND status = 'pending'").pluck().get(a.id) >= 50) throw C.refuse(409, 'You have 50 requests waiting for an answer. Withdraw some first.');
  db.prepare('INSERT INTO community_connections (low_id, high_id, requested_by) VALUES (@low, @high, @by)').run({ ...pair, by: a.id });
  notice(id, 'connection', { title: `${a.user.name} wants to connect`, body: 'Open your requests to answer.', link: '#/connect/people?view=requests', from: a.id });
  return 'sent';
}
/** Declines a request, takes one's own back, or ends a connection. The other person is not told. */
function disconnectFrom(a, id) {
  db.prepare('DELETE FROM community_connections WHERE low_id = ? AND high_id = ?').run(Math.min(a.id, id), Math.max(a.id, id));
  return 'none';
}
function block(a, id) {
  if (id === a.id) throw C.refuse(400, 'You cannot block yourself.');
  const p = C.personById(id);
  if (!p || p.role !== 'student') throw C.refuse(400, 'You can only block other students. If a member of staff treats you unfairly, use the Help Desk.');
  db.transaction(() => {
    db.prepare('INSERT OR IGNORE INTO community_blocks (blocker_id, blocked_id) VALUES (?, ?)').run(a.id, id);
    disconnectFrom(a, id);
  })();
  toUsers([a.id], 'blocks', {});
}
const unblock = (a, id) => db.prepare('DELETE FROM community_blocks WHERE blocker_id = ? AND blocked_id = ?').run(a.id, id);

/* ------------------------------------------------------------ profile */
/** The professional profile. It never shows marks, roll number, email, phone, resume or placement details. */
function profile(a, id) {
  const r = db.prepare(`SELECT ${C.PERSON}, m.*, s.skills, s.interests, s.programme, s.about, s.github, s.linkedin, s.target_role, s.certifications FROM community_members m JOIN users u ON u.id = m.user_id JOIN students s ON s.user_id = u.id WHERE u.id = ? AND u.status = 'active'`).get(id);
  const own = id === a.id;
  const iBlocked = !!db.prepare('SELECT 1 FROM community_blocks WHERE blocker_id = ? AND blocked_id = ?').get(a.id, id);
  if (!r || (!own && !a.staff && (!C.activeMember(id) || (C.blocked(a.id, id) && !iBlocked)))) throw C.refuse(404, 'That student is not in the community.');
  if (iBlocked) return { ...C.person(r), blocked: true };
  const links = own || a.staff || r.show_links;
  const verified = db.prepare(`SELECT id, title, category, completion_date, github_url, live_demo_url FROM student_projects WHERE student_id = ? AND verification_status = 'Approved' ORDER BY is_featured DESC, completion_date DESC LIMIT 12`).all(id);
  const certificates = [
    ...db.prepare("SELECT course_title AS title, issue_date AS date, certificate_code AS code FROM certificates WHERE student_id = ? AND status = 'issued' AND is_demo = 0").all(id).map(c => ({ ...c, kind: 'Skill Academy certificate', link: `#/verify/${c.code}` })),
    ...db.prepare("SELECT event_title AS title, issue_date AS date, certificate_code AS code FROM event_certificates WHERE student_id = ? AND status = 'issued'").all(id).map(c => ({ ...c, kind: 'Event certificate', link: `#/verify/${c.code}` }))
  ].sort((x, y) => String(y.date).localeCompare(String(x.date)));
  const n = (sql) => db.prepare(sql).pluck().get(id);
  return {
    ...C.person(r), headline: r.headline, joined_at: r.joined_at, programme: r.programme || '', about: r.about || '', target_role: r.target_role || '', skills: split(r.skills), interests: split(r.interests),
    github: links ? r.github || '' : '', linkedin: links ? r.linkedin || '' : '', links_hidden: !r.show_links && (own || a.staff), online: Chat.onlineFor(id), relation: a.member ? relation(a.id, id) : 'staff',
    can_message: a.member && !own && (r.allow_messages === 'everyone' || (r.allow_messages === 'connections' && C.connected(a.id, id))), messages_from: r.allow_messages,
    points: R.total(id), show_ranking: !!r.show_ranking, contributions: own || r.show_ranking ? R.history(id, 12) : [],
    counts: {
      posts: n("SELECT COUNT(*) FROM community_posts WHERE author_id = ? AND status = 'visible'"), comments: n("SELECT COUNT(*) FROM community_comments WHERE author_id = ? AND status = 'visible'"),
      helpful: n("SELECT COUNT(*) FROM community_comments WHERE author_id = ? AND is_helpful = 1 AND status = 'visible'"), connections: C.connectionIds(id).length
    },
    projects: J.historyOf(a, id), verified_projects: verified, certificates, claimed_certifications: split(r.certifications),
    achievements: P.hydrate(a, db.prepare(`${P.SELECT} WHERE p.author_id = @id AND p.status = 'visible' AND p.category = 'Achievements' AND ch.is_active = 1 ORDER BY p.id DESC LIMIT 4`).all({ me: a.id, id })),
    suspended: a.staff && r.suspended_at ? { reason: r.suspended_reason, until: r.suspended_until } : undefined
  };
}

/* ----------------------------------------------------------- the sides */
const trendingTags = (a, limit = 8) => db.prepare(`
  SELECT t.tag, COUNT(DISTINCT p.id) AS posts, COUNT(DISTINCT p.author_id) AS people FROM community_post_tags t JOIN community_posts p ON p.id = t.post_id JOIN community_channels ch ON ch.id = p.channel_id
  WHERE p.status = 'visible' AND ch.is_active = 1 AND p.created_at > datetime('now', '-30 days') AND ${C.notBlocked('p.author_id')}
  GROUP BY t.tag ORDER BY people DESC, posts DESC, t.tag LIMIT @limit`).all({ me: a.id, limit });

/** Posts people commented on in the last week. */
const activeDiscussions = (a, limit = 5) => db.prepare(`
  SELECT p.id, p.title, substr(p.body, 1, 120) AS body, ch.name AS channel, COUNT(c.id) AS recent, MAX(c.created_at) AS last_at,
    (SELECT COUNT(*) FROM community_comments x WHERE x.post_id = p.id AND x.status = 'visible') AS comments
  FROM community_comments c JOIN community_posts p ON p.id = c.post_id JOIN community_channels ch ON ch.id = p.channel_id
  WHERE c.status = 'visible' AND c.created_at > datetime('now', '-7 days') AND p.status = 'visible' AND ch.is_active = 1 AND ${C.notBlocked('p.author_id')}
  GROUP BY p.id ORDER BY last_at DESC LIMIT @limit`).all({ me: a.id, limit });

/** Hackathons, coding competitions and events: the portal's own, nothing kept twice. */
function upcoming(limit = 5) {
  const now = E.local();
  const events = db.prepare(`SELECT e.id, e.title, e.starts_at, e.mode, c.name AS kind, c.icon FROM events e JOIN event_categories c ON c.id = e.category_id WHERE e.status = 'published' AND e.starts_at > ? ORDER BY e.starts_at LIMIT ?`).all(now, limit)
    .map(e => ({ ...e, link: `#/events/${e.id}`, live: false }));
  const contests = db.prepare("SELECT id, title, start_at AS starts_at, end_at, status FROM coding_competitions WHERE is_active = 1 AND status IN ('upcoming','live') ORDER BY start_at LIMIT ?").all(limit)
    .map(c => ({ id: c.id, title: c.title, starts_at: c.starts_at.replace(' ', 'T').slice(0, 16), ends_at: c.end_at.replace(' ', 'T').slice(0, 16), kind: 'Coding competition', icon: 'trophy', live: c.status === 'live', link: `#/coding/competitions/${c.id}` }));
  return [...events, ...contests].sort((x, y) => y.live - x.live || x.starts_at.localeCompare(y.starts_at)).slice(0, limit);
}
function online(a, limit = 12) {
  const ids = onlineIds().filter(id => id !== a.id);
  if (!ids.length) return { count: 0, people: [] };
  const rows = db.prepare(`SELECT ${C.PERSON} ${FROM} WHERE ${C.ACTIVE} AND m.show_online = 1 AND u.id IN (${ids.map(Number).join(',')}) AND ${C.notBlocked('u.id')} ORDER BY u.name COLLATE NOCASE`).all({ me: a.id });
  return { count: rows.length, people: rows.slice(0, limit).map(C.person) };
}
const channels = (a) => db.prepare(`
  SELECT ch.id, ch.slug, ch.name, ch.category, ch.icon, ch.description, ch.post_policy, ch.is_active, ch.sort_order,
    (SELECT COUNT(*) FROM community_posts p WHERE p.channel_id = ch.id AND p.status = 'visible') AS posts, (SELECT COUNT(*) FROM community_memberships f WHERE f.channel_id = ch.id) AS followers,
    (SELECT MAX(p.created_at) FROM community_posts p WHERE p.channel_id = ch.id AND p.status = 'visible') AS last_post_at,
    EXISTS (SELECT 1 FROM community_memberships f WHERE f.channel_id = ch.id AND f.user_id = @me) AS following
  FROM community_channels ch WHERE ch.is_active = 1 OR @mod = 1 ORDER BY ch.is_active DESC, ch.sort_order, ch.id`).all({ me: a.id, mod: a.moderator ? 1 : 0 })
  .map(c => ({ ...c, is_active: !!c.is_active, following: !!c.following, can_post: c.is_active && (c.post_policy === 'everyone' || a.moderator) }));
function follow(a, slug, on) {
  const id = db.prepare('SELECT id FROM community_channels WHERE slug = ? AND is_active = 1').pluck().get(slug);
  if (!id) throw C.refuse(404, 'That channel does not exist.');
  if (on) db.prepare('INSERT OR IGNORE INTO community_memberships (channel_id, user_id) VALUES (?, ?)').run(id, a.id);
  else db.prepare('DELETE FROM community_memberships WHERE channel_id = ? AND user_id = ?').run(id, a.id);
}

function home(a) {
  return {
    tags: trendingTags(a), active: activeDiscussions(a), upcoming: upcoming(), online: online(a), suggestions: suggestions(a, 4),
    projects: J.list(a, { view: 'joinable', sort: 'popular' }).projects.slice(0, 3), leaders: R.leaderboard(a.id, 'month', 3),
    members: db.prepare(`SELECT COUNT(*) FROM community_members m JOIN users u ON u.id = m.user_id WHERE ${C.ACTIVE}`).pluck().get()
  };
}
function search(a, q) {
  const words = String(q || '').trim();
  if (words.length < 2) throw C.refuse(400, 'Type at least two letters.');
  const tag = P.tagOf(words);
  return {
    posts: P.feed(a, { q: words }).posts.slice(0, 6), projects: J.list(a, { view: 'all', q: words }).projects.slice(0, 6), people: people(a, { q: words }).people.slice(0, 8),
    channels: channels(a).filter(c => c.is_active && `${c.name} ${c.description}`.toLowerCase().includes(words.toLowerCase())),
    tags: tag ? db.prepare(`SELECT t.tag, COUNT(*) AS posts FROM community_post_tags t JOIN community_posts p ON p.id = t.post_id WHERE p.status = 'visible' AND t.tag LIKE ? ESCAPE '\\' GROUP BY t.tag ORDER BY posts DESC LIMIT 8`).all(C.like(tag)) : []
  };
}

module.exports = { people, lookup, suggestions, connect, disconnectFrom, block, unblock, profile, home, search, channels, follow, upcoming, online, trendingTags };
