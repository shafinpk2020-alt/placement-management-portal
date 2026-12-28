/* MESKC CONNECT: moderation. Student moderators get reports, posts and channels;
   the placement cell also members, figures and the log. */
import {
  el, icon, api, toast, confirmAction, emptyState, field, select, textarea, failed, navigate,
  say, act, fail, plural, when, face, nameLink, aboutPerson, personRow, moreMenu, iconBtn, removeDialog, reasonDialog, ask, frame, heading, here, community, is
} from './connect_common.js';
import { input, date, dateTime } from '../ui.js';
import { kpi, chartCard, lineChart, barChart } from '../charts.js';
import { status } from '../components/connect_live.js';

const TABS = () => [['reports', 'Reports'], ['posts', 'Posts'], ['channels', 'Channels'], ...(here().staff ? [['members', 'Members'], ['activity', 'Activity'], ['log', 'Audit log']] : [])];
const KIND = { post: 'Post', comment: 'Comment', project: 'Project', message: 'Private message', member: 'Profile' };
const strip = (list, active, go, label) => el('div.seg.cn-seg', { role: 'group', 'aria-label': label }, list.map(([k, t]) => el(`button${k === active ? '.active' : ''}`, { type: 'button', 'aria-pressed': String(k === active), text: t, onclick: () => go(k) })));
const DAYS = [['1', '1 day'], ['3', '3 days'], ['7', '1 week'], ['30', '30 days'], ['90', '90 days'], ['', 'Until further notice']];
const suspendDialog = (p, body, done) => { const days = select('days', DAYS, '7'); reasonDialog({ title: `Suspend ${p.name}?`, hint: 'They cannot open MESKC CONNECT, read or write in it. The rest of the portal is not affected.', label: 'Suspend', extra: { node: field('For how long?', days), read: () => ({ days: days.value }) }, path: `/community/manage/members/${p.id}/suspend`, body, done }); };
const warnDialog = (p, body, done) => reasonDialog({ title: `Warn ${p.name}?`, hint: 'They get a notification with your reason.', label: 'Send warning', path: `/community/manage/members/${p.id}/warn`, body, done });

/** A list with a "show more" button. draw(data, page) returns nodes. */
function pages(address, draw, empty) {
  const list = el('div.cn-stack'); const foot = el('div.cn-feed-foot', { role: 'status' });
  let turn = 0;
  async function load(page = 1) {
    const my = ++turn; foot.replaceChildren(); if (page === 1) list.replaceChildren(el('div.skel'), el('div.skel'));
    try { const d = await api.get(address(page), { background: true }); if (my !== turn) return; if (page === 1) list.replaceChildren(); list.append(...draw(d).filter(Boolean)); if (d.next) foot.append(el('button.btn.btn-block', { type: 'button', text: 'Show more', onclick: () => load(d.next) })); if (!list.childElementCount) foot.append(el('div.card', {}, empty())); } catch (e) { if (my === turn) { list.replaceChildren(); foot.replaceChildren(failed(e, () => load(page))); } }
  }
  return { node: el('div', {}, list, foot), load };
}
const recount = () => status(true).then(s => document.querySelectorAll('[data-connect-reports]').forEach(b => { b.textContent = String(s.reports || 0); b.classList.toggle('hidden', !s.reports); })).catch(() => {});

