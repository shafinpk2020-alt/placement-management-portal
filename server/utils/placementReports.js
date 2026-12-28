'use strict';
/* ==========================================================================
   The seven placement reports, as plain tables. reportPdf.js and
   reportXlsx.js draw them, so both files always hold the same figures.

   A report: { title, metrics: [{ label, value, type, note }], sections }
   A section: { name (worksheet), title, columns: [{ label, type, w }], rows, total, note }
   Types: text, int, pct (26.5 means 26.5%), lpa (lakh rupees a year),
          cgpa, date (YYYY-MM-DD). A null is "not recorded", never 0.

   Only the student report names people. No report holds an email address,
   phone number, date of birth, gender or marks other than the CGPA.
   ========================================================================== */
const db = require('../db');
const Y = require('./academicYear');
const { salaryStats, countApplications, monthly, dataQuality, STAGES } = require('./placementStats');
const { conversion, ratio, compareYears, yearsOnRecord, figures, select } = require('./placementAnalytics');

const REPORTS = {
  summary: 'Overall Placement Summary',
  students: 'Student Placement Details',
  companies: 'Company-wise Recruitment',
  applications: 'Job Application Statistics',
  interviews: 'Interview and Selection Analytics',
  salary: 'Salary and Package Analysis',
  yearly: 'Academic Year Placement Report'
};
const STATUS = { applied: 'Applied', shortlisted: 'Shortlisted', in_process: 'In process', offered: 'Offer released', hired: 'Hired', rejected: 'Not selected', declined: 'Offer declined', withdrawn: 'Withdrawn' };
const DRIVE = { open: 'Open', closed: 'Closed', completed: 'Completed' };
const NOT_RECORDED = 'Not recorded';

