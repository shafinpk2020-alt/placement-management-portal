/* MESKC CONNECT: private messages, groups, project teams and the community chat.
   Uses the live connection, and ordinary requests whenever there is none. */
import {
  el, icon, api, toast, confirmAction, emptyState, field, modal, failed, is, live, onPage, navigate,
  say, rich, act, fail, plural, face, nameLink, aboutPerson, personHref, moreMenu, iconBtn, report, ask, fileList, filePicker, frame, me, community, reload
} from './connect_common.js';
import { input, dateTime } from '../ui.js';
import { avatar } from '../photo.js';
import { refreshChats } from '../components/connect_live.js';

const utc = (s) => new Date(`${s.replace(' ', 'T')}Z`);
const clock = (s) => utc(s).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
const dayOf = (s) => utc(s).toDateString();
const dayText = (s) => { const d = utc(s); const n = Math.round((new Date(new Date().toDateString()) - new Date(d.toDateString())) / 86400000); return n < 1 ? 'Today' : n === 1 ? 'Yesterday' : d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }); };
const short = (s) => { const d = utc(s); return d.toDateString() === new Date().toDateString() ? clock(s) : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }); };
const newId = () => crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const GLYPH = { group: 'users', project: 'rocket', community: 'globe' };
const picture = (v, size = 'md') => (v.person ? face(v.person, size, v.can_send ? v.online : undefined) : el(`span.avatar.avatar-${size}.cn-groupface`, { 'aria-hidden': 'true' }, icon(GLYPH[v.kind])));
/** Live when it can be, an ordinary request when it cannot. */
const either = async (event, data, request) => { if (live.connected) { try { return await live.ask(event, data); } catch (e) { if (!e.unanswered) throw e; } } return request(); };

/** Finds people by name and keeps the chosen ones. */
function peoplePicker({ single, skip = [] } = {}) {
  const chosen = new Map();
  const chips = el('div.tag-list.cn-chips'); const list = el('div.cn-pick', { role: 'group', 'aria-label': 'People' });
  const box = input('person', { type: 'search', placeholder: 'Type a name', 'aria-label': 'Find a student', autocomplete: 'off', oninput: () => { clearTimeout(timer); timer = setTimeout(find, 200); } });
  let timer; let turn = 0;
  const node = el('div', {}, chips, box, list);
  const drawChips = () => chips.replaceChildren(...[...chosen.values()].map(p => el('button.badge.badge-ink', { type: 'button', 'aria-label': `Remove ${p.name}`, onclick: () => { chosen.delete(p.id); drawChips(); find(); } }, document.createTextNode(p.name), icon('x'))));
  async function find() {
    const my = ++turn;
    const { people } = await api.get(box.value.trim() ? `/community/people/lookup?q=${encodeURIComponent(box.value.trim())}` : '/community/people?view=connections', { background: true }).catch(() => ({ people: [] }));
    if (my !== turn) return;
    const left = people.filter(p => !chosen.has(p.id) && !skip.includes(p.id) && p.role === 'student').slice(0, 12);
    list.replaceChildren(...(left.length ? left.map(p => el('button.cn-person', { type: 'button', onclick: () => { if (single) return single(p); chosen.set(p.id, p); box.value = ''; drawChips(); find(); box.focus(); } }, face(p, 'sm'), el('span.cn-person-main', {}, say('b', p.name), say('span.cn-sub', aboutPerson(p)))))
      : [el('p.small.muted', { text: box.value.trim() ? 'Nobody found.' : 'Your connections appear here. Type a name to find other members.' })]));
  }
  find();
  return { node, ids: () => [...chosen.keys()] };
}