/* ------------------------------------------------------------- reports */
function reportsTab() {
  let view = 'open';
  const bar = el('div');
  const list = pages((page) => `/community/manage/reports?status=${view}&page=${page}`, (d) => d.reports.map(reportCard), () => (view === 'open' ? emptyState('check-circle', 'Nothing to look at', 'Reports from students appear here.') : emptyState('inbox', 'Nothing here yet', view === 'actioned' ? 'Reports that led to a decision appear here.' : 'Dismissed reports appear here.')));
  const again = () => { list.load(); recount(); };
  const draw = () => { bar.replaceChildren(strip([['open', 'Open'], ['actioned', 'Action taken'], ['dismissed', 'Dismissed']], view, (k) => { view = k; draw(); }, 'Reports')); list.load(); };
  function reportCard(r) {
    const body = { type: r.type, id: r.id };
    const content = ['post', 'comment', 'project'].includes(r.type);
    const dismissDialog = () => { const note = textarea('note', { rows: '2', maxlength: '300' }); ask({ title: 'Dismiss the report?', label: 'Dismiss', body: [el('p.small.muted', { text: 'Nothing changes for the student. Those who reported it are told that it does not break the guidelines.' }), field('Note for the log (optional)', note)], send: async () => { const x = await api.post('/community/manage/reports/dismiss', { ...body, note: note.value }); toast(x.message); again(); } }); };
    return el('section.card.cn-report', {},
      el('div.cn-project-top', {}, el('span.badge.badge-ink', { text: KIND[r.type] }), el('span.badge.badge-clay', { text: plural(r.count, 'report') }), r.warnings ? el('span.badge.badge-ochre', { text: plural(r.warnings, 'earlier warning') }) : null, r.suspended ? el('span.badge.badge-clay', { text: 'Suspended' }) : null, el('span.cn-gap'), when(r.last_at)),
      r.person ? personRow(r.person) : null,
      say('blockquote.cn-excerpt', r.excerpt || 'No text'), !r.exists && content ? el('p.tiny.faint', { text: 'It is no longer visible. These are its words when it was reported.' }) : null,
      el('ul.cn-lines', {}, r.details.map(x => el('li', {}, icon('flag'), el('div', {}, say('b', x.reason), x.note ? say('span', `: ${x.note}`) : null, el('span.cn-sub', {}, x.by ? say('span', x.by) : null, when(x.at, 'time')))))),
      view === 'open' ? el('div.row.wrap.cn-form-foot', {}, r.link && r.type !== 'message' ? el('a.btn.btn-sm', { href: r.link, text: 'Open' }) : null,
        content && r.exists ? el('button.btn.btn-sm.btn-danger', { type: 'button', text: `Remove ${KIND[r.type].toLowerCase()}`, onclick: () => removeDialog(r.type, r.id, KIND[r.type].toLowerCase(), again) }) : null,
        here().staff && r.person?.role === 'student' ? [el('button.btn.btn-sm', { type: 'button', text: 'Warn', onclick: () => warnDialog(r.person, body, again) }), r.suspended ? null : el('button.btn.btn-sm', { type: 'button', text: 'Suspend', onclick: () => suspendDialog(r.person, body, again) })] : null,
        el('button.btn.btn-sm.btn-ghost', { type: 'button', text: 'Dismiss', onclick: dismissDialog })) : el('p.small.muted', {}, document.createTextNode(`${r.outcome || ''} · ${r.handled_by || ''}, `), when(r.handled_at, 'time')));
  }
  draw();
  return [bar, here().staff ? null : el('p.small.muted', { text: 'Reports about private messages and people go to the placement cell only.' }), list.node];
}