const col = (label, type = 'text', w = 1) => ({ label, type, w });
const groupBy = (rows, keyOf) => { const m = new Map(); for (const r of rows) { const k = keyOf(r); if (!m.has(k)) m.set(k, []); m.get(k).push(r); } return m; };
/** A dash: there is nothing to work the figure out from. Null, shown as "Not recorded", means the portal lacks the data. */
const NONE = '-';
const share = (part, whole) => ratio(part, whole) ?? NONE;
const money = (value, placed) => value ?? (placed ? null : NONE);
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const longDay = (d) => `${Number(d.slice(8, 10))} ${MONTHS[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;
const pay = (students) => { const s = salaryStats(students.map(x => x.placed_package)); return s.count ? s : { count: 0, highest: null, lowest: null, average: null, median: null, values: [] }; };
const byName = (a, b) => String(a[0]).localeCompare(String(b[0]));

/* ------------------------------------------------------ shared sections */
function placementBy(sel, title, name, keyOf) {
  const rows = [...groupBy(sel.students, keyOf)].map(([k, list]) => {
    const placed = list.filter(sel.isPlaced);
    const p = pay(placed);
    return [k, list.length, placed.length, share(placed.length, list.length), money(p.average, placed.length), money(p.highest, placed.length)];
  }).sort(byName);
  const p = pay(sel.placed);
  return {
    name, title,
    columns: [col(name === 'Batches' ? 'Graduating batch' : 'Department', 'text', 2.6), col('Students', 'int'), col('Placed', 'int'), col('Placement rate', 'pct', 1.2), col('Average package', 'lpa', 1.3), col('Highest package', 'lpa', 1.3)],
    rows, total: ['Total', sel.students.length, sel.placed.length, share(sel.placed.length, sel.students.length), money(p.average, sel.placed.length), money(p.highest, sel.placed.length)]
  };
}
const departments = (sel) => placementBy(sel, 'Placement by department', 'Departments', s => s.department || 'Not set');
const batches = (sel) => placementBy(sel, 'Placement by graduating batch', 'Batches', s => (s.batch_year ? String(s.batch_year) : 'Not set'));

function conversionSections(sel) {
  const c = conversion(sel.apps, sel.progress);
  const all = c.steps[0].count;
  return [
    { name: 'Interview funnel', title: 'Interview conversion funnel',
      columns: [col('Step', 'text', 2), col('Applications', 'int'), col('Different students', 'int', 1.2), col('Of all applications', 'pct', 1.3)],
      rows: c.steps.map(s => (s.key === 'hired' ? [s.label, NONE, s.students, NONE] : [s.label, s.count, s.students, s.count === null ? null : share(s.count, all)])),
      note: `The portal does not record interview attendance. It has no separate "selected" status, so Selected and Offers released are the same applications.${c.selected_without_interview ? ` ${c.selected_without_interview} selected application${c.selected_without_interview === 1 ? ' has' : 's have'} no interview entered in the portal, so more interviews may have taken place than are counted here.` : ''}` },
    { name: 'Conversion rates', title: 'Conversion rates',
      columns: [col('Rate', 'text', 2), col('Formula', 'text', 3), col('Part', 'int', .8), col('Whole', 'int', .8), col('Result', 'pct', 1)],
      rows: c.rates.map(r => [r.label, r.formula, r.part, r.whole, r.recorded ? r.value ?? NONE : null]),
      note: 'A dash means there is nothing to divide by.' }
  ];
}
function monthSection(sel) {
  const rows = monthly(sel.apps, sel.progress).map(m => [`${m.label}-01`, m.applications, m.offers, m.hires]);
  const n = (i) => rows.reduce((t, r) => t + r[i], 0);
  return { name: 'Monthly', title: 'Applications, offers and hires by month', columns: [col('Month', 'month', 1.5), col('Applications', 'int'), col('Offers', 'int'), col('Students hired', 'int')], rows, total: ['Total', n(1), n(2), n(3)] };
}
function companyRows(sel) {
  const drives = groupBy(sel.drives, d => d.company_id);
  const apps = groupBy(sel.apps, a => a.company_id);
  const placed = groupBy(sel.placed, s => s.placed_company);
  return sel.data.companies.filter(c => drives.has(c.id) || apps.has(c.id) || placed.has(c.name)).map(c => {
    const own = apps.get(c.id) || [];
    const n = countApplications(own, sel.progress);
    const steps = Object.fromEntries(conversion(own, sel.progress).steps.map(s => [s.key, s.count]));
    const p = pay(placed.get(c.name) || []);
    return [c.name, (drives.get(c.id) || []).length, n.applications, n.applicants, steps.shortlisted, steps.invited, n.offers, n.hired_applications, share(n.hired_applications, n.offers), money(p.average, (placed.get(c.name) || []).length), money(p.highest, (placed.get(c.name) || []).length)];
  });
}
function quality(sel) {
  const q = dataQuality(sel);
  const parts = [['students', 'student records'], ['applications', 'applications'], ['drives', 'drives']].filter(([k]) => q[k].demo).map(([k, w]) => `${q[k].demo} of ${q[k].total} ${w}`);
  return parts.length ? `Contains demonstration data: ${parts.join(', ')}. These figures are not verified college results.` : null;
}

/* ------------------------------------------------------------ the reports */
const BUILD = {
  summary(sel) {
    const n = countApplications(sel.apps, sel.progress);
    const p = pay(sel.placed);
    return {
      metrics: [
        ['Students', sel.students.length, 'int', 'Active accounts'],
        ['Students placed', sel.placed.length, 'int'],
        ['Placement rate', share(sel.placed.length, sel.students.length), 'pct', 'Placed / students'],
        ['Drives', sel.drives.length, 'int'],
        ['Applications', n.applications, 'int', `From ${n.applicants} students`],
        ['Offers released', n.offers, 'int', `${n.offers_pending} waiting for a reply`],
        ['Offer acceptance', share(n.hired_applications, n.offers), 'pct', `${n.hired_applications} accepted`],
        ['Average package', money(p.average, sel.placed.length), 'lpa', `${p.count} of ${sel.placed.length} placed students have a package on record`],
        ['Highest package', money(p.highest, sel.placed.length), 'lpa']
      ],
      sections: [departments(sel), batches(sel), ...conversionSections(sel), monthSection(sel)]
    };
  },

  students(sel) {
    const apps = groupBy(sel.apps, a => a.student_id);
    const who = new Map(db.prepare("SELECT u.id, u.name, s.roll_no, s.programme FROM users u JOIN students s ON s.user_id = u.id WHERE u.role = 'student'").all().map(r => [r.id, r]));
    const rows = sel.students.map(s => {
      const own = apps.get(s.id) || [];
      const placed = sel.isPlaced(s);
      const me = who.get(s.id);
      return [me.name, me.roll_no, s.department, me.programme, s.batch_year, Number(s.cgpa) > 0 ? s.cgpa : null, own.length,
        own.filter(a => sel.progress.get(a.id).reached >= STAGES.indexOf('offered')).length, placed ? 'Placed' : 'Not placed',
        placed ? s.placed_company : '', placed ? (Number(s.placed_package) > 0 ? s.placed_package : null) : '', placed ? sel.hiredOn.get(s.id) || null : '', s.is_demo ? 'Demo' : 'Real'];
    }).sort((a, b) => String(a[2] || '~').localeCompare(String(b[2] || '~')) || String(a[0]).localeCompare(String(b[0])));
    return {
      landscape: true,
      metrics: [['Students', rows.length, 'int'], ['Placed', sel.placed.length, 'int'], ['Not placed', rows.length - sel.placed.length, 'int'], ['Placement rate', share(sel.placed.length, rows.length), 'pct'], ['Applications', sel.apps.length, 'int']],
      sections: [{
        name: 'Students', title: 'Student placement details',
        columns: [col('Name', 'text', 2), col('Roll no', 'text', 1.6), col('Department', 'text', 2), col('Programme', 'text', 1.2), col('Batch', 'year', .8), col('CGPA', 'cgpa', .8), col('Applied', 'int', .9), col('Offers', 'int', .8), col('Status', 'text', 1.2), col('Company', 'text', 2), col('Package', 'lpa', 1.3), col('Placed on', 'date', 1.3), col('Record', 'text', .9)],
        rows, total: ['Total', '', '', '', '', '', sel.apps.length, rows.reduce((t, r) => t + r[7], 0), `${sel.placed.length} placed`, '', '', '', '']
      }]
    };
  },

  companies(sel) {
    const rows = companyRows(sel);
    const n = countApplications(sel.apps, sel.progress);
    const steps = Object.fromEntries(conversion(sel.apps, sel.progress).steps.map(s => [s.key, s.count]));
    const p = pay(sel.placed);
    return {
      landscape: true,
      metrics: [['Companies', rows.length, 'int', 'With a drive, an application or a placement'], ['Drives', sel.drives.length, 'int'], ['Applications', n.applications, 'int'], ['Offers released', n.offers, 'int'], ['Offers accepted', n.hired_applications, 'int']],
      sections: [
        { name: 'Companies', title: 'Recruitment by company',
          columns: [col('Company', 'text', 2.6), col('Drives', 'int', .8), col('Applications', 'int', 1.1), col('Applicants', 'int', 1), col('Shortlisted', 'int', 1), col('Invited', 'int', .9), col('Offers', 'int', .8), col('Accepted', 'int', .9), col('Acceptance', 'pct', 1.1), col('Average package', 'lpa', 1.3), col('Highest package', 'lpa', 1.3)],
          rows, total: ['Total', sel.drives.length, n.applications, n.applicants, steps.shortlisted, steps.invited, n.offers, n.hired_applications, share(n.hired_applications, n.offers), money(p.average, sel.placed.length), money(p.highest, sel.placed.length)],
          note: 'Applicants are different students. One who applied to two companies is in both rows and once in the total.' },
        drivesSection(sel)
      ]
    };
  },

  applications(sel) {
    const n = countApplications(sel.apps, sel.progress);
    const by = groupBy(sel.apps, a => a.status);
    const dept = new Map(sel.data.students.map(s => [s.id, s.department || 'Not set']));
    const depts = [...groupBy(sel.apps, a => dept.get(a.student_id))].map(([k, own]) => { const c = countApplications(own, sel.progress); return [k, c.applications, c.applicants, c.offers, c.hired]; }).sort(byName);
    return {
      metrics: [['Applications', n.applications, 'int'], ['Different applicants', n.applicants, 'int'], ['Per applicant', n.applicants ? Math.round((n.applications / n.applicants) * 10) / 10 : null, 'num'], ['Offers released', n.offers, 'int'], ['Offers accepted', n.hired_applications, 'int']],
      sections: [
        { name: 'By status', title: 'Applications by status today', columns: [col('Status', 'text', 2), col('Applications', 'int'), col('Share', 'pct')],
          rows: Object.keys(STATUS).filter(k => by.has(k)).map(k => [STATUS[k], by.get(k).length, share(by.get(k).length, n.applications)]), total: ['Total', n.applications, share(n.applications, n.applications)] },
        drivesSection(sel),
        { name: 'By department', title: 'Applications by department', columns: [col('Department', 'text', 2.6), col('Applications', 'int'), col('Applicants', 'int'), col('Offers', 'int'), col('Students hired', 'int', 1.2)], rows: depts, total: ['Total', n.applications, n.applicants, n.offers, n.hired] },
        monthSection(sel)
      ]
    };
  },

  interviews(sel) {
    const c = conversion(sel.apps, sel.progress);
    const rate = (k) => c.rates.find(r => r.key === k);
    const ids = new Set(sel.apps.map(a => a.id));
    const rounds = groupBy(db.prepare('SELECT application_id, round_name FROM interviews').all().filter(i => ids.has(i.application_id)), i => i.round_name);
    const companies = [...groupBy(sel.apps, a => a.company_name)].map(([k, own]) => {
      const s = Object.fromEntries(conversion(own, sel.progress).steps.map(x => [x.key, x.count]));
      return [k, s.applications, s.invited, share(s.invited, s.applications), s.selected, s.accepted, share(s.accepted, s.released)];
    }).sort(byName);
    const s = Object.fromEntries(c.steps.map(x => [x.key, x.count]));
    const [funnelTable, rates] = conversionSections(sel);
    return {
      metrics: ['application_to_interview', 'attendance', 'interview_to_selection', 'acceptance'].map(k => { const r = rate(k); return [r.label, r.recorded ? r.value ?? NONE : null, 'pct', r.recorded ? `${r.part} of ${r.whole}` : 'Attendance is not recorded']; }),
      sections: [funnelTable, rates,
        { name: 'By company', title: 'Interviews and selection by company', columns: [col('Company', 'text', 2.4), col('Applications', 'int', 1.1), col('Invited', 'int', .9), col('Invited %', 'pct', 1), col('Selected', 'int', .9), col('Accepted', 'int', .9), col('Acceptance', 'pct', 1.1)], rows: companies,
          total: ['Total', s.applications, s.invited, share(s.invited, s.applications), s.selected, s.accepted, share(s.accepted, s.released)] },
        { name: 'Rounds', title: 'Interviews scheduled by round', columns: [col('Round', 'text', 2.4), col('Interviews', 'int'), col('Applications', 'int')], rows: [...rounds].map(([k, l]) => [k, l.length, new Set(l.map(i => i.application_id)).size]).sort(byName),
          total: ['Total', [...rounds.values()].reduce((t, l) => t + l.length, 0), new Set([...rounds.values()].flat().map(i => i.application_id)).size] }]
    };
  },

  salary(sel) {
    const p = pay(sel.placed);
    const BANDS = [[0, 3], [3, 4], [4, 5], [5, 6], [6, 8], [8, 10], [10, Infinity]];
    const group = (title, name, head, keyOf) => ({
      name, title, columns: [col(head, 'text', 2.6), col('Placed', 'int', .9), col('With a package', 'int', 1.2), col('Lowest', 'lpa', 1.1), col('Average', 'lpa', 1.1), col('Median', 'lpa', 1.1), col('Highest', 'lpa', 1.1)],
      rows: [...groupBy(sel.placed, keyOf)].map(([k, l]) => { const x = pay(l); return [k, l.length, x.count, x.lowest, x.average, x.median, x.highest]; }).sort(byName),
      total: ['Total', sel.placed.length, p.count, ...[p.lowest, p.average, p.median, p.highest].map(v => money(v, sel.placed.length))]
    });
    return {
      metrics: [['Average package', money(p.average, sel.placed.length), 'lpa'], ['Median package', money(p.median, sel.placed.length), 'lpa'], ['Highest package', money(p.highest, sel.placed.length), 'lpa'], ['Lowest package', money(p.lowest, sel.placed.length), 'lpa'], ['Packages on record', p.count, 'int', `Of ${sel.placed.length} placed students`]],
      sections: [
        { name: 'Bands', title: 'Placed students by package', columns: [col('Package', 'text', 2), col('Students', 'int'), col('Share', 'pct')],
          rows: BANDS.map(([a, b]) => { const k = p.values.filter(v => v >= a && v < b).length; return [!a ? 'Below 3 LPA' : b === Infinity ? '10 LPA and above' : `${a} LPA to below ${b} LPA`, k, share(k, p.count)]; }), total: ['Total', p.count, share(p.count, p.count)],
          note: p.count < sel.placed.length ? `${sel.placed.length - p.count} placed student${sel.placed.length - p.count === 1 ? ' has' : 's have'} no package on record and ${sel.placed.length - p.count === 1 ? 'is' : 'are'} left out of the averages.` : null },
        group('Packages by company', 'By company', 'Company', s => s.placed_company || 'Not set'),
        group('Packages by department', 'By department', 'Department', s => s.department || 'Not set')
      ]
    };
  },

  yearly(sel) {
    const { filters: f, data } = sel;
    const cmp = compareYears({ ...f, from: null, to: null }, data);
    const years = yearsOnRecord(data, f.records);
    const base = { ...f, from: null, to: null, status: null };
    const show = (m) => m.metrics.map(x => [x.label, x.unit, x.previous, x.current, x.difference, x.growth]);
    const now = Object.fromEntries(cmp.metrics.map(m => [m.key, m]));
    const span = (r) => `${r.label}: ${longDay(r.from)} to ${longDay(r.to)}`;
    return {
      metrics: [['Academic year', cmp.academic_year, 'text', cmp.incomplete ? 'Still running' : 'Complete'], ['Students placed', now.placed.current, 'int'], ['Placement rate', now.placement_rate.current, 'pct'], ['Applications', now.applications.current, 'int'], ['Average salary', now.average_package.current, 'lpa']],
      sections: [
        { name: 'Comparison', title: `${cmp.current.label} compared with ${cmp.previous.label}`, comparison: true,
          columns: [col('Measure', 'text', 2.4), col(cmp.previous.label, 'mixed', 1.2), col(cmp.current.label, 'mixed', 1.2), col('Difference', 'mixed', 1.2), col('Growth', 'pct', 1)],
          rows: show(cmp).map(([label, unit, ...v]) => ({ unit, cells: [label, ...v] })),
          note: [`${span(cmp.previous)}. ${span(cmp.current)}.`, cmp.incomplete ? 'The current year is still running, so both years stop on the same day.' : null,
            cmp.previous.recorded ? null : `The portal has no records for ${cmp.previous.label}, so nothing can be compared yet.`,
            cmp.current.records_begin ? `Records begin on ${longDay(cmp.current.records_begin)}.` : null,
            cmp.previous.records_begin ? `Records for ${cmp.previous.label} begin only on ${longDay(cmp.previous.records_begin)}, so that year is not complete.` : null,
            'Eligible students are worked out from today\'s marks, for the running year only.'].filter(Boolean).join(' ') },
        { name: 'All years', title: 'Every academic year on record', columns: [col('Academic year', 'text', 1.4), col('Students', 'int'), col('Applications', 'int', 1.1), col('Invited', 'int'), col('Selected', 'int'), col('Placed', 'int'), col('Placement rate', 'pct', 1.2), col('Average', 'lpa', 1.2), col('Highest', 'lpa', 1.2)],
          rows: years.map(y => { const x = figures(select({ ...base, academic_year: y }, data)); return [y, x.students, x.applications, x.invited, x.selected, x.placed, x.placement_rate ?? NONE, money(x.average_package, x.placed), money(x.highest_package, x.placed)]; }),
          note: 'Students are active accounts registered by the end of that year, so one student can be in several rows.' }
      ]
    };
  }
};

/** What was chosen, in words. */
function filterWords(sel) {
  const f = sel.filters;
  const out = [];
  if (f.academic_year) out.push(['Academic year', f.academic_year]);
  if (f.from || f.to) out.push(['Dates', f.from && f.to ? `${longDay(f.from)} to ${longDay(f.to)}` : f.from ? `From ${longDay(f.from)}` : `Up to ${longDay(f.to)}`]);
  if (f.year) out.push(['Batch', String(f.year)]);
  if (f.department) out.push(['Department', f.department]);
  if (sel.company) out.push(['Company', sel.company.name]);
  if (sel.job) out.push(['Job', `${sel.job.title}, ${sel.job.company_name}`]);
  if (f.status) out.push(['Status', f.status === 'placed' ? 'Placed' : 'Not placed']);
  if (f.records) out.push(['Records', f.records === 'real' ? 'Real records only' : 'Demonstration records only']);
  return out.length ? out : [['Filters', 'None, all records']];
}

function buildReport(key, sel) {
  const r = BUILD[key](sel);
  return {
    key, title: REPORTS[key], landscape: Boolean(r.landscape), generated_at: new Date(), filters: filterWords(sel),
    metrics: r.metrics.map(([label, value, type, note]) => ({ label, value, type, note: note || '' })),
    sections: r.sections,
    warnings: [quality(sel), sel.undated ? `${sel.undated} placed student${sel.undated === 1 ? ' has' : 's have'} no hiring date on record and ${sel.undated === 1 ? 'is' : 'are'} not counted as placed in this period.` : null].filter(Boolean),
    definitions: [
      'Students: active student accounts, registered by the end of the period if one is chosen.',
      'Placed: students whose placement is on record. Each student counts once, however many companies hired them.',
      'Applications: application records, sent in the period if one is chosen. A student can apply to a job only once.',
      'Shortlisted: ever moved to shortlisted or any later stage. Interview invited: has an interview, or an invitation to book one.',
      'Offers released: ever reached the offer stage. Offers accepted: hired now.',
      'Packages: in lakh rupees a year (LPA), for placed students with a package on record.',
      `Academic year: 1 June to 31 May, in Indian time. "${NOT_RECORDED}" means the portal has no such data; it never means zero. A dash means there is nothing to work it out from.`
    ]
  };
}
function drivesSection(sel) {
  const apps = groupBy(sel.apps, a => a.drive_id);
  const n = countApplications(sel.apps, sel.progress);
  return {
    name: 'Jobs', title: 'Jobs', columns: [col('Job', 'text', 2.6), col('Company', 'text', 2), col('Status', 'text', .9), col('Openings', 'int', .9), col('Applied', 'int', .8), col('Offers', 'int', .7), col('Hired', 'int', .7)],
    rows: sel.drives.map(d => { const c = countApplications(apps.get(d.id) || [], sel.progress); return [d.title, d.company_name, DRIVE[d.status] || d.status, Number(d.openings) || null, c.applications, c.offers, c.hired_applications]; }).sort((a, b) => b[4] - a[4] || byName(a, b)),
    total: ['Total', '', '', sel.drives.reduce((t, d) => t + (Number(d.openings) || 0), 0), n.applications, n.offers, n.hired_applications]
  };
}

module.exports = { REPORTS, NOT_RECORDED, buildReport };
