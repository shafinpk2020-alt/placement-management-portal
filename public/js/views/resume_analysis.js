/** Resume analysis: scores, the lines behind them, a job comparison and a plan. */
import { api } from '../api.js';
import { el, field, select, input, textarea, pageHead, scoreRing, toast, confirmAction, date, emptyState } from '../ui.js';
import { careerSubNav } from './career_common.js';
import { aiAdviceBox, aiInvite, aiMe } from '../components/ai_consent.js';

const PATH = '/resume-analysis';
const STATE = { shown: ['Shown in your work', 'good'], listed: ['Listed only', 'mid'], related: ['Related skill', 'mid'], missing: ['Missing', 'low'] };
const quote = (t) => (t ? el('q.ra-quote', { text: t }) : null);
const tier = (n) => (n >= 75 ? 'good' : n >= 50 ? 'mid' : 'low');

function finding(f) {
  return el(`li.${f.fix ? 'todo' : 'ok'}`, {}, el('span.sr-only', { text: f.fix ? 'To improve: ' : 'Good: ' }), el('span', { text: f.text }), ...(f.evidence || []).map(quote));
}

function jobCard(job) {
  const head = el('div.card-head', {}, el('div', {}, el('h2', { text: `Match with ${job.title}` }), job.company ? el('p.small.muted.card-hint', { text: job.company }) : null),
    job.score === null ? null : scoreRing(job.score, { label: 'skills', size: 'md' }));
  if (job.score === null) return el('div.card', {}, head, el('p.muted', { text: job.note }));
  const rows = (title, list) => (list.length ? el('div', {}, el('h3', { text: title }), el('ul.ra-skills', {}, list.map(x => el('li', {},
    el('b', { text: x.skill }), el(`span.ra-state.${STATE[x.state][1]}`, { text: STATE[x.state][0] }), x.evidence ? el('span.small.muted', { text: x.evidence }) : null)))) : null);
  return el('div.card.stack', {}, head,
    job.missing.length ? el('div', {}, el('h3', { text: 'Missing keywords' }), el('div.row.wrap', { style: { gap: '6px' } }, job.missing.map(k => el('span.badge.badge-ochre', { text: k }))),
      el('p.small.muted', { style: { marginTop: '6px' }, text: 'Add one only if you really have it. If not, learn it first.' })) : null,
    rows('The job needs', job.required), rows('Good to have', job.preferred),
    job.checks.length ? el('ul.ra-findings', {}, job.checks.map(c => finding({ text: c.text, fix: !c.ok }))) : null,
    el('div', {}, el('h3', { text: 'Your work that fits this job' }), job.relevant.length
      ? el('ul.plain-list', {}, job.relevant.map(r => el('li', { text: `${r.kind}: ${r.title} (${r.skills.join(', ')})` })))
      : el('p.muted', { text: 'None of your projects or work mentions a skill this job asks for.' })),
    job.drive_id ? el('p.small.muted', {}, 'This compares the words of your resume. Your eligibility and official match are on the ', el('a', { href: `#/drives/${job.drive_id}`, text: 'drive page' }), '.') : null);
}

function aiCard(ai) {
  const pairs = (title, list, draw) => (list.length ? el('div', {}, el('h3', { text: title }), el('ul.plain-list', {}, list.map(draw))) : null);
  return el('div.stack-sm', {}, ai.summary ? el('p', { text: ai.summary }) : null,
    pairs('Strong points', ai.strengths, x => el('li', {}, x.point, quote(x.quote))),
    pairs('What to improve', ai.weaknesses, x => el('li', {}, `${x.point} ${x.advice}`, quote(x.quote))),
    pairs('Clearer wording for your own lines', ai.rewrites, x => el('li', {}, quote(x.original), el('p', { text: x.better }))));
}

