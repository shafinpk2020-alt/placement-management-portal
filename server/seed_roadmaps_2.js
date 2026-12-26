'use strict';
/**
 * Second set of career roadmaps, mostly for students outside computer science,
 * and the departments that suit the first seven. Added once (marked in
 * officer_activity_logs), so staff edits and deletions stay.
 *
 * Step: [weeks, title, description, [skills]]
 */
const db = require('./db');

const IT = ['Computer Science', 'Computer Application'];
const NUMBERS = ['Data Science and Analytics', 'Mathematics', 'Statistics'];
const BUSINESS = ['Commerce', 'Business Administration', 'Economics'];
const LANGUAGES = ['English', 'Malayalam', 'Hindi', 'Arabic'];
const SCIENCE = ['Physics', 'Chemistry', 'Botany', 'Zoology'];

const ROADMAPS = [
  {
    title: 'Accounts and GST Executive Roadmap', slug: 'accounts-gst-executive-roadmap', role: 'Accounts and GST Executive',
    level: 'Beginner', weeks: 14, departments: ['Commerce', 'Business Administration', 'Economics'],
    summary: 'From accounting basics to Tally, GST returns and month-end work, ready for accounts trainee and audit assistant jobs.',
    steps: [
      ['1-3', 'Accounting basics', 'Journal, ledger, trial balance and final accounts. Practise by writing one month of entries for a small shop.', ['Accounting', 'Bookkeeping']],
      ['4-7', 'Tally and Excel', 'Create a company in Tally, post vouchers, manage stock and reconcile the bank. Use SUMIFS, lookups and pivot tables in Excel.', ['Tally', 'Advanced Excel', 'Bank Reconciliation']],
      ['8-11', 'GST, TDS and payroll', 'Tax invoices, input tax credit, the main GST returns, TDS basics and a simple salary sheet. Rates and due dates change, so check the official GST and income tax websites.', ['GST', 'TDS', 'Payroll']],
      ['12-14', 'Month-end work and interviews', 'Prepare a month-end checklist, a profit and loss statement and a short report. Practise explaining each entry aloud.', ['Financial Reporting', 'Communication']]
    ]
  },
  {
    title: 'Digital Marketing Executive Roadmap', slug: 'digital-marketing-executive-roadmap', role: 'Digital Marketing Executive',
    level: 'Beginner', weeks: 12, departments: ['Business Administration', 'Commerce', 'Journalism and Mass Communication', 'Tourism and Hospitality Management', 'English'],
    summary: 'Learn search, social media, paid ads and reporting by running a small real campaign you can show to employers.',
    steps: [
      ['1-3', 'Marketing and content basics', 'Customer groups, brand message and a one-month content calendar for a local business or college club.', ['Digital Marketing', 'Content Writing']],
      ['4-6', 'Search and websites', 'Keyword research, page titles, simple on-page SEO and a basic WordPress site.', ['SEO', 'WordPress']],
      ['7-9', 'Social media and paid ads', 'Plan posts and short videos, learn how ad targeting and budgets work, and design creatives in Canva.', ['Social Media Marketing', 'Google Ads', 'Canva']],
      ['10-12', 'Measuring results and portfolio', 'Read visits, clicks and conversions in Google Analytics. Write a two-page case study of your campaign.', ['Google Analytics', 'Advanced Excel', 'Communication']]
    ]
  },
  {
    title: 'Banking and Government Exams Roadmap', slug: 'banking-government-exams-roadmap', role: 'Banking and Government Jobs',
    level: 'Beginner', weeks: 24, departments: [],
    summary: 'A steady six-month plan for bank, SSC and Kerala PSC exams, open to graduates of any department.',
    steps: [
      ['1-4', 'Choose your exams and plan', 'Read the official notifications for bank (IBPS, SBI), SSC and Kerala PSC exams. Note the age limit, eligibility, syllabus and dates, then make a weekly timetable.', ['Time Management', 'Exam Planning']],
      ['5-12', 'Aptitude and reasoning', 'Percentages, ratio, interest, time and work, data interpretation, puzzles and seating arrangements. Do timed sets every day.', ['Quantitative Aptitude', 'Logical Reasoning', 'Data Interpretation']],
      ['13-18', 'English and general awareness', 'Reading, grammar and cloze tests, with daily current affairs, banking awareness, and Kerala and Indian history and constitution.', ['Verbal Ability', 'Current Affairs', 'Banking Awareness']],
      ['19-24', 'Mock tests and interview', 'Take two full mock tests a week, keep a list of mistakes, and practise interview answers and descriptive writing.', ['Mock Tests', 'Communication']]
    ]
  },
  {
    title: 'Content Writer and Journalist Roadmap', slug: 'content-writer-journalist-roadmap', role: 'Content Writer and Journalist',
    level: 'Beginner', weeks: 14, departments: ['Journalism and Mass Communication', ...LANGUAGES, 'History', 'Islamic History', 'Political Science'],
    summary: 'Build clear writing, reporting and editing skills in English or your own language, and finish with a published portfolio.',
    steps: [
      ['1-3', 'Clear writing', 'Short sentences, strong openings, grammar and editing your own work. Write 300 words every day.', ['Content Writing', 'Editing', 'Grammar']],
      ['4-7', 'Reporting and research', 'Find a story, interview people, check facts, quote fairly and avoid plagiarism. Cover two campus events.', ['Reporting', 'Research', 'Fact Checking']],
      ['8-11', 'Writing for the web and video', 'Headlines, SEO basics, captions, scripts for short videos, and translation between Malayalam, Hindi, Arabic or English.', ['SEO', 'Script Writing', 'Translation']],
      ['12-14', 'Portfolio and first work', 'Publish eight good pieces on a blog, ask for feedback, and apply for internships with newspapers, channels and agencies.', ['Portfolio', 'Communication', 'Digital Marketing']]
    ]
  },
  {
    title: 'UI/UX Designer Roadmap', slug: 'ui-ux-designer-roadmap', role: 'UI/UX Designer',
    level: 'Beginner', weeks: 16, departments: [...IT, 'Journalism and Mass Communication', 'Psychology'],
    summary: 'Design apps and websites people find easy to use, from research and wireframes to a Figma portfolio.',
    steps: [
      ['1-4', 'Design basics', 'Layout, spacing, colour contrast and typography. Redesign one screen you use every day and explain each change.', ['Visual Design', 'Typography', 'Figma']],
      ['5-8', 'User research', 'Interview five users, write their problems in plain words, and map the steps they take.', ['User Research', 'User Journeys', 'Communication']],
      ['9-12', 'Wireframes and prototypes', 'Draw wireframes, build components and a clickable prototype, then test it with real users.', ['Wireframing', 'Prototyping', 'Usability Testing']],
      ['13-16', 'Handover and portfolio', 'Learn enough HTML and CSS to work with developers, check accessibility, and write three case studies.', ['HTML', 'CSS', 'Accessibility', 'Portfolio']]
    ]
  },
  {
    title: 'Machine Learning Engineer Roadmap', slug: 'machine-learning-engineer-roadmap', role: 'Machine Learning Engineer',
    level: 'Advanced', weeks: 24, departments: [...NUMBERS, ...IT, 'Physics'],
    summary: 'Go from Python and statistics to training, checking and deploying machine learning models.',
    steps: [
      ['1-6', 'Python and mathematics', 'NumPy, Pandas and plots, with the linear algebra, probability and statistics that models are built on.', ['Python', 'Pandas', 'Statistics', 'Linear Algebra']],
      ['7-13', 'Core machine learning', 'Regression, classification, trees and clustering in scikit-learn. Split data properly and choose the right measure.', ['Machine Learning', 'Scikit-learn', 'SQL']],
      ['14-19', 'Deep learning', 'Neural networks in PyTorch or TensorFlow, then one image project or one text project.', ['Deep Learning', 'PyTorch', 'Natural Language Processing']],
      ['20-24', 'Deploy and explain', 'Serve a model through an API, package it in Docker, watch its accuracy, and write about its limits and fairness.', ['REST APIs', 'Docker', 'Git']]
    ]
  },
  {
    title: 'Cloud and DevOps Engineer Roadmap', slug: 'cloud-devops-engineer-roadmap', role: 'Cloud and DevOps Engineer',
    level: 'Intermediate', weeks: 20, departments: IT,
    summary: 'Learn to build, release and run software reliably with Linux, containers, pipelines and a cloud platform.',
    steps: [
      ['1-5', 'Linux, networking and Git', 'The command line, permissions, processes, DNS, ports and HTTP. Keep all your work in Git and write small Bash scripts.', ['Linux', 'Networking', 'Git', 'Bash']],
      ['6-10', 'Containers and pipelines', 'Write a Dockerfile, run several services together, and build a pipeline that tests and releases an app.', ['Docker', 'CI/CD', 'GitHub Actions']],
      ['11-15', 'Cloud platform', 'Virtual machines, storage, databases, access rules and costs on AWS or Azure. Set a budget alert before you start.', ['AWS', 'Cloud Computing', 'IAM']],
      ['16-20', 'Automation and monitoring', 'Describe servers as code with Terraform, learn Kubernetes basics, and add logs, metrics and alerts.', ['Terraform', 'Kubernetes', 'Monitoring']]
    ]
  },
  {
    title: 'Business Analyst Roadmap', slug: 'business-analyst-roadmap', role: 'Business Analyst',
    level: 'Intermediate', weeks: 16, departments: [...BUSINESS, 'Statistics', 'Mathematics', 'Data Science and Analytics'],
    summary: 'Connect business needs with data and software: gather requirements, analyse numbers and present clear advice.',
    steps: [
      ['1-4', 'How businesses work', 'Revenue, cost, profit and key measures. Draw the steps of one real process, such as admissions or billing.', ['Business Analysis', 'Process Mapping', 'Communication']],
      ['5-9', 'Excel and SQL', 'Clean data, build pivot tables and dashboards, and answer business questions with SQL joins and grouping.', ['Advanced Excel', 'SQL', 'Data Analysis']],
      ['10-13', 'Requirements and dashboards', 'Interview stakeholders, write user stories with clear acceptance points, and build a Power BI report.', ['Requirements Gathering', 'User Stories', 'Power BI']],
      ['14-16', 'Case studies and presenting', 'Solve three case studies, and present each in five slides: problem, evidence, choices, advice, next step.', ['Case Studies', 'Presentation', 'Problem Solving']]
    ]
  },
  {
    title: 'Teaching and Academic Career Roadmap', slug: 'teaching-academic-career-roadmap', role: 'Teacher or Lecturer',
    level: 'Intermediate', weeks: 24, departments: [...LANGUAGES, ...SCIENCE, 'Mathematics', 'Statistics', 'Economics', 'History', 'Islamic History', 'Political Science', 'Psychology', 'Physical Education'],
    summary: 'Prepare for school and college teaching: qualifications, eligibility tests, lesson planning and a demo class.',
    steps: [
      ['1-4', 'Choose your level', 'Compare school, higher secondary and college teaching. Check which need a B.Ed, K-TET, SET or UGC NET in the official notifications, and note the dates.', ['Career Planning', 'Research']],
      ['5-12', 'Subject and test preparation', 'Revise your degree subject by unit, and study teaching methods, child development and research aptitude with past papers.', ['Subject Knowledge', 'Teaching Aptitude', 'Mock Tests']],
      ['13-18', 'Teaching practice', 'Write lesson plans with clear goals, teach juniors or volunteer at a local class, and ask for feedback.', ['Lesson Planning', 'Classroom Management', 'Communication']],
      ['19-24', 'Digital teaching and interview', 'Make slides, a short video lesson and an online quiz. Prepare a ten-minute demo class and a teaching portfolio.', ['Presentation', 'Digital Teaching', 'Portfolio']]
    ]
  }
];