export const connectMessagesView = community(async ({ params, query }) => {
  if (!is.student()) return frame({ active: '', main: emptyState('lock', 'Messages are private', 'Only the students in a conversation can read it. A message reaches the placement cell only when a student reports it.', el('a.btn', { href: '#/connect', text: 'Community home' })) });
  const groups = query.kind === 'groups';
  let current = Number(params.id) || 0;
  const [first, opening] = await Promise.all([api.get(`/community/chat${groups ? '?kind=groups' : ''}`), current ? api.get(`/community/chat/${current}${Number(query.at) ? `/messages?around=${Number(query.at)}` : ''}`).then(async d => (d.conversation ? d : { ...d, conversation: (await api.get(`/community/chat/${current}`)).conversation })).catch(e => ({ error: e })) : null]);
  const EMOJI = first.emoji;
  const listBox = el('div.cn-list'); const pane = el('section.cn-pane', { 'aria-label': 'Conversation' });
  const card = el(`div.card.cn-chat${current ? '.is-open' : ''}`);
  let data = first; let words = ''; let thread = null;

  /* ------------------------------------------------------- the list */
  const item = (v) => el(`a.cn-item${v.id === current ? '.active' : ''}${v.unread ? '.is-unread' : ''}`, { href: `#/connect/messages/${v.id}${groups ? '?kind=groups' : ''}`, 'aria-current': v.id === current ? 'true' : null, onclick: (e) => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); go(v.id); } },
    picture(v), el('span.cn-item-main', {}, el('span.cn-item-top', {}, say('b', v.title), v.muted ? icon('mute') : null, v.last ? el('time', { text: short(v.last.created_at) }) : null),
      el('span.cn-item-sub', {}, say('span', v.last ? `${v.last.mine ? 'You: ' : v.kind !== 'direct' && v.last.name ? `${v.last.name.split(' ')[0]}: ` : ''}${v.last.body}` : 'No messages yet'), v.unread ? el('span.pill', { 'aria-label': `${v.unread} unread`, text: v.unread > 99 ? '99+' : String(v.unread) }) : null)));
  function drawList() {
    const l = data.lounge;
    listBox.replaceChildren(...[
      ...data.conversations.map(item),
      !words && l && !l.joined ? el('button.cn-item', { type: 'button', onclick: act(async () => { const r = await api.post('/community/chat/lounge', {}); await refresh(); go(r.conversation.id); }) }, el('span.avatar.avatar-md.cn-groupface', {}, icon('globe')), el('span.cn-item-main', {}, el('span.cn-item-top', {}, el('b', { text: 'Community chat' })), el('span.cn-item-sub', {}, el('span', { text: `Open to every member. ${plural(l.members, 'person', 'people')} inside. Select to join.` })))) : null,
      data.matches?.length ? el('h3.cn-listhead', { text: 'In messages' }) : null,
      ...(data.matches || []).map(m => el('a.cn-item', { href: `#/connect/messages/${m.conversation_id}?at=${m.id}` }, icon('search'), el('span.cn-item-main', {}, el('span.cn-item-top', {}, say('b', m.title), el('time', { text: short(m.created_at) })), el('span.cn-item-sub', {}, say('span', `${m.name.split(' ')[0]}: ${m.body.slice(Math.max(0, m.body.toLowerCase().indexOf(words.toLowerCase()) - 25)).slice(0, 110)}`))))),
      !data.conversations.length && !data.matches?.length ? (words ? el('p.small.muted.cn-pad', { text: 'Nothing found.' }) : groups ? el('p.small.muted.cn-pad', { text: 'You are in no group yet. Create one, or join a project team.' }) : el('p.small.muted.cn-pad', { text: 'No conversations yet. Start one with the pencil above.' })) : null
    ].filter(Boolean));
  }
  let turn = 0; let timer; let last = 0;
  async function refresh() { const my = ++turn; last = Date.now(); const d = await api.get(`/community/chat?${new URLSearchParams({ ...(groups ? { kind: 'groups' } : {}), ...(words ? { q: words } : {}) })}`, { background: true }); if (my !== turn) return; data = d; drawList(); }
  /** At most once a second, however many messages come in. */
  const soon = () => { clearTimeout(timer); timer = setTimeout(() => refresh().catch(() => {}), Math.max(60, 1000 - (Date.now() - last))); };
  const search = input('chat_q', { type: 'search', placeholder: 'Search conversations', 'aria-label': 'Search conversations', autocomplete: 'off', oninput: () => { words = search.value.trim(); clearTimeout(timer); timer = setTimeout(() => refresh().catch(fail), 250); } });
  const newMessage = () => modal({ title: 'New message', body: peoplePicker({ single: async (p) => { try { const { conversation } = await api.post('/community/chat/direct', { user_id: p.id }); document.querySelector('#modal-root .modal-x')?.click(); go(conversation.id); } catch (e) { fail(e); } } }).node, actions: [{ label: 'Cancel' }] });
  const newGroup = () => { const title = input('title', { maxlength: '60', placeholder: 'For example: Python study group' }); const who = peoplePicker(); ask({ title: 'New group', label: 'Create group', body: [field('Group name', title), el('div.field', {}, el('span.cn-label', { text: 'People' }), who.node)], send: async () => { const r = await api.post('/community/chat/groups', { title: title.value, members: who.ids() }); toast(r.message); await refresh(); go(r.conversation.id); } }); };

  /** Opens another conversation without drawing the whole page again. */
  async function go(id) {
    if (id === current && thread) return;
    thread?.stop(); thread = null; current = id;
    history.pushState(null, '', `#/connect/messages/${id}${groups ? '?kind=groups' : ''}`);
    card.classList.add('is-open'); drawList();
    pane.replaceChildren(el('div.cn-pane-wait', {}, el('div.skel.skel-title'), el('div.skel')));
    try { const d = await api.get(`/community/chat/${id}`); if (id === current) show(d); } catch (e) { if (id === current) show({ error: e }); }
  }
  function show(d) {
    if (d.error) { pane.replaceChildren(el('div.cn-pane-empty', {}, d.error.status === 404 ? emptyState('chat', 'Conversation not found', 'It does not exist, or you are not in it.') : failed(d.error, () => reload()))); return; }
    thread = conversation(d); pane.replaceChildren(...thread.nodes); thread.start();
  }

  /* ------------------------------------------------ one conversation */
  function conversation({ conversation: v, messages, more }) {
    const scroll = el('div.cn-scroll', { role: 'log', 'aria-label': `Messages in ${v.title}`, tabindex: '0' });
    const unreadFrom = v.unread ? v.last_read_id : 0;
    let msgs = []; let older = more; let busy = false; let reply = null; let on = true; let readUpTo = v.last_read_id; let landed = Number(query.at) || 0;
    const typers = new Map();
    const lastId = () => { for (let i = msgs.length - 1; i >= 0; i--) if (msgs[i].id) return msgs[i].id; return 0; };
    const atEnd = () => scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight < 90;
    const toEnd = () => { scroll.scrollTop = scroll.scrollHeight; jump.classList.add('hidden'); };
    const jump = el('button.btn.btn-sm.btn-accent.cn-jump.hidden', { type: 'button', onclick: toEnd }, icon('chevron-down'), 'New messages');
    const others = () => (v.members || []).filter(m => m.id !== me());

    /* head */
    const status = el('span.cn-sub', { role: 'status' });
    const head = el('header.cn-pane-head');
    const paintStatus = () => {
      const now = [...typers.values()];
      status.classList.toggle('is-typing', !!now.length);
      status.textContent = now.length ? (v.kind === 'direct' ? 'Typing…' : `${now.map(n => n.split(' ')[0]).slice(0, 2).join(' and ')} ${now.length === 1 ? 'is' : 'are'} typing…`) : v.kind === 'direct' ? (v.can_send ? (v.online ? 'Online' : 'Offline') : 'Not available') : `${plural(v.member_count, 'member')}${v.kind === 'community' ? '' : `, ${others().filter(m => m.online).length + 1} online`}`;
    };
    function drawHead() {
      head.replaceChildren(...[el('a.icon-btn.cn-pane-back', { href: `#/connect/messages${groups ? '?kind=groups' : ''}`, 'aria-label': 'All conversations' }, icon('arrow-left')), picture(v), el('div.cn-pane-title', {}, el('h1', {}, v.person && personHref(v.person) ? say('a', v.title, { href: personHref(v.person) }) : document.createTextNode(v.title)), status),
        v.kind === 'project' ? el('a.btn.btn-sm.cn-wideonly', { href: `#/connect/projects/${v.project_id}`, text: 'Open project' }) : null,
        moreMenu('Conversation options', [
          v.members && v.kind !== 'direct' ? ['users', 'Members', () => membersDialog()] : null,
          v.kind === 'project' ? ['rocket', 'Open project', () => navigate(`/connect/projects/${v.project_id}`)] : null,
          v.kind === 'group' && v.role === 'owner' ? ['pencil', 'Rename group', () => { const t = input('title', { maxlength: '60', value: v.title }); ask({ title: 'Rename group', label: 'Save', body: field('Group name', t), send: async () => { update((await api.put(`/community/chat/${v.id}`, { title: t.value })).conversation); } }); }] : null,
          [v.muted ? 'volume' : 'mute', v.muted ? 'Unmute' : 'Mute', () => api.put(`/community/chat/${v.id}/mute`, { on: !v.muted }).then(r => { v.muted = r.muted; toast(r.muted ? 'Muted. You get no notifications from it.' : 'Notifications are on again.'); drawHead(); soon(); refreshChats(); }).catch(fail)],
          v.kind === 'direct' && v.person ? ['user', 'View profile', () => navigate(`/connect/people/${v.person.id}`)] : null,
          ['group', 'community'].includes(v.kind) ? ['logout', v.kind === 'group' ? 'Leave group' : 'Leave chat', () => confirmAction({ title: 'Leave this conversation?', message: v.kind === 'group' ? 'You cannot read it any more. The owner can add you again.' : 'You can join again at any time.', confirmLabel: 'Leave', variant: 'danger', onConfirm: () => api.post(`/community/chat/${v.id}/leave`, {}).then(r => { toast(r.message); navigate('/connect/messages'); }).catch((e) => { fail(e); return false; }) }), 'danger'] : null
        ])].filter(Boolean));
      paintStatus();
    }
    const update = (next) => { Object.assign(v, next); drawHead(); soon(); };
    function membersDialog() {
      const owner = v.kind === 'group' && v.role === 'owner';
      const body = el('div.cn-stack', {}, v.members.map(m => el('div.cn-person', {}, face(m, 'sm', m.id === me() ? undefined : m.online), el('div.cn-person-main', {}, nameLink(m), say('span.cn-sub', `${m.chat_role === 'owner' ? 'Owner · ' : ''}${aboutPerson(m)}`)),
        owner && m.id !== me() ? el('button.btn.btn-sm', { type: 'button', 'aria-label': `Remove ${m.name}`, text: 'Remove', onclick: act(async () => { update((await api.del(`/community/chat/${v.id}/people/${m.id}`)).conversation); membersDialog(); }) }) : null)));
      modal({ title: `Members (${v.members.length})`, body, actions: [...(owner ? [{ label: 'Add people', keepOpen: true, onClick: () => { const who = peoplePicker({ skip: v.members.map(m => m.id) }); ask({ title: 'Add people', label: 'Add', body: who.node, send: async () => { const r = await api.post(`/community/chat/${v.id}/people`, { members: who.ids() }); toast(r.message); update(r.conversation); } }); } }] : []), { label: 'Close', variant: 'primary' }] });
    }

    /* messages */
    const tick = (m) => { if (m.failed) return ['x', 'Not sent']; if (!m.id) return ['clock', 'Sending']; const o = others(); const read = o.filter(x => x.last_read_id >= m.id).length; if (v.kind === 'direct') return read ? ['check-check', 'Read', 'is-read'] : ['check', 'Sent']; if (v.kind === 'community') return ['check', 'Sent']; return read ? ['check-check', `Read by ${read} of ${o.length}`, read === o.length ? 'is-read' : ''] : ['check', 'Sent']; };
    const drawTick = (m) => { if (!m.node || m.sender?.id !== me()) return; const t = m.node.querySelector('.cn-tick'); if (!t) return; const [g, label, cls] = tick(m); t.replaceChildren(icon(g), el('span.sr-only', { text: label })); t.title = label; t.className = `cn-tick ${cls || ''}`; };
    function bubble(m, prev) {
      const own = m.sender?.id === me();
      if (m.system) return el('div.cn-sys', {}, say('span', m.body));
      if (m.hidden) return el('div.cn-sys', {}, el('span', { text: 'Message from a student you blocked' }));
      const cont = prev && !prev.system && !prev.hidden && prev.sender?.id === m.sender.id && dayOf(prev.created_at) === dayOf(m.created_at) && utc(m.created_at) - utc(prev.created_at) < 300000;
      const spot = el('div.cn-emoji');
      const react = (emoji) => act(async () => { spot.replaceChildren(); const r = await either('react', { id: m.id, emoji }, () => api.put(`/community/chat/messages/${m.id}/react`, { emoji })); m.reactions = r.reactions; redraw(m); });
      const pick = () => { if (spot.childElementCount) return spot.replaceChildren(); spot.replaceChildren(...EMOJI.map(x => { const b = el('button', { type: 'button', 'aria-label': `React with ${x}`, onclick: react(x) }); b.append(document.createTextNode(x)); return b; })); spot.firstChild.focus(); };
      const answer = () => { reply = m; replyBar.replaceChildren(icon('reply'), el('span', {}, say('b', own ? 'You' : m.sender.name), say('span', m.body.slice(0, 120) || 'File')), iconBtn('x', 'Do not reply to this message', () => { reply = null; replyBar.replaceChildren(); })); text.focus(); };
      const del = () => confirmAction({ title: 'Delete this message?', message: 'It is deleted for everyone in the conversation.', confirmLabel: 'Delete', variant: 'danger', onConfirm: async () => { try { await either('delete', { id: m.id }, () => api.del(`/community/chat/messages/${m.id}`)); gone(m.id); } catch (e) { fail(e); return false; } } });
      const tools = m.id && !m.deleted && v.can_send ? el('div.cn-msg-tools', {}, iconBtn('smile', 'React', pick), iconBtn('reply', 'Reply', answer), moreMenu('Message options', [['smile', 'React', pick], ['reply', 'Reply', answer], m.body ? ['copy', 'Copy text', () => navigator.clipboard.writeText(m.body).then(() => toast('Copied.')).catch(() => {})] : null, own ? ['trash', 'Delete', del, 'danger'] : ['flag', 'Report', () => report('message', m.id, 'message')]])) : null;
      return el(`div.cn-msg${own ? '.mine' : ''}${cont ? '.cont' : ''}`, { 'data-message': m.id || '' },
        own ? null : v.kind === 'direct' ? null : el('span.cn-msg-face', {}, cont ? null : avatar(m.sender.id, m.sender.name, 'div.avatar.avatar-sm')),
        el('div.cn-msg-col', {},
          !own && !cont && v.kind !== 'direct' ? nameLink({ ...m.sender, role: 'student' }, '.cn-msg-name') : null,
          el('div.cn-msg-row', {}, el(`div.cn-say${m.deleted ? '.is-deleted' : ''}`, {},
            m.reply_to ? el('button.cn-quote', { type: 'button', onclick: () => find(m.reply_to.id), 'aria-label': 'Go to the message this answers' }, say('b', m.reply_to.name || 'Message'), say('span', m.reply_to.body || 'Not available')) : null,
            m.deleted ? el('span', { text: 'Message deleted' }) : m.body ? rich(m.body, [], 'span.cn-text') : null, m.files?.length ? fileList(m.files) : null,
            el('span.cn-msg-meta', {}, el('time', { title: dateTime(m.created_at), text: clock(m.created_at) }), own && !m.deleted ? el('span.cn-tick') : null)), tools),
          spot,
          m.reactions?.length ? el('div.cn-reactions', {}, m.reactions.map(x => { const names = x.users.map(u => (u === me() ? 'You' : v.members?.find(y => y.id === u)?.name || 'A member')).join(', '); const b = el(`button${x.users.includes(me()) ? '.mine' : ''}`, { type: 'button', title: names, 'aria-label': `${x.emoji} from ${names}`, onclick: react(x.emoji) }); b.append(document.createTextNode(`${x.emoji} ${x.users.length}`)); return b; })) : null,
          m.failed ? el('div.cn-failed', { role: 'alert' }, say('span', m.failed), el('button.cn-link', { type: 'button', text: 'Try again', onclick: () => deliver(m) }), el('button.cn-link', { type: 'button', text: 'Discard', onclick: () => { msgs = msgs.filter(x => x !== m); m.node.remove(); } })) : null));
    }
    const redraw = (m) => { const i = msgs.indexOf(m); if (i < 0) return; const n = bubble(m, msgs[i - 1]); m.node.replaceWith(n); m.node = n; drawTick(m); };
    function place(m) {
      const prev = msgs[msgs.length - 1];
      if (!prev || dayOf(prev.created_at) !== dayOf(m.created_at)) scroll.append(el('div.cn-day', {}, el('span', { text: dayText(m.created_at) })));
      if (unreadFrom && !scroll.querySelector('.cn-new') && m.id > unreadFrom && m.sender && m.sender.id !== me()) scroll.append(el('div.cn-new', {}, el('span', { text: 'New messages' })));
      msgs.push(m); m.node = bubble(m, prev); scroll.append(m.node); drawTick(m);
    }
    const drawAll = (list) => { msgs = []; scroll.replaceChildren(older ? el('div.cn-older', {}, el('button.btn.btn-sm', { type: 'button', text: 'Show earlier messages', onclick: earlier })) : el('div.cn-sys', {}, el('span', { text: v.kind === 'direct' ? 'Only the two of you can read this conversation.' : v.kind === 'community' ? 'Every member of the community can read this chat.' : 'Only the members can read this conversation.' }))); list.forEach(place); };
    async function earlier() {
      if (busy || !older) return;
      busy = true;
      try {
        const d = await api.get(`/community/chat/${v.id}/messages?before=${msgs.find(m => m.id)?.id || ''}`, { background: true });
        const from = scroll.scrollHeight - scroll.scrollTop; older = d.more;
        drawAll([...d.messages, ...msgs]); scroll.scrollTop = scroll.scrollHeight - from;
      } catch (e) { fail(e); }
      busy = false;
    }
    async function find(id) {
      let m = msgs.find(x => x.id === id);
      if (!m) { try { const d = await api.get(`/community/chat/${v.id}/messages?around=${id}`, { background: true }); older = d.more; drawAll(d.messages); catchUp(); m = msgs.find(x => x.id === id); } catch (e) { return fail(e); } }
      if (!m) return toast('That message is not available any more.');
      m.node.scrollIntoView({ block: 'center' }); m.node.classList.remove('is-found'); void m.node.offsetWidth; m.node.classList.add('is-found');
    }
    /** Puts a message from the server in its place, once. */
    function take(m) {
      if (m.conversation_id !== v.id || msgs.some(x => x.id === m.id)) return;
      const mine = m.client_id && msgs.find(x => !x.id && x.client_id === m.client_id);
      if (mine) { Object.assign(mine, m, { failed: null }); redraw(mine); return; }
      const stay = atEnd() || m.sender?.id === me();
      if (m.id < lastId()) { drawAll([...msgs, m].sort((a, b) => (a.id || 1e15) - (b.id || 1e15))); } else place(m);
      if (m.sender) typers.delete(m.sender.id);
      paintStatus();
      if (stay) toEnd(); else jump.classList.remove('hidden');
      markRead();
    }
    const gone = (id) => { const m = msgs.find(x => x.id === id); if (m) { Object.assign(m, { deleted: true, body: '', files: [], reactions: [] }); redraw(m); } };
    async function catchUp() {
      try { const d = await api.get(`/community/chat/${v.id}`, { background: true }); if (!on) return; const fresh = await api.get(`/community/chat/${v.id}/messages?after=${lastId() || 1}`, { background: true }); Object.assign(v, d.conversation); paintStatus(); fresh.messages.forEach(take);
        // Deletions and reactions that were missed while the connection was down.
        for (const m of d.messages) { const old = msgs.find(x => x.id === m.id); if (old && (old.deleted !== m.deleted || JSON.stringify(old.reactions) !== JSON.stringify(m.reactions))) { Object.assign(old, m); redraw(old); } }
        msgs.forEach(drawTick); } catch (e) { if ([403, 404].includes(e.status)) left(); }
    }
    function markRead() {
      const id = lastId();
      if (!on || document.hidden || !id || id <= readUpTo) return;
      readUpTo = id;
      either('read', { conversation_id: v.id, upto: id }, () => api.put(`/community/chat/${v.id}/read`, { upto: id }, { background: true })).then(() => { refreshChats(); soon(); }).catch(() => { readUpTo = 0; });
    }
    function left() { stop(); pane.replaceChildren(el('div.cn-pane-empty', {}, emptyState('users', 'You are no longer in this conversation', 'Choose another one from the list.'))); soon(); }

    /* writing */
    const text = el('textarea', { rows: '1', maxlength: '4000', placeholder: 'Write a message', 'aria-label': 'Write a message' });
    const replyBar = el('div.cn-replybar');
    const files = filePicker({ spec: 'button.icon-btn' });
    const grow = () => { text.style.height = 'auto'; text.style.height = `${Math.min(150, text.scrollHeight + 2)}px`; };
    let told = 0; let quiet;
    const typing = (now) => { if (!now) { if (told) live.tell('typing', { conversation_id: v.id, on: false }); told = 0; return; } if (Date.now() - told > 3000) { told = Date.now(); live.tell('typing', { conversation_id: v.id, on: true }); } };
    text.addEventListener('input', () => { grow(); typing(!!text.value.trim()); clearTimeout(quiet); quiet = setTimeout(() => typing(false), 4000); });
    text.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(hover: hover)').matches) { e.preventDefault(); form.requestSubmit(); } else if (e.key === 'Escape' && reply) { reply = null; replyBar.replaceChildren(); } });
    text.addEventListener('paste', (e) => { const f = [...e.clipboardData.files]; if (f.length) { e.preventDefault(); files.add(f); } });
    async function deliver(m) {
      m.failed = null; if (m.node) redraw(m);
      const body = { conversation_id: v.id, body: m.body, files: m.send, reply_to: m.reply_to?.id, client_id: m.client_id };
      try { const r = await either('send', body, () => api.post(`/community/chat/${v.id}/messages`, body, { quiet: true })); if (!m.id) { Object.assign(m, r.message); redraw(m); } soon(); } catch (e) { m.failed = `Not sent. ${e.status ? e.message : 'There is no connection.'}`; redraw(m); }
    }
    const form = el('form.cn-send', { onsubmit: (e) => {
      e.preventDefault();
      const body = text.value.trim();
      if (files.busy()) return toast('Wait until the files are uploaded.', 'error');
      if (!body && !files.count()) return;
      const m = { client_id: newId(), created_at: new Date().toISOString().slice(0, 19).replace('T', ' '), sender: { id: me(), name: '' }, body, files: [], reactions: [], send: files.ids(), reply_to: reply ? { id: reply.id, name: reply.sender.name, body: reply.body.slice(0, 160) || 'File' } : null };
      text.value = ''; grow(); files.reset(); reply = null; replyBar.replaceChildren(); typing(false);
      place(m); toEnd(); deliver(m); text.focus();
    } }, replyBar, files.tray, el('div.cn-send-row', {}, files.button, files.chooser, text, el('button.btn.btn-primary.cn-send-btn', { type: 'submit', 'aria-label': 'Send', title: 'Send' }, icon('send'))));

    drawHead(); drawAll(messages);
    scroll.addEventListener('scroll', () => { if (scroll.scrollTop < 60) earlier(); if (atEnd()) jump.classList.add('hidden'); }, { passive: true });
    const seen = () => { live.tell('open', { conversation_id: document.hidden ? 0 : v.id }); if (!document.hidden) markRead(); };
    const poll = setInterval(() => { if (!scroll.isConnected) return stop(); if (!live.connected && !document.hidden) { catchUp(); soon(); } }, 8000);
    const typeTimers = new Map();
    const off = [
      live.on('message', ({ message }) => take(message)), live.on('message:deleted', ({ id, conversation_id }) => { if (conversation_id === v.id) gone(id); }),
      live.on('message:reactions', ({ id, conversation_id, reactions }) => { const m = conversation_id === v.id && msgs.find(x => x.id === id); if (m) { m.reactions = reactions; redraw(m); } }),
      live.on('read', ({ conversation_id, user_id, last_read_id }) => { const x = conversation_id === v.id && v.members?.find(y => y.id === user_id); if (x) { x.last_read_id = Math.max(x.last_read_id, last_read_id); msgs.forEach(drawTick); } }),
      live.on('typing', ({ conversation_id, user_id, name, on: now }) => { if (conversation_id !== v.id) return; clearTimeout(typeTimers.get(user_id)); if (now) { typers.set(user_id, name); typeTimers.set(user_id, setTimeout(() => { typers.delete(user_id); paintStatus(); }, 6000)); } else typers.delete(user_id); paintStatus(); }),
      live.on('presence', ({ user_id, online }) => { if (v.person?.id === user_id) v.online = online; const x = v.members?.find(y => y.id === user_id); if (x) x.online = online; paintStatus(); }),
      live.on('conversation:gone', ({ id }) => { if (id === v.id) left(); }), live.on('up', () => { seen(); catchUp(); }), live.on('blocks', () => reload())
    ];
    function stop() { if (!on) return; on = false; clearInterval(poll); off.forEach(f => f()); live.tell('open', { conversation_id: 0 }); typing(false); document.removeEventListener('visibilitychange', seen); window.removeEventListener('hashchange', stop); }
    document.addEventListener('visibilitychange', seen);
    window.addEventListener('hashchange', stop);
    return {
      stop, nodes: [head, el('div.cn-scrollwrap', {}, scroll, jump), v.can_send ? form : el('p.cn-cannot', { text: v.blocked_by_me ? 'You blocked this student. Unblock them in Settings to write.' : 'You cannot write to this student.' })],
      start() { const at = landed; landed = 0; requestAnimationFrame(() => { if (at) return find(at); const line = scroll.querySelector('.cn-new'); if (line && scroll.scrollHeight - line.offsetTop > scroll.clientHeight) line.scrollIntoView({ block: 'start' }); else toEnd(); }); seen(); if (matchMedia('(hover: hover)').matches) text.focus({ preventScroll: true }); }
    };
  }

  /* -------------------------------------------------------- the page */
  drawList();
  card.append(el('section.cn-listpane', { 'aria-label': 'Conversations' }, el('header.cn-list-head', {}, el('h2', { text: groups ? 'My groups' : 'Messages' }), el('span.cn-gap'), iconBtn('pencil', 'New message', newMessage), iconBtn('users', 'New group', newGroup)), el('div.cn-list-search', {}, search), listBox), pane);
  if (opening) show(opening); else pane.append(el('div.cn-pane-empty', {}, emptyState('chat', 'Choose a conversation', 'Or start a new one with a student you know.', el('button.btn.btn-primary', { type: 'button', onclick: newMessage }, icon('pencil'), 'New message'))));
  const page = frame({ active: groups ? '#/connect/messages?kind=groups' : '#/connect/messages', side: false, wide: true, main: card });
  if (current) page.classList.add('cn-talking');
  onPage(page, { message: soon, 'conversation:gone': soon, 'message:deleted': soon, up: soon });
  const fold = new MutationObserver(() => page.classList.toggle('cn-talking', card.classList.contains('is-open')));
  fold.observe(card, { attributes: true, attributeFilter: ['class'] });
  return page;
});
