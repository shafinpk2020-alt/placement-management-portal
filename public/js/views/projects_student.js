import { api } from '../api.js';
import {
  el, field, input, select, textarea, readForm, toast, confirmAction,
  stat, emptyState, date, relative
} from '../ui.js';
import { navigate } from '../router.js';
import { state } from '../store.js';
import {
  projectStatusBadge, projectSummaryCard, screenshotGallery, renderTechBadges, authImage
} from '../components/project_media.js';

/* ==========================================================================
   Student Project Portfolio
   ========================================================================== */
export async function studentProjectsView() {
  const { projects } = await api.get('/projects/mine');

  const approved = projects.filter(p => p.verification_status === 'Approved').length;
  const pending = projects.filter(p => ['Pending Review', 'Under Review'].includes(p.verification_status)).length;
  const actionNeeded = projects.filter(p => ['Revision Required', 'Rejected'].includes(p.verification_status)).length;

  return el('div.page', {},
    el('div.page-head', {},
      el('div.row.between.wrap', {},
        el('div', {},
          el('h1', { text: 'My projects' }),
          el('p.muted', { text: 'Submit your work for review. Once approved, recruiters can see it on your profile.' })
        ),
        el('a.btn.btn-primary', { href: '#/projects/new', text: '+ Add new project' })
      )
    ),

    el('div.stat-strip', { style: { marginBottom: '20px' } },
      stat('Total projects', String(projects.length), 'In your portfolio'),
      stat('Approved', String(approved), 'Visible to recruiters', 'accent'),
      stat('In verification', String(pending), 'Pending / Under review'),
      stat('Needs attention', String(actionNeeded), 'Revision required or rejected')
    ),

    projects.length
      ? el('div.grid.grid-2', {}, projects.map(p => projectSummaryCard(p, {
        href: `#/projects/${p.id}`,
        actions: [
          el('a.btn.btn-sm', { href: `#/projects/${p.id}/edit`, text: 'Edit' }),
          el('button.btn.btn-sm.btn-danger', {
            text: 'Delete',
            onclick: () => confirmAction({
              title: `Delete "${p.title}"?`,
              message: 'This removes the project and its uploaded screenshots permanently.',
              confirmLabel: 'Delete',
              variant: 'danger',
              onConfirm: async () => {
                await api.del(`/projects/${p.id}`);
                toast('Project deleted.');
                navigate('/projects');
              }
            })
          })
        ]
      })))
      : emptyState('🚀', 'No projects showcased yet',
        'Add your GitHub repositories, live demos, screenshots, and contributions to stand out to recruiters.',
        el('a.btn.btn-primary', { href: '#/projects/new', text: '+ Submit first project', style: { marginTop: '12px' } }))
  );
}

/* ==========================================================================
   Create / Edit Project + Screenshot Manager
   ========================================================================== */