function reportView(d) {
  const r = d.report;
  const card = (title, hint, ...kids) => el('div.card', {}, el('div.card-head', {}, el('div', {}, el('h2', { text: title }), hint ? el('p.small.muted.card-hint', { text: hint }) : null)), ...kids);
  const points = (list) => el('ul.plain-list', {}, list.map(x => el('li', {}, el('span', { text: x.text }), el('span.tiny.muted', { text: ` ${x.section}` }), quote(x.evidence))));
  return el('div.stack-lg', {},
    el('div.card.ra-top', {}, scoreRing(r.score, { label: 'score', size: 'lg' }),
      el('div.grow', {}, el('h2', { text: r.grade }), el('p.muted', { text: `${d.source_name} · ${r.words} words · ${date(d.created_at)}` }),
        el('p.small', { text: `The score adds up the ${r.sections.filter(s => s.score !== null).length} scored sections below by fixed rules. It is guidance: companies use their own systems.` }),
        el('p.small.muted', { text: `Passes ${r.checks.passed} of ${r.checks.total} basic checks from the resume builder.` })),
      el('a.btn', { href: '#/career/resume', text: 'Improve in the resume builder' })),
    r.warnings.length ? el('div.notice.notice-warn', {}, r.warnings.map(w => el('p', { text: typeof w === 'string' ? w : w.text }))) : null,
    r.job ? jobCard(r.job) : null,
    el('div.grid.grid-2', { style: { alignItems: 'start' } },
      card('Strengths', null, r.strengths.length ? points(r.strengths) : el('p.muted', { text: 'Nothing stands out yet. The plan below starts with the quickest fixes.' })),
      card('Weaknesses', 'The ones that cost most points come first.', r.weaknesses.length ? points(r.weaknesses) : el('p.muted', { text: 'No clear weakness was found.' }))),
    aiAdviceBox({ label: 'Get AI advice on the wording', ask: async () => (r.ai ? { ai: r.ai } : api.post(`${PATH}/${d.id}/advice`, {})), show: aiCard }),
    card('Your improvement plan', 'Points show the most each step can add to the score.', el('div.ra-plan', {}, r.plan.map(p => el('div', {}, el('h3', { text: p.title }), el('p.small.muted', { text: p.note }),
      el('ol', {}, p.items.map(i => el('li', {}, i.text, i.worth >= 1 ? el('span.small.muted', { text: ` (up to +${Math.round(i.worth)})` }) : null,
        i.links?.length ? el('span.small', {}, ...i.links.flatMap(l => [' ', el('a', { href: l.href, text: l.title })])) : null))))))),
    card('Section by section', null, el('div.ra-sections', {}, r.sections.map(s => el('details', { open: s.score !== null && s.score < 60 ? '' : null },
      el('summary', {}, el('b', { text: s.label }), s.score === null ? el('span') : el('div.bar-track', {}, el('div.bar-fill', { style: { width: `${s.score}%` } })), s.score === null ? el('span.small.muted', { text: 'Not counted' }) : el(`span.ra-state.${tier(s.score)}`, { text: `${s.score}/100` })),
      s.note ? el('p.small.muted', { text: s.note }) : null,
      el('ul.ra-findings', {}, s.findings.map(finding)))))),
    r.projects.length ? card('Projects', null, el('div.stack-sm', {}, r.projects.map(p => el('div.ra-project', {},
      el('div.row.between', {}, el('b', { text: p.title || 'Untitled project' }), el(`span.ra-state.${tier(p.score)}`, { text: `${p.score}/100` })),
      p.has.length ? el('p.small', { text: `Has ${p.has.join(', ')}.` }) : null,
      p.fixes.length ? el('ul.ra-findings', {}, p.fixes.map(t => finding({ text: t, fix: true }))) : null)))) : null,
    card('Skills found in your resume', 'A skill counts for more when your projects or work show it.', r.skills.length
      ? el('ul.ra-skills', {}, r.skills.map(s => el('li', {}, el('b', { text: s.skill }), el(`span.ra-state.${s.shown ? 'good' : 'mid'}`, { text: s.shown ? 'Shown in your work' : 'Listed only' }), s.evidence ? el('span.small.muted', { text: s.evidence }) : null)))
      : el('p.muted', { text: 'No skill names were found. Add a Skills section with the tools and software you can use.' })));
}

