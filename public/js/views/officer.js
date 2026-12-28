import { openReports, mayReport } from './placement_reports.js';
import { api } from '../api.js';
import {
  el, field, input, select, textarea, toast, modal, confirmAction, confirmButton, stat, emptyState, date, dateTime, relative,
  loading, icon, pageHead, sectionHead, sectionTitle, linkRow, facts, words
} from '../ui.js';
import { navigate } from '../router.js';
import { state, is, canOpen } from '../store.js';
import { avatar, person } from '../photo.js';
import { ticketStatusBadge, ticketPriorityBadge } from './helpdesk.js';
import { kpi, chartCard, barChart, donutChart } from '../charts.js';
import { loadInsights, departmentCard, successCard, timeline } from './insights.js';
import { academyStaffCard } from './academy_common.js';
import { pagedList } from '../components/paged_list.js';

const CONTENT_TYPES = [
  ['article', 'Career guidance article'],
  ['instructions', 'Career development instructions'],
  ['interview_guide', 'Interview preparation guide'],
  ['technical', 'Technical learning resource'],
  ['communication', 'Communication skills material'],
  ['aptitude', 'Aptitude preparation resource'],
  ['gd_tips', 'Group discussion tips'],
  ['job_application', 'Job application guidance'],
  ['professional_dev', 'Professional development material'],
  ['announcement', 'Career announcement']
];

const GUIDE_TYPES = [
  ['hr', 'HR interview question'],
  ['technical', 'Technical interview question'],
  ['faq', 'Frequently asked question'],
  ['tips', 'Interview tips'],
  ['mock_guide', 'Mock interview guide'],
  ['common_mistakes', 'Common interview mistakes']
];

/* ==========================================================================
   Officer Dashboard
   ========================================================================== */
export async function officerDashboardView() {
  const [d, hdRes, ins, academy] = await Promise.all([
    api.get('/officer/dashboard'),
    canOpen('#/helpdesk-manage') ? api.get('/helpdesk/manage/tickets?page=1&page_size=10').catch(() => null) : null,
    loadInsights('placement'),
    canOpen('#/cms/academy') ? api.get('/academy/manage/overview').catch(() => null) : null
  ]);

  const perf = d.performance_stats;
  const code = d.coding_stats || {};
  const proj = d.project_stats || {};
  const hd = hdRes?.stats || {};
  const waiting = [
    proj.pending && canOpen('#/cms/projects') ? `${proj.pending} project${proj.pending === 1 ? '' : 's'} to verify` : null,
    hd.unresolved ? `${hd.unresolved} unresolved ticket${hd.unresolved === 1 ? '' : 's'}` : null
  ].filter(Boolean);

  return el('div.page', {},
    pageHead({
      face: is.officer() ? avatar(state.user.id, state.user.name, 'div.avatar.avatar-lg') : null,
      title: `Welcome back, ${state.user.name.replace(/^(Dr|Mr|Mrs|Ms|Prof)\.?\s+/i, '').split(' ')[0]}`,
      lede: 'Career guidance, assessments, coding and student projects at a glance.',
      hero: true,
      actions: [
        canOpen('#/cms/career?tab=resources&new=1') ? el('a.btn', { href: '#/cms/career?tab=resources&new=1', text: '+ Career resource' }) : null,
        ins?.conversion && mayReport() ? el('button.btn', { type: 'button', text: 'Placement reports', onclick: () => openReports(ins.options) }) : null,
        canOpen('#/cms/assessments?new=1') ? el('a.btn.btn-primary', { href: '#/cms/assessments?new=1', text: '+ New assessment' }) : null
      ]
    }),

    waiting.length ? el('div.task', { style: { marginBottom: '18px' } },
      el('span.link-ico', {}, icon('clock')),
      el('div.task-body', {},
        el('b', { text: waiting.join(' and ') }),
        el('div.small.muted', { text: 'Students are waiting to hear back from you.' })
      ),
      proj.pending && canOpen('#/cms/projects') ? el('a.btn.btn-sm', { href: '#/cms/projects', text: 'Verify projects' }) : null,
      hd.unresolved ? el('a.btn.btn-sm', { href: '#/helpdesk-manage', text: 'Open help desk' }) : null
    ) : null,

    el('div.kpis.six', {},
      kpi({ glyph: 'cap', label: 'Students', value: d.total_students, detail: 'Active accounts', href: '#/recruiter/talent' }),
      kpi({ glyph: 'book', label: 'Learning material', value: d.total_published_learning_materials, detail: 'Published to students', tone: 'violet', href: canOpen('#/cms/career') ? '#/cms/career' : undefined, show: 'Learning material' }),
      kpi({ glyph: 'clipboard', label: 'Active assessments', value: d.total_active_assessments, detail: `${d.total_assessments} tests in total`, href: canOpen('#/cms/assessments') ? '#/cms/assessments' : undefined, show: 'Assessment results by category' }),
      kpi({ glyph: 'gauge', label: 'Average score', value: `${perf.average_percentage}%`, detail: `Highest ${perf.highest_percentage}%`, tone: 'amber', bar: perf.average_percentage, href: canOpen('#/cms/reports') ? '#/cms/reports' : undefined, show: 'Assessment results by category' }),
      kpi({ glyph: 'check-circle', label: 'Pass rate', value: `${perf.pass_rate}%`, detail: `${perf.evaluated} evaluated attempt${perf.evaluated === 1 ? '' : 's'}`, tone: 'green', bar: perf.pass_rate, href: canOpen('#/cms/reports') ? '#/cms/reports' : undefined, show: 'Assessment results by category' }),
      kpi({ glyph: 'rocket', label: 'Projects to verify', value: proj.pending || 0, detail: `${proj.approved || 0} approved`, tone: 'teal', href: canOpen('#/cms/projects') ? '#/cms/projects' : undefined, show: 'Coding and projects' })
    ),

    el('div.dash', { style: { marginBottom: '16px' } },
      ins ? departmentCard(ins, { span: 7, limit: 8 }) : null,
      ins ? successCard(ins, 5) : null,
      chartCard({
        title: 'Assessment results by category', hint: 'Average score in each test category', span: 7,
        empty: d.category_performance.length ? null : { icon: 'clipboard', title: 'No results yet', text: 'Scores appear here after students submit assessments.' },
        chart: d.category_performance.length ? barChart(d.category_performance.map(c => ({
          label: c.category, values: [c.avg_percentage], of: 100, ofLabel: 'full marks', note: `${c.attempts} attempt${c.attempts === 1 ? '' : 's'}, ${c.pass_rate}% passed`
        })), { series: [{ label: 'average score', color: 'var(--series-1)' }], format: (v) => `${v}%`, describe: 'Average score by category' }) : null,
        table: { head: ['Category', 'Attempts', 'Average', 'Pass rate'], rows: d.category_performance.map(c => [c.category, c.attempts, `${c.avg_percentage}%`, `${c.pass_rate}%`]) }
      }),
      chartCard({
        title: 'Learning material', hint: 'What students can open in career guidance', span: 5,
        empty: d.total_published_learning_materials ? null : { icon: 'book', title: 'Nothing published', text: 'Add a resource, link, guide or roadmap to get started.' },
        chart: d.total_published_learning_materials ? donutChart([
          { label: 'Resources', value: d.breakdown.published_resources, color: 'var(--series-1)' },
          { label: 'Learning links', value: d.breakdown.published_links, color: 'var(--series-2)' },
          { label: 'Interview guides', value: d.breakdown.published_guides, color: 'var(--series-3)' },
          { label: 'Career roadmaps', value: d.breakdown.published_roadmaps, color: 'var(--series-4)' }
        ], { center: { value: d.total_published_learning_materials, label: 'published' }, unit: 'items', describe: 'Published learning material' }) : null,
        table: { head: ['Type', 'Published'], rows: [['Resources', d.breakdown.published_resources], ['Learning links', d.breakdown.published_links], ['Interview guides', d.breakdown.published_guides], ['Career roadmaps', d.breakdown.published_roadmaps]] }
      })
    ),

    el('div.grid.grid-3', {},
      el('div.card', {},
        sectionHead('Career guidance', { level: 'h3', action: canOpen('#/cms/career') ? el('a', { href: '#/cms/career', text: 'Manage' }) : null }),
        facts([
          ['Career resources', d.total_career_resources],
          ['Published resources', d.breakdown.published_resources],
          ['All published materials', d.total_published_learning_materials]
        ])
      ),
      el('div.card', {},
        sectionHead('Assessments', { level: 'h3', action: canOpen('#/cms/assessments') ? el('a', { href: '#/cms/assessments', text: 'Manage' }) : null }),
        facts([
          ['Questions in the bank', d.total_assessment_questions],
          ['Student attempts', d.total_student_attempts],
          ['Evaluated attempts', perf.evaluated]
        ])
      ),
      el('div.card', {},
        sectionHead('Coding and projects', { level: 'h3', action: canOpen('#/cms/coding') ? el('a', { href: '#/cms/coding', text: 'Manage' }) : null }),
        facts([
          ['Coding questions', code.questions || 0, `${code.competitions || 0} competition${code.competitions === 1 ? '' : 's'}`],
          ['Code submissions', code.submissions || 0, `${code.accepted || 0} accepted`],
          ['Student projects', proj.total || 0, `${proj.approved || 0} approved, ${proj.pending || 0} waiting`]
        ])
      )
    ),

    academy ? el('div.dash', { style: { marginTop: '16px' } }, academyStaffCard(academy)) : null,

    el('section.section', {},
      sectionTitle('Student progress', 'Results from the online assessments.',
        canOpen('#/cms/reports') ? el('a', { href: '#/cms/reports', text: 'Assessment reports →' }) : null),
      el('div.dash', {},
        el('div.card.span-7', {},
          sectionHead('Recent attempts', { level: 'h3', hint: 'Latest submitted assessments' }),
          d.recent_attempts.length
          ? el('div.table-wrap', { style: { border: 0 } }, el('table', {},
            el('thead', {}, el('tr', {}, ['Student', 'Roll number', 'Assessment', 'Score', 'Result', 'When'].map(h => el('th', { text: h })))),
            el('tbody', {}, d.recent_attempts.map(r => el('tr', {},
              el('td', {}, person(r.student_id, r.student_name, el('span.name', { text: r.student_name }))),
              el('td.mono.small', { text: r.roll_no || '—' }),
              el('td.small', { text: r.assessment_title }),
              el('td.mono.small', { text: `${r.obtained_marks}/${r.total_marks} (${r.percentage}%)` }),
              el('td', {}, r.passed ? el('span.badge.badge-green', { text: 'Pass' }) : el('span.badge.badge-clay', { text: 'Fail' })),
              el('td.small.muted.nowrap', { text: relative(r.evaluated_at) })
            )))
          ))
          : el('p.small.muted', { text: 'No student attempts yet.' })
        ),
        el('div.card.span-5', {},
          sectionHead('Recent activity', { level: 'h3', hint: 'Changes made by officers and the placement cell' }),
          d.recent_activities.length
            ? timeline(d.recent_activities.slice(0, 6).map(act => ({ glyph: 'activity', title: act.summary, sub: act.actor_name || 'System', at: act.created_at })))
            : el('p.small.muted', { text: 'No recorded activity yet.' })
        )
      )
    ),

    el('section.section', {},
      sectionTitle('Create and manage', 'Add new material or open an area you look after.'),
      el('div.grid.grid-2', { style: { alignItems: 'start' } },
        el('div.card', {},
          sectionHead('Create', { level: 'h3' }),
          el('div.link-list', {},
            canOpen('#/cms/career?tab=resources&new=1') ? linkRow({ href: '#/cms/career?tab=resources&new=1', glyph: 'file', title: 'Career resource or PDF' }) : null,
            canOpen('#/cms/career?tab=links&new=1') ? linkRow({ href: '#/cms/career?tab=links&new=1', glyph: 'link', title: 'External learning link' }) : null,
            canOpen('#/cms/career?tab=interviews&new=1') ? linkRow({ href: '#/cms/career?tab=interviews&new=1', glyph: 'chat', title: 'Interview guide' }) : null,
            canOpen('#/cms/career?tab=roadmaps&new=1') ? linkRow({ href: '#/cms/career?tab=roadmaps&new=1', glyph: 'map', title: 'Career roadmap' }) : null,
            canOpen('#/cms/career?tab=announcements') ? linkRow({ href: '#/cms/career?tab=announcements', glyph: 'megaphone', title: 'Career announcement' }) : null,
            canOpen('#/cms/assessments?new=1') ? linkRow({ href: '#/cms/assessments?new=1', glyph: 'clipboard', title: 'Online assessment' }) : null,
            canOpen('#/cms/questions?new=1') ? linkRow({ href: '#/cms/questions?new=1', glyph: 'help', title: 'Question for the bank' }) : null
          )
        ),
        el('div.card', {},
          sectionHead('Manage', { level: 'h3' }),
          el('div.link-list', {},
            canOpen('#/cms/coding') ? linkRow({ href: '#/cms/coding', glyph: 'code', title: 'Coding challenges and contests' }) : null,
            canOpen('#/cms/projects') ? linkRow({ href: '#/cms/projects', glyph: 'rocket', title: 'Project verification', value: `${proj.pending || 0} waiting` }) : null,
            canOpen('#/cms/visibility') ? linkRow({ href: '#/cms/visibility', glyph: 'lock', title: 'Recruiter visibility' }) : null,
            canOpen('#/cms/mock-interviews') ? linkRow({ href: '#/cms/mock-interviews', glyph: 'mic', title: 'AI mock interviews' }) : null,
            canOpen('#/admin/recommendations') ? linkRow({ href: '#/admin/recommendations', glyph: 'sparkle', title: 'Job recommendations' }) : null,
            hdRes ? linkRow({ href: '#/helpdesk-manage', glyph: 'headset', title: 'Help desk', value: `${hd.unresolved || 0} open` }) : null,
            canOpen('#/cms/reports') ? linkRow({ href: '#/cms/reports', glyph: 'chart', title: 'Assessment reports' }) : null
          )
        )
      )
    ),

    hdRes ? el('section.section', {},
      sectionTitle('AI help desk', 'Student questions and complaints.',
        el('div.row.wrap', { style: { gap: '8px' } },
          el('button.btn.btn-sm', {
            text: 'Export CSV',
            onclick: () => api.download('/helpdesk/manage/report.csv').catch(e => toast(e.message, 'error'))
          }),
          canOpen('#/helpdesk-manage') ? el('a.btn.btn-sm.btn-primary', { href: '#/helpdesk-manage', text: 'Open help desk' }) : null
        )),
      el('div.stat-strip', { style: { marginBottom: '12px' } },
        stat('Unresolved', String(hd.unresolved || 0)),
        stat('Urgent or high, open', String(hd.urgent_open || 0), null, hd.urgent_open ? 'clay' : null),
        stat('Resolved and closed', String(hd.resolved_total || 0))
      ),
      el('div.card', {},
        (hdRes.tickets || []).length
          ? el('div.link-list', {}, hdRes.tickets.slice(0, 4).map(t => linkRow({
            href: `#/helpdesk/${t.id}`, glyph: 'ticket', title: t.subject,
            sub: `${t.ticket_code} · ${t.student_name}`,
            value: el('span.row', { style: { gap: '6px' } }, ticketPriorityBadge(t.priority), ticketStatusBadge(t.status))
          })))
          : el('p.small.muted', { text: 'No student support tickets at the moment.' })
      )
    ) : null
  );
}

