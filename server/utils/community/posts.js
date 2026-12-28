'use strict';
/** MESKC CONNECT feed: posts, polls, comments, likes, saves and shares. */
const db = require('../../db');
const C = require('./core');
const F = require('./files');
const R = require('./reputation');
const { notice, seen, announce, cut } = require('./notices');
const { onlineIds, toUsers } = require('./hub');
const { canonicalSkill, hasWords } = require('../recommender');

const PAGE = 10;
const COMMENTS = 20;
const LIMITS = { title: 140, body: 6000, comment: 3000, tags: 8, mentions: 10 };
const link = (id) => `#/connect/posts/${id}`;

/* ------------------------------------------------------------- reading */
const SELECT = `
  SELECT p.*, ch.slug AS channel_slug, ch.name AS channel_name, ch.icon AS channel_icon, ch.is_active AS channel_active, ${C.PERSON},
    (SELECT COUNT(*) FROM community_likes l WHERE l.post_id = p.id) AS likes,
    (SELECT COUNT(*) FROM community_comments c WHERE c.post_id = p.id AND c.status = 'visible') AS comments,
    (SELECT COUNT(*) FROM community_bookmarks k WHERE k.post_id = p.id) AS saves,
    (SELECT COUNT(*) FROM community_posts x WHERE x.shared_post_id = p.id AND x.status = 'visible') AS shares,
    EXISTS (SELECT 1 FROM community_likes l WHERE l.post_id = p.id AND l.user_id = @me) AS liked,
    EXISTS (SELECT 1 FROM community_bookmarks k WHERE k.post_id = p.id AND k.user_id = @me) AS saved
  FROM community_posts p JOIN community_channels ch ON ch.id = p.channel_id JOIN users u ON u.id = p.author_id LEFT JOIN students s ON s.user_id = u.id`;

const group = (rows, key) => rows.reduce((m, r) => { (m.get(r[key]) || m.set(r[key], []).get(r[key])).push(r); return m; }, new Map());

/** The parts of a post that live in other tables, for a whole page at once. */
function hydrate(a, rows, { nested = false } = {}) {
  if (!rows.length) return [];
  const ids = rows.map(r => r.id);
  const q = C.marks(ids);
  const tags = group(db.prepare(`SELECT post_id, tag FROM community_post_tags WHERE post_id IN (${q}) ORDER BY rowid`).all(...ids), 'post_id');
  const names = group(db.prepare(`SELECT m.post_id, u.id, u.name FROM community_mentions m JOIN users u ON u.id = m.user_id WHERE m.post_id IN (${q})`).all(...ids), 'post_id');
  const files = F.filesOf('post_id', ids);
  const polls = new Map(db.prepare(`SELECT post_id, multiple, closes_at, datetime(closes_at) <= datetime('now') AS closed FROM community_polls WHERE post_id IN (${q})`).all(...ids).map(p => [p.post_id, p]));
  const options = polls.size ? group(db.prepare(`
    SELECT o.id, o.post_id, o.label, (SELECT COUNT(*) FROM community_poll_votes v WHERE v.option_id = o.id) AS votes,
      EXISTS (SELECT 1 FROM community_poll_votes v WHERE v.option_id = o.id AND v.user_id = ?) AS mine
    FROM community_poll_options o WHERE o.post_id IN (${C.marks([...polls.keys()])}) ORDER BY o.sort_order, o.id`).all(a.id, ...polls.keys()), 'post_id') : new Map();
  const voters = polls.size ? new Map(db.prepare(`SELECT o.post_id, COUNT(DISTINCT v.user_id) AS n FROM community_poll_votes v JOIN community_poll_options o ON o.id = v.option_id
    WHERE o.post_id IN (${C.marks([...polls.keys()])}) GROUP BY o.post_id`).all(...polls.keys()).map(r => [r.post_id, r.n])) : new Map();

  const projectIds = [...new Set(rows.map(r => r.project_id).filter(Boolean))];
  const projects = new Map(projectIds.length ? require('./projects').cards(a, projectIds).map(p => [p.id, p]) : []);
  // What a shared post was, unless it is gone or its author is out of reach.
  const sharedIds = nested ? [] : [...new Set(rows.map(r => r.shared_post_id).filter(Boolean))];
  const shared = new Map(sharedIds.length ? hydrate(a, db.prepare(`${SELECT} WHERE p.id IN (${sharedIds.map((_, i) => `@s${i}`).join(',')}) AND p.status = 'visible' AND ${C.notBlocked('p.author_id')}`)
    .all({ me: a.id, ...Object.fromEntries(sharedIds.map((v, i) => [`s${i}`, v])) }), { nested: true }).map(p => [p.id, p]) : []);

  return rows.map(r => {
    const mine = r.author_id === a.id;
    const poll = polls.get(r.id);
    const chosen = poll && options.get(r.id).some(o => o.mine);
    const open = poll && (chosen || poll.closed || mine || !a.member);     // results after voting, so they do not sway anyone
    return {
      id: r.id, title: r.title, body: r.body, category: r.category, link_url: r.link_url, created_at: r.created_at, edited_at: r.edited_at,
      channel: { slug: r.channel_slug, name: r.channel_name, icon: r.channel_icon }, author: C.person(r),
      announcement: !!r.is_announcement, pinned: !!r.is_pinned, locked: !!r.comments_locked,
      tags: (tags.get(r.id) || []).map(t => t.tag), mentions: (names.get(r.id) || []).map(({ id, name }) => ({ id, name })), files: files.get(r.id),
      likes: r.likes, comments: r.comments, saves: r.saves, shares: r.shares, liked: !!r.liked, saved: !!r.saved, mine,
      is_share: !!r.is_share, shared: r.is_share ? shared.get(r.shared_post_id) || null : undefined,
      project: r.project_id ? projects.get(r.project_id) || null : undefined,
      poll: poll ? {
        multiple: !!poll.multiple, closes_at: poll.closes_at, closed: !!poll.closed, voters: voters.get(r.id) || 0, voted: !!chosen, results: !!open,
        options: options.get(r.id).map(o => ({ id: o.id, label: o.label, mine: !!o.mine, votes: open ? o.votes : null }))
      } : undefined,
      status: r.status, removed_reason: r.status === 'removed' && (mine || a.moderator) ? r.removed_reason : undefined,
      can_edit: mine && r.status === 'visible', can_delete: mine, can_moderate: a.moderator && !mine, why: r.why
    };
  });
}

