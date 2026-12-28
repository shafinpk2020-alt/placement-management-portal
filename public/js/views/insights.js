/* ==========================================================================
   Placement insights: the charts shared by the placement cell's overview, the
   analytics page and the officer dashboard. Each function takes the response
   of GET /api/insights/placement and returns one card, so a chart looks and
   behaves the same wherever it appears.
   ========================================================================== */
import { api } from '../api.js';
import { el, icon, relative, dateTime, emptyState, STATUS_STYLE } from '../ui.js';
import {
  chartCard, donutChart, barChart, groupedColumns, lineChart, histogram, histogramBins,
  funnelChart, radarChart, scatterChart, progressRows, fillMonthRows, COLOR
} from '../charts.js';
import { companyLogo } from '../company.js';

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const lpa = (n) => `₹${Number(n).toFixed(Number(n) % 1 ? 2 : 1)} LPA`;

export const STAGE_LABEL = { applied: 'Applied', shortlisted: 'Shortlisted', in_process: 'In process', offered: 'Offer released', hired: 'Hired' };
const STATUS_ORDER = ['applied', 'shortlisted', 'in_process', 'offered', 'hired', 'rejected', 'declined', 'withdrawn'];
export const STATUS_COLOR = {
  applied: 'var(--series-2)', shortlisted: 'var(--series-4)', in_process: 'var(--series-5)',
  offered: 'var(--series-3)', hired: 'var(--series-1)',
  rejected: 'var(--series-off)', declined: 'var(--line-ctl)', withdrawn: 'var(--line-ctl)'
};
export const statusLabel = (s) => STATUS_STYLE[s]?.[1] || s;
const ROLE_TYPE = { fulltime: 'Full time', internship: 'Internship', 'intern+ppo': 'Intern + PPO' };

/** Figures for the charts, or null when the running server predates them. */
export const loadInsights = (path) => api.get(`/insights/${path}`).catch(() => null);

export function insightsUnavailable() {
  return el('div.notice.notice-info', {
    text: 'The charts could not load. If the portal was updated while the server was running, restart the server and refresh this page.'
  });
}

/**
 * Says when the figures were counted, and how many of the records behind them
 * are demonstrations. Nobody may take demonstration data for college results.
 */
export function dataNote(d, { action } = {}) {
  if (!d?.generated_at) return null;
  const q = d.data_quality || {};
  const parts = [['students', 'student record'], ['applications', 'application'], ['drives', 'drive']]
    .filter(([k]) => q[k]?.demo).map(([k, one]) => `${q[k].demo} of ${plural(q[k].total, one)}`);
  return el('div.data-note', {},
    parts.length ? el('span.badge.badge-ochre', { text: 'Demo data' }) : null,
    parts.length ? el('span.data-text', {}, `Counted here: ${parts.join(', ')} ${q.has_demo && parts.length === 1 && /^1 of/.test(parts[0]) ? 'is' : 'are'} demonstration data. These are not verified college results. `, action || null) : null,
    el('span.data-when', {}, 'Last updated ', el('time', { datetime: d.generated_at, text: dateTime(d.generated_at) })));
}

/* ------------------------------------------------------------ the charts */

export function successCard(d, span) {
  const { students, placed, rate } = d.kpis;
  return chartCard({
    title: 'Placement success rate', hint: 'Students placed out of all registered students', span,
    empty: students ? null : { icon: 'donut', title: 'No students here', text: 'No student record matches these filters.' },
    chart: students ? donutChart([
      { label: 'Placed', value: placed, color: COLOR.placed },
      { label: 'Not placed yet', value: students - placed, color: COLOR.off }
    ], { center: { value: `${rate}%`, label: 'placed' }, unit: 'students', describe: 'Placement success rate' }) : null,
    table: { head: ['Status', 'Students'], rows: [['Placed', placed], ['Not placed yet', students - placed], ['Total', students]] }
  });
}

export function trendCard(d, span) {
  const points = fillMonthRows(d.monthly, ['applications', 'offers', 'hires']);
  const series = [
    { label: 'Applications', color: COLOR.applications },
    { label: 'Offers made', color: COLOR.offered },
    { label: 'Students hired', color: COLOR.hired }
  ];
  return chartCard({
    title: 'Monthly placement trend', hint: 'Applications, offers and hires in each month', span,
    empty: points.length ? null : { icon: 'line', title: 'No activity yet', text: 'The trend starts with the first application.' },
    chart: points.length ? lineChart(points, { series, describe: 'Monthly placement trend' }) : null,
    keys: series.map(s => ({ ...s, line: true })),
    table: { head: ['Month', 'Applications', 'Offers', 'Hires'], rows: points.map(p => [p.full, ...p.values]) }
  });
}

