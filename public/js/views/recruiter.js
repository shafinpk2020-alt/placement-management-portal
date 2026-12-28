import { api } from '../api.js';
import {
  el, field, input, select, textarea, checkGrid, readChecks, readForm, fieldErrors, toast, modal, confirmAction,
  icon, statusBadge, emptyState, emptyState as empty, date, dateTime, relative, ctcRange, loading,
  pageHead, sectionHead, sectionTitle, linkRow, facts
} from '../ui.js';
import { state, loadMeta } from '../store.js';
import { avatar, person } from '../photo.js';
import { companyCover, companyLine, companyLogo } from '../company.js';
import { companyMedia } from '../components/company_media.js';
import { navigate } from '../router.js';
import { driveCard, criteriaList } from './components.js';
import { projectSummaryCard } from '../components/project_media.js';
import { interviewCalendarButton } from '../components/calendar.js';
import { guardDraft } from '../components/draft_guard.js';
import { offerLetterModal } from '../components/offer_letter.js';
import { kpi, chartCard, barChart, histogram, histogramBins } from '../charts.js';
import { pagedList } from '../components/paged_list.js';
import { loadInsights, insightsUnavailable, funnelCard, trendCard, progressCard } from './insights.js';

/* ==========================================================================
   A recruiter's drives, grouped. The dashboard and the drive list share these.
   ========================================================================== */
function groupDrives(drives) {
  // Live means students can still apply. The server turns applications away
  // once the deadline day has ended (driveOpen in server/utils/eligibility.js),
  // so an open drive past its deadline is listed with the closed ones.
  const accepting = (d) => d.status === 'open'
    && (!d.apply_deadline || Date.now() <= new Date(`${d.apply_deadline}T23:59:59`).getTime());
  const live = drives.filter(accepting);
  const waiting = drives.filter(d => ['pending', 'draft', 'rejected'].includes(d.status));
  // 'closed' and 'completed' drives previously fell into neither bucket above
  // and had no link anywhere on this page — candidates already in the
  // pipeline (shortlisted, interviewing, even offered) became unreachable
  // the moment applications closed. They stay visible here, separately from
  // "Not live yet" since that label implies pre-publication, not finished.
  const closed = drives.filter(d => ['closed', 'completed'].includes(d.status) || (d.status === 'open' && !accepting(d)));
  return { live, waiting, closed };
}

const waitingDrives = (waiting) => (waiting.length ? el('section', { style: { marginBottom: '32px' } },
      sectionTitle('Not live yet', 'Drafts, drives in review and drives sent back for changes.'),
      el('div.grid.grid-2', {}, waiting.map(d => {
        const card = driveCard(d, { role: 'recruiter' });
        if (d.status === 'rejected' && d.reject_reason) {
          card.append(el('div.notice.notice-error.small', { text: d.reject_reason }));
        }
        return card;
      }))
    ) : null);

const liveDrives = (live) => el('section', {},
      sectionTitle('Live drives', 'Open to students now. Select Manage to review candidates.'),
      live.length
        ? el('div.grid.grid-2', {}, live.map(d => driveCard(d, { role: 'recruiter' })))
        : emptyState('briefcase', 'No live drives', 'Post a role and the placement cell will review it, usually the same day.',
          el('a.btn.btn-primary', { href: '#/recruiter/new', text: 'Post a drive' }))
    );

const closedDrives = (closed) => (closed.length ? el('section.section', {},
      sectionTitle('Closed drives', 'Applications are closed. Open a drive to keep moving its candidates through your rounds.'),
      el('div.grid.grid-2', {}, closed.map(d => {
        const card = driveCard(d, { role: 'recruiter' });
        // Still "Open" on record, but its deadline has passed: say what students see.
        if (d.status === 'open') card.querySelector('.row-top > .badge')?.replaceWith(el('span.badge', { text: 'Applications closed' }));
        return card;
      }))
    ) : null);

/** Every drive the recruiter has posted, or one group of them: ?show=live|waiting|closed */
export async function recruiterDrives({ query }) {
  const { drives } = await api.get('/drives');
  const { live, waiting, closed } = groupDrives(drives);
  const tabs = [['', 'All drives', drives], ['live', 'Live now', live], ['waiting', 'Not live yet', waiting], ['closed', 'Closed', closed]];
  const show = tabs.some(([k]) => k === query.show) ? query.show : '';
  const none = (title, text) => emptyState('briefcase', title, text);
  const views = {
    '': () => (drives.length ? [waitingDrives(waiting), live.length ? liveDrives(live) : null, closedDrives(closed)] : [liveDrives(live)]),
    live: () => [liveDrives(live)],
    waiting: () => [waitingDrives(waiting) || none('Nothing waiting', 'You have no drafts and no drives in review.')],
    closed: () => [closedDrives(closed) || none('No closed drives', 'Drives move here once applications close.')]
  };

  return el('div.page', {},
    el('a.small.muted', { href: '#/', text: '← Back to dashboard' }),
    pageHead({
      title: 'Posted drives',
      lede: 'Every drive you have posted. Open one to review its candidates.',
      actions: [el('a.btn.btn-primary', { href: '#/recruiter/new', text: '+ Post a drive' })]
    }),
    el('nav.subnav', { 'aria-label': 'Filter drives' }, tabs.map(([k, label, list]) =>
      el(`a.subnav-pill${show === k ? '.active' : ''}`, {
        href: k ? `#/recruiter/drives?show=${k}` : '#/recruiter/drives',
        'aria-current': show === k ? 'page' : null,
        text: `${label} (${list.length})`
      }))),
    ...views[show]().filter(Boolean)
  );
}

/* ==========================================================================
   Recruiter dashboard
   ========================================================================== */
