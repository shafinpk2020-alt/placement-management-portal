'use strict';
const bcrypt = require('bcryptjs');
const db = require('./db');
const { grantDefaultPermissions } = require('./utils/activity');

const DEFAULT_PW = 'meskc@2026';

function slugify(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

function ensureModulesSeeded() {
  const hash = bcrypt.hashSync(DEFAULT_PW, 10);

  db.transaction(() => {
    /* 1. Career & Assessment Officer demo account */
    let officer = db.prepare("SELECT * FROM users WHERE email = 'cao@meskc.ac.in'").get();
    if (!officer) {
      const admin = db.prepare("SELECT id FROM users WHERE role = 'admin' ORDER BY id ASC LIMIT 1").get();
      const info = db.prepare(
        'INSERT INTO users (email, password_hash, role, name, phone, status) VALUES (?,?,?,?,?,?)'
      ).run('cao@meskc.ac.in', hash, 'officer', 'Dr. Fathima Rahman', '9447123456', 'active');
      officer = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
      db.prepare(`
        INSERT OR IGNORE INTO officers (user_id, employee_id, designation, department, bio, is_active, created_by)
        VALUES (?, ?, ?, ?, ?, 1, ?)
      `).run(
        officer.id,
        'MESKC-CAO-01',
        'Career & Assessment Officer',
        'Training & Placement Cell',
        'Leads campus career readiness programs, resume workshops, and online skill assessments.',
        admin ? admin.id : null
      );
      grantDefaultPermissions(officer.id, admin ? admin.id : null);
    }

    const actorId = officer.id;

    /* 2. All 13 Assessment Categories */
    const categories = [
      ['Aptitude Test', '🧠', 'General campus placement aptitude practice'],
      ['Logical Reasoning', '🧩', 'Puzzles, syllogisms, seating arrangement, and pattern logic'],
      ['Quantitative Aptitude', '📐', 'Percentages, ratios, probability, time-speed-distance, and data interpretation'],
      ['Verbal Ability', '📖', 'Reading comprehension, grammar, vocabulary, and sentence correction'],
      ['Technical MCQ', '⚙️', 'Core CS fundamentals: OS, CN, OOPs, and software engineering'],
      ['Programming Fundamentals', '💻', 'Control flow, complexity, arrays, strings, and recursion'],
      ['Python', '🐍', 'Python syntax, data structures, OOP, and standard library'],
      ['Java', '☕', 'Core Java, JVM, Collections, exception handling, and OOP'],
      ['C Programming', '🔤', 'Pointers, memory management, structs, and bitwise operations'],
      ['Database Management Systems', '🗄️', 'Normalization, ACID transactions, indexing, and ER modeling'],
      ['SQL', '🔍', 'Joins, aggregations, window functions, and subqueries'],
      ['Web Development', '🌐', 'HTML5, CSS3, JavaScript, HTTP, REST APIs, and security'],
      ['Cybersecurity Fundamentals', '🛡️', 'CIA triad, OWASP Top 10, networking security, and cryptography']
    ];

    const addCat = db.prepare(`
      INSERT OR IGNORE INTO assessment_categories (name, slug, description, icon, is_active, created_by)
      VALUES (?, ?, ?, ?, 1, ?)
    `);
    for (const [name, icon, desc] of categories) {
      addCat.run(name, slugify(name), desc, icon, actorId);
    }

    const catByName = Object.fromEntries(
      db.prepare('SELECT id, name FROM assessment_categories').all().map(c => [c.name, c.id])
    );

    /* 3. All 7 Career Roadmaps */
    if (db.prepare('SELECT COUNT(*) c FROM career_roadmaps').get().c === 0) {
      const roadmaps = [
        {
          title: 'Full Stack Developer Roadmap',
          role_track: 'Full Stack Developer',
          difficulty: 'Intermediate',
          weeks: 20,
          summary: 'End-to-end roadmap covering web foundations, frontend frameworks, backend APIs, relational databases, and deployment.',
          steps: [
            { phase: 'Phase 1 · Weeks 1-4', title: 'Web Foundations & Git', description: 'HTML5 semantics, responsive CSS Flexbox/Grid, modern ES6+ JavaScript, Git & GitHub workflows.', skills: ['HTML5', 'CSS3', 'JavaScript', 'Git'] },
            { phase: 'Phase 2 · Weeks 5-9', title: 'Frontend Engineering', description: 'Component architecture, state management, REST consumption, and accessible UI design.', skills: ['React', 'DOM APIs', 'TypeScript', 'Tailwind / CSS'] },
            { phase: 'Phase 3 · Weeks 10-15', title: 'Backend APIs & Databases', description: 'Node.js / Express REST services, authentication with JWT, SQL modeling, and query optimization.', skills: ['Node.js', 'Express', 'PostgreSQL / SQLite', 'JWT Auth'] },
            { phase: 'Phase 4 · Weeks 16-20', title: 'Testing, Docker & Capstone', description: 'Automated testing, security hardening, containerization, and deploying two portfolio projects.', skills: ['Testing', 'Docker', 'CI/CD', 'Cloud Deployment'] }
          ]
        },
        {
          title: 'Cybersecurity Roadmap',
          role_track: 'Cybersecurity',
          difficulty: 'Intermediate',
          weeks: 18,
          summary: 'Structured path from networking and Linux fundamentals to defensive operations, web app security, and ethical hacking.',
          steps: [
            { phase: 'Phase 1 · Weeks 1-4', title: 'Networking & Linux Core', description: 'TCP/IP, OSI layers, DNS, HTTP, subnetting, and Linux command-line administration.', skills: ['TCP/IP', 'Linux CLI', 'Wireshark', 'Bash'] },
            { phase: 'Phase 2 · Weeks 5-9', title: 'Security Principles & Cryptography', description: 'CIA triad, PKI, TLS, hashing, IAM, and OS hardening.', skills: ['Cryptography', 'IAM', 'TLS/SSL', 'System Hardening'] },
            { phase: 'Phase 3 · Weeks 10-14', title: 'Web & Application Security', description: 'OWASP Top 10, SQL injection, XSS, CSRF, Burp Suite testing, and secure coding.', skills: ['OWASP Top 10', 'Burp Suite', 'AppSec', 'Nmap'] },
            { phase: 'Phase 4 · Weeks 15-18', title: 'SOC Monitoring & Labs', description: 'SIEM log analysis, incident response playbooks, and CTF practice labs.', skills: ['SIEM', 'Incident Response', 'Threat Hunting'] }
          ]
        },
        {
          title: 'Python Developer Roadmap',
          role_track: 'Python Developer',
          difficulty: 'Beginner',
          weeks: 16,
          summary: 'Master clean Python programming, data structures, backend APIs with FastAPI/Django, and automation.',
          steps: [
            { phase: 'Phase 1 · Weeks 1-4', title: 'Core Python & OOP', description: 'Data types, comprehensions, iterators, generators, classes, and virtual environments.', skills: ['Python 3', 'OOP', 'venv', 'pytest'] },
            { phase: 'Phase 2 · Weeks 5-8', title: 'DSA & Problem Solving', description: 'Lists, dicts, trees, graphs, recursion, and algorithmic complexity in Python.', skills: ['Algorithms', 'Collections', 'Complexity'] },
            { phase: 'Phase 3 · Weeks 9-13', title: 'Web Backends & SQL', description: 'Build REST APIs with FastAPI or Django REST Framework backed by SQL databases.', skills: ['FastAPI', 'Django', 'SQL', 'ORM'] },
            { phase: 'Phase 4 · Weeks 14-16', title: 'Automation & Deployment', description: 'API integrations, background tasks, unit tests, and cloud hosting.', skills: ['Automation', 'REST APIs', 'Docker'] }
          ]
        },
        {
          title: 'Java Developer Roadmap',
          role_track: 'Java Developer',
          difficulty: 'Intermediate',
          weeks: 18,
          summary: 'Enterprise-ready Java track from OOP and Collections to Spring Boot microservices and SQL.',
          steps: [
            { phase: 'Phase 1 · Weeks 1-5', title: 'Core Java & JVM', description: 'OOP principles, interfaces, generics, streams, exception handling, and memory model.', skills: ['Java 17+', 'OOP', 'Streams API', 'Collections'] },
            { phase: 'Phase 2 · Weeks 6-9', title: 'Data Structures & Concurrency', description: 'HashMap internals, trees, multithreading, ExecutorService, and JUnit 5.', skills: ['DSA', 'Multithreading', 'JUnit 5'] },
            { phase: 'Phase 3 · Weeks 10-15', title: 'Spring Boot & JPA', description: 'Dependency injection, Spring MVC REST APIs, Spring Data JPA, and Spring Security.', skills: ['Spring Boot', 'Hibernate/JPA', 'REST', 'SQL'] },
            { phase: 'Phase 4 · Weeks 16-18', title: 'Build Tools & Microservices', description: 'Maven/Gradle, API documentation, containerization, and interview prep.', skills: ['Maven', 'Swagger', 'Docker'] }
          ]
        },
        {
          title: 'Web Developer Roadmap',
          role_track: 'Web Developer',
          difficulty: 'Beginner',
          weeks: 14,
          summary: 'Practical guide to building fast, responsive, accessible websites and interactive web apps.',
          steps: [
            { phase: 'Phase 1 · Weeks 1-4', title: 'Semantic HTML & Modern CSS', description: 'Flexbox, CSS Grid, responsive breakpoints, accessibility (ARIA), and CSS variables.', skills: ['HTML5', 'CSS Grid', 'Flexbox', 'Responsive Design'] },
            { phase: 'Phase 2 · Weeks 5-9', title: 'JavaScript & Browser APIs', description: 'DOM manipulation, Fetch API, async/await, localStorage, and form validation.', skills: ['JavaScript ES6+', 'Fetch API', 'DOM'] },
            { phase: 'Phase 3 · Weeks 10-14', title: 'UI Frameworks & Performance', description: 'Component patterns, Lighthouse audits, SEO fundamentals, and hosting.', skills: ['React / Vue', 'Web Performance', 'SEO'] }
          ]
        },
        {
          title: 'Data Analyst Roadmap',
          role_track: 'Data Analyst',
          difficulty: 'Beginner',
          weeks: 16,
          summary: 'Turn raw datasets into clear business decisions using Excel, SQL, Python, and BI dashboards.',
          steps: [
            { phase: 'Phase 1 · Weeks 1-4', title: 'Spreadsheets & Statistics', description: 'Pivot tables, XLOOKUP, descriptive statistics, probability, and hypothesis testing.', skills: ['Advanced Excel', 'Statistics', 'Data Cleaning'] },
            { phase: 'Phase 2 · Weeks 5-8', title: 'SQL for Analytics', description: 'Complex JOINs, CTEs, window functions, and cohort analysis.', skills: ['SQL', 'CTEs', 'Window Functions'] },
            { phase: 'Phase 3 · Weeks 9-12', title: 'Python Data Stack', description: 'Data manipulation and visualization with Pandas, NumPy, and Matplotlib.', skills: ['Python', 'Pandas', 'NumPy'] },
            { phase: 'Phase 4 · Weeks 13-16', title: 'BI Dashboards & Storytelling', description: 'Interactive dashboards in Power BI or Tableau and executive case studies.', skills: ['Power BI', 'Tableau', 'Storytelling'] }
          ]
        },
        {
          title: 'Software Testing Roadmap',
          role_track: 'Software Testing',
          difficulty: 'Beginner',
          weeks: 14,
          summary: 'Comprehensive QA engineer roadmap covering manual testing, test design, API testing, and automation.',
          steps: [
            { phase: 'Phase 1 · Weeks 1-4', title: 'QA & SDLC Fundamentals', description: 'STLC, test plans, boundary value analysis, equivalence partitioning, and bug life cycle.', skills: ['Manual Testing', 'Test Cases', 'Jira'] },
            { phase: 'Phase 2 · Weeks 5-8', title: 'API & Database Testing', description: 'REST API verification with Postman, status codes, JSON assertions, and SQL checks.', skills: ['Postman', 'SQL', 'REST APIs'] },
            { phase: 'Phase 3 · Weeks 9-14', title: 'Test Automation & CI', description: 'UI automation with Playwright or Selenium, Page Object Model, and CI pipelines.', skills: ['Playwright', 'Selenium', 'CI/CD'] }
          ]
        }
      ];

      const addRoadmap = db.prepare(`
        INSERT INTO career_roadmaps (title, slug, role_track, summary, difficulty, estimated_weeks, steps_json, status, is_visible, created_by, updated_by)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'published', 1, ?, ?)
      `);
      for (const r of roadmaps) {
        addRoadmap.run(r.title, slugify(r.title), r.role_track, r.summary, r.difficulty, r.weeks, JSON.stringify(r.steps), actorId, actorId);
      }
    }

    /* 4. Career Resources */
    if (db.prepare('SELECT COUNT(*) c FROM career_resources').get().c === 0) {
      const resources = [
        {
          title: 'ATS-Friendly Resume Writing Blueprint for Campus Placements',
          summary: 'Step-by-step guide to formatting your resume, quantifying project outcomes, and passing recruiter screening.',
          content: '1. Keep your resume to 1 page for fresh graduates.\n2. Use clean section headings: Education, Technical Skills, Projects, Internships, Certifications.\n3. Quantify impact with numbers (e.g., "Reduced API response time by 35%").\n4. Tailor your skills section to match the job description keywords honestly.\n5. Export as a clean, text-selectable PDF.',
          content_type: 'job_application',
          category: 'Resume & Applications',
          skill_level: 'Beginner',
          resource_format: 'Article',
          is_recommended: 1
        },
        {
          title: 'Campus Aptitude & Quantitative Speed Techniques',
          summary: 'Mental math shortcuts and topic prioritization for TCS NQT, Infosys, Wipro, and campus drives.',
          content: 'Focus first on high-frequency topics: Percentages, Profit & Loss, Ratio & Proportion, Time & Work, Time-Speed-Distance, Permutations, and Data Interpretation.\nPractice solving 20 mixed problems in 25 minutes with zero calculator dependency.',
          content_type: 'aptitude',
          category: 'Aptitude',
          skill_level: 'Beginner',
          resource_format: 'Article',
          is_recommended: 1
        },
        {
          title: 'Group Discussion (GD) Mastery Playbook',
          summary: 'How to structure openings, cite balanced facts, handle interruptions politely, and summarize effectively.',
          content: 'Do not interrupt aggressively. Use the PREP framework (Point, Reason, Example, Point). Keep a notepad ready to capture peers’ key points so you can build on them or deliver a crisp 30-second conclusion.',
          content_type: 'gd_tips',
          category: 'Communication',
          skill_level: 'Beginner',
          resource_format: 'Article',
          is_recommended: 1
        },
        {
          title: 'System Design & OOPs Revision Sheet for Freshers',
          summary: 'Core concepts on encapsulation, polymorphism, SOLID principles, REST, caching, and SQL indexing.',
          content: 'Review the four pillars of OOP with real project examples from your coursework. Be ready to explain database normalization (1NF, 2NF, 3NF), primary vs foreign keys, and HTTP status codes (200, 201, 400, 401, 403, 404, 500).',
          content_type: 'technical',
          category: 'Computer Science',
          skill_level: 'Intermediate',
          resource_format: 'Article',
          is_recommended: 1
        },
        {
          title: 'Effective Email & Workplace Communication Etiquette',
          summary: 'Templates for cold outreach, interview follow-ups, offer acceptance, and professional workplace messages.',
          content: 'Always use a clear subject line: "[Roll No] - Application for Junior Software Engineer". Keep paragraphs concise, state your call to action clearly, and proofread names and company spellings before sending.',
          content_type: 'communication',
          category: 'Communication',
          skill_level: 'Beginner',
          resource_format: 'Article',
          is_recommended: 0
        },
        {
          title: 'How to Prepare for Your First Technical & HR Rounds',
          summary: 'Actionable checklist covering 7 days before your campus interview drive.',
          content: 'Day 1-2: Re-read every project on your resume and rehearse architecture diagrams.\nDay 3-4: Practice 15 core coding & SQL questions aloud.\nDay 5-6: Rehearse STAR stories for behavioral questions.\nDay 7: Check attire, documents, and sleep well.',
          content_type: 'instructions',
          category: 'Interview Prep',
          skill_level: 'Beginner',
          resource_format: 'Article',
          is_recommended: 0
        }
      ];

      const addRes = db.prepare(`
        INSERT INTO career_resources (title, summary, content, content_type, category, skill_level, resource_format, is_recommended, status, is_visible, publish_at, created_by, updated_by)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'published', 1, datetime('now'), ?, ?)
      `);
      for (const r of resources) {
        addRes.run(r.title, r.summary, r.content, r.content_type, r.category, r.skill_level, r.resource_format, r.is_recommended, actorId, actorId);
      }
    }

    /* 5. External Learning Links */
    if (db.prepare('SELECT COUNT(*) c FROM learning_links').get().c === 0) {
      const links = [
        ['CS50x Introduction to Computer Science', 'Harvard University foundational CS course covering C, Python, SQL, and Web.', 'Programming', 'https://cs50.harvard.edu/x/', '🎓', 'Beginner', 'Course', 1],
        ['MDN Web Docs — Learn Web Development', 'Authoritative HTML, CSS, JavaScript, and Web APIs documentation.', 'Web Development', 'https://developer.mozilla.org/en-US/docs/Learn', '🌐', 'Beginner', 'Website', 1],
        ['SQLBolt Interactive SQL Lessons', 'Learn SQL queries, joins, and aggregations interactively in your browser.', 'Databases & SQL', 'https://sqlbolt.com/', '🗄️', 'Beginner', 'Website', 1],
        ['NeetCode DSA Practice Roadmap', 'Structured coding interview problem list with video explanations.', 'Coding Interviews', 'https://neetcode.io/roadmap', '💻', 'Intermediate', 'Video', 1],
        ['OWASP Top 10 Web Security Risks', 'Essential guide to common web vulnerabilities and secure coding defenses.', 'Cybersecurity', 'https://owasp.org/www-project-top-ten/', '🛡️', 'Intermediate', 'Article', 0],
        ['freeCodeCamp Data Analysis with Python', 'Hands-on certification track covering NumPy, Pandas, and Matplotlib.', 'Data Analytics', 'https://www.freecodecamp.org/learn/data-analysis-with-python/', '📊', 'Beginner', 'Course', 0]
      ];
      const addLink = db.prepare(`
        INSERT INTO learning_links (title, description, category, url, icon, skill_level, resource_type, publish_date, status, is_visible, is_recommended, created_by, updated_by)
        VALUES (?, ?, ?, ?, ?, ?, ?, date('now'), 'published', 1, ?, ?, ?)
      `);
      for (const [title, desc, cat, url, icon, lvl, type, rec] of links) {
        addLink.run(title, desc, cat, url, icon, lvl, type, rec, actorId, actorId);
      }
    }

    /* 6. Interview Guides */
    if (db.prepare('SELECT COUNT(*) c FROM interview_guides').get().c === 0) {
      const guides = [
        ['Tell me about yourself', 'hr', 'HR Basics',
          'How should a fresher answer "Tell me about yourself"?',
          'Use the Present-Past-Future formula (60-90 seconds): Start with your current degree & specialization at MESKC, highlight 1-2 relevant projects or internships with measurable results, and connect why this role excites you.',
          'Keep it structured, enthusiastic, and focused on skills relevant to the role rather than repeating your family background.',
          'Beginner'],
        ['Explain a challenging bug or project problem you solved', 'faq', 'Behavioral (STAR)',
          'Describe a technical challenge you faced in a project and how you resolved it.',
          'Use STAR: Situation (what the project was), Task (what broke or slowed down), Action (how you isolated root cause using logs/profiling and fixed it), Result (measurable improvement and lesson learned).',
          'Prepare at least two STAR stories from your academic or personal projects.',
          'Intermediate'],
        ['Difference between Process and Thread, and SQL vs NoSQL', 'technical', 'CS Core',
          'What is the difference between a process and a thread? When would you pick SQL over NoSQL?',
          'A process is an independent program instance with isolated memory space; a thread is a lightweight execution unit sharing memory within a process. Choose SQL for structured relational schemas and ACID transactions; choose NoSQL for flexible schemas or high-throughput horizontal scaling.',
          'Give concrete examples from projects you have built.',
          'Intermediate'],
        ['Mock Interview Preparation Checklist', 'mock_guide', 'Mock Interviews',
          null,
          null,
          '1. Test microphone, camera, and stable internet 15 minutes early for virtual rounds.\n2. Keep a pen, blank sheets, and two copies of your resume handy.\n3. Think out loud during coding or problem-solving questions so interviewers see your approach.\n4. Prepare 2 thoughtful questions to ask the interviewer at the end.',
          'Beginner'],
        ['Top 6 Common Fresher Interview Mistakes to Avoid', 'common_mistakes', 'Interview Etiquette',
          null,
          null,
          '1. Listing technologies on your resume you cannot explain.\n2. Giving memorized robotic answers.\n3. Guessing blindly instead of stating assumptions.\n4. Speaking negatively about college, teammates, or previous experiences.\n5. Not researching the company role before the interview.\n6. Asking zero questions when invited.',
          'Beginner'],
        ['Salary & Relocation Questions in HR Rounds', 'tips', 'HR Strategy',
          'How do you answer "Are you comfortable relocating or working in shifts?"',
          'Answer honestly and positively. If you are flexible, state clearly that you are open to relocating where the role requires and view it as an opportunity to learn with the team.',
          'Research typical fresher compensation bands before the interview.',
          'Beginner']
      ];
      const addGuide = db.prepare(`
        INSERT INTO interview_guides (title, guide_type, category, question, sample_answer, content, difficulty, status, is_visible, publish_at, created_by, updated_by)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'published', 1, datetime('now'), ?, ?)
      `);
      for (const g of guides) {
        addGuide.run(...g, actorId, actorId);
      }
    }

    /* 7. Question Bank & Sample Published Assessments */
    if (db.prepare('SELECT COUNT(*) c FROM questions').get().c === 0) {
      const insertQ = db.prepare(`
        INSERT INTO questions (category_id, subject, difficulty, question_text, marks, explanation, is_active, created_by, updated_by)
        VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
      `);
      const insertOpt = db.prepare(`
        INSERT INTO question_options (question_id, option_text, is_correct, sort_order)
        VALUES (?, ?, ?, ?)
      `);

      const qSpecs = [
        // Aptitude / Quant / Logical / Verbal
        {
          cat: 'Quantitative Aptitude', subject: 'Percentages & Ratios', difficulty: 'Easy', marks: 2,
          text: 'If a laptop originally priced at Rs. 40,000 is sold at a 15% discount, what is the selling price?',
          explanation: '15% of 40,000 = 6,000. Selling price = 40,000 - 6,000 = Rs. 34,000.',
          options: [['Rs. 34,000', true], ['Rs. 35,000', false], ['Rs. 32,000', false], ['Rs. 36,500', false]]
        },
        {
          cat: 'Quantitative Aptitude', subject: 'Time & Work', difficulty: 'Medium', marks: 2,
          text: 'A can finish a task in 12 days and B can finish the same task in 18 days. Working together, in how many days will they complete it?',
          explanation: 'Combined rate = 1/12 + 1/18 = 5/36 per day. Time = 36/5 = 7.2 days.',
          options: [['7.2 days', true], ['8.0 days', false], ['6.5 days', false], ['9.0 days', false]]
        },
        {
          cat: 'Logical Reasoning', subject: 'Number Series', difficulty: 'Easy', marks: 2,
          text: 'Find the next number in the series: 3, 7, 15, 31, 63, ?',
          explanation: 'Each term follows (previous * 2) + 1: 63 * 2 + 1 = 127.',
          options: [['127', true], ['125', false], ['128', false], ['119', false]]
        },
        {
          cat: 'Logical Reasoning', subject: 'Deduction', difficulty: 'Medium', marks: 2,
          text: 'All developers are learners. Some learners are mentors. Which conclusion definitely follows?',
          explanation: 'Since "some learners are mentors" does not guarantee overlap with developers, only "Some mentors are learners" is necessarily true.',
          options: [['Some mentors are learners', true], ['All developers are mentors', false], ['No developer is a mentor', false], ['All mentors are developers', false]]
        },
        {
          cat: 'Verbal Ability', subject: 'Grammar', difficulty: 'Easy', marks: 2,
          text: 'Choose the grammatically correct sentence:',
          explanation: '"Neither of the candidates" takes a singular verb ("has").',
          options: [
            ['Neither of the candidates has submitted the form.', true],
            ['Neither of the candidates have submitted the form.', false],
            ['Neither of the candidate has submitted the form.', false],
            ['Neither of the candidates are submitted the form.', false]
          ]
        },
        // Technical / Programming / SQL / Web / Cyber
        {
          cat: 'Programming Fundamentals', subject: 'Time Complexity', difficulty: 'Easy', marks: 2,
          text: 'What is the worst-case time complexity of binary search on a sorted array of n elements?',
          explanation: 'Binary search halves the search space at every comparison, giving O(log n).',
          options: [['O(log n)', true], ['O(n)', false], ['O(n log n)', false], ['O(1)', false]]
        },
        {
          cat: 'Python', subject: 'Data Structures', difficulty: 'Easy', marks: 2,
          text: 'Which built-in Python data structure stores unique unordered elements and supports fast membership testing?',
          explanation: 'A Python set stores unique hashable elements with O(1) average lookup.',
          options: [['set', true], ['list', false], ['tuple', false], ['str', false]]
        },
        {
          cat: 'SQL', subject: 'Queries & Clauses', difficulty: 'Medium', marks: 2,
          text: 'Which SQL clause filters grouped rows after a GROUP BY operation?',
          explanation: 'WHERE filters individual rows before grouping; HAVING filters groups after aggregation.',
          options: [['HAVING', true], ['WHERE', false], ['ORDER BY', false], ['DISTINCT', false]]
        },
        {
          cat: 'Database Management Systems', subject: 'Transactions', difficulty: 'Medium', marks: 2,
          text: 'In ACID properties of database transactions, what does "I" stand for?',
          explanation: 'ACID stands for Atomicity, Consistency, Isolation, and Durability.',
          options: [['Isolation', true], ['Integrity', false], ['Indexing', false], ['Inheritance', false]]
        },
        {
          cat: 'Web Development', subject: 'HTTP & REST', difficulty: 'Easy', marks: 2,
          text: 'Which HTTP status code indicates that a new resource was successfully created?',
          explanation: '201 Created is returned when a POST/PUT request creates a new resource.',
          options: [['201 Created', true], ['204 No Content', false], ['403 Forbidden', false], ['304 Not Modified', false]]
        },
        {
          cat: 'Cybersecurity Fundamentals', subject: 'Web Security', difficulty: 'Medium', marks: 2,
          text: 'What is the most effective primary defense against SQL Injection attacks?',
          explanation: 'Parameterized queries (prepared statements) separate SQL code from user-supplied data.',
          options: [
            ['Parameterized queries / prepared statements', true],
            ['Base64 encoding user inputs', false],
            ['Hiding database errors on the client only', false],
            ['Using GET requests instead of POST', false]
          ]
        },
        {
          cat: 'Java', subject: 'Core Java', difficulty: 'Easy', marks: 2,
          text: 'Which keyword prevents a Java class from being subclassed?',
          explanation: 'Declaring a class as final prevents inheritance.',
          options: [['final', true], ['static', false], ['abstract', false], ['volatile', false]]
        }
      ];

      const qIds = [];
      for (const q of qSpecs) {
        const cid = catByName[q.cat] || catByName['Technical MCQ'];
        const qid = insertQ.run(cid, q.subject, q.difficulty, q.text, q.marks, q.explanation, actorId, actorId).lastInsertRowid;
        q.options.forEach(([optText, isOk], idx) => {
          insertOpt.run(qid, optText, isOk ? 1 : 0, idx);
        });
        qIds.push({ id: qid, cat: q.cat, marks: q.marks });
      }

      /* Create 2 published sample assessments ready for students */
      const addAssess = db.prepare(`
        INSERT INTO assessments (
          category_id, title, description, instructions, duration_minutes,
          total_marks, passing_marks, negative_marking, randomize_questions,
          randomize_options, show_answers_after, max_attempts, start_at, end_at,
          status, is_available, created_by, updated_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'published', 1, ?, ?)
      `);
      const addAQ = db.prepare('INSERT INTO assessment_questions (assessment_id, question_id, marks, sort_order) VALUES (?,?,?,?)');

      const aptQs = qIds.slice(0, 5);
      const aptTotal = aptQs.reduce((s, q) => s + q.marks, 0);
      const a1 = addAssess.run(
        catByName['Aptitude Test'],
        'Campus Placement Readiness: General Aptitude Mock #1',
        'Timed practice test covering quantitative aptitude, logical reasoning, and verbal ability.',
        'Read each question carefully. You can flag questions for review and switch between questions before submitting. No negative marking in this practice test.',
        15,
        aptTotal,
        Math.ceil(aptTotal * 0.5),
        0,
        1,
        1,
        1,
        3,
        null,
        null,
        actorId,
        actorId
      ).lastInsertRowid;
      aptQs.forEach((q, idx) => addAQ.run(a1, q.id, q.marks, idx));

      const techQs = qIds.slice(5);
      const techTotal = techQs.reduce((s, q) => s + q.marks, 0);
      const a2 = addAssess.run(
        catByName['Technical MCQ'],
        'Software & IT Fundamentals Screening Test',
        'Objective technical MCQ covering Programming, Python, Java, SQL, DBMS, Web, and Cybersecurity.',
        'All questions carry 2 marks. 0.25 negative marks apply for incorrect answers. Submit before the timer expires.',
        20,
        techTotal,
        Math.ceil(techTotal * 0.5),
        0.25,
        1,
        1,
        1,
        3,
        null,
        null,
        actorId,
        actorId
      ).lastInsertRowid;
      techQs.forEach((q, idx) => addAQ.run(a2, q.id, q.marks, idx));
    }

    /* 8. Career Announcement sample */
    const hasCareerAnn = db.prepare("SELECT COUNT(*) c FROM announcements WHERE category = 'career'").get().c;
    if (!hasCareerAnn) {
      db.prepare('INSERT INTO announcements (author_id, title, body, pinned, category) VALUES (?,?,?,?,?)')
        .run(
          actorId,
          'Career Readiness & Mock Assessment Series Open',
          'Students can now use the Resume & CV Builder, explore role-wise Career Roadmaps, and complete the Aptitude & Technical Mock Assessments before upcoming drives.',
          1,
          'career'
        );
    }
  })();
  require('./seed_coding_projects').ensureCodingAndProjectsSeeded();
}

if (require.main === module) {
  ensureModulesSeeded();
  console.log('Career Guidance & Online Assessment seed check complete.');
  console.log('Officer demo login: cao@meskc.ac.in / ' + DEFAULT_PW);
}

module.exports = { ensureModulesSeeded };
