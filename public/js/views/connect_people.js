/* MESKC CONNECT: people, profiles, the leaderboard and settings. */
import {
  el, icon, api, toast, confirmAction, emptyState, field, select, failed, navigate, is, state,
  say, rich, act, fail, plural, when, face, badges, aboutPerson, personRow, connectButton, messagePerson, moreMenu, report, frame, heading, me, here, community, reload, guidelineList, outLink
} from './connect_common.js';
import { input, date } from '../ui.js';
import { projectCard } from './connect_projects.js';
import { postCard } from './connect_feed.js';
import { status } from '../components/connect_live.js';
import { homeData } from './connect_common.js';

const tags = (list, spec = 'span.badge') => el('div.tag-list', {}, list.map(s => say(spec, s)));
const tabs = (list, active) => el('nav.subnav', { 'aria-label': 'Lists' }, list.map(([href, label, n]) => el(`a.subnav-pill${href === active ? '.active' : ''}`, { href, 'aria-current': href === active ? 'page' : null }, label, n ? el('span.pill', { text: String(n) }) : null)));

function personCard(p, why) {
  return el('article.card.card-tight.cn-personcard', {}, el('div.cn-personcard-top', {}, face(p, 'md', p.online), el('div', {}, el('h2', {}, say('a', p.name, { href: `#/connect/people/${p.id}` })), say('span.cn-sub', aboutPerson(p)), el('div', {}, badges(p)))),
    p.headline ? say('p.small', p.headline) : null, why ? el('p.small.cn-match', {}, icon('sparkle'), say('span', why)) : null, p.skills.length ? tags(p.skills.slice(0, 5)) : null,
    el('div.row.wrap', {}, is.student() ? connectButton(p) : null, el('a.btn.btn-sm', { href: `#/connect/people/${p.id}`, 'aria-label': `Profile of ${p.name}`, text: 'Profile' })));
}
export const connectPeopleView = community(async ({ query }) => {
  const VIEWS = [['all', 'Everyone'], ...(is.student() ? [['connections', 'My connections'], ['requests', 'Requests']] : []), ['online', 'Online now']];
  const f = { view: VIEWS.some(([k]) => k === query.view) ? query.view : 'all', q: query.q || '', department: query.department || '' };
  const list = el('div.cn-people'); const foot = el('div.cn-feed-foot', { role: 'status' }); const total = el('p.small.muted'); const strip = el('div');
  const paint = (n) => strip.replaceChildren(tabs(VIEWS.map(([k, label]) => [`#/connect/people?view=${k}`, label, k === 'requests' ? n : 0]), `#/connect/people?view=${f.view}`));
  paint(0);
  let turn = 0; let timer;
  async function load(page) {
    const my = ++turn; foot.replaceChildren();
    if (page === 1) list.replaceChildren(...[1, 2, 3, 4].map(() => el('div.skel.skel-block')));
    try {
      const d = await api.get(`/community/people?${new URLSearchParams(Object.entries({ ...f, page }).filter(([, v]) => v))}`, { background: true });
      if (my !== turn) return;
      if (page === 1) list.replaceChildren();
      list.append(...d.people.map(p => personCard(p)));
      paint(d.requests); total.textContent = d.total ? plural(d.total, 'student') : '';
      if (d.next) foot.append(el('button.btn.btn-block', { type: 'button', text: 'Show more people', onclick: () => load(d.next) }));
      if (!list.childElementCount) foot.append(el('div.card', {}, f.q || f.department ? emptyState('search', 'Nobody found', 'Try another name, skill or department.') : { connections: emptyState('users', 'No connections yet', 'Send a request to students you know or would like to work with.'), requests: emptyState('inbox', 'No requests', 'Requests to connect with you appear here.'), online: emptyState('users', 'Nobody else is online', 'Come back a little later.') }[f.view] || emptyState('users', 'You are the first one here', 'Tell your classmates to join MESKC CONNECT.')));
    } catch (e) { if (my === turn) { list.replaceChildren(); foot.replaceChildren(failed(e, () => load(page))); } }
  }
  load(1);
  const set = (k) => (e) => { f[k] = e.target.value; clearTimeout(timer); timer = setTimeout(() => load(1), k === 'q' ? 300 : 0); };
  const hints = el('div');
  if (is.student() && f.view === 'all' && !f.q) api.get('/community/people/suggested', { background: true }).then(d => { if (d.people.length) hints.replaceChildren(el('section.cn-stack', {}, el('h2', { text: 'Suggested for you' }), el('div.cn-people', {}, d.people.slice(0, 4).map(p => personCard(p, p.why))), el('h2', { text: 'All members' }))); }).catch(() => {});
  return frame({ active: '#/connect/people', main: [heading('People', 'Find students by name, skill, interest or department.'), strip,
    el('div.filters', {}, input('q', { type: 'search', placeholder: 'Name, skill or interest', 'aria-label': 'Search people', value: f.q, oninput: set('q') }), select('department', [['', 'All departments'], ...state.meta.departments.map(d => [d, d])], f.department, { 'aria-label': 'Department', onchange: set('department') })), hints, total, list, foot] });
});

