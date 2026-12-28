'use strict';
/* ==========================================================================
   MESKC CONNECT: joining, the feed, people and settings.
   Projects, messages and moderation have their own routers beside this one.
   ========================================================================== */
const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/auth');
const { communityFileUpload } = require('../middleware/upload');
const { limits, as, refusals, id, noStore } = require('../utils/community/http');
const C = require('../utils/community/core');
const P = require('../utils/community/posts');
const D = require('../utils/community/discover');
const F = require('../utils/community/files');
const R = require('../utils/community/reputation');
const M = require('../utils/community/moderation');
const Chat = require('../utils/community/chat');
const { disconnect } = require('../utils/community/hub');

const router = express.Router();
router.use(requireAuth, noStore);
const reader = as(C.requireReader);
const member = as(C.requireMember);

/* ------------------------------------------------------ joining and settings */
const SETTINGS = ['allow_messages', 'show_online', 'show_links', 'show_ranking', 'notify_comments', 'notify_likes', 'notify_mentions', 'notify_connections', 'notify_projects', 'notify_messages', 'notify_groups', 'notify_announcements'];
router.get('/status', (req, res) => {
  const a = C.access(req.user);
  const m = a.member;
  res.json({
    state: a.state, staff: a.staff, moderator: a.moderator, categories: C.CATEGORIES, report_reasons: C.REPORT_REASONS,
    suspended: a.state === 'suspended' ? { reason: m.suspended_reason, until: m.suspended_until } : undefined,
    was_member: a.state === 'new' && !!m, unread: a.state === 'member' ? Chat.unread(a.id) : 0, reports: a.moderator ? M.openReports(a.id, a.staff) : 0
  });
});
router.post('/join', (req, res) => {
  const a = C.access(req.user);
  if (a.state === 'none' || a.state === 'staff') throw C.refuse(403, 'Only students join MESKC CONNECT.', { code: 'none' });
  if (a.state === 'suspended' || a.member?.suspended_at) throw C.refuse(403, 'Your access to MESKC CONNECT is suspended.', { code: 'suspended' });
  if (a.state === 'member') return res.json({ message: 'You are already in MESKC CONNECT.' });
  if (!C.flag(req.body?.agree)) throw C.refuse(400, 'Read the community guidelines and agree to them first.');
  db.prepare("INSERT INTO community_members (user_id) VALUES (?) ON CONFLICT (user_id) DO UPDATE SET left_at = NULL, joined_at = datetime('now')").run(a.id);
  res.status(201).json({ message: 'Welcome to MESKC CONNECT.' });
});
/** Leaving hides the student everywhere. What they wrote stays until they delete it, and they can come back. */
router.post('/leave', member, (req, res) => {
  const { a } = req;
  const owns = db.prepare("SELECT COUNT(*) FROM community_projects j WHERE owner_id = ? AND status = 'visible' AND stage IN ('open','in_progress') AND EXISTS (SELECT 1 FROM community_project_members pm WHERE pm.project_id = j.id AND pm.left_at IS NULL AND pm.role = 'member')").pluck().get(a.id);
  if (owns) throw C.refuse(409, `Other students work with you on ${owns} project${owns > 1 ? 's' : ''}. Hand ${owns > 1 ? 'them' : 'it'} over, finish or close ${owns > 1 ? 'them' : 'it'} first.`);
  db.transaction(() => {
    db.prepare("UPDATE community_members SET left_at = datetime('now') WHERE user_id = ?").run(a.id);
    db.prepare('DELETE FROM community_moderators WHERE user_id = ?').run(a.id);
    db.prepare("DELETE FROM community_connections WHERE status = 'pending' AND ? IN (low_id, high_id)").run(a.id);
    db.prepare("UPDATE community_project_applications SET status = 'withdrawn' WHERE student_id = ? AND status = 'pending'").run(a.id);
    db.prepare("UPDATE community_projects SET applications_open = 0 WHERE owner_id = ? AND stage IN ('open','in_progress')").run(a.id);
  })();
  disconnect(a.id, 'left');
  res.json({ message: 'You left MESKC CONNECT.' });
});
router.get('/settings', member, (req, res) => {
  const m = req.a.member;
  res.json({ headline: m.headline, joined_at: m.joined_at, warnings: m.warnings, ...Object.fromEntries(SETTINGS.map(k => [k, k === 'allow_messages' ? m[k] : !!m[k]])), blocked: D.people(req.a, { view: 'blocked' }).people });
});
router.put('/settings', member, (req, res) => {
  const b = req.body || {};
  const set = {};
  if (b.headline !== undefined) set.headline = C.text(b.headline, 'Headline', 100).replace(/\s+/g, ' ');
  for (const k of SETTINGS) {
    if (b[k] === undefined) continue;
    set[k] = k === 'allow_messages' ? C.oneOf(b[k], ['everyone', 'connections', 'nobody'], 'Choose who can write to you.') : C.flag(b[k]);
  }
  const keys = Object.keys(set);
  if (!keys.length) throw C.refuse(400, 'Nothing to save.');
  db.prepare(`UPDATE community_members SET ${keys.map(k => `${k} = @${k}`).join(', ')} WHERE user_id = @id`).run({ ...set, id: req.a.id });
  res.json({ message: 'Saved.' });
});

