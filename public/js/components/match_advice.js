/** Why a job scores what it does, what would raise it, and the learning plan built from the gaps. */
import { api } from '../api.js';
import { el, field, select } from '../ui.js';
import { aiAdviceBox } from './ai_consent.js';

const learnLink = (l) => el('a.btn.btn-sm', { href: l.href, title: l.subtitle || null, text: l.title });

/** On a drive's page. Fills itself in, and leaves the page alone if it cannot. */
export function matchAdviceCard(driveId) {
  const card = el('div.card.match-advice');
  api.get(`/recommendations/drives/${driveId}/advice`).then(({ advice: a }) => {
    card.append(...[
      el('div.card-head', {}, el('div', {}, el('h2', { text: `Your match: ${a.score}%` }),
        el('p.small.muted.card-hint', { text: 'The score shows how well you fit. Whether you can apply depends only on the eligibility rules.' }))),
      el('div.match-parts', {}, a.parts.map(p => el('div', {},
        el('div.row.between.small', {}, el('span', { text: `${p.label} (${p.weight}%)` }), el('b', { text: `${p.score}%` })),
        el('div.bar-track', {}, el('div.bar-fill', { style: { width: `${p.score}%` } }))))),
      a.have.length ? el('p.small', {}, el('b', { text: 'You have: ' }), a.have.join(', ')) : null,
      a.missing.length ? el('div.stack-sm', {}, el('h3', { text: 'It also asks for' }), a.missing.map(m => el('div.match-gap', {},
        el('b.small', { text: m.skill }),
        m.learn.length ? m.learn.map(learnLink) : el('span.tiny.muted', { text: 'No course for this in the portal yet' })))) : null,
      a.steps.length ? el('div', {}, el('h3', { text: 'What else would help' }), el('ul.plain-list.small', {}, a.steps.map(s => el('li', {}, s.text, ' ', el('a', { href: s.href, text: 'Open' }), el('span.muted', { text: ` · up to +${s.worth}` }))))) : null,
      aiAdviceBox({
        label: 'Get AI advice for this job', ask: () => api.post(`/recommendations/drives/${driveId}/advice`, {}),
        show: (ai) => el('div', {}, el('p', { text: ai.summary }), ai.tips.length ? el('ul.plain-list', {}, ai.tips.map(t => el('li', { text: t }))) : null)
      })].filter(Boolean));
  }).catch(() => card.remove());
  return card;
}

export function learningPlanCard() {
  const host = el('div');
  const hours = select('hours', [['4', '4 hours'], ['8', '8 hours'], ['12', '12 hours'], ['20', '20 hours']], '8', { onchange: () => load() });
  const card = el('div.card', {},
    el('div.card-head', {}, el('div', {}, el('h2', { text: 'Your learning plan' }),
      el('p.small.muted.card-hint', { text: 'Portal courses in the order that adds most to your matches with open drives.' })),
      field('Study time a week', hours)), host);
  async function load() {
    try {
      const p = await api.get(`/recommendations/learning-plan?hours=${hours.value}`);
      if (!p.has_skills) return host.replaceChildren(el('p.muted', { text: 'Your profile covers the skills that open drives ask for. A new plan appears here when new drives open.' }));
      host.replaceChildren(...[
        el('ol.plan-steps', {}, p.steps.map(s => el('li', {},
          el('div.plan-when', { text: s.weeks }),
          el('div.grow', {},
            el('a', { href: s.href }, el('b', { text: s.title })),
            s.parts.length ? el('p.small.muted', { text: `Modules: ${s.parts.join('; ')}` }) : null,
            el('p.small', { text: `For ${s.skills.map(k => k.skill + (k.gain > 0 ? ` (up to +${k.gain})` : '')).join(', ')} · about ${s.hours} hours` }),
            s.test ? el('p.small', {}, 'Then check yourself: ', el('a', { href: s.test.href, text: s.test.title })) : null)))),
        p.uncovered.length ? el('div.stack-sm', {}, el('h3', { text: 'Other skills to pick up' }), p.uncovered.map(u => el('div.match-gap', {}, el('b.small', { text: u.skill }), u.links.length ? u.links.map(learnLink) : el('span.tiny.muted', { text: 'Ask the Placement Cell for a suggestion' })))) : null].filter(Boolean));
    } catch (e) { host.replaceChildren(el('div.notice.notice-warn', { text: e.message })); }
  }
  load();
  return card;
}
