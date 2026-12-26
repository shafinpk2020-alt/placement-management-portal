import { api } from '../api.js';
import {
  el, input, select, emptyState, date, relative, loading, glyphIcon, icon, words, meter, toast, confirmAction
} from '../ui.js';
import { avatar } from '../photo.js';
import { academyStudentCard } from './academy_common.js';
import { roadmapProgressCard } from './career_progress.js';
import { CONTENT_TYPE_LABEL, careerSubNav, levelBadge } from './career_common.js';
import { openResource, resourceCard } from './career_resources.js';

/* ==========================================================================
   Career Guidance Dashboard (Student)
   ========================================================================== */
export async function careerDashboardView() {
  const [d, academy] = await Promise.all([
    api.get('/career/dashboard'),
    api.get('/academy/overview').catch(() => null)
  ]);

  const quickTiles = [
    ['📄', 'Resume builder', 'Build, preview and download a PDF', '#/career/resume'],
    ['🗺️', 'Career roadmaps', `${d.roadmaps.length} role-wise tracks available`, '#/career/roadmaps'],
    ['🎤', 'Interview preparation', 'HR, technical and STAR answers', '#/career/interviews'],
    ['📚', 'Career resources', 'Guides, aptitude material and courses', '#/career/resources']
  ];

  return el('div.page', {},
    el('div.page-head', {},
      el('h1', { text: 'Career guidance' }),
      el('p.muted', { text: 'Build your resume, follow a roadmap and prepare for interviews with material from the career team.' })
    ),
    careerSubNav('/career'),

    el('div.grid.grid-4', { style: { marginBottom: '22px' } },
      quickTiles.map(([ico, title, sub, href]) => el('a.card.tile-link', { href },
        el('span.link-ico', { style: { marginBottom: '12px' } }, glyphIcon(ico)),
        el('h3', { text: title }),
        el('p.small.muted', { style: { margin: '4px 0 0' }, text: sub })
      ))
    ),

    roadmapProgressCard(d.roadmaps, { style: { marginBottom: '22px' } }),
    academy ? el('div', { style: { marginBottom: '22px' } }, academyStudentCard(academy)) : null,

    el('div.grid.grid-side', {},
      el('div.stack-lg', {},
        el('section', {},
          el('div.card-head', {},
            el('h2', { text: 'Recommended learning resources' }),
            el('a.small', { href: '#/career/resources', text: 'Browse all resources →' })
          ),
          d.recommended_resources.length
            ? el('div.grid.grid-2', {}, d.recommended_resources.map(r => resourceCard(r)))
            : emptyState('📚', 'No recommended resources yet', 'Resources marked as recommended will appear here.')
        ),

        el('section', {},
          el('div.card-head', {},
            el('h2', { text: 'Recently added resources' }),
            el('a.small', { href: '#/career/links', text: 'Learning links →' })
          ),
          d.recent_resources.length
            ? el('div.stack', {}, d.recent_resources.slice(0, 5).map(r => el('div.card.card-tight', {
              style: { cursor: 'pointer' },
              role: 'button', tabindex: '0',
              onclick: () => openResource(r.id),
              onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openResource(r.id); } }
            },
              el('div.row.between.wrap', {},
                el('div.grow', {},
                  el('div.row.wrap', { style: { gap: '6px', marginBottom: '4px' } },
                    el('span.badge.badge-ink', { text: CONTENT_TYPE_LABEL[r.content_type] || r.content_type }),
                    el('span.badge', { text: r.resource_format }),
                    levelBadge(r.skill_level)
                  ),
                  el('strong', { text: r.title }),
                  r.summary ? el('p.small.muted', { style: { margin: '4px 0 0' }, text: r.summary }) : null
                ),
                el('span.tiny.faint.nowrap', { text: relative(r.publish_at || r.created_at) })
              )
            )))
            : el('p.small.muted', { text: 'No resources published yet.' })
        ),

        el('section', {},
          el('div.card-head', {},
            el('h2', { text: 'Career roadmaps' }),
            el('a.small', { href: '#/career/roadmaps', text: 'Explore all tracks →' })
          ),
          d.roadmaps.length
            ? el('div.grid.grid-2', {}, d.roadmaps.slice(0, 4).map(rm => el('div.card.card-tight', {},
              el('div.row.between', {},
                el('span.badge.badge-green', { text: rm.role_track }),
                el('span.mono.tiny.muted', { text: `${rm.estimated_weeks} wks` })
              ),
              el('h3', { style: { marginTop: '8px' }, text: rm.title }),
              el('p.small.muted', { style: { margin: '6px 0 10px' }, text: rm.summary }),
              el('a.btn.btn-sm', { href: `#/career/roadmaps?open=${rm.id}`, text: `View ${rm.steps.length} phases` })
            )))
            : el('p.small.muted', { text: 'No roadmaps published yet.' })
        )
      ),

      el('div.stack', {},
        el('div.card', {},
          el('div.card-head', {}, el('h3', { text: 'Your resume' }),
            d.resume_status ? el('span.badge.badge-green', { text: d.resume_status.template }) : el('span.badge', { text: 'Ready' })),
          el('p.small.muted', {
            text: d.resume_status
              ? `Last updated ${relative(d.resume_status.updated_at)}. Preview or download your formatted PDF anytime.`
              : 'Generate a professional resume directly from your student profile and export it as PDF.'
          }),
          el('a.btn.btn-primary.btn-block', { href: '#/career/resume', text: d.resume_status ? 'Edit and download resume' : 'Build my resume' })
        ),

        el('div.card', {},
          el('div.card-head', {}, el('h3', { text: 'Career announcements' })),
          d.career_announcements.length
            ? el('div.stack', {}, d.career_announcements.map(a => el('div', {},
              a.pinned ? el('span.badge.badge-ink', { style: { marginBottom: '5px' }, text: '📌 Pinned' }) : null,
              el('strong.small', { style: { display: 'block' }, text: a.title }),
              a.body ? el('p.small.muted', { style: { margin: '3px 0 0' }, text: a.body }) : null,
              el('div.byline', {},
                a.author ? avatar(a.author_role === 'officer' ? a.author_id : null, a.author, 'div.avatar.avatar-xs') : null,
                el('span.tiny.faint', { text: [a.author, date(a.created_at)].filter(Boolean).join(' · ') }))
            )))
            : el('p.small.muted', { text: 'No career announcements right now.' })
        ),

        el('div.card', {},
          el('div.card-head', {}, el('h3', { text: 'Interview quick prep' }),
            el('a.small', { href: '#/career/interviews', text: 'All →' })),
          d.interview_highlights.length
            ? el('div.stack-sm', {}, d.interview_highlights.slice(0, 4).map(g => el('a', {
              href: `#/career/interviews?open=${g.id}`,
              class: 'small',
              style: { padding: '6px 0', borderBottom: '1px solid var(--line-soft)', display: 'block' },
              text: g.title, title: words(g.guide_type)
            })))
            : el('p.small.muted', { text: 'No interview guides yet.' })
        )
      )
    )
  );
}