/* ------------------------------------------------------------ looking around */
router.get('/home', reader, (req, res) => res.json(D.home(req.a)));
router.get('/search', reader, (req, res) => res.json(D.search(req.a, req.query.q)));
router.get('/channels', reader, (req, res) => res.json({ channels: D.channels(req.a) }));
router.put('/channels/:slug/follow', member, limits.react, (req, res) => { D.follow(req.a, req.params.slug, C.flag(req.body?.on)); res.json({ following: !!C.flag(req.body?.on) }); });
router.get('/leaderboard', reader, (req, res) => {
  const period = req.query.period === 'all' ? 'all' : 'month';
  res.json({ period, leaders: R.leaderboard(req.a.id, period), ...R.rules(), me: req.a.member ? { points: R.total(req.a.id), history: R.history(req.a.id), shown: !!req.a.member.show_ranking } : null });
});

/* --------------------------------------------------------------------- posts */
router.get('/posts', reader, (req, res) => res.json(P.feed(req.a, req.query)));
router.post('/posts', reader, limits.post, (req, res) => { const post = P.create(req.a, req.body || {}); res.status(201).json({ message: 'Posted.', post: P.one(req.a, post) }); });
router.get('/posts/:id', reader, (req, res) => { const post = P.one(req.a, id(req)); P.opened(req.a, post.id); res.json({ post, ...P.comments(req.a, post.id) }); });
router.put('/posts/:id', reader, limits.comment, (req, res) => { P.edit(req.a, id(req), req.body || {}); res.json({ message: 'Saved.', post: P.one(req.a, id(req)) }); });
router.delete('/posts/:id', reader, (req, res) => { P.remove(req.a, id(req)); res.json({ message: 'Deleted.' }); });
router.put('/posts/:id/like', member, limits.react, (req, res) => { const on = C.flag(req.body?.on); res.json({ liked: !!on, likes: P.setLike(req.a, 'post_id', id(req), on) }); });
router.put('/posts/:id/save', member, limits.react, (req, res) => { const on = C.flag(req.body?.on); P.setSaved(req.a, id(req), on); res.json({ saved: !!on }); });
router.put('/posts/:id/vote', member, limits.react, (req, res) => { P.vote(req.a, id(req), req.body?.options); res.json({ post: P.one(req.a, id(req)) }); });
router.post('/posts/:id/share', member, limits.post, (req, res) => { const post = P.share(req.a, id(req), req.body || {}); res.status(201).json({ message: 'Shared.', post: P.one(req.a, post) }); });
router.get('/posts/:id/engagement', reader, (req, res) => res.json(P.engagement(req.a, id(req))));
router.get('/posts/:id/comments', reader, (req, res) => res.json(P.comments(req.a, id(req), req.query)));
router.post('/posts/:id/comments', reader, limits.comment, (req, res) => res.status(201).json({ comment: P.comment(req.a, id(req), req.body || {}) }));
router.put('/comments/:id', reader, limits.comment, (req, res) => res.json({ comment: P.editComment(req.a, id(req), req.body || {}) }));
router.delete('/comments/:id', reader, (req, res) => { P.removeComment(req.a, id(req)); res.json({ message: 'Deleted.' }); });
router.put('/comments/:id/like', member, limits.react, (req, res) => { const on = C.flag(req.body?.on); res.json({ liked: !!on, likes: P.setLike(req.a, 'comment_id', id(req), on) }); });
router.put('/comments/:id/helpful', member, limits.react, (req, res) => res.json({ comment: P.setHelpful(req.a, id(req), C.flag(req.body?.on)) }));