export async function projectEditorView({ params }) {
  const editing = !!params?.id;
  const meta = await api.get('/projects/meta');
  let project = {};
  if (editing) {
    const res = await api.get(`/projects/${params.id}`);
    project = res.project;
  }

  const form = el('div.card');
  const typeSel = select('project_type', [
    ['individual', 'Individual project'],
    ['team', 'Team project']
  ], project.project_type || 'individual');

  const teamWrap = el('div.form-grid', {},
    field('Team size', input('team_size', { type: 'number', min: '2', value: project.team_size > 1 ? project.team_size : 2 })),
    field('Team members', input('team_members', { value: project.team_members || '', placeholder: 'Names or roles of teammates' }))
  );

  function syncTeam() {
    teamWrap.classList.toggle('hidden', typeSel.value !== 'team');
  }
  typeSel.addEventListener('change', syncTeam);
  syncTeam();

  const imgHost = el('div');
  const fileInput = el('input', { type: 'file', accept: '.png,.jpg,.jpeg,.webp,.gif', multiple: true, style: { display: 'none' } });
  const captionBox = input('img_caption', { placeholder: 'Optional caption for uploaded screenshots' });

  let currentImages = project.images || [];

  function renderImages() {
    if (!editing) {
      imgHost.replaceChildren(el('p.small.muted', { text: 'Save the project first to upload screenshots (or attach images right after clicking save).' }));
      return;
    }
    imgHost.replaceChildren(
      el('div.row.wrap', { style: { marginBottom: '12px' } },
        captionBox,
        el('button.btn.btn-sm.btn-primary', { type: 'button', text: '+ Upload screenshots', onclick: () => fileInput.click() }),
        fileInput
      ),
      currentImages.length
        ? el('div.proj-gallery', {}, currentImages.map(img =>
          el('div.proj-thumb-card', { style: { cursor: 'default' } },
            authImage(img.url, img.caption || img.file_name || 'Screenshot', { class: 'proj-thumb-img' }),
            el('div.row.between', { style: { padding: '6px 8px' } },
              el('span.tiny.muted.ellipsis', { text: img.caption || img.file_name || 'Screenshot' }),
              el('button.btn.btn-sm.btn-danger', {
                type: 'button', text: '✕', title: 'Remove screenshot', 'aria-label': 'Remove screenshot',
                onclick: () => confirmAction({
                  title: 'Remove this screenshot?',
                  message: 'The image is deleted from your project.',
                  confirmLabel: 'Remove', variant: 'danger',
                  onConfirm: async () => {
                    try {
                      await api.del(`/projects/${project.id}/images/${img.id}`);
                      currentImages = currentImages.filter(i => i.id !== img.id);
                      renderImages();
                      toast('Screenshot removed.');
                    } catch (e) { toast(e.message, 'error'); }
                  }
                })
              })
            )
          )
        ))
        : el('p.small.muted', { text: 'No screenshots uploaded yet (PNG, JPG, WEBP, GIF — max 8).' })
    );
  }

  fileInput.addEventListener('change', async () => {
    const files = [...fileInput.files];
    if (!files.length) return;
    const fd = new FormData();
    files.forEach(f => fd.append('images', f));
    if (captionBox.value.trim()) fd.append('caption', captionBox.value.trim());
    try {
      const r = await api.uploadForm(`/projects/${project.id}/images`, fd, 'POST');
      currentImages = [...currentImages, ...(r.images || [])];
      captionBox.value = '';
      fileInput.value = '';
      renderImages();
      toast(r.message);
    } catch (e) { toast(e.message, 'error'); }
  });

  renderImages();

  const saveBtn = el('button.btn.btn-primary', {
    type: 'button',
    text: editing ? 'Save project changes' : 'Submit project for verification',
    onclick: async () => {
      const b = readForm(form);
      if (!b.title?.trim() || !b.description?.trim()) {
        return toast('Project title and description are required.', 'error');
      }
      saveBtn.disabled = true;
      saveBtn.textContent = 'Saving…';
      try {
        if (editing) {
          const r = await api.put(`/projects/${project.id}`, b);
          toast(r.message);
          navigate(`/projects/${project.id}`);
        } else {
          const r = await api.post('/projects', b);
          toast(r.message + ' You can now upload screenshots.');
          navigate(`/projects/${r.id}/edit`);
        }
      } catch (e) {
        toast(e.message, 'error');
      } finally {
        saveBtn.disabled = false;
        saveBtn.textContent = editing ? 'Save project changes' : 'Submit project for verification';
      }
    }
  });

  form.append(...[
    editing && project.verification_status === 'Approved'
      ? el('div.notice.notice-warn', { style: { marginBottom: '14px' },
          text: 'Note: editing an approved project moves it back to pending review until a placement officer re-verifies the updates.' })
      : null,
    el('div.fieldset-title', { text: 'Project identity' }),
    el('div.form-grid', {},
      el('div.full', {}, field('Project title *', input('title', { value: project.title || '', placeholder: 'e.g. Campus Placement Analytics Platform' }))),
      field('Category *', select('category', meta.categories, project.category || meta.categories[0])),
      field('Completion date', input('completion_date', { type: 'date', value: project.completion_date || '' })),
      field('Project type', typeSel)
    ),
    teamWrap,
    el('div.fieldset-title', { text: 'Technical stack and links' }),
    el('div.form-grid', {},
      field('Programming languages', input('languages', { value: (project.languages || []).join(', '), placeholder: 'Python, JavaScript, SQL' }), 'Comma-separated'),
      field('Frameworks and technologies', input('technologies', { value: (project.technologies || []).join(', '), placeholder: 'Node.js, Express, SQLite, React' }), 'Comma-separated'),
      field('GitHub repository URL', input('github_url', { type: 'url', value: project.github_url || '', placeholder: 'https://github.com/username/repo' })),
      field('Live project / demo URL', input('live_demo_url', { type: 'url', value: project.live_demo_url || '', placeholder: 'https://your-demo.example.com' }))
    ),
    el('div.fieldset-title', { text: 'Description and responsibilities' }),
    field('Project description *', textarea('description', { value: project.description || '', placeholder: 'Explain the problem solved, architecture, key features, and measurable impact.' })),
    field('Your contribution and responsibilities', textarea('contribution', { value: project.contribution || '', placeholder: 'Describe your specific modules, architecture decisions, and responsibilities.' })),
    el('div.row', { style: { marginTop: '14px' } },
      saveBtn,
      el('a.btn.btn-ghost', { href: editing ? `#/projects/${project.id}` : '#/projects', text: 'Cancel' })
    )
  ].filter(Boolean));

  return el('div.page', {},
    el('a.small.muted', { href: '#/projects', text: '← Back to my projects' }),
    el('div.page-head', { style: { marginTop: '12px' } },
      el('div.eyebrow', { text: editing ? 'Edit project' : 'New submission' }),
      el('h1', { text: editing ? project.title : 'Submit a project' }),
      el('p.muted', { text: editing ? 'Update the details, links and screenshots for this project.' : 'Tell reviewers what you built, how you built it and where to see it.' })
    ),
    el('div.stack-lg', {},
      form,
      el('div.card', {},
        el('div.card-head', {}, el('h2', { text: 'Project screenshots' })),
        imgHost
      )
    )
  );
}

