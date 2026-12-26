/* ==========================================================================
   Technology icons for Skill Academy courses.

   Simple, original line glyphs in the portal's icon style (24 × 24, round
   strokes), each in the colour learners associate with the tool. They are
   not the vendors' logos. The keys match utils/academy.js TECH_STACK on the
   server; an unknown key falls back to a generic code glyph.
   ========================================================================== */
import { el } from '../ui.js';

const NS = 'http://www.w3.org/2000/svg';

/* label, colour, SVG body (static markup, never user input) */
export const TECH = {
  devops: ['DevOps', '#7c3aed', '<path d="M12 12c-2-2.6-3.6-4-5.6-4a4 4 0 0 0 0 8c2 0 3.6-1.4 5.6-4Zm0 0c2 2.6 3.6 4 5.6 4a4 4 0 0 0 0-8c-2 0-3.6 1.4-5.6 4Z"/>'],
  agile: ['Agile', '#0891b2', '<path d="M20 11a8 8 0 0 0-14.3-4.9M4 13a8 8 0 0 0 14.3 4.9"/><path d="M5.3 3v3.4h3.4M18.7 21v-3.4h-3.4"/><path d="M9 12.2l2 2 4-4"/>'],
  linux: ['Linux', '#ca8a04', '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M7 9.5l3 2.5-3 2.5M12.5 15h4.5"/>'],
  bash: ['Bash', '#16a34a', '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M3 8h18"/><path d="M9.6 11.2c-.4-.5-1-.7-1.7-.7-.9 0-1.6.5-1.6 1.2 0 1.6 3.4.9 3.4 2.6 0 .8-.8 1.3-1.8 1.3-.8 0-1.5-.3-1.9-.9M7.9 9.8v.7m0 5v.7M12.5 16h5"/>'],
  git: ['Git', '#ea580c', '<circle cx="6" cy="5.5" r="2.2"/><circle cx="6" cy="18.5" r="2.2"/><circle cx="18" cy="9" r="2.2"/><path d="M6 7.7v8.6M18 11.2c0 3.3-3.6 4-9.8 6"/>'],
  github: ['GitHub', '#475569', '<path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5v-15Z"/><path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H19v-3"/><path d="M9 3v7l2-1.4L13 10V3"/>'],
  docker: ['Docker', '#2563eb', '<rect x="3" y="12" width="5" height="4" rx=".6"/><rect x="9.5" y="12" width="5" height="4" rx=".6"/><rect x="16" y="12" width="5" height="4" rx=".6"/><rect x="6.2" y="7" width="5" height="4" rx=".6"/><rect x="12.8" y="7" width="5" height="4" rx=".6"/><path d="M2.5 19h19"/>'],
  jenkins: ['Jenkins', '#dc2626', '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/><path d="M11.2 10.8l1.9 1.2-1.9 1.2z" fill="currentColor"/>'],
  cicd: ['CI/CD', '#9333ea', '<circle cx="4.5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19.5" cy="12" r="2"/><path d="M6.5 12h3.5M14 12h3.5"/><path d="M4.5 9.5c0-3 3.4-5 7.5-5s7.5 2 7.5 5M17.4 7.7l2.1 1.8 1.8-2.1"/>'],
  aws: ['AWS', '#f59e0b', '<path d="M7.5 17.5h10a4 4 0 0 0 .6-8 6 6 0 0 0-11.6 1.5A3.3 3.3 0 0 0 7.5 17.5Z"/><path d="M8 20.5c2.6 1.1 5.4 1.1 8 0M15 19.6l1 .9-1.2.6"/>'],
  cloud: ['Cloud', '#0ea5e9', '<path d="M7 18h10.5a4 4 0 0 0 .5-8A6 6 0 0 0 6.4 11.4 3.3 3.3 0 0 0 7 18Z"/><path d="M12 15.5v-4.5m-2 2 2-2 2 2"/>'],
  kubernetes: ['Kubernetes', '#326ce5', '<circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="1.8"/><path d="M12 2.5v7.7M12 13.8v7.7M2.5 12h7.7M13.8 12h7.7M5.3 5.3l5.4 5.4M13.3 13.3l5.4 5.4M5.3 18.7l5.4-5.4M13.3 10.7l5.4-5.4"/>'],
  monitoring: ['Monitoring', '#e11d48', '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M6.5 11.5h2.3l1.6-3.4 2.4 6.2 1.7-2.8h3"/><path d="M9 20.5h6M12 17v3.5"/>'],
  yaml: ['YAML', '#64748b', '<path d="M5 6h6M8 10h8M8 14h6M11 18h7"/><circle cx="4.5" cy="10" r=".9" fill="currentColor"/><circle cx="4.5" cy="14" r=".9" fill="currentColor"/>'],
  python: ['Python', '#2563eb', '<path d="M8.5 7.5l-5 4.5 5 4.5M15.5 7.5l5 4.5-5 4.5M13.5 5l-3 14"/>'],
  javascript: ['JavaScript', '#ca8a04', '<path d="M9 4.5c-2 0-2.5 1-2.5 2.8v2.3c0 1.3-.7 2.4-2.5 2.4 1.8 0 2.5 1.1 2.5 2.4v2.3c0 1.8.5 2.8 2.5 2.8M15 4.5c2 0 2.5 1 2.5 2.8v2.3c0 1.3.7 2.4 2.5 2.4-1.8 0-2.5 1.1-2.5 2.4v2.3c0 1.8-.5 2.8-2.5 2.8"/>'],
  sql: ['SQL', '#0f766e', '<ellipse cx="12" cy="5.5" rx="7" ry="2.5"/><path d="M5 5.5v13c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-13M5 12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5"/>'],
  html: ['HTML', '#ea580c', '<path d="M4 3h16l-1.5 15.5L12 21l-6.5-2.5L4 3Z"/><path d="M10 8.5l-2.6 3 2.6 3M14 8.5l2.6 3-2.6 3"/>'],
  css: ['CSS', '#2563eb', '<path d="M4 3h16l-1.5 15.5L12 21l-6.5-2.5L4 3Z"/><path d="M10.6 8l-1 7.5M14.4 8l-1 7.5M8.2 10.3h7.6M7.8 13.3h7.6"/>'],
  react: ['React', '#0891b2', '<circle cx="12" cy="12" r="1.6" fill="currentColor"/><ellipse cx="12" cy="12" rx="9.5" ry="3.7"/><ellipse cx="12" cy="12" rx="9.5" ry="3.7" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="9.5" ry="3.7" transform="rotate(120 12 12)"/>'],
  nodejs: ['Node.js', '#16a34a', '<path d="M12 2.5l8.2 4.75v9.5L12 21.5l-8.2-4.75v-9.5L12 2.5Z"/><path d="M9 15.5v-7l6 7v-7"/>'],
  mongodb: ['MongoDB', '#15803d', '<path d="M12 2.5c3.6 3.6 5 6.6 5 9.6 0 3.2-2 5.6-5 6.9-3-1.3-5-3.7-5-6.9 0-3 1.4-6 5-9.6Z"/><path d="M12 8v13.5"/>'],
  security: ['Security', '#dc2626', '<path d="M12 2.8l7.5 2.7v5.7c0 4.7-3 8-7.5 10-4.5-2-7.5-5.3-7.5-10V5.5L12 2.8Z"/><path d="M8.8 11.8l2.3 2.3 4.2-4.4"/>'],
  network: ['Networking', '#0284c7', '<rect x="9" y="3" width="6" height="4.5" rx="1"/><rect x="3" y="16.5" width="6" height="4.5" rx="1"/><rect x="15" y="16.5" width="6" height="4.5" rx="1"/><path d="M12 7.5V12M6 16.5V12h12v4.5"/>'],
  cryptography: ['Cryptography', '#9333ea', '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.4a4 4 0 0 1 8 0v3.1"/><circle cx="12" cy="14.8" r="1.3"/><path d="M12 16.1v1.9"/>'],
  numpy: ['NumPy', '#2563eb', '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3Z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9M8 5.3l8 4.5M16 5.3l-8 4.5"/>'],
  pandas: ['pandas', '#7c3aed', '<path d="M8 4v16M16 4v16"/><rect x="10.6" y="5.5" width="2.8" height="4" rx=".6"/><rect x="10.6" y="14.5" width="2.8" height="4" rx=".6"/><path d="M5 8v8M19 8v8"/>'],
  statistics: ['Statistics', '#0f766e', '<path d="M3 19h18"/><path d="M3.5 17c4 0 5-11 8.5-11s4.5 11 8.5 11"/><path d="M12 6v13" stroke-dasharray="2 2"/>'],
  visualization: ['Data visualisation', '#ea580c', '<path d="M4 4v16h16"/><path d="M8 16v-4M12 16V8M16 16v-6"/>'],
  powerbi: ['Power BI', '#ca8a04', '<rect x="4" y="13" width="4" height="7" rx="1"/><rect x="10" y="8.5" width="4" height="11.5" rx="1"/><rect x="16" y="4" width="4" height="16" rx="1"/>'],
  excel: ['Excel', '#16a34a', '<rect x="3.5" y="4" width="17" height="16" rx="2"/><path d="M3.5 9h17M3.5 14.5h17M9.5 4v16M15 9v11"/>'],
  ai: ['Artificial intelligence', '#7c3aed', '<path d="M11 4l1.7 5.3L18 11l-5.3 1.7L11 18l-1.7-5.3L4 11l5.3-1.7L11 4Z"/><path d="M18.5 15.5v5M16 18h5M18.5 3.5v3M17 5h3"/>'],
  machinelearning: ['Machine learning', '#0891b2', '<path d="M4 4v16h16"/><circle cx="8" cy="15.5" r="1.2"/><circle cx="12" cy="13" r="1.2"/><circle cx="14" cy="8.5" r="1.2"/><circle cx="18" cy="7" r="1.2"/><path d="M6 18L20 4.5"/>'],
  neuralnet: ['Neural networks', '#e11d48', '<circle cx="5" cy="7" r="2"/><circle cx="5" cy="17" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="7" r="2"/><circle cx="19" cy="17" r="2"/><path d="M6.7 8.2l3.6 2.6M6.7 15.8l3.6-2.6M13.7 10.8l3.6-2.6M13.7 13.2l3.6 2.6"/>'],
  nlp: ['Language models', '#16a34a', '<path d="M4 5h16v11h-8l-4.5 4v-4H4V5Z"/><path d="M8 9h8M8 12.3h5"/>'],
  seo: ['SEO', '#2563eb', '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.3 15.3L20.5 20.5M7.8 12.5l2-2.3 1.6 1.4 2.3-3"/>'],
  content: ['Content', '#0f766e', '<path d="M5 3.5h9l5 5V20.5H5v-17Z"/><path d="M14 3.5v5h5M8 12.5h8M8 16h6"/>'],
  socialmedia: ['Social media', '#db2777', '<circle cx="6" cy="12" r="2.5"/><circle cx="17.5" cy="5.8" r="2.5"/><circle cx="17.5" cy="18.2" r="2.5"/><path d="M8.2 10.8l7.1-3.8M8.2 13.2l7.1 3.8"/>'],
  ads: ['Online ads', '#ea580c', '<path d="M4 10v4h3.5l8.5 4.5v-13L7.5 10H4Z"/><path d="M8 14.3l1.2 5h2.5l-1.1-3.7M19 9.5c1.3 1.4 1.3 3.6 0 5"/>'],
  email: ['Email marketing', '#9333ea', '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.8 6.5L12 13l8.2-6.5"/>'],
  analytics: ['Analytics', '#ca8a04', '<path d="M3.5 17l5-5.5 3.5 3 7.5-8.5"/><path d="M15 6h4.5v4.5M3.5 20.5h17"/>']
};