/* --------------------------------------------------------------- posts */
async function postsTab(query) {
  const { channels } = await api.get('/community/manage/channels');
  const f = { status: '', channel: '', kind: '', q: query.q || '' };
  const total = el('p.small.muted');
  const list = pages((page) => `/community/manage/posts?${new URLSearchParams(Object.entries({ ...f, page }).filter(([, v]) => v))}`, (d) => { total.textContent = plural(d.total, 'post'); return d.posts.map(row); }, () => emptyState('chat', 'No posts', 'Nothing matches this filter.'));
  const set = (k) => (e) => { f[k] = e.target.value; clearTimeout(timer); timer = setTimeout(() => list.load(), k === 'q' ? 300 : 0); };
  let timer;
  function row(p) {
    const put = (body) => api.put(`/community/manage/posts/${p.id}`, body).then(() => list.load()).catch(fail);
    const live = p.status === 'visible';
    return el('section.card.card-tight.cn-modrow', {}, face(p.author, 'sm'), el('div.cn-person-main', {}, say('a.cn-modtitle', p.title || p.body.slice(0, 120) || (p.poll ? 'Poll' : p.link_url || 'Post'), { href: `#/connect/posts/${p.id}` }), el('span.cn-sub', {}, say('span', `${p.author.name} · ${p.channel.name}`), when(p.created_at, 'time'), el('span', { text: `${plural(p.likes, 'like')}, ${plural(p.comments, 'comment')}` })),
      el('div.tag-list', {}, p.announcement ? el('span.badge.badge-ink', { text: 'Announcement' }) : null, p.pinned ? el('span.badge', { text: 'Pinned' }) : null, p.locked ? el('span.badge', { text: 'Comments closed' }) : null, p.reports ? el('span.badge.badge-ochre', { text: plural(p.reports, 'report') }) : null, live ? null : el('span.badge.badge-clay', { text: 'Removed' })), live ? null : say('p.small.muted', `Reason: ${p.removed_reason}`)),
    moreMenu('Actions for this post', [live ? ['pin', p.pinned ? 'Unpin' : 'Pin to the top', () => put({ pinned: !p.pinned })] : null, live ? ['lock', p.locked ? 'Open comments' : 'Close comments', () => put({ locked: !p.locked })] : null,
      live && p.can_moderate ? ['shield', 'Remove', () => removeDialog('post', p.id, 'post', () => list.load()), 'danger'] : null, !live && p.can_moderate ? ['undo', 'Put back', () => api.post(`/community/manage/post/${p.id}/restore`, {}).then(r => { toast(r.message); list.load(); }).catch(fail)] : null,
      !live && here().staff ? ['trash', 'Delete for good', () => confirmAction({ title: 'Delete this post for good?', message: 'The post, its comments and files are deleted. This cannot be undone.', confirmLabel: 'Delete', variant: 'danger', onConfirm: () => api.del(`/community/manage/posts/${p.id}`).then(r => { toast(r.message); list.load(); }).catch((e) => { fail(e); return false; }) }), 'danger'] : null]));
  }
  list.load();
  return [el('div.filters.filters-many', {}, input('q', { type: 'search', placeholder: 'Search text or author', 'aria-label': 'Search posts', value: f.q, oninput: set('q') }), select('status', [['', 'Visible and removed'], ['visible', 'Visible'], ['removed', 'Removed']], '', { 'aria-label': 'Status', onchange: set('status') }), select('channel', [['', 'All channels'], ...channels.map(c => [c.slug, c.name])], '', { 'aria-label': 'Channel', onchange: set('channel') }), select('kind', [['', 'All kinds'], ['reported', 'Reported'], ['announcements', 'Announcements'], ['pinned', 'Pinned']], '', { 'aria-label': 'Kind', onchange: set('kind') })), total, list.node];
}

