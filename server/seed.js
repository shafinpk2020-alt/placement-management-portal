'use strict';
/**
 * Seeds the portal with a realistic demo dataset.
 *   node server/seed.js           -> adds demo data if the DB is empty
 *   node server/seed.js --fresh   -> wipes everything and re-seeds
 */
const bcrypt = require('bcryptjs');
const db = require('./db');
const { DEPARTMENTS } = require('./config');

const FRESH = process.argv.includes('--fresh');
const hash = (p) => bcrypt.hashSync(p, 10);
const PASSWORD = 'meskc@2026';

if (FRESH) {
  // Skill Academy (children first). The course itself is added again by
  // ensureAcademySeeded() the next time the server starts.
  db.exec(`DELETE FROM course_activity_logs; DELETE FROM certificates; DELETE FROM certificate_requests;
           DELETE FROM course_project_reviews; DELETE FROM course_projects;
           DELETE FROM assignment_reviews; DELETE FROM assignment_submissions; DELETE FROM course_assignments;
           DELETE FROM course_attempt_grants; DELETE FROM course_exam_attempts; DELETE FROM course_quiz_attempts;
           DELETE FROM course_quiz_questions; DELETE FROM course_final_exams; DELETE FROM course_quizzes;
           DELETE FROM module_progress; DELETE FROM course_progress; DELETE FROM course_enrollments;
           DELETE FROM course_lessons; DELETE FROM course_modules; DELETE FROM courses;`);
  db.exec(`DELETE FROM recommendation_history; DELETE FROM job_recommendations;
           DELETE FROM recruiter_shortlists; DELETE FROM project_reviews; DELETE FROM project_images;
           DELETE FROM project_technologies; DELETE FROM student_projects; DELETE FROM student_profile_visibility;
           DELETE FROM coding_leaderboard; DELETE FROM coding_submissions; DELETE FROM coding_participants;
           DELETE FROM competition_questions; DELETE FROM coding_competitions; DELETE FROM coding_test_cases;
           DELETE FROM coding_questions;
           DELETE FROM assessment_results; DELETE FROM student_answers; DELETE FROM assessment_attempts;
           DELETE FROM assessment_questions; DELETE FROM question_options; DELETE FROM questions;
           DELETE FROM assessments; DELETE FROM assessment_categories;
           DELETE FROM resume_records; DELETE FROM career_roadmaps; DELETE FROM interview_guides;
           DELETE FROM learning_links; DELETE FROM career_resources;
           DELETE FROM officer_activity_logs; DELETE FROM officer_permissions; DELETE FROM officers;
           DELETE FROM application_events; DELETE FROM interviews; DELETE FROM applications;
           DELETE FROM drives; DELETE FROM companies; DELETE FROM students;
           DELETE FROM notifications; DELETE FROM announcements; DELETE FROM users;
           DELETE FROM sqlite_sequence;`);
  console.log('Cleared existing data.');
}

if (db.prepare('SELECT COUNT(*) c FROM users').get().c > 0) {
  console.log('Database already has data. Run with --fresh to reset.');
  process.exit(0);
}

