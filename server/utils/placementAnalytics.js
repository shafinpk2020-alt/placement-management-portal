'use strict';
/* ==========================================================================
   Filters, interview conversion and year comparison.

   The analytics page and all seven reports choose their records with select()
   and count them with the functions here and in placementStats.js, so a page
   and a report with the same filters can never disagree.

   WHAT A PERIOD MEANS (academic year, or a from and a to date)
     Applications   sent in the period. Every later step follows those same
                    applications, whenever the step happened
     Students       active accounts registered by the end of the period
     Placed         of those, the ones hired in the period
     Drives         created in the period, or applied to in it

   INTERVIEW CONVERSION (each step counts application records; the number of
   different students behind them is given beside it)
     Applications        applications sent
     Shortlisted         ever moved to shortlisted or any later stage
     Interview invited   has an interview on record, or an invitation to book one
     Interview attended  NOT RECORDED: the portal has no field for it
     Selected            ever reached the offer stage. The portal has no separate
                         "selected" status, so this equals Offers released
     Offers released     ever reached the offer stage
     Offers accepted     hired now
     Students hired      different students behind the accepted offers

   A rate with nothing to divide by is null, shown as a dash, never 0%.
   ========================================================================== */
const db = require('../db');
const Y = require('./academicYear');
const { evaluate, csv } = require('./eligibility');
const {
  STAGES, LIVE_DRIVES, RECORDS, DRIVE_IS_DEMO, APPLICATION_ROWS, activeStudents, progressOf, countApplications,
  salaryStats, keepRecords, round1
} = require('./placementStats');

class FilterError extends Error { constructor(message, status = 400) { super(message); this.status = status; } }

const KEYS = ['academic_year', 'from', 'to', 'year', 'department', 'company', 'job', 'status', 'records'];

/** Reads and checks the filters of a request. Throws FilterError with words for the reader. */
function parseFilters(query = {}) {
  const v = {};
  for (const k of KEYS) {
    if (query[k] !== undefined && typeof query[k] !== 'string') throw new FilterError(`The filter "${k}" was given more than once.`);
    v[k] = (query[k] || '').trim() || null;
  }
  const f = { academic_year: v.academic_year, from: v.from, to: v.to, year: null, department: null, company: null, job: null, status: null, records: null };
  if (v.academic_year && !Y.academicYear(v.academic_year)) throw new FilterError('Write the academic year like 2026-27.');
  for (const k of ['from', 'to']) if (v[k] && !Y.isDay(v[k])) throw new FilterError(`The "${k}" date is not a real date.`);
  if (v.academic_year && (v.from || v.to)) throw new FilterError('Choose an academic year or your own dates, not both.');
  if (v.from && v.to && v.from > v.to) throw new FilterError('The "from" date is after the "to" date.');
  if (v.year) {
    if (!/^\d{4}$/.test(v.year)) throw new FilterError('The batch must be a year, such as 2027.');
    f.year = Number(v.year);
  }
  if (v.department) {
    if (v.department.length > 120) throw new FilterError('That department name is too long.');
    f.department = v.department;
  }
  for (const k of ['company', 'job']) {
    if (!v[k]) continue;
    if (!/^[1-9]\d{0,9}$/.test(v[k])) throw new FilterError(`The ${k} is not valid.`);
    f[k] = Number(v[k]);
  }
  if (v.status) {
    if (!['placed', 'not_placed'].includes(v.status)) throw new FilterError('Unknown placement status.');
    f.status = v.status;
  }
  if (v.records) {
    if (!RECORDS.includes(v.records)) throw new FilterError('Unknown kind of records.');
    f.records = v.records === 'all' ? null : v.records;
  }
  return f;
}

