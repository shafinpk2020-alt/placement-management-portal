/* ==========================================================================
   MESKC Skill Academy — pieces shared by the student and staff screens.

   Lesson notes are written in a small, safe subset of Markdown and are built
   with DOM nodes only (never innerHTML), so nothing an author types can run
   as code in a student's browser.
   ========================================================================== */
import { el, icon, toast, modal } from '../ui.js';
import { api } from '../api.js';

export const LEVEL_TONE = {
  Beginner: 'badge-green',
  Intermediate: 'badge-ochre',
  Advanced: 'badge-clay',
  'Beginner to Intermediate': 'badge-green',
  'Beginner to Advanced': 'badge-ink'
};
export const levelBadge = (level) => el(`span.badge.${LEVEL_TONE[level] || 'badge-ink'}`, { text: level });

export const LESSON_ICON = { reading: 'book', video: 'video', practical: 'code' };
export const LESSON_LABEL = { reading: 'Reading', video: 'Video lesson', practical: 'Practical' };

const STATUS = {
  not_submitted:     ['badge', 'Not submitted'],
  submitted:         ['badge-ochre', 'Waiting for review'],
  approved:          ['badge-green', 'Approved'],
  revision_required: ['badge-clay', 'Revision needed'],
  rejected:          ['badge-clay', 'Not accepted'],
  pending:           ['badge-ochre', 'Pending review'],
  cancelled:         ['badge', 'Withdrawn'],
  issued:            ['badge-green', 'Issued'],
  revoked:           ['badge-clay', 'Revoked'],
  active:            ['badge-green', 'In progress'],
  completed:         ['badge-ink', 'Completed'],
  dropped:           ['badge', 'Left'],
  suspended:         ['badge-clay', 'On hold'],
  locked:            ['badge', 'Locked'],
  not_started:       ['badge', 'Not started'],
  in_progress:       ['badge-ochre', 'In progress'],
  draft:             ['badge', 'Draft'],
  published:         ['badge-green', 'Published'],
  archived:          ['badge-clay', 'Archived'],
  expired:           ['badge-clay', 'Time ran out'],
  self:              ['badge', 'Self-enrolled'],
  assigned:          ['badge-ink', 'Assigned']
};
export function acBadge(status) {
  const [cls, label] = STATUS[status] || ['badge', String(status || '').replace(/_/g, ' ')];
  return el(`span.badge${cls === 'badge' ? '' : '.' + cls}`, { text: label });
}

export const SUBMISSION_TYPE = {
  code: 'Code',
  text: 'Written answer',
  link: 'Link',
  text_link: 'Written answer and link'
};

export const pct = (n) => (n === null || n === undefined ? '—' : `${Math.round(Number(n) * 10) / 10}%`);

/* ------------------------------------------------------------ Markdown */