/* ==========================================================================
   Learning Links (Student)
   ========================================================================== */
export async function learningLinksView() {
  const list = el('div');
  const q = input('q', { type: 'search', placeholder: 'Search external links, courses, videos…', style: { minWidth: '230px' } });
  const cat = select('category', [['', 'All categories']], '');
  const lvl = select('skill_level', [['', 'All skill levels'], 'Beginner', 'Intermediate', 'Advanced'], '');
  const rtype = select('resource_type', [['', 'All types'], 'Video', 'Website', 'PDF', 'Course', 'Article'], '');

  let loadedCats = false;
  async function run() {
    list.replaceChildren(loading());
    const p = new URLSearchParams();
    if (q.value.trim()) p.set('q', q.value.trim());
    if (cat.value) p.set('category', cat.value);
    if (lvl.value) p.set('skill_level', lvl.value);
    if (rtype.value) p.set('resource_type', rtype.value);

    const { links, categories } = await api.get(`/career/links?${p}`);
    if (!loadedCats && categories.length) {
      loadedCats = true;
      const cur = cat.value;
      cat.replaceChildren(el('option', { value: '', text: 'All categories' }), ...categories.map(c => el('option', { value: c, text: c })));
      cat.value = cur;
    }

    list.replaceChildren(
      links.length
        ? el('div.grid.grid-3', {}, links.map(l => el('article.card', { style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
          el('div.row.between', {},
            el('div.row', { style: { gap: '8px' } },
              l.thumbnail_url
                ? el('img', { src: l.thumbnail_url, alt: '', style: { width: '34px', height: '34px', borderRadius: '8px', objectFit: 'cover' } })
                : el('span.link-ico', {}, glyphIcon(l.icon || '🔗') || l.icon),
              el('span.badge.badge-ink', { text: l.resource_type })
            ),
            levelBadge(l.skill_level)
          ),
          el('h3', { text: l.title }),
          l.description ? el('p.small.muted', { style: { margin: 0 }, text: l.description }) : null,
          el('div.row.between', { style: { marginTop: 'auto', paddingTop: '8px' } },
            el('span.tiny.faint', { text: `${l.category}${l.publish_date ? ' · ' + date(l.publish_date) : ''}` }),
            el('a.btn.btn-sm.btn-primary', {
              href: l.url,
              target: '_blank',
              rel: 'noopener noreferrer',
              text: 'Open ↗',
              onclick: () => { api.post(`/career/links/${l.id}/click`, {}, { quiet: true }).catch(() => {}); }
            })
          )
        )))
        : emptyState('🔗', 'No learning links match', 'Try a different category or search query.')
    );
  }

  let timer;
  q.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 250); });
  [cat, lvl, rtype].forEach(n => n.addEventListener('change', run));
  run();

  return el('div.page', {},
    el('div.page-head', {},
      el('h1', { text: 'Learning links' }),
      el('p.muted', { text: 'Courses, videos and practice sites picked by the career team. They open in a new tab.' })
    ),
    careerSubNav('/career/links'),
    el('div.filters', { style: { marginBottom: '18px' } }, q, cat, lvl, rtype),
    list
  );
}

