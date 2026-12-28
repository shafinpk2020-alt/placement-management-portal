'use strict';
/**
 * Live connections for MESKC CONNECT (Socket.IO, on the portal's own port).
 *
 * Signing in    The page sends the same token it uses for the API. It is
 *               checked when connecting, again for every action, and once a
 *               minute, so signing out, a new password or a suspension ends
 *               the connection as well.
 * Permission    No room stands for a conversation. Every action goes through
 *               utils/community/chat.js, which looks up the membership in the
 *               database, and updates are sent to the current members only.
 * Files         Go through the ordinary upload route. A message only carries
 *               the numbers of files its sender uploaded.
 */
const { Server } = require('socket.io');
const db = require('./db');
const { userFromToken } = require('./middleware/auth');
const C = require('./utils/community/core');
const Chat = require('./utils/community/chat');
const { hub, room, toUsers, isOnline } = require('./utils/community/hub');
const { SCALE } = require('./utils/community/http');

const MAX_PER_USER = 8;              // tabs and devices at once
const OFFLINE_AFTER = 5000;          // a reload is not "went offline"
const RECHECK_EVERY = 60 * 1000;
/** Actions a person may send: [how many, in how many seconds]. */
const LIMITS = { send: [20 * SCALE, 20], react: [30 * SCALE, 20], delete: [20 * SCALE, 60], read: [120 * SCALE, 20], typing: [60 * SCALE, 20], open: [120 * SCALE, 20] };

/** Those who should hear that someone came or went: connections and people they chat with. */
const circle = (id) => db.prepare(`
  SELECT CASE WHEN low_id = @id THEN high_id ELSE low_id END FROM community_connections WHERE status = 'accepted' AND @id IN (low_id, high_id)
  UNION SELECT o.user_id FROM community_conversation_members mine JOIN community_conversations v ON v.id = mine.conversation_id AND v.kind <> 'community'
    JOIN community_conversation_members o ON o.conversation_id = mine.conversation_id AND o.user_id <> @id AND o.left_at IS NULL WHERE mine.user_id = @id AND mine.left_at IS NULL`).pluck().all({ id }).filter(u => !C.blocked(id, u));
const touch = db.prepare("UPDATE community_members SET last_seen_at = datetime('now') WHERE user_id = ?");
const tell = (id, online) => { if (C.member(id)?.show_online) toUsers(circle(id), 'presence', { user_id: id, online }); };

/** The member behind a connection, from the token it was opened with; null when it no longer counts. */
function memberOf(socket) {
  const found = userFromToken(socket.data.token);
  if (!found || found.user.id !== socket.data.userId) return null;
  try { return C.requireMember(found.user); } catch { return null; }
}

function startRealtime(server) {
  const io = new Server(server, { serveClient: true, maxHttpBufferSize: 64 * 1024, connectTimeout: 10000, cors: { origin: false }, allowRequest: sameSite });
  hub.io = io;
  const used = new Map();            // 'user:action' -> times

  function tooFast(userId, action) {
    const [max, seconds] = LIMITS[action];
    const key = `${userId}:${action}`;
    const now = Date.now();
    const times = (used.get(key) || []).filter(t => now - t < seconds * 1000);
    if (times.length >= max) { used.set(key, times); return true; }
    times.push(now);
    used.set(key, times);
    return false;
  }

  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    const found = userFromToken(token);
    const no = (code, message) => next(Object.assign(new Error(message), { data: { code } }));
    if (!found) return no('signin', 'Sign in again.');
    try { C.requireMember(found.user); } catch (e) { return no(e.code || 'none', e.message); }
    if ((hub.sockets.get(found.user.id)?.size || 0) >= MAX_PER_USER) return no('many', 'The community is open in too many tabs.');
    socket.data = { userId: found.user.id, token, reading: 0 };
    next();
  });

  io.on('connection', (socket) => {
    const me = socket.data.userId;
    const first = !isOnline(me);
    if (first) hub.sockets.set(me, new Set());
    hub.sockets.get(me).add(socket);
    socket.join(room(me));
    if (first) { touch.run(me); tell(me, true); }

    /** Wraps an action: checks the sign-in and the speed, then answers { ok, … } or { ok: false, error }. */
    const on = (action, work) => socket.on(action, (data, reply) => {
      const answer = typeof reply === 'function' ? reply : () => {};
      try {
        const a = memberOf(socket);
        if (!a) { socket.emit('ended', { reason: 'signin' }); return socket.disconnect(true); }
        if (tooFast(me, action)) return answer({ ok: false, status: 429, error: 'You are doing this very quickly. Wait a moment.' });
        answer({ ok: true, ...work(a, data && typeof data === 'object' && !Array.isArray(data) ? data : {}) });
      } catch (e) {
        if (!e.community) console.error(`Live ${action} failed:`, e);
        answer({ ok: false, status: e.community ? e.status : 500, error: e.community ? e.message : 'Something went wrong. Please try again.' });
      }
    });
    on('send', (a, d) => ({ message: Chat.send(a, C.toId(d.conversation_id), d) }));
    on('react', (a, d) => ({ reactions: Chat.react(a, C.toId(d.id), d.emoji) }));
    on('delete', (a, d) => { Chat.removeMessage(a, C.toId(d.id)); });
    on('read', (a, d) => ({ last_read_id: Chat.read(a, C.toId(d.conversation_id), d.upto) }));
    on('typing', (a, d) => { Chat.typing(a, C.toId(d.conversation_id), d.on); });
    // Which conversation is in front of the person, so they get no notification about it. 0 for none.
    on('open', (a, d) => { const id = C.toId(d.conversation_id); if (id) Chat.mine(a, id); socket.data.reading = id; });

    socket.on('disconnect', () => {
      const mine = hub.sockets.get(me);
      mine?.delete(socket);
      if (mine && !mine.size) setTimeout(() => {
        if (hub.sockets.get(me)?.size) return;
        if (!hub.sockets.delete(me)) return;
        if (!db.open) return;
        touch.run(me);
        tell(me, false);
      }, OFFLINE_AFTER).unref();
    });
  });

  setInterval(() => {
    for (const set of hub.sockets.values()) for (const s of set) if (!memberOf(s)) { s.emit('ended', { reason: 'signin' }); s.disconnect(true); }
    const now = Date.now();
    for (const [k, times] of used) if (now - times[times.length - 1] > 60000) used.delete(k);
  }, RECHECK_EVERY).unref();
  return io;
}

/** A browser sends the page's address with a live connection. Other sites' pages are turned away. */
function sameSite(req, done) {
  const { origin, host } = req.headers;
  if (!origin) return done(null, true);
  let from = '';
  try { from = new URL(origin).host; } catch { /* not an address */ }
  const forwarded = process.env.TRUST_PROXY ? String(req.headers['x-forwarded-host'] || '').split(',')[0].trim() : '';
  done(from === host || (forwarded && from === forwarded) ? null : 'Not allowed', from === host || (!!forwarded && from === forwarded));
}

/** Ends every live connection, so the server can close. */
const stopRealtime = () => { if (hub.io) { hub.io.disconnectSockets(true); hub.io.engine.close(); } };

module.exports = { startRealtime, stopRealtime };
