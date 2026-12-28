'use strict';
/** Shared by the MESKC CONNECT routes: who is asking, refusals and limits. */
const rateLimit = require('express-rate-limit');
const C = require('./core');

/** Limits on top of the portal's own 300 requests a minute. Tests may raise them. */
const SCALE = Math.max(1, Number(process.env.COMMUNITY_LIMIT_SCALE) || 1);
const limit = (name, max, minutes, message) => rateLimit({
  windowMs: minutes * 60 * 1000, max: max * SCALE, standardHeaders: true, legacyHeaders: false,
  keyGenerator: (req) => `connect-${name}:${req.user.id}`, message: { error: message }
});
const limits = {
  post: limit('post', 12, 10, 'You are posting very quickly. Wait a few minutes and try again.'),
  comment: limit('comment', 40, 10, 'You are commenting very quickly. Wait a few minutes and try again.'),
  react: limit('react', 120, 5, 'That was a lot of clicks. Wait a moment and try again.'),
  connect: limit('connect', 30, 60, 'You sent many requests. Try again in an hour.'),
  report: limit('report', 15, 60, 'You sent many reports. If it is urgent, contact the placement cell.'),
  file: limit('file', 40, 30, 'You uploaded many files. Wait a few minutes and try again.'),
  project: limit('project', 30, 30, 'You are changing projects very quickly. Wait a few minutes and try again.'),
  message: limit('message', 60, 1, 'You are sending messages very quickly. Wait a moment.'),
  group: limit('group', 20, 60, 'You started many conversations. Try again in an hour.')
};

/** Puts req.a in place. `need` is one of core's require… functions. */
const as = (need) => (req, _res, next) => { req.a = need(req.user); next(); };

/** Answers a refusal with its code, so the page can show the join or the suspended screen. */
function refusals(err, _req, res, next) {
  if (!err.community || res.headersSent) return next(err);
  res.status(err.status).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
}
const id = (req, key = 'id') => { const n = C.toId(req.params[key]); if (!n) throw C.refuse(404, 'That does not exist.'); return n; };
/** Nothing here may be kept by a browser or a proxy. */
const noStore = (_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); };

module.exports = { limits, as, refusals, id, noStore, SCALE };