/* ==========================================================================
   Career Roadmaps (Student)
   ========================================================================== */
const FIT_LABEL = { strong: 'Strong match', good: 'Good match' };
const NEAREST = 3;
const LENGTHS = {
  short: ['Up to 14 weeks', w => w <= 14],
  medium: ['15 to 18 weeks', w => w > 14 && w <= 18],
  long: ['More than 18 weeks', w => w > 18]
};
const departmentsOf = (rm) => String(rm.departments || '').split(',').map(d => d.trim()).filter(Boolean);
const matchBadge = (m) => (FIT_LABEL[m?.level]
  ? el(`span.badge.${m.level === 'strong' ? 'badge-green' : 'badge-ochre'}`, { text: `${m.score}% ${FIT_LABEL[m.level].toLowerCase()}` })
  : null);

// Where the list sits above the steps, a roadmap opens on its own instead (same width as .roadmap-grid in styles.css).
const oneColumn = matchMedia('(max-width: 1080px)');
let listPlace = 0; // how far down the list was when a roadmap was opened

export async function careerRoadmapsView({ query = {} } = {}) {
  const { roadmaps, profile_ready: ready } = await api.get('/career/roadmaps');
  const fitting = roadmaps.filter(rm => FIT_LABEL[rm.match?.level]);
  // With no close match, the nearest few are more useful than an empty list.
  const mine = new Set((fitting.length ? fitting : ready ? roadmaps.slice(0, NEAREST) : []).map(rm => rm.id));

  let onlyMine = query.show === 'match';
  let openId = roadmaps.some(rm => rm.id === Number(query.open)) ? Number(query.open) : null; // chosen by the student
  let selectedId = openId;
  const page = el('div.page');
  const detail = el('div.roadmap-detail');
  const listCol = el('div.stack-sm.roadmap-list');
  const summary = el('p.small.muted', { role: 'status', style: { margin: 0 } });
  const profileNote = el('div');

  const firstSort = ready ? 'match' : 'title';
  const qBox = input('q', { type: 'search', placeholder: 'Search a role or skill', 'aria-label': 'Search a role or skill', value: query.q || '' });
  const levelSel = select('level', [['', 'Any level'], 'Beginner', 'Intermediate', 'Advanced'], query.level || '');
  const lengthSel = select('length', [['', 'Any length'], ...Object.entries(LENGTHS).map(([k, [label]]) => [k, label])], query.length || '');
  const deptSel = select('department', [['', 'Any department'], ...[...new Set(roadmaps.flatMap(departmentsOf))].sort()], query.department || '');
  const sortSel = select('sort', [...(ready ? [['match', 'Best match first']] : []), ['title', 'Name A to Z'], ['weeks', 'Shortest first']], query.sort || firstSort);
  [[levelSel, 'Level'], [lengthSel, 'Length'], [deptSel, 'Department'], [sortSel, 'Sort by']].forEach(([c, label]) => c.setAttribute('aria-label', label));

  const allBtn = el('button', { type: 'button', text: `All (${roadmaps.length})`, onclick: () => show(false) });
  const mineBtn = el('button', { type: 'button', onclick: () => show(true) }, ready ? `Matches my profile (${mine.size})` : 'Matches my profile');
  const clearBtn = el('button.text-btn', { type: 'button', text: 'Clear filters', onclick: () => {
    qBox.value = ''; levelSel.value = ''; lengthSel.value = ''; deptSel.value = '';
    draw();
  } });
  const selects = el('div.roadmap-selects', { id: 'roadmap-selects' }, levelSel, lengthSel, deptSel, sortSel);
  const moreBtn = el('button.btn.roadmap-more', { type: 'button', 'aria-expanded': 'false', 'aria-controls': 'roadmap-selects', onclick: () => {
    moreBtn.setAttribute('aria-expanded', String(selects.classList.toggle('open')));
  } }, icon('filter'), el('span'));

  function show(match) {
    onlyMine = match;
    draw();
  }

  /** The address holds every choice, so refresh and the Back button keep them. */
  function address() {
    const p = new URLSearchParams();
    if (onlyMine) p.set('show', 'match');
    [['q', qBox.value.trim()], ['level', levelSel.value], ['length', lengthSel.value], ['department', deptSel.value],
      ['sort', sortSel.value === firstSort ? '' : sortSel.value], ['open', openId]].forEach(([k, v]) => { if (v) p.set(k, v); });
    const qs = p.toString();
    return `#/career/roadmaps${qs ? `?${qs}` : ''}`;
  }
  const remember = () => history.replaceState(history.state, '', address());

  function open(rm, card) {
    openId = selectedId = rm.id;
    listCol.querySelectorAll('.roadmap-pick').forEach(n => {
      n.classList.toggle('active', n === card);
      n.setAttribute('aria-pressed', String(n === card));
    });
    renderDetail();
    if (oneColumn.matches) {
      listPlace = window.scrollY;
      history.pushState({ roadmapFromList: true }, '', address());
      page.classList.add('roadmap-open');
      window.scrollTo(0, 0);
      detail.querySelector('h2')?.focus({ preventScroll: true });
    } else {
      remember();
      // The student may have scrolled down the last roadmap: start the new one at its top.
      const bar = document.querySelector('.topbar')?.offsetHeight || 0;
      if (detail.getBoundingClientRect().top < bar) detail.scrollIntoView({ block: 'start' });
    }
  }

  function backToList() {
    if (history.state?.roadmapFromList) { history.back(); return; } // shows the list again where it was left
    openId = null;
    remember();
    page.classList.remove('roadmap-open');
    window.scrollTo(0, 0);
  }

  function filtered() {
    const words = qBox.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const list = roadmaps.filter(rm => {
      if (onlyMine && !mine.has(rm.id)) return false;
      if (levelSel.value && rm.difficulty !== levelSel.value) return false;
      if (lengthSel.value && !LENGTHS[lengthSel.value][1](rm.estimated_weeks)) return false;
      const depts = departmentsOf(rm);
      if (deptSel.value && depts.length && !depts.includes(deptSel.value)) return false;
      const text = [rm.title, rm.role_track, rm.summary, ...rm.steps.flatMap(st => [st.title, ...(st.skills || [])])].join(' ').toLowerCase();
      return words.every(w => text.includes(w));
    });
    if (sortSel.value === 'title') list.sort((a, b) => a.title.localeCompare(b.title));
    if (sortSel.value === 'weeks') list.sort((a, b) => a.estimated_weeks - b.estimated_weeks);
    return list;
  }

  function draw() {
    [[allBtn, !onlyMine], [mineBtn, onlyMine]].forEach(([b, on]) => { b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); });
    [levelSel, lengthSel, deptSel].forEach(c => c.classList.toggle('on', Boolean(c.value)));
    clearBtn.classList.toggle('hidden', !(qBox.value || levelSel.value || lengthSel.value || deptSel.value));
    const used = [levelSel, lengthSel, deptSel].filter(c => c.value).length;
    moreBtn.lastChild.textContent = used ? `Filters (${used})` : 'Filters';

    profileNote.replaceChildren(...(onlyMine && !ready ? [el('div.notice.notice-info', { style: { marginBottom: '14px' } },
      el('div.row.between.wrap', {},
        el('span', { text: 'Add your department and skills to your profile, and the roadmaps that suit you will appear here.' }),
        el('a.btn.btn-sm.btn-primary', { href: '#/profile', text: 'Complete my profile' })
      ))] : []));

    const list = filtered();
    if (!list.some(rm => rm.id === selectedId)) { selectedId = list[0]?.id || null; openId = null; }
    remember();
    summary.textContent = onlyMine && ready && !fitting.length
      ? 'No close match yet, so these are the nearest to your profile. Add more skills to your profile for better matches.'
      : `${list.length} ${list.length === 1 ? 'roadmap' : 'roadmaps'}${onlyMine && ready ? ', based on your department, skills, interests and projects' : ''}`;
    if (onlyMine && !ready) summary.textContent = '';

    listCol.replaceChildren(...list.map(rm => el('button', {
      type: 'button',
      class: `card card-tight roadmap-pick ${rm.id === selectedId ? 'active' : ''}`,
      'aria-pressed': String(rm.id === (oneColumn.matches ? openId : selectedId)),
      onclick: (e) => open(rm, e.currentTarget)
    },
      el('div.row.between', { style: { alignItems: 'flex-start' } },
        el('strong.small', { text: rm.role_track }),
        el('span.small.muted.nowrap', { text: `${rm.estimated_weeks} weeks` })
      ),
      el('div.small.muted', { style: { marginTop: '3px' }, text: `${rm.difficulty} · ${rm.steps.length} phases` }),
      rm.progress || matchBadge(rm.match) ? el('div.tag-list', { style: { marginTop: '7px' } },
        rm.progress ? el(`span.badge.${rm.progress.finished ? 'badge-green' : 'badge-ink'}`, {},
          rm.progress.finished ? icon('check') : null,
          rm.progress.finished ? 'Finished' : `${rm.progress.done.length} of ${rm.progress.total} done`) : null,
        matchBadge(rm.match)) : null
    )));
    if (list.length) renderDetail();
    else detail.replaceChildren(onlyMine && !ready ? '' : emptyState('🔍', 'No roadmaps match these filters', 'Try another level, length or department, or clear the filters.'));
  }

  /** Saves a change to the student's progress, then shows it and keeps the keyboard where it was. */
  async function saveProgress(rm, button, send, focus, message) {
    button.disabled = true;
    try {
      const { progress = null } = await send();
      rm.progress = progress;
      draw();
      if (selectedId === rm.id) detail.querySelector(focus)?.focus({ preventScroll: true });
      const text = message(progress);
      if (text) toast(text, 'success');
    } catch (e) {
      button.disabled = false;
      toast(e.message, 'error');
    }
  }

  function progressBox(rm) {
    const p = rm.progress;
    if (!rm.steps.length) return null;
    if (!p) {
      return el('div.roadmap-progress.row.between.wrap', {},
        el('span.small', { text: 'Follow this roadmap and tick off each phase as you finish it.' }),
        el('button.btn.btn-primary.roadmap-start', { type: 'button', text: 'Start this roadmap', onclick: (e) =>
          saveProgress(rm, e.currentTarget, () => api.post(`/career/roadmaps/${rm.id}/progress`), '.phase-tick', () => 'Roadmap started. Your progress now shows on your dashboard.') }));
    }
    return el('div.roadmap-progress', {},
      el('div.row.between.wrap', {},
        el('strong.small', { text: p.finished ? `Finished: all ${p.total} phases done` : `${p.done.length} of ${p.total} phases done` }),
        el('button.text-btn.small', { type: 'button', text: 'Stop following', onclick: (e) => {
          const button = e.currentTarget;
          confirmAction({
            title: 'Stop following this roadmap?', confirmLabel: 'Stop following', variant: 'danger',
            message: p.done.length ? 'Your ticks on this roadmap will be cleared.' : 'It will leave your dashboard. You can start it again at any time.',
            onConfirm: () => saveProgress(rm, button, () => api.del(`/career/roadmaps/${rm.id}/progress`).then(() => ({})), '.roadmap-start', () => 'You are no longer following this roadmap.')
          });
        } })),
      meter(p.total ? (p.done.length / p.total) * 100 : 0));
  }

  function tickButton(rm, st, i) {
    if (!rm.progress) return null;
    const done = rm.progress.done.includes(i);
    return el(`button.btn.btn-sm.phase-tick${done ? '.done' : ''}`, {
      type: 'button', 'aria-pressed': String(done), 'aria-label': `Phase ${i + 1}, ${st.title}: ${done ? 'done. Press to undo' : 'mark as done'}`, 'data-phase': i,
      onclick: (e) => saveProgress(rm, e.currentTarget, () => api.put(`/career/roadmaps/${rm.id}/progress`, { phase: i, title: st.title, done: !done }),
        `.phase-tick[data-phase="${i}"]`, (p) => (p.finished && !done ? 'Well done! You have finished this roadmap.' : ''))
    }, done ? icon('check') : null, done ? 'Done' : 'Mark as done');
  }

  const LINK_KIND = { course: ['book', 'Course'], test: ['clipboard', 'Test'], challenge: ['code', 'Challenge'] };
  const phaseLinks = (links) => (links?.length ? el('div.phase-links', {},
    el('span.small.muted', { text: 'Learn and practise here' }),
    links.map(l => el('a.phase-link', { href: l.href }, icon(LINK_KIND[l.kind][0]),
      el('span', {}, el('b', { text: `${LINK_KIND[l.kind][1]}: ` }), l.title, l.part ? el('span.muted', { text: ` (see “${l.part}”)` }) : null)))) : null);

  function renderDetail() {
    const rm = roadmaps.find(x => x.id === selectedId);
    if (!rm) return;
    const m = rm.match;
    const known = new Set(m?.have || []);
    const depts = departmentsOf(rm);
    detail.replaceChildren(
      el('button.btn.btn-sm.roadmap-back', { type: 'button', onclick: backToList }, icon('arrow-left'), 'All roadmaps'),
      el('div.card', {},
        el('h2', { tabindex: '-1', text: rm.title }),
        el('div.row.wrap.roadmap-tags', {},
          rm.title.toLowerCase().includes(rm.role_track.toLowerCase()) ? null : el('span.badge.badge-ink', { text: rm.role_track }),
          levelBadge(rm.difficulty),
          el('span.badge.badge-ink', { text: `${rm.estimated_weeks} weeks` }),
          el('span.badge.badge-ink', { text: `${rm.steps.length} ${rm.steps.length === 1 ? 'phase' : 'phases'}` })
        ),
        rm.summary ? el('p.muted', { style: { margin: 0 }, text: rm.summary }) : null,
        el('p.small.muted', { style: { margin: '8px 0 0' }, text: depts.length ? `Suits: ${depts.join(', ')}` : 'Suits every department' }),
        m ? el('div.roadmap-fit', {},
          el('div.row.between.wrap', {},
            el('h3', { text: 'How it fits your profile' }),
            el('strong.small', { text: m.score >= 20 ? `${m.score}% match` : 'New direction' })
          ),
          m.reasons.length
            ? el('ul.small', {}, m.reasons.map(r => el('li', { text: r })))
            : el('p.small.muted', { style: { margin: '6px 0' }, text: 'This would be a new direction for you. Start with the first phase and see if you enjoy it.' }),
          m.next.length ? el('p.small.muted', { style: { margin: 0 }, text: `Learn next: ${m.next.join(', ')}` }) : null
        ) : null,
        progressBox(rm),
        el('hr.divider', { style: { margin: '14px 0' } }),
        rm.steps.length
          ? el('ol.path', {}, rm.steps.map((st, i) => el(`li.path-step${rm.progress?.done.includes(i) ? '.done' : ''}`, {},
            el('span.path-num', { 'aria-hidden': 'true' }, rm.progress?.done.includes(i) ? icon('check') : String(i + 1)),
            el('div', {},
              el('div.small.muted', { text: st.phase || 'Phase' }),
              el('h3', { text: st.title }),
              st.description ? el('p.small.muted', { style: { margin: '4px 0 9px' }, text: st.description }) : null,
              Array.isArray(st.skills) && st.skills.length
                ? el('div.tag-list', {}, st.skills.map(sk => (known.has(sk)
                  ? el('span.badge.badge-green', { title: 'Already in your profile' }, icon('check'), sk)
                  : el('span.badge.badge-ink', { text: sk }))))
                : null,
              phaseLinks(st.links),
              tickButton(rm, st, i)
            )
          )))
          : el('p.small.muted', { text: 'Steps will be added soon.' })
      )
    );
  }

  qBox.addEventListener('input', draw);
  [levelSel, lengthSel, deptSel, sortSel].forEach(c => c.addEventListener('change', draw));
  draw();

  page.classList.toggle('roadmap-open', Boolean(openId));
  page.append(
    el('div.page-head', {},
      el('h1', { text: 'Career roadmaps' }),
      el('p.muted', { text: 'Choose a role to see what to learn, in what order and how long it takes.' })
    ),
    careerSubNav('/career/roadmaps'),
    ...(roadmaps.length ? [
      el('div.roadmap-browse', {},
        el('div.seg.roadmap-seg', { role: 'group', 'aria-label': 'Which roadmaps to show' }, allBtn, mineBtn),
        el('div.roadmap-filters', {}, qBox, moreBtn, selects),
        profileNote,
        el('div.row.between.roadmap-count', {}, summary, clearBtn)),
      el('div.grid.roadmap-grid', {}, listCol, detail)
    ] : [emptyState('🗺️', 'No career roadmaps published yet', 'Career tracks will appear here once published.')]),
    el('div.notice.notice-info', { style: { marginTop: '22px' } },
      el('div.row.between.wrap', {},
        el('span', { text: 'Want advice based on your mock interview scores and weak topics?' }),
        el('a.btn.btn-sm', { href: '#/mock-interviews/roadmap', text: 'My interview learning roadmap →' })
      )
    )
  );

  // Once the page is in place: return to the same spot in the list, or show the chosen card.
  setTimeout(() => {
    if (openId) listCol.scrollTop = (listCol.querySelector('.roadmap-pick.active')?.offsetTop || 0) - 60;
    else if (oneColumn.matches && listPlace) window.scrollTo(0, listPlace);
    if (!openId) listPlace = 0;
  });
  return page;
}
