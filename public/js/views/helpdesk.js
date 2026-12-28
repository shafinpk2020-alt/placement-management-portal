import { api } from '../api.js';
import {
  el, field, input, select, textarea, toast, modal, stat, emptyState,
  dateTime, relative, icon
} from '../ui.js';
import { state } from '../store.js';
import { avatar, person } from '../photo.js';
import { navigate } from '../router.js';
import { pagedList } from '../components/paged_list.js';

const STATUS_BADGE_MAP = {
  Open: ['badge-ochre', 'Open'],
  Pending: ['badge-navy', 'Pending'],
  'In Progress': ['badge-ochre', 'In progress'],
  Resolved: ['badge-green', 'Resolved'],
  Closed: ['badge', 'Closed']
};

const PRIORITY_BADGE_MAP = {
  Low: ['badge', 'Low'],
  Medium: ['badge-ink', 'Medium'],
  High: ['badge-ochre', 'High'],
  Urgent: ['badge-clay', 'Urgent']
};

export function ticketStatusBadge(status) {
  const [cls, label] = STATUS_BADGE_MAP[status] || ['badge', status];
  return el(`span.badge.${cls}`, { text: label });
}

export function ticketPriorityBadge(priority) {
  const [cls, label] = PRIORITY_BADGE_MAP[priority] || ['badge', priority];
  return el(`span.badge.${cls}`, { text: label });
}

/* Where a ticket stands. 'Pending' means staff are waiting on something, so it
   sits at the same point as 'In Progress'. */
const TICKET_STEPS = ['Raised', 'Being worked on', 'Resolved', 'Closed'];
function ticketRail(status) {
  const at = { Open: 0, Pending: 1, 'In Progress': 1, Resolved: 2, Closed: 3 }[status] ?? 0;
  return el('div.rail', { role: 'img', 'aria-label': `Ticket status: ${status}` }, TICKET_STEPS.map((label, i) => {
    const state = i < at || (i === at && at === 3) ? 'done' : i === at ? 'current' : '';
    return el('div.rail-step', { class: state },
      el('span.rail-dot', {}, icon(state === 'done' ? 'check' : 'dot')),
      el('div.rail-label', { text: i === 1 && status === 'Pending' ? 'Pending' : label })
    );
  }));
}

