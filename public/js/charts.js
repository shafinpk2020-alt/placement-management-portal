/* ==========================================================================
   Charts: drawn as SVG and HTML in the portal's own colours. No library.

   Every chart takes plain data and returns a DOM node. Shared rules:
     - colours come from the --series tokens, in their fixed order
     - text uses text colours; the mark beside it carries the series colour
     - hover or keyboard focus shows a tooltip, and chartCard() offers the same
       figures as a table, so nothing depends on colour or on a mouse
     - charts draw at their real width and redraw when it changes, so labels
       stay the same size on a phone as on a desktop

   Contents: chartCard, kpi, legend, donutChart, barChart, groupedColumns,
             lineChart, histogram, funnelChart, radarChart, scatterChart,
             heatmapChart, progressRows, month helpers
   ========================================================================== */
import { el, icon, clear } from './ui.js';

const NS = 'http://www.w3.org/2000/svg';
const svgEl = (tag, attrs, text) => {
  const n = document.createElementNS(NS, tag);
  Object.entries(attrs || {}).forEach(([k, v]) => { if (v !== null && v !== undefined) n.setAttribute(k, v); });
  if (text !== undefined) n.textContent = text;
  return n;
};

/** Fixed meaning for colours that appear on more than one chart. */
export const COLOR = {
  applications: 'var(--series-2)',
  students: 'var(--series-off)',
  placed: 'var(--series-1)',
  hired: 'var(--series-1)',
  offered: 'var(--series-3)',
  rest: 'var(--track)',
  off: 'var(--series-off)'
};
const SERIES = ['var(--series-1)', 'var(--series-2)', 'var(--series-3)', 'var(--series-4)', 'var(--series-5)'];

const num = (n) => Number(n || 0).toLocaleString('en-IN');
const share = (v, total) => (total ? Math.round((v / total) * 100) : 0);

/* ------------------------------------------------------------- scaffolding */

/** Round an axis up so its four steps land on whole, clean numbers. */
function niceMax(v) {
  if (v <= 4) return 4;
  const mag = 10 ** Math.floor(Math.log10(v));
  return [1, 1.2, 1.6, 2, 2.4, 3.2, 4, 6, 8, 10].map(m => Math.round(m * mag)).find(m => m >= v && m % 4 === 0)
    || Math.ceil(v / 4) * 4;
}

/** A tooltip that stays inside its chart. rows: [{ label, value, color }] */
function tooltip(wrap) {
  const node = el('div.chart-tip', { 'aria-hidden': 'true' });
  wrap.append(node);
  // A new size leaves the old position outside the chart, where it would widen the page.
  new ResizeObserver(() => { node.classList.remove('on'); node.style.left = '0'; }).observe(wrap);
  return {
    show(x, y, title, rows) {
      node.replaceChildren(
        el('div.tip-title', { text: title }),
        ...rows.map(r => el('div.tip-row', {},
          r.color ? el('i', { style: { background: r.color } }) : null,
          el('b', { text: String(r.value) }),
          r.label ? el('span', { text: r.label }) : null))
      );
      node.classList.toggle('moving', node.classList.contains('on'));
      node.classList.add('on');
      const half = node.offsetWidth / 2;
      const left = Math.max(half, Math.min(wrap.clientWidth - half, x));
      const above = y - node.offsetHeight - 12;
      node.style.left = `${left}px`;
      node.style.top = `${above < -8 ? y + 16 : above}px`;
    },
    hide() { node.classList.remove('on'); }
  };
}

/** Wire one mark to the tooltip for mouse, touch and keyboard. */
function hoverable(node, label, show, hide) {
  node.setAttribute('tabindex', '0');
  node.setAttribute('aria-label', label);
  if (!node.getAttribute('role') && !/^(A|BUTTON)$/.test(node.tagName)) node.setAttribute('role', 'img');
  node.addEventListener('pointerenter', show);
  node.addEventListener('pointerleave', hide);
  node.addEventListener('focus', show);
  node.addEventListener('blur', hide);
}

/** Draw at the container's real width, and again whenever that changes. */
function drawn(height, label, paint) {
  const wrap = el('div.chart', { style: { minHeight: `${height}px` } });
  let last = 0;
  new ResizeObserver(() => {
    const w = Math.round(wrap.clientWidth);
    if (!w || Math.abs(w - last) < 2) return;
    const first = last === 0;
    last = w;
    clear(wrap);
    const svg = svgEl('svg', { width: w, height, viewBox: `0 0 ${w} ${height}`, role: 'group', 'aria-label': label, class: first ? 'enter' : null });
    wrap.append(svg);
    paint(svg, w, height, tooltip(wrap));
  }).observe(wrap);
  return wrap;
}

