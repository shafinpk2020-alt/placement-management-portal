'use strict';
/**
 * MESKC CONNECT contribution points. Points come from what OTHER people did
 * with a contribution, never from posting or clicking, and each contribution
 * counts once:
 *
 *   - a row can exist only once (unique key), so liking and unliking, or
 *     marking an answer again and again, changes nothing
 *   - your own likes, comments and votes never count
 *   - at most DAY_LIMIT points a day
 *   - two people can only help each other so often (PAIR_*)
 *   - content that is deleted or removed takes its points with it
 */
const db = require('../../db');
const C = require('./core');

const RULES = {
  helpful: { points: 10, label: 'Helpful answer', how: 'The author of a post marks your comment as helpful.' },
  resource: { points: 5, label: 'Useful resource', how: 'Three other students like or save a post in which you shared a link or a file.' },
  discussion: { points: 5, label: 'Good discussion', how: 'Three other students write a comment on your post.' },
  team_join: { points: 5, label: 'Joined a project team', how: 'A project owner accepts you into their team.' },
  project_complete: { points: 15, label: 'Completed a community project', how: 'Your team of two or more finishes a project you worked on for at least three days.' }
};
const PEOPLE = 3;
const DAY_LIMIT = 40;
const PAIR_LIMIT = 3;
const PAIR_DAYS = 30;
const REAL_COMMENT = 15;            // characters: "nice" three times is not a discussion

const add = db.prepare('INSERT OR IGNORE INTO community_reputation (user_id, reason, points, source_type, source_id, given_by) VALUES (?, ?, ?, ?, ?, ?)');
const today = db.prepare("SELECT COALESCE(SUM(points), 0) FROM community_reputation WHERE user_id = ? AND date(created_at, '+330 minutes') = date('now', '+330 minutes')").pluck();
const between = db.prepare("SELECT COUNT(*) FROM community_reputation WHERE user_id = ? AND given_by = ? AND reason = ? AND created_at > datetime('now', ?)").pluck();

function award(userId, reason, type, id, givenBy = null) {
  if (userId === givenBy || !C.member(userId)) return false;
  const { points } = RULES[reason];
  if (today.get(userId) + points > DAY_LIMIT) return false;
  if (givenBy && between.get(userId, givenBy, reason, `-${PAIR_DAYS} days`) >= PAIR_LIMIT) return false;
  return add.run(userId, reason, points, type, id, givenBy).changes > 0;
}
const revoke = (type, id, reason) => db.prepare(`DELETE FROM community_reputation WHERE source_type = ? AND source_id = ?${reason ? ' AND reason = ?' : ''}`).run(...[type, id, reason].filter(v => v !== undefined));

/** Called after a like, a save or a comment. Only active members count. */
function checkPost(postId) {
  const p = db.prepare(`SELECT p.id, p.author_id, p.link_url, p.is_share, p.status, u.role, EXISTS (SELECT 1 FROM community_files f WHERE f.post_id = p.id) AS files
    FROM community_posts p JOIN users u ON u.id = p.author_id WHERE p.id = ?`).get(postId);
  if (!p || p.status !== 'visible' || p.role !== 'student' || p.is_share) return;
  const active = `JOIN community_members m ON m.user_id = x.user_id JOIN users u ON u.id = m.user_id AND ${C.ACTIVE}`;
  if (p.link_url || p.files) {
    const n = db.prepare(`SELECT COUNT(DISTINCT x.user_id) FROM (SELECT user_id FROM community_likes WHERE post_id = @p UNION SELECT user_id FROM community_bookmarks WHERE post_id = @p) x ${active} WHERE x.user_id <> @a`).pluck().get({ p: p.id, a: p.author_id });
    if (n >= PEOPLE) award(p.author_id, 'resource', 'post', p.id);
  }
  const n = db.prepare(`SELECT COUNT(DISTINCT x.user_id) FROM (SELECT author_id AS user_id FROM community_comments WHERE post_id = @p AND status = 'visible' AND length(body) >= ${REAL_COMMENT}) x ${active} WHERE x.user_id <> @a`).pluck().get({ p: p.id, a: p.author_id });
  if (n >= PEOPLE) award(p.author_id, 'discussion', 'post', p.id);
}

/** A finished project: everyone who was in a real team for long enough. */
function completeProject(projectId) {
  const team = db.prepare("SELECT user_id, joined_at <= datetime('now', '-3 days') AS settled FROM community_project_members WHERE project_id = ? AND left_at IS NULL").all(projectId);
  const settled = team.filter(t => t.settled);
  if (settled.length < 2 || !db.prepare('SELECT 1 FROM community_project_updates WHERE project_id = ?').get(projectId)) return;
  settled.forEach(t => award(t.user_id, 'project_complete', 'project', projectId));
}

const total = (userId) => db.prepare('SELECT COALESCE(SUM(points), 0) FROM community_reputation WHERE user_id = ?').pluck().get(userId);
const MONTH = "strftime('%Y-%m', r.created_at, '+330 minutes') = strftime('%Y-%m', 'now', '+330 minutes')";

/** The people who contributed most, this month or since the start. */
function leaderboard(me, period, limit = 25) {
  const rows = db.prepare(`
    SELECT ${C.PERSON}, SUM(r.points) AS points, SUM(r.reason = 'helpful') AS helpful, SUM(r.reason IN ('team_join','project_complete')) AS projects, COUNT(*) AS contributions
    FROM community_reputation r JOIN community_members m ON m.user_id = r.user_id JOIN users u ON u.id = m.user_id LEFT JOIN students s ON s.user_id = u.id
    WHERE ${C.ACTIVE} AND m.show_ranking = 1 AND ${C.notBlocked('u.id')} ${period === 'month' ? `AND ${MONTH}` : ''}
    GROUP BY u.id ORDER BY points DESC, helpful DESC, MIN(r.created_at), u.id LIMIT @limit`).all({ me, limit });
  // The same points share a place.
  let place = 0;
  return rows.map((r, i) => { if (!i || r.points !== rows[i - 1].points) place = i + 1; return { place, person: C.person(r), points: r.points, helpful: r.helpful, projects: r.projects, contributions: r.contributions }; });
}

/** Everything a person has earned, newest first, with what it was for. */
function history(userId, limit = 30) {
  return db.prepare(`
    SELECT r.id, r.reason, r.points, r.source_type, r.source_id, r.created_at,
      CASE r.source_type WHEN 'post' THEN (SELECT COALESCE(NULLIF(p.title, ''), substr(p.body, 1, 90)) FROM community_posts p WHERE p.id = r.source_id)
        WHEN 'comment' THEN (SELECT substr(c.body, 1, 90) FROM community_comments c WHERE c.id = r.source_id)
        ELSE (SELECT j.title FROM community_projects j WHERE j.id = r.source_id) END AS subject,
      CASE r.source_type WHEN 'comment' THEN (SELECT c.post_id FROM community_comments c WHERE c.id = r.source_id) END AS post_id
    FROM community_reputation r WHERE r.user_id = ? ORDER BY r.created_at DESC, r.id DESC LIMIT ?`).all(userId, limit)
    .map(r => ({ id: r.id, reason: r.reason, label: RULES[r.reason].label, points: r.points, subject: r.subject || '', created_at: r.created_at,
      link: r.source_type === 'project' ? `#/connect/projects/${r.source_id}` : `#/connect/posts/${r.post_id || r.source_id}` }));
}

const rules = () => ({ rules: Object.entries(RULES).map(([key, r]) => ({ key, ...r })), day_limit: DAY_LIMIT });

module.exports = { RULES, award, revoke, checkPost, completeProject, total, leaderboard, history, rules };