/* ==========================================================================
   Career Guidance Dynamic CMS (Officer & Admin)
   ========================================================================== */
export async function cmsCareerView({ query }) {
  let tab = query.tab || 'resources';
  const bodyHost = el('div');

  const tabsNode = el('div.subnav');
  const tabSpecs = [
    ['resources', 'Career resources and PDFs'],
    ['links', 'Learning links'],
    ['interviews', 'Interview guides'],
    ['roadmaps', 'Career roadmaps'],
    ['announcements', 'Career announcements']
  ];

  function drawTabs() {
    tabsNode.replaceChildren(...tabSpecs.map(([k, label]) => el('button', {
      class: `subnav-pill${tab === k ? ' active' : ''}`,
      text: label,
      onclick: () => navigate(`/cms/career?tab=${k}`)  // the address changes, so the menu marks the same page
    })));
  }

  async function loadTab() {
    bodyHost.replaceChildren(loading());
    if (tab === 'resources') return renderResourcesTab(bodyHost, query.new === '1');
    if (tab === 'links') return renderLinksTab(bodyHost, query.new === '1');
    if (tab === 'interviews') return renderInterviewsTab(bodyHost, query.new === '1');
    if (tab === 'roadmaps') return renderRoadmapsTab(bodyHost, query.new === '1');
    return renderCareerAnnouncementsTab(bodyHost);
  }

  drawTabs();
  loadTab();

  return el('div.page', {},
    el('div.page-head', {},
      el('h1', { text: 'Career content' }),
      el('p.muted', { text: 'Publish, schedule and edit the guides, links and roadmaps students see.' })
    ),
    tabsNode,
    bodyHost
  );
}