/** Horizontal gridlines with labels; returns the value-to-y function. */
function yAxis(svg, { w, pad, plotH, max, format = num, steps = 4 }) {
  const y = (v) => pad.t + plotH - (v / max) * plotH;
  for (let i = 0; i <= steps; i += 1) {
    const v = (max / steps) * i;
    svg.append(
      svgEl('line', { class: i ? 'gridline' : 'axisline', x1: pad.l, x2: w - pad.r, y1: y(v), y2: y(v) }),
      svgEl('text', { x: pad.l - 8, y: y(v) + 4, 'text-anchor': 'end' }, format(v))
    );
  }
  return y;
}

/** A column with a rounded top and a square foot. */
function columnPath(x, top, width, bottom) {
  const r = Math.max(0, Math.min(4, bottom - top, width / 2));
  return `M${x} ${bottom}V${top + r}q0 ${-r} ${r} ${-r}h${width - 2 * r}q${r} 0 ${r} ${r}V${bottom}z`;
}

/** 'CGPA 7.5' style labels pass a format; long names are cut to the room left. */
const fit = (text, room) => {
  const chars = Math.floor(room / 6.4);
  return text.length > chars ? `${text.slice(0, Math.max(3, chars - 1)).trimEnd()}…` : text;
};

function legend(items) {
  return el('div.legend', {}, items.map(i => el('span', {},
    el(`i${i.line ? '.line' : ''}`, { style: { background: i.color } }), i.label)));
}

const cardHead = (title, hint, tools) => el('div.card-head', {},
  el('div', {}, el('h3', { text: title }), hint ? el('p.small.muted.card-hint', { text: hint }) : null),
  tools || null);

/**
 * The frame every chart sits in: title, one-line explanation, optional legend,
 * and a switch between the chart and the same figures as a table.
 *   table: { head: ['Department', 'Placed'], rows: [['Physics', 3]] }
 *   empty: { icon, title, text } is shown instead when there is nothing to plot
 *   span:  how many of the dashboard's 12 columns the card takes
 */
export function chartCard({ title, hint, chart, table, keys, empty, foot, action, span }) {
  const cls = `card.chart-card${span ? `.span-${span}` : ''}`;
  if (empty) {
    return el(`div.${cls}`, {}, cardHead(title, hint),
      el('div.chart-empty', {}, el('span.disc', {}, icon(empty.icon || 'chart')), el('b', { text: empty.title }), el('p', { text: empty.text })));
  }
  const plot = el('div.chart-plot', {}, chart, keys ? legend(keys) : null);
  const body = el('div.chart-body', {}, plot);
  let figures = null;
  const toggle = table ? el('button.icon-btn.chart-toggle', {
    type: 'button', title: 'Show as table', 'aria-label': `Show ${title} as a table`, 'aria-pressed': 'false',
    onclick: () => {
      const toTable = toggle.getAttribute('aria-pressed') === 'false';
      figures = figures || figuresTable(table);
      body.replaceChildren(toTable ? figures : plot);
      toggle.replaceChildren(icon(toTable ? 'chart' : 'table'));
      toggle.title = toTable ? 'Show as chart' : 'Show as table';
      toggle.setAttribute('aria-pressed', String(toTable));
    }
  }, icon('table')) : null;

  return el(`div.${cls}`, {},
    cardHead(title, hint, action || toggle ? el('div.row.chart-tools', {}, action || null, toggle) : null),
    body,
    foot ? el('div.chart-foot', {}, foot) : null
  );
}

function figuresTable({ head, rows }) {
  return el('div.figures', { tabindex: '0', role: 'region', 'aria-label': 'Figures' }, el('table.plain', {},
    el('thead', {}, el('tr', {}, head.map((h, i) => el('th', { class: i ? 'right' : '', scope: 'col', text: h })))),
    el('tbody', {}, rows.map(r => el('tr', {}, r.map((c, i) => el('td', { class: i ? 'mono num' : '' }, String(c))))))
  ));
}

let unmark = 0;
/** Scrolls to the first section found on this page and marks it for a moment.
    Each target is a section heading, or a selector starting with # or a dot. */