/** Everything the figures are made of. Read once when one answer needs several periods. */
function readAll() {
  const apps = db.prepare(APPLICATION_ROWS).all();
  const invited = new Set(db.prepare('SELECT application_id FROM interviews UNION SELECT application_id FROM interview_slot_invites').pluck().all());
  const joined = new Map(db.prepare("SELECT id, created_at FROM users WHERE role = 'student'").all().map(u => [u.id, Y.localDay(u.created_at)]));
  const progress = progressOf(apps);
  for (const a of apps) { a.day = Y.localDay(a.applied_at); a.invited = invited.has(a.id); }
  return {
    apps, progress,
    students: activeStudents().map(s => ({ ...s, joined: joined.get(s.id) || null })),
    companies: db.prepare('SELECT id, name, industry FROM companies ORDER BY name').all(),
    drives: db.prepare(`
      SELECT d.*, c.name AS company_name, c.industry AS company_industry, ${DRIVE_IS_DEMO} AS is_demo
      FROM drives d JOIN companies c ON c.id = d.company_id
      WHERE d.status IN ${LIVE_DRIVES} ORDER BY d.created_at DESC, d.id DESC`).all().map(d => ({ ...d, day: Y.localDay(d.created_at) }))
  };
}

/** The records that match the filters. */
function select(f, data = readAll()) {
  const period = f.academic_year ? Y.academicYear(f.academic_year) : { from: f.from || null, to: f.to || null };
  const dated = Boolean(period.from || period.to);
  const within = (day) => !dated || Boolean(day && (!period.from || day >= period.from) && (!period.to || day <= period.to));

  const company = f.company ? data.companies.find(c => c.id === f.company) : null;
  if (f.company && !company) throw new FilterError('That company is not registered.', 404);
  const job = f.job ? data.drives.find(d => d.id === f.job) : null;
  if (f.job && !job) throw new FilterError('That job is not published.', 404);
  if (job && company && job.company_id !== company.id) throw new FilterError('That job belongs to another company.');

  const everyone = keepRecords(data.students, f.records);
  const ofTarget = (a) => (!company || a.company_id === company.id) && (!job || a.drive_id === job.id);
  let apps = keepRecords(data.apps, f.records).filter(a => ofTarget(a) && within(a.day));

  // When each student was hired, by the chosen company or job if there is one.
  const hiredOn = new Map();
  for (const a of data.apps) {
    if (a.status !== 'hired' || !ofTarget(a)) continue;
    const day = Y.localDay(data.progress.get(a.id).hired_at);
    const seen = hiredOn.get(a.student_id);
    if (day && (!seen || day < seen)) hiredOn.set(a.student_id, day);
  }
  // With a company chosen, "students" means the people who applied to it or
  // were placed there, and "placed" means placed at that company.
  const placedHere = (s) => s.placed === 1 && (!company || s.placed_company === company.name) && (!job || hiredOn.has(s.id));
  const isPlaced = (s) => placedHere(s) && (!dated || within(hiredOn.get(s.id)));
  const applicants = new Set(apps.map(a => a.student_id));
  const matching = data.students.filter(s =>
    (!period.to || !s.joined || s.joined <= period.to)
    && (!f.year || s.batch_year === f.year)
    && (!f.department || s.department === f.department)
    && ((!company && !job) || applicants.has(s.id) || isPlaced(s))
    && (!f.status || (f.status === 'placed') === isPlaced(s)));
  const students = keepRecords(matching, f.records);
  // A real student's application to a demo drive is a demo application, so it
  // has to stay in the demo view even though the student does not.
  const ids = new Set(matching.map(s => s.id));
  apps = apps.filter(a => ids.has(a.student_id));

  const allows = (list, value) => !value || !csv(list).length || csv(list).map(x => x.toLowerCase()).includes(String(value).toLowerCase());
  const appliedTo = new Set(apps.map(a => a.drive_id));
  const drives = keepRecords(data.drives, f.records).filter(d =>
    (!company || d.company_id === company.id) && (!job || d.id === job.id)
    && (within(d.day) || appliedTo.has(d.id))
    && allows(d.allowed_batches, f.year) && allows(d.allowed_departments, f.department));

  return {
    filters: f, period, dated, data, company, job, everyone, students, apps, drives, isPlaced, hiredOn,
    placed: students.filter(isPlaced), progress: data.progress,
    // Placed, but with no hiring on record to date it by: left out of any period.
    undated: dated ? students.filter(s => placedHere(s) && !hiredOn.has(s.id)).length : 0
  };
}

