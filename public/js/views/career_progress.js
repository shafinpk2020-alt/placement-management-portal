import { el, meter } from '../ui.js';

/** The roadmaps a student is working through, for the dashboard and Career guidance. Nothing until one is started. */
export function roadmapProgressCard(roadmaps, attrs = {}) {
  const following = (roadmaps || []).filter(r => r.progress && !r.progress.finished && r.steps.length)
    .sort((a, b) => b.progress.updated_at.localeCompare(a.progress.updated_at));
  if (!following.length) return null;
  return el('section.card.span-12.my-roadmaps', attrs,
    el('div.row.between.wrap', {},
      el('h3', { text: following.length > 1 ? 'My roadmaps' : 'My roadmap' }),
      el('a.small', { href: '#/career/roadmaps', text: 'All roadmaps →' })),
    following.slice(0, 3).map(r => {
      const { done, total } = r.progress;
      const next = r.steps.findIndex((s, i) => !done.includes(i));
      return el('div.my-roadmap', {},
        el('div.my-roadmap-main', {},
          el('div.row.between.wrap', {},
            el('strong', { text: r.title }),
            el('span.small.muted', { text: `${done.length} of ${total} phases done` })),
          meter((done.length / total) * 100),
          el('p.small.muted', { text: `Next: phase ${next + 1}, ${r.steps[next].title}` })),
        el('a.btn.btn-sm.btn-primary', { href: `#/career/roadmaps?open=${r.id}`, 'aria-label': `Continue ${r.title}`, text: 'Continue' }));
    }));
}