export const connectProfileView = community(async ({ params }) => {
  const { profile: p } = await api.get(`/community/people/${encodeURIComponent(params.id)}`);
  const own = p.id === me();
  const block = (on) => api[on ? 'put' : 'del'](`/community/people/${p.id}/block`, on ? {} : undefined).then(r => { toast(r.message); homeData(true).catch(() => {}); reload(); });
  if (p.blocked) return frame({ active: '#/connect/people', main: el('div.card', {}, emptyState('ban', `You blocked ${p.name}`, 'You do not see each other\'s posts, comments and messages.', el('button.btn', { type: 'button', text: 'Unblock', onclick: act(() => block(false)) }))) });
  const menu = moreMenu('More actions for this profile', [
    is.student() && !own && p.relation === 'connected' ? ['x', 'End connection', () => api.del(`/community/people/${p.id}/connect`).then(reload).catch(fail)] : null,
    is.student() && !own ? ['flag', 'Report', () => report('member', p.id, 'profile')] : null,
    is.student() && !own ? ['ban', 'Block', () => confirmAction({ title: `Block ${p.name}?`, message: 'You will not see each other in the community, and your connection ends. They are not told. In a shared group or project, their messages are hidden from you.', confirmLabel: 'Block', variant: 'danger', onConfirm: () => block(true).catch((e) => { fail(e); return false; }) }), 'danger'] : null,
    here().staff ? ['shield', 'Open in Moderation', () => navigate(`/connect/manage?tab=members&q=${encodeURIComponent(p.name)}`)] : null
  ]);
  const card = (title, ...body) => el('section.card', {}, el('h2', { text: title }), body);
  const certs = p.certificates.length || p.claimed_certifications.length;
  return frame({ active: '#/connect/people', main: [
    el('a.cn-back', { href: '#/connect/people' }, icon('arrow-left'), 'People'),
    el('section.card.cn-profile', {}, el('div.cn-profile-cover', { 'aria-hidden': 'true' }), el('div.cn-profile-top', {}, face(p, 'xl', own ? undefined : p.online), el('div.cn-profile-who', {}, say('h1', p.name), say('p.muted', aboutPerson(p)), p.headline ? say('p', p.headline) : null, el('div.tag-list', {}, badges(p), p.target_role ? el('span.badge', {}, icon('target'), document.createTextNode(p.target_role)) : null)),
      el('div.row.wrap.cn-profile-acts', {}, own ? [el('a.btn', { href: '#/profile' }, icon('pencil'), 'Edit my profile'), el('a.btn', { href: '#/connect/settings' }, icon('settings'), 'Settings')] : is.student() ? [connectButton(p, 'btn'), p.can_message ? el('button.btn', { type: 'button', onclick: messagePerson(p.id) }, icon('chat'), 'Message') : null] : null, menu)),
    p.suspended ? say('p.notice.notice-warn', `Suspended${p.suspended.until ? ` until ${date(p.suspended.until)}` : ''}. Reason: ${p.suspended.reason}`) : null,
    el('dl.cn-counts', {}, [['Posts', p.counts.posts], ['Comments', p.counts.comments], ['Helpful answers', p.counts.helpful], ['Connections', p.counts.connections], ...(own || p.show_ranking ? [['Points', p.points]] : [])].map(([k, v]) => el('div', {}, el('dt', { text: k }), el('dd', { text: String(v) }))))),
    p.about || p.github || p.linkedin ? card('About', p.about ? rich(p.about) : null, p.github || p.linkedin ? el('div.row.wrap.cn-links', {}, p.github ? el('span', {}, icon('code'), outLink(p.github, 'GitHub')) : null, p.linkedin ? el('span', {}, icon('link'), outLink(p.linkedin, 'LinkedIn')) : null, p.links_hidden ? el('span.badge', { text: 'Hidden from others' }) : null) : null) : null,
    p.skills.length || p.interests.length ? card('Skills and interests', p.skills.length ? tags(p.skills, 'span.badge.badge-ink') : null, p.interests.length ? [el('h3', { text: 'Interests' }), tags(p.interests)] : null) : own ? card('Skills and interests', el('p.small.muted', {}, 'Add them to ', el('a', { href: '#/profile', text: 'your profile' }), ' to get better suggestions.')) : null,
    p.projects.length ? el('section.cn-stack', {}, el('h2', { text: 'Collaboration history' }), p.projects.map(x => projectCard(x))) : null,
    p.verified_projects.length ? card('Verified projects', el('ul.cn-lines', {}, p.verified_projects.map(x => el('li', {}, icon('shield'), el('div', {}, say('b', x.title), say('span.cn-sub', [x.category, x.completion_date && date(x.completion_date)].filter(Boolean).join(' · ')), x.github_url || x.live_demo_url ? el('div.row.wrap.small', {}, x.github_url ? outLink(x.github_url, 'GitHub') : null, x.live_demo_url ? outLink(x.live_demo_url, 'Live demo') : null) : null))))) : null,
    certs ? card('Achievements and certificates', p.certificates.length ? el('ul.cn-lines', {}, p.certificates.map(x => el('li', {}, icon('award'), el('div', {}, say('b', x.title), el('span.cn-sub', { text: `${x.kind}, ${date(x.date)} · ` }), el('a.small', { href: x.link, text: 'Verify' }))))) : null, p.claimed_certifications.length ? [el('h3', { text: 'Listed by the student' }), tags(p.claimed_certifications), el('p.tiny.faint', { text: 'The college has not checked these.' })] : null) : null,
    p.achievements.length ? el('section.cn-stack', {}, el('h2', { text: 'Shared achievements' }), p.achievements.map(x => postCard(x))) : null,
    p.contributions.length ? card('Contributions', contributionList(p.contributions)) : null
  ] });
});
const contributionList = (list) => el('ul.cn-lines.cn-points', {}, list.map(c => el('li', {}, el('b.cn-plus', { text: `+${c.points}` }), el('div', {}, el('span', { text: c.label }), c.subject ? say('a.cn-sub', c.subject, { href: c.link }) : null), when(c.created_at))));