/* ------------------------------------------------------------ channels */
async function channelsTab() {
  const box = el('div.cn-stack');
  let d;
  const load = async () => { d = await api.get('/community/manage/channels'); draw(); };
  const change = (work) => work.then(r => { toast(r.message); return load(); }).catch(fail);
  function editor(c) {
    const f = { name: input('name', { maxlength: '50', value: c?.name || '' }), description: input('description', { maxlength: '200', value: c?.description || '' }), category: select('category', d.categories, c?.category || d.categories[0]), icon: select('icon', d.icons.map(i => [i, i[0].toUpperCase() + i.slice(1)]), c?.icon || 'chat'), post_policy: select('post_policy', [['everyone', 'Every member'], ['moderators', 'Only moderators']], c?.post_policy || 'everyone') };
    ask({ title: c ? 'Edit channel' : 'New channel', label: c ? 'Save' : 'Create channel', body: [field('Name', f.name), field('Description', f.description), field('Usual category of its posts', f.category), el('div.cn-two', {}, field('Icon', f.icon), field('Who can post?', f.post_policy))], send: async () => { const body = Object.fromEntries(Object.entries(f).map(([k, n]) => [k, n.value])); const r = await api[c ? 'put' : 'post'](`/community/manage/channels${c ? `/${c.id}` : ''}`, body); toast(r.message); await load(); } });
  }
  function draw() {
    box.replaceChildren(el('div.row', {}, el('p.small.muted', { text: 'This is the order students see. A closed channel is hidden and keeps its posts.' }), el('span.cn-gap'), el('button.btn.btn-primary.btn-sm', { type: 'button', onclick: () => editor() }, icon('plus'), 'New channel')),
      ...d.channels.map((c, i) => el('section.card.card-tight.cn-modrow', {}, el('span.cn-channel-ico', {}, icon(c.icon)), el('div.cn-person-main', {}, say('a.cn-modtitle', c.name, { href: `#/connect/channels/${c.slug}` }), say('span.cn-sub', c.description), el('div.tag-list', {}, el('span.badge', { text: plural(c.posts, 'post') }), el('span.badge', { text: plural(c.followers, 'follower') }), c.post_policy === 'moderators' ? el('span.badge.badge-ink', { text: 'Moderators post' }) : null, c.is_active ? null : el('span.badge.badge-clay', { text: 'Closed' }))),
        iconBtn('arrow-up', `Move ${c.name} up`, act(async () => { await api.put(`/community/manage/channels/${c.id}/move`, { direction: 'up' }); await load(); }), { disabled: i === 0 }), iconBtn('arrow-down', `Move ${c.name} down`, act(async () => { await api.put(`/community/manage/channels/${c.id}/move`, { direction: 'down' }); await load(); }), { disabled: i === d.channels.length - 1 }),
        moreMenu(`Actions for ${c.name}`, [['pencil', 'Edit', () => editor(c)], c.is_active ? ['lock', 'Close', () => change(api.put(`/community/manage/channels/${c.id}`, { is_active: false }))] : ['undo', 'Open again', () => change(api.put(`/community/manage/channels/${c.id}`, { is_active: true }))],
          c.posts ? null : ['trash', 'Delete', () => confirmAction({ title: `Delete ${c.name}?`, message: 'The channel is empty. This cannot be undone.', confirmLabel: 'Delete', variant: 'danger', onConfirm: () => change(api.del(`/community/manage/channels/${c.id}`)) }), 'danger']]))));
  }
  await load();
  return [box];
}