/* ==========================================================================
   Student Project Detail & Review History
   ========================================================================== */
export async function studentProjectDetailView({ params }) {
  const { project: p, reviews } = await api.get(`/projects/${params.id}`);

  return el('div.page', {},
    state.user?.role === 'student'
      ? el('a.small.muted', { href: '#/projects', text: '← Back to my projects' })
      : el('a.small.muted', { href: '#/cms/projects', text: '← Back to project verification' }),
    el('div.page-head', { style: { marginTop: '12px' } },
      el('div.row.between.wrap', {},
        el('div', {},
          el('div.row.wrap', {},
            el('h1', { text: p.title }),
            projectStatusBadge(p.verification_status),
            p.github_verified ? el('span.badge.badge-green', { text: '✓ GitHub verified' }) : null
          ),
          el('div.small.muted', { style: { marginTop: '6px' },
            text: `${p.category} · ${p.project_type === 'team' ? `Team (${p.team_size})` : 'Individual'}${p.completion_date ? ` · Completed ${date(p.completion_date)}` : ''}` })
        ),
        el('div.row', {},
          el('a.btn', { href: `#/projects/${p.id}/edit`, text: 'Edit and screenshots' }),
          p.github_url ? el('a.btn', { href: p.github_url, target: '_blank', rel: 'noopener', text: 'GitHub repo ↗' }) : null,
          p.live_demo_url ? el('a.btn.btn-primary', { href: p.live_demo_url, target: '_blank', rel: 'noopener', text: 'Live demo ↗' }) : null
        )
      )
    ),

    p.officer_feedback ? el(`div.notice.${p.verification_status === 'Approved' ? 'notice-info' : 'notice-warn'}`, { style: { marginBottom: '18px' } },
      el('strong', { text: 'Placement officer feedback: ' }), p.officer_feedback
    ) : null,

    el('div.grid.grid-side', {},
      el('div.stack-lg', {},
        el('div.card', {},
          el('h2', { style: { marginBottom: '12px' }, text: 'Screenshots' }),
          screenshotGallery(p.images || [])
        ),
        el('div.card', {},
          el('h2', { style: { marginBottom: '8px' }, text: 'Project description' }),
          el('p', { style: { whiteSpace: 'pre-wrap', margin: 0 }, text: p.description })
        ),
        p.contribution ? el('div.card', {},
          el('h2', { style: { marginBottom: '8px' }, text: 'My contribution and responsibilities' }),
          el('p.muted', { style: { whiteSpace: 'pre-wrap', margin: 0 }, text: p.contribution })
        ) : null
      ),
      el('div.stack', {},
        el('div.card', {},
          el('h3', { style: { marginBottom: '10px' }, text: 'Technologies and languages' }),
          renderTechBadges(p.languages || [], p.technologies || [])
        ),
        p.project_type === 'team' && p.team_members ? el('div.card', {},
          el('h3', { style: { marginBottom: '6px' }, text: 'Team members' }),
          el('p.small.muted', { style: { margin: 0 }, text: p.team_members })
        ) : null,
        el('div.card', {},
          el('h3', { style: { marginBottom: '12px' }, text: 'Verification timeline' }),
          reviews.length
            ? el('ul.log', {}, reviews.map(r => el('li', {},
              el('div.when', { text: relative(r.created_at) }),
              el('div.small', { style: { fontWeight: '600' }, text: r.to_status }),
              r.feedback ? el('div.small.muted', { text: r.feedback }) : null,
              r.reviewer_name ? el('div.tiny.faint', { text: `by ${r.reviewer_name}` }) : null
            )))
            : el('p.small.muted', { text: 'Submitted for verification.' })
        )
      )
    )
  );
}
