import { api } from '../api.js';
import { el, field, input, select, textarea, toast, icon, modal } from '../ui.js';
import { careerSubNav } from './career_common.js';
import '../shared/resume_ats.js';

/* ==========================================================================
   ATS-friendly resume builder (Student)

   Edit on the left; on the right, the preview, the ATS check, a job match and
   the plain text an ATS reads. All of them, and the PDF and Word files the
   server makes, come from shared/resume_ats.js.
   ========================================================================== */
const ATS = globalThis.ResumeAts;
const LISTS = ['education', 'projects', 'experience', 'certifications', 'achievements'];
const FROM_PROFILE = ['full_name', 'email', 'phone', 'headline', 'summary', 'linkedin', 'github', 'technical_skills', 'education'];
const BLOCK_TAG = { name: 'h2', headline: 'p', contact: 'p', head: 'h3', title: 'h4', meta: 'p', text: 'p' };

export async function resumeBuilderView() {
  const res = await api.get('/career/resume');
  const data = structuredClone(res.resume);
  LISTS.forEach(k => { if (!Array.isArray(data[k])) data[k] = []; });
  const hasWord = res.formats?.includes('docx');
  // A server that has not been restarted yet only knows the first three.
  const templates = Object.keys(ATS.TEMPLATES).filter(k => (res.templates || ['classic', 'modern', 'executive']).includes(k));

  const editorHost = el('div.stack.rb-editor');
  const saveNote = el('span.small.muted.rb-note', { role: 'status' });
  let dirty = false;

  /* ---------------------------------------------------------- right side */
  const sheet = el('div.resume-sheet');
  const plain = el('pre.rb-plain', { tabindex: '0', 'aria-label': 'Resume as plain text' });
  const checkList = el('div.stack-sm');
  const statusLabel = el('strong');
  const statusCount = el('span.small.muted');
  const meterFill = el('span');
  const meter = el('div.meter', { 'aria-hidden': 'true' }, meterFill);

  /** Draws the resume into a sheet; the gallery passes its own sheet and template. */
  function drawSheet(sheet, template) {
    const t = ATS.templateOf(template);
    sheet.className = ['resume-sheet', `rs-h-${t.heading}`, t.serif && 'rs-serif', t.centred && 'rs-centred', t.compact && 'rs-compact', !t.caps && 'rs-nocaps'].filter(Boolean).join(' ');
    sheet.style.setProperty('--rs-accent', t.accent);
    const nodes = [];
    let list = null;
    for (const b of ATS.buildBlocks({ ...data, template })) {
      if (b.t === 'bullet') {
        if (!list) nodes.push(list = el('ul.rs-list'));
        list.append(el('li', { text: b.text }));
        continue;
      }
      list = null;
      nodes.push(el(`${BLOCK_TAG[b.t]}.rs-${b.t}`, {}, b.label ? el('strong', { text: b.label }) : null, b.text));
    }
    sheet.replaceChildren(...nodes);
  }

  function goTo(target) {
    setPane('edit');
    const box = editorHost.querySelector(`[data-list="${target}"]`);
    const control = box
      ? box.querySelector('textarea, input') || box.querySelector('button')
      : editorHost.querySelector(`[name="${target}"]`);
    if (!control) return;
    control.focus({ preventScroll: true });
    control.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }

  function drawChecks() {
    const checks = ATS.runChecks(data);
    const r = ATS.readiness(checks);
    statusLabel.textContent = r.label;
    statusCount.textContent = `${r.passed} of ${r.total} checks passed`;
    meter.className = `meter ${r.level}`;
    meterFill.style.width = `${Math.round((r.passed / r.total) * 100)}%`;

    const groups = [...new Set(checks.map(c => c.group))];
    checkList.replaceChildren(
      ...groups.map(g => el('section', {},
        el('h3.rb-group', { text: g }),
        el('ul.rb-checks', {}, checks.filter(c => c.group === g).map(c => el(`li${c.ok ? '.ok' : c.essential ? '.bad' : '.todo'}`, {},
          icon(c.ok ? 'check-circle' : 'alert'),
          el('div', {},
            el('span', { text: c.label }),
            el('span.sr-only', { text: c.ok ? ' – passed' : ' – to do' }),
            !c.ok && c.essential ? el('span.badge.badge-clay', { text: 'Essential' }) : null,
            c.ok ? null : el('p.small.muted', { text: c.help })
          ),
          c.ok ? null : el('button.btn.btn-sm', { type: 'button', text: 'Fix', 'aria-label': `Fix: ${c.label}`, onclick: () => goTo(c.go) })
        )))
      )),
      el('section', {},
        el('h3.rb-group', { text: 'Done for you' }),
        el('p.small.muted', { text: 'One column, standard section headings, standard fonts and selectable text. No photo, tables, icons, page headers or footers.' })
      ),
      el('p.small.muted', { text: 'These are the portal’s own checks. Every company sets up its ATS differently, so passing them does not guarantee a shortlist.' })
    );
  }

  /* Job match */
  const driveSel = select('match_drive', [['', 'Loading open drives…']], '', { disabled: true });
  const jobText = textarea('match_text', { rows: 3, placeholder: 'Paste the job description here.' });
  const matchOut = el('div.stack-sm', { 'aria-live': 'polite' });
  let drives = null;

  async function loadDrives() {
    if (drives) return;
    drives = [];
    try {
      const d = await api.get('/drives');
      drives = d.drives.filter(x => x.status === 'open' && ATS.splitSkills(`${x.required_skills || ''},${x.preferred_skills || ''}`).length);
      driveSel.replaceChildren(
        el('option', { value: '', text: drives.length ? 'Choose a drive' : 'No open drives for you right now' }),
        ...drives.map(x => el('option', { value: x.id, text: `${x.title} – ${x.company_name}` }))
      );
      driveSel.disabled = !drives.length;
    } catch (e) {
      drives = null;                       // try again next time the tab opens
      driveSel.replaceChildren(el('option', { value: '', text: 'Could not load the drives' }));
    }
  }

  function keywordGroup(title, found, missing) {
    const total = found.length + missing.length;
    if (!total) return null;
    return el('section', {},
      el('div.row.between', {}, el('h3.rb-group', { text: title }), el('span.small.muted', { text: `${found.length} of ${total} in your resume` })),
      el('div.rb-words', {},
        found.map(k => el('span.rb-word.have', {}, icon('check'), k, el('span.sr-only', { text: ' – in your resume' }))),
        missing.map(k => el('button.rb-word', {
          type: 'button', 'aria-label': `Add ${k} to technical skills`,
          onclick: () => {
            data.technical_skills = [String(data.technical_skills || '').replace(/[,\s]+$/, ''), k].filter(Boolean).join(', ');
            const box = editorHost.querySelector('[name="technical_skills"]');
            if (box) box.value = data.technical_skills;
            changed();
            toast(`${k} added to your technical skills.`);
            (matchOut.querySelector('button.rb-word') || driveSel).focus({ preventScroll: true });
          }
        }, icon('plus'), k))
      )
    );
  }

  function drawMatch() {
    const drive = drives?.find(d => String(d.id) === driveSel.value);
    const text = jobText.value.trim();
    if (!drive && !text) return matchOut.replaceChildren();
    let parts;
    if (drive) {
      const must = ATS.splitSkills(drive.required_skills);
      const nice = ATS.splitSkills(`${drive.required_skills || ''},${drive.preferred_skills || ''}`).filter(k => !must.includes(k));
      const a = ATS.matchKeywords(data, must);
      const b = ATS.matchKeywords(data, nice);
      parts = [keywordGroup('Required skills', a.found, a.missing), keywordGroup('Preferred skills', b.found, b.missing)];
    } else {
      const m = ATS.matchKeywords(data, ATS.keywordsIn(text));
      parts = [keywordGroup('Skills named in the job description', m.found, m.missing)];
    }
    parts = parts.filter(Boolean);
    if (!parts.length) return matchOut.replaceChildren(el('p.small.muted', { text: 'No known skills were found in that text. Read it yourself and use its exact words for the skills you have.' }));
    matchOut.replaceChildren(...parts,
      el('p.small.muted', { text: 'Select a missing skill to add it. Add only skills you really have and can talk about in an interview.' }));
  }
  driveSel.addEventListener('change', () => { if (driveSel.value) jobText.value = ''; drawMatch(); });
  jobText.addEventListener('input', () => { if (jobText.value.trim()) driveSel.value = ''; drawMatch(); });

  /* Tabs */
  const TABS = [
    ['preview', 'Preview', sheet],
    ['check', 'ATS check', checkList],
    ['match', 'Job match', el('div.stack-sm', {},
      el('p.small.muted', { text: 'See which skills a job asks for and whether your resume names them.' }),
      field('Open placement drive', driveSel), field('Or a job description', jobText), matchOut)],
    ['text', 'Plain text', el('div.stack-sm', {},
      el('div.row.between.wrap', {},
        el('p.small.muted', { text: 'What an ATS reads. It should make sense from top to bottom.' }),
        el('button.btn.btn-sm', {
          type: 'button', text: 'Copy text',
          onclick: async () => {
            try { await navigator.clipboard.writeText(plain.textContent); toast('Resume text copied.'); }
            catch { toast('Your browser blocked copying. Select the text and copy it.', 'error'); }
          }
        })
      ), plain)]
  ];
  const tabBtns = TABS.map(([key, label], i) => el('button', {
    type: 'button', role: 'tab', id: `rb-tab-${key}`, 'aria-controls': `rb-panel-${key}`, text: label,
    onclick: () => openTab(key),
    onkeydown: (e) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!step) return;
      e.preventDefault();
      const next = (i + step + TABS.length) % TABS.length;
      openTab(TABS[next][0]);
      tabBtns[next].focus();
    }
  }));
  const panels = TABS.map(([key, , body]) => el('div.rb-panel', { role: 'tabpanel', id: `rb-panel-${key}`, 'aria-labelledby': `rb-tab-${key}` }, body));
  const panelScroll = el('div.rb-panels', {}, panels);

  function openTab(key) {
    TABS.forEach(([k], i) => {
      const on = k === key;
      tabBtns[i].classList.toggle('active', on);
      tabBtns[i].setAttribute('aria-selected', String(on));
      tabBtns[i].tabIndex = on ? 0 : -1;
      panels[i].hidden = !on;
    });
    panelScroll.scrollTop = 0;
    if (key === 'match') loadDrives();
  }

  /* On phones and tablets the two sides take turns. */
  const layout = el('div.grid.resume-layout');
  const paneBtns = [['edit', 'Edit'], ['result', 'Preview and checks']].map(([key, label]) =>
    el('button', { type: 'button', text: label, 'data-pane': key, onclick: () => setPane(key) }));
  function setPane(key) {
    layout.dataset.pane = key;
    paneBtns.forEach(b => {
      b.classList.toggle('active', b.dataset.pane === key);
      b.setAttribute('aria-pressed', String(b.dataset.pane === key));
    });
  }

  function refresh() {
    drawSheet(sheet, data.template);
    drawChecks();
    drawMatch();
    plain.textContent = ATS.toText(data);
  }
  function changed() {
    dirty = true;
    saveNote.textContent = 'Unsaved changes';
    refresh();
  }

  /* -------------------------------------------------------------- editor */
  function bindInput(key, label, props = {}) {
    const ctl = props.multiline
      ? textarea(key, { value: data[key] || '', placeholder: props.placeholder || '' })
      : input(key, { type: props.type || 'text', value: data[key] || '', placeholder: props.placeholder || '' });
    ctl.addEventListener('input', () => { data[key] = ctl.value; changed(); });
    return field(label, ctl, props.hint);
  }

  function arrayEditor(title, listKey, fieldsSpec) {
    const box = el('div.card', { 'data-list': listKey });
    const addBtn = el('button.btn.btn-sm', {
      type: 'button', text: '+ Add', 'aria-label': `Add to ${title.toLowerCase()}`,
      onclick: () => {
        data[listKey].push(Object.fromEntries(fieldsSpec.map(f => [f.key, ''])));
        draw(); changed();
        box.querySelector('.card:last-child input')?.focus();
      }
    });
    function draw() {
      const rows = data[listKey].map((raw, idx) => {
        // Older entries may be plain text; make them editable.
        const item = raw && typeof raw === 'object' ? raw : (data[listKey][idx] = { [fieldsSpec[0].key]: String(raw ?? '') });
        return el('div.card.card-tight', { style: { background: 'var(--surface-2)' } },
          el('div.row.between', { style: { marginBottom: '8px' } },
            el('span.eyebrow', { text: `${title} ${idx + 1}` }),
            el('button.btn.btn-sm.btn-ghost', {
              type: 'button', text: 'Remove', 'aria-label': `Remove ${title.toLowerCase()} ${idx + 1}`,
              onclick: () => { data[listKey].splice(idx, 1); draw(); changed(); addBtn.focus(); }
            })
          ),
          el('div.form-grid', {}, fieldsSpec.map(f => {
            const props = { value: item[f.key] || '', placeholder: f.placeholder || '' };
            const ctl = f.multiline ? textarea(`${listKey}_${idx}_${f.key}`, { ...props, rows: 4 }) : input(`${listKey}_${idx}_${f.key}`, props);
            ctl.addEventListener('input', () => { item[f.key] = ctl.value; changed(); });
            return el('div', { class: f.full ? 'full' : '' }, field(f.label, ctl, f.hint));
          }))
        );
      });
      box.replaceChildren(
        el('div.card-head', {}, el('h3', { text: title }), addBtn),
        rows.length ? el('div.stack-sm', {}, rows) : el('p.small.muted', { text: 'Nothing added yet.' })
      );
    }
    draw();
    return box;
  }

  /** Every template, drawn small with this student's own resume. */
  function openGallery(tplSel) {
    const current = data.template || 'classic';
    let close;
    const cards = templates.map(key => {
      const t = ATS.TEMPLATES[key];
      const mini = el('div.resume-sheet');
      drawSheet(mini, key);
      return el(`button.rb-tpl${key === current ? '.on' : ''}`, {
        type: 'button', 'aria-pressed': String(key === current), 'aria-label': `${t.label}: ${t.note}`,
        onclick: () => {
          data.template = tplSel.value = key;
          changed();
          openTab('preview');
          close();
          toast(`${t.label} template selected.`);
        }
      },
        el('span.rb-thumb', { 'aria-hidden': 'true' }, mini),
        el('span.rb-tpl-name', {}, el('strong', { text: t.label }), key === current ? icon('check-circle') : null),
        el('span.small.muted', { text: t.note }));
    });
    close = modal({
      title: 'Choose a template', width: '980px',
      body: el('div', {},
        el('p.small.muted', { text: 'Shown with your own details. Every template uses one column and standard headings, so an ATS reads them all equally well.' }),
        el('div.rb-gallery', {}, cards))
    });
  }

  const POINTS_HINT = 'One point per line. Start each with an action verb and add a real number where you can.';

  function renderEditor() {
    const tplSel = select('template', templates.map(k => [k, `${ATS.TEMPLATES[k].label} – ${ATS.TEMPLATES[k].note.toLowerCase()}`]), data.template || 'classic');
    tplSel.addEventListener('change', () => { data.template = tplSel.value; changed(); });

    editorHost.replaceChildren(
      el('div.card', {},
        el('div.card-head', {}, el('h3', { text: 'Template and personal information' })),
        el('div.form-grid', {},
          el('div.full.rb-template', {},
            field('Resume template', tplSel, 'All of them are ATS-friendly.'),
            el('button.btn', { type: 'button', text: 'See all templates', onclick: () => openGallery(tplSel) })),
          bindInput('headline', 'Target role / headline', { placeholder: 'Junior Web Developer', hint: 'Use the job title from the advert.' }),
          bindInput('full_name', 'Full name'),
          bindInput('email', 'Email', { type: 'email' }),
          bindInput('phone', 'Phone', { type: 'tel' }),
          bindInput('location', 'City / state', { placeholder: 'Mannarkkad, Kerala' }),
          bindInput('linkedin', 'LinkedIn URL', { type: 'url' }),
          bindInput('github', 'GitHub URL', { type: 'url' }),
          el('div.full', {}, bindInput('portfolio', 'Portfolio / website', { type: 'url' })),
          el('div.full', {}, bindInput('summary', 'Summary', { multiline: true, placeholder: 'Final year B.Sc Computer Science student who has built two web applications with Node.js and SQL. Looking for a junior web developer role.', hint: '2 or 3 sentences, 20 to 90 words, without “I” or “my”.' }))
        )
      ),

      arrayEditor('Education', 'education', [
        { key: 'degree', label: 'Degree / course', placeholder: 'B.Sc Computer Science' },
        { key: 'institution', label: 'Institution', placeholder: 'M.E.S Kalladi College' },
        { key: 'period', label: 'Year / period', placeholder: '2023 – 2026' },
        { key: 'score', label: 'CGPA / percentage', placeholder: '8.4 CGPA' }
      ]),

      el('div.card', {},
        el('h3', { style: { marginBottom: '12px' }, text: 'Skills and languages' }),
        bindInput('technical_skills', 'Technical skills', { placeholder: 'Python, JavaScript, SQL, React, Git', hint: 'Separate skills with commas and spell them as the job advert does.' }),
        bindInput('soft_skills', 'Soft skills', { placeholder: 'Communication, Problem Solving, Teamwork' }),
        bindInput('languages', 'Languages known', { placeholder: 'English, Malayalam, Hindi' })
      ),

      arrayEditor('Internship and experience', 'experience', [
        { key: 'role', label: 'Role / title', placeholder: 'Software Intern' },
        { key: 'company', label: 'Organization', placeholder: 'Prodev Info Solutions' },
        { key: 'period', label: 'Duration', placeholder: 'May 2025 – Jul 2025' },
        { key: 'description', label: 'Key contributions', multiline: true, full: true, hint: POINTS_HINT, placeholder: 'Built 6 REST endpoints for the billing module\nTested 40 screens and reported 12 bugs' }
      ]),

      arrayEditor('Projects', 'projects', [
        { key: 'title', label: 'Project title', placeholder: 'Campus Placement Portal' },
        { key: 'tech', label: 'Technologies used', placeholder: 'Node.js, SQLite, JavaScript' },
        { key: 'link', label: 'GitHub / live link', full: true },
        { key: 'description', label: 'What you did and the result', multiline: true, full: true, hint: POINTS_HINT }
      ]),

      arrayEditor('Certifications', 'certifications', [
        { key: 'name', label: 'Certification name', placeholder: 'AWS Cloud Practitioner' },
        { key: 'issuer', label: 'Issuing organization', placeholder: 'Amazon Web Services' },
        { key: 'year', label: 'Year', placeholder: '2026' }
      ]),

      arrayEditor('Achievements', 'achievements', [
        { key: 'title', label: 'Achievement', placeholder: '1st Prize, District Hackathon' },
        { key: 'detail', label: 'Details', placeholder: 'Built a real-time attendance app among 30 teams' }
      ])
    );
  }

  /* ------------------------------------------------------------- actions */
  async function save() {
    dirty = false;
    try {
      const r = await api.put('/career/resume', data);
      if (!dirty) saveNote.textContent = 'All changes saved';
      return r;
    } catch (e) { dirty = true; throw e; }
  }

  async function busy(btn, work) {
    btn.disabled = true;
    try { await work(); }
    catch (e) { toast(e.message, 'error'); }
    finally { btn.disabled = false; }
  }

  const saveBtn = el('button.btn', { type: 'button', text: 'Save resume', onclick: () => busy(saveBtn, async () => toast((await save()).message)) });

  const downloadBtn = (kind, label, props) => {
    const btn = el(props, {
      type: 'button', text: label,
      onclick: () => busy(btn, async () => {
        await save();
        const name = (data.full_name || 'resume').trim().replace(/\s+/g, '_');
        await api.download(`/career/resume/${kind}?template=${encodeURIComponent(data.template || 'classic')}`, `${name}_Resume.${kind}`);
        toast(`Resume saved and ${kind === 'pdf' ? 'PDF' : 'Word file'} downloaded.`);
      })
    });
    return btn;
  };

  const syncBtn = el('button.btn', {
    type: 'button', text: 'Sync from profile',
    onclick: () => busy(syncBtn, async () => {
      const synced = (await api.post('/career/resume/sync-profile', {})).resume;
      // Only what the profile holds, so unsaved projects and the rest stay.
      FROM_PROFILE.forEach(k => { if (synced[k]?.length) data[k] = synced[k]; });
      renderEditor();
      changed();
      toast('Synced personal, education, and skills from your profile.');
    })
  });

  const printBtn = el('button.btn', { type: 'button', text: 'Print view', onclick: () => window.print() });

  renderEditor();
  refresh();
  openTab('preview');
  setPane('edit');

  layout.append(
    editorHost,
    el('div.rb-side', {},
      el('div.card.card-tight.rb-status', {},
        el('div.row.between', {}, statusLabel, statusCount),
        meter
      ),
      el('div.tabs', { role: 'tablist', 'aria-label': 'Resume preview and checks' }, tabBtns),
      panelScroll
    )
  );

  return el('div.page.rb-page', {},
    el('div.page-head.no-print', {},
      el('div.row.between.wrap', {},
        el('div', {},
          el('h1', { text: 'ATS-friendly resume builder' }),
          el('p.muted', { text: 'Build a resume that company screening software (ATS) can read, check it, and download it.' })
        ),
        el('div.row.wrap', {}, saveNote, el('a.btn', { href: '#/career/resume-analysis?source=builder', text: 'Full analysis' }), syncBtn, printBtn, saveBtn,
          hasWord ? downloadBtn('docx', 'Download Word', 'button.btn') : null,
          downloadBtn('pdf', 'Download PDF', 'button.btn.btn-primary'))
      )
    ),
    el('div.no-print', {}, careerSubNav('/career/resume')),
    el('div.tabs.rb-switch.no-print', { role: 'group', 'aria-label': 'Show' }, paneBtns),
    layout
  );
}