/* ------------------------------------------------------------- members */
function membersTab(query) {
  const f = { view: 'all', q: query.q || '' };
  const bar = el('div'); const total = el('p.small.muted'); let timer;
  const list = pages((page) => `/community/manage/members?${new URLSearchParams(Object.entries({ ...f, page }).filter(([, v]) => v))}`, (d) => { total.textContent = plural(d.total, 'student'); return d.members.map(row); }, () => emptyState('users', 'Nobody here', f.q ? 'Try another name.' : { suspended: 'No student is suspended.', reported: 'No student has been reported.', moderators: 'Choose moderators from the list of all members.', left: 'Nobody has left the community.' }[f.view] || 'Students appear here when they join.'));
  const again = () => { list.load(); recount(); };
  const draw = () => { bar.replaceChildren(strip([['all', 'All'], ['reported', 'Reported'], ['suspended', 'Suspended'], ['moderators', 'Moderators'], ['left', 'Left']], f.view, (k) => { f.view = k; draw(); }, 'Members')); list.load(); };
  const mod = (p, on) => confirmAction({ title: on ? `Make ${p.name} a moderator?` : `Remove ${p.name} as moderator?`, message: on ? 'They can remove posts, comments and projects, see reports about them, and manage channels. They cannot see private messages, warn or suspend anyone.' : 'They keep their normal access to the community.', confirmLabel: on ? 'Make moderator' : 'Remove', variant: on ? 'primary' : 'danger', onConfirm: () => api.put(`/community/manage/members/${p.id}/moderator`, { on }).then(r => { toast(r.message); list.load(); }).catch((e) => { fail(e); return false; }) });
  const row = (m) => el('section.card.card-tight.cn-modrow', {}, face(m.person, 'md'), el('div.cn-person-main', {}, nameLink(m.person, '.cn-modtitle'), el('span.cn-sub', { text: `${aboutPerson(m.person)} · Joined ${date(m.joined_at)}${m.last_seen_at ? ` · Last seen ${date(m.last_seen_at)}` : ''}` }),
    el('div.tag-list', {}, el('span.badge', { text: plural(m.posts, 'post') }), el('span.badge', { text: plural(m.comments, 'comment') }), m.person.moderator ? el('span.badge.badge-ink', { text: 'Moderator' }) : null, m.reporters ? el('span.badge.badge-ochre', { text: `Reported by ${plural(m.reporters, 'student')}` }) : null, m.warnings ? el('span.badge.badge-ochre', { text: plural(m.warnings, 'warning') }) : null, m.left_at ? el('span.badge', { text: `Left ${date(m.left_at)}` }) : null, m.suspended ? el('span.badge.badge-clay', { text: m.suspended_until ? `Suspended until ${dateTime(m.suspended_until)}` : 'Suspended' }) : null), m.suspended ? say('p.small.muted', `Reason: ${m.suspended_reason}`) : null),
  moreMenu(`Actions for ${m.person.name}`, [['quote', 'See posts', () => navigate(`/connect/manage?tab=posts&q=${encodeURIComponent(m.person.name)}`)], ['bell', 'Warn', () => warnDialog(m.person, {}, again)], is.admin() && !m.left_at && !m.suspended ? ['shield', m.person.moderator ? 'Remove as moderator' : 'Make moderator', () => mod(m.person, !m.person.moderator)] : null,
    m.suspended ? ['undo', 'End suspension', () => api.post(`/community/manage/members/${m.person.id}/reinstate`, {}).then(r => { toast(r.message); again(); }).catch(fail)] : ['ban', 'Suspend', () => suspendDialog(m.person, {}, again), 'danger']]));
  draw();
  return [bar, el('div.filters', {}, input('q', { type: 'search', placeholder: 'Name or department', 'aria-label': 'Search members', value: f.q, oninput: (e) => { f.q = e.target.value.trim(); clearTimeout(timer); timer = setTimeout(() => list.load(), 300); } })), total, list.node];
}