/* --- Tab 1: Career Resources --- */
async function renderResourcesTab(host, openNew = false) {
  const list = el('div');
  const q = input('q', { type: 'search', placeholder: 'Search resources…', style: { minWidth: '210px' } });
  const statusSel = select('status', [['', 'All statuses'], ['published', 'Published'], ['draft', 'Drafts'], ['scheduled', 'Scheduled']], '');
  const typeSel = select('content_type', [['', 'All types'], ...CONTENT_TYPES], '');

  async function refresh() {
    list.replaceChildren(loading());
    const p = new URLSearchParams();
    if (q.value.trim()) p.set('q', q.value.trim());
    if (statusSel.value) p.set('status', statusSel.value);
    if (typeSel.value) p.set('content_type', typeSel.value);
    const { resources } = await api.get(`/career/resources?${p}`);

    if (!resources.length) {
      list.replaceChildren(emptyState('📚', 'No resources found', 'Click "+ Add Resource" to create dynamic content.'));
      return;
    }

    list.replaceChildren(el('div.table-wrap', {}, el('table', {},
      el('thead', {}, el('tr', {}, ['Title', 'Type and format', 'Level', 'Status', 'Views', ''].map(h => el('th', { text: h })))),
      el('tbody', {}, resources.map(r => el('tr', {},
        el('td', {},
          el('div.name', { text: r.title }),
          el('div.tiny.muted', { text: `${r.category}${r.file_name ? ' · 📎 ' + r.file_name : ''}${r.external_url ? ' · 🔗 URL' : ''}` })
        ),
        el('td.small', { text: `${words(r.content_type)} · ${r.resource_format}` }),
        el('td', {}, el('span.badge', { text: r.skill_level })),
        el('td', {},
          el('div.row', { style: { gap: '4px' } },
            el(`span.badge.${r.status === 'published' ? 'badge-green' : r.status === 'scheduled' ? 'badge-ochre' : ''}`, { text: words(r.status) }),
            !r.is_visible ? el('span.badge.badge-clay', { text: 'Hidden' }) : null
          )
        ),
        el('td.mono.small', { text: String(r.views_count || 0) }),
        el('td.right.nowrap', {},
          el('div.row', { style: { justifyContent: 'flex-end', gap: '6px' } },
            el('button.btn.btn-sm', {
              text: r.status === 'published' && r.is_visible ? 'Unpublish' : 'Publish',
              onclick: async () => {
                const pub = !(r.status === 'published' && r.is_visible);
                await api.patch(`/career/resources/${r.id}/visibility`, { status: pub ? 'published' : 'draft', is_visible: pub });
                toast(pub ? 'Published to students.' : 'Moved to draft.');
                refresh();
              }
            }),
            el('button.btn.btn-sm', { text: 'Edit', onclick: () => openResourceEditor(r, refresh) }),
            el('button.btn.btn-sm.btn-danger', {
              text: 'Delete',
              onclick: () => confirmAction({
                title: 'Delete resource?',
                message: `"${r.title}" will be permanently removed.`,
                confirmLabel: 'Delete', variant: 'danger',
                onConfirm: async () => { await api.del(`/career/resources/${r.id}`); toast('Deleted.'); refresh(); }
              })
            })
          )
        )
      )))
    )));
  }

  function openResourceEditor(existing, onSaved) {
    const r = existing || {};
    const titleBox = input('title', { value: r.title || '', placeholder: 'e.g. Data Structures Crash Guide' });
    const summaryBox = textarea('summary', { value: r.summary || '', placeholder: 'Brief overview shown on student cards' });
    const contentBox = textarea('content', { value: r.content || '', placeholder: 'Detailed article, instructions, or notes', style: { minHeight: '130px' } });
    const cType = select('content_type', CONTENT_TYPES, r.content_type || 'article');
    const catBox = input('category', { value: r.category || 'General', placeholder: 'e.g. Technical, Aptitude, Resume' });
    const levelBox = select('skill_level', ['Beginner', 'Intermediate', 'Advanced'], r.skill_level || 'Beginner');
    const fmtBox = select('resource_format', ['Article', 'PDF', 'Video', 'YouTube', 'Course', 'Website'], r.resource_format || 'Article');
    const urlBox = input('external_url', { type: 'url', value: r.external_url || '', placeholder: 'https://youtube.com/watch?v=... or external link' });
    const statusBox = select('status', [['published', 'Publish immediately'], ['draft', 'Save as draft'], ['scheduled', 'Schedule publication']], r.status || 'published');
    const schedBox = input('publish_at', { type: 'datetime-local', value: r.publish_at ? r.publish_at.replace(' ', 'T').slice(0, 16) : '' });
    const schedWrap = el('div', { class: statusBox.value === 'scheduled' ? '' : 'hidden' }, field('Publish date and time', schedBox));
    statusBox.addEventListener('change', () => schedWrap.classList.toggle('hidden', statusBox.value !== 'scheduled'));

    const visCheck = el('input', { type: 'checkbox', checked: r.is_visible !== 0 });
    const recCheck = el('input', { type: 'checkbox', checked: !!r.is_recommended });
    const pdfInput = el('input', { type: 'file', accept: '.pdf' });

    const body = el('div', {},
      field('Title *', titleBox),
      el('div.form-grid', {},
        field('Content type', cType),
        field('Category', catBox),
        field('Skill level', levelBox),
        field('Resource format', fmtBox)
      ),
      field('Summary', summaryBox),
      field('Article / instructions content', contentBox, LAYOUT_HINT),
      field('Video / YouTube / external URL (optional)', urlBox),
      field('Upload PDF document (optional, max 10 MB)', pdfInput, r.file_name ? `Current file: ${r.file_name}` : 'PDF only'),
      el('div.form-grid', {},
        field('Publication mode', statusBox),
        schedWrap
      ),
      el('div.row.wrap', { style: { gap: '18px', marginTop: '6px' } },
        el('label.check', {}, visCheck, el('span', { text: 'Visible to students' })),
        el('label.check', {}, recCheck, el('span', { text: 'Mark as recommended' }))
      )
    );

    modal({
      title: existing ? 'Edit career resource' : 'Add new career resource',
      width: '700px',
      body,
      actions: [
        { label: 'Cancel' },
        {
          label: existing ? 'Save changes' : 'Save resource',
          variant: 'primary',
          onClick: async () => {
            if (!titleBox.value.trim()) { toast('Resource title is required.', 'error'); return false; }
            const fd = new FormData();
            fd.append('title', titleBox.value.trim());
            fd.append('summary', summaryBox.value.trim());
            fd.append('content', contentBox.value);
            fd.append('content_type', cType.value);
            fd.append('category', catBox.value.trim() || 'General');
            fd.append('skill_level', levelBox.value);
            fd.append('resource_format', fmtBox.value);
            fd.append('external_url', urlBox.value.trim());
            fd.append('status', statusBox.value);
            if (statusBox.value === 'scheduled' && schedBox.value) fd.append('publish_at', schedBox.value);
            fd.append('is_visible', visCheck.checked ? '1' : '0');
            fd.append('is_recommended', recCheck.checked ? '1' : '0');
            if (pdfInput.files[0]) fd.append('document', pdfInput.files[0]);

            try {
              const out = existing
                ? await api.uploadForm(`/career/resources/${existing.id}`, fd, 'PUT')
                : await api.uploadForm('/career/resources', fd, 'POST');
              toast(out.message);
              onSaved();
            } catch (e) { toast(e.message, 'error'); return false; }
          }
        }
      ]
    });
  }

  const addBtn = el('button.btn.btn-primary', { text: '+ Add resource', onclick: () => openResourceEditor(null, refresh) });
  let t;
  q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(refresh, 250); });
  [statusSel, typeSel].forEach(n => n.addEventListener('change', refresh));

  host.replaceChildren(
    el('div.card.card-tight', { style: { marginBottom: '16px' } },
      el('div.toolbar', {}, el('div.filters', {}, q, typeSel, statusSel), addBtn)
    ),
    list
  );
  await refresh();
  if (openNew) openResourceEditor(null, refresh);
}

/* --- Tab 2: Learning Links --- */
async function renderLinksTab(host, openNew = false) {
  const list = el('div');
  const q = input('q', { type: 'search', placeholder: 'Search learning links…', style: { minWidth: '210px' } });
  const statusSel = select('status', [['', 'All statuses'], ['published', 'Published'], ['draft', 'Drafts'], ['scheduled', 'Scheduled']], '');

  async function refresh() {
    list.replaceChildren(loading());
    const p = new URLSearchParams();
    if (q.value.trim()) p.set('q', q.value.trim());
    if (statusSel.value) p.set('status', statusSel.value);
    const { links } = await api.get(`/career/links?${p}`);

    if (!links.length) {
      list.replaceChildren(emptyState('🔗', 'No learning links yet', 'Add external courses, videos, websites, or PDF links.'));
      return;
    }

    list.replaceChildren(el('div.table-wrap', {}, el('table', {},
      el('thead', {}, el('tr', {}, ['Resource', 'Category and type', 'Level', 'Status', 'Clicks', ''].map(h => el('th', { text: h })))),
      el('tbody', {}, links.map(l => el('tr', {},
        el('td', {},
          el('div.name', { text: `${l.icon || '🔗'} ${l.title}` }),
          el('div.tiny.muted', { text: l.url })
        ),
        el('td.small', { text: `${l.category} · ${l.resource_type}` }),
        el('td', {}, el('span.badge', { text: l.skill_level })),
        el('td', {},
          el('div.row', { style: { gap: '4px' } },
            el(`span.badge.${l.status === 'published' ? 'badge-green' : 'badge-ochre'}`, { text: words(l.status) }),
            !l.is_visible ? el('span.badge.badge-clay', { text: 'Hidden' }) : null
          )
        ),
        el('td.mono.small', { text: String(l.clicks_count || 0) }),
        el('td.right.nowrap', {},
          el('div.row', { style: { justifyContent: 'flex-end', gap: '6px' } },
            el('button.btn.btn-sm', {
              text: l.is_visible ? 'Hide' : 'Show',
              onclick: async () => {
                await api.patch(`/career/links/${l.id}/visibility`, { is_visible: !l.is_visible });
                toast('Visibility updated.');
                refresh();
              }
            }),
            el('button.btn.btn-sm', { text: 'Edit', onclick: () => openLinkEditor(l, refresh) }),
            el('button.btn.btn-sm.btn-danger', {
              text: 'Delete',
              onclick: () => confirmAction({
                title: 'Delete learning link?',
                message: `Remove "${l.title}"?`,
                confirmLabel: 'Delete', variant: 'danger',
                onConfirm: async () => { await api.del(`/career/links/${l.id}`); toast('Deleted.'); refresh(); }
              })
            })
          )
        )
      )))
    )));
  }

  function openLinkEditor(existing, onSaved) {
    const l = existing || {};
    const titleBox = input('title', { value: l.title || '', placeholder: 'e.g. Python Full Course — freeCodeCamp' });
    const urlBox = input('url', { type: 'url', value: l.url || '', placeholder: 'https://...' });
    const descBox = textarea('description', { value: l.description || '' });
    const catBox = input('category', { value: l.category || 'Programming', placeholder: 'Web Development, SQL, Aptitude…' });
    const iconBox = input('icon', { value: l.icon || '🔗', placeholder: 'Emoji icon e.g. 🎓' });
    const thumbBox = input('thumbnail_url', { type: 'url', value: l.thumbnail_url || '', placeholder: 'https://... (optional)' });
    const lvlBox = select('skill_level', ['Beginner', 'Intermediate', 'Advanced'], l.skill_level || 'Beginner');
    const typeBox = select('resource_type', ['Video', 'Website', 'PDF', 'Course', 'Article'], l.resource_type || 'Website');
    const pubDateBox = input('publish_date', { type: 'date', value: l.publish_date || new Date().toISOString().slice(0, 10) });
    const statusBox = select('status', [['published', 'Published'], ['draft', 'Draft'], ['scheduled', 'Scheduled']], l.status || 'published');
    const visCheck = el('input', { type: 'checkbox', checked: l.is_visible !== 0 });
    const recCheck = el('input', { type: 'checkbox', checked: !!l.is_recommended });

    const body = el('div', {},
      field('Resource title *', titleBox),
      field('External URL *', urlBox),
      field('Description', descBox),
      el('div.form-grid', {},
        field('Category', catBox),
        field('Resource type', typeBox),
        field('Skill level', lvlBox),
        field('Publish date', pubDateBox),
        field('Icon (emoji)', iconBox),
        field('Thumbnail image URL (optional)', thumbBox)
      ),
      field('Status', statusBox),
      el('div.row.wrap', { style: { gap: '18px' } },
        el('label.check', {}, visCheck, el('span', { text: 'Visible to students' })),
        el('label.check', {}, recCheck, el('span', { text: 'Recommended' }))
      )
    );

    modal({
      title: existing ? 'Edit learning link' : 'Add learning link',
      width: '660px',
      body,
      actions: [
        { label: 'Cancel' },
        {
          label: existing ? 'Save changes' : 'Add link',
          variant: 'primary',
          onClick: async () => {
            const payload = {
              title: titleBox.value.trim(),
              url: urlBox.value.trim(),
              description: descBox.value.trim(),
              category: catBox.value.trim() || 'General',
              icon: iconBox.value.trim() || '🔗',
              thumbnail_url: thumbBox.value.trim() || null,
              skill_level: lvlBox.value,
              resource_type: typeBox.value,
              publish_date: pubDateBox.value,
              status: statusBox.value,
              is_visible: visCheck.checked,
              is_recommended: recCheck.checked
            };
            try {
              const out = existing
                ? await api.put(`/career/links/${existing.id}`, payload)
                : await api.post('/career/links', payload);
              toast(out.message);
              onSaved();
            } catch (e) { toast(e.message, 'error'); return false; }
          }
        }
      ]
    });
  }

  const addBtn = el('button.btn.btn-primary', { text: '+ Add learning link', onclick: () => openLinkEditor(null, refresh) });
  let t;
  q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(refresh, 250); });
  statusSel.addEventListener('change', refresh);

  host.replaceChildren(
    el('div.card.card-tight', { style: { marginBottom: '16px' } },
      el('div.toolbar', {}, el('div.filters', {}, q, statusSel), addBtn)
    ),
    list
  );
  await refresh();
  if (openNew) openLinkEditor(null, refresh);
}