export function departmentCard(d, { span, limit, onSelect, action } = {}) {
  const all = d.by_department;
  const rows = limit ? all.slice(0, limit) : all;
  return chartCard({
    title: 'Placement by department', span, action,
    hint: limit && all.length > limit ? `Students placed out of those registered, top ${limit} of ${all.length} departments` : 'Students placed out of those registered',
    empty: rows.length ? null : { icon: 'building', title: 'No departments to show', text: 'No student record matches these filters.' },
    chart: rows.length ? barChart(rows.map(r => ({
      label: r.label, values: [r.placed], of: r.total, ofLabel: 'registered', note: `${r.rate}% placed`,
      onSelect: onSelect && r.label !== 'Not set' ? () => onSelect(r.label) : undefined
    })), { series: [{ label: 'placed', color: COLOR.placed }], valueText: (r) => `${r.values[0]} of ${r.of}`, describe: 'Placement by department' }) : null,
    keys: [{ label: 'Placed', color: COLOR.placed }, { label: 'Registered', color: 'var(--track)' }],
    table: { head: ['Department', 'Registered', 'Placed', 'Rate'], rows: all.map(r => [r.label, r.total, r.placed, `${r.rate}%`]) }
  });
}

export function companyCard(d, { span, limit, onSelect } = {}) {
  const past = (c) => Math.max(0, (c.offers ?? 0) - c.offered - c.hired);     // declined, or closed after the offer
  const withOffers = d.by_company.filter(c => c.offered + c.hired + past(c) > 0);
  const rows = limit ? withOffers.slice(0, limit) : withOffers;
  const series = [{ label: 'Hired', color: COLOR.hired }, { label: 'Offer awaiting reply', color: COLOR.offered }];
  const closed = withOffers.some(past);
  if (closed) series.push({ label: 'Declined or closed', color: COLOR.off });
  return chartCard({
    title: 'Job offers by company', hint: 'Offers each company has made so far', span,
    empty: rows.length ? null : { icon: 'handshake', title: 'No offers yet', text: 'Companies appear here once they release an offer.' },
    chart: rows.length ? barChart(rows.map(c => ({
      label: c.label, mark: companyLogo(c.label, c.logo, 'span.logo-chip.logo-chip-xs', 96), values: closed ? [c.hired, c.offered, past(c)] : [c.hired, c.offered], note: plural(c.applications, 'application'),
      onSelect: onSelect ? () => onSelect(c.id) : undefined
    })), { series, describe: 'Job offers by company' }) : null,
    keys: series,
    table: { head: ['Company', 'Applications', 'Offers made', 'Offers pending', 'Hired'], rows: d.by_company.map(c => [c.label, c.applications, c.offered + c.hired + past(c), c.offered, c.hired]) }
  });
}

export function salaryCard(d, { span, figures = false } = {}) {
  const s = d.salary;
  const bins = s.count ? histogramBins(s.values, { step: 1 }) : [];
  return chartCard({
    title: 'Salary distribution', span,
    hint: s.count ? `${plural(s.count, 'placed student')} with a recorded package` : 'Packages of placed students',
    empty: s.count ? null : { icon: 'salary', title: 'No packages recorded', text: 'Salaries appear here when a placed student has a package on record.' },
    chart: s.count ? el('div', {},
      figures ? el('div.trio', {},
        [['Highest', s.highest], ['Average', s.average], ['Lowest', s.lowest]].map(([k, v]) => el('div', {}, el('span', { text: k }), el('b', { text: lpa(v) })))) : null,
      histogram(s.values, {
        step: 1, format: (v) => `₹${v}`, unit: 'students', mark: { value: s.average, label: `Average ${lpa(s.average)}` },
        color: COLOR.placed, height: figures ? 190 : 230, describe: 'Salary distribution in lakh rupees a year'
      }),
      el('p.axis-note', { text: 'Package in lakh rupees a year' })) : null,
    table: { head: ['Package (LPA)', 'Students'], rows: bins.map(b => [`₹${b.from} to ₹${b.to}`, b.count]) }
  });
}

export function funnelCard(d, { span, title = 'Application funnel', hint = 'How far applications have got' } = {}) {
  const total = d.funnel[0]?.count || 0;
  const closed = Object.fromEntries(d.by_status.map(s => [s.label, s.value]));
  const out = [['rejected', 'not selected'], ['declined', 'offers declined'], ['withdrawn', 'withdrawn']]
    .filter(([k]) => closed[k]).map(([k, text]) => `${closed[k]} ${text}`);
  return chartCard({
    title, hint, span,
    empty: total ? null : { icon: 'funnel', title: 'No applications yet', text: 'The funnel fills in as students apply.' },
    chart: total ? funnelChart(d.funnel.map(s => ({ label: STAGE_LABEL[s.key], count: s.count })), { describe: title }) : null,
    foot: out.length ? el('span', { text: `Closed along the way: ${out.join(', ')}.` }) : null,
    table: { head: ['Stage reached', 'Applications', 'Of all'], rows: d.funnel.map(s => [STAGE_LABEL[s.key], s.count, `${total ? Math.round((s.count / total) * 100) : 0}%`]) }
  });
}

