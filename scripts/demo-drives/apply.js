'use strict';
/**
 * Adds two open demo drives to every company. Backs up the database first and
 * records what it added, so revert.js can take exactly those drives out again.
 *   node scripts/demo-drives/apply.js            the first set
 *   node scripts/demo-drives/apply.js --second   the second set (drives-2.js)
 *   node scripts/demo-drives/apply.js --third    drives that suit student3 (drives-3.js)
 */
const fs = require('fs');
const path = require('path');
const db = require('../../server/db');
const { DEPARTMENTS } = require('../../server/config');
const { refreshDriveRecommendations } = require('../../server/utils/recommender');

const OUT = path.join(path.dirname(db.name), 'demo-drives');
const MANIFEST = path.join(OUT, process.argv.includes('--third') ? 'manifest-3.json' : process.argv.includes('--second') ? 'manifest-2.json' : 'manifest.json');
const IT = 'Computer Science,Computer Application,Data Science and Analytics';
const MATHS = 'Mathematics,Statistics,Physics';
const ANY = '';

const FIRST_SET = {
  'Prodev Info Solutions Pvt. Ltd.': [
    { title: 'Full Stack Developer Trainee', location: 'Mannarkkad (on campus)', ctc_min: 3.6, ctc_max: 5.5, bond_months: 12, openings: 6, min_cgpa: 6.5, max_backlogs: 0,
      allowed_departments: IT, rounds: 'Aptitude Test,Coding Round,Technical Interview,HR Interview', apply_deadline: '2027-01-12', drive_date: '2027-01-20',
      required_skills: 'JavaScript,HTML,CSS,SQL', preferred_skills: 'React,Node.js,Git',
      description: 'Build and maintain web applications for clients in education and retail.', responsibilities: 'Develop features end to end; write clean, tested code; fix defects; join daily team reviews.' },
    { title: 'Software Testing Intern', role_type: 'internship', location: 'Mannarkkad (on campus)', stipend: 10000, openings: 4, min_cgpa: 6, max_backlogs: 1,
      allowed_departments: `${IT},${MATHS}`, rounds: 'Aptitude Test,Technical Interview', apply_deadline: '2027-01-18', drive_date: '2027-01-27',
      required_skills: 'SQL', preferred_skills: 'Python,Selenium',
      description: 'A six-month internship with the quality team, testing web and mobile releases.', responsibilities: 'Write test cases; run regression tests; report and recheck defects.' }
  ],
  'G-TEC Education': [
    { title: 'Computer Faculty Trainee', location: 'Kochi, Kerala', ctc_min: 2.6, ctc_max: 3.8, openings: 10, min_cgpa: 6, max_backlogs: 1,
      allowed_departments: `${IT},${MATHS}`, rounds: 'Written Test,Teaching Demo,HR Interview', apply_deadline: '2027-01-15', drive_date: '2027-01-22',
      required_skills: 'Communication,MS Office', preferred_skills: 'Python,Tally',
      description: 'Teach computer and office skills to students at G-TEC centres.', responsibilities: 'Take classes; prepare lab exercises; guide students through assessments.' },
    { title: 'Student Counsellor and Marketing Intern', role_type: 'internship', location: 'MESKC Campus', stipend: 8000, openings: 8, min_cgpa: 5, max_backlogs: 2,
      allowed_departments: ANY, rounds: 'Group Discussion,Personal Interview', apply_deadline: '2027-01-25', drive_date: '2027-02-02',
      required_skills: 'Communication', preferred_skills: 'Digital Marketing,MS Office',
      description: 'Help prospective students choose a course and support local outreach. Open to every department.', responsibilities: 'Answer enquiries; follow up leads; help run campus events and social media posts.' }
  ],
  'Infopark Works': [
    { title: 'Backend Developer', location: 'Kakkanad, Kochi', ctc_min: 4.2, ctc_max: 7, openings: 4, min_cgpa: 7, max_backlogs: 0, min_tenth: 60, min_twelfth: 60,
      allowed_departments: IT, rounds: 'Online Assessment,Technical Interview,Culture Fit', apply_deadline: '2027-01-20', drive_date: '2027-01-29',
      required_skills: 'Java,SQL', preferred_skills: 'Spring Boot,Docker,Git',
      description: 'Work on the services behind a logistics product used across three states.', responsibilities: 'Design and build APIs; tune database queries; write automated tests.' },
    { title: 'UI/UX Design Intern', role_type: 'internship', location: 'Kakkanad, Kochi', stipend: 12000, openings: 3, min_cgpa: 6, max_backlogs: 1,
      allowed_departments: `${IT},Journalism and Mass Communication`, rounds: 'Portfolio Review,Design Task,Personal Interview', apply_deadline: '2027-01-28', drive_date: '2027-02-05',
      required_skills: 'Figma', preferred_skills: 'HTML,CSS',
      description: 'Design screens and flows alongside the product team.', responsibilities: 'Create wireframes and prototypes; run short user tests; keep the design library tidy.' }
  ],
  'SouthLedger Advisory': [
    { title: 'Junior Accountant', location: 'Coimbatore, Tamil Nadu', ctc_min: 3, ctc_max: 4, openings: 6, min_cgpa: 6, max_backlogs: 0,
      allowed_departments: 'Commerce,Business Administration,Economics', rounds: 'Accounts Test,Technical Interview,HR Interview', apply_deadline: '2027-01-14', drive_date: '2027-01-21',
      required_skills: 'Tally,MS Excel', preferred_skills: 'GST,Accounting',
      description: 'Keep the books for small and medium businesses across South India.', responsibilities: 'Record transactions; reconcile bank accounts; prepare GST returns and monthly reports.' },
    { title: 'Audit and Tax Intern', role_type: 'internship', location: 'Coimbatore, Tamil Nadu', stipend: 9000, openings: 5, min_cgpa: 6.5, max_backlogs: 0,
      allowed_departments: 'Commerce,Business Administration,Economics', rounds: 'Written Test,Personal Interview', apply_deadline: '2027-01-30', drive_date: '2027-02-08',
      required_skills: 'MS Excel,Accounting', preferred_skills: 'Tally,GST',
      description: 'Support the audit team through the busy season.', responsibilities: 'Check vouchers; prepare working papers; help file client tax returns.' }
  ],
  'Zenith Analytics': [
    { title: 'Junior Data Analyst', location: 'Bengaluru, Karnataka', ctc_min: 4.5, ctc_max: 7.5, openings: 4, min_cgpa: 7, max_backlogs: 0, min_tenth: 60, min_twelfth: 60,
      allowed_departments: `${IT},${MATHS},Economics`, rounds: 'Aptitude Test,SQL Test,Case Interview,HR Interview', apply_deadline: '2027-01-22', drive_date: '2027-02-03',
      required_skills: 'SQL,Python,MS Excel', preferred_skills: 'Power BI,Statistics',
      description: 'Turn retail and finance data into reports that clients act on.', responsibilities: 'Clean and query data; build dashboards; present findings to the client team.' },
    { title: 'Machine Learning Intern', role_type: 'intern+ppo', location: 'Remote / Bengaluru', stipend: 20000, ctc_min: 6, ctc_max: 9, openings: 2, min_cgpa: 7.5, max_backlogs: 0,
      allowed_departments: `${IT},Mathematics,Statistics`, rounds: 'Online Assessment,Technical Interview,HR Interview', apply_deadline: '2027-02-04', drive_date: '2027-02-15',
      required_skills: 'Python,Machine Learning', preferred_skills: 'Pandas,Statistics',
      description: 'A six-month internship with a possible full-time offer at the end.', responsibilities: 'Prepare training data; build and compare models; document results.' }
  ],
  'Sha Ltd': [
    { title: 'IT Support Executive', location: 'Kozhikode', ctc_min: 2.4, ctc_max: 3.6, openings: 5, min_cgpa: 5.5, max_backlogs: 1,
      allowed_departments: `${IT},Physics`, rounds: 'Aptitude Test,Technical Interview,HR Interview', apply_deadline: '2027-01-16', drive_date: '2027-01-25',
      required_skills: 'Networking,Communication', preferred_skills: 'Linux,Windows',
      description: 'First line of support for office systems and networks.', responsibilities: 'Resolve support tickets; set up machines and accounts; keep an asset record.' },
    { title: 'Cyber Security Intern', role_type: 'internship', location: 'Kozhikode', stipend: 10000, openings: 3, min_cgpa: 6.5, max_backlogs: 0,
      allowed_departments: `${IT},Forensic Science`, rounds: 'Aptitude Test,Technical Interview', apply_deadline: '2027-02-01', drive_date: '2027-02-10',
      required_skills: 'Networking,Linux', preferred_skills: 'Python',
      description: 'Learn day-to-day security work with the analyst team.', responsibilities: 'Review alerts; help with vulnerability checks; write short incident notes.' }
  ]
};
const THIRD = process.argv.includes('--third'); // only some companies
const DRIVES = THIRD ? require('./drives-3') : process.argv.includes('--second') ? require('./drives-2') : FIRST_SET;