/* What public/js/components/career_text.js understands. */
const LAYOUT_HINT = 'Layout: start a line with ## for a heading, - or 1. for a list, > for a block students can copy. **Two stars** make bold.';

/* --- Tab 3: Interview Guides --- */
async function renderInterviewsTab(host, openNew = false) {
  const list = el('div');
  const gtype = select('guide_type', [['', 'All types'], ...GUIDE_TYPES], '');

  async function refresh() {
    list.replaceChildren(loading());
    const p = new URLSearchParams();
    if (gtype.value) p.set('guide_type', gtype.value);
    const { guides } = await api.get(`/career/interviews?${p}`);

    if (!guides.length) {
      list.replaceChildren(emptyState('🎤', 'No interview guides yet', 'Add HR, Technical, FAQ, and Mock Interview guides.'));
      return;
    }

    list.replaceChildren(el('div.stack', {}, guides.map(g => el('div.card.card-tight', {},
      el('div.row.between.wrap', {},
        el('div.grow', {},
          el('div.row.wrap', { style: { gap: '6px', marginBottom: '4px' } },
            el('span.badge.badge-ochre', { text: GUIDE_TYPES.find(([k]) => k === g.guide_type)?.[1] || words(g.guide_type) }),
            el('span.badge', { text: g.category }),
            el(`span.badge.${g.status === 'published' ? 'badge-green' : ''}`, { text: words(g.status) })
          ),
          el('strong', { text: g.title }),
          g.sample_answer ? el('p.small.muted', { style: { margin: '4px 0 0' }, text: g.sample_answer.slice(0, 140) }) : null
        ),
        el('div.row', { style: { gap: '6px' } },
          el('button.btn.btn-sm', { text: 'Edit', onclick: () => openGuideEditor(g, refresh) }),
          el('button.btn.btn-sm.btn-danger', {
            text: 'Delete',
            onclick: () => confirmAction({
              title: 'Delete interview guide?',
              message: `Delete "${g.title}"?`,
              confirmLabel: 'Delete', variant: 'danger',
              onConfirm: async () => { await api.del(`/career/interviews/${g.id}`); toast('Deleted.'); refresh(); }
            })
          })
        )
      )
    ))));
  }

  function openGuideEditor(existing, onSaved) {
    const g = existing || {};
    const titleBox = input('title', { value: g.title || '', placeholder: 'e.g. Explain REST vs GraphQL' });
    const typeBox = select('guide_type', GUIDE_TYPES, g.guide_type || 'hr');
    const catBox = input('category', { value: g.category || 'General' });
    const diffBox = select('difficulty', ['Beginner', 'Intermediate', 'Advanced'], g.difficulty || 'Intermediate');
    const qBox = textarea('question', { value: g.question || '', placeholder: 'Full interview question prompt (optional for tips)' });
    const ansBox = textarea('sample_answer', { value: g.sample_answer || '', placeholder: 'Model / STAR sample answer' });
    const contentBox = textarea('content', { value: g.content || '', placeholder: 'Additional tips, checklist, or common mistakes' });
    const statusBox = select('status', [['published', 'Published'], ['draft', 'Draft']], g.status || 'published');
    const visCheck = el('input', { type: 'checkbox', checked: g.is_visible !== 0 });

    modal({
      title: existing ? 'Edit interview guide' : 'Add interview guide',
      width: '680px',
      body: el('div', {},
        field('Title *', titleBox),
        el('div.form-grid', {},
          field('Guide type', typeBox),
          field('Category', catBox),
          field('Difficulty', diffBox),
          field('Status', statusBox)
        ),
        field('Question prompt', qBox),
        field('Sample answer', ansBox),
        field('Tips / instructions / mistake notes', contentBox, LAYOUT_HINT),
        el('label.check', {}, visCheck, el('span', { text: 'Visible to students' }))
      ),
      actions: [
        { label: 'Cancel' },
        {
          label: 'Save guide', variant: 'primary',
          onClick: async () => {
            const payload = {
              title: titleBox.value.trim(),
              guide_type: typeBox.value,
              category: catBox.value.trim() || 'General',
              difficulty: diffBox.value,
              question: qBox.value.trim() || null,
              sample_answer: ansBox.value.trim() || null,
              content: contentBox.value.trim() || null,
              status: statusBox.value,
              is_visible: visCheck.checked
            };
            try {
              const out = existing ? await api.put(`/career/interviews/${existing.id}`, payload) : await api.post('/career/interviews', payload);
              toast(out.message);
              onSaved();
            } catch (e) { toast(e.message, 'error'); return false; }
          }
        }
      ]
    });
  }

  gtype.addEventListener('change', refresh);
  host.replaceChildren(
    el('div.card.card-tight', { style: { marginBottom: '16px' } },
      el('div.toolbar', {}, el('div.filters', {}, gtype), el('button.btn.btn-primary', { text: '+ Add interview guide', onclick: () => openGuideEditor(null, refresh) }))
    ),
    list
  );
  await refresh();
  if (openNew) openGuideEditor(null, refresh);
}