/** One post this person may see, or a 404. */
function read(a, id) {
  const r = db.prepare(`${SELECT} WHERE p.id = @id`).get({ me: a.id, id });
  if (!r || (r.status !== 'visible' && !a.moderator && r.author_id !== a.id) || (!r.channel_active && !a.moderator && r.author_id !== a.id)
    || (!a.moderator && C.blocked(a.id, r.author_id))) throw C.refuse(404, 'That post does not exist, or it has been removed.');
  return r;
}
const one = (a, id) => hydrate(a, [read(a, id)])[0];
/** The same, for doing something with it: it must be up. */
function live(a, id) {
  const r = read(a, id);
  if (r.status !== 'visible') throw C.refuse(409, 'This post has been removed.');
  return r;
}

// Every like, comment, save and share by somebody else in the last two weeks, against the post's age.
const HEAT = `((SELECT COUNT(*) FROM community_likes l WHERE l.post_id = p.id AND l.user_id <> p.author_id) + 2 * (SELECT COUNT(DISTINCT c.author_id) FROM community_comments c WHERE c.post_id = p.id AND c.status = 'visible' AND c.author_id <> p.author_id)
  + 2 * (SELECT COUNT(*) FROM community_bookmarks k WHERE k.post_id = p.id AND k.user_id <> p.author_id) + 3 * (SELECT COUNT(DISTINCT x.author_id) FROM community_posts x WHERE x.shared_post_id = p.id AND x.author_id <> p.author_id))`;
const AGE = "((julianday('now') - julianday(p.created_at)) * 24.0)";
const SORTS = {
  latest: 'p.id DESC',
  trending: `${HEAT} / pow(${AGE} + 6, 1.1) DESC, p.id DESC`,
  discussed: "(SELECT COUNT(*) FROM community_comments c WHERE c.post_id = p.id AND c.status = 'visible') DESC, p.id DESC"
};

/**
 * A page of the feed. `asof` is the newest post when the reader started, so
 * posts written since do not push the same ones onto the next page.
 */