/* --------------------------------------------------------------------- files */
router.post('/files', reader, limits.file, (req, res) => communityFileUpload(req, res, (err) => {
  if (err) return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'Files can be up to 10 MB.' : err.message });
  if (!req.file) return res.status(400).json({ error: 'Choose a file.' });
  try { res.status(201).json({ file: F.keep(req.a.id, req.file) }); } catch (e) { F.drop(req.file.filename); refusals(e, req, res, (x) => { console.error('Community file failed:', x); res.status(500).json({ error: 'The file could not be saved. Try again.' }); }); }
}));
router.delete('/files/:id', reader, (req, res) => {
  const f = db.prepare('SELECT * FROM community_files WHERE id = ? AND uploader_id = ? AND post_id IS NULL AND project_id IS NULL AND message_id IS NULL').get(id(req), req.a.id);
  if (!f) throw C.refuse(404, 'That file does not exist.');
  db.prepare('DELETE FROM community_files WHERE id = ?').run(f.id);
  F.drop(f.file_name);
  res.json({ message: 'Removed.' });
});
router.get('/files/:id', reader, (req, res, next) => {
  const f = db.prepare('SELECT * FROM community_files WHERE id = ?').get(id(req));
  if (!f || !F.readable(req.a, f)) throw C.refuse(404, 'That file does not exist, or you cannot open it.');
  res.setHeader('Content-Type', f.mime);
  res.setHeader('Cache-Control', 'private, max-age=3600');
  res.setHeader('Content-Disposition', `${f.mime.startsWith('image/') ? 'inline' : 'attachment'}; filename="file${f.file_name.slice(f.file_name.lastIndexOf('.'))}"; filename*=UTF-8''${encodeURIComponent(f.original_name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`)}`);
  // The browser may never run what is in it.
  res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
  res.sendFile(F.onDisk(f.file_name), (e) => { if (e && !res.headersSent) { if (e.code === 'ENOENT') res.status(404).json({ error: 'This file is missing on the server.' }); else next(e); } });
});

/* -------------------------------------------------------------------- people */
router.get('/people', reader, (req, res) => res.json(D.people(req.a, req.query)));
router.get('/people/lookup', reader, (req, res) => res.json({ people: D.lookup(req.a, req.query.q) }));
router.get('/people/suggested', member, (req, res) => res.json({ people: D.suggestions(req.a, 12) }));
router.get('/people/:id', reader, (req, res) => res.json({ profile: D.profile(req.a, id(req)) }));
router.put('/people/:id/connect', member, limits.connect, (req, res) => res.json({ relation: D.connect(req.a, id(req)) }));
router.delete('/people/:id/connect', member, limits.react, (req, res) => res.json({ relation: D.disconnectFrom(req.a, id(req)) }));
router.put('/people/:id/block', member, limits.react, (req, res) => { D.block(req.a, id(req)); res.json({ message: 'Blocked. You will not see each other in the community.' }); });
router.delete('/people/:id/block', member, limits.react, (req, res) => { D.unblock(req.a, id(req)); res.json({ message: 'Unblocked.' }); });

router.post('/reports', member, limits.report, (req, res) => { M.report(req.a, req.body || {}); res.status(201).json({ message: 'Thank you. A moderator will look at it.' }); });

router.use(refusals);
module.exports = router;
