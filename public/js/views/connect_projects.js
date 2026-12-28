/* MESKC CONNECT: Project Collaboration. */
import {
  el, icon, api, toast, confirmAction, emptyState, field, select, textarea, loading, failed, navigate, is, state,
  say, rich, act, fail, plural, when, face, nameLink, aboutPerson, personRow, moreMenu, report, removeDialog, ask, fileList, filePicker, frame, heading, outLink, hostOf, me, here, community, reload
} from './connect_common.js';
import { input, meter } from '../ui.js';

const STAGES = { open: ['badge-green', 'Open'], in_progress: ['badge-ink', 'In progress'], completed: ['badge-green', 'Completed'], closed: ['', 'Closed'] };
const LEVELS = { beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced' };
const stage = (p) => el(`span.badge${STAGES[p.stage][0] ? `.${STAGES[p.stage][0]}` : ''}`, { text: STAGES[p.stage][1] });
const teamText = (p) => (['completed', 'closed'].includes(p.stage) ? `Team of ${p.members}` : p.places ? `${p.members} of ${p.team_size} in the team, ${plural(p.places, 'place')} open` : `Team is full (${p.members})`);
const mine = (p) => (p.my_role === 'owner' ? ['badge-ink', 'Your project'] : p.my_role ? ['badge-ink', 'You are in the team'] : { pending: ['badge-ochre', 'Request sent'], declined: ['badge-clay', 'Request declined'] }[p.my_application]);
const skillList = (p) => el('div.tag-list', {}, p.skills.map(s => el(`span.badge${p.known.includes(s) ? '.badge-green' : ''}`, { title: p.known.includes(s) ? 'In your skills' : null }, p.known.includes(s) ? icon('check') : null, document.createTextNode(s))));
const matchText = (p) => (p.known.length && !p.my_role ? `You have ${p.known.length} of ${plural(p.skills.length, 'skill')} it needs` : '');

/** A project in a list, or inside a post (`small`). */
export function projectCard(p, small = false) {
  const status = mine(p);
  return el(`article.${small ? 'cn-inner' : 'card'}.cn-project`, {},
    el('div.cn-project-top', {}, el('div.eyebrow', { text: `${p.category} · ${LEVELS[p.difficulty]}` }), stage(p), status ? el(`span.badge.${status[0]}`, { text: status[1] }) : null),
    say(`h${small ? 3 : 2}.cn-title`, '').appendChild(say('a', p.title, { href: `#/connect/projects/${p.id}` })).parentNode,
    p.summary ? say('p.small.muted', p.summary) : null, skillList(p),
    p.stage === 'in_progress' || p.progress ? el('div.cn-progress', {}, meterPlain(p.progress), el('span', { text: `${p.progress}%` })) : null,
    el('div.cn-project-foot', {}, el('span.cn-by', {}, face(p.owner, 'xs'), nameLink(p.owner)), el('span.cn-sub', {}, icon('users'), teamText(p)), matchText(p) ? el('span.cn-sub.cn-match', {}, icon('sparkle'), matchText(p)) : null, el('span.cn-gap'),
      p.can_apply ? el('button.btn.btn-sm.btn-primary', { type: 'button', 'aria-label': `Ask to join ${p.title}`, onclick: () => applyDialog(p) }, 'Ask to join') : el('a.btn.btn-sm', { href: `#/connect/projects/${p.id}`, 'aria-label': `View ${p.title}`, text: p.waiting ? `View ${plural(p.waiting, 'request')}` : 'View' })));
}
const meterPlain = (v) => { const m = meter(v, 'Progress'); m.className = 'meter plain'; return m; };
function applyDialog(p) {
  const text = textarea('message', { maxlength: '1000', rows: '4', placeholder: 'What can you do in this project, and how much time do you have?' });
  ask({ title: 'Ask to join', label: 'Send request', body: [say('p.small.muted', `To ${p.owner.name}, about ${p.title}. ${matchText(p) ? `${matchText(p)}.` : ''}`), field('Your message', text)], send: async () => { const r = await api.post(`/community/projects/${p.id}/applications`, { message: text.value }); toast(r.message); reload(); } });
}

/* ----------------------------------------------------------------- list */
const VIEWS = () => [['open', 'All open'], ['joinable', 'Looking for people'], ...(is.student() ? [['mine', 'My projects'], ['requests', 'My requests']] : []), ['completed', 'Completed'], ['all', 'Everything']];
export const connectProjectsView = community(async ({ query }) => {
  const f = { view: VIEWS().some(([k]) => k === query.view) ? query.view : 'open', q: query.q || '', category: query.category || '', difficulty: query.difficulty || '', skill: query.skill || '', sort: query.sort || '' };
  const list = el('div.cn-feed'); const foot = el('div.cn-feed-foot', { role: 'status' }); const total = el('p.small.muted');
  const kinds = el('select', { 'aria-label': 'Category', onchange: (e) => { f.category = e.target.value; load(1); } });
  let turn = 0;
  async function load(page) {
    const my = ++turn;
    if (page === 1) list.replaceChildren(el('div.card.cn-skel', {}, el('div.skel.skel-title'), el('div.skel')), el('div.card.cn-skel', {}, el('div.skel.skel-title'), el('div.skel')));
    foot.replaceChildren();
    try {
      const d = await api.get(`/community/projects?${new URLSearchParams(Object.entries({ ...f, page }).filter(([, v]) => v))}`, { background: true });
      if (my !== turn) return;
      if (!kinds.children.length) kinds.append(...[['', 'All categories'], ...d.categories.map(c => [c, c])].map(([v, t]) => el('option', { value: v, text: t, selected: v === f.category })));
      if (page === 1) list.replaceChildren();
      list.append(...d.projects.map(p => projectCard(p)));
      total.textContent = d.total ? plural(d.total, 'project') : '';
      if (d.next) foot.append(el('button.btn.btn-block', { type: 'button', text: 'Show more projects', onclick: () => load(d.next) }));
      if (!list.childElementCount) foot.append(el('div.card', {}, f.q || f.category || f.difficulty || f.skill || f.sort === 'match' ? emptyState('search', 'No project matches', f.sort === 'match' ? 'Add skills to your profile, or try another order.' : 'Try fewer filters.')
        : { mine: emptyState('rocket', 'You are in no project yet', 'Publish an idea, or ask to join one that needs your skills.'), requests: emptyState('send', 'No requests', 'Projects you asked to join appear here until you are in the team.'), completed: emptyState('trophy', 'No finished projects yet', 'Projects appear here when their teams complete them.') }[f.view] || emptyState('rocket', 'No projects yet', is.student() ? 'Publish the first idea and find people to build it with.' : 'Projects appear here when students publish them.')));
    } catch (e) { if (my === turn) { list.replaceChildren(); foot.replaceChildren(failed(e, () => load(page))); } }
  }
  let timer;
  load(1);
  const pick = (key) => (e) => { f[key] = e.target.value; clearTimeout(timer); timer = setTimeout(() => load(1), key === 'q' ? 300 : 0); };
  return frame({ active: '#/connect/projects', main: [
    heading('Project collaboration', 'Publish an idea, find people with the right skills and build it together.', is.student() ? el('a.btn.btn-primary', { href: '#/connect/projects/new' }, icon('plus'), 'New project') : null),
    el('nav.subnav', { 'aria-label': 'Lists of projects' }, VIEWS().map(([k, label]) => el(`a.subnav-pill${f.view === k ? '.active' : ''}`, { href: `#/connect/projects?view=${k}`, 'aria-current': f.view === k ? 'page' : null, text: label }))),
    el('div.filters.filters-many', {}, input('q', { type: 'search', placeholder: 'Search by title, skill or owner', 'aria-label': 'Search projects', value: f.q, oninput: pick('q') }), kinds,
      select('difficulty', [['', 'Any difficulty'], ...Object.entries(LEVELS)], f.difficulty, { 'aria-label': 'Difficulty', onchange: pick('difficulty') }),
      select('sort', [['', 'Newest first'], ['popular', 'Most popular'], ...(is.student() ? [['match', 'Best for my skills']] : [])], f.sort, { 'aria-label': 'Order', onchange: pick('sort') })),
    total, list, foot] });
});

/* ----------------------------------------------------------- write, edit */
export const connectProjectFormView = community(async ({ params }) => {
  const id = params.id;
  const [{ categories }, detail] = await Promise.all([api.get('/community/projects?view=mine'), id ? api.get(`/community/projects/${encodeURIComponent(id)}`) : null]);
  const p = detail?.project;
  if (!is.student() || (p && !p.can_edit)) return frame({ active: '#/connect/projects', main: emptyState('lock', 'You cannot change this project', 'Only its owner can.', el('a.btn', { href: '#/connect/projects', text: 'All projects' })) });
  const v = p || { title: '', summary: '', description: '', category: '', difficulty: 'intermediate', team_size: 4, skills: [], github_url: '', links: [], files: [], applications_open: true };
  const c = {
    title: input('title', { maxlength: '120', value: v.title, required: '' }), summary: input('summary', { maxlength: '200', value: v.summary }), description: el('textarea', { name: 'description', maxlength: '6000', rows: '7' }),
    category: select('category', [['', 'Choose a category'], ...categories.map(x => [x, x])], v.category), difficulty: select('difficulty', Object.entries(LEVELS), v.difficulty),
    team_size: input('team_size', { type: 'number', min: '1', max: '20', value: String(v.team_size) }), skills: input('skills', { value: v.skills.join(', '), placeholder: 'Python, SQL, Figma' }), github_url: input('github_url', { type: 'url', value: v.github_url, placeholder: 'https://github.com/name/project' })
  };
  c.description.value = v.description;
  const links = el('div.stack-sm');
  const addLink = (l = {}, focus) => { const row = el('div.cn-linkrow', {}, input('link_label', { value: l.label || '', maxlength: '80', placeholder: 'Name', 'aria-label': 'Name of the link' }), input('link_address', { type: 'url', value: l.url || '', placeholder: 'https://', 'aria-label': 'Address of the link' }), el('button.icon-btn', { type: 'button', 'aria-label': 'Remove this link', onclick: () => { row.remove(); more.disabled = false; } }, icon('x'))); links.append(row); more.disabled = links.children.length >= 5; if (focus) row.querySelector('input').focus(); };
  const more = el('button.btn.btn-sm.btn-ghost', { type: 'button', onclick: () => addLink({}, true) }, icon('plus'), 'Add link');
  v.links.forEach(l => addLink(l));
  const files = filePicker({ files: v.files || [], label: 'Add document' });
  const open = el('input', { type: 'checkbox', name: 'applications_open', checked: v.applications_open });
  const share = el('input', { type: 'checkbox', name: 'share', checked: true });
  const error = el('div.notice.notice-error.hidden', { role: 'alert' });
  const send = el('button.btn.btn-primary', { type: 'submit', text: p ? 'Save changes' : 'Publish project' });
  const form = el('form.card.cn-form', { novalidate: '', onsubmit: async (e) => {
    e.preventDefault();
    if (files.busy()) return toast('Wait until the files are uploaded.', 'error');
    send.disabled = true; error.classList.add('hidden');
    const body = { ...Object.fromEntries(Object.entries(c).map(([k, n]) => [k, n.value])), team_size: Number(c.team_size.value), skills: c.skills.value.split(',').map(s => s.trim()).filter(Boolean), links: [...links.children].map(r => ({ label: r.children[0].value, url: r.children[1].value })).filter(l => l.url.trim()), files: files.ids(), applications_open: open.checked, ...(p ? {} : { share: share.checked }) };
    try { const r = await api[p ? 'put' : 'post'](`/community/projects${p ? `/${p.id}` : ''}`, body); toast(r.message); navigate(`/connect/projects/${r.project.id}`); } catch (x) { error.textContent = x.message; error.classList.remove('hidden'); error.scrollIntoView({ block: 'nearest' }); send.disabled = false; }
  } },
  field('Title', c.title), field('Short summary', c.summary, 'One sentence, shown in lists.'), field('Description', c.description, 'The problem, your idea, what is done and what help you need.'),
  el('div.cn-two', {}, field('Category', c.category), field('Difficulty', c.difficulty)), el('div.cn-two', {}, field('Skills needed', c.skills, 'Separate them with commas, up to 12.'), field('Team size', c.team_size, 'Including you, up to 20.')),
  field('GitHub repository', c.github_url, 'Optional.'), el('fieldset.cn-set', {}, el('legend', { text: 'Reference links' }), links, more), el('fieldset.cn-set', {}, el('legend', { text: 'Documents' }), files.tray, files.button, files.chooser),
  el('label.check', {}, open, el('span', { text: 'Take requests to join' })), p ? null : el('label.check', {}, share, el('span', { text: 'Also post it in the community feed' })),
  error, el('div.row.wrap.cn-form-foot', {}, send, el('a.btn', { href: p ? `#/connect/projects/${p.id}` : '#/connect/projects', text: 'Cancel' })));
  return frame({ active: '#/connect/projects', main: [heading(p ? 'Edit project' : 'New project', p ? null : 'Say clearly what you want to build and who you need.'), form] });
});

/* ------------------------------------------------------------- one project */
export const connectProjectView = community(async ({ params }) => {
  const { project } = await api.get(`/community/projects/${encodeURIComponent(params.id)}`);
  const host = el('div.cn-stack');
  /** Sends a change and draws the project as the server now has it. */
  const change = async (method, path, body) => { const r = await api[method](`/community/projects/${project.id}${path}`, body); toast(r.message); draw(r.project); return r; };
  const confirmChange = (title, message, label, ...args) => confirmAction({ title, message, confirmLabel: label, variant: 'danger', onConfirm: () => change(...args).catch((e) => { fail(e); return false; }) });
  const dialog = (title, label, fields, method, path, more = {}) => ask({ title, label, body: fields.map(x => x.node), send: () => change(method, path, { ...Object.fromEntries(fields.filter(x => x.key).map(x => [x.key, x.read()])), ...more }) });
  const words = (key, label, hint, rows = 4, max = 2000) => { const t = textarea(key, { rows: String(rows), maxlength: String(max) }); return { key, node: field(label, t, hint), read: () => t.value }; };
  const tick = (key, label, on) => { const i = el('input', { type: 'checkbox', name: key, checked: on }); return { key, node: el('label.check', {}, i, el('span', { text: label })), read: () => i.checked }; };

  const updateDialog = (p) => { const range = input('progress', { type: 'number', min: '0', max: '100', value: String(p.progress) }); dialog('Post an update', 'Post update', [words('body', 'What changed?', 'The team is told about it.', 4, 1000), { key: 'progress', node: field('Progress, in percent', range), read: () => range.value }], 'post', '/updates'); };
  const handOver = (p) => { const who = select('user_id', p.team.filter(t => t.team_role !== 'owner').map(t => [t.id, t.name])); dialog('Hand the project over', 'Hand over', [{ node: el('p.small.muted', { text: 'The new owner decides about the team and the project. You stay in the team.' }) }, { key: 'user_id', node: field('New owner', who), read: () => Number(who.value) }], 'put', '/owner'); };
  const answerDialog = (x, decision) => dialog(decision === 'accept' ? `Accept ${x.person.name}?` : `Decline ${x.person.name}?`, decision === 'accept' ? 'Accept' : 'Decline', [words('reply', 'Reply (optional)', 'The student sees this.', 3, 500)], 'put', `/applications/${x.id}`, { decision });

  function draw(p) {
    const owner = p.my_role === 'owner'; const live = ['open', 'in_progress'].includes(p.stage) && p.status === 'visible';
    const others = p.team.filter(t => t.team_role !== 'owner');
    const menu = moreMenu('More actions for this project', [
      p.can_edit ? ['pencil', 'Edit project', () => navigate(`/connect/projects/${p.id}/edit`)] : null,
      owner && others.length && p.status === 'visible' ? ['handshake', 'Hand over', () => handOver(p)] : null,
      owner && live ? ['stop', 'Close project', () => confirmChange('Close this project?', 'It stops taking requests and updates. You can open it again.', 'Close project', 'put', '/stage', { stage: 'closed' })] : null,
      owner && !live && p.status === 'visible' ? ['undo', 'Open again', () => change('put', '/stage', { stage: 'in_progress' }).catch(fail)] : null,
      p.my_role === 'member' && live ? ['logout', 'Leave the team', () => confirmChange('Leave this team?', 'You also leave the team chat. The owner is told.', 'Leave', 'post', '/leave', {}), 'danger'] : null,
      owner && !others.length && !p.past.length ? ['trash', 'Delete project', () => confirmAction({ title: 'Delete this project?', message: 'Its requests, updates and feed posts are deleted too. This cannot be undone.', confirmLabel: 'Delete', variant: 'danger', onConfirm: () => api.del(`/community/projects/${p.id}`).then(r => { toast(r.message); navigate('/connect/projects'); }).catch((e) => { fail(e); return false; }) }), 'danger'] : null,
      is.student() && !p.my_role ? ['flag', 'Report', () => report('project', p.id, 'project')] : null,
      p.can_moderate && p.status === 'visible' ? ['shield', 'Remove as moderator', () => removeDialog('project', p.id, 'project', reload), 'danger'] : null,
      p.can_moderate && p.status === 'removed' ? ['undo', 'Put back', () => api.post(`/community/manage/project/${p.id}/restore`, {}).then(r => { toast(r.message); reload(); }).catch(fail)] : null
    ]);
    const status = mine(p);
    host.replaceChildren(...[
      el('section.card.cn-project-hero', {},
        el('div.cn-project-top', {}, el('div.eyebrow', { text: `${p.category} · ${LEVELS[p.difficulty]}` }), stage(p), status ? el(`span.badge.${status[0]}`, { text: status[1] }) : null, el('span.cn-gap'), menu),
        say('h1.cn-title', p.title), p.summary ? say('p.muted', p.summary) : null,
        p.status === 'removed' ? el('div.notice.notice-warn', {}, el('b', { text: 'Removed by a moderator. ' }), document.createTextNode(`Reason: ${p.removed_reason}`)) : null,
        el('div.cn-progress', {}, meterPlain(p.progress), el('span', { text: `${p.progress}% done` })),
        el('div.cn-project-foot', {}, el('span.cn-by', {}, face(p.owner, 'sm'), el('span', {}, nameLink(p.owner), el('span.cn-sub', { text: 'Owner' }))), el('span.cn-sub', {}, icon('users'), teamText(p)), el('span.cn-sub', {}, icon('clock'), 'Started ', when(p.created_at, 'time'))),
        el('div.row.wrap.cn-form-foot', {},
          p.can_apply ? el('button.btn.btn-primary', { type: 'button', onclick: () => applyDialog(p) }, icon('send'), 'Ask to join') : null,
          p.application?.status === 'pending' ? el('button.btn', { type: 'button', text: 'Withdraw my request', onclick: () => confirmChange('Withdraw your request?', 'You can ask again later.', 'Withdraw', 'del', '/applications') }) : null,
          p.conversation_id ? el('a.btn.btn-accent', { href: `#/connect/messages/${p.conversation_id}` }, icon('chat'), 'Team chat') : null,
          p.my_role && live ? el('button.btn', { type: 'button', onclick: () => updateDialog(p) }, icon('activity'), 'Post an update') : null,
          owner && live ? el('button.btn', { type: 'button', onclick: () => dialog('Complete the project', 'Complete project', [words('outcome', 'What did you achieve?', 'Shown on the project and on the team\'s profiles.', 5), tick('share', 'Share the result in the community feed', true)], 'post', '/complete') }, icon('check-circle'), 'Mark as completed') : null,
          p.my_role && p.stage === 'completed' ? (p.in_showcase ? el('a.btn', { href: `#/projects/${p.in_showcase}` }, icon('trophy'), 'In your Project showcase') : el('button.btn.btn-accent', { type: 'button', onclick: () => dialog('Add to your Project showcase', 'Add to showcase', [{ node: el('p.small.muted', { text: 'An officer verifies it there. Verified projects are shown to recruiters if your profile is.' }) }, words('contribution', 'What was your part?', null, 4, 1000)], 'post', '/showcase') }, icon('trophy'), 'Add to my showcase')) : null),
        !p.can_apply && !p.my_role && !p.application && is.student() ? el('p.small.muted', { text: p.stage === 'completed' ? 'This project is finished.' : p.stage === 'closed' ? 'This project is closed.' : !p.places ? 'The team is full.' : 'The owner is not taking requests now.' }) : null,
        p.application?.status === 'declined' ? say('p.notice.notice-info', p.application.reply ? `The owner answered: ${p.application.reply}` : 'The owner declined your request.') : null),
      p.applications?.length ? el('section.card', {}, el('h2', { text: `Requests to join (${p.applications.filter(x => x.status === 'pending').length} waiting)` }), el('div.cn-requests', {}, p.applications.map(x => el('div.cn-request', {}, personRow(x.person, `${aboutPerson(x.person)}${x.status === 'declined' ? ' · Declined' : ''}`), rich(x.message, [], 'div.cn-text.small'), x.skills.length ? el('div.tag-list', {}, x.skills.map(s => el('span.badge', {}, document.createTextNode(s)))) : null,
        live ? el('div.row.wrap', {}, el('button.btn.btn-sm.btn-primary', { type: 'button', 'aria-label': `Accept ${x.person.name}`, text: x.status === 'declined' ? 'Accept after all' : 'Accept', onclick: () => answerDialog(x, 'accept') }), x.status === 'pending' ? el('button.btn.btn-sm', { type: 'button', 'aria-label': `Decline ${x.person.name}`, text: 'Decline', onclick: () => answerDialog(x, 'decline') }) : null) : null)))) : null,
      p.outcome ? el('section.card', {}, el('h2', { text: 'Result' }), rich(p.outcome)) : null,
      el('section.card', {}, el('h2', { text: 'About the project' }), rich(p.description), el('h3', { text: 'Skills needed' }), skillList(p), matchText(p) ? el('p.small.muted', { text: `${matchText(p)}.` }) : null,
        p.github_url || p.links.length ? [el('h3', { text: 'Links' }), el('ul.cn-lines', {}, p.github_url ? el('li', {}, icon('code'), outLink(p.github_url, 'GitHub repository')) : null, p.links.map(l => el('li', {}, icon('link'), outLink(l.url, l.label || hostOf(l.url)))))] : null,
        p.files.length ? [el('h3', { text: 'Documents' }), fileList(p.files)] : null),
      el('section.card', {}, el('h2', { text: 'Team' }), p.team.map(t => personRow(t, `${t.team_role === 'owner' ? 'Owner' : 'Member'} · ${t.department}`, owner && live && t.id !== me() ? el('button.btn.btn-sm', { type: 'button', 'aria-label': `Remove ${t.name} from the team`, text: 'Remove', onclick: () => confirmChange(`Remove ${t.name}?`, 'They leave the team and its chat, and are told about it.', 'Remove', 'del', `/team/${t.id}`) }) : null)),
        p.past.length ? el('p.small.muted', {}, 'Earlier members: ', document.createTextNode(p.past.map(t => t.name).join(', '))) : null),
      el('section.card', {}, el('h2', { text: 'Progress' }), p.updates.length ? el('ol.cn-updates', {}, p.updates.map(u => el('li', {}, el('div.cn-sub', {}, el('b', { text: `${u.progress}%` }), say('span', u.author || 'Former member'), when(u.created_at, 'time')), rich(u.body)))) : el('p.small.muted', { text: p.my_role && live ? 'No updates yet. Post one when something changes.' : 'No updates yet.' }))
    ].filter(Boolean));
  }
  draw(project);
  return frame({ active: '#/connect/projects', main: [el('a.cn-back', { href: '#/connect/projects' }, icon('arrow-left'), 'All projects'), host] });
});
