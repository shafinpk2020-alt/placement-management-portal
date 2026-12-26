import { el, icon, statusBadge, ctcRange, date, daysLeft } from '../ui.js';
import { companyLogo } from '../company.js';

/* ==========================================================================
   The eligibility ledger — the portal's signature element.
   A drive publishes its gates; the ledger shows, line by line, which ones
   this student clears and by how much. No guesswork before applying.
   ========================================================================== */
export function eligibilityLedger(elig, { compact = false } = {}) {
  if (!elig) return null;

  if (compact) {
    return el('div.gates', {},
      elig.checks.slice(0, 5).map(c =>
        el(`span.gate-chip.${c.ok ? 'ok' : 'no'}`, { text: `${c.ok ? '✓' : '✕'} ${c.label}` })
      )
    );
  }

  const cleared = elig.checks.filter(c => c.ok).length;

  return el(`div.ledger.${elig.eligible ? 'pass' : 'fail'}`, {},
    el('div.ledger-head', {},
      el('span.ledger-verdict', { text: elig.eligible ? 'You meet every criterion' : 'You do not meet all criteria' }),
      el('span.mono.tiny.muted', { style: { marginLeft: 'auto' }, text: `${cleared}/${elig.checks.length} cleared` })
    ),
    elig.checks.map(c => el(`div.ledger-row.${c.ok ? 'ok' : 'no'}`, {},
      el('span.tick', {}, icon(c.ok ? 'check-circle' : 'x')),
      el('span.gate', { text: c.label }),
      el('span.detail', { text: c.detail || '' })
    ))
  );
}

/* ==========================================================================
   Drive card
   ========================================================================== */
const daysNote = (left) => (left === 0 ? 'Closes today' : left === 1 ? '1 day left' : `${left} days left`);

export function driveCard(d, { role = 'student' } = {}) {
  const left = daysLeft(d.apply_deadline);
  const href = role === 'student' ? `#/drives/${d.id}` : `#/recruiter/drives/${d.id}`;

  const deadlineNote = d.apply_deadline
    ? (left === null ? null
      : left < 0 ? el('span.small.muted', { text: `Deadline was ${date(d.apply_deadline)}` })
        : left <= 3 ? el('span.badge.badge-clay', { text: daysNote(left) })
          : left <= 7 ? el('span.badge.badge-ochre', { text: daysNote(left) })
            : el('span.small.muted', { text: `Apply by ${date(d.apply_deadline)}` }))
    : null;

  return el('article.drive-card', {},
    el('div.row-top', {},
      companyLogo(d.company_name, d.company_logo),
      el('div.grow', {},
        el('h3', {}, el('a', { href, text: d.title })),
        el('div.company-line', { text: d.company_name + (d.company_verified ? ' · verified' : '') })
      ),
      d.my_status ? statusBadge(d.my_status) : statusBadge(d.status)
    ),

    el('div.meta-row', {},
      el('span', {}, '💼 ', el('b', { text: d.role_type === 'internship' ? 'Internship' : d.role_type === 'intern+ppo' ? 'Intern + PPO' : 'Full time' })),
      el('span', {}, '📍 ', el('b', { text: d.location || 'Not stated' })),
      el('span', {}, '💰 ', el('b', { text: ctcRange(d) })),
      d.openings ? el('span', {}, '🎯 ', el('b', { text: `${d.openings} openings` })) : null,
      role !== 'student' && d.applicant_count !== undefined
        ? el('span', {}, '👥 ', el('b', { text: `${d.applicant_count} applied` })) : null
    ),

    d.eligibility ? eligibilityLedger(d.eligibility, { compact: true }) : null,

    el('div.row.between', { style: { marginTop: 'auto', paddingTop: '4px' } },
      deadlineNote || el('span'),
      el('a.btn.btn-sm', { href, text: role === 'student' ? 'View details' : 'Manage' })
    )
  );
}

/* ==========================================================================
   Pipeline rail — where a candidate stands across the drive's rounds
   ========================================================================== */
