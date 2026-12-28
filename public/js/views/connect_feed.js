/* MESKC CONNECT: the feed, posts, polls, comments, channels, saved posts and search. */
import {
  el, icon, api, toast, confirmAction, emptyState, field, select, textarea, loading, failed, navigate, is, state, onPage, modal,
  say, rich, act, fail, plural, when, face, nameLink, badges, aboutPerson, personRow, connectButton, moreMenu, iconBtn, report, removeDialog, ask, fileList, filePicker, mentions, frame, heading, homeData, panels,
  outLink, hostOf, me, here, community, reload
} from './connect_common.js';
import { input } from '../ui.js';
import { projectCard } from './connect_projects.js';

let channelCache = null;
export const channels = async (fresh) => (channelCache = !channelCache || fresh || channelCache.who !== me() ? { who: me(), list: (await api.get('/community/channels')).channels } : channelCache).list;

/* ------------------------------------------------------------- composer */
/** Writes or changes a post. `post` is the one being changed. */
function composer({ list, channel, post, done, cancel }) {
  const open = list.filter(c => c.can_post || c.slug === post?.channel.slug);
  if (!open.length) return el('p.small.muted', { text: 'Only moderators can post here.' });
  const first = open.find(c => c.slug === (post?.channel.slug || channel)) || open[0];
  const where = select('channel', open.map(c => [c.slug, c.name]), first.slug, { onchange: () => { if (!touched) kind.value = open.find(c => c.slug === where.value).category; } });
  let touched = !!post;
  const kind = select('category', here().categories, post?.category || first.category, { onchange: () => { touched = true; } });
  const title = input('title', { maxlength: '140', placeholder: 'Title (optional)', 'aria-label': 'Title', value: post?.title || '' });
  const text = el('textarea', { name: 'body', maxlength: '6000', rows: '4', placeholder: 'Share a question, an idea, a resource or good news. Use #hashtags for topics and @ to mention someone.', 'aria-label': 'Text' });
  text.value = post?.body || '';
  const names = mentions(text, post?.mentions);
  const link = input('link_url', { type: 'url', maxlength: '500', placeholder: 'https://', value: post?.link_url || '' });
  const linkBox = el(`div${post?.link_url ? '' : '.hidden'}`, {}, field('Link', link));
  const poll = pollFields();
  const announce = el('input', { type: 'checkbox', name: 'announcement', onchange: () => { pin.disabled = !announce.checked; } });
  const pin = el('input', { type: 'checkbox', name: 'pinned', disabled: true });
  const send = el('button.btn.btn-primary', { type: 'submit' }, post ? 'Save' : 'Post');
  const error = el('div.notice.notice-error.hidden', { role: 'alert' });
  const count = el('span.tiny.faint');
  const files = filePicker({ files: post?.files || [], onchange: () => check() });
  function check() { send.disabled = files.busy(); count.textContent = text.value.length > 5000 ? `${6000 - text.value.length} characters left` : ''; }
  text.addEventListener('input', check);
  const toggle = (box, focus) => () => { box.classList.toggle('hidden'); if (!box.classList.contains('hidden')) focus()?.focus(); };
  const form = el('form.cn-composer', {
    novalidate: '', onsubmit: async (e) => {
      e.preventDefault();
      if (send.disabled) return;
      send.disabled = true; error.classList.add('hidden');
      const body = { channel: where.value, category: kind.value, title: title.value, body: text.value, link_url: linkBox.classList.contains('hidden') ? '' : link.value, files: files.ids(), mentions: names.ids() };
      if (!post) Object.assign(body, { poll: poll.read(), announcement: announce.checked, pinned: pin.checked });
      try { const r = await api[post ? 'put' : 'post'](`/community/posts${post ? `/${post.id}` : ''}`, body); toast(r.message); done(r.post); } catch (x) { error.textContent = x.message; error.classList.remove('hidden'); send.disabled = false; }
    }
  },
  el('div.cn-two', {}, field('Channel', where), field('Category', kind)), title, names.node, linkBox, post ? null : poll.node, files.tray,
  !post && here().staff ? el('div.row.wrap.cn-announce', {}, el('label.check', {}, announce, el('span', { text: 'Announcement: every member gets a notification' })), el('label.check', {}, pin, el('span', { text: 'Pin to the top' }))) : null,
  error,
  el('div.cn-tools', {}, files.button, files.chooser, el('button.btn.btn-sm.btn-ghost', { type: 'button', onclick: toggle(linkBox, () => link) }, icon('link'), 'Link'),
    post ? null : el('button.btn.btn-sm.btn-ghost', { type: 'button', onclick: toggle(poll.node, () => poll.node.querySelector('input')) }, icon('bars'), 'Poll'),
    post || !is.student() ? null : el('a.btn.btn-sm.btn-ghost', { href: '#/connect/projects/new' }, icon('rocket'), 'Project idea'),
    count, el('span.cn-gap'), cancel ? el('button.btn.btn-sm', { type: 'button', text: 'Cancel', onclick: cancel }) : null, send));
  return form;
}
function pollFields() {
  const rows = el('div.stack-sm');
  const add = (focus) => { const n = rows.children.length + 1; const i = input('option', { maxlength: '80', placeholder: `Answer ${n}`, 'aria-label': `Answer ${n}` }); rows.append(i); if (focus) i.focus(); more.disabled = n >= 6; };
  const more = el('button.btn.btn-sm.btn-ghost', { type: 'button', onclick: () => add(true) }, icon('plus'), 'Add answer');
  add(); add();
  const days = select('days', [['1', '1 day'], ['3', '3 days'], ['7', '1 week'], ['14', '2 weeks'], ['30', '30 days']], '7', { 'aria-label': 'Poll stays open for' });
  const multiple = el('input', { type: 'checkbox', name: 'multiple' });
  const node = el('fieldset.cn-pollform.hidden', {}, el('legend', { text: 'Poll' }), rows, el('div.row.wrap', {}, more, days, el('label.check', {}, multiple, el('span', { text: 'More than one answer allowed' }))));
  return { node, read: () => { const options = [...rows.children].map(i => i.value.trim()).filter(Boolean); return node.classList.contains('hidden') || !options.length ? undefined : { options, days: Number(days.value), multiple: multiple.checked }; } };
}
/** One line that opens into the form. */
function composerCard(list, channel, added) {
  const box = el('section.card.card-tight.cn-compose', { 'aria-label': 'Write a post' });
  const rest = (focus) => {
    const b = el('button.cn-start', { type: 'button', text: 'Start a discussion', onclick: () => { box.replaceChildren(composer({ list, channel, cancel: () => rest(true), done: (p) => { rest(true); added(p); } })); box.querySelector('textarea').focus(); } });
    box.replaceChildren(el('div.cn-start-row', {}, face({ id: is.admin() ? null : me(), name: state.user.name }), b));
    if (focus) b.focus();
  };
  rest();
  return box;
}

