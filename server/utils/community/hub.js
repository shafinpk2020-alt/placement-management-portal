'use strict';
/**
 * MESKC CONNECT: who is online, and sending live updates to them.
 *
 * realtime.js fills this in when the server starts. Until then, and in scripts
 * without a server, everything here does nothing, so the rest of the
 * community code works the same with or without live connections.
 *
 * Updates are addressed to people, never to a conversation: the caller looks
 * up the current members in the database first, so somebody who was removed a
 * second ago receives nothing.
 */
const hub = {
  io: null,
  /** user id -> Set of their open connections */
  sockets: new Map()
};

const room = (id) => `user:${id}`;

function toUsers(ids, event, payload) {
  if (!hub.io) return;
  const rooms = [...new Set(ids)].filter(id => hub.sockets.has(id)).map(room);
  if (rooms.length) hub.io.to(rooms).emit(event, payload);
}
const toEveryone = (event, payload) => { if (hub.io) hub.io.emit(event, payload); };

const isOnline = (id) => hub.sockets.has(id);
const onlineIds = () => [...hub.sockets.keys()];
/** True while the person has this conversation open in front of them. */
const isReading = (id, conversationId) => [...(hub.sockets.get(id) || [])].some(s => s.data.reading === conversationId);

/** Ends someone's live connections: suspended, left or signed out. */
function disconnect(id, reason) {
  for (const s of hub.sockets.get(id) || []) { s.emit('ended', { reason }); s.disconnect(true); }
}

module.exports = { hub, room, toUsers, toEveryone, isOnline, onlineIds, isReading, disconnect };