/* --- Tab 4: Career Roadmaps --- */
async function renderRoadmapsTab(host, openNew = false) {
  const list = el('div');

  async function refresh() {
    list.replaceChildren(loading());
    const { roadmaps } = await api.get('/career/roadmaps');
    if (!roadmaps.length) {
      list.replaceChildren(emptyState('🗺️', 'No career roadmaps yet', 'Create role-based roadmaps with step-by-step milestones.'));
      return;
    }

    list.replaceChildren(el('div.grid.grid-2', {}, roadmaps.map(rm => el('div.card', {},
      el('div.row.between', {},
        el('span.badge.badge-green', { text: rm.role_track }),
        el(`span.badge.${rm.status === 'published' ? 'badge-green' : ''}`, { text: words(rm.status) })
      ),
      el('h3', { style: { marginTop: '8px' }, text: rm.title }),
      rm.summary ? el('p.small.muted', { style: { margin: '6px 0' }, text: rm.summary }) : null,
      el('div.tiny.muted', { style: { marginBottom: '12px' }, text: `${rm.difficulty} · ${rm.estimated_weeks} weeks · ${rm.steps.length} phases` }),
      el('div.row', { style: { gap: '8px' } },
        el('button.btn.btn-sm', { text: 'Edit roadmap', onclick: () => openRoadmapEditor(rm, refresh) }),
        el('button.btn.btn-sm.btn-danger', {
          text: 'Delete',
          onclick: () => confirmAction({
            title: 'Delete roadmap?',
            message: `Delete "${rm.title}"?`,
            confirmLabel: 'Delete', variant: 'danger',
            onConfirm: async () => { await api.del(`/career/roadmaps/${rm.id}`); toast('Deleted.'); refresh(); }
          })
        })
      )
    ))));
  }

  function openRoadmapEditor(existing, onSaved) {
    const rm = existing || {};
    const steps = Array.isArray(rm.steps) && rm.steps.length
      ? structuredClone(rm.steps)
      : [{ phase: 'Phase 1 · Weeks 1-4', title: '', description: '', skills: [] }];

    const titleBox = input('title', { value: rm.title || '', placeholder: 'e.g. Cloud & DevOps Roadmap' });
    const trackBox = input('role_track', { value: rm.role_track || '', placeholder: 'e.g. DevOps Engineer' });
    const diffBox = select('difficulty', ['Beginner', 'Intermediate', 'Advanced'], rm.difficulty || 'Beginner');
    const weeksBox = input('estimated_weeks', { type: 'number', min: '1', value: rm.estimated_weeks || 12 });
    const sumBox = textarea('summary', { value: rm.summary || '' });
    const statusBox = select('status', [['published', 'Published'], ['draft', 'Draft']], rm.status || 'published');
    const visCheck = el('input', { type: 'checkbox', checked: rm.is_visible !== 0 });
    const chosen = new Set(String(rm.departments || '').split(',').map(d => d.trim()).filter(Boolean));
    const deptChecks = (state.meta.departments || []).map(d => [d, el('input', { type: 'checkbox', checked: chosen.has(d) })]);
    const stepsHost = el('div.stack-sm');

    function drawSteps() {
      stepsHost.replaceChildren(...steps.map((st, idx) => {
        const pBox = input(`p_${idx}`, { value: st.phase || '', placeholder: 'Phase 1 · Weeks 1-4' });
        const tBox = input(`t_${idx}`, { value: st.title || '', placeholder: 'Milestone title' });
        const dBox = textarea(`d_${idx}`, { value: st.description || '', placeholder: 'What to learn and build' });
        const sBox = input(`s_${idx}`, { value: Array.isArray(st.skills) ? st.skills.join(', ') : '', placeholder: 'Comma-separated skills' });
        pBox.addEventListener('input', () => { st.phase = pBox.value; });
        tBox.addEventListener('input', () => { st.title = tBox.value; });
        dBox.addEventListener('input', () => { st.description = dBox.value; });
        sBox.addEventListener('input', () => { st.skills = sBox.value.split(',').map(x => x.trim()).filter(Boolean); });

        return el('div.card.card-tight', { style: { background: 'var(--surface-2)' } },
          el('div.row.between', { style: { marginBottom: '6px' } },
            el('span.eyebrow', { text: `Phase ${idx + 1}` }),
            steps.length > 1 ? el('button.btn.btn-sm.btn-ghost', { text: 'Remove', onclick: () => { steps.splice(idx, 1); drawSteps(); } }) : null
          ),
          el('div.form-grid', {}, field('Phase label', pBox), field('Title', tBox),
            el('div.full', {}, field('Description', dBox)),
            el('div.full', {}, field('Key skills', sBox)))
        );
      }));
    }
    drawSteps();

    modal({
      title: existing ? 'Edit career roadmap' : 'Create career roadmap',
      width: '720px',
      body: el('div', {},
        el('div.form-grid', {},
          field('Roadmap title *', titleBox),
          field('Role track *', trackBox),
          field('Difficulty', diffBox),
          field('Estimated weeks', weeksBox)
        ),
        field('Summary', sumBox),
        el('div.form-grid', {}, field('Status', statusBox), el('div', { style: { paddingTop: '24px' } }, el('label.check', {}, visCheck, el('span', { text: 'Visible to students' })))),
        el('fieldset.roadmap-depts', {},
          el('legend', { text: 'Suits these departments' }),
          el('p.small.muted', { style: { margin: '0 0 8px' }, text: 'Used to match roadmaps to student profiles. Leave all unticked if it suits everyone.' }),
          el('div', {}, deptChecks.map(([d, box]) => el('label.check', {}, box, el('span', { text: d }))))
        ),
        el('div.row.between', { style: { margin: '10px 0 8px' } },
          el('strong', { text: 'Learning phases' }),
          el('button.btn.btn-sm', { text: '+ Add phase', onclick: () => { steps.push({ phase: `Phase ${steps.length + 1}`, title: '', description: '', skills: [] }); drawSteps(); } })
        ),
        stepsHost
      ),
      actions: [
        { label: 'Cancel' },
        {
          label: 'Save roadmap', variant: 'primary',
          onClick: async () => {
            const payload = {
              title: titleBox.value.trim(),
              role_track: trackBox.value.trim() || titleBox.value.trim(),
              summary: sumBox.value.trim(),
              difficulty: diffBox.value,
              estimated_weeks: Number(weeksBox.value || 12),
              departments: deptChecks.filter(([, box]) => box.checked).map(([d]) => d),
              steps: steps.filter(s => s.title || s.description),
              status: statusBox.value,
              is_visible: visCheck.checked
            };
            try {
              const out = existing ? await api.put(`/career/roadmaps/${existing.id}`, payload) : await api.post('/career/roadmaps', payload);
              toast(out.message);
              onSaved();
            } catch (e) { toast(e.message, 'error'); return false; }
          }
        }
      ]
    });
  }

  host.replaceChildren(
    el('div.card.card-tight', { style: { marginBottom: '16px' } },
      el('div.row.between', {},
        el('span.small.muted', { text: 'Manage role-wise career tracks visible in the student career guidance hub.' }),
        el('button.btn.btn-primary', { text: '+ Add career roadmap', onclick: () => openRoadmapEditor(null, refresh) })
      )
    ),
    list
  );
  await refresh();
  if (openNew) openRoadmapEditor(null, refresh);
}

/* --- Tab 5: Career Announcements --- */
async function renderCareerAnnouncementsTab(host) {
  const { announcements } = await api.get('/announcements?category=career');
  const titleBox = input('title', { placeholder: 'e.g. Resume Review Clinic this Friday' });
  const bodyBox = textarea('body', { placeholder: 'Date, venue, instructions, and links.' });
  const pinCheck = el('input', { type: 'checkbox' });
  const notifyCheck = el('input', { type: 'checkbox', checked: true });

  const form = el('div.card', {},
    el('h3', { style: { marginBottom: '12px' }, text: 'Post career announcement' }),
    field('Title *', titleBox),
    field('Message', bodyBox),
    el('label.check', { style: { marginBottom: '8px' } }, pinCheck, el('span', { text: 'Pin to top' })),
    el('label.check', { style: { marginBottom: '14px' } }, notifyCheck, el('span', { text: 'Notify all active students' })),
    el('button.btn.btn-primary', {
      text: 'Publish announcement',
      onclick: async () => {
        if (!titleBox.value.trim()) return toast('Enter a title.', 'error');
        try {
          await api.post('/announcements', {
            title: titleBox.value.trim(),
            body: bodyBox.value.trim(),
            pinned: pinCheck.checked,
            notify_students: notifyCheck.checked,
            category: 'career'
          });
          toast('Career announcement posted.');
          renderCareerAnnouncementsTab(host);
        } catch (e) { toast(e.message, 'error'); }
      }
    })
  );

  host.replaceChildren(
    el('div.grid.grid-side', {},
      el('div.stack', {},
        announcements.length
          ? announcements.map(a => el('div.card', {},
            el('div.row.between', {},
              el('div.row', {}, a.pinned ? el('span.badge.badge-ochre', { text: 'Pinned' }) : null, el('h3', { text: a.title })),
              el('button.btn.btn-sm.btn-ghost', {
                text: 'Delete',
                onclick: async () => {
                  await api.del(`/announcements/${a.id}`);
                  toast('Removed.');
                  renderCareerAnnouncementsTab(host);
                }
              })
            ),
            a.body ? el('p.small.muted', { style: { margin: '8px 0 0', whiteSpace: 'pre-wrap' }, text: a.body }) : null,
            el('div.byline', {}, avatar(a.author_role === 'officer' ? a.author_id : null, a.author || 'Officer', 'div.avatar.avatar-xs'), el('span.tiny.faint', { text: `${a.author || 'Officer'} · ${date(a.created_at)}` }))
          ))
          : emptyState('📢', 'No career announcements yet', 'Post important guidance updates for students.')
      ),
      form
    )
  );
}

/* ==========================================================================
   Online Assessments CMS (Officer & Admin)
   ========================================================================== */