export async function recruiterDashboard() {
  const [{ company, stats }, { drives }, talentRes, projRes, codingRes, ins] = await Promise.all([
    api.get('/company/me'),
    api.get('/drives'),
    api.get('/explorer/students?page=1&page_size=10').catch(() => ({ students: [] })),
    api.get('/explorer/projects?page=1&page_size=10').catch(() => ({ projects: [] })),
    api.get('/explorer/coding-performance?page=1&page_size=10').catch(() => ({ candidates: [] })),
    loadInsights('recruiter')
  ]);

  const featuredStudents = (talentRes.students || []).slice(0, 4);
  const featuredProjects = (projRes.projects || []).slice(0, 2);
  const codingCandidates = (codingRes.candidates || []).slice(0, 5);

  const { live, waiting, closed } = groupDrives(drives);

  const projectCount = projRes.paging?.total ?? (projRes.projects || []).length;
  return el('div.page', {},
    pageHead({
      face: avatar(state.user.id, state.user.name, 'div.avatar.avatar-lg'),
      eyebrow: state.user.name,
      title: company?.name || 'Your company',
      lede: 'Post a role, review candidates and move them through your rounds.',
      hero: true,
      actions: [
        el('a.btn', { href: '#/recruiter/matches', text: '✨ Candidate matches' }),
        el('a.btn.btn-primary', { href: '#/recruiter/new', text: '+ Post a drive' })
      ]
    }),

    company && !company.verified
      ? el('div.notice.notice-warn', { style: { marginBottom: '18px' },
          text: 'Your company is not verified yet. The placement cell reviews each new recruiter before drives go live.' })
      : null,

    el('div.kpis.six.hiring', {},
      kpi({ glyph: 'layers', label: 'Drives posted', value: stats.drives, detail: 'All time', href: '#/recruiter/drives' }),
      kpi({ glyph: 'target', label: 'Live now', value: live.length, detail: 'Accepting applications', tone: 'green', href: '#/recruiter/drives?show=live' }),
      kpi({ glyph: 'users', label: 'Applicants', value: ins ? ins.kpis.applicants : stats.applicants, detail: `${stats.applicants} application${stats.applicants === 1 ? '' : 's'}`, href: '#/recruiter/applicants' }),
      kpi({ glyph: 'list', label: 'Shortlisted', value: ins ? ins.kpis.shortlisted : '—', detail: 'Includes those in rounds', tone: 'violet', href: `#/recruiter/applicants?status=${IN_ROUNDS}` }),
      kpi({ glyph: 'award', label: 'Offers pending', value: ins ? ins.kpis.offered : '—', detail: 'Waiting for a reply', tone: 'amber', href: '#/recruiter/applicants?status=offered' }),
      kpi({ glyph: 'user-check', label: 'Hired', value: stats.hired, detail: 'Offers accepted', tone: 'teal', href: '#/recruiter/applicants?status=hired' })
    ),

    ins ? recruitmentBoard(ins) : insightsUnavailable(),

    el('div.grid.grid-side', { style: { marginTop: '28px' } },
      el('div', {},
        waitingDrives(waiting),

        liveDrives(live),

        closedDrives(closed)
      ),

      el('div.stack', { style: { gap: '16px' } },
        company ? el('div.card', {},
          sectionHead('Company profile', { action: el('a', { href: '#/company', text: 'Edit' }) }),
          el('div.media-summary', {}, companyCover(company.cover_url, 'div.company-cover.in-card'),
            companyLine(company.name, company.logo_url, el('b', { text: company.name }),
              company.logo_url ? null : el('div', {}, el('a.small', { href: '#/company', text: 'Add your logo' })))),
          facts([
            ['Industry', company.industry || 'Not added'],
            ['Head office', company.hq || 'Not added'],
            ['Contact', company.contact_person || 'Not added'],
            ['Verification', company.verified ? 'Verified' : 'In review']
          ])
        ) : null,
        el('div.card', {},
          sectionHead('Find candidates'),
          el('div.link-list', {},
            linkRow({ href: '#/recruiter/matches', glyph: 'sparkle', title: 'Candidate matches', sub: 'Ranked against your drives' }),
            linkRow({ href: '#/recruiter/talent', glyph: 'search', title: 'Talent explorer', sub: 'Search by skill or certification' }),
            linkRow({ href: '#/recruiter/talent?tab=shortlists', glyph: 'star', title: 'Shortlists', sub: 'Students you have saved' }),
            linkRow({ href: '#/recruiter/talent?tab=projects', glyph: 'rocket', title: 'Verified projects', value: String(projectCount) }),
            linkRow({ href: '#/recruiter/talent?tab=coding', glyph: 'code', title: 'Coding performance' })
          )
        )
      )
    ),

    el('section.section', {},
      sectionTitle('Campus talent', 'Student profiles the placement cell has opened to recruiters.',
        el('a', { href: '#/recruiter/talent', text: 'Explore all talent →' })),
      featuredStudents.length
        ? el('div.grid.grid-4', {}, featuredStudents.map(s =>
          el('a.card.card-tight.tile-link', { href: `#/recruiter/talent/${s.id}` },
            el('div.row', { style: { marginBottom: '10px' } },
              avatar(s.id, s.name, 'div.avatar.avatar-md'),
              el('div.grow', {},
                el('div.link-title', { text: s.name }),
                el('div.link-sub', { text: s.department || '—' })
              )
            ),
            el('div.small.muted', {
              text: `CGPA ${Number(s.cgpa || 0).toFixed(2)} · ${s.projects.length} project${s.projects.length === 1 ? '' : 's'}${s.coding ? ` · ${s.coding.total_score} pts` : ''}`
            }),
            s.languages.length ? el('div.tag-list', { style: { marginTop: '10px' } },
              s.languages.slice(0, 3).map(l => el('span.badge.badge-ink', { text: l }))
            ) : null
          )
        ))
        : emptyState('users', 'No student profiles available yet', 'Profiles appear once the placement cell opens them to recruiters.')
    ),

    featuredProjects.length ? el('section.section', {},
      sectionTitle('Verified projects', 'Student work reviewed by the placement cell.',
        el('a', { href: '#/recruiter/talent?tab=projects', text: 'See all projects →' })),
      el('div.grid.grid-2', {}, featuredProjects.map(p => projectSummaryCard(p, {
        href: `#/recruiter/projects/${p.id}`,
        actions: [el('a.btn.btn-sm', { href: `#/recruiter/projects/${p.id}`, text: 'View project' })]
      })))
    ) : null,

    el('section.section', {},
      el('div.card', {},
        sectionHead('Coding performance', {
          hint: 'Scores from the campus coding challenges.',
          action: el('a', { href: '#/recruiter/talent?tab=coding', text: 'Filter coding talent' })
        }),
        codingCandidates.length
          ? el('div.table-wrap', { style: { border: 0 } }, el('table', {},
            el('thead', {}, el('tr', {}, ['Student', 'Rank', 'Department', 'Score', 'Easy / medium / hard', 'Languages', ''].map(h => el('th', { text: h })))),
            el('tbody', {}, codingCandidates.map(c => el('tr', {},
              el('td', {}, person(c.student_id, c.student_name, el('a.name', { href: `#/recruiter/talent/${c.student_id}`, text: c.student_name }), el('div.tiny.muted', { text: c.roll_no || '—' }))),
              el('td.mono', { style: { fontWeight: '650' }, text: String(c.display_rank) }),
              el('td.small', { text: c.department || '—' }),
              el('td.mono', { text: `${c.total_score} pts` }),
              el('td.mono.small', { text: `${c.easy_solved} / ${c.medium_solved} / ${c.hard_solved}` }),
              el('td', {}, el('div.tag-list', {}, c.languages_used.map(l => el('span.badge.badge-ink', { text: l })))),
              el('td.right', {}, el('a.btn.btn-sm', { href: `#/recruiter/talent/${c.student_id}`, text: 'Profile' }))
            )))
          ))
          : el('p.small.muted', { text: 'No authorised coding records available yet.' })
      )
    )
  );
}