function feed(a, q) {
  const where = ["p.status = 'visible'", 'ch.is_active = 1', C.notBlocked('p.author_id')];
  const args = { me: a.id };
  const scope = q.scope || 'all';
  if (scope === 'mine') { where.length = 0; where.push('p.author_id = @me'); }
  else if (scope === 'commented') where.push("EXISTS (SELECT 1 FROM community_comments c WHERE c.post_id = p.id AND c.author_id = @me AND c.status = 'visible')");
  else if (scope === 'saved') where.push('EXISTS (SELECT 1 FROM community_bookmarks k WHERE k.post_id = p.id AND k.user_id = @me)');
  else if (scope === 'following') where.push('p.channel_id IN (SELECT channel_id FROM community_memberships WHERE user_id = @me)');
  else if (scope === 'connections') where.push("p.author_id IN (SELECT CASE WHEN low_id = @me THEN high_id ELSE low_id END FROM community_connections WHERE status = 'accepted' AND @me IN (low_id, high_id))");
  else if (scope === 'announcements') where.push('p.is_announcement = 1');
  else if (scope === 'resources') where.push("(p.link_url <> '' OR EXISTS (SELECT 1 FROM community_files f WHERE f.post_id = p.id))");
  else if (scope !== 'all') throw C.refuse(400, 'That list does not exist.');

  if (q.channel) { where.push('ch.slug = @channel'); args.channel = String(q.channel); }
  if (q.category) { where.push('p.category = @category'); args.category = String(q.category); }
  if (q.tag) { where.push('EXISTS (SELECT 1 FROM community_post_tags t WHERE t.post_id = p.id AND t.tag = @tag)'); args.tag = tagOf(q.tag); }
  if (q.author) { where.push('p.author_id = @author'); args.author = C.toId(q.author); }
  if (q.q) { addSearch(where, args, q.q); }

  const sort = q.sort || 'latest';
  if (sort === 'recommended') return recommended(a, where, args, q);
  if (!SORTS[sort]) throw C.refuse(400, 'Sort by latest, trending or discussed.');
  if (sort === 'trending') where.push("p.created_at > datetime('now', '-30 days')");
  const asof = C.toId(q.asof) || db.prepare('SELECT COALESCE(MAX(id), 0) FROM community_posts').pluck().get();
  const page = Math.max(1, Math.min(1000, C.toId(q.page) || 1));
  // Announcements stand first in the open feed and in their channel, for as long as they are pinned.
  const pins = scope === 'all' && !q.q && !q.tag && !q.author ? 'p.is_pinned DESC, ' : '';
  const rows = db.prepare(`${SELECT} WHERE ${where.join(' AND ')} AND p.id <= @asof ORDER BY ${pins}${SORTS[sort]} LIMIT ${PAGE + 1} OFFSET @skip`).all({ ...args, asof, skip: (page - 1) * PAGE });
  return { posts: hydrate(a, rows.slice(0, PAGE)), next: rows.length > PAGE ? page + 1 : null, asof };
}