export async function cmsAssessmentsView({ query }) {
  let { categories } = await api.get('/assessments/categories');
  const list = el('div');

  const q = input('q', { type: 'search', placeholder: 'Search assessments…', style: { minWidth: '210px' } });
  const catSel = select('category_id', [['', 'All categories'], ...categories.map(c => [String(c.id), c.name])], '');
  const statusSel = select('status', [['', 'All statuses'], ['published', 'Published'], ['draft', 'Draft'], ['closed', 'Closed']], '');

  async function refresh() {
    list.replaceChildren(loading());
    const p = new URLSearchParams();
    if (q.value.trim()) p.set('q', q.value.trim());
    if (catSel.value) p.set('category_id', catSel.value);
    if (statusSel.value) p.set('status', statusSel.value);
    const { assessments } = await api.get(`/assessments?${p}`);

    if (!assessments.length) {
      list.replaceChildren(emptyState('📝', 'No assessments match', 'Create a new assessment and add questions from your bank.'));
      return;
    }

    list.replaceChildren(el('div.table-wrap', {}, el('table', {},
      el('thead', {}, el('tr', {}, ['Assessment', 'Category', 'Qs / Marks', 'Attempts', 'Status', ''].map(h => el('th', { text: h })))),
      el('tbody', {}, assessments.map(a => el('tr', {},
        el('td', {},
          el('div.name', { text: a.title }),
          el('div.tiny.muted', { text: `${a.duration_minutes}m · Pass ${a.passing_marks}${a.negative_marking ? ` · -${a.negative_marking} neg` : ''}` })
        ),
        el('td.small', { text: `${a.category_icon || '📝'} ${a.category_name}` }),
        el('td.mono.small', { text: `${a.question_count} qs · ${a.total_marks}m` }),
        el('td.mono.small', { text: `${a.attempt_count}${a.avg_percentage !== null ? ` (${a.avg_percentage}% avg)` : ''}` }),
        el('td', {},
          el(`span.badge.${a.status === 'published' ? 'badge-green' : a.status === 'closed' ? 'badge-clay' : ''}`, { text: words(a.status) })
        ),
        el('td.right.nowrap', {},
          el('div.row', { style: { justifyContent: 'flex-end', gap: '6px' } },
            el('a.btn.btn-sm.btn-primary', { href: `#/cms/assessments/${a.id}`, text: 'Questions' }),
            el('button.btn.btn-sm', {
              text: a.status === 'published' ? 'Unpublish' : 'Publish',
              onclick: async () => {
                try {
                  const next = a.status === 'published' ? 'draft' : 'published';
                  const r = await api.patch(`/assessments/${a.id}/publish`, { status: next, is_available: next === 'published' });
                  toast(r.message);
                  refresh();
                } catch (e) { toast(e.message, 'error'); }
              }
            }),
            el('button.btn.btn-sm', { text: 'Edit', onclick: () => openAssessmentModal(a, refresh) }),
            el('a.btn.btn-sm', { href: `#/cms/reports/${a.id}`, text: 'Report' }),
            el('button.btn.btn-sm.btn-danger', {
              text: 'Delete',
              onclick: () => confirmAction({
                title: 'Delete assessment?',
                message: `Delete "${a.title}" and all its attempt records?`,
                confirmLabel: 'Delete', variant: 'danger',
                onConfirm: async () => { await api.del(`/assessments/${a.id}`); toast('Deleted.'); refresh(); }
              })
            })
          )
        )
      )))
    )));
  }

  function openCategoryManager() {
    const body = el('div.stack');
    const nameBox = input('name', { placeholder: 'New category name (e.g. Cloud Computing)' });
    const iconBox = input('icon', { value: '📝', style: { maxWidth: '80px' } });
    const descBox = input('description', { placeholder: 'Short description' });

    function drawCats() {
      body.replaceChildren(
        el('div.row.wrap', {},
          iconBox, el('div.grow', {}, nameBox),
          el('button.btn.btn-primary.btn-sm', {
            text: '+ Add category',
            onclick: async () => {
              if (!nameBox.value.trim()) return toast('Enter category name.', 'error');
              try {
                await api.post('/assessments/categories', { name: nameBox.value.trim(), icon: iconBox.value.trim() || '📝', description: descBox.value.trim() });
                nameBox.value = ''; descBox.value = '';
                const fresh = await api.get('/assessments/categories');
                categories = fresh.categories;
                catSel.replaceChildren(el('option', { value: '', text: 'All categories' }), ...categories.map(c => el('option', { value: String(c.id), text: c.name })));
                toast('Category added.');
                drawCats();
              } catch (e) { toast(e.message, 'error'); }
            }
          })
        ),
        field('Description (optional)', descBox),
        el('div.table-wrap', { style: { maxHeight: '300px', overflowY: 'auto' } }, el('table', {},
          el('thead', {}, el('tr', {}, ['Category', 'Tests', 'Qs', ''].map(h => el('th', { text: h })))),
          el('tbody', {}, categories.map(c => el('tr', {},
            el('td', { text: `${c.icon || '📝'} ${c.name}` }),
            el('td.mono.small', { text: String(c.assessment_count) }),
            el('td.mono.small', { text: String(c.question_count) }),
            el('td.right', {}, confirmButton('button.btn.btn-sm.btn-ghost', 'Remove', async () => {
              const r = await api.del(`/assessments/categories/${c.id}`);
              const fresh = await api.get('/assessments/categories');
              categories = fresh.categories;
              toast(r.message);
              drawCats();
            }))
          )))
        ))
      );
    }
    drawCats();
    modal({ title: 'Assessment categories', width: '640px', body, actions: [{ label: 'Done' }] });
  }

  function openAssessmentModal(existing, onSaved) {
    const a = existing || {};
    const titleBox = input('title', { value: a.title || '', placeholder: 'e.g. Campus Aptitude Mock #2' });
    const catBox = select('category_id', categories.map(c => [String(c.id), c.name]), String(a.category_id || categories[0]?.id || ''));
    const descBox = textarea('description', { value: a.description || '' });
    const instBox = textarea('instructions', { value: a.instructions || 'Read each question carefully. Select the best option and submit before the timer ends.' });
    const durBox = input('duration_minutes', { type: 'number', min: '1', value: a.duration_minutes || 30 });
    const passBox = input('passing_marks', { type: 'number', min: '0', step: '0.5', value: a.passing_marks ?? 5 });
    const negBox = input('negative_marking', { type: 'number', min: '0', step: '0.25', value: a.negative_marking ?? 0 });
    const maxAttBox = input('max_attempts', { type: 'number', min: '1', value: a.max_attempts || 1 });
    const startBox = input('start_at', { type: 'datetime-local', value: a.start_at ? a.start_at.replace(' ', 'T').slice(0, 16) : '' });
    const endBox = input('end_at', { type: 'datetime-local', value: a.end_at ? a.end_at.replace(' ', 'T').slice(0, 16) : '' });
    const statusBox = select('status', [['draft', 'Draft'], ['published', 'Published'], ['closed', 'Closed']], a.status || 'draft');
    const randQ = el('input', { type: 'checkbox', checked: !!a.randomize_questions });
    const randO = el('input', { type: 'checkbox', checked: !!a.randomize_options });
    const showAns = el('input', { type: 'checkbox', checked: a.show_answers_after !== 0 });
    const availCheck = el('input', { type: 'checkbox', checked: a.is_available !== 0 });

    modal({
      title: existing ? 'Edit assessment' : 'Create new assessment',
      width: '700px',
      body: el('div', {},
        el('div.form-grid', {},
          field('Assessment title *', titleBox),
          field('Category *', catBox)
        ),
        field('Description', descBox),
        field('Instructions for students', instBox),
        el('div.form-grid', {},
          field('Duration (minutes)', durBox),
          field('Passing marks', passBox),
          field('Negative marking per wrong answer', negBox),
          field('Max attempts allowed', maxAttBox),
          field('Start date and time (optional)', startBox),
          field('End date and time (optional)', endBox),
          field('Status', statusBox)
        ),
        el('div.row.wrap', { style: { gap: '16px', marginTop: '6px' } },
          el('label.check', {}, randQ, el('span', { text: 'Randomize questions' })),
          el('label.check', {}, randO, el('span', { text: 'Randomize options' })),
          el('label.check', {}, showAns, el('span', { text: 'Show answer key after submit' })),
          el('label.check', {}, availCheck, el('span', { text: 'Available to students' }))
        )
      ),
      actions: [
        { label: 'Cancel' },
        {
          label: existing ? 'Save changes' : 'Create and add questions →',
          variant: 'primary',
          onClick: async () => {
            const payload = {
              title: titleBox.value.trim(),
              category_id: Number(catBox.value),
              description: descBox.value.trim(),
              instructions: instBox.value.trim(),
              duration_minutes: Number(durBox.value || 30),
              passing_marks: Number(passBox.value || 0),
              negative_marking: Number(negBox.value || 0),
              max_attempts: Number(maxAttBox.value || 1),
              start_at: startBox.value ? startBox.value.replace('T', ' ') : null,
              end_at: endBox.value ? endBox.value.replace('T', ' ') : null,
              status: statusBox.value,
              randomize_questions: randQ.checked,
              randomize_options: randO.checked,
              show_answers_after: showAns.checked,
              is_available: availCheck.checked
            };
            try {
              if (existing) {
                await api.put(`/assessments/${existing.id}`, payload);
                toast('Assessment updated.');
                onSaved();
              } else {
                const created = await api.post('/assessments', payload);
                toast('Assessment created! Now add questions.');
                navigate(`/cms/assessments/${created.id}`);
              }
            } catch (e) { toast(e.message, 'error'); return false; }
          }
        }
      ]
    });
  }

  let t;
  q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(refresh, 250); });
  [catSel, statusSel].forEach(n => n.addEventListener('change', refresh));

  const page = el('div.page', {},
    el('div.page-head', {},
      el('div.row.between.wrap', {},
        el('div', {},
          el('h1', { text: 'Assessments' }),
          el('p.muted', { text: 'Build tests, set the timer and marking rules, and publish them to students.' })
        ),
        el('div.row.wrap', {},
          el('button.btn', { text: 'Manage categories', onclick: openCategoryManager }),
          el('button.btn.btn-primary', { text: '+ New assessment', onclick: () => openAssessmentModal(null, refresh) })
        )
      )
    ),
    el('div.filters', { style: { marginBottom: '16px' } }, q, catSel, statusSel),
    list
  );

  await refresh();
  if (query.new === '1') openAssessmentModal(null, refresh);
  return page;
}

/* ==========================================================================
   Assessment Builder (Add/Remove Questions inside an Assessment)
   ========================================================================== */