/** Charts for every drive, or for the one picked in the filter. */
function recruitmentBoard(first) {
  const board = el('div');
  const pick = select('drive', [['', 'All drives'], ...first.drives.map(d => [d.id, d.title])], '', { 'aria-label': 'Drive' });
  let latest = 0;

  function draw(d) {
    const depts = d.by_department.slice(0, 8);
    const bins = d.cgpa.length ? histogramBins(d.cgpa, { step: 0.5 }) : [];
    const avg = d.cgpa.length ? d.cgpa.reduce((x, y) => x + y, 0) / d.cgpa.length : 0;
    const soon = d.interviews.filter(i => new Date(i.scheduled_at) >= Date.now() - 3600000).slice(0, 5);
    const none = { icon: 'users', title: 'No applicants yet', text: 'This chart fills in as students apply.' };
    const drives = pick.value ? d.drives.filter(x => String(x.id) === pick.value) : d.drives.filter(x => x.applications || x.status === 'open');
    board.replaceChildren(el('div.dash', {},
      funnelCard(d, { span: 5, title: 'Recruitment funnel', hint: 'How far your applicants have got' }),
      trendCard(d, 7),
      chartCard({
        title: 'Applicants by department', hint: d.by_department.length > depts.length ? `Top ${depts.length} of ${d.by_department.length} departments` : 'Where your applicants study', span: 6,
        empty: depts.length ? null : none,
        chart: depts.length ? barChart(depts.map(x => ({ label: x.label, values: [x.value] })), { series: [{ label: 'applicants', color: 'var(--series-1)' }], describe: 'Applicants by department' }) : null,
        table: { head: ['Department', 'Applicants'], rows: d.by_department.map(x => [x.label, x.value]) }
      }),
      chartCard({
        title: 'Academic profile', hint: 'CGPA of your applicants, in half-point steps', span: 6,
        empty: bins.length ? null : none,
        chart: bins.length ? histogram(d.cgpa, { step: 0.5, unit: 'applicants', height: 270, mark: { value: avg, label: `Average ${avg.toFixed(2)}` }, describe: 'Applicants by CGPA' }) : null,
        table: { head: ['CGPA', 'Applicants'], rows: bins.map(b => [`${b.from} to ${b.to}`, b.count]) }
      }),
      progressCard(drives, { span: 6, hint: 'Openings filled. Select a drive to review its candidates.', hrefOf: (x) => `#/recruiter/drives/${x.id}/applicants` }),
      el('div.card.span-6', {},
        sectionHead('Interview schedule', { level: 'h3', hint: 'Rounds you have booked with candidates' }),
        soon.length
          ? el('div.agenda', {}, soon.map(i => {
            const when = new Date(i.scheduled_at);
            return el('div.agenda-row', {}, el('a.agenda-item', { href: `#/recruiter/drives/${i.drive_id}/applicants` },
              el('span.agenda-day', {}, el('span.center', {}, el('strong', { text: String(when.getDate()) }), el('br'), el('small', { text: when.toLocaleDateString('en-IN', { month: 'short' }) }))),
              avatar(i.student_id, i.student_name, 'div.avatar.avatar-sm'),
              el('span.agenda-main', {}, el('b', { text: `${i.student_name}, ${i.round_name}` }), el('span', { text: `${dateTime(i.scheduled_at)} · ${i.title}` })),
              el('span.badge.badge-ink', { text: i.mode === 'online' ? 'Online' : i.venue || 'Campus' })),
              interviewCalendarButton(i, { compact: true }));
          }))
          : emptyState('calendar', 'No interviews booked', 'Open a drive and select Interview times to let candidates book, or schedule one yourself from a candidate.')
      )
    ));
  }

  pick.addEventListener('change', async () => {
    const my = ++latest;
    board.classList.add('busy');
    try {
      const d = await api.get(`/insights/recruiter${pick.value ? `?drive=${pick.value}` : ''}`);
      if (my === latest) draw(d);
    } catch (e) { toast(e.message, 'error'); } finally { if (my === latest) board.classList.remove('busy'); }
  });
  draw(first);
  return el('section', {},
    sectionTitle('Candidate analytics', 'Counted live from the applications to your drives.', first.drives.length > 1 ? el('div.drive-pick', {}, pick) : null),
    board);
}

/* ==========================================================================
   Drive editor — used for both create and edit
   ========================================================================== */