function formatBytes(bytes) {
  const n = Number(bytes || 0);
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

/* ==========================================================================
   Student Help Desk View (#/helpdesk)
   ========================================================================== */
export async function studentHelpDeskView({ query = {} }) {
  const [meta, data] = await Promise.all([
    api.get('/helpdesk/meta'),
    api.get('/helpdesk/my-tickets')
  ]);

  let tickets = data.tickets || [];
  let summary = data.summary || {};

  const filters = {
    q: query.q || '',
    status: query.status || '',
    priority: query.priority || '',
    category: query.category || ''
  };

  const listHost = el('div');
  const statsHost = el('div');

  function renderStats(s) {
    statsHost.replaceChildren(
      el('div.stat-strip', { style: { marginBottom: '20px' } },
        stat('Total tickets', String(s.total || 0), 'All submitted requests'),
        stat('Unresolved', String(s.unresolved || 0), `${s.open || 0} open · ${s.in_progress || 0} in progress · ${s.pending || 0} pending`, 'accent'),
        stat('Resolved', String(s.resolved || 0), 'Awaiting your feedback'),
        stat('Closed', String(s.closed || 0), 'Completed support cases')
      )
    );
  }

  function renderTickets(rows) {
    listHost.replaceChildren(
      rows.length
        ? el('div.table-wrap', {}, el('table', {},
          el('thead', {}, el('tr', {},
            ['Ticket ID', 'Subject and category', 'Priority', 'Status', 'Assigned to', 'Activity', 'Updated'].map(h => el('th', { text: h }))
          )),
          el('tbody', {}, rows.map(t => el('tr', {
            style: { cursor: 'pointer' },
            onclick: () => navigate(`/helpdesk/${t.id}`)
          },
            el('td.mono.small', {}, el('strong', { text: t.ticket_code })),
            el('td', {},
              el('a.name', { href: `#/helpdesk/${t.id}`, text: t.subject, onclick: (e) => e.stopPropagation() }),
              el('div.tiny.muted', {
                text: `${t.category}${t.company_name ? ` · ${t.company_name}` : ''}`
              })
            ),
            el('td', {}, ticketPriorityBadge(t.priority)),
            el('td', {}, ticketStatusBadge(t.status)),
            el('td.small', {}, t.assigned_name ? person(t.assigned_to, t.assigned_name, el('span', { text: t.assigned_name })) : 'Placement cell queue'),
            el('td.tiny.muted', {
              text: `${t.message_count} message${t.message_count === 1 ? '' : 's'} · ${t.attachment_count} file${t.attachment_count === 1 ? '' : 's'}${t.feedback_rating ? ` · ★ ${t.feedback_rating}/5` : ''}`
            }),
            el('td.tiny.muted.nowrap', { text: relative(t.updated_at) })
          )))
        ))
        : emptyState('🎫', 'No support tickets found',
          'Submit a ticket for placement drive questions, eligibility checks, resume issues, or portal bugs.',
          el('button.btn.btn-primary', { text: '+ Create support ticket', style: { marginTop: '12px' }, onclick: openCreateModal }))
    );
  }

  async function refreshList() {
    const qs = new URLSearchParams();
    Object.entries(filters).forEach(([k, v]) => { if (v) qs.set(k, v); });
    const res = await api.get(`/helpdesk/my-tickets${qs.toString() ? '?' + qs.toString() : ''}`);
    tickets = res.tickets || [];
    summary = res.summary || {};
    renderStats(summary);
    renderTickets(tickets);
  }

  function openCreateModal() {
    const subjectBox = input('subject', { placeholder: 'e.g. Unable to apply for Infopark Works drive' });
    const catSelect = select('category', meta.categories, meta.categories[0]);
    const prioSelect = select('priority', meta.priorities, 'Medium');
    const driveSelect = select('related_drive_id',
      [['', 'None, general question'], ...(meta.drives || []).map(d => [String(d.id), `${d.company_name} — ${d.title}`])],
      ''
    );
    const descBox = textarea('description', {
      rows: 5,
      placeholder: 'Describe your issue clearly (include drive name, error message, or steps to reproduce)…'
    });
    const fileInput = el('input', {
      type: 'file',
      multiple: true,
      accept: '.png,.jpg,.jpeg,.webp,.gif,.pdf,.doc,.docx,.txt'
    });
    const aiTipBox = el('div.notice.notice-info.hidden');

    const suggestBtn = el('button.btn.btn-sm', {
      type: 'button',
      text: '✨ Suggest category and priority',
      onclick: async () => {
        if (!subjectBox.value.trim() && !descBox.value.trim()) {
          return toast('Enter a subject or description first so AI can suggest category and priority.', 'error');
        }
        suggestBtn.disabled = true;
        try {
          const s = await api.post('/helpdesk/ai-suggest', {
            subject: subjectBox.value,
            description: descBox.value
          });
          if (s.category) catSelect.value = s.category;
          if (s.priority) prioSelect.value = s.priority;
          aiTipBox.textContent = `AI suggestion: ${s.category} (${s.priority} priority). ${s.tip}`;
          aiTipBox.classList.remove('hidden');
        } catch (e) {
          toast(e.message, 'error');
        } finally {
          suggestBtn.disabled = false;
        }
      }
    });

    modal({
      title: 'Raise a support ticket',
      width: '660px',
      body: el('div.stack', {},
        el('div.row.between.wrap', {},
          el('span.small.muted', { text: 'Describe the problem and we will suggest where it belongs.' }),
          suggestBtn
        ),
        aiTipBox,
        field('Subject *', subjectBox),
        el('div.form-grid', {},
          field('Complaint category *', catSelect),
          field('Priority *', prioSelect),
          el('div.full', {}, field('Related placement drive (optional)', driveSelect))
        ),
        field('Description *', descBox),
        field('Screenshots or documents (optional)',
          fileInput,
          'Up to 4 files, 5 MB each: images, PDF, Word or text.')
      ),
      actions: [
        { label: 'Cancel' },
        {
          label: 'Submit ticket',
          variant: 'primary',
          onClick: async () => {
            if (fileInput.files.length > 4) {
              toast('You can attach up to 4 files at once.', 'error');
              return false;
            }
            const fd = new FormData();
            fd.append('subject', subjectBox.value.trim());
            fd.append('category', catSelect.value);
            fd.append('priority', prioSelect.value);
            if (driveSelect.value) fd.append('related_drive_id', driveSelect.value);
            fd.append('description', descBox.value.trim());
            for (const f of fileInput.files) fd.append('attachments', f);

            try {
              const res = await api.uploadForm('/helpdesk/tickets', fd);
              toast(res.message);
              await refreshList();
              if (res.ticket?.id) navigate(`/helpdesk/${res.ticket.id}`);
            } catch (e) {
              toast(e.message, 'error');
              return false;
            }
          }
        }
      ]
    });
  }

  if (query.new === '1') {
    setTimeout(openCreateModal, 20);
  }

  const searchBox = input('q', { value: filters.q, type: 'search', placeholder: 'Search ticket ID or subject…', 'aria-label': 'Search tickets' });
  const statusFilter = select('status', [['', 'All statuses'], ...meta.statuses.map(s => [s, s])], filters.status);
  const prioFilter = select('priority', [['', 'All priorities'], ...meta.priorities.map(p => [p, p])], filters.priority);
  const catFilter = select('category', [['', 'All categories'], ...meta.categories.map(c => [c, c])], filters.category);

  const applyFilters = () => {
    filters.q = searchBox.value.trim();
    filters.status = statusFilter.value;
    filters.priority = prioFilter.value;
    filters.category = catFilter.value;
    refreshList().catch(e => toast(e.message, 'error'));
  };

  searchBox.addEventListener('keydown', (e) => { if (e.key === 'Enter') applyFilters(); });
  [statusFilter, prioFilter, catFilter].forEach(ctrl => ctrl.addEventListener('change', applyFilters));

  renderStats(summary);
  renderTickets(tickets);

  return el('div.page', {},
    el('div.page-head', {},
      el('div.row.between.wrap', {},
        el('div', {},
          el('h1', { text: 'AI help desk' }),
          el('p.muted', { text: 'Report a problem or ask the placement cell a question, then follow the reply here.' })
        ),
        el('button.btn.btn-primary', { text: '+ Raise support ticket', onclick: openCreateModal })
      )
    ),
    statsHost,
    el('div.filters', { style: { marginBottom: '16px' } },
      searchBox,
      statusFilter,
      prioFilter,
      catFilter,
      el('button.btn', { text: 'Search', onclick: applyFilters })
    ),
    listHost
  );
}

/* ==========================================================================
   Ticket Detail & Conversation View (#/helpdesk/:id) — Student / Admin / Officer
   ========================================================================== */
export async function ticketDetailView({ params }) {
  const isStaff = state.user.role === 'admin' || state.user.role === 'officer';
  const [meta, data, manageStaffRes] = await Promise.all([
    api.get('/helpdesk/meta'),
    api.get(`/helpdesk/tickets/${params.id}`),
    isStaff ? api.get('/helpdesk/manage/tickets?limit=1&page=1&page_size=10').catch(() => ({ staff: [] })) : Promise.resolve({ staff: [] })
  ]);

  const t = data.ticket;
  const messages = data.messages || [];
  const attachments = data.attachments || [];
  const feedback = data.feedback;
  const stuInfo = data.student_info;
  const staffList = manageStaffRes.staff || [];

  const attByMsg = new Map();
  for (const a of attachments) {
    const key = a.message_id || 0;
    if (!attByMsg.has(key)) attByMsg.set(key, []);
    attByMsg.get(key).push(a);
  }

  const replyBox = textarea('reply', {
    rows: 3,
    placeholder: isStaff
      ? 'Write a helpful response to the student…'
      : 'Write a follow-up message or reply to the placement cell…'
  });
  const replyFiles = el('input', {
    type: 'file',
    multiple: true,
    accept: '.png,.jpg,.jpeg,.webp,.gif,.pdf,.doc,.docx,.txt'
  });

  const sendReplyBtn = el('button.btn.btn-primary', {
    text: 'Send reply',
    onclick: async () => {
      if (!replyBox.value.trim() && !replyFiles.files.length) {
        return toast('Enter a reply message or attach a file.', 'error');
      }
      if (replyFiles.files.length > 4) {
        return toast('Attach up to 4 files per reply.', 'error');
      }
      sendReplyBtn.disabled = true;
      try {
        const fd = new FormData();
        fd.append('message', replyBox.value.trim());
        for (const f of replyFiles.files) fd.append('attachments', f);
        await api.uploadForm(`/helpdesk/tickets/${t.id}/reply`, fd);
        toast('Reply posted.');
        navigate(`/helpdesk/${t.id}`);
      } catch (e) {
        toast(e.message, 'error');
        sendReplyBtn.disabled = false;
      }
    }
  });

  const aiDraftBtn = isStaff ? el('button.btn.btn-sm', {
    type: 'button',
    text: '✨ AI draft reply',
    onclick: async () => {
      aiDraftBtn.disabled = true;
      try {
        const res = await api.post(`/helpdesk/manage/tickets/${t.id}/ai-draft`, {});
        replyBox.value = res.draft || '';
        replyBox.focus();
      } catch (e) {
        toast(e.message, 'error');
      } finally {
        aiDraftBtn.disabled = false;
      }
    }
  }) : null;

  /* Student feedback widget (after Resolved or Closed) */
  let feedbackCard = null;
  if (!isStaff && ['Resolved', 'Closed'].includes(t.status)) {
    let selectedRating = feedback?.rating || 5;
    const commentBox = textarea('comment', {
      rows: 2,
      value: feedback?.comment || '',
      placeholder: 'Share how helpful the resolution was (optional)…'
    });
    const starBtns = [1, 2, 3, 4, 5].map(n => el('button.star-btn', {
      type: 'button',
      class: n <= selectedRating ? 'on' : '',
      'aria-label': `${n} star${n === 1 ? '' : 's'}`,
      'aria-pressed': String(n === selectedRating),
      onclick: () => {
        selectedRating = n;
        starBtns.forEach((b, idx) => {
          b.classList.toggle('on', idx + 1 <= selectedRating);
          b.setAttribute('aria-pressed', String(idx + 1 === selectedRating));
        });
        starNote.textContent = `${n} out of 5`;
      }
    }, icon('star-fill')));
    const starNote = el('span.small.muted', { text: `${selectedRating} out of 5` });

    feedbackCard = el('div.card', { style: { marginTop: '18px' } },
      el('div.card-head', {},
        el('h2', { text: feedback ? 'Your feedback' : 'How did we do?' }),
        feedback ? el('span.badge.badge-green', { text: `Rated ${feedback.rating}/5` }) : null
      ),
      el('div.row', { style: { gap: '4px', marginBottom: '10px' } }, starBtns, starNote),
      field('Comments', commentBox),
      el('button.btn.btn-primary.btn-sm', {
        text: feedback ? 'Update feedback' : 'Submit feedback',
        onclick: async () => {
          try {
            const res = await api.post(`/helpdesk/tickets/${t.id}/feedback`, {
              rating: selectedRating,
              comment: commentBox.value.trim()
            });
            toast(res.message);
            navigate(`/helpdesk/${t.id}`);
          } catch (e) {
            toast(e.message, 'error');
          }
        }
      })
    );
  }

  /* Staff Management Controls Sidebar */
  let staffControls = null;
  if (isStaff) {
    const statusSel = select('status', meta.statuses, t.status);
    const prioSel = select('priority', meta.priorities, t.priority);
    const assignSel = select('assigned_to',
      [['', 'Unassigned'], ...staffList.map(s => [String(s.id), `${s.name} (${s.role})`])],
      t.assigned_to ? String(t.assigned_to) : ''
    );
    const resBox = textarea('resolution_summary', {
      rows: 3,
      value: t.resolution_summary || '',
      placeholder: 'Optional resolution note visible to the student…'
    });

    staffControls = el('div.card', {},
      el('div.card-head', {}, el('h2', { text: 'Manage ticket' })),
      el('div.stack', {},
        field('Status', statusSel),
        field('Priority', prioSel),
        field('Assign officer / admin', assignSel),
        field('Resolution summary', resBox),
        el('button.btn.btn-primary.btn-block', {
          text: 'Save ticket updates',
          onclick: async () => {
            try {
              const res = await api.patch(`/helpdesk/manage/tickets/${t.id}`, {
                status: statusSel.value,
                priority: prioSel.value,
                assigned_to: assignSel.value || null,
                resolution_summary: resBox.value.trim()
              });
              toast(res.message);
              navigate(`/helpdesk/${t.id}`);
            } catch (e) {
              toast(e.message, 'error');
            }
          }
        })
      )
    );
  }

  return el('div.page', {},
    el('div.page-head', {},
      el('div.row.between.wrap', {},
        el('div', {},
          el('div.row', { style: { gap: '8px', marginBottom: '6px' } },
            el('a.small.muted', { href: isStaff ? '#/helpdesk-manage' : '#/helpdesk', text: '← Back to help desk' }),
            el('span.mono.small.muted', { text: t.ticket_code })
          ),
          el('h1', { text: t.subject }),
          el('div.row.wrap', { style: { gap: '8px', marginTop: '8px' } },
            ticketStatusBadge(t.status),
            ticketPriorityBadge(t.priority),
            el('span.badge', { text: t.category }),
            t.company_name ? el('span.badge.badge-ink', { text: `${t.company_name} · ${t.drive_title}` }) : null
          )
        )
      )
    ),

    el('div.card.card-tight', { style: { marginBottom: '18px' } }, ticketRail(t.status)),

    t.resolution_summary ? el('div.notice.notice-info', { style: { marginBottom: '18px' } },
      el('strong', { text: 'Resolution summary: ' }),
      el('span', { text: t.resolution_summary })
    ) : null,

    el('div.grid.grid-side', {},
      el('div.stack-lg', {},
        el('div.card', {},
          el('div.card-head', {},
            el('h2', { text: 'Conversation' }),
            el('span.small.muted', { text: `${messages.length} entr${messages.length === 1 ? 'y' : 'ies'}` })
          ),
          el('div.hd-thread', {}, messages.map(m => {
            if (m.is_system_event || m.sender_role === 'system') {
              return el('div.hd-sys-event', {},
                el('span.tiny.muted', { text: `${m.message} · ${dateTime(m.created_at)}` })
              );
            }
            const mine = m.sender_id === state.user.id;
            const roleTag = m.sender_role === 'student' ? 'Student' : m.sender_role === 'officer' ? 'Officer' : 'Admin';
            const msgAtts = attByMsg.get(m.id) || [];

            return el(`div.hd-msg${mine ? '.mine' : ''}`, {},
              el('div.hd-msg-head', {},
                el('div.row', { style: { gap: '8px' } },
                  avatar(m.sender_role === 'admin' ? null : m.sender_id, m.sender_name || roleTag, 'div.avatar.avatar-sm'),
                  el('strong.small', { text: m.sender_name || roleTag }),
                  el('span.badge', { text: roleTag })
                ),
                el('span.tiny.muted', { text: dateTime(m.created_at) })
              ),
              el('div.hd-msg-body', { text: m.message }),
              msgAtts.length ? el('div.hd-att-list', {}, msgAtts.map(a =>
                el('button.btn.btn-sm', {
                  type: 'button',
                  text: `📎 ${a.file_name} (${formatBytes(a.file_size)})`,
                  onclick: () => api.download(`/helpdesk/attachments/${a.id}`, a.file_name).catch(e => toast(e.message, 'error'))
                })
              )) : null
            );
          })),

          (t.status === 'Closed' && !isStaff)
            ? el('div.notice.notice-info', { style: { marginTop: '14px' }, text: 'This ticket is closed. Raise a new ticket if you need further assistance.' })
            : el('div.stack', { style: { marginTop: '18px', paddingTop: '14px', borderTop: '1px solid var(--line-soft)' } },
              el('div.row.between.wrap', {},
                el('strong.small', { text: 'Post a reply' }),
                aiDraftBtn
              ),
              replyBox,
              el('div.row.between.wrap', {},
                replyFiles,
                sendReplyBtn
              )
            )
        ),
        feedbackCard
      ),

      el('div.stack', {},
        staffControls,
        el('div.card', {},
          el('div.card-head', {}, el('h2', { text: 'Ticket details' })),
          el('div.stack-sm', {},
            el('div.row.between', {}, el('span.small.muted', { text: 'Ticket ID' }), el('strong.mono.small', { text: t.ticket_code })),
            el('div.row.between', {}, el('span.small.muted', { text: 'Status' }), ticketStatusBadge(t.status)),
            el('div.row.between', {}, el('span.small.muted', { text: 'Priority' }), ticketPriorityBadge(t.priority)),
            el('div.row.between', {}, el('span.small.muted', { text: 'Assigned to' }), t.assigned_name ? person(t.assigned_to, t.assigned_name, el('span.small', { text: t.assigned_name })) : el('span.small', { text: 'Unassigned' })),
            el('div.row.between', {}, el('span.small.muted', { text: 'Created' }), el('span.tiny.muted', { text: dateTime(t.created_at) })),
            el('div.row.between', {}, el('span.small.muted', { text: 'Last updated' }), el('span.tiny.muted', { text: dateTime(t.updated_at) })),
            t.resolved_at ? el('div.row.between', {}, el('span.small.muted', { text: 'Resolved at' }), el('span.tiny.muted', { text: dateTime(t.resolved_at) })) : null
          )
        ),
        attachments.length ? el('div.card', {},
          el('div.card-head', {}, el('h2', { text: `Attachments (${attachments.length})` })),
          el('div.stack-sm', {}, attachments.map(a =>
            el('button.btn.btn-sm.btn-block', {
              type: 'button',
              style: { justifyContent: 'space-between' },
              onclick: () => api.download(`/helpdesk/attachments/${a.id}`, a.file_name).catch(e => toast(e.message, 'error'))
            },
              el('span.ellipsis', { text: `📎 ${a.file_name}` }),
              el('span.tiny.muted', { text: formatBytes(a.file_size) })
            )
          ))
        ) : null,
        (isStaff && stuInfo) ? el('div.card', {},
          el('div.card-head', {}, el('h2', { text: 'Student information' })),
          el('div.stack-sm', {},
            el('div.row.between', {}, el('span.small.muted', { text: 'Name' }), el('strong.small', { text: stuInfo.name })),
            el('div.row.between', {}, el('span.small.muted', { text: 'Roll no' }), el('span.mono.small', { text: stuInfo.roll_no || '—' })),
            el('div.row.between', {}, el('span.small.muted', { text: 'Department' }), el('span.small', { text: stuInfo.department || '—' })),
            el('div.row.between', {}, el('span.small.muted', { text: 'Programme / batch' }), el('span.small', { text: `${stuInfo.programme || '—'} · ${stuInfo.batch_year || '—'}` })),
            el('div.row.between', {}, el('span.small.muted', { text: 'CGPA / backlogs' }), el('span.mono.small', { text: `${stuInfo.cgpa ?? '—'} · ${stuInfo.backlogs_active ?? 0} active` })),
            el('div.row.between', {}, el('span.small.muted', { text: 'Applications' }), el('span.mono.small', { text: String(stuInfo.applications_count ?? 0) })),
            el('div.row.between', {}, el('span.small.muted', { text: 'Email' }), el('span.tiny', { text: stuInfo.email })),
            stuInfo.phone ? el('div.row.between', {}, el('span.small.muted', { text: 'Phone' }), el('span.tiny', { text: stuInfo.phone })) : null
          )
        ) : null,
        (isStaff && feedback) ? el('div.card', {},
          el('div.card-head', {}, el('h2', { text: 'Student feedback' })),
          el('div.row', { style: { gap: '6px', marginBottom: '6px' } },
            el('span.badge.badge-green', { text: `★ ${feedback.rating}/5` }),
            el('span.tiny.muted', { text: dateTime(feedback.created_at) })
          ),
          el('p.small.muted', { text: feedback.comment || 'No written comment provided.' })
        ) : null
      )
    )
  );
}

/* ==========================================================================
   Admin & Placement Officer Help Desk Management (#/helpdesk-manage)
   ========================================================================== */
export async function manageHelpDeskView({ query = {} }) {
  if (query.ticket) {
    return ticketDetailView({ params: { id: query.ticket } });
  }

  const meta = await api.get('/helpdesk/meta');

  const filters = {
    q: query.q || '',
    status: query.status || '',
    priority: query.priority || '',
    category: query.category || '',
    assigned_to: query.assigned_to || ''
  };

  const statsHost = el('div');
  const tableHost = el('div');

  function renderStats(s) {
    const maxCat = Math.max(1, ...(s.by_category || []).map(c => c.count));
    statsHost.replaceChildren(...[
      el('div.stat-strip', { style: { marginBottom: '16px' } },
        stat('Total tickets', String(s.total || 0), `${s.unassigned || 0} unassigned`),
        stat('Unresolved', String(s.unresolved || 0), `${s.open || 0} open · ${s.in_progress || 0} in progress · ${s.pending || 0} pending`, 'accent'),
        stat('Resolved and closed', String(s.resolved_total || 0), `${s.resolved || 0} resolved · ${s.closed || 0} closed`),
        stat('Urgent or high, open', String(s.urgent_open || 0), s.feedback_count ? `Avg rating: ${s.avg_rating}/5 (${s.feedback_count})` : 'No ratings yet')
      ),
      (s.by_category || []).length ? el('div.card', { style: { marginBottom: '20px' } },
        el('div.card-head', {}, el('h2', { text: 'Tickets by category' })),
        el('div.bars', {}, s.by_category.map(c => el('div.bar-row', {},
          el('span.small', { text: c.category }),
          el('div.bar-track', {}, el('div.bar-fill', { style: { width: `${Math.round((c.count / maxCat) * 100)}%` } })),
          el('span.mono.right.small', { text: `${c.count} (${c.unresolved} open)` })
        )))
      ) : null
    ].filter(Boolean));
  }

  const pages = pagedList(tableHost, {
    address: () => `/helpdesk/manage/tickets${currentQueryString()}`, rows: 'tickets',
    sorts: { 'Ticket ID': 'code', 'Subject and category': 'subject', Student: 'student', Priority: 'priority', Status: 'status', Assigned: 'assigned', Updated: 'updated' },
    after: (res) => { renderStats(res.stats || {}); listStaff(res.staff || []); },
    empty: () => emptyState('🎧', 'No matching support tickets', 'Try clearing search filters or wait for new student tickets.'),
    draw: (rows, _, table) => el('div.table-wrap', {}, el('table', table,
          el('thead', {}, el('tr', {},
            ['Ticket ID', 'Subject and category', 'Student', 'Priority', 'Status', 'Assigned', 'Updated', ''].map(h => el('th', { text: h }))
          )),
          el('tbody', {}, rows.map(t => el('tr', {},
            el('td.mono.small', {}, el('strong', { text: t.ticket_code })),
            el('td', {},
              el('a.name', { href: `#/helpdesk/${t.id}`, text: t.subject }),
              el('div.tiny.muted', { text: `${t.category} · ${t.message_count} message${t.message_count === 1 ? '' : 's'} · ${t.attachment_count} file${t.attachment_count === 1 ? '' : 's'}` })
            ),
            el('td', {}, person(t.student_id, t.student_name,
              el('div.small', { style: { fontWeight: '600' }, text: t.student_name }),
              el('div.tiny.muted', { text: `${t.roll_no || '—'} · ${t.department || '—'}` })
            )),
            el('td', {}, ticketPriorityBadge(t.priority)),
            el('td', {}, ticketStatusBadge(t.status)),
            el('td.small', {}, t.assigned_name ? person(t.assigned_to, t.assigned_name, el('span', { text: t.assigned_name })) : 'Unassigned'),
            el('td.tiny.muted.nowrap', { text: relative(t.updated_at) }),
            el('td.right.nowrap', {},
              el('button.btn.btn-sm.btn-primary', {
                text: 'Open',
                onclick: () => navigate(`/helpdesk/${t.id}`)
              })
            )
          )))
        ))
  });

  function currentQueryString() {
    const qs = new URLSearchParams();
    Object.entries(filters).forEach(([k, v]) => { if (v) qs.set(k, v); });
    return qs.toString() ? `?${qs.toString()}` : '';
  }

  const searchBox = input('q', { value: filters.q, type: 'search', placeholder: 'Search ticket ID, subject or student…', 'aria-label': 'Search tickets' });
  const statusFilter = select('status', [['', 'All statuses'], ...meta.statuses.map(s => [s, s])], filters.status);
  const prioFilter = select('priority', [['', 'All priorities'], ...meta.priorities.map(p => [p, p])], filters.priority);
  const catFilter = select('category', [['', 'All categories'], ...meta.categories.map(c => [c, c])], filters.category);
  const assignFilter = select('assigned_to',
    [['', 'All assignees'], ['unassigned', 'Unassigned only']],
    filters.assigned_to
  );
  function listStaff(staff) {
    if (assignFilter.options.length > 2) return;
    assignFilter.append(...staff.map(s => el('option', { value: String(s.id), text: s.name })));
    assignFilter.value = filters.assigned_to;
  }

  const applyFilters = () => {
    filters.q = searchBox.value.trim();
    filters.status = statusFilter.value;
    filters.priority = prioFilter.value;
    filters.category = catFilter.value;
    filters.assigned_to = assignFilter.value;
    pages.load();
  };

  searchBox.addEventListener('keydown', (e) => { if (e.key === 'Enter') applyFilters(); });
  [statusFilter, prioFilter, catFilter, assignFilter].forEach(c => c.addEventListener('change', applyFilters));

  pages.load();

  return el('div.page', {},
    el('div.page-head', {},
      el('div.row.between.wrap', {},
        el('div', {},
          el('h1', { text: 'Help desk tickets' }),
          el('p.muted', { text: 'Assign, prioritise and answer student questions and complaints.' })
        ),
        el('div.row.wrap', {},
          el('button.btn.btn-sm', {
            text: 'Export CSV report',
            onclick: () => api.download(`/helpdesk/manage/report.csv${currentQueryString()}`).catch(e => toast(e.message, 'error'))
          }),
          el('button.btn.btn-sm.btn-primary', {
            text: 'Export PDF report',
            onclick: () => api.download(`/helpdesk/manage/report.pdf${currentQueryString()}`).catch(e => toast(e.message, 'error'))
          })
        )
      )
    ),
    statsHost,
    el('div.filters', { style: { marginBottom: '16px' } },
      searchBox,
      statusFilter,
      prioFilter,
      catFilter,
      assignFilter,
      el('button.btn', { text: 'Search', onclick: applyFilters })
    ),
    tableHost
  );
}