export async function cmsAssessmentBuilderView({ params }) {
  const [{ assessment: a, questions }, { categories }] = await Promise.all([
    api.get(`/assessments/${params.id}`),
    api.get('/assessments/categories')
  ]);

  function openNewQuestionModal() {
    openQuestionFormModal({
      categories,
      defaultCategoryId: a.category_id,
      onSubmit: async (payload) => {
        await api.post(`/assessments/${a.id}/questions`, payload);
        toast('Question added to assessment and saved to Question Bank.');
        navigate(`/cms/assessments/${a.id}`);
      }
    });
  }

  async function openPickFromBankModal() {
    const { questions: bank } = await api.get('/assessments/questions');
    const attached = new Set(questions.map(q => q.id));
    const available = bank.filter(q => !attached.has(q.id));
    const chosen = new Set();

    const body = available.length
      ? el('div.stack-sm', { style: { maxHeight: '380px', overflowY: 'auto' } },
        available.map(q => {
          const cb = el('input', { type: 'checkbox', onchange: () => { if (cb.checked) chosen.add(q.id); else chosen.delete(q.id); } });
          return el('label.card.card-tight', { style: { display: 'flex', gap: '10px', alignItems: 'flex-start', cursor: 'pointer' } },
            cb,
            el('div.grow', {},
              el('div.row.wrap', { style: { gap: '6px', marginBottom: '4px' } },
                el('span.badge.badge-ink', { text: q.category_name }),
                el('span.badge', { text: q.difficulty }),
                el('span.mono.tiny.muted', { text: `${q.marks}m` })
              ),
              el('div.small', { text: q.question_text })
            )
          );
        })
      )
      : emptyState('🗂️', 'No other bank questions available', 'Create a new question or add more questions in the Question Bank.');

    modal({
      title: 'Pick questions from question bank',
      width: '680px',
      body,
      actions: [
        { label: 'Cancel' },
        {
          label: 'Add selected questions', variant: 'primary',
          onClick: async () => {
            if (!chosen.size) { toast('Select at least one question.', 'error'); return false; }
            await api.post(`/assessments/${a.id}/questions`, { question_ids: [...chosen] });
            toast(`Added ${chosen.size} question(s).`);
            navigate(`/cms/assessments/${a.id}`);
          }
        }
      ]
    });
  }

  return el('div.page', {},
    el('a.small.muted', { href: '#/cms/assessments', text: '← Back to assessments' }),
    el('div.page-head', { style: { marginTop: '12px' } },
      el('div.row.between.wrap', {},
        el('div', {},
          el('div.eyebrow', { text: `${a.category_name} · ${words(a.status)}` }),
          el('h1', { text: a.title }),
          el('p.muted', { text: `${questions.length} questions · Total marks: ${a.total_marks} · Passing: ${a.passing_marks} · Duration: ${a.duration_minutes} mins` })
        ),
        el('div.row.wrap', {},
          el('button.btn', { text: 'Pick from question bank', onclick: openPickFromBankModal }),
          el('button.btn.btn-primary', { text: '+ Create new question', onclick: openNewQuestionModal }),
          el('button.btn', {
            class: a.status === 'published' ? 'btn-danger' : 'btn-primary',
            text: a.status === 'published' ? 'Unpublish' : 'Publish assessment',
            onclick: async () => {
              try {
                const next = a.status === 'published' ? 'draft' : 'published';
                const r = await api.patch(`/assessments/${a.id}/publish`, { status: next, is_available: next === 'published' });
                toast(r.message);
                navigate(`/cms/assessments/${a.id}`);
              } catch (e) { toast(e.message, 'error'); }
            }
          })
        )
      )
    ),

    questions.length
      ? el('div.stack', {}, questions.map((q, idx) => el('div.card', {},
        el('div.row.between.wrap', { style: { marginBottom: '8px' } },
          el('div.row.wrap', { style: { gap: '6px' } },
            el('span.badge.badge-ink', { text: `Q${idx + 1}` }),
            el('span.badge', { text: q.subject }),
            el('span.badge.badge-ochre', { text: `${q.effective_marks} marks` }),
            el('span.badge', { text: q.difficulty })
          ),
          el('button.btn.btn-sm.btn-danger', {
            text: 'Remove from test',
            onclick: () => confirmAction({
              title: 'Remove this question from the test?',
              message: 'It stays in the question bank, so you can add it back later.',
              confirmLabel: 'Remove', variant: 'danger',
              onConfirm: async () => {
                await api.del(`/assessments/${a.id}/questions/${q.id}`);
                toast('Question removed from assessment.');
                navigate(`/cms/assessments/${a.id}`);
              }
            })
          })
        ),
        el('p', { style: { fontWeight: '600', marginBottom: '10px' }, text: q.question_text }),
        el('div.grid.grid-2', { style: { gap: '8px' } }, q.options.map((o, oi) => el('div', {
          style: {
            padding: '7px 10px', borderRadius: 'var(--r)',
            border: `1px solid ${o.is_correct ? 'var(--moss)' : 'var(--line)'}`,
            background: o.is_correct ? 'var(--moss-wash)' : 'var(--surface-2)',
            fontSize: '.85rem'
          }
        }, `${String.fromCharCode(65 + oi)}. ${o.option_text} ${o.is_correct ? ' ✓' : ''}`))),
        q.explanation ? el('div.tiny.muted', { style: { marginTop: '8px' }, text: `Explanation: ${q.explanation}` }) : null
      )))
      : emptyState('❓', 'No questions in this assessment yet', 'Create a new question or pick existing questions from the Question Bank.')
  );
}

/* ==========================================================================
   Shared Question Form Modal (4+ options)
   ========================================================================== */
function openQuestionFormModal({ categories, existing = null, defaultCategoryId = null, onSubmit }) {
  const q = existing || {};
  const catBox = select('category_id', categories.map(c => [String(c.id), c.name]), String(q.category_id || defaultCategoryId || categories[0]?.id || ''));
  const subjBox = input('subject', { value: q.subject || 'General', placeholder: 'e.g. Data Structures, Percentages' });
  const diffBox = select('difficulty', ['Easy', 'Medium', 'Hard'], q.difficulty || 'Medium');
  const marksBox = input('marks', { type: 'number', min: '0.5', step: '0.5', value: q.marks || 2 });
  const textBox = textarea('question_text', { value: q.question_text || '', placeholder: 'Enter the full question prompt…' });
  const expBox = textarea('explanation', { value: q.explanation || '', placeholder: 'Optional explanation shown after submission' });

  const opts = Array.isArray(q.options) && q.options.length >= 4
    ? q.options.map(o => ({ option_text: o.option_text, is_correct: !!o.is_correct }))
    : [
      { option_text: '', is_correct: true },
      { option_text: '', is_correct: false },
      { option_text: '', is_correct: false },
      { option_text: '', is_correct: false }
    ];

  const optsHost = el('div.stack-sm');
  function drawOpts() {
    optsHost.replaceChildren(...opts.map((o, idx) => {
      const radio = el('input', {
        type: 'radio', name: 'correct_opt', checked: o.is_correct,
        onchange: () => { opts.forEach((x, i) => { x.is_correct = i === idx; }); }
      });
      const txt = input(`opt_${idx}`, { value: o.option_text, placeholder: `Option ${String.fromCharCode(65 + idx)}` });
      txt.addEventListener('input', () => { o.option_text = txt.value; });
      return el('div.row', {},
        radio,
        el('span.mono.small', { style: { width: '20px' }, text: `${String.fromCharCode(65 + idx)}.` }),
        el('div.grow', {}, txt),
        opts.length > 4 ? el('button.btn.btn-sm.btn-ghost', { text: '✕', onclick: () => { opts.splice(idx, 1); drawOpts(); } }) : null
      );
    }));
  }
  drawOpts();

  modal({
    title: existing ? 'Edit question' : 'Add question to bank',
    width: '680px',
    body: el('div', {},
      el('div.form-grid', {},
        field('Category', catBox),
        field('Subject / topic', subjBox),
        field('Difficulty', diffBox),
        field('Marks', marksBox)
      ),
      field('Question text *', textBox),
      el('div.row.between', { style: { marginBottom: '6px' } },
        el('label', { style: { fontSize: '.8rem', fontWeight: '600' }, text: 'Answer options (select the correct answer radio) *' }),
        el('button.btn.btn-sm', { text: '+ Option', onclick: () => { opts.push({ option_text: '', is_correct: false }); drawOpts(); } })
      ),
      optsHost,
      el('div', { style: { marginTop: '12px' } }, field('Answer explanation', expBox))
    ),
    actions: [
      { label: 'Cancel' },
      {
        label: existing ? 'Save question' : 'Add question', variant: 'primary',
        onClick: async () => {
          try {
            await onSubmit({
              category_id: Number(catBox.value),
              subject: subjBox.value.trim() || 'General',
              difficulty: diffBox.value,
              marks: Number(marksBox.value || 1),
              question_text: textBox.value.trim(),
              explanation: expBox.value.trim() || null,
              options: opts
            });
          } catch (e) { toast(e.message, 'error'); return false; }
        }
      }
    ]
  });
}

/* ==========================================================================
   Dedicated Question Bank Management
   ========================================================================== */