/** Inline text: `code` and **bold**. Returns DOM nodes. */
export function inline(text) {
  const out = [];
  const parts = String(text ?? '').split(/(`[^`\n]+`|\*\*[^*\n]+\*\*)/g);
  for (const p of parts) {
    if (!p) continue;
    if (p.startsWith('`') && p.endsWith('`') && p.length > 1) out.push(el('code', { text: p.slice(1, -1) }));
    else if (p.startsWith('**') && p.endsWith('**') && p.length > 3) out.push(el('strong', { text: p.slice(2, -2) }));
    else out.push(document.createTextNode(p));
  }
  return out;
}

/** Text that may hold several lines, each rendered inline. */
export function multiline(text) {
  const lines = String(text ?? '').split('\n');
  return lines.flatMap((line, i) => (i ? [el('br'), ...inline(line)] : inline(line)));
}

const CODE_LABEL = {
  python: 'Python', javascript: 'JavaScript', bash: 'Terminal', yaml: 'YAML', dockerfile: 'Dockerfile',
  groovy: 'Jenkinsfile (Groovy)', html: 'HTML', css: 'CSS', sql: 'SQL', text: 'Text'
};

/** A code sample with its language and a copy button. */
export function codeBlock(code, language = 'python', { title } = {}) {
  const copy = el('button.btn.btn-sm.btn-ghost', {
    type: 'button',
    text: '📋 Copy',
    onclick: async () => {
      try { await navigator.clipboard.writeText(code); toast('Code copied.'); }
      catch { toast('Select the code and copy it manually.', 'error'); }
    }
  });
  return el('figure.ac-code', {},
    el('figcaption.ac-code-head', {},
      el('span.mono.tiny', { text: title || CODE_LABEL[language] || 'Python' }),
      copy),
    el('pre', {}, el('code', { text: code }))
  );
}

/**
 * Renders lesson notes. Supported: ## and ### headings, paragraphs, "- "
 * bullets, "1. " numbered lists, ``` fenced code, `inline code`, **bold**.
 */
export function markdown(src) {
  const root = el('div.ac-prose');
  const lines = String(src ?? '').replace(/\r\n/g, '\n').split('\n');
  let para = [];
  let list = null;
  const flushPara = () => {
    if (para.length) root.append(el('p', {}, ...inline(para.join(' '))));
    para = [];
  };
  const flushList = () => { if (list) root.append(list); list = null; };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fence = line.match(/^```\s*([a-z]*)\s*$/i);
    if (fence) {
      flushPara(); flushList();
      const body = [];
      i++;
      while (i < lines.length && !/^```\s*$/.test(lines[i])) body.push(lines[i++]);
      root.append(codeBlock(body.join('\n'), fence[1] || 'python'));
      continue;
    }
    const h = line.match(/^(#{2,4})\s+(.*)$/);
    if (h) {
      flushPara(); flushList();
      root.append(el(h[1].length === 2 ? 'h3' : 'h4', {}, ...inline(h[2])));
      continue;
    }
    const bullet = line.match(/^\s*[-*]\s+(.*)$/);
    const num = line.match(/^\s*\d+[.)]\s+(.*)$/);
    if (bullet || num) {
      flushPara();
      const tag = bullet ? 'UL' : 'OL';
      if (!list || list.tagName !== tag) { flushList(); list = el(tag.toLowerCase()); }
      list.append(el('li', {}, ...inline((bullet || num)[1])));
      continue;
    }
    if (!line.trim()) { flushPara(); flushList(); continue; }
    flushList();
    para.push(line.trim());
  }
  flushPara(); flushList();
  return root;
}

/* ------------------------------------------------------------ Pieces */

/** The completion ledger: the same rows the server checks before certifying. */
export function completionLedger(checks, { completed, title } = {}) {
  if (!checks?.length) return null;
  const met = checks.filter(c => c.met).length;
  return el(`div.ledger.${completed ? 'pass' : 'fail'}.ac-ledger`, {},
    el('div.ledger-head', {},
      el('span.ledger-verdict', { text: title || (completed ? 'Every requirement is met' : 'Requirements still open') }),
      el('span.mono.tiny.muted', { style: { marginLeft: 'auto' }, text: `${met}/${checks.length} met` })
    ),
    checks.map(c => el(`div.ledger-row.${c.met ? 'ok' : 'no'}`, {},
      el('span.tick', {}, icon(c.met ? 'check-circle' : 'x')),
      el('span.gate', { text: c.label }),
      el('span.detail', { text: c.detail || '' })
    ))
  );
}

/** A thin progress bar with its percentage. */
export function progressBar(value, { label } = {}) {
  const v = Math.max(0, Math.min(100, Number(value) || 0));
  return el('div.ac-progress', { role: 'progressbar', 'aria-valuenow': String(Math.round(v)), 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-label': label || 'Course progress' },
    el('span.ac-progress-track', {}, el('span.ac-progress-fill', { style: { width: `${v}%` } })),
    el('span.ac-progress-val.mono', { text: `${Math.round(v)}%` })
  );
}

/** Module steps as a compact rail of dots. */
export function moduleRail(modules) {
  return el('ol.ac-rail', { 'aria-label': 'Modules' }, modules.map(m =>
    el(`li.ac-rail-step.${m.status || 'not_started'}`, { title: `Module ${m.index}: ${m.title} (${String(m.status || '').replace('_', ' ')})` },
      el('span.ac-rail-dot', { text: m.status === 'completed' ? '' : String(m.index) }, m.status === 'completed' ? icon('check') : null),
      el('span.ac-rail-label', { text: m.title })
    )
  ));
}

/** Seconds as m:ss or h:mm:ss. */
export function clock(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`;
}

/** Inserts an SVG made by this server's QR encoder, parsed as SVG (no HTML). */
export function svgNode(svgText) {
  const doc = new DOMParser().parseFromString(String(svgText || ''), 'image/svg+xml');
  const svg = doc.documentElement;
  if (!svg || svg.nodeName.toLowerCase() !== 'svg' || doc.querySelector('parsererror, script, foreignObject')) return el('span');
  return document.importNode(svg, true);
}

/* ------------------------------------------ Certificate preview and print */

async function busyBtn(btn, fn) {
  if (btn.disabled) return;
  btn.disabled = true;
  btn.classList.add('busy');
  try { await fn(); } catch (err) { toast(err.message, 'error'); } finally { btn.disabled = false; btn.classList.remove('busy'); }
}

/**
 * A certificate as the server draws it (the same layout as its PDF), shown as
 * an image. The SVG is fetched with the user's sign-in and shown from a blob:
 * address, so nothing inside it can run. It loads when it scrolls into view.
 */
export function certificateImage(svgPath, { alt = 'Certificate', lazy = true } = {}) {
  const img = el('img.ac-cert-img', { alt, decoding: 'async', draggable: 'false' });
  const frame = el('div.ac-cert-frame.loading', {}, img);
  const load = async () => {
    try {
      const url = URL.createObjectURL(await api.blob(svgPath));
      img.src = url;
      await img.decode().catch(() => {});
      URL.revokeObjectURL(url); // decoded; the address is no longer needed
      frame.classList.remove('loading');
    } catch (err) {
      frame.classList.remove('loading');
      frame.replaceChildren(el('div.ac-cert-fail', {}, icon('alert'), el('span', { text: err.message })));
    }
  };
  if (lazy && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      if (entries.some(e => e.isIntersecting)) { io.disconnect(); load(); }
    }, { rootMargin: '240px' });
    io.observe(frame);
  } else load();
  return frame;
}

/** Prints the certificate alone, on one A4 landscape page (see #cert-print in styles.css). */
export async function printCertificate(svgPath) {
  const url = URL.createObjectURL(await api.blob(svgPath));
  document.getElementById('cert-print')?.remove();
  const img = el('img', { src: url, alt: '' });
  const sheet = el('div#cert-print', { 'aria-hidden': 'true' }, img);
  document.body.append(sheet);
  await img.decode().catch(() => {});
  const done = () => {
    window.removeEventListener('afterprint', done);
    document.body.classList.remove('printing-certificate');
    sheet.remove();
    URL.revokeObjectURL(url);
  };
  window.addEventListener('afterprint', done);
  document.body.classList.add('printing-certificate');
  window.print();
}

/** Where a certificate's preview, PDF and public verification page are. */
export const certificatePaths = (code) => {
  // Event certificates (MEVT-…) have their own records; the drawing and the verification page are shared.
  const base = `/${/^MEVT-/.test(code) ? 'events' : 'academy'}/certificates/${encodeURIComponent(code)}`;
  return { svg: `${base}/preview.svg`, pdf: `${base}/pdf`, verify: `/verify/${encodeURIComponent(code)}` };
};

export function certificateActions(c, { compact = false } = {}) {
  const p = certificatePaths(c.certificate_code);
  const issued = c.status === 'issued';
  const sm = compact ? '.btn-sm' : '';
  const dl = el(`button.btn.btn-primary${sm}`, { type: 'button' }, icon('download'), 'Download PDF');
  dl.addEventListener('click', () => busyBtn(dl, () => api.download(p.pdf, `${c.certificate_code}.pdf`)));
  const pr = el(`button.btn${sm}`, { type: 'button' }, icon('printer'), 'Print');
  pr.addEventListener('click', () => busyBtn(pr, () => printCertificate(p.svg)));
  const link = el(`button.btn.btn-ghost${sm}`, { type: 'button' }, icon('link'), 'Copy link');
  link.addEventListener('click', async () => {
    const url = `${location.origin}${p.verify}`;
    try { await navigator.clipboard.writeText(url); toast('Verification link copied.'); } catch { toast(url); }
  });
  return el('div.ac-cert-actions', {},
    issued ? dl : null,
    issued ? pr : null,
    link,
    el(`a.btn.btn-ghost${sm}`, { href: p.verify, target: '_blank', rel: 'noopener' }, icon('external'), 'Verify'));
}

/** The full-size preview in a dialog, with download, print and share. */
export function openCertificate(c) {
  const p = certificatePaths(c.certificate_code);
  const facts = [
    ['Certificate ID', c.certificate_code],
    c.student_name ? ['Awarded to', c.student_name] : null,
    c.student_roll_no ? ['Student ID', c.student_roll_no] : null,
    c.completed_on ? ['Completed', new Date(c.completed_on + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })] : null
  ].filter(Boolean);
  modal({
    title: c.course_title ? `Certificate · ${c.course_title}` : 'Certificate',
    width: '1080px',
    body: el('div.ac-cert-view', {},
      c.status === 'revoked' ? el('div.notice.notice-error', { text: `This certificate was revoked${c.revoke_reason ? `: ${c.revoke_reason}` : '.'} It can no longer be downloaded.` }) : null,
      certificateImage(p.svg, { alt: `Certificate ${c.certificate_code}${c.course_title ? ` for ${c.course_title}` : ''}`, lazy: false }),
      el('div.ac-cert-view-foot', {},
        el('dl.ac-cert-facts', {}, facts.map(([k, v]) => el('div', {}, el('dt', { text: k }), el('dd', { text: v })))),
        certificateActions(c)))
  });
}

/* ------------------------------------------------- Dashboard summaries */

/** The student's earned certificates as gold chips, each opening its preview. */
function earnedCertificates(list) {
  const issued = (list || []).filter(c => c.status === 'issued');
  if (!issued.length) return null;
  return el('div.ac-earned', {},
    el('span.ac-earned-label', {}, icon('award'), `Earned certificate${issued.length === 1 ? '' : 's'}`),
    issued.slice(0, 3).map(c => el('button.ac-earned-chip', {
      type: 'button', title: `${c.course_title} · ${c.certificate_code}`,
      onclick: () => openCertificate(c)
    }, el('span.ac-earned-seal', {}, icon('award')), el('span.ac-earned-name', { text: c.course_title }))),
    issued.length > 3 ? el('a.small', { href: '#/academy/certificates', text: `+${issued.length - 3} more` }) : null,
    el('a.small.ac-earned-all', { href: '#/academy/certificates', text: 'All certificates →' }));
}

/** Staff summary card for the officer and admin dashboards (data: GET /academy/manage/overview). */
export function academyStaffCard(d, { span = 12 } = {}) {
  if (!d?.kpis) return null;
  const k = d.kpis;
  const waiting = [
    d.permissions?.approve_academy_certificates && k.pending_requests ? { href: '#/cms/academy/certificates', label: `${k.pending_requests} certificate request${k.pending_requests === 1 ? '' : 's'}` } : null,
    d.permissions?.evaluate_academy_assignments && k.pending_submissions ? { href: '#/cms/academy/evaluation', label: `${k.pending_submissions} assignment${k.pending_submissions === 1 ? '' : 's'} to review` } : null,
    d.permissions?.evaluate_academy_assignments && k.pending_projects ? { href: '#/cms/academy/evaluation?tab=projects', label: `${k.pending_projects} final project${k.pending_projects === 1 ? '' : 's'} to review` } : null
  ].filter(Boolean);
  const cell = (label, value) => el('div.ac-sum-cell', {}, el('b', { text: String(value) }), el('span', { text: label }));
  return el(`section.card.ac-summary.span-${span}`, {},
    el('div.row.between.wrap', {},
      el('div', {}, el('div.eyebrow', { text: 'MESKC Skill Academy' }), el('h3', { style: { margin: '2px 0 0' }, text: 'Learning and certification' })),
      el('a.btn.btn-sm', { href: '#/cms/academy', text: 'Open the Academy →' })),
    el('div.ac-sum-grid', {},
      cell('Published courses', k.courses_published),
      cell('Learners', k.learners),
      cell('Active', k.active),
      cell('Completed', k.completed),
      cell('Certificates', k.certificates),
      cell('Average progress', `${k.avg_progress ?? 0}%`)),
    waiting.length ? el('div.row.wrap', { style: { gap: '8px' } }, el('span.small.muted', { text: 'Waiting for you:' }),
      waiting.map(w => el('a.badge.badge-ochre', { href: w.href, text: w.label }))) : null
  );
}

/** Student summary card for the student dashboard and Career Guidance (data: GET /academy/overview). */
export function academyStudentCard(d, { span = 12 } = {}) {
  if (!d?.stats) return null;
  const cont = d.continue;
  const suggest = !cont && d.recommended?.[0];
  return el(`section.card.ac-summary.span-${span}`, {},
    el('div.row.between.wrap', {},
      el('div', {}, el('div.eyebrow', { text: 'MESKC Skill Academy' }),
        el('h3', { style: { margin: '2px 0 0' }, text: cont ? `Continue: ${cont.title}` : suggest ? `Start learning: ${suggest.title}` : 'Learning and certification' })),
      el('a.btn.btn-sm.btn-primary', {
        href: cont ? (cont.next?.id && !cont.next.quiz_id ? `#/academy/learn/${cont.next.id}` : `#/academy/courses/${cont.course_id}`) : suggest ? `#/academy/courses/${suggest.id}` : '#/academy',
        text: cont ? 'Resume →' : suggest ? 'View course →' : 'Open the Academy →'
      })),
    cont ? progressBar(cont.progress_pct) : suggest ? el('p.small.muted', { text: suggest.subtitle || suggest.description || '' }) : null,
    earnedCertificates(d.certificates),
    el('div.meta-row', {},
      el('span', {}, 'Enrolled ', el('b', { text: String(d.stats.enrolled) })),
      el('span', {}, 'Completed ', el('b', { text: String(d.stats.completed) })),
      el('span', {}, 'Certificates ', el('b', { text: String(d.stats.certificates) })),
      d.deadlines?.length ? el('span', {}, 'Next deadline ', el('b', { text: `${d.deadlines[0].title}, ${new Date(String(d.deadlines[0].due_at).replace(' ', 'T')).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}` })) : null)
  );
}