/** The glyph alone, drawn in the technology's colour. */
export function techIcon(key, size = 20) {
  const [label, , body] = TECH[key] || [key, '', TECH.python[2]];
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'tech-glyph');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.innerHTML = body;
  svg.dataset.label = label;
  return svg;
}

const colourOf = (key) => (TECH[key] || [])[1] || '#64748b';
export const techLabel = (key) => (TECH[key] || [key])[0];

/** A labelled chip: icon tile and name. */
export function techChip(key, { compact = false } = {}) {
  return el(`span.tech-chip${compact ? '.compact' : ''}`, { style: { '--tc': colourOf(key) }, title: techLabel(key) },
    el('span.tech-chip-ico', {}, techIcon(key, compact ? 15 : 17)),
    compact ? null : el('span', { text: techLabel(key) }));
}

/**
 * A row of technology chips. With `limit`, the rest are summarised as "+n"
 * (their names stay in the tooltip and for screen readers).
 */
export function techRow(keys, { limit = 0, compact = false, label = 'Technologies' } = {}) {
  const list = (keys || []).filter(Boolean);
  if (!list.length) return null;
  const shown = limit ? list.slice(0, limit) : list;
  const rest = list.length - shown.length;
  return el('div.tech-row', { role: 'list', 'aria-label': `${label}: ${list.map(techLabel).join(', ')}` },
    shown.map(k => el('span', { role: 'listitem' }, techChip(k, { compact }))),
    rest > 0 ? el('span.tech-more', { role: 'listitem', title: list.slice(shown.length).map(techLabel).join(', '), text: `+${rest}` }) : null);
}

/** Large, overlapping tiles for a course card's colour band. */
export function techStackBadge(keys, max = 4) {
  const list = (keys || []).slice(0, max);
  if (!list.length) return null;
  return el('div.tech-stack-badge', { 'aria-hidden': 'true' },
    list.map(k => el('span.tech-tile', { style: { '--tc': colourOf(k) }, title: techLabel(k) }, techIcon(k, 18))));
}