export function statusCard(d, span, { title = 'Applications by status', hint = 'Where every application stands today' } = {}) {
  const rows = [...d.by_status].sort((a, b) => STATUS_ORDER.indexOf(a.label) - STATUS_ORDER.indexOf(b.label));
  const total = rows.reduce((s, r) => s + r.value, 0);
  // Closed applications share one grey slice; the table lists them separately.
  const live = rows.filter(r => !['rejected', 'declined', 'withdrawn'].includes(r.label));
  const closed = rows.filter(r => !live.includes(r)).reduce((s, r) => s + r.value, 0);
  return chartCard({
    title, hint, span,
    empty: total ? null : { icon: 'send', title: 'No applications yet', text: 'Each application shows here with its current status.' },
    chart: total ? donutChart([
      ...live.map(r => ({ label: statusLabel(r.label), value: r.value, color: STATUS_COLOR[r.label] })),
      { label: 'Closed', value: closed, color: COLOR.off }
    ], {
      center: { value: total, label: total === 1 ? 'application' : 'applications' }, describe: title
    }) : null,
    table: { head: ['Status', 'Applications'], rows: rows.map(r => [statusLabel(r.label), r.value]) }
  });
}

export function skillsCard(d, span) {
  const axes = d.skills.slice(0, 7);
  const asked = axes.some(s => s.drives);
  const series = [{ label: 'Students who list it', color: 'var(--series-1)' }, ...(asked ? [{ label: 'Drives that ask for it', color: 'var(--series-3)' }] : [])];
  return chartCard({
    title: 'Skills: students and drives', hint: 'Share of students with a skill, beside the share of drives that ask for it', span,
    empty: axes.length >= 3 ? null : { icon: 'radar', title: 'Not enough skills listed', text: 'This chart needs at least three skills on student profiles.' },
    chart: axes.length >= 3 ? radarChart(axes.map(s => ({
      label: s.label, values: asked ? [s.students_pct, s.drives_pct] : [s.students_pct],
      detail: [`of students (${s.students})`, `of drives (${s.drives})`]
    })), { series, describe: 'Skills students have and drives ask for' }) : null,
    keys: series,
    table: { head: ['Skill', 'Students', 'Drives'], rows: d.skills.map(s => [s.label, `${s.students} (${s.students_pct}%)`, `${s.drives} (${s.drives_pct}%)`]) }
  });
}

export function academicCard(d, span) {
  const pts = d.academic.filter(p => !p.placed || p.package);
  const avg = (list) => (list.length ? (list.reduce((s, p) => s + p.cgpa, 0) / list.length).toFixed(2) : '–');
  const yes = d.academic.filter(p => p.placed);
  const no = d.academic.filter(p => !p.placed);
  return chartCard({
    title: 'Academic performance and placement', hint: 'Each dot is one student: CGPA across, package up', span,
    empty: pts.length ? null : { icon: 'scatter', title: 'No academic records', text: 'Students appear here once their CGPA is on file.' },
    chart: pts.length ? scatterChart(pts.map(p => ({
      x: p.cgpa, y: p.package, title: p.department,
      rows: [{ value: Number(p.cgpa).toFixed(2), label: 'CGPA' }, p.package ? { value: lpa(p.package), label: 'package', color: COLOR.placed } : { value: 'Not placed yet', label: '', color: COLOR.off }]
    })), { xLabel: 'CGPA', yLabel: 'Package (LPA)', bandLabel: 'Not placed yet', yFormat: (v) => `₹${v}`, describe: 'CGPA against package' }) : null,
    keys: [{ label: 'Placed', color: COLOR.placed }, { label: 'Not placed yet', color: COLOR.off }],
    foot: yes.length && no.length ? el('span', { text: `Average CGPA: ${avg(yes)} among placed students, ${avg(no)} among the rest.` }) : null,
    table: {
      head: ['Department', 'CGPA', 'Package'],
      rows: [...d.academic].sort((a, b) => (b.package || 0) - (a.package || 0) || b.cgpa - a.cgpa)
        .map(p => [p.department, Number(p.cgpa).toFixed(2), p.package ? lpa(p.package) : p.placed ? 'Placed, not recorded' : 'Not placed'])
    }
  });
}