export async function cmsQuestionBankView({ query }) {
  const { categories } = await api.get('/assessments/categories');
  const list = el('div');

  const q = input('q', { type: 'search', placeholder: 'Search question bank…', style: { minWidth: '220px' } });
  const catSel = select('category_id', [['', 'All categories'], ...categories.map(c => [String(c.id), c.name])], '');
  const diffSel = select('difficulty', [['', 'All difficulties'], 'Easy', 'Medium', 'Hard'], '');

  const pages = pagedList(list, {
    address: () => {
      const p = new URLSearchParams();
      if (q.value.trim()) p.set('q', q.value.trim());
      if (catSel.value) p.set('category_id', catSel.value);
      if (diffSel.value) p.set('difficulty', diffSel.value);
      return `/assessments/questions?${p}`;
    },
    rows: 'questions',
    empty: () => emptyState('❓', 'No questions match', 'Add new MCQ questions to build your assessment bank.'),
    draw: (questions) => el('div.stack', {}, questions.map(item => el('div.card.card-tight', {},
      el('div.row.between.wrap', { style: { marginBottom: '6px' } },
        el('div.row.wrap', { style: { gap: '6px' } },
          el('span.badge.badge-ink', { text: item.category_name }),
          el('span.badge', { text: item.subject }),
          el(`span.badge.${item.difficulty === 'Hard' ? 'badge-clay' : item.difficulty === 'Medium' ? 'badge-ochre' : 'badge-green'}`, { text: item.difficulty }),
          el('span.mono.tiny.muted', { text: `${item.marks} marks` })
        ),
        el('div.row', { style: { gap: '6px' } },
          el('button.btn.btn-sm', {
            text: 'Edit',
            onclick: () => openQuestionFormModal({
              categories,
              existing: item,
              onSubmit: async (payload) => {
                await api.put(`/assessments/questions/${item.id}`, payload);
                toast('Question updated.');
                refresh();
              }
            })
          }),
          el('button.btn.btn-sm.btn-danger', {
            text: 'Delete',
            onclick: () => confirmAction({
              title: 'Delete question?',
              message: 'This removes the question from the bank and any active assessments.',
              confirmLabel: 'Delete', variant: 'danger',
              onConfirm: async () => { await api.del(`/assessments/questions/${item.id}`); toast('Deleted.'); refresh(); }
            })
          })
        )
      ),
      el('p', { style: { fontWeight: '600', marginBottom: '6px' }, text: item.question_text }),
      el('div.row.wrap', { style: { gap: '8px' } }, item.options.map((o, oi) => el('span', {
        class: `gate-chip ${o.is_correct ? 'ok' : ''}`,
        style: o.is_correct ? {} : { background: 'var(--line-soft)', color: 'var(--muted)' },
        text: `${String.fromCharCode(65 + oi)}. ${o.option_text}`
      })))
    )))
  });
  const refresh = () => pages.refresh();
  const load = () => pages.load();

  function openNew() {
    openQuestionFormModal({
      categories,
      onSubmit: async (payload) => {
        await api.post('/assessments/questions', payload);
        toast('Question added to Question Bank.');
        refresh();
      }
    });
  }

  let t;
  q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(load, 250); });
  [catSel, diffSel].forEach(n => n.addEventListener('change', load));

  const page = el('div.page', {},
    el('div.page-head', {},
      el('div.row.between.wrap', {},
        el('div', {},
          el('h1', { text: 'Question bank' }),
          el('p.muted', { text: 'Reusable questions, sorted by subject and difficulty.' })
        ),
        el('button.btn.btn-primary', { text: '+ Add question', onclick: openNew })
      )
    ),
    el('div.filters', { style: { marginBottom: '16px' } }, q, catSel, diffSel),
    list
  );

  await refresh();
  if (query.new === '1') openNew();
  return page;
}

/* ==========================================================================
   Assessment Reports & Exports (PDF & Excel)
   ========================================================================== */
export async function cmsReportsView() {
  const data = await api.get('/assessments/reports/overview');

  return el('div.page', {},
    el('div.page-head', {},
      el('h1', { text: 'Assessment reports' }),
      el('p.muted', { text: 'Participation, marks and pass rates for each test, with PDF and Excel downloads.' })
    ),

    el('div.card', { style: { marginBottom: '22px' } },
      el('h2', { style: { marginBottom: '12px' }, text: 'Assessment-wise participation and scores' }),
      data.assessments.length
        ? el('div.table-wrap', { style: { border: 0 } }, el('table', {},
          el('thead', {}, el('tr', {}, ['Assessment', 'Category', 'Attempts', 'Students', 'Highest', 'Average', 'Pass %', 'Exports'].map(h => el('th', { text: h })))),
          el('tbody', {}, data.assessments.map(a => el('tr', {},
            el('td', {}, el('a.name', { href: `#/cms/reports/${a.id}`, text: a.title })),
            el('td.small.muted', { text: a.category_name }),
            el('td.mono.small', { text: String(a.attempt_count) }),
            el('td.mono.small', { text: String(a.unique_students) }),
            el('td.mono.small', { text: `${a.highest_marks}/${a.total_marks}` }),
            el('td.mono.small', { text: `${a.avg_marks} (${a.avg_percentage}%)` }),
            el('td.mono.small', { text: `${a.pass_percentage}%` }),
            el('td.right.nowrap', {},
              el('div.row', { style: { justifyContent: 'flex-end', gap: '6px' } },
                el('a.btn.btn-sm.btn-primary', { href: `#/cms/reports/${a.id}`, text: 'Details' }),
                el('button.btn.btn-sm', { text: 'PDF', onclick: () => api.download(`/assessments/${a.id}/report.pdf`, `assessment-${a.id}-report.pdf`).catch(e => toast(e.message, 'error')) }),
                el('button.btn.btn-sm', { text: 'Excel', onclick: () => api.download(`/assessments/${a.id}/report.xlsx`, `assessment-${a.id}-report.xlsx`).catch(e => toast(e.message, 'error')) })
              )
            )
          )))
        ))
        : emptyState('📊', 'No assessments created yet', 'Create and publish assessments to track results.')
    ),

    el('div.card', {},
      el('h2', { style: { marginBottom: '12px' }, text: 'Subject-wise accuracy' }),
      data.subject_performance.length
        ? el('div.bars', {}, data.subject_performance.map(s => el('div.bar-row', {},
          el('span.small', { text: `${s.subject}`, title: `${s.subject} (${s.category_name})` }),
          el('div.bar-track', {}, el('div.bar-fill.alt', { style: { width: `${s.accuracy_pct}%` } })),
          el('span.mono.right.small', { text: `${s.accuracy_pct}%` })
        )))
        : el('p.small.muted', { text: 'Subject-wise statistics will populate as students complete tests.' })
    )
  );
}

export async function cmsAssessmentReportDetailView({ params }) {
  const { assessment: a, summary, subject_breakdown, results } = await api.get(`/assessments/${params.id}/report`);

  return el('div.page', {},
    el('a.small.muted', { href: '#/cms/reports', text: '← Back to all reports' }),
    el('div.page-head', { style: { marginTop: '12px' } },
      el('div.row.between.wrap', {},
        el('div', {},
          el('div.eyebrow', { text: a.category_name }),
          el('h1', { text: a.title }),
          el('p.muted', { text: `Total marks: ${a.total_marks} · Passing marks: ${a.passing_marks}` })
        ),
        el('div.row.wrap', {},
          el('button.btn.btn-primary', {
            text: 'Download PDF report ↓',
            onclick: () => api.download(`/assessments/${a.id}/report.pdf`, `assessment-${a.id}-report.pdf`).catch(e => toast(e.message, 'error'))
          }),
          el('button.btn.btn-accent', {
            text: 'Download Excel (.xlsx) ↓',
            onclick: () => api.download(`/assessments/${a.id}/report.xlsx`, `assessment-${a.id}-report.xlsx`).catch(e => toast(e.message, 'error'))
          })
        )
      )
    ),

    el('div.stat-strip', { style: { marginBottom: '22px' } },
      stat('Total attempts', String(summary.total_attempts), `${summary.unique_students} unique students`),
      stat('Highest marks', `${summary.highest_marks} / ${a.total_marks}`, `Lowest: ${summary.lowest_marks}`),
      stat('Average marks', `${summary.average_marks}`, `${summary.average_percentage}% average`, 'accent'),
      stat('Pass percentage', `${summary.pass_percentage}%`, `${summary.passed_count} passed`)
    ),

    subject_breakdown.length ? el('div.card', { style: { marginBottom: '22px' } },
      el('h2', { style: { marginBottom: '12px' }, text: 'Subject-wise performance' }),
      el('div.bars', {}, subject_breakdown.map(s => el('div.bar-row', {},
        el('span.small', { text: s.subject }),
        el('div.bar-track', {}, el('div.bar-fill', { style: { width: `${s.accuracy_pct}%` } })),
        el('span.mono.right.small', { text: `${s.accuracy_pct}%` })
      )))
    ) : null,

    el('div.card', {},
      el('h2', { style: { marginBottom: '12px' }, text: 'Student-wise results' }),
      results.length
        ? el('div.table-wrap', { style: { border: 0 } }, el('table', {},
          el('thead', {}, el('tr', {}, ['Student', 'Roll no', 'Department', 'Marks', '%', 'Result', 'Submitted', ''].map(h => el('th', { text: h })))),
          el('tbody', {}, results.map(r => el('tr', {},
            el('td', {}, person(r.student_id, r.student_name, el('div.name', { text: r.student_name }), el('div.tiny.muted', { text: r.student_email }))),
            el('td.mono.small', { text: r.roll_no || '—' }),
            el('td.small.muted', { text: r.department || '—' }),
            el('td.mono.small', { text: `${r.obtained_marks}/${r.total_marks}` }),
            el('td.mono.small', { text: `${r.percentage}%` }),
            el('td', {}, r.passed ? el('span.badge.badge-green', { text: 'Pass' }) : el('span.badge.badge-clay', { text: 'Fail' })),
            el('td.tiny.muted.nowrap', { text: dateTime(r.evaluated_at) }),
            el('td.right', {}, el('a.btn.btn-sm', { href: `#/assessments/results/${r.id}`, text: 'Inspect' }))
          )))
        ))
        : emptyState('📋', 'No student submissions yet', 'Results will appear here once students complete this assessment.')
    )
  );
}