/** Departments for the first seven roadmaps, which had none. */
const FIRST_SET = {
  'full-stack-developer-roadmap': IT,
  'cybersecurity-roadmap': [...IT, 'Forensic Science'],
  'python-developer-roadmap': [...IT, ...NUMBERS, 'Physics'],
  'java-developer-roadmap': IT,
  'web-developer-roadmap': IT,
  'data-analyst-roadmap': [...NUMBERS, 'Economics', 'Commerce', 'Business Administration'],
  'software-testing-roadmap': [...IT, 'Mathematics']
};

const ACTION = 'career_roadmaps_set_2_seeded';

/** Adds the set once. Returns how many roadmaps were added (0 when already done). */
function ensureRoadmapSet2Seeded() {
  if (db.prepare('SELECT 1 FROM officer_activity_logs WHERE action = ?').get(ACTION)) return 0;
  return db.transaction(() => {
    const fill = db.prepare("UPDATE career_roadmaps SET departments = ? WHERE slug = ? AND departments = ''");
    for (const [slug, list] of Object.entries(FIRST_SET)) fill.run(list.join(', '), slug);
    const add = db.prepare(`
      INSERT OR IGNORE INTO career_roadmaps (title, slug, role_track, summary, difficulty, estimated_weeks, steps_json, departments, status, is_visible, publish_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'published', 1, datetime('now'))`);
    let added = 0;
    for (const r of ROADMAPS) {
      const steps = r.steps.map(([weeks, title, description, skills], i) => ({ phase: `Phase ${i + 1} · Weeks ${weeks}`, title, description, skills }));
      added += add.run(r.title, r.slug, r.role, r.summary, r.level, r.weeks, JSON.stringify(steps), r.departments.join(', ')).changes;
    }
    db.prepare(`INSERT INTO officer_activity_logs (actor_id, actor_role, action, entity_type, entity_id, summary)
                VALUES (NULL, 'system', ?, 'career_roadmap', NULL, ?)`).run(ACTION, `Added ${added} career roadmaps`);
    return added;
  })();
}

module.exports = { ensureRoadmapSet2Seeded, ROADMAPS, FIRST_SET };