export function categoryCard(d, span) {
  const total = d.job_categories.reduce((s, r) => s + r.value, 0);
  return chartCard({
    title: 'Job categories', hint: 'Openings by the hiring company’s industry', span,
    empty: total ? null : { icon: 'briefcase', title: 'No openings', text: 'Categories appear when a published drive lists its openings.' },
    chart: total ? donutChart(d.job_categories, { center: { value: total, label: 'openings' }, unit: 'openings', describe: 'Openings by industry' }) : null,
    foot: d.job_types.length ? el('span', { text: `Drives by type: ${d.job_types.map(t => `${t.value} ${(ROLE_TYPE[t.label] || t.label).toLowerCase()}`).join(', ')}.` }) : null,
    table: { head: ['Industry', 'Openings'], rows: d.job_categories.map(r => [r.label, r.value]) }
  });
}

export function yearCard(d, span) {
  const rows = d.by_year.filter(r => r.label !== 'Not set');
  const missing = d.by_year.find(r => r.label === 'Not set');
  const series = [{ label: 'Registered', color: COLOR.students }, { label: 'Placed', color: COLOR.placed }];
  return chartCard({
    title: 'Placement by graduating batch', hint: 'Registered and placed students in each graduating batch', span,
    empty: rows.length ? null : { icon: 'calendar', title: 'No batches on record', text: 'Batches appear once students add their graduating year.' },
    chart: rows.length ? groupedColumns(rows.map(r => ({ label: `Batch ${r.label}`, values: [r.total, r.placed], note: `${r.rate}% placed` })), { series, describe: 'Placement by graduating batch' }) : null,
    keys: series,
    foot: missing ? el('span', { text: `${plural(missing.total, 'student')} without a batch year ${missing.total === 1 ? 'is' : 'are'} not shown.` }) : null,
    table: { head: ['Batch', 'Registered', 'Placed', 'Rate'], rows: d.by_year.map(r => [r.label, r.total, r.placed, `${r.rate}%`]) }
  });
}

export function progressCard(drives, { span, title = 'Recruitment progress', hint = 'Openings filled in each drive', hrefOf, limit = 6 } = {}) {
  const rows = drives.slice(0, limit);
  return chartCard({
    title, hint, span,
    empty: rows.length ? null : { icon: 'briefcase', title: 'No drives yet', text: 'Progress shows here once a drive is published.' },
    chart: rows.length ? progressRows(rows.map(r => ({ ...r, sub: r.company, href: hrefOf?.(r) })), { describe: title }) : null,
    keys: [{ label: 'Hired', color: COLOR.hired }, { label: 'Offer awaiting reply', color: COLOR.offered }, { label: 'Still open', color: 'var(--track)' }],
    table: { head: ['Drive', 'Openings', 'Applied', 'Offers pending', 'Hired'], rows: drives.map(r => [r.title, r.openings, r.applications, r.offered, r.hired]) }
  });
}

/* -------------------------------------------------------------- timelines */

const MOVES = {
  applied: ['send', 'blue', (n) => `${plural(n, 'student')} applied`],
  shortlisted: ['list', 'violet', (n) => `${plural(n, 'candidate')} shortlisted`],
  in_process: ['activity', 'violet', (n) => `${plural(n, 'candidate')} moved into the rounds`],
  offered: ['award', 'amber', (n) => `${plural(n, 'offer')} released`],
  hired: ['user-check', 'teal', (n) => `${plural(n, 'student')} hired`],
  rejected: ['x', 'grey', (n) => `${plural(n, 'candidate')} not selected`],
  withdrawn: ['undo', 'grey', (n) => `${plural(n, 'application')} withdrawn`],
  declined: ['x', 'grey', (n) => `${plural(n, 'offer')} declined`]
};

/** rows: [{ glyph, tone, title, sub, at, href }] */
export function timeline(rows) {
  return el('ul.timeline', {}, rows.map(r => el('li', {},
    el(`span.tl-ico.${r.tone || 'blue'}`, {}, icon(r.glyph)),
    el(r.href ? 'a.tl-main' : 'div.tl-main', { href: r.href }, el('b', { text: r.title }), r.sub ? el('span', { text: r.sub }) : null),
    el('time', { text: relative(r.at) })
  )));
}

export function activityCard(list, { span, title = 'Recruitment activity', hint = 'Latest movement across all drives', hrefOf } = {}) {
  return el(`div.card${span ? `.span-${span}` : ''}`, {},
    el('div.card-head', {}, el('div', {}, el('h3', { text: title }), el('p.small.muted.card-hint', { text: hint }))),
    list.length
      ? timeline(list.map(a => {
        const [glyph, tone, text] = MOVES[a.status] || MOVES.applied;
        return { glyph, tone, title: text(a.count), sub: `${a.title} · ${a.company}`, at: a.at, href: hrefOf?.(a) };
      }))
      : emptyState('activity', 'No activity yet', 'Applications, offers and hires are logged here as they happen.')
  );
}