const addUser = db.prepare(
  'INSERT INTO users (email, password_hash, role, name, phone, status) VALUES (?,?,?,?,?,?)'
);
const addStudent = db.prepare(`INSERT INTO students
  (user_id, roll_no, department, programme, batch_year, gender, cgpa, tenth_pct, twelfth_pct,
   backlogs_active, skills, certifications, interests, about, github, linkedin, resume_path, resume_name)
  VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
const addCompany = db.prepare(
  'INSERT INTO companies (owner_id, name, website, industry, hq, about, contact_person, verified) VALUES (?,?,?,?,?,?,?,?)'
);

const seed = db.transaction(() => {
  /* ---------------- Placement cell ---------------- */
  const admin = addUser.run('placement@meskc.ac.in', hash(PASSWORD), 'admin',
    'Placement Cell, MESKC', '04924222377', 'active').lastInsertRowid;

  addUser.run('officer@meskc.ac.in', hash(PASSWORD), 'admin',
    'Training & Placement Officer', '9000000000', 'active');

  /* ---------------- Students ---------------- */
  const firstNames = ['Aiswarya', 'Muhammed Shibil', 'Nithin', 'Fathima Nashwa', 'Arjun',
    'Hiba', 'Vishnu', 'Amal', 'Sneha', 'Rehan', 'Devika', 'Anfas',
    'Meenakshi', 'Sreehari', 'Ayisha', 'Jithin', 'Nandana', 'Sahal',
    'Gouri', 'Rashid', 'Athira', 'Faris', 'Anagha', 'Basil'];
  const surnames = ['P J', 'A', 'K M', 'T', 'Menon', 'V P', 'Nair', 'C K', 'Krishnadas',
    'M', 'Raj', 'K P', 'S', 'Varma', 'N', 'Babu'];
  const coreDepts = ['Computer Science', 'Computer Application', 'Data Science and Analytics',
    'Commerce', 'Business Administration', 'Mathematics', 'Statistics',
    'Physics', 'Journalism and Mass Communication', 'Economics'];
  const skillPool = ['Java', 'Python', 'React', 'Node.js', 'SQL', 'MongoDB', 'Git',
    'Tally', 'Advanced Excel', 'Power BI', 'Data Analysis', 'Machine Learning',
    'Figma', 'Communication', 'Content Writing', 'Digital Marketing', 'C++'];
  const certPool = ['AWS Cloud Practitioner', 'Python for Everybody', 'Google Data Analytics',
    'SQL Essential Training', 'React Developer Certificate', 'Tally Prime Certified', 'Cybersecurity Fundamentals'];
  const interestPool = ['Software Development', 'Web Development', 'Data Analytics',
    'AI & Machine Learning', 'Accounting & Finance', 'UI/UX Design', 'Cloud Computing', 'Quality Assurance'];

  const rand = (a) => a[Math.floor(Math.random() * a.length)];
  const pick = (a, n) => [...a].sort(() => Math.random() - 0.5).slice(0, n);

  const studentIds = [];
  for (let i = 0; i < 48; i++) {
    const name = `${rand(firstNames)} ${rand(surnames)}`;
    const dept = i < 30 ? rand(coreDepts) : rand(DEPARTMENTS);
    const email = `student${i + 1}@meskc.ac.in`;
    const uid = addUser.run(email, hash(PASSWORD), 'student', name,
      `9${Math.floor(100000000 + Math.random() * 899999999)}`, 'active').lastInsertRowid;

    addStudent.run(
      uid,
      `MESKC${2023 + (i % 2)}${String(100 + i)}`,
      dept,
      dept.includes('Commerce') ? 'B.Com' : dept.includes('Business') ? 'BBA'
        : dept.includes('Application') ? 'BCA' : 'B.Sc',
      2026 + (i % 2),
      i % 3 === 0 ? 'Female' : 'Male',
      Number((6.2 + Math.random() * 3.6).toFixed(2)),
      Number((60 + Math.random() * 38).toFixed(1)),
      Number((58 + Math.random() * 40).toFixed(1)),
      i % 7 === 0 ? 1 : 0,
      pick(skillPool, 3 + (i % 4)).join(', '),
      i % 2 === 0 ? pick(certPool, 1 + (i % 2)).join(', ') : '',
      pick(interestPool, 2).join(', '),
      'Final year student at MES Kalladi College, looking for a role where I can keep learning.',
      `https://github.com/student${i + 1}`,
      `https://linkedin.com/in/student${i + 1}`,
      i % 5 === 0 ? null : `seed://resume-${i + 1}.pdf`,
      i % 5 === 0 ? null : `resume-${i + 1}.pdf`
    );
    studentIds.push(uid);
  }

  /* ---------------- Recruiters & companies ---------------- */
  const companySpecs = [
    ['hr@prodevinfo.com', 'Prodev Info Solutions Pvt. Ltd.', 'Anjana Menon', 'IT Services',
      'Mannarkkad Campus IT Park', 'Software services partner operating out of the MESKC campus IT park.'],
    ['careers@gtec.in', 'G-TEC Education', 'Rahul Nambiar', 'EdTech',
      'Kochi, Kerala', 'Skilling and placement partner that runs the annual campus job fair.'],
    ['talent@infoparkworks.in', 'Infopark Works', 'Divya S', 'IT Services',
      'Kakkanad, Kochi', 'Product engineering teams hiring freshers across Kerala campuses.'],
    ['hiring@southledger.co.in', 'SouthLedger Advisory', 'Praveen Kumar', 'Finance & Accounting',
      'Coimbatore, Tamil Nadu', 'Audit and bookkeeping firm recruiting commerce graduates.'],
    ['jobs@zenithanalytics.ai', 'Zenith Analytics', 'Meera Raghavan', 'Data & Analytics',
      'Bengaluru, Karnataka', 'Analytics consultancy hiring for data and reporting roles.']
  ];

  const companyIds = [];
  companySpecs.forEach(([email, cname, person, industry, hq, about], i) => {
    const status = i === companySpecs.length - 1 ? 'pending' : 'active';
    const uid = addUser.run(email, hash(PASSWORD), 'recruiter', person,
      `8${Math.floor(100000000 + Math.random() * 899999999)}`, status).lastInsertRowid;
    const cid = addCompany.run(uid, cname, `https://${email.split('@')[1]}`, industry, hq, about,
      person, status === 'active' ? 1 : 0).lastInsertRowid;
    companyIds.push({ cid, uid, status, name: cname });
  });

  /* ---------------- Drives ---------------- */
  const addDrive = db.prepare(`INSERT INTO drives
    (company_id, created_by, title, role_type, description, responsibilities, location,
     ctc_min, ctc_max, stipend, bond_months, openings, min_cgpa, max_backlogs,
     min_tenth, min_twelfth, allowed_departments, allowed_batches, rounds,
     apply_deadline, drive_date, status,
     required_skills, preferred_skills, required_qualifications, experience_domain)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);

  const future = (days) => {
    const d = new Date(); d.setDate(d.getDate() + days);
    return d.toISOString().slice(0, 10);
  };

  const driveSpecs = [
    [0, 'Junior Software Engineer', 'fulltime',
      'Build and maintain web applications for clients across healthcare and logistics. Freshers are paired with a mentor for the first three months.',
      'Write and review JavaScript and Java code; take features from ticket to release; join daily stand-ups.',
      'Mannarkkad (on campus)', 3.6, 5.2, 0, 12, 8, 6.5, 0, 60, 60,
      'Computer Science,Computer Application,Data Science and Analytics', '2026,2027',
      'Aptitude Test,Coding Round,Technical Interview,HR Interview', future(14), future(24), 'open',
      'Java, JavaScript, SQL, Git', 'React, Node.js, REST API', 'B.Sc, BCA, M.Sc', 'Software Development'],

    [1, 'Campus Job Fair 2026 — Multi-role', 'fulltime',
      'Open recruitment drive covering support, sales, training and back-office roles across 40+ partner companies.',
      'Roles are matched after the screening round based on your stream and interests.',
      'MESKC Campus', 2.4, 4.0, 0, 0, 60, 5.0, 2, 0, 0,
      '', '2026,2027', 'Registration,Group Discussion,Personal Interview', future(9), future(18), 'open',
      'Communication, Advanced Excel', 'Content Writing, Digital Marketing, SQL', 'Any Graduate', 'Business & Support'],

    [2, 'Associate Frontend Developer', 'fulltime',
      'Work on React interfaces for a logistics product used across three states.',
      'Build components against Figma specs; write tests; pair with the design team weekly.',
      'Kakkanad, Kochi', 4.0, 6.5, 0, 0, 5, 7.0, 0, 65, 65,
      'Computer Science,Computer Application,Data Science and Analytics', '2026',
      'Online Assessment,Technical Interview,Culture Fit', future(20), future(30), 'open',
      'React, JavaScript, HTML, CSS, Git', 'Figma, TypeScript, Node.js', 'B.Sc, BCA', 'Web Application'],

    [3, 'Accounts Trainee', 'fulltime',
      'Support statutory audit and bookkeeping engagements for small and mid-size clients.',
      'Prepare ledgers and reconciliations in Tally; assist seniors during audit season.',
      'Coimbatore', 2.8, 3.6, 0, 24, 12, 6.0, 1, 0, 0,
      'Commerce,Business Administration,Economics', '2026,2027',
      'Aptitude Test,Domain Test,Personal Interview', future(11), future(21), 'open',
      'Tally, Advanced Excel, Accounting', 'Communication, SQL, Power BI', 'B.Com, BBA, M.Com', 'Finance & Accounting'],

    [4, 'Data Analyst Intern', 'internship',
      'Six-month paid internship working on client reporting dashboards, with a pre-placement offer for strong performers.',
      'Clean datasets, build Power BI dashboards, present weekly findings.',
      'Remote / Bengaluru', 0, 0, 18000, 0, 4, 7.5, 0, 70, 70,
      'Data Science and Analytics,Statistics,Mathematics,Computer Science', '2026',
      'Screening Call,Case Study,Final Interview', future(6), future(15), 'pending',
      'Python, SQL, Power BI, Data Analysis', 'Advanced Excel, Machine Learning', 'B.Sc, M.Sc, BCA', 'Data Science & Analytics'],

    [0, 'QA Engineer Trainee', 'fulltime',
      'Manual and automated testing for web products.',
      'Write test cases, run regression suites, log and verify defects.',
      'Mannarkkad (on campus)', 3.0, 4.2, 0, 12, 6, 6.0, 1, 0, 0,
      'Computer Science,Computer Application,Physics,Mathematics', '2026,2027',
      'Aptitude Test,Technical Interview,HR Interview', future(-6), future(4), 'closed',
      'Testing, Java, SQL, Git', 'JavaScript, Python, Communication', 'B.Sc, BCA', 'Quality Assurance']
  ];

  const driveIds = [];
  driveSpecs.forEach(spec => {
    const c = companyIds[spec[0]];
    const id = addDrive.run(c.cid, c.uid, ...spec.slice(1)).lastInsertRowid;
    driveIds.push(id);
  });

  /* ---------------- Applications ---------------- */
  const addApp = db.prepare(
    'INSERT OR IGNORE INTO applications (drive_id, student_id, status, current_round, cover_note) VALUES (?,?,?,?,?)'
  );
  const addEvent = db.prepare(
    'INSERT INTO application_events (application_id, actor_id, from_status, to_status, note) VALUES (?,?,?,?,?)'
  );

  const statuses = ['applied', 'applied', 'shortlisted', 'in_process', 'rejected', 'offered', 'hired'];
  let hires = 0;

  driveIds.forEach((did, di) => {
    const applicants = pick(studentIds, 8 + Math.floor(Math.random() * 12));
    applicants.forEach((sid, si) => {
      const status = di === 4 ? 'applied' : statuses[(si + di) % statuses.length];
      const info = addApp.run(did, sid, status, 'Aptitude Test',
        'I am interested in this role and believe my coursework and projects are a good match.');
      if (!info.lastInsertRowid) return;

      addEvent.run(info.lastInsertRowid, sid, null, 'applied', 'Application submitted');
      if (status !== 'applied') {
        addEvent.run(info.lastInsertRowid, null, 'applied', status, `Moved to ${status} after screening`);
      }
      if (status === 'hired' && hires < 9) {
        const drive = db.prepare('SELECT d.*, c.name FROM drives d JOIN companies c ON c.id = d.company_id WHERE d.id = ?').get(did);
        db.prepare('UPDATE students SET placed = 1, placed_company = ?, placed_package = ? WHERE user_id = ?')
          .run(drive.name, drive.ctc_max || 3.5, sid);
        hires++;
      }
    });
  });

  /* ---------------- Announcements ---------------- */
  const addAnn = db.prepare('INSERT INTO announcements (author_id, title, body, pinned) VALUES (?,?,?,?)');
  addAnn.run(admin, 'Pre-placement training starts Monday',
    'Aptitude and communication sessions run every weekday, 3:30 pm at the Seminar Hall. Attendance is counted towards drive eligibility.', 1);
  addAnn.run(admin, 'Update your profile before the job fair',
    'Drives now check CGPA, backlogs and resume automatically. An incomplete profile will block your application.', 1);
  addAnn.run(admin, 'Mock interview week',
    'Alumni volunteers will take mock interviews for final-year students. Sign up at the placement cell.', 0);

  console.log(`Seeded: 50 users, ${companyIds.length} companies, ${driveIds.length} drives, ${hires} hires.`);
});

seed();
require('./demo_records').markSeedRecords(db); // this is sample data, and the dashboards say so
require('./seed_modules').ensureModulesSeeded();
require('./seed_coding_projects').ensureCodingAndProjectsSeeded();

console.log(`
  Demo accounts (password for all: ${PASSWORD})
  ---------------------------------------------------------
  Placement cell   placement@meskc.ac.in
  Placement cell   officer@meskc.ac.in
  Career Officer   cao@meskc.ac.in
  Recruiter        hr@prodevinfo.com
  Recruiter        careers@gtec.in
  Recruiter        talent@infoparkworks.in
  Recruiter        hiring@southledger.co.in
  Recruiter        jobs@zenithanalytics.ai   (pending approval)
  Student          student1@meskc.ac.in ... student48@meskc.ac.in
`);