/* ------------------------------------------------------ activity, log */
async function activityTab(query) {
  const days = ['7', '90'].includes(query.days) ? query.days : '30';
  const d = await api.get(`/community/manage/analytics?days=${days}`);
  const t = d.totals; const go = (tab) => `#/connect/manage?tab=${tab}`;
  const series = [{ label: 'Posts', color: 'var(--series-1)' }, { label: 'Comments', color: 'var(--series-2)' }, { label: 'Messages', color: 'var(--series-3)' }];
  const some = d.trend.some(x => x.posts + x.comments + x.messages);
  const points = d.trend.map(x => ({ label: new Date(x.day).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }), values: [x.posts, x.comments, x.messages] }));
  return [strip([['7', '7 days'], ['30', '30 days'], ['90', '90 days']], days, (k) => navigate(`/connect/manage?tab=activity&days=${k}`), 'Period'),
    el('div.kpis.cn-kpis', {},
      kpi({ glyph: 'users', label: 'Members', value: t.members, detail: `Of ${plural(t.students, 'student')}, ${t.new_members} new`, href: go('members') }),
      kpi({ glyph: 'activity', label: 'Active members', value: t.active, detail: `In ${days} days, ${d.online} online now`, tone: 'green', href: '#/connect/people' }),
      kpi({ glyph: 'chat', label: 'Posts', value: t.posts, detail: `${plural(t.comments, 'comment')}, ${plural(t.likes, 'like')}`, tone: 'violet', href: go('posts') }),
      kpi({ glyph: 'rocket', label: 'Projects', value: t.projects, detail: `${t.projects_done} completed, ${t.in_teams} joined a team`, tone: 'amber', href: '#/connect/projects?view=all' }),
      kpi({ glyph: 'flag', label: 'Open reports', value: t.open_reports, detail: `${t.removed} posts removed so far`, tone: 'amber', href: go('reports') }),
      kpi({ glyph: 'ban', label: 'Suspended', value: t.suspended, detail: 'Students without access', href: go('members') })),
    chartCard({ title: 'Activity per day', hint: 'Messages are counted only. Their text is never shown here.', empty: some ? null : { icon: 'chart', title: 'No activity yet', text: 'Posts, comments and messages appear here.' }, chart: some ? lineChart(points, { series, describe: 'Posts, comments and messages per day' }) : null, keys: series.map(s => ({ ...s, line: true })), table: { head: ['Day', 'Posts', 'Comments', 'Messages'], rows: points.map(p => [p.label, ...p.values]) } }),
    el('div.grid-2', {},
      chartCard({ title: 'Posts by channel', empty: d.channels.some(c => c.posts) ? null : { icon: 'hash', title: 'No posts yet', text: 'Channels with posts in this period appear here.' }, chart: barChart(d.channels.map(c => ({ label: c.name, values: [c.posts], onSelect: () => navigate(`/connect/channels/${c.slug}`) })), { series: [{ label: 'posts', color: 'var(--series-1)' }], describe: 'Posts by channel' }), table: { head: ['Channel', 'Posts'], rows: d.channels.map(c => [c.name, c.posts]) } }),
      el('section.card', {}, el('h3', { text: 'Most engaging posts' }), d.top.length ? el('ul.cn-lines', {}, d.top.map(p => el('li', {}, el('div', {}, say('a', p.title || 'Post', { href: `#/connect/posts/${p.id}` }), say('span.cn-sub', `${p.author} · ${plural(p.likes, 'like')}, ${plural(p.comments, 'comment')}, ${plural(p.views, 'reader')}`))))) : el('p.small.muted', { text: 'No posts in this period.' })))];
}
function logTab() {
  const list = pages((page) => `/community/manage/log?page=${page}`, (d) => [d.entries.length ? el('section.card', {}, el('ul.cn-lines', {}, d.entries.map(x => el('li', {}, icon('clipboard'), el('div', {}, say('span', x.summary), el('span.cn-sub', {}, say('span', `${x.actor || 'Former member'} (${x.actor_role === 'student' ? 'student moderator' : x.actor_role})`), el('time', { text: dateTime(x.created_at) }))))))) : null], () => emptyState('clipboard', 'Nothing logged yet', 'Every decision by a moderator is written here.'));
  list.load();
  return [el('p.small.muted', { text: 'Also part of the portal\'s activity log.' }), list.node];
}

export const connectManageView = community(async ({ query }) => {
  if (!here().moderator) return frame({ active: '', main: emptyState('lock', 'For moderators only', 'Ask the placement cell if you would like to help.', el('a.btn', { href: '#/connect', text: 'Community home' })) });
  const tab = TABS().some(([k]) => k === query.tab) ? query.tab : 'reports';
  const body = await { reports: reportsTab, posts: postsTab, channels: channelsTab, members: membersTab, activity: activityTab, log: logTab }[tab](query);
  return frame({ active: '#/connect/manage', side: false, main: [heading('Moderation', here().staff ? 'Reports, members and channels of MESKC CONNECT. Every decision is logged, and the student is told why.' : 'You help to keep the community friendly. Every decision is logged.'),
    el('nav.subnav', { 'aria-label': 'Moderation' }, TABS().map(([k, t]) => el(`a.subnav-pill${k === tab ? '.active' : ''}`, { href: `#/connect/manage?tab=${k}`, 'aria-current': k === tab ? 'page' : null }, t, k === 'reports' && here().reports ? el('span.pill', { 'data-connect-reports': '', text: String(here().reports) }) : null))), body] });
});