function railSteps(rounds, application) {
  const steps = ['Applied', ...rounds, 'Offer'];
  const status = application.status;

  let currentIndex;
  if (status === 'applied') currentIndex = 0;
  else if (['offered', 'hired'].includes(status)) currentIndex = steps.length - 1;
  else {
    const r = rounds.indexOf(application.current_round);
    currentIndex = r >= 0 ? r + 1 : 1;
  }

  const dead = ['rejected', 'withdrawn'].includes(status);

  return steps.map((label, i) => {
    let cls = '';
    if (dead && i === currentIndex) cls = 'failed';
    else if (i < currentIndex) cls = 'done';
    else if (i === currentIndex && !dead) cls = 'current';
    return { label, cls };
  });
}

export function pipelineRail(rounds, application) {
  return el('div.rail', {}, railSteps(rounds, application).map(({ label, cls }) =>
    el(`div.rail-step.${cls || 'next'}`, { 'aria-current': cls === 'current' ? 'step' : null },
      el('div.rail-dot', { text: cls === 'done' ? '✓' : cls === 'failed' ? '✕' : '●' }),
      el('div.rail-label', { text: label })
    )
  ));
}

/** The same stages as a thin bar, for lists. */
export function miniRail(rounds, application) {
  const steps = railSteps(rounds, application);
  const at = steps.findIndex(s => s.cls === 'current' || s.cls === 'failed');
  return el('span.mini-rail', {
    role: 'img',
    'aria-label': `Stage ${at + 1} of ${steps.length}`,
    title: steps.map(s => s.label).join(' → ')
  }, steps.map(s => el(`i.${s.cls || 'next'}`)));
}

/* ==========================================================================
   Criteria summary shown on the drive detail page
   ========================================================================== */
export function criteriaList(d) {
  const rows = [
    ['Minimum CGPA', d.min_cgpa ? Number(d.min_cgpa).toFixed(2) : 'No cut-off'],
    ['Active backlogs', Number(d.max_backlogs) >= 99 ? 'No restriction' : `Up to ${d.max_backlogs}`],
    ['Class 10', d.min_tenth ? `${d.min_tenth}% and above` : 'No cut-off'],
    ['Class 12', d.min_twelfth ? `${d.min_twelfth}% and above` : 'No cut-off'],
    ['Departments', d.allowed_departments ? d.allowed_departments.split(',').join(', ') : 'All departments'],
    ['Batches', d.allowed_batches ? d.allowed_batches.split(',').join(', ') : 'All batches'],
    d.required_qualifications ? ['Qualifications', d.required_qualifications] : null,
    d.required_skills ? ['Required skills', d.required_skills] : null,
    d.preferred_skills ? ['Preferred skills', d.preferred_skills] : null,
    d.required_certifications ? ['Certifications', d.required_certifications] : null,
    d.experience_domain ? ['Domain focus', d.experience_domain] : null,
    Number(d.min_projects) > 0 ? ['Min projects', `${d.min_projects} project(s)`] : null,
    d.other_eligibility ? ['Other criteria', d.other_eligibility] : null,
    ['Service bond', Number(d.bond_months) ? `${d.bond_months} months` : 'None'],
    ['Openings', d.openings || '—']
  ].filter(Boolean);

  return el('div.stack-sm', {},
    rows.map(([k, v]) => el('div.row.between', { style: { gap: '18px', alignItems: 'baseline' } },
      el('span.small.muted', { text: k }),
      el('span.small.right', { style: { fontWeight: '550' }, text: String(v) })
    ))
  );
}

/* ==========================================================================
   Filter bar
   ========================================================================== */
export function filterBar(fields, onChange) {
  const bar = el('div.filters', { style: { marginBottom: '16px' } }, fields);
  bar.addEventListener('change', onChange);
  bar.addEventListener('input', (e) => { if (e.target.type === 'search') onChange(e); });
  return bar;
}