/* ----------------------------------------------------------------- post */
const toggleBtn = (glyph, label, on, count, go) => {
  const n = el('span', { text: count || '' });
  const b = el(`button.cn-act${on ? '.is-on' : ''}`, { type: 'button', 'aria-pressed': String(on), 'aria-label': label, title: label, onclick: act(async () => { const r = await go(!on); on = !on; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', String(on)); if (r !== undefined) n.textContent = r || ''; }) }, icon(glyph), n);
  return b;
};
function pollBox(post, redraw) {
  const p = post.poll;
  if (p.results && !(p.voted && p.changing)) {
    const top = Math.max(1, ...p.options.map(o => o.votes));
    return el('div.cn-poll', {}, p.options.map(o => { const pct = p.voters ? Math.round((o.votes / p.voters) * 100) : 0; return el(`div.cn-result${o.votes === top ? '.top' : ''}`, {}, el('i', { style: { width: `${pct}%` } }), say('span', o.label), o.mine ? el('span.cn-mine', {}, icon('check'), el('span.sr-only', { text: 'Your answer' })) : null, el('b', { text: `${pct}%` })); }),
      el('div.row.wrap.cn-sub', {}, el('span', { text: `${plural(p.voters, 'vote')} · ${p.closed ? 'Closed' : 'Closes'} ${new Date(`${p.closes_at.replace(' ', 'T')}Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}` }),
        p.voted && !p.closed ? el('button.cn-link', { type: 'button', text: 'Change my answer', onclick: () => redraw({ ...post, poll: { ...p, changing: true } }) }) : null));
  }
  const name = `poll-${post.id}`;
  return el('form.cn-poll', { onsubmit: async (e) => {
    e.preventDefault();
    const options = [...e.target.querySelectorAll('input:checked')].map(i => Number(i.value));
    try { redraw((await api.put(`/community/posts/${post.id}/vote`, { options })).post); } catch (x) { fail(x); }
  } }, p.options.map(o => el('label.cn-choice', {}, el('input', { type: p.multiple ? 'checkbox' : 'radio', name, value: String(o.id), checked: o.mine }), say('span', o.label))),
  el('div.row.wrap.cn-sub', {}, el('button.btn.btn-sm.btn-accent', { type: 'submit', text: 'Vote' }), el('span', { text: `${p.multiple ? 'Choose one or more' : 'Choose one'}. Results show after you vote.` })));
}

export function postCard(post, { full = false, gone = () => {}, commentsHere } = {}) {
  const box = el(`article.card.cn-post${post.announcement ? '.is-notice' : ''}`, { 'data-post': post.id });
  const redraw = (p) => box.replaceChildren(...parts(p).flat().filter(Boolean));
  const href = `#/connect/posts/${post.id}`;
  const link = `${location.origin}/${href}`;
  function parts(p) {
    const member = is.student();
    const manage = p.can_moderate || (p.mine && here().moderator);
    const menu = moreMenu('More actions for this post', [
      p.can_edit ? ['pencil', 'Edit', () => { box.replaceChildren(el('div.cn-loading', { text: 'Opening…' })); channels().then(list => box.replaceChildren(composer({ list, post: p, cancel: () => redraw(p), done: redraw }))).catch((e) => { fail(e); redraw(p); }); }] : null,
      ['copy', 'Copy link', () => navigator.clipboard.writeText(link).then(() => toast('Link copied.')).catch(() => toast('The link could not be copied.', 'error'))],
      ['heart', 'Who liked it', () => whoLiked(p)],
      manage && p.status === 'visible' ? ['pin', p.pinned ? 'Unpin' : 'Pin to the top', () => api.put(`/community/manage/posts/${p.id}`, { pinned: !p.pinned }).then(() => redraw(Object.assign(p, { pinned: !p.pinned }))).catch(fail)] : null,
      manage && p.status === 'visible' ? ['lock', p.locked ? 'Open comments' : 'Close comments', () => api.put(`/community/manage/posts/${p.id}`, { locked: !p.locked }).then(() => (full ? reload() : redraw(Object.assign(p, { locked: !p.locked })))).catch(fail)] : null,
      member && !p.mine ? ['flag', 'Report', () => report('post', p.id, 'post')] : null,
      p.can_moderate && p.status === 'visible' ? ['shield', 'Remove as moderator', () => removeDialog('post', p.id, 'post', () => (full ? reload() : (box.remove(), gone()))), 'danger'] : null,
      p.can_moderate && p.status === 'removed' ? ['undo', 'Put back', () => api.post(`/community/manage/post/${p.id}/restore`, {}).then(r => { toast(r.message); reload(); }).catch(fail)] : null,
      p.can_delete && p.status === 'visible' ? ['trash', 'Delete', () => confirmAction({ title: 'Delete this post?', message: 'Its comments, likes and files are deleted too. This cannot be undone.', confirmLabel: 'Delete', variant: 'danger', onConfirm: () => api.del(`/community/posts/${p.id}`).then((r) => { toast(r.message); if (full) navigate('/connect'); else { box.remove(); gone(); } }).catch((e) => { fail(e); return false; }) }), 'danger'] : null
    ]);
    const title = p.title ? el(full ? 'h1.cn-title' : 'h2.cn-title', {}, full ? document.createTextNode(p.title) : say('a', p.title, { href })) : null;
    const text = p.body ? rich(p.body, p.mentions) : null;
    const long = !full && (p.body.length > 700 || p.body.split('\n').length > 12);
    if (long) text.classList.add('is-cut');
    const talk = el('div.cn-thread');
    return [
      p.pinned || p.announcement ? el('div.cn-flagline', {}, p.announcement ? el('span', {}, icon('megaphone'), 'Announcement') : null, p.pinned ? el('span', {}, icon('pin'), 'Pinned') : null) : null,
      p.why ? el('div.cn-flagline', {}, icon('sparkle'), say('span', p.why)) : null,
      el('header.cn-post-head', {}, face(p.author), el('div.cn-post-who', {}, el('div', {}, nameLink(p.author), badges(p.author)), el('div.cn-sub', {}, el('span', { text: aboutPerson(p.author) }), when(p.created_at, 'time'), p.edited_at ? el('span', { text: 'Edited' }) : null)), menu),
      p.status === 'removed' ? el('div.notice.notice-warn', {}, el('b', { text: 'Removed by a moderator. ' }), document.createTextNode(`Reason: ${p.removed_reason}`)) : null,
      title, text, long ? el('a.cn-more', { href, text: 'Read more' }) : null,
      p.link_url ? el('div.cn-linkcard', {}, icon(/(^|\.)github\.com$/.test(hostOf(p.link_url)) ? 'code' : 'link'), el('div', {}, outLink(p.link_url, hostOf(p.link_url)), say('span.cn-sub', p.link_url)), icon('external')) : null,
      fileList(p.files), p.poll ? pollBox(p, redraw) : null,
      p.project ? projectCard(p.project, true) : p.project === null ? el('p.notice.notice-info', { text: 'The project is no longer available.' }) : null,
      p.is_share ? (p.shared ? sharedPost(p.shared) : el('p.notice.notice-info', { text: 'The shared post is no longer available.' })) : null,
      el('div.tag-list.cn-tags', {}, el('a.badge.badge-ink', { href: `#/connect/channels/${p.channel.slug}` }, icon(p.channel.icon), p.channel.name), p.category !== p.channel.name ? el('span.badge', { text: p.category }) : null, p.tags.filter(t => !new RegExp(`#${t}(?![\\p{L}\\p{M}\\p{N}_])`, 'iu').test(p.body)).map(t => el('a.badge', { href: `#/connect?tag=${encodeURIComponent(t)}` }, document.createTextNode(`#${t}`)))),
      p.status === 'visible' ? el('footer.cn-acts', {},
        member ? toggleBtn('heart', 'Like', p.liked, p.likes, async (on) => { const r = await api.put(`/community/posts/${p.id}/like`, { on }); Object.assign(p, { liked: r.liked, likes: r.likes }); return r.likes; }) : el('span.cn-act', { title: 'Likes' }, icon('heart'), String(p.likes)),
        full ? el('span.cn-act', { title: 'Comments' }, icon('chat'), String(p.comments)) : el('button.cn-act', { type: 'button', 'aria-expanded': 'false', 'aria-label': `Comments, ${p.comments}`, onclick: act(async (e) => { const b = e.currentTarget; if (talk.childElementCount) { talk.replaceChildren(); b.setAttribute('aria-expanded', 'false'); return; } const d = await api.get(`/community/posts/${p.id}`); talk.replaceChildren(thread(p, d)); b.setAttribute('aria-expanded', 'true'); }) }, icon('chat'), el('span', { text: p.comments || '' })),
        member ? el('button.cn-act', { type: 'button', 'aria-label': 'Share', title: 'Share', onclick: () => shareDialog(p) }, icon('share'), el('span', { text: p.shares || '' })) : null,
        el('span.cn-gap'),
        member ? toggleBtn('bookmark', 'Save', p.saved, 0, async (on) => { await api.put(`/community/posts/${p.id}/save`, { on }); p.saved = on; toast(on ? 'Saved. Find it under Saved posts.' : 'Removed from Saved posts.'); }) : null) : null,
      full ? commentsHere : talk
    ];
  }
  redraw(post);
  return box;
}
const sharedPost = (p) => el('div.cn-shared', {}, el('div.cn-sub', {}, icon('share'), el('span', {}, 'Shared from ', nameLink(p.author))), p.title ? say('a.cn-title', p.title, { href: `#/connect/posts/${p.id}` }) : null, p.body ? rich(p.body.length > 400 ? `${p.body.slice(0, 400).trimEnd()}…` : p.body, p.mentions) : null, p.link_url ? outLink(p.link_url, hostOf(p.link_url)) : null, fileList(p.files), p.project ? projectCard(p.project, true) : null, el('a.cn-more', { href: `#/connect/posts/${p.id}`, text: 'Open the original' }));
async function shareDialog(p) {
  try {
    const list = (await channels()).filter(c => c.can_post);
    const text = textarea('body', { maxlength: '6000', rows: '3', placeholder: 'Say why it is worth reading (optional)' });
    const where = select('channel', list.map(c => [c.slug, c.name]), p.channel.slug);
    ask({ title: 'Share this post', label: 'Share', body: [field('Your words', text), field('Channel', where)], send: async () => { const r = await api.post(`/community/posts/${p.id}/share`, { body: text.value, channel: where.value }); toast(r.message); if (/^#\/connect(\?|$)/.test(location.hash)) reload(); } });
  } catch (e) { fail(e); }
}
async function whoLiked(p) {
  try {
    const d = await api.get(`/community/posts/${p.id}/engagement`);
    modal({ title: 'Engagement', body: el('div.stack', {}, el('div.facts', {}, [['Likes', d.likes], ['Comments', d.comments], ['Shares', d.shares], ['Saves', d.saves], ['Members who opened it', d.views]].filter(([, v]) => v !== undefined).map(([k, v]) => el('div', {}, el('span', { text: k }), el('b', { text: String(v) })))),
      d.likers.length ? el('div.stack-sm', {}, d.likers.map(x => personRow(x))) : el('p.small.muted', { text: 'Nobody has liked it yet.' })), actions: [{ label: 'Close', variant: 'primary' }] });
  } catch (e) { fail(e); }
}

/* ------------------------------------------------------------- comments */
/** All comments of a post, with the box to write one. */
function thread(post, first) {
  const list = el('div.cn-comments');
  const older = el('button.btn.btn-sm.btn-block', { type: 'button', text: 'Show more comments' });
  let next = first.next;
  const locked = post.locked && !here().moderator;
  const add = (cs) => list.append(...cs.map(c => comment(c)));
  const empty = el('p.small.muted.cn-none', { text: post.locked ? 'Comments are closed.' : 'No comments yet. Write the first one.' });
  const sync = () => { empty.classList.toggle('hidden', !!list.childElementCount); older.classList.toggle('hidden', !next); };
  older.addEventListener('click', act(async () => { const d = await api.get(`/community/posts/${post.id}/comments?page=${next}`); next = d.next; add(d.comments); sync(); }));

  function writer({ parent, value = '', known = [], label, edit, done, cancel }) {
    const area = el('textarea', { rows: '1', maxlength: '3000', placeholder: parent ? 'Write a reply' : 'Write a comment', 'aria-label': parent ? 'Write a reply' : 'Write a comment' });
    area.value = value;
    const grow = () => { area.style.height = 'auto'; area.style.height = `${Math.min(220, area.scrollHeight + 2)}px`; };
    area.addEventListener('input', grow); setTimeout(grow, 0);
    const names = mentions(area, known);
    const form = el('form.cn-write', { onsubmit: async (e) => {
      e.preventDefault();
      if (!area.value.trim() || send.disabled) return;
      send.disabled = true;
      try { const body = { body: area.value, mentions: names.ids(), parent_id: parent }; const r = edit ? await api.put(`/community/comments/${edit}`, body) : await api.post(`/community/posts/${post.id}/comments`, body); area.value = ''; grow(); done(r.comment); } catch (x) { fail(x); }
      send.disabled = false;
    } }, names.node, el('div.row', {}, cancel ? el('button.btn.btn-sm', { type: 'button', text: 'Cancel', onclick: cancel }) : null));
    const send = el('button.btn.btn-sm.btn-primary', { type: 'submit', text: label || 'Comment' });
    form.lastChild.append(send);
    area.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); form.requestSubmit(); } });
    form.focusEnd = () => { area.focus(); area.setSelectionRange(area.value.length, area.value.length); };
    form.names = names;
    return form;
  }

  function comment(c, isReply = false) {
    const box = el(`div.cn-comment${c.helpful ? '.is-helpful' : ''}${isReply ? '.is-reply' : ''}`, { 'data-comment': c.id });
    const replies = el('div.cn-replies', {}, (c.replies || []).map(r => comment(r, true)));
    const spot = el('div');
    const draw = (x) => {
      box.classList.toggle('is-helpful', !!x.helpful);
      if (x.body === null) { box.replaceChildren(el('p.small.muted.cn-gone', { text: x.note }), replies); return; }
      const mark = (on) => api.put(`/community/comments/${x.id}/helpful`, { on }).then(r => { toast(on ? 'Marked as helpful.' : 'No longer marked.'); draw(r.comment); }).catch(fail);
      const menu = x.status === 'visible' ? moreMenu('More actions for this comment', [
        x.mine ? ['pencil', 'Edit', () => { const w = writer({ value: x.body, known: x.mentions, edit: x.id, label: 'Save', cancel: () => draw(x), done: draw }); body.replaceChildren(w); w.focusEnd(); }] : null,
        x.can_mark ? ['check-circle', x.helpful ? 'Not the helpful answer' : 'Mark as helpful', () => mark(!x.helpful)] : null,
        is.student() && !x.mine ? ['flag', 'Report', () => report('comment', x.id, 'comment')] : null,
        x.can_moderate ? ['shield', 'Remove as moderator', () => removeDialog('comment', x.id, 'comment', () => draw({ ...x, body: null, note: 'Removed by a moderator.' })), 'danger'] : null,
        x.mine ? ['trash', 'Delete', () => confirmAction({ title: 'Delete this comment?', message: 'This cannot be undone.', confirmLabel: 'Delete', variant: 'danger', onConfirm: () => api.del(`/community/comments/${x.id}`).then(() => { if (replies.childElementCount) draw({ ...x, body: null, note: 'Deleted by its author.' }); else box.remove(); sync(); }).catch((e) => { fail(e); return false; }) }), 'danger'] : null
      ]) : null;
      const body = el('div.cn-comment-body', {}, rich(x.body, x.mentions));
      box.replaceChildren(face(x.author, 'sm'), el('div.cn-comment-main', {},
        el('div.cn-bubble', {}, el('div.cn-comment-head', {}, nameLink(x.author), badges(x.author), x.author.id === post.author.id ? el('span.badge', { text: 'Author' }) : null, x.helpful ? el('span.badge.badge-green', {}, icon('check-circle'), 'Helpful answer') : null, el('span.cn-gap'), menu),
          x.status === 'removed' ? say('p.small.muted', `Removed by a moderator. Reason: ${x.removed_reason}`) : null, body),
        el('div.cn-comment-foot', {}, when(x.created_at, 'time'), x.edited_at ? el('span', { text: 'Edited' }) : null,
          is.student() && x.status === 'visible' ? toggleBtn('heart', 'Like', x.liked, x.likes, async (on) => (await api.put(`/community/comments/${x.id}/like`, { on })).likes) : x.likes ? el('span', { text: plural(x.likes, 'like') }) : null,
          !locked && x.status === 'visible' ? el('button.cn-link', { type: 'button', text: 'Reply', onclick: () => { const top = isReply ? x.parent_id : x.id; const w = writer({ parent: x.id, value: isReply ? `@${x.author.name} ` : '', known: isReply ? [x.author] : [], label: 'Reply', cancel: () => spot.replaceChildren(), done: (r) => { spot.replaceChildren(); (isReply ? list.querySelector(`[data-comment="${top}"] .cn-replies`) : replies).append(comment(r, true)); } }); spot.replaceChildren(w); w.focusEnd(); } }) : null,
          x.can_mark && !x.helpful ? el('button.cn-link', { type: 'button', text: 'Mark as helpful', onclick: () => mark(true) }) : null),
        spot, isReply ? null : replies));
    };
    draw(c);
    return box;
  }
  add(first.comments); sync();
  return el('section.cn-talk', { 'aria-label': 'Comments' }, locked ? el('p.notice.notice-info', { text: 'Comments on this post are closed.' }) : writer({ done: (c) => { list.append(comment(c)); sync(); } }), empty, list, older);
}

/* ----------------------------------------------------------------- lists */
/** Posts that load more as the reader nears the end. address(page, asof) => path */
function feedList({ address, empty, cards = {} }) {
  const list = el('div.cn-feed');
  const foot = el('div.cn-feed-foot', { role: 'status' });
  let next = 1; let asof = ''; let busy = false; let turn = 0;
  const near = new IntersectionObserver((e) => { if (e.some(x => x.isIntersecting)) more(); }, { rootMargin: '600px' });
  async function more() {
    if (busy || !next) return;
    busy = true; const my = turn;
    if (next === 1) foot.replaceChildren(el('div.card.cn-skel', {}, el('div.skel.skel-title'), el('div.skel')), el('div.card.cn-skel', {}, el('div.skel.skel-title'), el('div.skel')), el('span.sr-only', { text: 'Loading posts' }));
    try {
      const d = await api.get(address(next, asof), { background: true });
      if (my !== turn) return;
      if (next === 1) list.replaceChildren();
      list.append(...d.posts.map(p => postCard(p, { ...cards, gone: () => { if (!list.childElementCount) foot.replaceChildren(empty()); } })));
      next = d.next; asof = d.asof || asof;
      foot.replaceChildren(!list.childElementCount ? empty() : next ? el('button.btn.btn-block', { type: 'button', text: 'Show more posts', onclick: more }) : el('p.small.muted.cn-end', { text: 'You have seen everything here.' }));
    } catch (e) { if (my === turn) foot.replaceChildren(failed(e, more)); } finally { if (my === turn) { busy = false; near.unobserve(foot); if (next && list.childElementCount) near.observe(foot); } }
  }
  const start = () => { turn += 1; next = 1; asof = ''; busy = false; near.unobserve(foot); list.replaceChildren(); return more(); };
  return { node: el('div', {}, list, foot), start, top: (p) => { if (list.childElementCount) { const pins = [...list.children].filter(n => n.querySelector('.cn-flagline .i-pin')); (pins.length ? pins[pins.length - 1].after.bind(pins[pins.length - 1]) : list.prepend.bind(list))(postCard(p, cards)); } else start(); } };
}
const SORTS = { latest: ['Latest', 'clock'], trending: ['Trending', 'trend'], discussed: ['Most discussed', 'chat'], recommended: ['For you', 'sparkle'] };
/** The feed with its filters, as used by the home page and by a channel. */
async function feedPage({ query, base, channel, list }) {
  const f = { sort: SORTS[query.sort] ? query.sort : 'latest', category: query.category || '', scope: query.scope || '', tag: query.tag || '', q: query.q || '' };
  const feed = feedList({
    address: (page, asof) => `/community/posts?${new URLSearchParams(Object.entries({ ...f, channel: channel?.slug || '', page, asof }).filter(([, v]) => v))}`,
    empty: () => el('div.card', {}, f.q || f.category || f.tag || f.scope || f.sort === 'recommended' ? emptyState('search', 'Nothing here yet', f.sort === 'recommended' ? 'Suggestions come from the skills and interests in your profile, the channels you follow and your connections.' : 'Try another filter, or be the first to write about it.')
      : emptyState('chat', 'Start the first discussion', channel ? 'Nobody has posted in this channel yet. Ask a question or share something useful.' : 'Nobody has posted yet. Say hello, ask a question or share something useful.'))
  });
  const go = (key, value) => { const q = new URLSearchParams(Object.entries({ ...f, [key]: value }).filter(([k, v]) => v && !(k === 'sort' && v === 'latest'))); navigate(`${base}${q.size ? `?${q}` : ''}`); };
  const fresh = el('button.btn.btn-accent.cn-fresh.hidden', { type: 'button', onclick: () => { fresh.classList.add('hidden'); feed.start(); window.scrollTo({ top: 0 }); } }, icon('refresh'), 'New posts');
  const seg = el('div.seg.cn-sort', { role: 'group', 'aria-label': 'Order of posts' }, Object.entries(SORTS).filter(([k]) => k !== 'recommended' || is.student()).map(([k, [label, glyph]]) => el(`button${f.sort === k ? '.active' : ''}`, { type: 'button', 'aria-pressed': String(f.sort === k), onclick: () => go('sort', k) }, icon(glyph), label)));
  const scopes = [['', 'All posts'], ['announcements', 'Announcements'], ['resources', 'With links or files'], ...(is.student() && !channel ? [['following', 'Channels I follow'], ['connections', 'My connections']] : [])];
  const node = el('div.cn-stack', {},
    !channel || channel.can_post ? composerCard(list, channel?.slug, (p) => feed.top(p)) : el('p.notice.notice-info', { text: channel.is_active ? 'Only moderators can post in this channel.' : 'This channel is closed. Only moderators see it.' }),
    el('div.cn-bar', {}, seg, el('div.filters', {}, select('category', [['', 'All categories'], ...here().categories.map(c => [c, c])], f.category, { 'aria-label': 'Category', onchange: (e) => go('category', e.target.value) }), select('scope', scopes, f.scope, { 'aria-label': 'Show', onchange: (e) => go('scope', e.target.value) }))),
    f.tag || f.q ? el('div.cn-applied', {}, say('span', f.tag ? `Posts with #${f.tag}` : `Posts with "${f.q}"`), iconBtn('x', 'Show all posts', () => navigate(base))) : null, fresh, feed.node);
  onPage(node, { post: (d) => { if (f.sort === 'latest' && (!channel || channel.slug === d.channel)) fresh.classList.remove('hidden'); } });
  feed.start();
  return node;
}
const simpleFeed = (address, empty) => { const f = feedList({ address, empty: () => el('div.card', {}, empty) }); f.start(); return f.node; };

/* ----------------------------------------------------------------- pages */
export const connectHomeView = community(async ({ query }) => {
  const list = await channels(true);
  return frame({ active: '#/connect', main: [el('h1.sr-only', { text: 'MESKC CONNECT' }), await feedPage({ query, base: '/connect', list })] });
});
export const connectChannelsView = community(async () => {
  const list = await channels(true);
  return frame({ active: '#/connect/channels', main: [heading('Channels', 'Follow the channels you care about. Their posts are in the feed under "Channels I follow".', here().moderator ? el('a.btn', { href: '#/connect/manage?tab=channels' }, icon('settings'), 'Manage channels') : null),
    el('div.cn-channels', {}, list.filter(c => c.is_active).map(c => el('section.card.card-tight.cn-channel', {}, el('span.cn-channel-ico', {}, icon(c.icon)), el('div', {}, el('h2', {}, el('a', { href: `#/connect/channels/${c.slug}`, text: c.name })), el('p.small.muted', { text: c.description }), el('span.cn-sub', { text: `${plural(c.posts, 'post')} · ${plural(c.followers, 'follower')}` })), is.student() ? followButton(c) : null)))] });
});
function followButton(c) {
  const b = el(`button.btn.btn-sm${c.following ? '' : '.btn-accent'}`, { type: 'button', 'aria-pressed': String(c.following), 'aria-label': `Follow ${c.name}`, text: c.following ? 'Following' : 'Follow', onclick: act(async () => { const r = await api.put(`/community/channels/${c.slug}/follow`, { on: !c.following }); c.following = r.following; b.textContent = c.following ? 'Following' : 'Follow'; b.classList.toggle('btn-accent', !c.following); b.setAttribute('aria-pressed', String(c.following)); }) });
  return b;
}
export const connectChannelView = community(async ({ params, query }) => {
  const list = await channels(true);
  const c = list.find(x => x.slug === params.slug);
  if (!c) return frame({ active: '#/connect/channels', main: emptyState('hash', 'That channel does not exist', 'It may have been closed.', el('a.btn', { href: '#/connect/channels', text: 'All channels' })) });
  return frame({ active: '#/connect/channels', main: [el('div.cn-head', {}, el('div.row', {}, el('span.cn-channel-ico', {}, icon(c.icon)), el('div', {}, el('h1', { text: c.name }), el('p.muted', { text: `${c.description} ${plural(c.posts, 'post')}.` }))), is.student() && c.is_active ? followButton(c) : null), await feedPage({ query, base: `/connect/channels/${c.slug}`, channel: c, list })] });
});
export const connectPostView = community(async ({ params }) => {
  const d = await api.get(`/community/posts/${encodeURIComponent(params.id)}`);
  return frame({ active: '#/connect', main: [el('a.cn-back', { href: '#/connect' }, icon('arrow-left'), 'Community home'), d.post.title ? null : el('h1.sr-only', { text: `Post by ${d.post.author.name}` }), postCard(d.post, { full: true, commentsHere: d.post.status === 'visible' ? thread(d.post, d) : null })] });
});
const tabs = (list, active) => el('nav.subnav', { 'aria-label': 'Lists' }, list.map(([href, label]) => el(`a.subnav-pill${href === active ? '.active' : ''}`, { href, 'aria-current': href === active ? 'page' : null, text: label })));
export const connectDiscussionsView = community(async ({ query }) => {
  const commented = query.tab === 'commented';
  return frame({ active: '#/connect/discussions', main: [heading('My discussions', 'What you wrote and the talks you joined.'), tabs([['#/connect/discussions', 'My posts'], ['#/connect/discussions?tab=commented', 'I commented']], `#/connect/discussions${commented ? '?tab=commented' : ''}`),
    simpleFeed((page) => `/community/posts?scope=${commented ? 'commented' : 'mine'}&page=${page}`, commented ? emptyState('chat', 'No comments yet', 'Posts you comment on appear here.') : emptyState('pencil', 'You have not posted yet', 'Your posts appear here.', el('a.btn.btn-primary', { href: '#/connect', text: 'Go to the feed' })))] });
});
export const connectSavedView = community(async () => frame({ active: '#/connect/saved', main: [heading('Saved posts', 'Only you can see this list.'), simpleFeed((page) => `/community/posts?scope=saved&page=${page}`, emptyState('bookmark', 'Nothing saved yet', 'Select the bookmark on a post to keep it here.'))] }));
export const connectDiscoverView = community(async () => frame({ active: '#/connect/discover', side: false, main: [heading('Discover', 'What is happening in the community.'), el('div.cn-discover', {}, panels(await homeData(true)))] }));
export const connectSearchView = community(async ({ query }) => {
  const q = String(query.q || '').trim();
  const d = q.length > 1 ? await api.get(`/community/search?q=${encodeURIComponent(q)}`) : null;
  const block = (title, more, items) => (items.length ? el('section.cn-stack', {}, el('div.cn-panel-head', {}, el('h2', { text: title }), more ? el('a.small', { href: more, text: 'See all', 'aria-label': `See all: ${title}` }) : null), items) : null);
  const found = d && [d.posts, d.projects, d.people, d.channels, d.tags].some(x => x.length);
  const e = encodeURIComponent(q);
  return frame({ active: '', q, main: [heading(q ? `Results for "${q}"` : 'Search', q ? null : 'Type at least two letters above.'),
    found ? el('div.cn-stack', {}, d.tags.length || d.channels.length ? el('div.tag-list', {}, d.channels.map(c => el('a.badge.badge-ink', { href: `#/connect/channels/${c.slug}` }, icon(c.icon), c.name)), d.tags.map(t => el('a.badge', { href: `#/connect?tag=${encodeURIComponent(t.tag)}` }, document.createTextNode(`#${t.tag}`)))) : null,
      block('People', `#/connect/people?q=${e}`, d.people.length ? [el('div.card.card-tight.cn-stack', {}, d.people.map(p => personRow(p, null, is.student() ? connectButton(p) : null)))] : []), block('Projects', `#/connect/projects?view=all&q=${e}`, d.projects.map(p => projectCard(p))), block('Posts', `#/connect?q=${e}`, d.posts.map(p => postCard(p)))) : q.length > 1 ? el('div.card', {}, emptyState('search', 'Nothing found', 'Try fewer or other words.')) : null] });
});