export async function driveEditor({ params }) {
  await loadMeta();
  const editing = !!params?.id;
  let d = {};

  if (editing) {
    const res = await api.get(`/drives/${params.id}`);
    d = res.drive;
  }

  const form = el('div');
  const csv = (s) => String(s || '').split(',').map(x => x.trim()).filter(Boolean);

  const roundsBox = input('rounds', {
    value: d.rounds || 'Aptitude Test, Technical Interview, HR Interview',
    placeholder: 'Aptitude Test, Technical Interview, HR Interview'
  });

  const typeBox = select('role_type', [
    ['fulltime', 'Full time'], ['internship', 'Internship'], ['intern+ppo', 'Internship with PPO']
  ], d.role_type || 'fulltime');

  const ctcFields = el('div.form-grid', {},
    field('CTC minimum (LPA)', input('ctc_min', { type: 'number', step: '0.1', min: '0', value: d.ctc_min || '' })),
    field('CTC maximum (LPA)', input('ctc_max', { type: 'number', step: '0.1', min: '0', value: d.ctc_max || '' }))
  );
  const stipendField = field('Monthly stipend (₹)', input('stipend', { type: 'number', min: '0', value: d.stipend || '' }));

  const payBox = el('div', {});
  const renderPay = () => {
    payBox.replaceChildren(typeBox.value === 'internship' ? stipendField : ctcFields);
  };
  typeBox.addEventListener('change', renderPay);
  renderPay();

  /* What is wrong with the form, by field. The server applies the same rules;
     these only let each message sit beside its field. */
  const today = () => { const n = new Date(); return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`; };
  function problems() {
    const box = (name) => form.querySelector(`[name="${name}"]`);
    const val = (name) => box(name)?.value.trim() ?? '';
    const out = {};
    if (val('title').length < 2) out.title = 'Give the role a title.';
    else if (val('title').length > 150) out.title = 'Keep the title to 150 characters or fewer.';
    const ranges = {
      min_cgpa: [0, 10], min_tenth: [0, 100], min_twelfth: [0, 100], max_backlogs: [0, 99, true], openings: [1, 10000, true],
      ctc_min: [0, 1000], ctc_max: [0, 1000], stipend: [0, 10000000], bond_months: [0, 120, true], min_projects: [0, 50, true]
    };
    for (const [name, [min, max, whole]] of Object.entries(ranges)) {
      const node = box(name);
      if (!node) continue;                       // the pay fields of the other employment type
      if (node.validity.badInput) { out[name] = 'Enter a number.'; continue; }
      if (node.value === '') continue;
      const v = Number(node.value);
      if (v < min || v > max) out[name] = `Enter a number from ${min} to ${max.toLocaleString('en-IN')}.`;
      else if (whole && !Number.isInteger(v)) out[name] = 'Enter a whole number.';
    }
    if (!out.ctc_min && !out.ctc_max && Number(val('ctc_max')) > 0 && Number(val('ctc_min')) > Number(val('ctc_max'))) {
      out.ctc_max = 'The maximum cannot be less than the minimum.';
    }
    for (const name of ['apply_deadline', 'drive_date']) if (box(name).validity.badInput) out[name] = 'Enter a complete date.';
    const closes = val('apply_deadline');
    const held = val('drive_date');
    const moved = closes !== (d.apply_deadline || '');
    if (closes && moved && closes < today()) out.apply_deadline = 'The deadline cannot be in the past.';
    if (closes && held && held < closes && (moved || held !== (d.drive_date || ''))) out.drive_date = 'The drive date cannot be before applications close.';
    return out;
  }
  let checked = false;                           // messages appear after the first attempt to save
  const showProblems = () => { const found = problems(); fieldErrors(form, found); return found; };
  form.addEventListener('input', () => { if (checked) showProblems(); });
  form.addEventListener('change', () => { if (checked) showProblems(); });

  async function submit(asDraft) {
    checked = true;
    const wrong = Object.keys(showProblems()).length;
    if (wrong) {
      form.querySelector('[aria-invalid="true"]')?.focus();
      return toast(wrong === 1 ? 'One field needs a correction.' : `${wrong} fields need a correction.`, 'error');
    }

    const body = readForm(form);
    body.allowed_departments = readChecks(form, 'departments').join(',');
    body.allowed_batches = readChecks(form, 'batches').join(',');
    body.submit = !asDraft;

    ['ctc_min', 'ctc_max', 'stipend', 'min_cgpa', 'min_tenth', 'min_twelfth', 'bond_months']
      .forEach(k => { body[k] = body[k] === '' || body[k] === undefined ? 0 : Number(body[k]); });
    // Blank means "no limit" (99), not "no backlogs allowed" (0); blank openings means 1.
    body.max_backlogs = body.max_backlogs === '' || body.max_backlogs === undefined ? 99 : Number(body.max_backlogs);
    body.openings = body.openings === '' || body.openings === undefined ? 1 : Number(body.openings);

    try {
      if (editing) {
        await api.put(`/drives/${d.id}`, body);
        draft.saved();
        toast('Drive updated.');
        navigate(`/recruiter/drives/${d.id}`);
      } else {
        const res = await api.post('/drives', body);
        draft.saved();
        toast(asDraft ? 'Saved as a draft.' : res.message);
        navigate('/');
      }
    } catch (e) {
      toast(e.message, 'error');
    }
  }

  form.append(
    el('div.card', {},
      el('div.fieldset-title', { text: 'The role' }),
      el('div.form-grid', {},
        el('div.full', {}, field('Job title', input('title', { value: d.title || '', placeholder: 'e.g. Junior Software Engineer' }))),
        field('Employment type', typeBox),
        field('Location', input('location', { value: d.location || '', placeholder: 'Kochi / On campus / Remote' })),
        el('div.full', {}, field('About the role', textarea('description', { value: d.description || '', placeholder: 'What the team does and what a fresher joining it would work on.' }))),
        el('div.full', {}, field('Responsibilities', textarea('responsibilities', { value: d.responsibilities || '', placeholder: 'Day-to-day work, one line each.' })))
      ),

      el('div.fieldset-title', { text: 'Pay and openings' }),
      payBox,
      el('div.form-grid', {},
        field('Openings', input('openings', { type: 'number', min: '1', value: d.openings || 1 })),
        field('Service bond (months)', input('bond_months', { type: 'number', min: '0', value: d.bond_months || 0 }), 'Leave at 0 if there is no bond.')
      ),

      el('div.fieldset-title', { text: 'Skills and matching' }),
      el('p.small.muted', { style: { marginTop: '-6px' },
        text: 'Used to match and rank suitable candidates for this role.' }),
      el('div.form-grid', {},
        el('div.full', {}, field('Required technical skills', input('required_skills', { value: d.required_skills || '', placeholder: 'JavaScript, React, SQL, Git' }), 'Comma separated core skills.')),
        field('Preferred / bonus skills', input('preferred_skills', { value: d.preferred_skills || '', placeholder: 'TypeScript, Docker, Node.js' })),
        field('Domain / project focus', input('experience_domain', { value: d.experience_domain || '', placeholder: 'Web Application, Data Science, Cybersecurity' })),
        field('Required qualifications', input('required_qualifications', { value: d.required_qualifications || '', placeholder: 'B.Sc, BCA, MCA or Any Graduate' })),
        field('Preferred certifications', input('required_certifications', { value: d.required_certifications || '', placeholder: 'AWS Cloud Practitioner, CCNA' })),
        field('Minimum projects required', input('min_projects', { type: 'number', min: '0', value: d.min_projects || 0 })),
        field('Other eligibility notes', input('other_eligibility', { value: d.other_eligibility || '', placeholder: 'Willing to relocate / Good communication' }))
      ),

      el('div.fieldset-title', { text: 'Eligibility criteria' }),
      el('p.small.muted', { style: { marginTop: '-6px' },
        text: 'Students see these as a checklist against their own record, and the portal blocks applications that do not clear it.' }),
      el('div.form-grid', {},
        field('Minimum CGPA', input('min_cgpa', { type: 'number', step: '0.01', min: '0', max: '10', value: d.min_cgpa || 0 })),
        field('Maximum active backlogs', input('max_backlogs', { type: 'number', min: '0', value: d.max_backlogs ?? 0 })),
        field('Minimum Class 10 (%)', input('min_tenth', { type: 'number', step: '0.1', min: '0', max: '100', value: d.min_tenth || 0 })),
        field('Minimum Class 12 (%)', input('min_twelfth', { type: 'number', step: '0.1', min: '0', max: '100', value: d.min_twelfth || 0 }))
      ),
      field('Eligible departments', checkGrid('departments', state.meta.departments, csv(d.allowed_departments)),
        'Leave everything unticked to open the drive to all departments.'),
      field('Eligible batches', checkGrid('batches', state.meta.batches, csv(d.allowed_batches))),

      el('div.fieldset-title', { text: 'Process and dates' }),
      field('Selection rounds', roundsBox, 'Comma separated, in order. Candidates see this as a progress rail.'),
      el('div.form-grid', {},
        field('Applications close on', input('apply_deadline', { type: 'date', value: d.apply_deadline || '' })),
        field('Drive date', input('drive_date', { type: 'date', value: d.drive_date || '' }))
      ),

      el('div.row', { style: { marginTop: '18px' } },
        el('button.btn.btn-primary', { text: editing ? 'Save changes' : 'Submit for approval', onclick: () => submit(false) }),
        !editing ? el('button.btn', { text: 'Save as draft', onclick: () => submit(true) }) : null,
        el('a.btn.btn-ghost', { href: '#/', text: 'Cancel' })
      )
    )
  );

  // The pay fields not on show are part of the draft too.
  const named = () => [...new Set([form, ctcFields, stipendField].flatMap(part => [...part.querySelectorAll('[name]')]))];
  const draft = guardDraft({
    key: `drive.${state.user.id}.${editing ? d.id : 'new'}`,
    form,
    read: () => ({
      ...Object.fromEntries(named().map(n => [n.name, n.value])),
      departments: readChecks(form, 'departments'),
      batches: readChecks(form, 'batches')
    }),
    write: (values) => {
      named().forEach(n => { if (n.name in values) n.value = values[n.name]; });
      renderPay();
      for (const name of ['departments', 'batches']) {
        if (values[name]) form.querySelectorAll(`[data-checks="${name}"] input`).forEach(c => { c.checked = values[name].includes(c.value); });
      }
    }
  });

  return el('div.page', {},
    el('div.page-head', {},
      el('h1', { text: editing ? d.title : 'Post a placement drive' }),
      el('p.muted', {
        text: editing
          ? 'Editing a live drive sends it back to the placement cell for re-approval.'
          : 'The placement cell reviews every drive before students can see it.'
      })
    ),
    draft.banner,
    form
  );
}

/* ==========================================================================
   Recruiter drive detail
   ========================================================================== */
export async function recruiterDriveDetail({ params }) {
  const { drive: d, funnel } = await api.get(`/drives/${params.id}`);
  const counts = Object.fromEntries((funnel || []).map(f => [f.status, f.c]));
  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  const actions = el('div.row.wrap', {},
    el('a.btn.btn-primary', { href: `#/recruiter/drives/${d.id}/applicants`, text: `Review candidates (${total})` }),
    total ? el('a.btn', { href: `#/recruiter/drives/${d.id}/slots` }, icon('calendar'), 'Interview times') : null,
    el('a.btn', { href: `#/recruiter/drives/${d.id}/matches`, text: '✨ Suitable candidates' }),

    ['draft', 'rejected', 'pending', 'open'].includes(d.status)
      ? el('a.btn', { href: `#/recruiter/drives/${d.id}/edit`, text: 'Edit drive' }) : null,
    d.status === 'draft' || d.status === 'rejected'
      ? el('button.btn.btn-primary', {
        text: 'Submit for approval',
        onclick: async () => {
          try { const r = await api.post(`/drives/${d.id}/submit`, {}); toast(r.message); navigate('/'); }
          catch (e) { toast(e.message, 'error'); }
        }
      }) : null,
    d.status === 'open'
      ? el('button.btn.btn-danger', {
        text: 'Close applications',
        onclick: () => confirmAction({
          title: 'Close applications?',
          message: 'Students will no longer be able to apply. Candidates already in the pipeline are unaffected.',
          confirmLabel: 'Close applications', variant: 'danger',
          onConfirm: async () => {
            try { await api.post(`/drives/${d.id}/close`, {}); toast('Applications closed.'); navigate(`/recruiter/drives/${d.id}`); }
            catch (e) { toast(e.message, 'error'); }
          }
        })
      }) : null
  );

  const funnelRows = ['applied', 'shortlisted', 'in_process', 'offered', 'hired', 'rejected', 'withdrawn']
    .filter(s => counts[s])
    .map(s => el('div.bar-row', {},
      el('span', {}, statusBadge(s)),
      el('div.bar-track', {}, el('div.bar-fill', { style: { width: `${total ? (counts[s] / total) * 100 : 0}%` } })),
      el('span.mono.right', { text: String(counts[s]) })
    ));

  return el('div.page', {},
    state.user?.role === 'admin'
      ? el('a.small.muted', { href: '#/drives', text: '← Back to all drives' })
      : el('a.small.muted', { href: '#/', text: '← Back to my drives' }),
    el('div.page-head.row-top', { style: { marginTop: '14px', gap: '16px' } },
      companyLogo(d.company_name, d.company_logo, 'div.logo-chip.logo-chip-lg'),
      el('div', { style: { minWidth: 0 } },
        el('div.row.wrap', {}, el('h1', { text: d.title }), statusBadge(d.status)),
        el('p.muted', { text: `${d.company_name} · ${d.location || 'Location not stated'} · ${ctcRange(d)}` })
      )
    ),
    d.status === 'rejected' && d.reject_reason
      ? el('div.notice.notice-error', { style: { marginBottom: '16px' }, text: `Sent back: ${d.reject_reason}` }) : null,
    actions,
    el('div.grid.grid-side', { style: { marginTop: '20px' } },
      el('div.stack', {},
        el('div.card', {},
          el('h3', { style: { marginBottom: '14px' }, text: 'Candidate funnel' }),
          total ? el('div.bars', {}, funnelRows) : el('p.small.muted', { style: { margin: 0 }, text: 'No applications yet.' })
        ),
        d.description ? el('div.card', {},
          el('h3', { style: { marginBottom: '8px' }, text: 'About the role' }),
          el('p.muted', { style: { whiteSpace: 'pre-wrap', margin: 0 }, text: d.description })
        ) : null
      ),
      el('div.card', {},
        el('h3', { style: { marginBottom: '12px' }, text: 'Criteria as posted' }),
        criteriaList(d),
        el('hr.divider', { style: { margin: '14px 0' } }),
        el('div.stack-sm', {},
          el('div.row.between', {}, el('span.small.muted', { text: 'Applications close' }), el('span.small', { text: date(d.apply_deadline) })),
          el('div.row.between', {}, el('span.small.muted', { text: 'Drive date' }), el('span.small', { text: date(d.drive_date) })),
          el('div.row.between', {}, el('span.small.muted', { text: 'Rounds' }), el('span.small.right', { text: d.rounds ? d.rounds.split(/\s*,\s*/).join(', ') : '—' }))
        )
      )
    )
  );
}

