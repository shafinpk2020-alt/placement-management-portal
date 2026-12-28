/* ==========================================================================
   Interview conversion, year comparison and the report downloads. Everything
   here is counted by the server (server/utils/placementAnalytics.js), and the
   downloads use the same code, so a card and a report always agree.

   A null from the server means the portal has no such data. It is written
   "Not recorded" and never drawn or shown as zero.
   ========================================================================== */
import { api } from '../api.js';
import { el, field, input, select, modal, toast } from '../ui.js';
import { chartCard, funnelChart, groupedColumns } from '../charts.js';
import { is, state } from '../store.js';

const MISSING = 'Not recorded';
const longDay = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const count = (n) => (n === null ? MISSING : n.toLocaleString('en-IN'));
const percent = (n) => (n === null ? '–' : `${n.toFixed(1)}%`);
const people = (n) => `${n} student${n === 1 ? '' : 's'}`;

export const mayReport = () => is.admin() || (is.officer() && Boolean(state.permissions?.view_placement_reports));

/* ------------------------------------------------------ interview conversion */
export function conversionCard(d, span) {
  const { steps, selected_without_interview: gap } = d.conversion;
  const total = steps[0].count;
  const of = (s) => (s.key === 'hired' || s.count === null ? null : (s.count / total) * 100);
  return chartCard({
    title: 'Interview conversion', hint: 'Applications at each step, and the students behind them', span,
    empty: total ? null : { icon: 'funnel', title: 'No applications here', text: 'No application matches these filters.' },
    chart: total ? funnelChart(steps.map(s => ({
      label: s.label, count: s.count, share: of(s),
      lines: s.count === null
        ? [{ value: MISSING, label: 'the portal has no attendance record' }]
        : s.key === 'hired'
          ? [{ value: s.students, label: 'different students' }]
          : [{ value: s.count, label: s.count === 1 ? 'application' : 'applications' }, { value: s.students, label: s.students === 1 ? 'student' : 'different students' }, { value: percent(of(s)), label: 'of all applications' }]
    })), { describe: 'Interview conversion', straight: true }) : null,
    foot: el('span', { text: `“Selected” has no status of its own in the portal, so it matches offers released.${gap ? ` ${gap} selected application${gap === 1 ? ' has' : 's have'} no interview entered here, so more interviews may have taken place.` : ''}` }),
    table: { head: ['Step', 'Applications', 'Students', 'Of all'], rows: steps.map(s => [s.label, s.key === 'hired' ? '–' : count(s.count), count(s.students), s.count === null ? MISSING : percent(of(s))]) }
  });
}

export function ratesCard(d, span) {
  const rows = d.conversion.rates;
  return chartCard({
    title: 'Conversion rates', hint: 'How each rate is worked out', span,
    empty: d.conversion.steps[0].count ? null : { icon: 'gauge', title: 'No rates yet', text: 'Rates need at least one application.' },
    chart: el('div.figures.whole', { tabindex: '0', role: 'region', 'aria-label': 'Conversion rates' }, el('table.plain.rates', {},
      el('thead', {}, el('tr', {}, el('th', { scope: 'col', text: 'Rate' }), el('th.right', { scope: 'col', text: 'Result' }))),
      el('tbody', {}, rows.map(r => el('tr', {},
        el('td', {}, el('b', { text: r.label }), el('div.small.muted', { text: r.formula.replace(' / ', ' ÷ ').replace(' x 100', ' × 100') })),
        el('td.right.num', {}, r.recorded
          ? [el('b', { text: percent(r.value) }), el('div.small.muted', { text: `${r.part} of ${r.whole}` })]
          : el('span.muted.none', { text: MISSING }))
      )))
    )),
    foot: el('span', { text: 'A dash means there is nothing to divide by.' })
  });
}