export function jumpTo(from, targets) {
  const page = from.closest('.page') || document;
  for (const t of [targets].flat()) {
    const hit = /^[#.]/.test(t) ? page.querySelector(t) : [...page.querySelectorAll('h2, h3')].find(h => h.textContent.trim() === t);
    if (!hit) continue;
    const box = /^H\d$/.test(hit.tagName) ? hit.closest('.card, section') || hit : hit;
    clearTimeout(unmark);
    page.querySelectorAll('.kpi-target').forEach(x => x.classList.remove('kpi-target'));
    box.classList.add('kpi-target');
    box.tabIndex = -1;
    box.focus({ preventScroll: true });
    box.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    unmark = setTimeout(() => box.classList.remove('kpi-target'), 1800);
    return true;
  }
  return false;
}

/**
 * Headline figure with its icon. tone: blue | teal | amber | violet | green
 * Every card should lead somewhere: `href` opens a page, `show` goes to the
 * section of this page behind the figure (see jumpTo), `onclick` does its own
 * thing. With both, `show` is used when the link is the page already open.
 */
export function kpi({ glyph, label, value, detail, tone = 'blue', href, show, onclick, bar }) {
  const press = onclick || (show ? (e) => {
    if (href && location.hash !== href) return;
    e.preventDefault();
    jumpTo(e.currentTarget, show);
  } : null);
  return el(href ? 'a.kpi' : press ? 'button.kpi' : 'div.kpi', { href, type: !href && press ? 'button' : null, onclick: press },
    el('div.kpi-top', {}, el('span.k', { text: label }), el(`span.kpi-ico.${tone}`, {}, icon(glyph))),
    el('div.v', { text: String(value) }),
    bar !== undefined ? el('div.kpi-bar', { 'aria-hidden': 'true' }, el('span', { style: { width: `${Math.max(0, Math.min(100, bar))}%` } })) : null,
    detail ? el('div.d', { text: detail }) : null
  );
}

/* ------------------------------------------------------------------- donut */

/** Keep five named slices; the rest, and anything unnamed, turn grey. */
function foldSlices(slices) {
  if (slices.every(s => s.color)) return slices;   // the caller has fixed the colours
  const unnamed = (s) => /^(not stated|not set)$/i.test(s.label);
  const named = slices.filter(s => !unnamed(s));
  const keep = named.slice(0, 5).map((s, i) => ({ ...s, color: s.color || SERIES[i] }));
  const extra = named.slice(5);
  if (extra.length) keep.push({ label: `Other (${extra.length})`, value: extra.reduce((x, y) => x + y.value, 0), color: COLOR.off });
  slices.filter(unnamed).forEach(s => keep.push({ ...s, color: s.color || (extra.length ? 'var(--line-ctl)' : COLOR.off) }));
  return keep;
}

/**
 * Parts of a whole.
 * slices: [{ label, value, color? }]   center: { value, label }
 */
export function donutChart(slices, { center, describe = 'Chart', unit = '', size = 176 } = {}) {
  const rows = foldSlices(slices).filter(r => r.value > 0);
  const total = rows.reduce((s, r) => s + r.value, 0);
  const R = 64;
  const C = 2 * Math.PI * R;
  const k = size / 160;
  const wrap = el('div.donut');
  const box = el('div.donut-ring.chart', { style: { width: `${size}px`, height: `${size}px` } });
  const svg = svgEl('svg', { viewBox: '0 0 160 160', role: 'group', 'aria-label': describe, class: 'enter' });
  svg.append(svgEl('circle', { cx: 80, cy: 80, r: R, fill: 'none', stroke: 'var(--track)', 'stroke-width': 18 }));
  box.append(svg);
  const tip = tooltip(box);

  let from = 0;
  const items = rows.map((r, i) => {
    const len = (r.value / total) * C;
    const gap = rows.length > 1 ? 2.2 : 0;
    const mid = ((from + len / 2) / C) * 2 * Math.PI - Math.PI / 2;
    const arc = svgEl('circle', {
      class: 'arc', cx: 80, cy: 80, r: R, fill: 'none', 'stroke-width': 18,
      'stroke-dasharray': `${Math.max(len - gap, 0.8)} ${C}`, 'stroke-dashoffset': -from, transform: 'rotate(-90 80 80)'
    });
    arc.style.stroke = r.color;
    arc.style.setProperty('--i', i);
    const item = el('li', {},
      el('i', { style: { background: r.color } }), el('span', { text: r.label, title: r.label }),
      el('b', { text: num(r.value) }), el('small', { text: `${share(r.value, total)}%` }));
    const focus = (on) => [wrap, arc, item].forEach((n, j) => n.classList.toggle(j ? 'on' : 'focus', on));
    hoverable(arc, `${r.label}: ${num(r.value)} ${unit}, ${share(r.value, total)}%`, () => {
      focus(true);
      tip.show((80 + Math.cos(mid) * R) * k, (80 + Math.sin(mid) * R) * k, r.label,
        [{ value: num(r.value), label: `${unit}${unit ? ', ' : ''}${share(r.value, total)}%`, color: r.color }]);
    }, () => { focus(false); tip.hide(); });
    item.addEventListener('pointerenter', () => focus(true));
    item.addEventListener('pointerleave', () => focus(false));
    svg.append(arc);
    from += len;
    return item;
  });

  if (center) box.append(el('div.donut-center', {}, el('b', { text: String(center.value) }), el('span', { text: center.label })));
  wrap.append(box, el('ul.donut-list', {}, items));
  return wrap;
}

/* --------------------------------------------------------- horizontal bars */

/**
 * Horizontal bars, plain or stacked. Long names get a whole column to
 * themselves, so this is the form for departments and companies.
 *   rows:   [{ label, mark?, values: [3, 5], of?, ofLabel?, note?, href?, onSelect? }]
 *   series: [{ label, color }]
 *   of:     draws the bar inside a track of that length (placed out of total)
 */
export function barChart(rows, { series, format = num, describe = 'Chart', valueText } = {}) {
  const wrap = el('div.hbars.chart', { role: 'group', 'aria-label': describe });
  const sumOf = (r) => r.values.reduce((a, b) => a + b, 0);
  const max = Math.max(1, ...rows.map(r => r.of ?? sumOf(r)));
  const tip = tooltip(wrap);
  rows.forEach((r, n) => {
    const sum = sumOf(r);
    const track = el('span.hbar-track', {},
      r.of !== undefined ? el('span.hbar-of', { style: { width: `${(r.of / max) * 100}%` } }) : null,
      el('span.hbar-fill', { style: { width: `${(sum / max) * 100}%`, '--i': Math.min(n, 10) } },
        r.values.map((v, i) => (v ? el('span', { style: { flex: `${v} 0 0px`, background: series[i].color } }) : null)))
    );
    const row = el(r.href ? 'a.hbar' : r.onSelect ? 'button.hbar' : 'div.hbar', { href: r.href, type: r.onSelect ? 'button' : null, onclick: r.onSelect },
      el(`span.hbar-label${r.mark ? '.with-mark' : ''}`, {}, r.mark || null, r.mark ? el('span', { text: r.label }) : r.label),
      track,
      el('span.hbar-val', { text: valueText ? valueText(r, sum) : format(sum) })
    );
    const lines = r.values.map((v, i) => ({ value: format(v), label: series[i].label, color: series[i].color }));
    if (r.of !== undefined) lines.push({ value: num(r.of), label: r.ofLabel || 'in total', color: COLOR.off });
    if (r.note) lines.push({ value: r.note, label: '' });
    hoverable(row, `${r.label}: ${lines.map(l => `${l.value} ${l.label}`.trim()).join(', ')}`,
      () => tip.show(track.offsetLeft + track.offsetWidth * Math.max(0.1, Math.min(0.6, sum / max / 2)), row.offsetTop + 4, r.label, lines), tip.hide);
    wrap.append(row);
  });
  return wrap;
}

/* ----------------------------------------------------------------- columns */

/**
 * Side-by-side columns for comparing a few measures across groups.
 *   groups: [{ label, full?, values: [24, 5], note? }]   series: [{ label, color }]
 */
export function groupedColumns(groups, { series, height = 250, describe = 'Chart' } = {}) {
  return drawn(height, describe, (svg, w, h, tip) => {
    const pad = { l: 34, r: 6, t: 22, b: 28 };
    const plotH = h - pad.t - pad.b;
    const y = yAxis(svg, { w, pad, plotH, max: niceMax(Math.max(...groups.flatMap(g => g.values), 0)) });
    const step = (w - pad.l - pad.r) / groups.length;
    const bw = Math.min(24, (step * 0.7) / series.length);
    groups.forEach((g, gi) => {
      const mid = pad.l + step * gi + step / 2;
      const x0 = mid - (bw * series.length + 2 * (series.length - 1)) / 2;
      g.values.forEach((v, si) => {
        const x = x0 + si * (bw + 2);
        if (v > 0) {
          const bar = svgEl('path', { class: 'col', d: columnPath(x, y(v), bw, y(0)) });
          bar.style.fill = series[si].color;
          bar.style.setProperty('--i', gi);
          svg.append(bar);
        }
        svg.append(svgEl('text', { class: 'val', x: x + bw / 2, y: y(v) - 6, 'text-anchor': 'middle' }, num(v)));
      });
      svg.append(svgEl('text', { x: mid, y: h - 8, 'text-anchor': 'middle' }, fit(g.label, step)));
      const lines = g.values.map((v, i) => ({ value: num(v), label: series[i].label, color: series[i].color }));
      if (g.note) lines.push({ value: g.note, label: '' });
      const hit = svgEl('rect', { class: 'hit', x: pad.l + step * gi, y: pad.t, width: step, height: plotH, rx: 6 });
      hoverable(hit, `${g.full || g.label}: ${lines.map(l => `${l.value} ${l.label}`.trim()).join(', ')}`,
        () => tip.show(mid, y(Math.max(...g.values)) - 8, g.full || g.label, lines), tip.hide);
      svg.append(hit);
    });
  });
}

/* -------------------------------------------------------------------- line */

/** Change over time. points: [{ label, full, values: [85, 20] }] */
export function lineChart(points, { series, height = 260, describe = 'Chart' } = {}) {
  return drawn(height, describe, (svg, w, h, tip) => {
    const pad = { l: 36, r: 18, t: 16, b: 28 };
    const plotH = h - pad.t - pad.b;
    const plotW = w - pad.l - pad.r;
    const last = points.length - 1;
    const y = yAxis(svg, { w, pad, plotH, max: niceMax(Math.max(...points.flatMap(p => p.values), 0)) });
    const x = (i) => (last ? pad.l + (plotW / last) * i : pad.l + plotW / 2);
    const edge = (i) => (!last ? 'middle' : i === 0 ? 'start' : i === last ? 'end' : 'middle');

    const cross = svgEl('line', { class: 'crosshair', y1: pad.t, y2: pad.t + plotH });
    svg.append(cross);
    const every = Math.ceil(points.length / Math.max(2, Math.floor(plotW / 58)));
    points.forEach((p, i) => {
      if ((last - i) % every === 0) svg.append(svgEl('text', { x: x(i), y: h - 8, 'text-anchor': edge(i) }, p.label));
    });

    if (last) {
      series.forEach((s, si) => {
        const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(i)} ${y(p.values[si])}`).join('');
        if (si === 0) {
          const area = svgEl('path', { class: 'area', d: `${path}L${x(last)} ${y(0)}L${x(0)} ${y(0)}z` });
          area.style.fill = s.color;
          svg.append(area);
        }
        const line = svgEl('path', { class: 'line', pathLength: 1, d: path });
        line.style.stroke = s.color;
        svg.append(line);
      });
    }
    const dots = points.map((p, i) => series.map((s, si) => {
      const d = svgEl('circle', { class: `dot${points.length > 14 ? ' quiet' : ''}`, cx: x(i), cy: y(p.values[si]), r: 4 });
      d.style.fill = s.color;
      svg.append(d);
      return d;
    }));
    // Name the highest point of the first series; the tooltip has the rest.
    const peak = points.reduce((b, p, i) => (p.values[0] > points[b].values[0] ? i : b), 0);
    if (points[peak].values[0]) {
      const side = peak === 0 && last > 0;
      svg.append(svgEl('text', {
        class: 'val', x: x(peak) + (side ? 10 : 0), y: y(points[peak].values[0]) + (side ? 4 : -10), 'text-anchor': side ? 'start' : edge(peak)
      }, num(points[peak].values[0])));
    }

    const half = last ? plotW / last / 2 : plotW / 2;
    points.forEach((p, i) => {
      const left = Math.max(0, x(i) - half);
      const hit = svgEl('rect', { class: 'hit clear', x: left, y: pad.t, width: Math.min(w, x(i) + half) - left, height: plotH });
      const lines = series.map((s, si) => ({ value: num(p.values[si]), label: s.label, color: s.color }));
      hoverable(hit, `${p.full || p.label}: ${lines.map(l => `${l.value} ${l.label}`).join(', ')}`, () => {
        cross.setAttribute('x1', x(i));
        cross.setAttribute('x2', x(i));
        cross.classList.add('on');
        dots[i].forEach(d => d.classList.add('on'));
        tip.show(x(i), y(Math.max(...p.values)), p.full || p.label, lines);
      }, () => {
        cross.classList.remove('on');
        dots[i].forEach(d => d.classList.remove('on'));
        tip.hide();
      });
      svg.append(hit);
    });
  });
}

/* --------------------------------------------------------------- histogram */

export function histogramBins(values, { step = 1, min, max } = {}) {
  const lo = min ?? Math.floor(Math.min(...values) / step) * step;
  const hi = max ?? Math.max(lo + step, (Math.floor(Math.max(...values) / step) + 1) * step);
  const n = Math.round((hi - lo) / step);
  const bins = Array.from({ length: n }, (_, i) => ({ from: +(lo + i * step).toFixed(2), to: +(lo + (i + 1) * step).toFixed(2), count: 0 }));
  values.forEach(v => { bins[Math.max(0, Math.min(n - 1, Math.floor((v - lo) / step + 1e-9)))].count += 1; });
  return bins;
}

/**
 * How values spread, in whole steps (1 LPA, half a grade point).
 *   mark: { value, label } draws a dashed reference line such as the average
 */
export function histogram(values, { step = 1, min, max, format = String, unit = 'students', height = 230, mark, color = 'var(--series-1)', describe = 'Chart' } = {}) {
  const bins = histogramBins(values, { step, min, max });
  return drawn(height, describe, (svg, w, h, tip) => {
    const pad = { l: 30, r: 10, t: 32, b: 28 };
    const plotH = h - pad.t - pad.b;
    const plotW = w - pad.l - pad.r;
    const y = yAxis(svg, { w, pad, plotH, max: niceMax(Math.max(...bins.map(b => b.count))) });
    const bw = plotW / bins.length;
    const lo = bins[0].from;
    const hi = bins[bins.length - 1].to;
    const every = Math.ceil((bins.length + 1) / Math.max(2, Math.floor(plotW / 44)));
    bins.forEach((b, i) => {
      if (b.count) {
        const bar = svgEl('path', { class: 'col', d: columnPath(pad.l + bw * i + 1, y(b.count), bw - 2, y(0)) });
        bar.style.fill = color;
        bar.style.setProperty('--i', i);
        // Keep the count clear of the reference line when both fall mid-bar.
        const mid = pad.l + bw * (i + 0.5);
        const off = mark ? mid - (pad.l + ((mark.value - lo) / (hi - lo)) * plotW) : 99;
        const nudge = Math.abs(off) < 14 ? (off < 0 ? -14 - off : 14 - off) : 0;
        svg.append(bar, svgEl('text', { class: 'val', x: mid + nudge, y: y(b.count) - 6, 'text-anchor': 'middle' }, num(b.count)));
      }
      if (i % every === 0) svg.append(svgEl('text', { x: pad.l + bw * i, y: h - 8, 'text-anchor': 'middle' }, format(b.from)));
    });
    if (bins.length % every === 0) svg.append(svgEl('text', { x: w - pad.r + 8, y: h - 8, 'text-anchor': 'end' }, format(hi)));
    if (mark) {
      const mx = pad.l + ((mark.value - lo) / (hi - lo)) * plotW;
      const flip = mx > w * 0.6;
      svg.append(
        svgEl('line', { class: 'refline', x1: mx, x2: mx, y1: 4, y2: pad.t + plotH }),
        svgEl('text', { class: 'ref', x: mx + (flip ? -7 : 7), y: 12, 'text-anchor': flip ? 'end' : 'start' }, mark.label)
      );
    }
    bins.forEach((b, i) => {
      const name = `${format(b.from)} to ${format(b.to)}`;
      const hit = svgEl('rect', { class: 'hit', x: pad.l + bw * i, y: pad.t, width: bw, height: plotH });
      hoverable(hit, `${name}: ${b.count} ${unit}`,
        () => tip.show(pad.l + bw * (i + 0.5), y(b.count) - 10, name, [{ value: num(b.count), label: unit, color }]), tip.hide);
      svg.append(hit);
    });
  });
}

/* ------------------------------------------------------------------ funnel */

/**
 * Ordered stages that can only shrink. stages: [{ label, count }]
 * Each band tapers to the next, and the tooltip says how many carried on.
 */
/* straight: bands keep their own width, for steps where a later one can be larger or missing (count: null).
   A stage may bring its own share (null for none) and tooltip lines. */
export function funnelChart(stages, { describe = 'Funnel', unit = 'applications', straight = false } = {}) {
  const first = stages[0].count || 1;
  const wrap = el(`div.funnel.chart.enter${straight ? '.straight' : ''}`, { role: 'group', 'aria-label': describe });
  const tip = tooltip(wrap);
  const widthOf = (n) => Math.max(2.5, (n / first) * 100);
  stages.forEach((s, i) => {
    const a = widthOf(s.count) / 2;
    const b = straight ? a : widthOf((stages[i + 1] || s).count) / 2;
    const color = `var(--ramp-${stages.length > 5 ? Math.ceil(((i + 1) / stages.length) * 5) : i + 1})`;
    const part = 'share' in s ? s.share : share(s.count, first);
    const band = el('span.funnel-band', {}, s.count === null ? null : el('span.funnel-shape', {
      style: { background: color, '--i': i, clipPath: `polygon(${50 - a}% 0, ${50 + a}% 0, ${50 + b}% 100%, ${50 - b}% 100%)` }
    }));
    const row = el('div.funnel-row', {},
      el('span.funnel-label', { text: s.label }), band,
      el('span.funnel-val', {}, s.count === null ? el('small.funnel-none', { text: 'Not recorded' }) : el('b', { text: num(s.count) }),
        part === null ? null : el('small', { text: `${Math.round(part)}%` })));
    const lines = s.lines || [{ value: num(s.count), label: unit, color }];
    if (i && !s.lines) {
      lines.push({ value: `${share(s.count, stages[i - 1].count)}%`, label: `of those ${stages[i - 1].label.toLowerCase()}` });
      if (i > 1) lines.push({ value: `${share(s.count, first)}%`, label: `of all ${unit}` });
    }
    hoverable(row, `${s.label}: ${lines.map(l => `${l.value} ${l.label}`).join(', ')}`,
      () => tip.show(band.offsetLeft + band.offsetWidth / 2, row.offsetTop + 2, s.label, lines), tip.hide);
    wrap.append(row);
  });
  return wrap;
}

/* ------------------------------------------------------------------- radar */

/**
 * A profile across 3 to 8 measures that share a percentage scale.
 *   axes: [{ label, values: [27, 22], detail?: ['13 students', '2 drives'] }]
 */
export function radarChart(axes, { series, height = 300, describe = 'Radar chart', max: given } = {}) {
  return drawn(height, describe, (svg, w, h, tip) => {
    const peak = Math.max(...axes.flatMap(a => a.values), 1);
    const max = given || [20, 40, 60, 80, 100].find(m => m >= peak) || 100;
    const cx = w / 2;
    const cy = h / 2 + 2;
    const R = Math.max(60, Math.min(h / 2 - 34, w / 2 - 82));
    const angle = (i) => (i / axes.length) * 2 * Math.PI - Math.PI / 2;
    const at = (i, v) => [cx + Math.cos(angle(i)) * R * (v / max), cy + Math.sin(angle(i)) * R * (v / max)];
    const poly = (f) => axes.map((a, i) => at(i, f(a)).map(n => n.toFixed(1)).join(',')).join(' ');

    [0.25, 0.5, 0.75, 1].forEach(k => svg.append(svgEl('polygon', { class: 'web', points: poly(() => max * k) })));
    axes.forEach((a, i) => {
      const [px, py] = at(i, max);
      svg.append(svgEl('line', { class: 'web', x1: cx, y1: cy, x2: px, y2: py }));
    });
    series.forEach((s, si) => {
      const shape = svgEl('polygon', { class: 'radar-shape', points: poly(a => a.values[si]) });
      shape.style.fill = s.color;
      shape.style.stroke = s.color;
      shape.style.transformOrigin = `${cx}px ${cy}px`;
      svg.append(shape);
    });
    [0.5, 1].forEach(k => svg.append(svgEl('text', { class: 'ring-label', x: cx + 5, y: cy - R * k + 12 }, `${Math.round(max * k)}%`)));
    axes.forEach((a, i) => {
      series.forEach((s, si) => {
        const [px, py] = at(i, a.values[si]);
        const d = svgEl('circle', { class: 'dot', cx: px, cy: py, r: 4 });
        d.style.fill = s.color;
        svg.append(d);
      });
      const c = Math.cos(angle(i));
      const lx = cx + c * (R + 12);
      const ly = cy + Math.sin(angle(i)) * (R + 16) + 4;
      const anchor = Math.abs(c) < 0.2 ? 'middle' : c > 0 ? 'start' : 'end';
      svg.append(svgEl('text', { class: 'cat', x: lx, y: ly, 'text-anchor': anchor }, fit(a.label, anchor === 'middle' ? w : anchor === 'start' ? w - lx : lx)));
      const [hx, hy] = at(i, Math.max(...a.values, max * 0.3));
      const hit = svgEl('circle', { class: 'hit clear', cx: hx, cy: hy, r: 20 });
      const lines = series.map((s, si) => ({ value: `${a.values[si]}%`, label: a.detail?.[si] || s.label, color: s.color }));
      hoverable(hit, `${a.label}: ${lines.map(l => `${l.value} ${l.label}`).join(', ')}`, () => tip.show(hx, hy, a.label, lines), tip.hide);
      svg.append(hit);
    });
  });
}

/* ----------------------------------------------------------------- scatter */

/**
 * Two measures per person. Points without a y value sit in their own band
 * under the axis, so "not placed" is never drawn as a salary of zero.
 *   points: [{ x, y|null, title, rows }]
 */
export function scatterChart(points, { height = 310, xLabel, yLabel, bandLabel, yFormat = num, describe = 'Scatter plot' } = {}) {
  return drawn(height, describe, (svg, w, h, tip) => {
    const band = points.some(p => p.y === null) ? 66 : 0;
    const pad = { l: 40, r: 12, t: 28, b: 42 + band };
    const plotH = h - pad.t - pad.b;
    const plotW = w - pad.l - pad.r;
    const xs = points.map(p => p.x);
    const lo = Math.floor(Math.min(...xs));
    const hi = Math.max(lo + 1, Math.ceil(Math.max(...xs)));
    const y = yAxis(svg, { w, pad, plotH, max: niceMax(Math.max(1, ...points.map(p => p.y || 0))), format: yFormat });
    const x = (v) => pad.l + ((v - lo) / (hi - lo)) * plotW;
    svg.append(svgEl('text', { class: 'ref', x: 0, y: 12 }, yLabel));
    for (let v = lo; v <= hi; v += 1) svg.append(svgEl('text', { x: x(v), y: h - 24, 'text-anchor': v === hi ? 'end' : 'middle' }, String(v)));
    svg.append(svgEl('text', { class: 'ref', x: pad.l + plotW / 2, y: h - 5, 'text-anchor': 'middle' }, xLabel));

    const bandTop = pad.t + plotH + 8;
    if (band) {
      svg.append(svgEl('rect', { class: 'band', x: pad.l, y: bandTop, width: plotW, height: band - 10, rx: 6 }),
        svgEl('text', { class: 'ref', x: pad.l + 8, y: bandTop + 14 }, bandLabel));
    }
    // Nudge points that share a spot so each one stays visible.
    const used = [];
    const free = (px, centre, spread) => {
      const spot = [0, 1, -1, 2, -2, 3].map(d => centre + d * spread).find(py => !used.some(([a, b]) => Math.hypot(a - px, b - py) < spread)) ?? centre;
      used.push([px, spot]);
      return spot;
    };
    [...points].sort((a, b) => Number(a.y !== null) - Number(b.y !== null)).forEach(p => {
      const none = p.y === null;
      const px = x(p.x);
      const py = none ? free(px, bandTop + 34, 7.5) : y(p.y);
      const dot = svgEl('circle', { class: `dot${none ? ' none' : ''}`, cx: px, cy: py, r: none ? 4 : 5.5 });
      dot.style.fill = none ? COLOR.off : COLOR.placed;
      const hit = svgEl('circle', { class: 'hit clear', cx: px, cy: py, r: 11 });
      const on = () => { dot.classList.add('on'); tip.show(px, py, p.title, p.rows); };
      const off = () => { dot.classList.remove('on'); tip.hide(); };
      if (none) {
        hit.addEventListener('pointerenter', on);
        hit.addEventListener('pointerleave', off);
      } else {
        hoverable(hit, `${p.title}. ${p.rows.map(r => `${r.value} ${r.label}`).join(', ')}`, on, off);
      }
      svg.append(dot, hit);
    });
  });
}

/* ----------------------------------------------------------------- heatmap */

/**
 * Activity by day: one column a week, Monday at the top, stronger for more.
 *   days: [{ day: '2026-12-21', count, minutes }], starting on a Monday
 */
export function heatmapChart(days, { describe = 'Activity by day', unit = 'activities' } = {}) {
  return drawn(196, describe, (svg, w, h, tip) => {
    const pad = { l: 34, t: 20 };
    const weeks = Math.ceil(days.length / 7);
    const step = (w - pad.l) / weeks;
    const cell = Math.min(34, step - 4);
    const row = 25;
    ['Mon', '', 'Wed', '', 'Fri', '', 'Sun'].forEach((d, i) => d && svg.append(svgEl('text', { x: 0, y: pad.t + i * row + 15 }, d)));
    let month = '';
    days.forEach((d, i) => {
      const x = pad.l + Math.floor(i / 7) * step;
      const y = pad.t + (i % 7) * row;
      const on = new Date(`${d.day}T00:00:00`);
      const name = on.toLocaleDateString('en-IN', { month: 'short' });
      if (i % 7 === 0 && name !== month) { month = name; svg.append(svgEl('text', { x, y: 11 }, name)); }
      const box = svgEl('rect', { class: 'heat', x, y, width: cell, height: row - 5, rx: 5 });
      box.style.fill = d.count ? `var(--heat-${Math.min(5, d.count)})` : 'var(--track)';
      const full = on.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
      const show = () => tip.show(x + cell / 2, y, full, d.count
        ? [{ value: d.count, label: d.count === 1 ? unit.replace(/ies$/, 'y') : unit }, ...(d.minutes ? [{ value: d.minutes, label: 'minutes' }] : [])]
        : [{ value: 'No practice', label: '' }]);
      // Only days with something on them take a keyboard stop.
      if (d.count) hoverable(box, `${full}: ${d.count} ${unit}`, show, tip.hide);
      else { box.addEventListener('pointerenter', show); box.addEventListener('pointerleave', tip.hide); }
      svg.append(box);
    });
  });
}

/** Less to more, for the foot of a heatmap. */
export const heatmapKey = () => el('span.heat-key', {}, 'Less', ['var(--track)', ...[1, 2, 3, 4, 5].map(n => `var(--heat-${n})`)].map(c => el('i', { style: { background: c } })), 'More');

/* ---------------------------------------------------------------- progress */

/** One row per drive: hired and offered against the number of openings. */
export function progressRows(rows, { describe = 'Progress' } = {}) {
  return el('div.progress-rows', { role: 'group', 'aria-label': describe }, rows.map(r => {
    const room = Math.max(r.openings, r.hired + r.offered, 1);
    return el(r.href ? 'a.progress-row' : 'div.progress-row', { href: r.href, title: `${r.hired} hired, ${r.offered} offers pending, ${r.openings} openings` },
      el('span.row.between', {},
        el('b.ellipsis', { text: r.title }),
        el('span.progress-val', { text: r.openings ? `${r.hired} of ${r.openings} filled` : `${r.hired} hired` })),
      el('span.progress-track', {},
        r.hired ? el('i', { style: { width: `${(r.hired / room) * 100}%`, background: COLOR.hired } }) : null,
        r.offered ? el('i', { style: { width: `${(r.offered / room) * 100}%`, background: COLOR.offered } }) : null),
      el('small.progress-sub.ellipsis', { text: [r.sub, `${num(r.applications)} applied`, `${num(r.in_play)} in process`].filter(Boolean).join(' · ') })
    );
  }));
}

/* ------------------------------------------------------------------ months */

/**
 * Months from the API ('2026-08') as an unbroken run. A month without any
 * activity is missing from the data; it has to show as zero, not vanish.
 */
export function fillMonthRows(rows, keys) {
  if (!rows.length) return [];
  const known = new Map(rows.map(r => [r.label, r]));
  const sorted = [...known.keys()].sort();
  const [y0, m0] = sorted[0].split('-').map(Number);
  const [y1, m1] = sorted[sorted.length - 1].split('-').map(Number);
  const out = [];
  for (let t = y0 * 12 + m0 - 1; t <= y1 * 12 + m1 - 1; t += 1) {
    const yy = Math.floor(t / 12);
    const mm = (t % 12) + 1;
    const when = new Date(yy, mm - 1, 1);
    const row = known.get(`${yy}-${String(mm).padStart(2, '0')}`);
    out.push({
      label: when.toLocaleDateString('en-IN', { month: 'short' }),
      full: when.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }),
      values: keys.map(k => row?.[k] || 0)
    });
  }
  return out;
}