/* ==========================================================================
   Applicant tracking board
   ========================================================================== */
/* The dashboard counts shortlisted candidates together with those already in
   rounds, so the combined list offers the same pair as one filter. */
const IN_ROUNDS = 'shortlisted,in_process';

/** Candidates for one drive, or for all of the recruiter's drives when no id is given. */
export async function applicantBoard({ params, query }) {
  const everyDrive = !params.id;
  let older = null;      // every candidate at once, from a server without /applications/candidates

  const stages = () => (statusFilter.value ? statusFilter.value.split(',') : []);

  /** The page of candidates asked for. */
  async function fetchCandidates(path) {
    if (older === null) {
      try { return await api.get(path, { background: true }); }
      catch (e) { if (e.status !== 404 || e.payload?.error !== 'Application not found.') throw e; }
    }
    const lists = everyDrive
      ? await Promise.all((await api.get('/drives')).drives.filter(d => d.applicant_count !== 0).map(d => api.get(`/drives/${d.id}/applications`)))
      : [await api.get(`/drives/${params.id}/applications`)];
    older = lists.flatMap(({ drive, applications, rounds }) => applications.map(a => ({ ...a, drive, rounds })))
      .sort((a, b) => String(b.applied_at).localeCompare(String(a.applied_at)));
    const q = search.value.trim().toLowerCase();
    const applications = older.filter(a => (!stages().length || stages().includes(a.status))
      && (!q || [a.name, a.roll_no, a.skills].some(v => String(v || '').toLowerCase().includes(q))));
    return { applications, rounds: lists[0]?.rounds || [], people: new Set(applications.map(a => a.student_id)).size };
  }

  const wrap = el('div');
  const selected = new Set();

  const search = input('q', { type: 'search', placeholder: 'Search name, roll number or skill…', 'aria-label': 'Search candidates' });
  const statusFilter = select('status', [
    ['', 'All stages'], ['applied', 'Applied'],
    ...(everyDrive ? [[IN_ROUNDS, 'Shortlisted and in rounds']] : []),
    ['shortlisted', 'Shortlisted'], ['in_process', 'In process'], ['offered', 'Offer released'], ['hired', 'Hired'],
    ['rejected', 'Not selected'], ['withdrawn', 'Withdrawn']
  ], query?.status || '', { 'aria-label': 'Stage' });

  const bulkBar = el('div.card.card-tight.hidden', { style: { marginBottom: '14px', borderColor: 'var(--tint-line)', background: 'var(--tint)', position: 'sticky', top: '70px', zIndex: '10' } });

  let shown = [];        // the applications on this page of the list

  function renderBulkBar(rounds) {
    bulkBar.classList.toggle('hidden', selected.size === 0);
    if (!selected.size) return;
    bulkBar.replaceChildren(el('div.row.wrap.between', {},
      el('strong.small', { role: 'status', text: `${selected.size} selected${unseen() ? `, ${unseen()} not on this page` : ''}` }),
      el('div.row.wrap', {},
        ['shortlisted', 'in_process', 'offered', 'hired', 'rejected'].map(s =>
          el('button.btn.btn-sm', {
            text: { shortlisted: 'Shortlist', in_process: 'Move to in process', offered: 'Release offer', hired: 'Mark hired', rejected: 'Not selected' }[s],
            class: s === 'rejected' ? 'btn btn-sm btn-danger' : s === 'hired' ? 'btn btn-sm btn-primary' : 'btn btn-sm',
            onclick: () => bulkMove(s)
          })),
        el('button.btn.btn-sm.btn-ghost', { text: 'Clear', onclick: () => { selected.clear(); refresh(); } })
      )
    ));
  }

  const unseen = () => [...selected].filter(id => !shown.some(a => a.id === id)).length;

  async function bulkMove(status) {
    const note = textarea('note', { placeholder: 'Optional message sent to each candidate.' });
    modal({
      title: `Move ${selected.size} ${selected.size === 1 ? 'candidate' : 'candidates'}`,
      body: el('div', {},
        el('p.small.muted', { text: 'Each candidate gets a notification with this update.' }),
        unseen() ? el('div.notice.notice-warn', { style: { marginBottom: '12px' }, text: `${unseen()} of them ${unseen() === 1 ? 'is' : 'are'} not on the page you are looking at. Cancel and select Clear to start again.` }) : null,
        field('Note (optional)', note)
      ),
      actions: [
        { label: 'Cancel' },
        {
          label: 'Confirm', variant: 'primary',
          onClick: async () => {
            try {
              const r = await api.patch('/applications/bulk/status', {
                ids: [...selected], status, note: note.value.trim() || null
              });
              toast(r.message);
              selected.clear();
              refresh();
            } catch (e) { toast(e.message, 'error'); return false; }
          }
        }
      ]
    });
  }

  function candidateModal(a, rounds) {
    const body = el('div', {},
      el('div.row.wrap', { style: { marginBottom: '12px' } },
        avatar(a.student_id, a.name, 'div.avatar.avatar-lg'),
        el('div', {},
          el('strong', { text: a.name }),
          el('div.small.muted', { text: `${a.roll_no || '—'} · ${a.department || '—'} · Batch ${a.batch_year || '—'}` })
        )
      ),
      el('div.grid.grid-3', { style: { marginBottom: '14px', gap: '10px' } },
        miniStat('CGPA', Number(a.cgpa || 0).toFixed(2)),
        miniStat('Backlogs', String(a.backlogs_active ?? 0)),
        miniStat('Class 12', a.twelfth_pct ? `${a.twelfth_pct}%` : '—')
      ),
      a.skills ? el('div', { style: { marginBottom: '12px' } },
        el('div.eyebrow', { text: 'Skills' }),
        el('div.row.wrap', { style: { marginTop: '5px' } },
          a.skills.split(',').map(s => el('span.badge', { text: s.trim() })))
      ) : null,
      a.cover_note ? el('div', { style: { marginBottom: '12px' } },
        el('div.eyebrow', { text: 'Their note' }),
        el('p.small.muted', { style: { margin: '4px 0 0', whiteSpace: 'pre-wrap' }, text: a.cover_note })
      ) : null,
      el('div.row.wrap', {},
        el('a.small', { href: `mailto:${a.email}`, text: a.email }),
        a.phone ? el('span.small.muted', { text: a.phone }) : null,
        a.github ? el('a.small', { href: a.github, target: '_blank', rel: 'noopener', text: 'GitHub ↗' }) : null,
        a.linkedin ? el('a.small', { href: a.linkedin, target: '_blank', rel: 'noopener', text: 'LinkedIn ↗' }) : null
      ),
      a.has_resume ? el('button.btn.btn-sm', {
        style: { marginTop: '12px' },
        text: 'Download resume',
        onclick: () => api.download(`/students/${a.student_id}/resume`, a.resume_name).catch(e => toast(e.message, 'error'))
      }) : el('p.small.muted', { style: { marginTop: '12px' }, text: 'No resume on file.' })
    );

    modal({
      title: 'Candidate',
      body,
      actions: [
        { label: 'Close' },
        { label: 'Schedule a round', onClick: () => { scheduleModal(a, rounds); return false; }, keepOpen: false },
        ...(['offered', 'hired'].includes(a.status) ? [{ label: 'Offer letter', onClick: () => { offerLetterModal(a, refresh); } }] : []),
        { label: 'Change stage', variant: 'primary', onClick: () => { stageModal(a, rounds); return false; } }
      ]
    });
  }

  function stageModal(a, rounds) {
    const st = select('status', [
      ['shortlisted', 'Shortlisted'], ['in_process', 'In process'], ['offered', 'Offer released'],
      ['hired', 'Hired'], ['rejected', 'Not selected']
    ], a.status === 'applied' ? 'shortlisted' : a.status);
    const rd = select('round', ['', ...rounds], a.current_round || '');
    const ctc = input('offer_ctc', { type: 'number', step: '0.1', min: '0', placeholder: 'e.g. 4.5' });
    const note = textarea('note', { placeholder: 'Shown to the candidate in their notification.' });

    modal({
      title: `Update ${a.name}`,
      body: el('div', {},
        field('New stage', st),
        field('Current round', rd),
        field('Offered CTC (LPA)', ctc, 'Only needed when releasing an offer or marking a hire.'),
        field('Note', note)
      ),
      actions: [
        { label: 'Cancel' },
        {
          label: 'Save', variant: 'primary',
          onClick: async () => {
            try {
              const r = await api.patch(`/applications/${a.id}/status`, {
                status: st.value,
                round: rd.value || null,
                offer_ctc: ctc.value ? Number(ctc.value) : null,
                note: note.value.trim() || null
              });
              toast(r.message);
              refresh();
            } catch (e) { toast(e.message, 'error'); return false; }
          }
        }
      ]
    });
  }

  function scheduleModal(a, rounds) {
    const rd = select('round_name', rounds.length ? rounds : ['Interview'], a.current_round || rounds[0]);
    const when = input('scheduled_at', { type: 'datetime-local' });
    const mode = select('mode', [['campus', 'On campus'], ['online', 'Online'], ['office', 'At our office']], 'campus');
    const venue = input('venue', { placeholder: 'Seminar Hall / meeting link' });

    modal({
      title: `Schedule a round for ${a.name}`,
      body: el('div', {},
        field('Round', rd),
        field('Date and time', when),
        field('Mode', mode),
        field('Venue or link', venue)
      ),
      actions: [
        { label: 'Cancel' },
        {
          label: 'Schedule', variant: 'primary',
          onClick: async () => {
            if (!when.value) { toast('Pick a date and time.', 'error'); return false; }
            try {
              const r = await api.post(`/applications/${a.id}/interview`, {
                round_name: rd.value, scheduled_at: when.value, mode: mode.value, venue: venue.value.trim() || null
              });
              toast(r.message);
              refresh();
            } catch (e) { toast(e.message, 'error'); return false; }
          }
        }
      ]
    });
  }

  const pages = pagedList(wrap, {
    waiting: 'Loading candidates…',
    address: () => {
      const p = new URLSearchParams();
      if (!everyDrive) p.set('drive', params.id);
      if (search.value.trim()) p.set('q', search.value.trim());
      if (statusFilter.value) p.set('status', statusFilter.value);
      return `/applications/candidates?${p}`;
    },
    fetch: fetchCandidates,
    rows: 'applications',
    sorts: { Candidate: 'candidate', Drive: 'drive', Department: 'department', CGPA: 'cgpa', Backlogs: 'backlogs', Stage: 'stage', Status: 'status', Applied: 'applied' },
    after: (res) => { shown = res.applications; renderBulkBar(res.rounds); },
    empty: () => emptyState('👥', 'No candidates here',
      statusFilter.value || search.value.trim() ? 'No one matches these filters right now.' : 'Applications will appear as students apply.'),
    draw: (applications, res, table) => {
      const { rounds } = res;
      const selectAll = el('input', {
        type: 'checkbox', 'aria-label': 'Select every candidate on this page',
        checked: applications.every(a => selected.has(a.id)),
        onchange: (e) => {
          applications.forEach(a => e.target.checked ? selected.add(a.id) : selected.delete(a.id));
          wrap.querySelectorAll('tbody input[type=checkbox]').forEach(cb => { cb.checked = e.target.checked; });
          renderBulkBar(rounds);
        }
      });

      const all = res.paging?.total ?? applications.length;
      const tally = everyDrive ? el('p.small.muted', {
        text: `${all} application${all === 1 ? '' : 's'} from ${res.people} student${res.people === 1 ? '' : 's'}`
      }) : null;

      return [tally, el('div.table-wrap', {}, el('table', table,
        el('thead', {}, el('tr', {},
          el('th', { style: { width: '44px' }, title: 'Select every candidate on this page' }, selectAll),
          ...['Candidate', ...(everyDrive ? ['Drive'] : []), 'Department', 'CGPA', 'Backlogs', 'Stage', 'Status', 'Applied', ''].map(h => el('th', { text: h }))
        )),
        el('tbody', {}, applications.map(a => el('tr', {},
          el('td', {}, el('input', {
            type: 'checkbox', 'aria-label': `Select ${a.name}${a.drive ? `, ${a.drive.title}` : ''}`,
            checked: selected.has(a.id),
            onchange: (e) => { e.target.checked ? selected.add(a.id) : selected.delete(a.id); renderBulkBar(rounds); }
          })),
          el('td', {}, person(a.student_id, a.name,
            el('div.name', { text: a.name }),
            el('div.tiny.muted', { text: a.roll_no || '—' }))),
          everyDrive ? el('td.small', {}, el('a', { href: `#/recruiter/drives/${a.drive.id}/applicants`, text: a.drive.title })) : null,
          el('td', { class: 'small', text: a.department || '—' }),
          el('td', { class: 'mono small', text: Number(a.cgpa || 0).toFixed(2) }),
          el('td', { class: 'mono small', text: String(a.backlogs_active ?? 0) }),
          el('td', { class: 'small muted', text: a.current_round || '—' }),
          el('td', {}, statusBadge(a.status),
            a.status === 'offered' || a.offer_letter
              ? el('div.tiny.muted', { text: { sent: 'Letter sent', draft: 'Letter in draft' }[a.offer_letter] || 'No letter yet' }) : null),
          el('td', { class: 'small muted nowrap', text: relative(a.applied_at) }),
          el('td', { class: 'right nowrap' },
            el('button.btn.btn-sm', { text: 'Open', onclick: () => candidateModal(a, a.rounds || rounds) }))
        )))
      ))];
    }
  });
  const load = () => pages.load();
  const refresh = () => pages.refresh();

  let timer;
  search.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(load, 280); });
  statusFilter.addEventListener('change', load);
  load();

  return el('div.page', {},
    everyDrive
      ? el('a.small.muted', { href: '#/', text: '← Back to dashboard' })
      : el('a.small.muted', { href: `#/recruiter/drives/${params.id}`, text: '← Back to drive' }),
    el('div.page-head.row.between.wrap', { style: { marginTop: '14px', gap: '14px' } },
      el('div', { style: { minWidth: 0, flex: '1 1 260px' } },
        el('h1', { text: 'Candidates' }),
        el('p.muted', { text: 'Select several to move them together, or open one to schedule a round.' })),
      everyDrive ? null : el('a.btn', { href: `#/recruiter/drives/${params.id}/slots` }, icon('calendar'), 'Interview times')
    ),
    el('div.filters', { style: { marginBottom: '14px' } }, search, statusFilter),
    bulkBar,
    wrap
  );
}

