/* ==========================================================================
   MESKC CONNECT: the live connection and the signed-in person's place in the
   community (member, moderator, unread conversations).

   app.js starts this once. It asks the server for the person's status, and
   opens a live connection for members only. When there is no live connection
   the pages keep working over ordinary requests and look for news themselves.
   ========================================================================== */
import { api, token } from '../api.js';
import { state, subscribe, emit } from '../store.js';

const listeners = new Map();        // event -> Set of functions
let socket = null;
let library = null;
let owner = null;                   // whose status and connection this is
let asking = null;

export const live = {
  get connected() { return !!socket?.connected; },
  /** Listen for an event. Returns a function that stops. Page code should use onPage. */
  on(event, fn) {
    if (!listeners.has(event)) listeners.set(event, new Set());
    listeners.get(event).add(fn);
    return () => listeners.get(event).delete(fn);
  },
  /** Sends an action and waits for the answer. Throws in words a person can read. */
  async ask(event, data) {
    if (!socket?.connected) throw new Error('No live connection.');
    let answer;
    try { answer = await socket.timeout(8000).emitWithAck(event, data); } catch { throw Object.assign(new Error('No answer yet. Try again.'), { unanswered: true }); }
    if (!answer.ok) throw Object.assign(new Error(answer.error), { status: answer.status });
    return answer;
  },
  /** For news that needs no answer, such as "is typing". */
  tell(event, data) { if (socket?.connected) socket.emit(event, data); }
};
const fire = (event, data) => listeners.get(event)?.forEach(fn => { try { fn(data); } catch (e) { console.error(e); } });

/** Listens for as long as `node` is on the page. */
export function onPage(node, events) {
  const made = Date.now();
  let shown = false;
  const off = Object.entries(events).map(([event, fn]) => live.on(event, (data) => {
    if (node.isConnected) { shown = true; fn(data); }
    // A page is built before it is put up, so it gets a little time to appear.
    else if (shown || Date.now() - made > 20000) off.forEach(stop => stop());
  }));
}

/** The person's status in the community, asked for once and kept until it changes. */
export async function status(fresh) {
  if (!fresh && state.connect && owner === state.user?.id) return state.connect;
  const who = state.user?.id;
  asking ??= api.get('/community/status', { background: true }).finally(() => { asking = null; });
  const s = await asking;
  if (who === state.user?.id) { owner = who; state.connect = s; paint(); emit(); if (s.state === 'member') open(); else close(); }
  return s;
}
/** Unread conversations, wherever the number is shown. */
export function setUnread(n) { if (state.connect) { state.connect.unread = Math.max(0, n); paint(); } }
export const unreadChats = () => state.connect?.unread || 0;
let recount = null;
/** Several messages in a row are one question. */
export function refreshChats() {
  clearTimeout(recount);
  recount = setTimeout(() => api.get('/community/chat/unread', { background: true }).then(d => setUnread(d.unread)).catch(() => {}), 250);
}
function paint() {
  const n = unreadChats();
  document.querySelectorAll('[data-connect-unread]').forEach(b => { b.textContent = n > 99 ? '99+' : String(n); b.classList.toggle('hidden', !n); });
}

/* ---------------------------------------------------------- the connection */
async function open() {
  if (socket || state.connect?.state !== 'member') return;
  const who = state.user?.id;
  try { library ??= await import('/socket.io/socket.io.esm.min.js'); } catch { library = null; return; }
  if (socket || who !== state.user?.id) return;
  // The token is read each time it connects, so a new sign-in is used at once.
  socket = library.io({ auth: (done) => done({ token: token.get() }), reconnectionDelayMax: 20000, transports: ['websocket', 'polling'] });
  socket.on('connect', () => { fire('up'); refreshChats(); });
  socket.on('disconnect', () => fire('down'));
  socket.on('connect_error', (e) => {
    const code = e.data?.code;
    if (!code) return;                         // no answer: it tries again by itself
    close();
    if (['suspended', 'join', 'none'].includes(code)) status(true).then(() => fire('ended', { reason: code })).catch(() => {});
  });
  socket.on('ended', (d) => { close(); if (d.reason !== 'signin') status(true).then(() => fire('ended', d)).catch(() => {}); });
  socket.on('notifications', ({ unread }) => {
    state.unread = unread;
    document.querySelectorAll('.nav .pill:not([data-connect-unread]), .topbar .count').forEach(b => { b.textContent = unread > 99 ? '99+' : String(unread); b.classList.toggle('hidden', !unread); });
  });
  socket.on('message', (d) => { fire('message', d); if (d.from !== state.user?.id) refreshChats(); });
  socket.on('read', (d) => { fire('read', d); if (d.user_id === state.user?.id) refreshChats(); });
  for (const e of ['message:reactions', 'message:deleted', 'typing', 'presence', 'conversation:gone', 'post', 'blocks']) socket.on(e, (d) => fire(e, d));
}
function close() {
  if (!socket) return;
  const s = socket;
  socket = null;
  s.removeAllListeners();
  s.disconnect();
  fire('down');
}

/** Follows signing in and out. Called once by app.js. */
export function watchConnect() {
  const follow = () => {
    const id = state.user?.id ?? null;
    if (id === owner) return;
    owner = id;
    state.connect = null;
    close();
    if (id && state.user.role === 'student' && state.meta.community) status(true).catch(() => {});
  };
  subscribe(follow);
  follow();
}
