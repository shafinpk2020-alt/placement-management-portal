'use strict';

const csv = (s) => String(s || '').split(',').map(x => x.trim()).filter(Boolean);

const KNOWN_PROGRAMMES = [
  ['fyug', ['fyug', '4 year ug', 'four year ug']],
  ['bsc', ['b.sc', 'bsc', 'b sc']],
  ['bcom', ['b.com', 'bcom', 'b com']],
  ['bba', ['bba', 'b.b.a']],
  ['bca', ['bca', 'b.c.a']],
  ['ba', ['b.a', 'ba']],
  ['btech', ['b.tech', 'btech', 'b.e', 'be']],
  ['msc', ['m.sc', 'msc', 'm sc']],
  ['mcom', ['m.com', 'mcom', 'm com']],
  ['ma', ['m.a', 'ma']],
  ['mca', ['mca', 'm.c.a']],
  ['mba', ['mba', 'm.b.a']],
  ['integrated pg', ['integrated pg']],
  ['phd', ['phd', 'ph.d']]
];

function extractQualificationTokens(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (!s || /\b(any|all)\b/.test(s)) return [];
  const found = new Set();
  for (const [canon, variants] of KNOWN_PROGRAMMES) {
    for (const v of variants) {
      const escaped = v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i');
      if (re.test(s)) {
        found.add(canon);
        break;
      }
    }
  }
  return [...found];
}

function normaliseProgramme(p) {
  const s = String(p || '').trim().toLowerCase();
  if (!s) return '';
  for (const [canon, variants] of KNOWN_PROGRAMMES) {
    if (variants.some(v => s === v || s.includes(v))) return canon;
  }
  return s;
}

/**
 * Compare a student profile against a drive's criteria.
 * Returns a per-criterion breakdown so the UI can show *why* a student
 * does or does not qualify, instead of a bare yes/no.
 *
 * Each check is tagged `hard` or `soft`:
 *   hard — the student can never change it (department, batch, an existing
 *          placement). A drive they hard-fail is pure noise in their feed
 *          and gets filtered out of the browse list entirely.
 *   soft — fixable by the student (CGPA, backlogs, marks, missing resume).
 *          These stay visible, because "needs 6.50, you have 6.20" is
 *          useful feedback rather than clutter.
 *
 * The distinction is only about what to SHOW. Eligibility itself is
 * unchanged — every check, hard or soft, must pass to apply, and the
 * server re-checks all of them on the application itself.
 */
function evaluate(drive, student, options = {}) {
  const checks = [];

  const add = (label, ok, detail, kind = 'soft') =>
    checks.push({ label, ok: !!ok, detail, kind });

  if (!student) {
    return {
      eligible: false,
      hardFail: false,
      checks: [{ label: 'Profile', ok: false, detail: 'No student profile found.', kind: 'soft' }]
    };
  }

  // --- Academic thresholds -------------------------------------------------
  const cgpa = Number(student.cgpa || 0);
  add('CGPA',
    cgpa >= Number(drive.min_cgpa || 0),
    `Needs ${Number(drive.min_cgpa || 0).toFixed(2)} · you have ${cgpa.toFixed(2)}`);

  if (Number(drive.min_tenth) > 0) {
    add('Class 10 marks',
      Number(student.tenth_pct || 0) >= Number(drive.min_tenth),
      `Needs ${drive.min_tenth}% · you have ${Number(student.tenth_pct || 0)}%`);
  }

  if (Number(drive.min_twelfth) > 0) {
    add('Class 12 marks',
      Number(student.twelfth_pct || 0) >= Number(drive.min_twelfth),
      `Needs ${drive.min_twelfth}% · you have ${Number(student.twelfth_pct || 0)}%`);
  }

  // --- Backlogs ------------------------------------------------------------
  const maxBack = Number(drive.max_backlogs);
  if (Number.isFinite(maxBack) && maxBack < 99) {
    add('Active backlogs',
      Number(student.backlogs_active || 0) <= maxBack,
      `Allowed up to ${maxBack} · you have ${Number(student.backlogs_active || 0)}`);
  }

  // --- Department (hard: a student cannot switch department for a drive) ---
  const depts = csv(drive.allowed_departments);
  if (depts.length) {
    add('Department',
      depts.includes(student.department),
      depts.length > 3 ? `${depts.length} departments eligible` : depts.join(', '),
      'hard');
  }

  // --- Qualification / Programme ------------------------------------------
  const reqQualTokens = extractQualificationTokens(drive.required_qualifications);
  if (reqQualTokens.length) {
    const stuProg = normaliseProgramme(student.programme);
    const ok = !!stuProg && reqQualTokens.includes(stuProg);
    add('Qualification',
      ok,
      student.programme ? `Needs ${drive.required_qualifications} · yours is ${student.programme}` : `Needs ${drive.required_qualifications}`,
      stuProg ? 'hard' : 'soft');
  }

  // --- Batch (hard: year of passing is fixed) ------------------------------
  const batches = csv(drive.allowed_batches);
  if (batches.length) {
    add('Batch',
      batches.includes(String(student.batch_year)),
      `Open to ${batches.join(', ')}`,
      'hard');
  }

  // --- Minimum Project Experience (soft: student can submit projects) ------
  const minProjects = Number(drive.min_projects || 0);
  if (minProjects > 0) {
    const projCount = Number(options.projectCount ?? student.project_count ?? 0);
    add('Project experience',
      projCount >= minProjects,
      `Needs at least ${minProjects} project${minProjects === 1 ? '' : 's'} · you have ${projCount}`,
      'soft');
  }

  // --- Resume on file ------------------------------------------------------
  add('Resume uploaded', !!student.resume_path,
    student.resume_path ? 'On file' : 'Upload a resume before applying');

  // --- Already placed (hard: the season is over for them) ------------------
  if (student.placed) {
    add('Placement status', false,
      `Already placed at ${student.placed_company || 'a company'} — the one-offer rule applies`,
      'hard');
  }

  return {
    eligible: checks.every(c => c.ok),
    // True when the student fails something they can never change.
    hardFail: checks.some(c => !c.ok && c.kind === 'hard'),
    checks
  };
}

/** Is the drive itself still accepting applications? */
function driveOpen(drive) {
  if (drive.status !== 'open') return { open: false, reason: 'This drive is not accepting applications.' };
  if (drive.apply_deadline) {
    const end = new Date(drive.apply_deadline + 'T23:59:59');
    if (Date.now() > end.getTime()) return { open: false, reason: 'The application deadline has passed.' };
  }
  return { open: true };
}

module.exports = { evaluate, driveOpen, csv, extractQualificationTokens, normaliseProgramme };
