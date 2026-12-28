/** The placement cell's page for the outside AI service: status, limits and usage. */
import { api } from '../api.js';
import { el, field, input, pageHead, toast, confirmAction, dateTime, date } from '../ui.js';
import { kpi, chartCard, barChart } from '../charts.js';

const STATES = {
  not_configured: ['Not connected', 'badge'], off: ['Turned off', 'badge'], untested: ['Key added, not tested yet', 'badge-ochre'], connected: ['Connected', 'badge-green'], failing: ['Not working', 'badge-clay']
};
const usd = (n) => (n ? `$${n < 0.01 ? n.toFixed(4) : n.toFixed(2)}` : '$0');
const count = (n) => Number(n || 0).toLocaleString('en-IN');

export async function adminAiView() {
  const page = el('div.page');
  async function draw() {
    const d = await api.get('/ai/admin');
    const s = d.status;
    const [label, cls] = STATES[s.state];
    const test = el('button.btn.btn-primary', { type: 'button', text: 'Test the connection', disabled: !s.configured, onclick: async () => {
      test.disabled = true;
      try { const r = await api.post('/ai/test', {}); toast(r.message, r.ok ? 'ok' : 'error'); } catch (e) { toast(e.message, 'error'); }
      draw();
    } });
    const enabled = el('input', { type: 'checkbox', checked: d.settings.enabled === 1 });
    const fields = Object.fromEntries([['student_daily_limit', 1], ['portal_daily_limit', 1], ['monthly_budget_usd', '0.01']].map(([k, step]) => [k, input(k, { type: 'number', min: '0', step, value: String(d.settings[k]) })]));
    const save = async () => {
      try {
        const r = await api.put('/ai/settings', { enabled: enabled.checked, ...Object.fromEntries(Object.entries(fields).map(([k, n]) => [k, n.value])) });
        toast(r.message);
        draw();
      } catch (e) { toast(e.message, 'error'); }
    };
    page.replaceChildren(...[
      pageHead({ title: 'AI service', lede: 'The outside AI service behind CareerBot, resume advice, mock interviews and soft skills. Every tool works without it.' }),
      el('div.card', {},
        el('div.row.between.wrap', {}, el('div', {}, el('h2', {}, 'Status '), el(`span.badge.${cls}`, { text: label })), test),
        s.configured
          ? el('p.muted', { text: `${s.label}, model ${s.model}.${s.checked_at ? ` Last answer or error ${dateTime(s.checked_at)}.` : ''}` })
          : el('p.muted', { text: `${s.problem || 'No API key has been added.'} The portal's own rules are used for every reply.` }),
        s.error ? el('div.notice.notice-warn', { text: s.error }) : null,
        s.configured && !s.priced ? el('p.small.muted', { text: 'The price of this model is not known here, so cost shows as $0 and the monthly budget cannot stop it. The daily limits still apply.' }) : null,
        el('details.ai-setup', { open: s.configured ? null : '' }, el('summary', { text: 'How to connect a service' }),
          el('ol', {},
            el('li', { text: 'Get an API key from Google Gemini, OpenAI or Anthropic Claude, on an account the college owns.' }),
            el('li', { text: 'On the server, put AI_PROVIDER (gemini, openai or claude), AI_API_KEY and AI_MODEL in the .env file. Never paste a key into this website or an email.' }),
            el('li', { text: 'Restart the portal, open this page and press Test the connection.' })),
          el('p.small', { text: 'Google\'s free Gemini tier may use what is sent to improve its products, and people may read it. Use a paid key for student information. Check that the provider\'s terms suit the ages of your students.' }))),
      el('div.kpis.ss-kpis.ss-four.section', {},
        kpi({ glyph: 'sparkle', label: 'Requests today', value: count(d.today.calls), detail: `Limit ${count(d.settings.portal_daily_limit)}`, show: '#ai-usage' }),
        kpi({ glyph: 'chart', label: 'Estimated cost this month', value: usd(d.month.cost), detail: d.settings.monthly_budget_usd > 0 ? `Budget $${d.settings.monthly_budget_usd}` : 'No budget set', show: '#ai-limits' }),
        kpi({ glyph: 'layers', label: 'Tokens this month', value: count(d.month.input_tokens + d.month.output_tokens), detail: `${count(d.month.input_tokens)} in, ${count(d.month.output_tokens)} out`, show: '#ai-usage' }),
        kpi({ glyph: 'users', label: 'Students who agreed', value: count(d.students.agreed), detail: `Of ${count(d.students.total)}`, href: '#/admin/users' })),
      el('div.grid.grid-2.section', { style: { alignItems: 'start' } },
        el('div#ai-limits.card', {}, el('div.card-head', {}, el('div', {}, el('h2', { text: 'Limits' }), el('p.small.muted.card-hint', { text: 'After a limit is reached, the portal\'s own rules take over until it resets.' }))),
          el('label.check', {}, enabled, el('span', { text: 'Allow the AI service' })),
          el('div.stack-sm', { style: { marginTop: '12px' } },
            field('Requests a day for one student', fields.student_daily_limit),
            field('Requests a day for the whole portal', fields.portal_daily_limit),
            field('Monthly budget in US dollars', fields.monthly_budget_usd, '0 means no budget. Costs are estimates from public prices. Set a hard limit with the provider too.')),
          el('div.row', { style: { marginTop: '14px' } }, el('button.btn.btn-primary', { type: 'button', text: 'Save limits', onclick: () => (d.settings.enabled === 1 && !enabled.checked && s.configured
            ? confirmAction({ title: 'Turn the AI service off?', message: 'Students go back to the portal\'s own rules at once.', confirmLabel: 'Turn off', onConfirm: save }) : save()) }))),
        el('div#ai-usage.card', {}, el('div.card-head', {}, el('div', {}, el('h2', { text: 'Use in the last 30 days' }), el('p.small.muted.card-hint', { text: 'Only counts are kept. What students ask is not shown to staff.' }))),
          d.by_feature.length
            ? el('div', {}, el('div.table-wrap', {}, el('table', {}, el('thead', {}, el('tr', {}, ['Tool', 'Requests', 'Answered', 'Tokens', 'Est. cost', 'Avg. time'].map(h => el('th', { text: h })))),
              el('tbody', {}, d.by_feature.map(f => el('tr', {}, [f.label, count(f.calls), count(f.ok), count(f.tokens), usd(f.cost), f.avg_ms ? `${(f.avg_ms / 1000).toFixed(1)} s` : '–'].map(v => el('td', { text: v }))))))))
            : el('p.muted', { text: 'No requests yet.' }),
          d.problems.length ? el('div.section', {}, el('h3', { text: 'Problems' }), el('ul.plain-list.small', {}, d.problems.map(p => el('li', { text: `${p.text} ${count(p.calls)} ${p.calls === 1 ? 'time' : 'times'}, last on ${date(p.last_at)}` })))) : null)),
      d.by_day.length > 1 ? el('div.section', {}, chartCard({ title: 'Requests by day', chart: barChart(d.by_day.map(x => ({ label: date(x.day), values: [x.calls] })), { series: [{ label: 'Requests', color: 'var(--series-1)' }], describe: 'Requests by day' }) })) : null].filter(Boolean));
  }
  await draw();
  return page;
}