export async function resumeAnalysisView({ query = {} } = {}) {
  const d = await api.get(PATH);
  const out = el('div.section');
  const past = el('div.section');
  const invite = el('div');

  const source = select('source', [...d.sources.map(s => [s.key, `${s.label}${s.detail ? ` (${s.detail})` : ''}`]), ['upload', 'Upload a file'], ['text', 'Paste the text']], query.source || d.sources[0]?.key || 'upload');
  const file = input('resume', { type: 'file', accept: '.pdf,.doc,.docx,.txt' });
  const text = textarea('text', { rows: '8', maxlength: '30000' });
  const against = select('against', [['none', 'No job, just check my resume'], ['drive', 'An open drive'], ['paste', 'A job description I paste']], query.drive ? 'drive' : 'none');
  const drive = select('drive_id', d.drives.map(x => [String(x.id), `${x.title}, ${x.company}`]), query.drive || String(d.drives[0]?.id || ''));
  const jd = textarea('job_description', { rows: '7', maxlength: '12000' });
  const title = input('job_title', { maxlength: '120' });
  const only = (node, when) => { node.hidden = !when; return node; };
  const fileF = field('Resume file', file, 'PDF, DOC, DOCX or TXT, up to 5 MB. It is read once and not kept.');
  const textF = field('Resume text', text);
  const driveF = field('Which drive', drive);
  const jdF = el('div', {}, field('Job title', title), field('Job description', jd));
  const sync = () => { only(fileF, source.value === 'upload'); only(textF, source.value === 'text'); only(driveF, against.value === 'drive'); only(jdF, against.value === 'paste'); };
  source.addEventListener('change', sync);
  against.addEventListener('change', sync);
  sync();

  const go = el('button.btn.btn-primary', { type: 'submit', text: 'Analyse resume' });
  const form = el('form.card', { onsubmit: async (e) => {
    e.preventDefault();
    const body = { source: source.value };
    if (source.value === 'text') body.text = text.value;
    if (against.value === 'drive') body.drive_id = drive.value;
    if (against.value === 'paste') { body.job_description = jd.value; body.job_title = title.value; if (!jd.value.trim()) return toast('Paste the job description first.', 'error'); }
    if (source.value === 'upload' && !file.files[0]) return toast('Choose a resume file first.', 'error');
    go.disabled = true;
    go.textContent = 'Reading…';
    try {
      let r;
      if (source.value === 'upload') {
        const fd = new FormData();
        Object.entries(body).forEach(([k, v]) => fd.append(k, v));
        fd.append('resume', file.files[0]);
        r = await api.uploadForm(PATH, fd);
      } else r = await api.post(PATH, body);
      d.history = r.history;
      show(r);
      drawPast();
    } catch (err) { toast(err.message, 'error'); }
    go.disabled = false;
    go.textContent = 'Analyse resume';
  } },
  el('div.form-grid', {}, field('Resume to check', source), field('Compare with', against)),
  fileF, textF, driveF, jdF, el('div.row', { style: { marginTop: '14px' } }, go));

  function show(r, scroll = true) {
    out.replaceChildren(reportView(r));
    if (scroll) out.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  function drawPast() {
    past.replaceChildren(d.history.length ? el('div.card', {}, el('div.card-head', {}, el('div', {}, el('h2', { text: 'Your analyses' }), el('p.small.muted.card-hint', { text: 'The last 10 are kept. Only you can see them.' }))),
      el('ul.ra-history', {}, d.history.map(h => el('li', {},
        el('button.link-row', { type: 'button', onclick: async () => { try { show(await api.get(`${PATH}/${h.id}`)); } catch (e) { toast(e.message, 'error'); } } },
          el('span.link-main', {}, el('span.link-title', { text: h.job_title ? `${h.source_name}, for ${h.job_title}` : h.source_name }), el('span.link-sub', { text: date(h.created_at) })),
          el('span.link-val', { text: h.job_score === null ? `${h.score}/100` : `${h.score}/100 · match ${h.job_score}%` })),
        el('button.btn.btn-sm', { type: 'button', text: 'Delete', 'aria-label': `Delete the analysis of ${h.source_name}`, onclick: () => confirmAction({
          title: 'Delete this analysis?', message: 'The report is removed for good.', confirmLabel: 'Delete', variant: 'danger',
          onConfirm: async () => { try { const r = await api.del(`${PATH}/${h.id}`); d.history = r.history; drawPast(); out.replaceChildren(); toast(r.message); } catch (e) { toast(e.message, 'error'); } }
        }) }))))) : emptyState('file', 'No analyses yet', 'Choose a resume above to get your first report.'));
  }
  drawPast();
  aiMe().then(me => { const n = aiInvite(me); if (n) invite.append(n); }).catch(() => {});
  const open = d.history.find(h => String(h.id) === query.id);
  if (open) show(await api.get(`${PATH}/${open.id}`), false);

  return el('div.page.ra', {},
    pageHead({ title: 'Resume analysis', lede: 'See what company software and recruiters can read, how your resume fits a job, and what to fix first.' }),
    careerSubNav('/career/resume-analysis'), invite, form, out, past);
}