/* ------------------------------------------------------ interview conversion */
const ratio = (part, whole) => (part === null || whole === null || !whole ? null : round1((part / whole) * 100));

const STEP_LABEL = {
  applications: 'Applications', shortlisted: 'Shortlisted', invited: 'Interview invited', attended: 'Interview attended',
  selected: 'Selected', released: 'Offers released', accepted: 'Offers accepted', hired: 'Students hired'
};

function conversion(apps, progress) {
  const reached = (stage) => apps.filter(a => progress.get(a.id).reached >= STAGES.indexOf(stage));
  const people = (rows) => new Set(rows.map(a => a.student_id)).size;
  const step = (key, rows) => ({ key, label: STEP_LABEL[key], count: rows ? rows.length : null, students: rows ? people(rows) : null });
  const invited = apps.filter(a => a.invited);
  const offered = reached('offered');
  const accepted = apps.filter(a => a.status === 'hired');
  const steps = [
    step('applications', apps), step('shortlisted', reached('shortlisted')), step('invited', invited), step('attended', null),
    step('selected', offered), step('released', offered), step('accepted', accepted),
    { key: 'hired', label: STEP_LABEL.hired, count: people(accepted), students: people(accepted) }
  ];
  const n = Object.fromEntries(steps.map(s => [s.key, s.count]));
  const invitedSelected = offered.filter(a => a.invited).length;
  const rate = (key, label, formula, part, whole) => ({ key, label, formula, part, whole, value: ratio(part, whole), recorded: part !== null && whole !== null });
  return {
    steps,
    rates: [
      rate('shortlisting', 'Shortlisting rate', 'Shortlisted / Applications x 100', n.shortlisted, n.applications),
      rate('application_to_interview', 'Application-to-interview rate', 'Interview invited / Applications x 100', n.invited, n.applications),
      rate('attendance', 'Interview attendance rate', 'Interview attended / Interview invited x 100', null, n.invited),
      rate('interview_to_selection', 'Interview-to-selection rate', 'Attended and selected / Interview attended x 100', null, null),
      rate('invitation_to_selection', 'Invitation-to-selection rate', 'Invited and selected / Interview invited x 100', invitedSelected, n.invited),
      rate('offer', 'Offer rate', 'Offers released / Applications x 100', n.released, n.applications),
      rate('acceptance', 'Offer acceptance rate', 'Offers accepted / Offers released x 100', n.accepted, n.released),
      rate('hiring', 'Application-to-hire rate', 'Offers accepted / Applications x 100', n.accepted, n.applications)
    ],
    // Selected or beyond without any interview entered in the portal.
    selected_without_interview: n.selected - invitedSelected
  };
}

/* --------------------------------------------------------- year comparison */
/** The first day the portal has any student or application for. */
function firstRecord(data, records) {
  const days = [...keepRecords(data.students, records).map(s => s.joined), ...keepRecords(data.apps, records).map(a => a.day)].filter(Boolean);
  return days.reduce((a, b) => (!a || b < a ? b : a), null);
}

/** Academic years from the first record to today, newest first. */
function yearsOnRecord(data = readAll(), records = null) {
  const first = firstRecord(data, records);
  const now = Y.academicYear(Y.yearOf(Y.today())).start_year;
  const start = first ? Y.academicYear(Y.yearOf(first)).start_year : now;
  const out = [];
  for (let y = now; y >= Math.min(start, now); y -= 1) out.push(Y.labelFor(y));
  return out;
}

/**
 * Students who meet the academic criteria of at least one drive of the period,
 * judged by today's marks. Being placed already or lacking a resume does not
 * count against them. Null when no drive was published.
 */