/* --------------------------------------------------------- leaderboard */
export const connectLeaderboardView = community(async ({ query }) => {
  const period = query.period === 'all' ? 'all' : 'month';
  const d = await api.get(`/community/leaderboard?period=${period}`);
  return frame({ active: '#/connect/leaderboard', main: [heading('Leaderboard', 'Points come from what others found useful, not from how much you post.'),
    tabs([['#/connect/leaderboard', 'This month'], ['#/connect/leaderboard?period=all', 'All time']], `#/connect/leaderboard${period === 'all' ? '?period=all' : ''}`),
    el('section.card', {}, d.leaders.length ? el('ol.cn-board', {}, d.leaders.map(l => el(`li${l.person.id === me() ? '.me' : ''}`, {}, el(`b.cn-place${l.place < 4 ? `.p${l.place}` : ''}`, { text: String(l.place) }), personRow(l.person, [aboutPerson(l.person), l.helpful && plural(l.helpful, 'helpful answer'), l.projects && plural(l.projects, 'project contribution')].filter(Boolean).join(' · ')), el('b.cn-score', { text: plural(l.points, 'point') }))))
      : emptyState('trophy', 'No points yet', period === 'month' ? 'Nobody has earned points this month.' : 'Help somebody, share a useful resource or join a project to earn the first ones.')),
    d.me ? el('section.card', {}, el('h2', { text: `My contributions: ${plural(d.me.points, 'point')}` }), d.me.shown ? null : el('p.small.muted', {}, 'You are hidden from the leaderboard. Change this in ', el('a', { href: '#/connect/settings', text: 'Settings' }), '.'), d.me.history.length ? contributionList(d.me.history) : el('p.small.muted', { text: 'You have not earned points yet.' })) : null,
    el('section.card', {}, el('h2', { text: 'How points work' }), el('ul.cn-lines.cn-points', {}, d.rules.map(r => el('li', {}, el('b.cn-plus', { text: `+${r.points}` }), el('div', {}, el('span', { text: r.label }), el('span.cn-sub', { text: r.how }))))),
      el('p.small.muted', { text: `Each contribution counts once, with at most ${d.day_limit} points a day. Your own likes and comments do not count, two people can only help each other's score a few times a month, and points go when the post is deleted or removed.` }))] });
});