function miniStat(k, v) {
  return el('div', { style: { background: 'var(--line-soft)', borderRadius: 'var(--r)', padding: '9px 11px' } },
    el('div.eyebrow', { text: k }),
    el('div.mono', { style: { fontWeight: '600', fontSize: '1.05rem' }, text: v })
  );
}

/* ==========================================================================
   Company profile
   ========================================================================== */
export async function companyProfile() {
  const { company: c } = await api.get('/company/me');
  // The details below stay editable even if the image cards cannot load.
  const images = await companyMedia().catch(() => el('div.notice.notice-warn', {
    text: 'The logo and cover image could not load. If the portal was just updated, restart the server and refresh this page.'
  }));
  const form = el('div.card', {},
    el('div.fieldset-title', { text: 'Company' }),
    el('div.form-grid', {},
      field('Company name', input('name', { value: c?.name || '' })),
      field('Industry', input('industry', { value: c?.industry || '', placeholder: 'IT Services, Finance, Analytics…' })),
      field('Website', input('website', { type: 'url', value: c?.website || '' })),
      field('Head office', input('hq', { value: c?.hq || '', placeholder: 'Kochi, Kerala' })),
      field('Contact person', input('contact_person', { value: c?.contact_person || '' })),
      el('div.full', {}, field('About the company', textarea('about', { value: c?.about || '', placeholder: 'A short paragraph students will read on every drive you post.' })))
    ),
    el('button.btn.btn-primary', {
      text: 'Save company profile',
      onclick: async function () {
        try {
          const res = await api.put('/company/me', readForm(form));
          toast(res.message);
        } catch (e) { toast(e.message, 'error'); }
      }
    })
  );

  return el('div.page', {},
    el('div.page-head', {},
      el('h1', { text: 'Company profile' }),
      el('p.muted', { text: 'Students see this on every drive you post.' })
    ),
    c && !c.verified ? el('div.notice.notice-warn', { style: { marginBottom: '16px' },
      text: 'Awaiting verification by the placement cell.' }) : null,
    images,
    form
  );
}