function eligibleStudents(sel) {
  if (!sel.drives.length) return null;
  const rules = new Map();
  for (const d of sel.drives) rules.set([d.min_cgpa, d.max_backlogs, d.min_tenth, d.min_twelfth, d.allowed_departments, d.allowed_batches, d.required_qualifications, d.min_projects].join('|'), d);
  const profile = new Map(db.prepare(`SELECT s.*, (SELECT COUNT(*) FROM student_projects p WHERE p.student_id = s.user_id) AS project_count FROM students s`).all().map(s => [s.user_id, s]));
  const drives = [...rules.values()];
  return sel.students.filter(s => {
    const p = { ...profile.get(s.id), placed: 0, resume_path: 'on file' };
    return drives.some(d => evaluate(d, p).eligible);
  }).length;
}

const METRICS = [
  ['students', 'Registered students', 'count'], ['eligible', 'Eligible students', 'count'], ['applications', 'Applications', 'count'],
  ['invited', 'Interview invited', 'count'], ['selected', 'Students selected', 'count'], ['placed', 'Students placed', 'count'],
  ['placement_rate', 'Placement rate', 'percent'], ['interview_rate', 'Application-to-interview rate', 'percent'],
  ['average_package', 'Average salary', 'lpa'], ['highest_package', 'Highest package', 'lpa']
];

/** The compared figures of one period. */
function figures(sel, { withEligible = false } = {}) {
  const c = conversion(sel.apps, sel.progress);
  const step = Object.fromEntries(c.steps.map(s => [s.key, s]));
  const pay = salaryStats(sel.placed.map(s => s.placed_package));
  return {
    students: sel.students.length,
    eligible: withEligible ? eligibleStudents(sel) : null,
    applications: step.applications.count,
    invited: step.invited.count,
    selected: step.selected.students,
    placed: sel.placed.length,
    placement_rate: ratio(sel.placed.length, sel.students.length),
    interview_rate: ratio(step.invited.count, step.applications.count),
    average_package: pay.count ? pay.average : null,
    highest_package: pay.count ? pay.highest : null
  };
}

/** Change from one value to the next. Nothing is worked out from a value that is not on record. */
function change(previous, current) {
  if (previous === null || current === null) return { difference: null, growth: null };
  return { difference: Math.round((current - previous) * 100) / 100, growth: previous === 0 ? null : round1(((current - previous) / previous) * 100) };
}

/**
 * One academic year beside the year before. While the chosen year is still
 * running, both years stop on the same day of the year.
 */
function compareYears(f, data = readAll(), now = Date.now()) {
  const day = Y.today(now);
  const running = Y.yearOf(day);
  const chosen = Y.academicYear(f.academic_year || running);
  if (chosen.from > day) throw new FilterError('That academic year has not started yet.');
  const before = Y.previousYear(chosen.label);
  const incomplete = chosen.label === running && day < chosen.to;
  const first = firstRecord(data, f.records);
  const base = { ...f, academic_year: null, status: null };

  const side = (year, to) => {
    const recorded = Boolean(first && to >= first);
    const range = { label: year.label, from: year.from, to, recorded, records_begin: recorded && first > year.from ? first : null };
    // Marks are kept as they are today only, so eligibility is worked out for the running year alone.
    const values = recorded ? figures(select({ ...base, from: year.from, to }, data), { withEligible: year.label === running }) : null;
    return { range, values };
  };
  const current = side(chosen, incomplete ? day : chosen.to);
  const previous = side(before, incomplete ? Y.yearBefore(day) : before.to);
  return {
    academic_year: chosen.label, incomplete,
    current: current.range, previous: previous.range,
    years: yearsOnRecord(data, f.records),
    metrics: METRICS.map(([key, label, unit]) => {
      const c = current.values ? current.values[key] : null;
      const p = previous.values ? previous.values[key] : null;
      return { key, label, unit, current: c, previous: p, ...change(p, c) };
    })
  };
}

module.exports = {
  FilterError, KEYS, parseFilters, readAll, select, ratio, conversion, figures, change, compareYears, yearsOnRecord,
  eligibleStudents, countApplications
};