/** Every word must appear in the title, the text, a tag or the author's name. */
function addSearch(where, args, raw) {
  const words = String(raw).trim().split(/\s+/).filter(Boolean).slice(0, 6);
  words.forEach((w, i) => {
    args[`w${i}`] = C.like(w);
    args[`t${i}`] = C.like(w.replace(/^#/, '').toLowerCase());
    where.push(`(p.title LIKE @w${i} ESCAPE '\\' OR p.body LIKE @w${i} ESCAPE '\\' OR u.name LIKE @w${i} ESCAPE '\\' OR EXISTS (SELECT 1 FROM community_post_tags t WHERE t.post_id = p.id AND t.tag LIKE @t${i} ESCAPE '\\'))`);
  });
}

/** What a student knows and likes, from their own profile. */
function interestsOf(id) {
  const s = db.prepare('SELECT skills, interests, department, target_role FROM students WHERE user_id = ?').get(id) || {};
  const words = (v) => String(v || '').split(/[,;\n]+/).map(x => x.trim()).filter(x => x.length > 1);
  return { skills: words(s.skills), interests: words(s.interests), role: String(s.target_role || '').trim(), department: s.department || '' };
}

/** Fixed rules, no AI. Each suggestion says why it is there. */
function recommended(a, where, args, q) {
  const rows = db.prepare(`${SELECT} WHERE ${where.join(' AND ')} AND p.author_id <> @me AND p.created_at > datetime('now', '-60 days')
    AND NOT EXISTS (SELECT 1 FROM community_comments c WHERE c.post_id = p.id AND c.author_id = @me) ORDER BY p.id DESC LIMIT 300`).all(args);
  const me = interestsOf(a.id);
  const tags = group(rows.length ? db.prepare(`SELECT post_id, tag FROM community_post_tags WHERE post_id IN (${C.marks(rows)})`).all(...rows.map(r => r.id)) : [], 'post_id');
  const followed = new Set(db.prepare('SELECT channel_id FROM community_memberships WHERE user_id = ?').pluck().all(a.id));
  const friends = new Set(C.connectionIds(a.id));
  const scored = rows.map(r => {
    const words = `${r.title}. ${r.body}. ${(tags.get(r.id) || []).map(t => t.tag).join('. ')}`;
    const skill = me.skills.filter(s => hasWords(words, s) || (tags.get(r.id) || []).some(t => canonicalSkill(t.tag) === canonicalSkill(s))).slice(0, 2);
    const liked = [...me.interests, me.role].filter(i => i.length > 2 && hasWords(`${words}. ${r.category}`, i)).slice(0, 2);
    const reasons = [
      skill.length && `It mentions ${skill.join(' and ')}, from your skills`, liked.length && `It matches your interest in ${liked.join(' and ')}`,
      friends.has(r.author_id) && `${r.person_name} is one of your connections`, followed.has(r.channel_id) && `You follow ${r.channel_name}`
    ].filter(Boolean);
    const fresh = Math.max(0, 1 - (Date.now() - Date.parse(`${r.created_at.replace(' ', 'T')}Z`)) / (60 * 86400000));
    return { r, reasons, score: skill.length * 3 + liked.length * 3 + (friends.has(r.author_id) ? 2 : 0) + (followed.has(r.channel_id) ? 1.5 : 0) + Math.min(3, Math.log2(1 + r.likes + 2 * r.comments)) + 2 * fresh };
  }).filter(x => x.reasons.length).sort((x, y) => y.score - x.score || y.r.id - x.r.id);
  const page = Math.max(1, C.toId(q.page) || 1);
  const cutout = scored.slice((page - 1) * PAGE, page * PAGE);
  return { posts: hydrate(a, cutout.map(x => ({ ...x.r, why: x.reasons[0] }))), next: scored.length > page * PAGE ? page + 1 : null, asof: 0 };
}

/* ------------------------------------------------------------- writing */
const tagOf = (raw) => String(raw || '').replace(/^#+/, '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}_]/gu, '').slice(0, 40);
function tagsIn(body, extra) {
  const written = [...String(body).matchAll(/(?:^|[\s(])#([\p{L}\p{M}\p{N}_]{2,40})/gu)].map(m => m[1]);
  if (extra !== undefined && !Array.isArray(extra)) throw C.refuse(400, 'Hashtags must be a list.');
  const all = [...new Set([...(extra || []).map(tagOf), ...written.map(tagOf)])].filter(t => t.length > 1 && /\D/.test(t));
  if (all.length > LIMITS.tags) throw C.refuse(400, `Use up to ${LIMITS.tags} hashtags.`);
  return all;
}
const saveTags = (id, tags) => { db.prepare('DELETE FROM community_post_tags WHERE post_id = ?').run(id); tags.forEach(t => db.prepare('INSERT INTO community_post_tags (post_id, tag) VALUES (?, ?)').run(id, t)); };

/** Keeps the people who are really named in the text, and returns those who were not named before. */
function saveMentions(a, column, id, body, ids) {
  const before = new Set(db.prepare(`SELECT user_id FROM community_mentions WHERE ${column} = ?`).pluck().all(id));
  const want = [...new Set((Array.isArray(ids) ? ids : []).map(C.toId))].filter(u => u && u !== a.id).slice(0, LIMITS.mentions)
    .filter(u => { const p = C.personById(u); return p && body.includes(`@${p.name}`) && (C.activeMember(u) || p.role !== 'student') && p.role !== 'recruiter' && !C.blocked(a.id, u); });
  db.prepare(`DELETE FROM community_mentions WHERE ${column} = ?`).run(id);
  want.forEach(u => db.prepare(`INSERT INTO community_mentions (user_id, ${column}) VALUES (?, ?)`).run(u, id));
  return want.filter(u => !before.has(u));
}

/** The same words again within ten minutes is a double click or spam. */
function notRepeated(table, authorId, body, where = '', ...args) {
  if (body.length < 5) return;
  if (db.prepare(`SELECT 1 FROM ${table} WHERE author_id = ? AND body = ? AND created_at > datetime('now', '-10 minutes') ${where}`).get(authorId, body, ...args)) {
    throw C.refuse(409, 'You have just posted the same text.');
  }
}

function channelFor(a, slug) {
  const ch = db.prepare('SELECT * FROM community_channels WHERE slug = ? AND is_active = 1').get(String(slug || ''));
  if (!ch) throw C.refuse(400, 'Choose a channel from the list.');
  if (ch.post_policy === 'moderators' && !a.moderator) throw C.refuse(403, `Only moderators can post in ${ch.name}.`);
  return ch;
}

function checkPost(a, b, current) {
  const title = C.text(b.title, 'Title', LIMITS.title).replace(/\s+/g, ' ');
  const body = C.text(b.body, 'Text', LIMITS.body);
  const link_url = C.url(b.link_url, 'Link');
  const channel = current && b.channel === current.channel_slug ? { id: current.channel_id, category: current.category } : channelFor(a, b.channel);
  const category = b.category ? C.oneOf(b.category, C.CATEGORIES, 'Choose a category from the list.') : C.CATEGORIES.includes(channel.category) ? channel.category : C.CATEGORIES[0];
  return { title, body, link_url, channel, category, tags: tagsIn(`${title} ${body}`, b.tags) };
}

function checkPoll(p) {
  if (!p) return null;
  if (typeof p !== 'object' || !Array.isArray(p.options)) throw C.refuse(400, 'A poll needs a list of answers.');
  const options = p.options.map(o => C.text(o, 'Each answer', 80).replace(/\s+/g, ' ')).filter(Boolean);
  if (options.length < 2 || options.length > 6) throw C.refuse(400, 'A poll needs 2 to 6 answers.');
  if (new Set(options.map(o => o.toLowerCase())).size !== options.length) throw C.refuse(400, 'Two answers of the poll are the same.');
  const days = Number(p.days ?? 7);
  if (!Number.isInteger(days) || days < 1 || days > 30) throw C.refuse(400, 'A poll can stay open for 1 to 30 days.');
  return { options, multiple: C.flag(p.multiple), days };
}

function create(a, b) {
  if (b.announcement && !a.staff) throw C.refuse(403, 'Only the placement cell and authorised officers can post announcements.');
  const p = checkPost(a, b);
  const poll = checkPoll(b.poll);
  if (!p.body && !p.link_url && !poll && !(Array.isArray(b.files) && b.files.length)) throw C.refuse(400, 'Write something, or add a link, a file or a poll.');
  if (poll && !p.title && !p.body) throw C.refuse(400, 'Ask a question for the poll.');
  notRepeated('community_posts', a.id, p.body);

  const { id, named } = db.transaction(() => {
    const post = db.prepare('INSERT INTO community_posts (author_id, channel_id, category, title, body, link_url, is_announcement, is_pinned) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(a.id, p.channel.id, p.category, p.title, p.body, p.link_url, b.announcement ? 1 : 0, b.announcement && C.flag(b.pinned) ? 1 : 0).lastInsertRowid;
    saveTags(post, p.tags);
    F.attach('post_id', post, a.id, b.files);
    if (poll) {
      db.prepare("INSERT INTO community_polls (post_id, multiple, closes_at) VALUES (?, ?, datetime('now', ?))").run(post, poll.multiple, `+${poll.days} days`);
      poll.options.forEach((o, i) => db.prepare('INSERT INTO community_poll_options (post_id, label, sort_order) VALUES (?, ?, ?)').run(post, o, i));
    }
    return { id: post, named: saveMentions(a, 'post_id', post, p.body, b.mentions) };
  })();
  named.forEach(u => notice(u, 'mention', { title: `${a.user.name} mentioned you in a post`, body: p.title || p.body, link: link(id), from: a.id }));
  if (b.announcement) announce({ title: p.title || 'Community announcement', body: p.body, link: link(id), from: a.id });
  // Readers of the feed are offered the new post; what it says they fetch as usual.
  toUsers(onlineIds().filter(u => u !== a.id && !C.blocked(a.id, u)), 'post', { channel: b.channel });
  return id;
}

function edit(a, id, b) {
  const r = live(a, id);
  if (r.author_id !== a.id) throw C.refuse(403, 'You can only edit your own posts.');
  const p = checkPost(a, { ...b, channel: b.channel || r.channel_slug, category: b.category || r.category }, r);
  const files = b.files === undefined ? F.filesOf('post_id', [id]).get(id).length : (Array.isArray(b.files) ? b.files.length : 0);
  const extra = r.is_share || r.project_id || db.prepare('SELECT 1 FROM community_polls WHERE post_id = ?').get(id);
  if (!p.body && !p.link_url && !files && !extra) throw C.refuse(400, 'Write something, or add a link or a file.');
  const named = db.transaction(() => {
    db.prepare("UPDATE community_posts SET title = ?, body = ?, link_url = ?, channel_id = ?, category = ?, edited_at = datetime('now') WHERE id = ?").run(p.title, p.body, p.link_url, p.channel.id, p.category, id);
    saveTags(id, p.tags);
    F.attach('post_id', id, a.id, b.files);
    return saveMentions(a, 'post_id', id, p.body, b.mentions);
  })();
  named.forEach(u => notice(u, 'mention', { title: `${a.user.name} mentioned you in a post`, body: p.title || p.body, link: link(id), from: a.id }));
}

function remove(a, id) {
  const r = read(a, id);
  if (r.author_id !== a.id) throw C.refuse(403, 'You can only delete your own posts.');
  if (r.status === 'removed') throw C.refuse(409, 'A moderator removed this post. It stays on record until the placement cell deletes it.');
  db.transaction(() => {
    db.prepare("SELECT id FROM community_comments WHERE post_id = ?").pluck().all(id).forEach(c => R.revoke('comment', c));
    R.revoke('post', id);
    F.discard('post_id', id);
    db.prepare('DELETE FROM community_posts WHERE id = ?').run(id);
  })();
}

/** A post that carries another one, with a few words of one's own. */
function share(a, id, b) {
  const r = live(a, id);
  const source = r.is_share && r.shared_post_id ? live(a, r.shared_post_id) : r;     // the original, not a share of a share
  const p = checkPost(a, { title: '', body: b.body, channel: b.channel || source.channel_slug, category: source.category });
  if (db.prepare("SELECT 1 FROM community_posts WHERE author_id = ? AND shared_post_id = ? AND status = 'visible' AND created_at > datetime('now', '-1 day')").get(a.id, source.id)) throw C.refuse(409, 'You already shared this today.');
  const made = db.transaction(() => {
    const post = db.prepare('INSERT INTO community_posts (author_id, channel_id, category, body, is_share, shared_post_id) VALUES (?, ?, ?, ?, 1, ?)').run(a.id, p.channel.id, p.category, p.body, source.id).lastInsertRowid;
    saveTags(post, p.tags);
    return post;
  })();
  notice(source.author_id, 'like', { title: `${a.user.name} shared your post`, body: source.title || source.body, link: link(source.id), from: a.id });
  return made;
}

/** Sets a like or a save to on or off, so sending it twice changes nothing. */
function setLike(a, column, id, on) {
  const target = column === 'post_id' ? live(a, id) : liveComment(a, id);
  if (!on) db.prepare(`DELETE FROM community_likes WHERE user_id = ? AND ${column} = ?`).run(a.id, id);
  else if (db.prepare(`INSERT OR IGNORE INTO community_likes (user_id, ${column}) VALUES (?, ?)`).run(a.id, id).changes) {
    const others = db.prepare(`SELECT COUNT(*) FROM community_likes WHERE ${column} = ? AND user_id NOT IN (?, ?)`).pluck().get(id, a.id, target.author_id);
    const what = column === 'post_id' ? 'post' : 'comment';
    notice(target.author_id, 'like', {
      title: `${a.user.name}${others ? ` and ${others} other${others > 1 ? 's' : ''}` : ''} liked your ${what}`, body: target.title || target.body,
      link: link(target.post_id || id), from: a.id, fold: true
    });
    if (column === 'post_id') R.checkPost(id);
  }
  return db.prepare(`SELECT COUNT(*) FROM community_likes WHERE ${column} = ?`).pluck().get(id);
}
function setSaved(a, id, on) {
  if (!on) { db.prepare('DELETE FROM community_bookmarks WHERE user_id = ? AND post_id = ?').run(a.id, id); return; }
  live(a, id);
  if (db.prepare('INSERT OR IGNORE INTO community_bookmarks (user_id, post_id) VALUES (?, ?)').run(a.id, id).changes) R.checkPost(id);
}

function vote(a, id, chosen) {
  live(a, id);
  const poll = db.prepare("SELECT *, datetime(closes_at) <= datetime('now') AS closed FROM community_polls WHERE post_id = ?").get(id);
  if (!poll) throw C.refuse(404, 'This post has no poll.');
  if (poll.closed) throw C.refuse(409, 'This poll is closed.');
  if (!Array.isArray(chosen)) throw C.refuse(400, 'Choose an answer.');
  const ids = [...new Set(chosen.map(C.toId))];
  const valid = new Set(db.prepare('SELECT id FROM community_poll_options WHERE post_id = ?').pluck().all(id));
  if (ids.some(o => !valid.has(o))) throw C.refuse(400, 'Choose an answer from the poll.');
  if (!ids.length) throw C.refuse(400, 'Choose an answer.');
  if (!poll.multiple && ids.length > 1) throw C.refuse(400, 'Choose one answer.');
  db.transaction(() => {
    db.prepare('DELETE FROM community_poll_votes WHERE user_id = ? AND option_id IN (SELECT id FROM community_poll_options WHERE post_id = ?)').run(a.id, id);
    ids.forEach(o => db.prepare('INSERT INTO community_poll_votes (option_id, user_id) VALUES (?, ?)').run(o, a.id));
  })();
}

/** Opening a post counts as one view for each member. */
function opened(a, id) {
  if (a.member) db.prepare('INSERT OR IGNORE INTO community_post_views (post_id, user_id) SELECT id, @me FROM community_posts WHERE id = @id AND author_id <> @me').run({ me: a.id, id });
  seen(a.id, ['comment', 'like', 'mention', 'announcement'], link(id));
}

function engagement(a, id) {
  const r = read(a, id);
  const likers = db.prepare(`SELECT ${C.PERSON} FROM community_likes l JOIN users u ON u.id = l.user_id LEFT JOIN students s ON s.user_id = u.id WHERE l.post_id = @id AND ${C.notBlocked('u.id')} ORDER BY l.id DESC LIMIT 100`).all({ id, me: a.id }).map(C.person);
  const out = { likes: r.likes, comments: r.comments, shares: r.shares, likers };
  // How many saved or opened it is for its author and the moderators.
  if (r.author_id === a.id || a.moderator) Object.assign(out, { saves: r.saves, views: db.prepare('SELECT COUNT(*) FROM community_post_views WHERE post_id = ?').pluck().get(id) });
  return out;
}

/* ------------------------------------------------------------ comments */
const COMMENT = `SELECT c.*, ${C.PERSON}, (SELECT COUNT(*) FROM community_likes l WHERE l.comment_id = c.id) AS likes, EXISTS (SELECT 1 FROM community_likes l WHERE l.comment_id = c.id AND l.user_id = @me) AS liked
  FROM community_comments c JOIN users u ON u.id = c.author_id LEFT JOIN students s ON s.user_id = u.id`;
function shapeComments(a, rows, post) {
  if (!rows.length) return [];
  const names = group(db.prepare(`SELECT m.comment_id, u.id, u.name FROM community_mentions m JOIN users u ON u.id = m.user_id WHERE m.comment_id IN (${C.marks(rows)})`).all(...rows.map(r => r.id)), 'comment_id');
  return rows.map(r => {
    const gone = r.status !== 'visible' && !(r.status === 'removed' && (a.moderator || r.author_id === a.id));
    const hidden = !gone && !a.moderator && r.author_id !== a.id && C.blocked(a.id, r.author_id);
    const base = { id: r.id, post_id: r.post_id, parent_id: r.parent_id, created_at: r.created_at, status: r.status };
    if (gone || hidden) return { ...base, body: null, author: null, note: hidden ? 'Hidden, because one of you blocked the other.' : r.status === 'removed' ? 'Removed by a moderator.' : 'Deleted by its author.' };
    const mine = r.author_id === a.id;
    return { ...base, body: r.body, author: C.person(r), edited_at: r.edited_at, helpful: !!r.is_helpful, likes: r.likes, liked: !!r.liked, mine,
      mentions: (names.get(r.id) || []).map(({ id, name }) => ({ id, name })), removed_reason: r.status === 'removed' ? r.removed_reason : undefined,
      can_mark: post.author_id === a.id && !mine && r.status === 'visible' && r.person_role === 'student', can_moderate: a.moderator && !mine };
  });
}
/** Comments with their replies, oldest first, helpful answers on top. Replies are one level deep. */
function comments(a, postId, q = {}) {
  const post = read(a, postId);
  const page = Math.max(1, C.toId(q.page) || 1);
  // A deleted comment is kept only while there are replies under it.
  const shown = "(c.status <> 'deleted' OR EXISTS (SELECT 1 FROM community_comments r WHERE r.parent_id = c.id AND r.status <> 'deleted'))";
  const top = db.prepare(`${COMMENT} WHERE c.post_id = @p AND c.parent_id IS NULL AND ${shown} ORDER BY c.is_helpful DESC, c.id LIMIT ${COMMENTS + 1} OFFSET @skip`).all({ me: a.id, p: postId, skip: (page - 1) * COMMENTS });
  const list = shapeComments(a, top.slice(0, COMMENTS), post);
  const ids = list.map(c => c.id);
  const replies = group(ids.length ? shapeComments(a, db.prepare(`${COMMENT} WHERE c.parent_id IN (${ids.map((_, i) => `@r${i}`).join(',')}) AND c.status <> 'deleted' ORDER BY c.id`).all({ me: a.id, ...Object.fromEntries(ids.map((v, i) => [`r${i}`, v])) }), post) : [], 'parent_id');
  return { comments: list.map(c => ({ ...c, replies: replies.get(c.id) || [] })), next: top.length > COMMENTS ? page + 1 : null };
}
function liveComment(a, id) {
  const c = db.prepare('SELECT * FROM community_comments WHERE id = ?').get(id);
  if (!c || c.status !== 'visible') throw C.refuse(404, 'That comment does not exist, or it has been removed.');
  live(a, c.post_id);
  if (!a.moderator && C.blocked(a.id, c.author_id)) throw C.refuse(404, 'That comment does not exist, or it has been removed.');
  return c;
}
const oneComment = (a, id) => { const r = db.prepare(`${COMMENT} WHERE c.id = @id`).get({ me: a.id, id }); return { ...shapeComments(a, [r], read(a, r.post_id))[0], replies: [] }; };

function comment(a, postId, b) {
  const post = live(a, postId);
  if (post.comments_locked && !a.moderator) throw C.refuse(409, 'Comments on this post are closed.');
  const body = C.text(b.body, 'Comment', LIMITS.comment, { required: true });
  const to = b.parent_id ? liveComment(a, C.toId(b.parent_id)) : null;
  if (to && to.post_id !== postId) throw C.refuse(400, 'That comment belongs to another post.');
  notRepeated('community_comments', a.id, body, 'AND post_id = ?', postId);
  const { id, named } = db.transaction(() => {
    const made = db.prepare('INSERT INTO community_comments (post_id, parent_id, author_id, body) VALUES (?, ?, ?, ?)').run(postId, to ? to.parent_id || to.id : null, a.id, body).lastInsertRowid;
    return { id: made, named: saveMentions(a, 'comment_id', made, body, b.mentions) };
  })();
  // One notification each: a mention says more than a reply, a reply more than a comment.
  const told = new Set(named);
  named.forEach(u => notice(u, 'mention', { title: `${a.user.name} mentioned you in a comment`, body, link: link(postId), from: a.id }));
  if (to && !told.has(to.author_id)) { told.add(to.author_id); notice(to.author_id, 'comment', { title: `${a.user.name} replied to your comment`, body, link: link(postId), from: a.id }); }
  if (!told.has(post.author_id)) notice(post.author_id, 'comment', { title: `${a.user.name} commented on your post`, body, link: link(postId), from: a.id });
  R.checkPost(postId);
  return oneComment(a, id);
}
function editComment(a, id, b) {
  const c = liveComment(a, id);
  if (c.author_id !== a.id) throw C.refuse(403, 'You can only edit your own comments.');
  const body = C.text(b.body, 'Comment', LIMITS.comment, { required: true });
  const named = db.transaction(() => {
    db.prepare("UPDATE community_comments SET body = ?, edited_at = datetime('now') WHERE id = ?").run(body, id);
    return saveMentions(a, 'comment_id', id, body, b.mentions);
  })();
  named.forEach(u => notice(u, 'mention', { title: `${a.user.name} mentioned you in a comment`, body, link: link(c.post_id), from: a.id }));
  return oneComment(a, id);
}
function removeComment(a, id) {
  const c = liveComment(a, id);
  if (c.author_id !== a.id) throw C.refuse(403, 'You can only delete your own comments.');
  db.transaction(() => {
    db.prepare("UPDATE community_comments SET status = 'deleted', body = '', is_helpful = 0 WHERE id = ?").run(id);
    db.prepare('DELETE FROM community_mentions WHERE comment_id = ?').run(id);
    db.prepare('DELETE FROM community_likes WHERE comment_id = ?').run(id);
    R.revoke('comment', id);
  })();
}
/** The author of the post says this comment answered it. */
function setHelpful(a, id, on) {
  const c = liveComment(a, id);
  const post = live(a, c.post_id);
  if (post.author_id !== a.id) throw C.refuse(403, 'Only the author of the post can mark a helpful answer.');
  if (c.author_id === a.id) throw C.refuse(400, 'You cannot mark your own comment.');
  if (!!c.is_helpful === !!on) return oneComment(a, id);
  db.prepare('UPDATE community_comments SET is_helpful = ? WHERE id = ?').run(on ? 1 : 0, id);
  if (!on) R.revoke('comment', id, 'helpful');
  else {
    R.award(c.author_id, 'helpful', 'comment', id, a.id);
    notice(c.author_id, 'comment', { title: `${a.user.name} marked your comment as helpful`, body: c.body, link: link(c.post_id), from: a.id });
  }
  return oneComment(a, id);
}

module.exports = {
  feed, one, read, live, hydrate, SELECT, create, edit, remove, share, setLike, setSaved, vote, opened, engagement, HEAT, interestsOf, tagOf, group, link, cut,
  comments, comment, editComment, removeComment, setHelpful, liveComment
};