/* ------------------------------------------------------- course facts */

/** "8 hours", "1.5 hours", or '' when not set. */
export const hoursLabel = (h) => {
  const n = Number(h);
  if (!h || !Number.isFinite(n) || n <= 0) return '';
  const v = Math.round(n * 10) / 10;
  return `${v} hour${v === 1 ? '' : 's'}`;
};

/** 14.2 KB, 3.1 MB… */
export function fileSize(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 102.4) / 10} KB`;
  return `${Math.round(n / (1024 * 102.4)) / 10} MB`;
}

/* ---------------------------------------------------- study materials */

/** Plays an uploaded lesson video in a dialog. */
export function playMaterial(m) {
  const video = el('video.ac-material-video', { src: m.url, controls: true, preload: 'metadata', playsinline: '' });
  modal({ title: m.title, width: '880px', body: el('div.stack-sm', {}, video, m.description ? el('p.small.muted', { text: m.description }) : null), actions: [{ label: 'Close' }] });
  video.play?.().catch(() => { /* autoplay may be blocked; the controls remain */ });
}

/**
 * A module's study materials (PDF notes and video files). Without links the
 * student is not enrolled yet, or the module is locked: titles are shown so
 * they know what is coming, but nothing can be opened.
 */
export function materialsList(materials, { lockedText = 'Enrol to open' } = {}) {
  if (!materials || !materials.length) return null;
  return el('div.ac-materials', {},
    el('div.tiny.eyebrow', { text: 'Study materials' }),
    el('ul.ac-material-list', {}, materials.map(m => {
      const isPdf = m.kind === 'pdf';
      let actions;
      if (!m.url) {
        actions = el('span.tiny.muted.row', { style: { gap: '4px' } }, icon('lock'), lockedText);
      } else if (isPdf) {
        actions = el('div.row', { style: { gap: '6px' } },
          el('a.btn.btn-sm.btn-ghost', { href: m.url, target: '_blank', rel: 'noopener', 'aria-label': `View ${m.title}` }, icon('eye'), 'View'),
          el('a.btn.btn-sm', { href: m.download_url, download: '', 'aria-label': `Download ${m.title}` }, icon('download'), 'Download'));
      } else {
        actions = el('button.btn.btn-sm', { type: 'button', onclick: () => playMaterial(m), 'aria-label': `Play ${m.title}` }, icon('play'), 'Play');
      }
      return el('li.ac-material', {},
        el(`span.ac-material-ico.${isPdf ? 'pdf' : 'video'}`, {}, icon(isPdf ? 'file' : 'video')),
        el('div.grow', {},
          el('b', { text: m.title }),
          el('div.tiny.muted', { text: [m.file_label, fileSize(m.size_bytes), m.status === 'draft' ? 'draft (hidden from students)' : null].filter(Boolean).join(' · ') })),
        actions);
    })));
}