/* ------------------------------------------------------------ settings */
export const connectSettingsView = community(async () => {
  if (!is.student()) return frame({ active: '', main: emptyState('settings', 'Nothing to set', 'These settings are for students.') });
  const s = await api.get('/community/settings');
  const put = (body) => api.put('/community/settings', body);
  /** Each switch saves by itself; it goes back when the server says no. */
  const toggle = (key, label, hint) => { const i = el('input', { type: 'checkbox', name: key, checked: s[key], onchange: async () => { try { await put({ [key]: i.checked }); toast('Saved.'); } catch (e) { i.checked = !i.checked; fail(e); } } }); return el('label.cn-switch', {}, el('span', {}, el('b', { text: label }), hint ? el('span.cn-sub', { text: hint }) : null), i); };
  const line = input('headline', { maxlength: '100', value: s.headline, placeholder: 'For example: Learning cloud, looking for a project team' });
  const write = select('allow_messages', [['everyone', 'Any member'], ['connections', 'Only my connections'], ['nobody', 'Nobody']], s.allow_messages, { onchange: () => put({ allow_messages: write.value }).then(() => toast('Saved.')).catch(fail) });
  const blocked = el('div');
  const drawBlocked = () => blocked.replaceChildren(s.blocked.length ? el('div.cn-stack', {}, s.blocked.map(p => personRow({ ...p, online: undefined }, null, el('button.btn.btn-sm', { type: 'button', 'aria-label': `Unblock ${p.name}`, text: 'Unblock', onclick: act(async () => { await api.del(`/community/people/${p.id}/block`); s.blocked = s.blocked.filter(x => x !== p); drawBlocked(); }) })))) : el('p.small.muted', { text: 'You have blocked nobody.' }));
  drawBlocked();
  return frame({ active: '#/connect/settings', main: [heading('Community settings', `You joined on ${date(s.joined_at)}.`),
    s.warnings ? el('p.notice.notice-warn', { text: `You have had ${plural(s.warnings, 'warning')} from the moderators. Read the guidelines below.` }) : null,
    el('section.card', {}, el('h2', { text: 'Profile' }), el('form.cn-inline', { onsubmit: (e) => { e.preventDefault(); put({ headline: line.value }).then(() => toast('Saved.')).catch(fail); } }, field('Headline', line, 'One line under your name.'), el('button.btn', { type: 'submit', text: 'Save' })), el('p.small.muted', {}, 'Your photo, skills, interests and links come from ', el('a', { href: '#/profile', text: 'your portal profile' }), '.')),
    el('section.card', {}, el('h2', { text: 'Privacy' }), field('Who can start a conversation with you?', write), toggle('show_online', 'Show when I am online'), toggle('show_links', 'Show my GitHub and LinkedIn links'), toggle('show_ranking', 'Show my points and place on the leaderboard')),
    el('section.card', {}, el('h2', { text: 'Notifications' }), el('p.small.muted', { text: 'They appear under the bell, with the rest of the portal\'s notifications. Decisions by moderators are always sent.' }), toggle('notify_comments', 'Comments and replies'), toggle('notify_likes', 'Likes and shares'), toggle('notify_mentions', 'Mentions'), toggle('notify_connections', 'Connection requests'), toggle('notify_projects', 'Project requests and updates'), toggle('notify_messages', 'Private messages'), toggle('notify_groups', 'Group and team messages'), toggle('notify_announcements', 'Community announcements')),
    el('section.card', {}, el('h2', { text: 'Blocked students' }), blocked),
    el('section.card', {}, el('h2', { text: 'Community guidelines' }), guidelineList()),
    el('section.card', {}, el('h2', { text: 'Leave MESKC CONNECT' }), el('p.small.muted', { text: 'Your profile disappears from the community and you get no more messages or notifications from it. Posts and messages you wrote stay until you delete them, so delete them first if you want them gone. You can join again at any time.' }),
      el('button.btn.btn-danger', { type: 'button', text: 'Leave the community', onclick: () => confirmAction({ title: 'Leave MESKC CONNECT?', message: 'Your posts stay. Requests that are waiting are withdrawn.', confirmLabel: 'Leave', variant: 'danger', onConfirm: async () => { try { const r = await api.post('/community/leave', {}); toast(r.message); await status(true); navigate('/connect'); reload(); } catch (e) { fail(e); return false; } } }) }))] });
});