/* --------------------------------------------------------- year comparison */
const show = (v, unit) => (v === null ? MISSING : unit === 'percent' ? `${v.toFixed(1)}%` : unit === 'lpa' ? `₹${v.toFixed(2)} LPA` : v.toLocaleString('en-IN'));
function changed(v, unit) {
  if (v === null) return '–';
  const sign = v > 0 ? '+' : v < 0 ? '−' : '';
  const n = Math.abs(v);
  return `${sign}${unit === 'percent' ? `${n.toFixed(1)} points` : unit === 'lpa' ? `₹${n.toFixed(2)} LPA` : n.toLocaleString('en-IN')}`;
}
const growth = (v) => (v === null ? '–' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}%`);

/** Two cards: the counts side by side, and every measure in a table. */
export function comparisonCards(c, { chartSpan = 5, tableSpan = 7, datesIgnored = false } = {}) {
  const { current, previous, metrics } = c;
  const both = previous.recorded;
  const shown = metrics.filter(m => m.unit === 'count' && m.key !== 'eligible' && m.current !== null);
  const LABEL = { students: 'Students', applications: 'Applied', invited: 'Invited', selected: 'Selected', placed: 'Placed' };
  const series = [...(both ? [{ label: previous.label, color: 'var(--series-off)' }] : []), { label: current.label, color: 'var(--series-1)' }];
  const range = (r) => `${r.label} counts ${longDay(r.from)} to ${longDay(r.to)}`;
  const notes = [
    `${range(previous)}; ${range(current)}.`,
    c.incomplete ? 'This year is still running, so both years stop on the same day.' : null,
    both ? null : `The portal has no records for ${previous.label}, so there is nothing to compare with yet.`,
    ...[previous, current].filter(r => r.records_begin).map(r => `Records for ${r.label} begin on ${longDay(r.records_begin)}.`),
    'Eligible students are judged by today’s marks, for the running year only.',
    datesIgnored ? 'The dates chosen above are not used here.' : null
  ].filter(Boolean).join(' ');
  return [
    chartCard({
      title: 'Year over year', hint: both ? `${current.label} beside ${previous.label}` : `${current.label}; ${previous.label} is not recorded`, span: chartSpan,
      empty: shown.length ? null : { icon: 'calendar', title: 'No records', text: `The portal has no records for ${current.label}.` },
      chart: shown.length ? groupedColumns(shown.map(m => ({
        label: LABEL[m.key], full: m.label, values: both ? [m.previous, m.current] : [m.current],
        note: m.growth === null ? undefined : `${growth(m.growth)} from ${previous.label}`
      })), { series, describe: 'Year over year' }) : null,
      keys: series
    }),
    chartCard({
      title: 'Year comparison', hint: 'An academic year runs from 1 June to 31 May', span: tableSpan,
      chart: el('div.figures.whole', { tabindex: '0', role: 'region', 'aria-label': 'Year comparison' }, el('table.plain', {},
        el('thead', {}, el('tr', {}, ['Measure', previous.label, current.label, 'Change', 'Growth'].map((h, i) => el('th', { class: i ? 'right' : '', scope: 'col', text: h })))),
        el('tbody', {}, metrics.map(m => el('tr', {},
          el('td', { text: m.label }),
          el('td', { class: `right num${m.previous === null ? ' muted' : ''}`, text: show(m.previous, m.unit) }),
          el('td', { class: `right num${m.current === null ? ' muted' : ''}`, text: show(m.current, m.unit) }),
          el('td.right.num', { text: changed(m.difference, m.unit) }),
          el('td.right.num', { text: growth(m.growth) })
        )))
      )),
      foot: el('span', { text: notes })
    })
  ];
}

/* --------------------------------------------------------- report downloads */
const REPORTS = [
  ['summary', 'Overall placement summary', 'Main figures, departments, batches and the interview funnel'],
  ['students', 'Student placement details', 'One row for each student, with names and roll numbers'],
  ['companies', 'Company-wise recruitment', 'Applications, offers and packages for each company'],
  ['applications', 'Job application statistics', 'Applications by status, job, department and month'],
  ['interviews', 'Interview and selection analytics', 'The interview funnel, its rates and each company'],
  ['salary', 'Salary and package analysis', 'Package bands, averages and medians'],
  ['yearly', 'Academic year placement report', 'This year beside the one before, and every year on record']
];

/** options: from GET /insights/placement. filters: those already chosen on the page. */
export function openReports(options, filters = {}) {
  let chosen = 'summary';
  const f = { ...filters };
  const pick = (key, list, label) => field(label, select(key, list, f[key], { onchange: (e) => set(key, e.target.value) }));
  const day = (key, label) => field(label, input(key, { type: 'date', value: f[key] || '', onchange: (e) => set(key, e.target.value) }));
  const jobs = () => options.jobs.filter(j => !f.company || j.company === options.companies.find(c => String(c.id) === String(f.company))?.name);
  const controls = el('div.grid.grid-2');
  const note = el('p.small.muted', { role: 'status' });

  function set(key, value) {
    f[key] = value;
    if (key === 'academic_year' && value) f.from = f.to = '';
    if ((key === 'from' || key === 'to') && value) f.academic_year = '';
    if (key === 'company' && f.job && !jobs().some(j => String(j.id) === String(f.job))) f.job = '';
    for (const node of controls.querySelectorAll('select, input')) if (node.name !== key && node.name !== 'job') node.value = f[node.name] || '';
    if (key === 'company') controls.querySelector('[name=job]').replaceChildren(...jobOptions());
    explain();
  }
  const jobOptions = () => [['', 'All jobs'], ...jobs().map(j => [j.id, `${j.title}, ${j.company}`])].map(([v, text]) => el('option', { value: v, text, selected: String(v) === String(f.job || '') }));
  function explain() {
    note.textContent = chosen === 'students' ? 'This report names students. Share it only with people who need it.'
      : chosen === 'yearly' && (f.from || f.to) ? 'This report compares academic years, so clear the dates first.' : 'The file uses exactly these filters.';
  }
  controls.append(
    pick('academic_year', [['', 'All years'], ...options.academic_years], 'Academic year'),
    pick('year', [['', 'All batches'], ...options.years.map(y => [y, `Batch ${y}`])], 'Graduating batch'),
    day('from', 'From'), day('to', 'To'),
    pick('department', [['', 'All departments'], ...options.departments], 'Department'),
    pick('company', [['', 'All companies'], ...options.companies.map(c => [c.id, c.name])], 'Company'),
    field('Job', el('select', { name: 'job', onchange: (e) => set('job', e.target.value) }, jobOptions())),
    pick('records', [['', 'All records'], ['real', 'Real records only'], ['demo', 'Demonstration only']], 'Records')
  );
  const list = el('fieldset.report-pick', {}, el('legend', { text: 'Report' }), REPORTS.map(([key, title, text]) => {
    const radio = el('input', { type: 'radio', name: 'report', value: key, checked: key === chosen, onchange: () => { chosen = key; explain(); } });
    return el('label.check', {}, radio, el('span', {}, el('b', { text: title }), el('div.small.muted', { text })));
  }));
  explain();

  let busy = false;
  async function download(format) {
    if (busy) return;
    busy = true;
    try {
      const q = new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString();
      await api.download(`/reports/placement/${chosen}.${format}${q ? `?${q}` : ''}`, `meskc-placement-${chosen}.${format}`);
      toast('Report downloaded');
    } catch (e) { toast(e.message, 'error'); } finally { busy = false; }
  }
  modal({
    title: 'Download a report', width: '640px', body: el('div', {}, list, controls, note),
    actions: [
      { label: 'Excel', keepOpen: true, onClick: () => download('xlsx') },
      { label: 'PDF', variant: 'primary', keepOpen: true, onClick: () => download('pdf') }
    ]
  });
}
