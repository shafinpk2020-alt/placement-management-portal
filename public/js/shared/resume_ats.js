/* ==========================================================================
   Resume layout and ATS checks, shared by the browser and the server.

   buildBlocks() decides what a resume contains and in what order. The live
   preview, the PDF, the Word file and the plain-text view are all drawn from
   it, so they cannot disagree. Loaded with a plain import in the browser and
   with require() in Node, so it sets a global instead of exporting.

   The checks are the portal's own, based on what resume parsers commonly need.
   Each company configures its ATS differently, so there is no universal score.
   ========================================================================== */
(function () {
  'use strict';

  /* Every template keeps to one column and the same headings. They differ in:
       accent   heading colour (dark enough to read on white and on its tint)
       heading  line | thick | band | plain | centred
       centred  name and contact details in the middle
       serif    Times instead of Arial / Helvetica
       caps     false for headings as written instead of capitals
       compact  smaller spacing, to help a long resume fit on one page
       order    section order, when it is not ORDER                          */
  const ORDER = ['summary', 'education', 'skills', 'experience', 'projects', 'certifications', 'achievements'];
  const TEMPLATES = {
    classic: { label: 'Classic', note: 'Green headings', accent: '#1b6b54' },
    modern: { label: 'Modern', note: 'Centred name, amber headings', accent: '#8a5000', centred: true },
    executive: { label: 'Executive', note: 'All black', accent: '#0e1c17' },
    professional: { label: 'Professional', note: 'Navy with strong lines', accent: '#1f3f77', heading: 'thick' },
    corporate: { label: 'Corporate', note: 'Blue heading bands', accent: '#0a4fae', heading: 'band' },
    minimal: { label: 'Minimal', note: 'No lines, plain headings', accent: '#26323f', heading: 'plain', caps: false },
    elegant: { label: 'Elegant', note: 'Serif, centred, burgundy', accent: '#7d1f36', serif: true, centred: true, caps: false },
    academic: { label: 'Academic', note: 'Serif, black, centred headings', accent: '#1a1a1a', serif: true, heading: 'centred' },
    technical: { label: 'Technical', note: 'Skills and projects first', accent: '#0b6472', order: ['summary', 'skills', 'projects', 'experience', 'education', 'certifications', 'achievements'] },
    experienced: { label: 'Experience first', note: 'For internships and work', accent: '#4a3a86', heading: 'thick', order: ['summary', 'experience', 'skills', 'projects', 'education', 'certifications', 'achievements'] },
    graduate: { label: 'Fresh graduate', note: 'Education and projects first', accent: '#1d6a35', heading: 'band', centred: true, order: ['summary', 'education', 'projects', 'skills', 'experience', 'certifications', 'achievements'] },
    compact: { label: 'Compact', note: 'Fits more on one page', accent: '#37475c', compact: true }
  };
  const templateOf = (key) => ({ heading: 'line', caps: true, order: ORDER, ...(Object.hasOwn(TEMPLATES, key) ? TEMPLATES[key] : TEMPLATES.classic) });

  const str = (v) => (typeof v === 'string' || typeof v === 'number' ? String(v).replace(/\s+/g, ' ').trim() : '');
  const rows = (v) => (Array.isArray(v) ? v.filter(x => x !== null && x !== undefined) : []);
  const join = (parts, sep) => parts.map(str).filter(Boolean).join(sep);
  const shortLink = (v) => str(v).replace(/^https?:\/\/(www\.)?/i, '').replace(/\/+$/, '');

  /** One bullet per line; any bullet marks the student typed are dropped. */
  function bullets(text) {
    return String(text ?? '').split(/\r?\n/)
      .map(l => l.replace(/^[\s\-–—•●▪*·]+/, '').replace(/\s+/g, ' ').trim())
      .filter(Boolean);
  }

  function buildBlocks(r) {
    const out = [];
    const add = (t, text, label) => { if (text) out.push(label ? { t, text, label } : { t, text }); };
    const section = (title, fill) => {
      const at = out.length;
      fill();
      if (out.length > at) out.splice(at, 0, { t: 'head', text: title });
    };

    add('name', str(r.full_name) || 'Your Name');
    add('headline', str(r.headline));
    add('contact', join([r.email, r.phone, r.location], ' | '));
    add('contact', [r.linkedin, r.github, r.portfolio].map(shortLink).filter(Boolean).join(' | '));

    const sections = {
      summary: () => section('Summary', () => add('text', str(r.summary))),
      education: () => section('Education', () => rows(r.education).forEach(e => {
        const meta = join([e.institution, e.period, e.score], ' | ');
        if (str(e.degree)) { add('title', str(e.degree)); add('meta', meta); } else add('title', meta);
      })),
      skills: () => section('Skills', () => {
        add('text', str(r.technical_skills), 'Technical Skills: ');
        add('text', str(r.soft_skills), 'Soft Skills: ');
        add('text', str(r.languages), 'Languages: ');
      }),
      experience: () => section('Work Experience', () => rows(r.experience).forEach(x => {
        const meta = join([x.company, x.period], ' | ');
        if (str(x.role)) { add('title', str(x.role)); add('meta', meta); } else add('title', meta);
        bullets(x.description).forEach(b => add('bullet', b));
      })),
      projects: () => section('Projects', () => rows(r.projects).forEach(p => {
        add('title', str(p.title) || (join([p.tech, p.description, p.link], '') ? 'Project' : ''));
        add('meta', str(p.tech) && `Technologies: ${str(p.tech)}`);
        bullets(p.description).forEach(b => add('bullet', b));
        add('meta', shortLink(p.link) && `Link: ${shortLink(p.link)}`);
      })),
      certifications: () => section('Certifications', () => rows(r.certifications).forEach(c =>
        add('bullet', typeof c === 'string' ? str(c) : join([c.name, c.issuer, c.year], ', ')))),
      achievements: () => section('Achievements', () => rows(r.achievements).forEach(a =>
        add('bullet', typeof a === 'string' ? str(a) : join([a.title, a.detail], ': '))))
    };
    templateOf(r.template).order.forEach(key => sections[key]());
    return out;
  }

  function toText(r) {
    const lines = [];
    for (const b of buildBlocks(r)) {
      if (b.t === 'head') lines.push('', b.text.toUpperCase());
      else if (b.t === 'bullet') lines.push(`• ${b.text}`);
      else lines.push((b.label || '') + b.text);
    }
    return lines.join('\n');
  }

  /* ------------------------------------------------------------- keywords */
  // Different spellings of the same word. Related but different skills
  // (Git and GitHub, SQL and MySQL) are kept apart, as a keyword filter does.
  const SPELLINGS = [
    ['JavaScript', 'js'], ['TypeScript', 'ts'], ['React', 'react.js', 'reactjs'], ['Node.js', 'nodejs', 'node js', 'node'],
    ['Express.js', 'expressjs', 'express'], ['Angular', 'angularjs', 'angular.js'], ['Vue', 'vue.js', 'vuejs'], ['HTML', 'html5'], ['CSS', 'css3'],
    ['PostgreSQL', 'postgres'], ['MongoDB', 'mongo'], ['Power BI', 'powerbi'], ['C++', 'cpp'], ['C#', 'c sharp'], ['.NET', 'dotnet', 'asp.net'],
    ['Machine Learning', 'ml'], ['Artificial Intelligence', 'ai'], ['REST API', 'rest apis', 'restful api', 'restful apis', 'rest api integration'],
    ['Tailwind CSS', 'tailwind'], ['Visual Studio Code', 'vs code', 'vscode'], ['UI/UX', 'ui/ux design', 'ui ux', 'ux design', 'ui design'],
    ['Excel', 'ms excel', 'microsoft excel', 'advanced excel'], ['MS Office', 'microsoft office', 'ms-office'], ['MS Word', 'microsoft word'],
    ['PowerPoint', 'ms powerpoint', 'microsoft powerpoint'], ['Tally', 'tally prime', 'tallyprime', 'tally erp', 'tally erp 9'],
    ['Cybersecurity', 'cyber security'], ['Data Analysis', 'data analytics'], ['Software Testing', 'manual testing'], ['Problem Solving', 'problem-solving'],
    ['CI/CD', 'ci cd'], ['SEO', 'search engine optimization', 'search engine optimisation'], ['Teamwork', 'team work', 'team player'],
    ['OOP', 'object oriented programming', 'object-oriented programming'], ['Data Structures', 'data structure', 'dsa']
  ];
  const VOCAB = [...SPELLINGS.map(s => s[0]),
    'Python', 'Java', 'PHP', 'Kotlin', 'Swift', 'Flutter', 'Dart', 'Django', 'Flask', 'Spring Boot', 'Laravel', 'Bootstrap', 'jQuery', 'Next.js',
    'SQL', 'MySQL', 'SQLite', 'Oracle', 'DBMS', 'Firebase', 'Git', 'GitHub', 'Docker', 'Kubernetes', 'Jenkins', 'Linux', 'AWS', 'Azure', 'GCP', 'DevOps',
    'Networking', 'Selenium', 'Postman', 'Debugging', 'API Integration', 'Deep Learning', 'Pandas', 'NumPy', 'TensorFlow', 'Tableau', 'Statistics', 'SPSS',
    'Figma', 'Photoshop', 'Illustrator', 'Canva', 'WordPress', 'Prompt Engineering', 'Agile', 'Scrum', 'Jira',
    'GST', 'TDS', 'Accounting', 'Bookkeeping', 'Taxation', 'Auditing', 'Payroll', 'Financial Analysis', 'Bank Reconciliation', 'Invoicing', 'SAP', 'QuickBooks',
    'Digital Marketing', 'Social Media', 'Content Writing', 'Market Research', 'Sales', 'CRM', 'Lead Generation', 'Customer Service', 'Data Entry', 'Typing',
    'Communication', 'Presentation', 'Leadership', 'Time Management', 'Negotiation', 'Teaching', 'Counselling', 'Human Resources', 'Recruitment', 'Event Management'];

  const lower = (s) => str(s).toLowerCase();
  function spellingsOf(skill) {
    const s = lower(skill);
    const set = SPELLINGS.find(g => g.some(x => x.toLowerCase() === s));
    return set ? set.map(x => x.toLowerCase()) : [s];
  }
  function mentions(text, skill) {
    const hay = lower(text);
    return spellingsOf(skill).some(s => {
      const esc = s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '[\\s-]+');
      // "Java" must not match "JavaScript", nor "C" match "C++" or "C#".
      // The "js" in "Node.js" is part of that name, not a mention of JavaScript.
      return new RegExp(`${s === 'js' ? '(^|[^a-z0-9.])' : '(^|[^a-z0-9])'}${esc}(?![a-z0-9+#])`).test(hay);
    });
  }
  function unique(list) {
    const seen = new Set();
    return list.map(s => str(s).replace(/\.$/, '')).filter(s => {
      const key = spellingsOf(s)[0];
      if (!s || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }
  const splitSkills = (v) => unique(String(v ?? '').split(/[,;\n|]+/));
  const keywordsIn = (text) => VOCAB.filter(k => mentions(text, k));
  function matchKeywords(resume, keywords) {
    const text = toText(resume);
    const list = unique(keywords);
    return { found: list.filter(k => mentions(text, k)), missing: list.filter(k => !mentions(text, k)) };
  }

  /* --------------------------------------------------------------- checks */
  const VERBS = new Set(('achieved added analysed analyzed arranged assembled assisted audited authored automated boosted built calculated classified coached ' +
    'collaborated collected completed computed conducted configured contributed coordinated created cut debugged delivered deployed designed developed directed ' +
    'documented drafted earned edited engineered enhanced established evaluated examined expanded facilitated fixed formulated generated guided handled helped ' +
    'identified implemented improved increased initiated inspected installed integrated interviewed introduced investigated launched led maintained managed mapped ' +
    'measured mentored migrated modelled modeled monitored negotiated operated optimised optimized organised organized performed planned prepared presented ' +
    'processed produced programmed promoted proposed published reconciled recorded redesigned reduced refactored reported researched resolved reviewed revised ' +
    'saved scheduled secured served set simplified sold solved streamlined studied supervised supported surveyed taught tested tracked trained translated ' +
    'updated used validated volunteered won wrote cleaned compared counted checked entered filed gathered issued interpreted monitored prepared raised ' +
    'reduced repaired responded summarised summarized transcribed verified visited visualised visualized wired').split(' '));
  // Characters the PDF's standard fonts can draw. Everything else would be lost.
  const UNSUPPORTED = /[^\s\x20-\x7E\xA0-\xFF€‚„…‘’“”•–—™₹Ā-ſ]/u;
  // The headline filled in from the profile is the degree, which is already under Education.
  const DEGREE = /^(final year|(b|m)\.?\s?(sc|com|a|ba|ca|voc|tech|sw)\b)/i;
  const YEAR = /\b(19|20)\d{2}\b/;
  const wordCount = (s) => str(s).split(' ').filter(Boolean).length;

  function runChecks(r) {
    const work = rows(r.experience).filter(x => join([x.role, x.company, x.description], ''));
    const projects = rows(r.projects).filter(p => join([p.title, p.description], ''));
    const points = [...work, ...projects].flatMap(x => bullets(x.description));
    const pointsAt = !points.length && !work.length ? 'projects' : (work.some(x => bullets(x.description).length) ? 'experience' : 'projects');
    const education = rows(r.education).filter(e => join([e.degree, e.institution], ''));
    const skills = splitSkills(r.technical_skills);
    const text = toText(r);
    const words = wordCount(text);
    const sum = wordCount(r.summary);
    const verbs = points.filter(p => VERBS.has(p.split(' ')[0].toLowerCase().replace(/[^a-z]/g, ''))).length;
    const long = points.filter(p => wordCount(p) > 35).length;
    const noDate = work.filter(x => !YEAR.test(str(x.period))).length;
    const badChars = [...new Set(text.match(new RegExp(UNSUPPORTED.source, 'gu')) || [])];
    const none = 'Add your project or internship points first, one per line.';

    const c = (group, go, ok, label, help, essential = false) => ({ group, go, ok: Boolean(ok), label, help, essential });
    return [
      c('Contact details', 'full_name', /\p{L}/u.test(str(r.full_name)), 'Full name', 'Add your name as it appears on your certificates.', true),
      c('Contact details', 'email', /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(str(r.email)), 'Email address', 'Add an email address in the form name@example.com.', true),
      c('Contact details', 'phone', str(r.phone).replace(/\D/g, '').length >= 10, 'Phone number', 'Add a phone number with at least 10 digits.', true),
      c('Contact details', 'location', str(r.location), 'City and state', 'Recruiters often filter by location. Add your city and state.'),
      c('Contact details', 'linkedin', shortLink(r.linkedin) || shortLink(r.github) || shortLink(r.portfolio), 'A profile link', 'Add your LinkedIn, GitHub or portfolio address.'),

      c('Content', 'headline', str(r.headline) && !DEGREE.test(str(r.headline)), 'Target role', 'Put the job title you are applying for in the headline, not your degree.'),
      c('Content', 'summary', sum >= 20 && sum <= 90, 'Summary of 20 to 90 words', sum ? `Your summary has ${sum} words.` : 'Write 2 or 3 sentences on your strengths and the role you want.'),
      c('Content', 'education', education.length, 'Education', 'Add your degree and college.', true),
      c('Content', 'education', education.length && education.every(e => YEAR.test(str(e.period))), 'A year for each course', education.length ? 'Give every course a four-digit year, such as 2023 – 2026.' : 'Add your education first.'),
      c('Content', 'technical_skills', skills.length >= 5, 'At least 5 skills, separated by commas', skills.length ? `You have ${skills.length}. Add tools, software and languages you can use.` : 'Add the tools, software and languages you can use.', true),
      c('Content', pointsAt, points.length >= 3, 'At least 3 project or work points', points.length ? `You have ${points.length}. Put each point on its own line.` : none),
      c('Content', 'experience', !noDate, 'A year for each job or internship', 'Add dates such as May 2025 – Jul 2025.'),

      c('Wording', pointsAt, points.length && verbs / points.length >= 0.6, 'Points start with an action verb', points.length ? `${verbs} of ${points.length} do. Start with a word like Built, Designed, Tested or Organised.` : none),
      c('Wording', pointsAt, points.some(p => /\d/.test(p)), 'At least one result with a number', points.length ? 'Say how many, how much or how fast. Use only real figures.' : none),
      c('Wording', pointsAt, points.length && !long, 'Points of 35 words or fewer', points.length ? `${long} ${long === 1 ? 'point is' : 'points are'} too long. Split them over separate lines.` : none),
      c('Wording', /\b(I|my|me)\b/.test(str(r.summary)) ? 'summary' : pointsAt, !/\b(I|I'm|I’m|[Mm]y|me)\b/.test([str(r.summary), ...points].join(' ')), 'No “I”, “my” or “me”', 'Write “Built a library app”, not “I built a library app”.'),

      c('Length and characters', 'summary', words >= 150 && words <= 800, 'Between 150 and 800 words', `Your resume has ${words} words. ${words < 150 ? 'Add more detail to your projects and skills.' : 'Shorten it to one or two pages.'}`),
      c('Length and characters', 'full_name', !badChars.length, 'Only characters a PDF can read', `Remove or replace: ${badChars.slice(0, 8).join(' ')}. Emoji and Malayalam script are left out of the PDF.`, true)
    ];
  }

  function readiness(checks) {
    const passed = checks.filter(c => c.ok).length;
    const essentials = checks.filter(c => !c.ok && c.essential).length;
    const left = checks.length - passed;
    const label = essentials ? 'Essentials missing' : left === 0 ? 'ATS-friendly' : left <= 4 ? 'Nearly there' : 'Needs work';
    return { passed, total: checks.length, essentials, label, level: essentials ? 'low' : left <= 4 ? 'ok' : 'mid' };
  }

  const api = { TEMPLATES, templateOf, UNSUPPORTED, buildBlocks, toText, bullets, runChecks, readiness, splitSkills, keywordsIn, matchKeywords, mentions, VERBS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else globalThis.ResumeAts = api;
})();