(async () => {
  if (fs.existsSync(MANIFEST)) throw new Error('The demo drives are already in. Run revert.js first to add them again.');
  const companies = db.prepare('SELECT id, name, owner_id FROM companies ORDER BY id').all().filter(c => !THIRD || DRIVES[c.name]);
  const missing = companies.filter(c => !DRIVES[c.name] || !c.owner_id);
  if (missing.length) throw new Error(`No demo drives prepared for: ${missing.map(c => c.name).join(', ')}`);
  for (const d of Object.values(DRIVES).flat()) {
    const wrong = d.allowed_departments.split(',').filter(x => x && !DEPARTMENTS.includes(x));
    if (wrong.length) throw new Error(`Unknown department: ${wrong}`);
  }

  fs.mkdirSync(OUT, { recursive: true });
  const backup = path.join(OUT, `placement-before-${new Date().toISOString().replace(/[:.]/g, '-')}.db`);
  await db.backup(backup);

  const added = db.transaction(() => companies.flatMap(c => DRIVES[c.name].map(d => {
    const row = {
      role_type: 'fulltime', allowed_batches: '2026,2027', ...d, description: `${d.description} (Demo drive)`,
      company_id: c.id, created_by: c.owner_id, status: 'open'
    };
    const keys = Object.keys(row);
    const id = db.prepare(`INSERT INTO drives (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`).run(...Object.values(row)).lastInsertRowid;
    db.prepare('UPDATE drives SET is_demo = 1 WHERE id = ?').run(id);
    return { id: Number(id), company: c.name, title: d.title };
  })))();
  fs.writeFileSync(MANIFEST, JSON.stringify({ added_at: new Date().toISOString(), backup, drives: added }, null, 2));
  for (const d of added) refreshDriveRecommendations(d.id, 'drive_opened', `Drive "${d.title}" opened for applications.`);
  console.table(added);
  console.log(`Backup: ${backup}`);
  db.close();
})().catch(e => { console.error(e.message); process.exit(1); });
