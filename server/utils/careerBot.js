'use strict';
const db = require('../db');
const { getStudentRecommendations, canonicalSkill, hasWords } = require('./recommender');
const { extractResumeText, buildTextFromPortalProfile } = require('./resumeParser');

const ACTION_VERBS = [
  'built', 'developed', 'designed', 'implemented', 'created', 'engineered',
  'architected', 'deployed', 'automated', 'analyzed', 'optimised', 'optimized',
  'improved', 'reduced', 'increased', 'led', 'managed', 'collaborated', 'tested',
  'integrated', 'trained', 'evaluated', 'published', 'launched'
];

const KNOWN_SKILLS = [
  'javascript', 'typescript', 'python', 'java', 'c++', 'c', 'react', 'node.js',
  'express.js', 'sql', 'mysql', 'postgresql', 'sqlite', 'mongodb', 'html', 'css',
  'bootstrap', 'tailwind', 'git', 'github', 'docker', 'aws', 'azure', 'linux',
  'machine learning', 'deep learning', 'data analysis', 'power bi', 'tableau',
  'advanced excel', 'excel', 'tally', 'accounting', 'gst', 'cybersecurity',
  'networking', 'rest api', 'figma', 'ui/ux', 'testing', 'qa', 'communication',
  'digital marketing', 'content writing', 'pandas', 'numpy', 'flask', 'django'
];

const PLACEMENT_FAQS = [
  {
    q: 'How do I become eligible to apply for placement drives?',
    a: 'Complete your Student Profile (Roll No, Department, Programme, Batch Year, CGPA, 10th/12th marks, Skills) and upload your resume (.pdf, .doc, or .docx). Each drive also checks department, batch year, minimum CGPA, and active backlog limits automatically.',
    ml: 'പ്ലേസ്‌മെന്റ് ഡ്രൈവുകൾക്ക് അപേക്ഷിക്കാൻ നിങ്ങളുടെ Student Profile (Roll No, Department, Batch, CGPA, 10th/12th മാർക്കുകൾ, Skills) പൂർത്തിയാക്കി Resume (.pdf/.doc/.docx) അപ്‌ലോഡ് ചെയ്യുക.',
    manglish: 'Placement drives-nu apply cheyyan ningalude Student Profile complete cheythu Resume (.pdf/.doc/.docx) upload cheyyuka. Oro drive-num CGPA, department, batch, active backlogs criteria check cheyyum.'
  },
  {
    q: 'Can I apply to drives if I have active backlogs?',
    a: 'It depends on the company drive. Drives with max_backlogs = 0 require zero active backlogs, while some drives allow 1 or more. Check the Eligibility Ledger on any drive detail page.',
    ml: 'അത് ഓരോ കമ്പനിയുടെയും നിബന്ധനകളെ ആശ്രയിച്ചിരിക്കും. ചില കമ്പനികൾക്ക് 0 active backlogs നിർബന്ധമാണ്; മറ്റു ചിലത് 1 അല്ലെങ്കിൽ കൂടുതൽ അനുവദിക്കാറുണ്ട്.',
    manglish: 'Athu oro company-yudeyum rules anusarichirikkum. Chila drives-il 0 backlogs nirbandhamaanu, chila drives 1+ backlogs allow cheyyum. Drive page-ile Eligibility Ledger nokkuka.'
  },
  {
    q: 'What happens after I accept or decline an offer?',
    a: 'Accepting an offer marks your placement status as Placed in the portal. Make sure to review offer details carefully and contact the Placement Cell via Help Desk if you need clarification.',
    ml: 'ഒരു ഓഫർ സ്വീകരിച്ചാൽ പോർട്ടലിൽ നിങ്ങളുടെ സ്റ്റാറ്റസ് Placed ആകും. സംശയങ്ങൾ ഉണ്ടെങ്കിൽ Help Desk വഴി പ്ലേസ്‌മെന്റ് സെല്ലുമായി ബന്ധപ്പെടുക.',
    manglish: 'Oru offer accept cheythaal portal-il ningalude status Placed aayi maarum. Enthengilum samshayam undengil Help Desk vazhi Placement Cell-ne contact cheyyam.'
  },
  {
    q: 'How is my Smart Job Match score calculated?',
    a: 'Smart Matches combine your skills, academic metrics (CGPA, 10th/12th), verified projects, certifications, and career interests against each open drive’s requirements.',
    ml: 'നിങ്ങളുടെ skills, അക്കാദമിക് മാർക്കുകൾ, verified projects, certifications, interests എന്നിവ ഓപ്പൺ ഡ്രൈവുകളുടെ ആവശ്യങ്ങളുമായി താരതമ്യം ചെയ്താണ് Smart Match സ്കോർ കണക്കാക്കുന്നത്.',
    manglish: 'Ningalude skills, CGPA/marks, verified projects, certifications, interests enniva open drives-nte requirements-umaayi compare cheythaanu Smart Match score calculate cheyyunnathu.'
  },
  {
    q: 'How do I report a placement drive, application, or technical issue?',
    a: 'Open the AI Help Desk section from your Student Dashboard or sidebar (#/helpdesk) to raise a support ticket with attachments and track admin/officer replies.',
    ml: 'നിങ്ങളുടെ ഡാഷ്‌ബോർഡിലെ AI Help Desk (#/helpdesk) വഴി സ്‌ക്രീൻഷോട്ടുകളോടെ ടിക്കറ്റ് സമർപ്പിക്കാനും മറുപടികൾ ട്രാക്ക് ചെയ്യാനും സാധിക്കും.',
    manglish: 'Ningalude dashboard-ile AI Help Desk (#/helpdesk) open cheythu screenshot/documents attach cheythu support ticket raise cheyyam, status track cheyyam.'
  }
];

function parseJson(raw, fallback) {
  if (raw === null || raw === undefined) return fallback;
  if (typeof raw !== 'string') return raw;
  try {
    const v = JSON.parse(raw);
    return v ?? fallback;
  } catch {
    return fallback;
  }
}

function getAiConfig() {
  const settings = db.prepare('SELECT enable_ai_api FROM mock_interview_settings WHERE id = 1').get() || {};
  const apiKey = process.env.AI_API_KEY || process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY || '';
  let provider = (process.env.AI_PROVIDER || '').toLowerCase().trim();
  if (!provider) {
    if (process.env.GEMINI_API_KEY) provider = 'gemini';
    else if (process.env.OPENAI_API_KEY) provider = 'openai';
    else if (apiKey.startsWith('AIza')) provider = 'gemini';
    else if (apiKey) provider = 'openai';
  }
  const model = process.env.AI_MODEL || (provider === 'gemini' ? 'gemini-2.5-flash' : 'gpt-4o-mini');
  return {
    configured: Boolean(apiKey),
    enabled: Boolean(apiKey) && Number(settings.enable_ai_api ?? 1) === 1,
    provider,
    apiKey,
    model,
    apiUrl: process.env.AI_API_URL || ''
  };
}

async function callAiJson(systemPrompt, userPrompt) {
  const cfg = getAiConfig();
  if (!cfg.enabled) return null;

  try {
    if (cfg.provider === 'gemini') {
      const endpoint = cfg.apiUrl ||
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(14000),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
          generationConfig: {
            temperature: 0.45,
            responseMimeType: 'application/json'
          }
        })
      });
      if (!res.ok) return null;
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      return text ? JSON.parse(text) : null;
    }

    const endpoint = cfg.apiUrl || 'https://api.openai.com/v1/chat/completions';
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiKey}`
      },
      signal: AbortSignal.timeout(14000),
      body: JSON.stringify({
        model: cfg.model,
        temperature: 0.45,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ]
      })
    });
    if (!res.ok) return null;
    const data = await res.json();
    const text = data?.choices?.[0]?.message?.content;
    return text ? JSON.parse(text) : null;
  } catch {
    return null;
  }
}

function detectLanguage(text, requestedLang) {
  if (requestedLang && ['en', 'ml', 'manglish'].includes(requestedLang)) {
    // Auto-switch to Malayalam if user actually typed Malayalam script while selector was en
    if (/[\u0D00-\u0D7F]/.test(text || '')) return 'ml';
    return requestedLang;
  }
  if (/[\u0D00-\u0D7F]/.test(text || '')) return 'ml';
  const lower = String(text || '').toLowerCase();
  const manglishWords = [
    'entha', 'enthu', 'aanu', 'njan', 'ningal', 'engane', 'ippo', 'nokkamo',
    'sahayam', 'ethra', 'oru', 'tharam', 'cheyyam', 'undo', 'undoo', 'kittumo',
    'parayu', 'parayamo', 'vendathu', 'venam', 'kollam', 'nalla', 'adipoli',
    'sugham', 'namaskaram', 'evide', 'eppo', 'aarkku', 'mathi', 'illallo'
  ];
  if (manglishWords.some(w => new RegExp(`\\b${w}\\b`, 'i').test(lower))) return 'manglish';
  return 'en';
}

function pickLang(lang, en, ml, manglish) {
  if (lang === 'ml') return ml || en;
  if (lang === 'manglish') return manglish || en;
  return en;
}

/* ==========================================================================
   Grounded Student & Portal Context (strictly scoped to current student)
   ========================================================================== */
function getStudentPortalContext(studentId) {
  const user = db.prepare('SELECT id, name, email, phone, role FROM users WHERE id = ?').get(studentId);
  const student = db.prepare('SELECT * FROM students WHERE user_id = ?').get(studentId);
  const resumeRecord = db.prepare('SELECT * FROM resume_records WHERE student_id = ?').get(studentId);

  const projects = db.prepare(`
    SELECT sp.id, sp.title, sp.description, sp.category, sp.verification_status,
           GROUP_CONCAT(pt.name, ', ') AS technologies
    FROM student_projects sp
    LEFT JOIN project_technologies pt ON pt.project_id = sp.id
    WHERE sp.student_id = ?
    GROUP BY sp.id
    ORDER BY sp.created_at DESC
  `).all(studentId);

  const applications = db.prepare(`
    SELECT a.id, a.drive_id, a.status, a.current_round, a.offer_ctc, a.applied_at, a.updated_at,
           d.title AS drive_title, d.role_type, d.drive_date, c.name AS company_name
    FROM applications a
    JOIN drives d ON d.id = a.drive_id
    JOIN companies c ON c.id = d.company_id
    WHERE a.student_id = ?
    ORDER BY a.updated_at DESC
  `).all(studentId);

  const interviews = db.prepare(`
    SELECT i.round_name, i.scheduled_at, i.mode, i.venue, i.note,
           d.title AS drive_title, c.name AS company_name
    FROM interviews i
    JOIN applications a ON a.id = i.application_id
    JOIN drives d ON d.id = a.drive_id
    JOIN companies c ON c.id = d.company_id
    WHERE a.student_id = ?
    ORDER BY i.scheduled_at DESC
    LIMIT 10
  `).all(studentId);

  const openDrives = db.prepare(`
    SELECT d.id, d.title, d.role_type, d.location, d.ctc_min, d.ctc_max, d.stipend,
           d.openings, d.min_cgpa, d.max_backlogs, d.allowed_departments, d.allowed_batches,
           d.rounds, d.apply_deadline, d.drive_date, d.required_skills, d.preferred_skills,
           d.description, c.name AS company_name, c.industry AS company_industry, c.hq AS company_hq
    FROM drives d
    JOIN companies c ON c.id = d.company_id
    WHERE d.status = 'open'
    ORDER BY d.apply_deadline IS NULL, d.apply_deadline ASC
  `).all();

  const assessments = db.prepare(`
    SELECT a.title, r.percentage, r.passed, r.evaluated_at, c.name AS category
    FROM assessment_results r
    JOIN assessments a ON a.id = r.assessment_id
    LEFT JOIN assessment_categories c ON c.id = a.category_id
    WHERE r.student_id = ?
    ORDER BY r.evaluated_at DESC
    LIMIT 10
  `).all(studentId);

  const codingStats = db.prepare(`
    SELECT total_score, solved_count, easy_solved, medium_solved, hard_solved
    FROM coding_leaderboard
    WHERE student_id = ? AND scope_key = 'global'
  `).get(studentId) || null;

  const roadmaps = db.prepare(`
    SELECT id, title, slug, role_track, summary, difficulty, estimated_weeks, steps_json
    FROM career_roadmaps
    WHERE status = 'published' AND is_visible = 1
    ORDER BY id ASC
  `).all().map(r => ({ ...r, steps: parseJson(r.steps_json, []) }));

  const faqs = db.prepare(`
    SELECT id, title, guide_type, category, question, sample_answer, content
    FROM interview_guides
    WHERE status = 'published' AND is_visible = 1
    ORDER BY id ASC LIMIT 30
  `).all();

  const recData = getStudentRecommendations(studentId, { include_ineligible: 'true' });

  return {
    user,
    student,
    resumeRecord,
    projects,
    applications,
    interviews,
    openDrives,
    assessments,
    codingStats,
    roadmaps,
    faqs,
    recData
  };
}

/* ==========================================================================
   ATS Resume Analyzer
   ========================================================================== */
function analyzeResumeAts(studentId, { filePath = null, fileName = null, rawText = '', lang = 'en' } = {}) {
  const ctx = getStudentPortalContext(studentId);
  let extractedText = rawText ? String(rawText).trim() : '';
  let sourceLabel = 'Portal Profile & Resume Builder';

  if (filePath) {
    const fileText = extractResumeText(filePath);
    if (fileText.length >= 30) {
      extractedText = fileText;
      sourceLabel = fileName || 'Uploaded Resume';
    } else {
      const profileFallback = buildTextFromPortalProfile(ctx.user, ctx.student, ctx.resumeRecord, ctx.projects);
      extractedText = [fileText, profileFallback].filter(Boolean).join('\n');
      sourceLabel = `${fileName || 'Uploaded Resume'} (limited selectable text; combined with portal profile)`;
    }
  } else if (!extractedText) {
    // Try existing portal uploaded resume if real file exists (not seed://)
    if (ctx.student?.resume_path && !String(ctx.student.resume_path).startsWith('seed://')) {
      const diskText = extractResumeText(ctx.student.resume_path);
      if (diskText.length >= 30) {
        extractedText = diskText;
        sourceLabel = ctx.student.resume_name || 'Saved Portal Resume';
      }
    }
    if (!extractedText) {
      extractedText = buildTextFromPortalProfile(ctx.user, ctx.student, ctx.resumeRecord, ctx.projects);
      sourceLabel = ctx.resumeRecord ? 'Portal Resume Builder & Profile' : 'Student Portal Profile';
    }
  }

  const lower = extractedText.toLowerCase();
  const words = extractedText.split(/\s+/).filter(Boolean);
  const wordCount = words.length;

  // 1. Contact & Links (15)
  const hasEmail = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(extractedText) || Boolean(ctx.user?.email);
  const hasPhone = /(?:\+?\d[\d\s-]{8,14}\d)/.test(extractedText) || Boolean(ctx.user?.phone);
  const hasLinkedIn = /linkedin\.com/i.test(extractedText) || Boolean(ctx.student?.linkedin || ctx.resumeRecord?.linkedin);
  const hasGithubOrPortfolio = /(github\.com|gitlab\.com|portfolio|vercel\.app|netlify\.app)/i.test(extractedText) ||
    Boolean(ctx.student?.github || ctx.resumeRecord?.github || ctx.resumeRecord?.portfolio);

  const contactScore = (hasEmail ? 5 : 0) + (hasPhone ? 4 : 0) + (hasLinkedIn ? 3 : 0) + (hasGithubOrPortfolio ? 3 : 0);

  // 2. Skills & Open Drive Keyword Match (30)
  const detectedSkillsSet = new Set();
  for (const sk of KNOWN_SKILLS) {
    const escaped = sk.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, 'i').test(lower)) {
      detectedSkillsSet.add(canonicalSkill(sk));
    }
  }
  // Also include profile skills if using profile source
  if (ctx.student?.skills) {
    ctx.student.skills.split(/[,;\n|/]+/).map(s => s.trim()).filter(Boolean).forEach(s => {
      if (hasWords(lower, s.toLowerCase())) detectedSkillsSet.add(canonicalSkill(s));
    });
  }

  const driveSkillFreq = new Map();
  for (const d of ctx.openDrives) {
    const tokens = [d.required_skills, d.preferred_skills]
      .filter(Boolean)
      .join(',')
      .split(/[,;\n|/]+/)
      .map(s => canonicalSkill(s.trim()))
      .filter(Boolean);
    for (const tok of tokens) {
      driveSkillFreq.set(tok, (driveSkillFreq.get(tok) || 0) + 1);
    }
  }

  const matchedDriveKeywords = [];
  const missingDriveKeywords = [];
  for (const [skill, count] of [...driveSkillFreq.entries()].sort((a, b) => b[1] - a[1])) {
    if (detectedSkillsSet.has(skill) || hasWords(lower, skill)) {
      matchedDriveKeywords.push({ skill, drives: count });
    } else {
      missingDriveKeywords.push({ skill, drives: count });
    }
  }

  const totalDriveKw = matchedDriveKeywords.length + missingDriveKeywords.length;
  const kwRatio = totalDriveKw ? matchedDriveKeywords.length / Math.min(totalDriveKw, 10) : (detectedSkillsSet.size / 6);
  const skillsScore = Math.min(30, Math.round(Math.min(1, kwRatio) * 20 + Math.min(detectedSkillsSet.size, 10)));

  // 3. Projects, Experience & Quantified Impact (25)
  const hasProjects = /\b(project|projects|built|developed|application|system|website|dashboard)\b/i.test(lower);
  const hasExperience = /\b(experience|intern|internship|volunteer|training|freelance|worked)\b/i.test(lower);
  const actionVerbHits = ACTION_VERBS.filter(v => new RegExp(`\\b${v}\\b`, 'i').test(lower));
  const metricHits = extractedText.match(/\b\d+(?:\.\d+)?\s*(?:%|percent|users|ms|x|projects|students|months|weeks|hrs|hours)\b/gi) || [];

  let impactScore = 0;
  if (hasProjects) impactScore += 8;
  if (hasExperience) impactScore += 5;
  impactScore += Math.min(7, actionVerbHits.length * 1.5);
  impactScore += Math.min(5, metricHits.length * 2.5);
  impactScore = Math.min(25, Math.round(impactScore));

  // 4. Education & Certifications (15)
  const hasEducation = /\b(education|b\.sc|b\.com|bca|bba|ba|m\.sc|m\.com|bachelor|master|college|university|degree|cgpa|gpa|10th|12th|sslc|plus two)\b/i.test(lower);
  const hasScore = /\b(cgpa|gpa|percentage|%|\d\.\d{1,2})\b/i.test(lower);
  const hasCerts = /\b(certif|coursera|udemy|nptel|aws|google|microsoft|cisco|oracle|tally|workshop)\b/i.test(lower);
  const eduScore = (hasEducation ? 6 : 0) + (hasScore ? 5 : 0) + (hasCerts ? 4 : 0);

  // 5. ATS Formatting & Completeness (15)
  const sectionChecks = [
    ['Summary / Objective', /\b(summary|objective|profile|about)\b/i.test(lower)],
    ['Skills', /\b(skills|technologies|technical skills|tools)\b/i.test(lower)],
    ['Projects', /\b(projects|academic projects|personal projects)\b/i.test(lower)],
    ['Education', /\b(education|academic|qualification)\b/i.test(lower)],
    ['Certifications / Achievements', /\b(certif|achievement|award|honour|hackathon)\b/i.test(lower)]
  ];
  const sectionsFound = sectionChecks.filter(([, ok]) => ok).map(([name]) => name);
  const sectionsMissing = sectionChecks.filter(([, ok]) => !ok).map(([name]) => name);

  let formatScore = Math.round((sectionsFound.length / sectionChecks.length) * 10);
  if (wordCount >= 180 && wordCount <= 900) formatScore += 5;
  else if (wordCount >= 90) formatScore += 3;
  else if (wordCount >= 40) formatScore += 1;
  formatScore = Math.min(15, formatScore);

  const totalScore = Math.max(0, Math.min(100, contactScore + skillsScore + impactScore + eduScore + formatScore));
  const grade = totalScore >= 85 ? 'Excellent (ATS Ready)'
    : totalScore >= 70 ? 'Good (Strong Potential)'
      : totalScore >= 50 ? 'Fair (Needs Optimization)'
        : 'Needs Major Improvement';

  const strengths = [];
  const improvements = [];

  if (contactScore >= 12) strengths.push('Complete contact details and developer/professional profile links detected.');
  else {
    if (!hasLinkedIn) improvements.push('Add a clickable LinkedIn profile URL in the header.');
    if (!hasGithubOrPortfolio) improvements.push('Include your GitHub or portfolio link so recruiters can verify projects.');
  }

  if (detectedSkillsSet.size >= 5) strengths.push(`Detected ${detectedSkillsSet.size} relevant skills (${[...detectedSkillsSet].slice(0, 6).join(', ')}).`);
  else improvements.push('Add a dedicated Technical Skills section listing tools, languages, and frameworks clearly.');

  if (missingDriveKeywords.length) {
    improvements.push(`Add or learn high-demand keywords from current portal drives: ${missingDriveKeywords.slice(0, 5).map(m => m.skill).join(', ')}.`);
  }
  if (actionVerbHits.length >= 4) strengths.push('Uses strong action verbs to describe technical work.');
  else improvements.push('Start project bullet points with action verbs (Built, Designed, Implemented, Optimized).');

  if (metricHits.length === 0) improvements.push('Quantify achievements with numbers (e.g., "Reduced query time by 35%", "Built 3 full-stack modules").');
  else strengths.push('Includes measurable metrics/outcomes that stand out to ATS filters.');

  if (sectionsMissing.length) improvements.push(`Consider adding clear ATS headings for: ${sectionsMissing.join(', ')}.`);
  if (wordCount < 150) improvements.push('Resume text looks brief — expand project descriptions with tech stack and responsibilities.');

  const topMatchingDrives = (ctx.recData?.recommendations || [])
    .slice(0, 3)
    .map(r => ({
      drive_id: r.drive_id,
      title: r.title,
      company_name: r.company_name,
      match_score: r.match_score,
      eligible: r.eligible
    }));

  const summary = pickLang(
    lang,
    `Your ATS Resume Score is ${totalScore}/100 (${grade}). Evaluated from ${sourceLabel} (${wordCount} words).`,
    `നിങ്ങളുടെ ATS റെസ്യൂമെ സ്കോർ ${totalScore}/100 (${grade}) ആണ്. ഉറവിടം: ${sourceLabel} (${wordCount} വാക്കുകൾ).`,
    `Ningalude ATS Resume Score ${totalScore}/100 (${grade}) aanu. Source: ${sourceLabel} (${wordCount} words).`
  );

  return {
    score: totalScore,
    grade,
    source_label: sourceLabel,
    word_count: wordCount,
    breakdown: {
      contact_links: { score: contactScore, max: 15, label: 'Contact & Links' },
      skills_keywords: { score: skillsScore, max: 30, label: 'Skills & Drive Keywords' },
      projects_impact: { score: impactScore, max: 25, label: 'Projects & Measurable Impact' },
      education_certs: { score: eduScore, max: 15, label: 'Education & Certifications' },
      formatting_structure: { score: formatScore, max: 15, label: 'ATS Structure & Length' }
    },
    detected_skills: [...detectedSkillsSet].slice(0, 18),
    matched_drive_keywords: matchedDriveKeywords.slice(0, 10),
    missing_drive_keywords: missingDriveKeywords.slice(0, 8),
    sections_found: sectionsFound,
    sections_missing: sectionsMissing,
    strengths,
    improvements,
    top_matching_drives: topMatchingDrives,
    summary
  };
}

/* ==========================================================================
   Interview Practice Helper inside CareerBot
   ========================================================================== */
function pickPracticeQuestion(roleTopic, askedIds = []) {
  const all = db.prepare(`
    SELECT q.id, q.topic, q.target_role, q.difficulty, q.question_text,
           q.expected_points_json, q.sample_answer, c.name AS category_name
    FROM interview_question_bank q
    JOIN interview_categories c ON c.id = q.category_id
    WHERE q.is_active = 1 AND c.is_active = 1
    ORDER BY q.id ASC
  `).all();

  const askedSet = new Set(askedIds);
  let pool = all.filter(q => !askedSet.has(q.id));
  if (!pool.length) pool = all;

  const qLower = String(roleTopic || '').toLowerCase();
  if (qLower) {
    const matched = pool.filter(q =>
      q.category_name.toLowerCase().includes(qLower) ||
      q.topic.toLowerCase().includes(qLower) ||
      q.target_role.toLowerCase().includes(qLower) ||
      q.question_text.toLowerCase().includes(qLower)
    );
    if (matched.length) pool = matched;
  }

  if (!pool.length) {
    return {
      id: 0,
      topic: 'HR & Career Readiness',
      category_name: 'General Interview',
      difficulty: 'Beginner',
      question_text: 'Tell me about a project you built during college, the technologies you used, and one challenge you solved.',
      expected_points: ['project goal', 'technologies', 'personal role', 'challenge solved', 'outcome'],
      sample_answer: 'In my final-year project, I built a web-based portal using Node.js and SQLite. My main responsibility was designing the API and database schema. When facing slow queries, I added indexes and parameterized queries, improving reliability.'
    };
  }

  const picked = pool[Math.floor(Math.random() * Math.min(pool.length, 4))];
  return {
    ...picked,
    expected_points: parseJson(picked.expected_points_json, [])
  };
}

function evaluatePracticeAnswer(question, answerText, lang) {
  const ans = String(answerText || '').trim();
  const lower = ans.toLowerCase();
  const words = lower.split(/\s+/).filter(Boolean);
  const expected = Array.isArray(question.expected_points) ? question.expected_points : [];

  const covered = [];
  const missing = [];
  for (const pt of expected) {
    const tokens = String(pt).toLowerCase().split(/\s+/).filter(w => w.length >= 3);
    const hits = tokens.filter(t => lower.includes(t)).length;
    if (tokens.length && hits / tokens.length >= 0.4) covered.push(pt);
    else missing.push(pt);
  }

  const relevance = expected.length ? Math.round((covered.length / expected.length) * 100) : Math.min(90, words.length * 3);
  const clarity = words.length >= 35 ? 85 : words.length >= 18 ? 70 : words.length >= 8 ? 52 : 30;
  const exampleBonus = /\b(example|project|built|used|situation|result|because|for instance)\b/i.test(lower) ? 15 : 0;
  const overall = Math.max(15, Math.min(98, Math.round(relevance * 0.55 + clarity * 0.35 + exampleBonus)));

  const verdict = overall >= 75 ? 'Strong Answer'
    : overall >= 50 ? 'Good Attempt — Can Be Sharpened'
      : 'Needs More Detail';

  const feedback = pickLang(
    lang,
    `Score: ${overall}/100 (${verdict}). ${covered.length ? `Good coverage of: ${covered.join(', ')}. ` : ''}${missing.length ? `Try adding: ${missing.slice(0, 3).join(', ')}.` : 'Well-structured response!'}`,
    `സ്കോർ: ${overall}/100 (${verdict}). ${covered.length ? `നന്നായി പറഞ്ഞ കാര്യങ്ങൾ: ${covered.join(', ')}. ` : ''}${missing.length ? `ഇവ കൂടി ഉൾപ്പെടുത്താം: ${missing.slice(0, 3).join(', ')}.` : 'മികച്ച ഉത്തരം!'}`,
    `Score: ${overall}/100 (${verdict}). ${covered.length ? `Nannayi cover cheythathu: ${covered.join(', ')}. ` : ''}${missing.length ? `Ivayum koode add cheyyam: ${missing.slice(0, 3).join(', ')}.` : 'Kidu answer!'}`
  );

  return {
    overall_score: overall,
    verdict,
    covered_points: covered,
    missing_points: missing.slice(0, 4),
    sample_answer: question.sample_answer || 'Structure your answer using Context → Action → Technical Details → Result.',
    feedback
  };
}

/* ==========================================================================
   Intent Classification & Grounded Response Engine
   ========================================================================== */
function classifyIntent(text, context) {
  const lower = String(text || '').toLowerCase().trim();

  if (context?.interviewSession?.active) {
    if (/\b(stop|end|exit|quit|cancel|nirtt|nirth)\b/i.test(lower)) {
      return 'interview_end';
    }
    return 'interview_answer';
  }

  if (/\b(ats|score my resume|resume score|analyze resume|analyse resume|resume check|cv score|resume review)\b/i.test(lower) ||
      /(റെസ്യൂമെ|സ്കോർ)/.test(text || '')) {
    return 'resume_ats';
  }
  if (/\b(application status|my application|my applications|shortlist|applied|interview schedule|status of)\b/i.test(lower) ||
      /(അപേക്ഷ|സ്റ്റാറ്റസ്)/.test(text || '')) {
    return 'application_status';
  }
  if (/\b(mock interview|practice interview|interview practice|ask me.*question|interview prep|hr interview|technical interview)\b/i.test(lower) ||
      /(ഇന്റർവ്യൂ|അഭിമുഖം)/.test(text || '')) {
    return 'interview_start';
  }
  if (/\b(skill gap|missing skill|skills to learn|what skills|improve skills|skill analysis)\b/i.test(lower) ||
      /(സ്കിൽ|നൈപുണ്യം)/.test(text || '')) {
    return 'skill_gap';
  }
  if (/\b(roadmap|learning path|study plan|career plan|career path|how to become|prepare for)\b/i.test(lower) ||
      /(റോഡ്മാപ്പ്|പ്ലാൻ)/.test(text || '')) {
    return 'roadmap';
  }
  if (/\b(recommend|job match|smart match|matching jobs|suitable job|vacanc|openings|jobs for me|drives for me)\b/i.test(lower) ||
      /(ജോലി|ഒഴിവ|വേക്കൻസി)/.test(text || '')) {
    return 'job_recommendations';
  }
  if (/\b(company|drive|drives|ctc|package|cutoff|deadline|eligibility|prodev|infopark|g-tec|zenith|southledger)\b/i.test(lower) ||
      /(കമ്പനി|ഡ്രൈവ്)/.test(text || '')) {
    return 'company_drive_info';
  }
  if (/\b(faqs?|backlog|backlogs|rule|rules|policy|policies|help desk|helpdesk|ticket|complaint|how do i|how to apply)\b/i.test(lower) ||
      /(സംശയം|സഹായം)/.test(text || '')) {
    return 'faq';
  }
  if (/^(hi|hello|hey|namaskaram|hai|helo|good morning|good afternoon|good evening|sughamano)\b/i.test(lower)) {
    return 'greeting';
  }
  return 'general';
}

function buildPersonalizedRoadmap(ctx, topicHint, lang) {
  const skills = (ctx.student?.skills || '').split(/[,;\n|/]+/).map(s => s.trim()).filter(Boolean);
  const topMissing = (ctx.recData?.skill_improvements?.top_missing_skills || []).slice(0, 4);
  const dept = ctx.student?.department || 'your department';

  // Match an existing published roadmap if relevant
  const hintLower = String(topicHint || ctx.student?.interests || dept).toLowerCase();
  const matchedRoadmap = ctx.roadmaps.find(r =>
    r.title.toLowerCase().includes(hintLower) ||
    r.role_track.toLowerCase().includes(hintLower) ||
    hintLower.split(/\s+/).some(w => w.length > 3 && (r.title.toLowerCase().includes(w) || r.role_track.toLowerCase().includes(w)))
  ) || ctx.roadmaps[0];

  const phases = [
    {
      phase: 'Weeks 1–2: Profile & Core Foundations',
      tasks: [
        ctx.student?.resume_path ? 'Run ATS optimization on your current resume and quantify project outcomes.' : 'Build & upload an ATS-friendly resume in Resume Builder (#/career/resume).',
        `Strengthen core fundamentals for ${dept} and complete 1–2 online assessments (#/assessments).`
      ]
    },
    {
      phase: 'Weeks 3–5: High-Demand Skill Gap Closure',
      tasks: topMissing.length
        ? topMissing.map(m => `Learn ${m.skill} (needed by ${m.drive_count} open portal drive${m.drive_count > 1 ? 's' : ''}, +${m.estimated_boost}% match boost).`)
        : ['Practice coding problems (#/coding) and build domain-relevant technical depth.']
    },
    {
      phase: 'Weeks 6–8: Portfolio & Mock Interviews',
      tasks: [
        `Add and verify at least 2 projects in Project Showcase (#/projects) — you currently have ${ctx.projects.length}.`,
        'Complete 2 AI Mock Interviews (#/mock-interviews) and practice HR + Technical rounds.'
      ]
    }
  ];

  const msg = pickLang(
    lang,
    `Here is your personalized 8-week Career Roadmap for ${dept}${skills.length ? ` (building on ${skills.slice(0, 4).join(', ')})` : ''}:`,
    `${dept} വിഭാഗത്തിലെ നിങ്ങളുടെ പ്രൊഫൈലിന് അനുയോജ്യമായ 8 ആഴ്ചത്തെ വ്യക്തിഗത Career Roadmap ഇതാ:`,
    `${dept}-ile ningalude profile-nu anusaricha 8-week personalized Career Roadmap ithaa:`
  );

  return {
    reply: msg,
    metadata: {
      card_type: 'roadmap',
      portal_roadmap: matchedRoadmap ? {
        id: matchedRoadmap.id,
        title: matchedRoadmap.title,
        role_track: matchedRoadmap.role_track,
        estimated_weeks: matchedRoadmap.estimated_weeks
      } : null,
      phases
    }
  };
}

async function generateCareerBotReply({ studentId, conversation, userText, requestedLang }) {
  const lang = detectLanguage(userText, requestedLang || conversation.language);
  const context = parseJson(conversation.context_json, {});
  const intent = classifyIntent(userText, context);
  const ctx = getStudentPortalContext(studentId);

  let reply = '';
  let metadata = {};
  let nextContext = { ...context };

  if (intent === 'greeting') {
    const firstName = ctx.user?.name?.split(' ')[0] || 'there';
    const eligibleCount = ctx.recData?.summary?.eligible_count || 0;
    reply = pickLang(
      lang,
      `Hello ${firstName}! I am CareerBot AI for MESKC Placement Portal. You currently have ${eligibleCount} eligible open job match(es) and ${ctx.applications.length} application(s). Ask me about resume ATS scoring, job matches, skill gaps, interview practice, roadmaps, or application status!`,
      `നമസ്കാരം ${firstName}! ഞാൻ MESKC പ്ലേസ്‌മെന്റ് പോർട്ടലിലെ CareerBot AI ആണ്. നിങ്ങൾക്ക് ഇപ്പോൾ ${eligibleCount} യോഗ്യമായ ഓപ്പൺ ഡ്രൈവുകളും ${ctx.applications.length} അപേക്ഷകളും ഉണ്ട്. റെസ്യൂമെ ATS സ്കോർ, ജോബ് മാച്ചുകൾ, സ്കിൽ ഗ്യാപ്പ്, ഇന്റർവ്യൂ പരിശീലനം, കരിയർ റോഡ്മാപ്പ് എന്നിവയെക്കുറിച്ച് ചോദിക്കാം!`,
      `Namaskaram ${firstName}! Njan CareerBot AI aanu. Ningalkku ippo ${eligibleCount} eligible open drives-um ${ctx.applications.length} applications-um undu. Resume ATS score, job matches, skill gap, interview practice, career roadmap enniva chodikkam!`
    );
    metadata = { card_type: 'quick_summary', eligible_count: eligibleCount, applications_count: ctx.applications.length };
  } else if (intent === 'resume_ats') {
    const ats = analyzeResumeAts(studentId, { lang });
    reply = ats.summary;
    metadata = { card_type: 'ats_analysis', ats };
  } else if (intent === 'job_recommendations') {
    const allRecs = ctx.recData?.recommendations || [];
    const eligibleRecs = allRecs.filter(r => r.eligible).slice(0, 5);
    const topRecs = (eligibleRecs.length ? eligibleRecs : allRecs.slice(0, 4));
    if (!topRecs.length) {
      reply = pickLang(
        lang,
        'There are currently no open placement drives matching your profile in the portal. Update your skills and check back soon!',
        'ഇപ്പോൾ പോർട്ടലിൽ നിങ്ങളുടെ പ്രൊഫൈലിന് അനുയോജ്യമായ ഓപ്പൺ ഡ്രൈവുകൾ ലഭ്യമല്ല.',
        'Ippo portal-il open placement drives onnum illa. Profile skills update cheythu veendum nokkuka.'
      );
    } else {
      reply = pickLang(
        lang,
        `Found ${allRecs.filter(r => r.eligible).length} eligible open drive(s) out of ${allRecs.length} active portal drives. Here are your top matches:`,
        `പോർട്ടലിലെ ${allRecs.length} ഓപ്പൺ ഡ്രൈവുകളിൽ നിങ്ങൾക്ക് യോഗ്യതയുള്ള ${allRecs.filter(r => r.eligible).length} മികച്ച അവസരങ്ങൾ ഇതാ:`,
        `Portal-ile ${allRecs.length} open drives-il ningalkku eligible aaya ${allRecs.filter(r => r.eligible).length} top job matches ithaa:`
      );
      metadata = {
        card_type: 'job_matches',
        jobs: topRecs.map(r => ({
          drive_id: r.drive_id,
          title: r.title,
          company_name: r.company_name,
          match_score: r.match_score,
          eligible: r.eligible,
          location: r.location || 'Campus / Kerala',
          ctc: r.role_type === 'internship'
            ? (r.stipend ? `₹${r.stipend}/mo` : 'Internship')
            : (r.ctc_max ? `₹${r.ctc_min || r.ctc_max}–${r.ctc_max} LPA` : 'Not disclosed'),
          apply_deadline: r.apply_deadline,
          matching_skills: r.matching_skills.slice(0, 4),
          missing_skills: r.missing_skills.slice(0, 3)
        }))
      };
    }
  } else if (intent === 'skill_gap') {
    const gaps = (ctx.recData?.skill_improvements?.top_missing_skills || []).slice(0, 6);
    const actions = (ctx.recData?.skill_improvements?.profile_actions || []).slice(0, 3);
    const currentSkills = (ctx.student?.skills || '').split(/[,;\n|/]+/).map(s => s.trim()).filter(Boolean);
    reply = gaps.length
      ? pickLang(
        lang,
        `Based on actual open drives in the portal, learning these ${gaps.length} skill(s) will give you the biggest eligibility and match boost:`,
        `പോർട്ടലിലെ യഥാർത്ഥ ഓപ്പൺ ഡ്രൈവുകൾ അടിസ്ഥാനമാക്കി, താഴെ പറയുന്ന ${gaps.length} സ്കില്ലുകൾ പഠിക്കുന്നത് നിങ്ങളുടെ ജോലി സാധ്യത വർദ്ധിപ്പിക്കും:`,
        `Portal-ile open drives nokkiyappol, ee ${gaps.length} skills padichal ningalude job match score nannayi koodum:`
      )
      : pickLang(
        lang,
        'Your skills already cover the primary requirements of current open drives! Keep practicing coding challenges and mock interviews.',
        'നിലവിലുള്ള ഓപ്പൺ ഡ്രൈവുകളുടെ പ്രധാന സ്കില്ലുകൾ നിങ്ങൾക്കുണ്ട്! കോഡിംഗും മോക്ക് ഇന്റർവ്യൂവും തുടരുക.',
        'Ippozhathe open drives-nte main skills ningalkku undu! Coding & mock interviews continue cheyyuka.'
      );
    metadata = {
      card_type: 'skill_gap',
      current_skills: currentSkills,
      missing_skills: gaps,
      profile_actions: actions
    };
  } else if (intent === 'roadmap') {
    const rm = buildPersonalizedRoadmap(ctx, userText, lang);
    reply = rm.reply;
    metadata = rm.metadata;
  } else if (intent === 'interview_start') {
    const topicHint = userText.replace(/\b(start|mock|practice|interview|for|me|ask|question|please)\b/gi, '').trim();
    const q = pickPracticeQuestion(topicHint, []);
    nextContext.interviewSession = {
      active: true,
      topic: topicHint || q.category_name,
      questionIndex: 1,
      askedIds: q.id ? [q.id] : [],
      currentQuestion: q
    };
    reply = pickLang(
      lang,
      `Let's start AI Interview Practice (${q.category_name} · ${q.difficulty}).\n\nQuestion 1: ${q.question_text}\n\nType or speak your answer (say "stop" anytime to end).`,
      `നമുക്ക് AI ഇന്റർവ്യൂ പരിശീലനം തുടങ്ങാം (${q.category_name}).\n\nചോദ്യം 1: ${q.question_text}\n\nനിങ്ങളുടെ ഉത്തരം ടൈപ്പ് ചെയ്യുകയോ മൈക്ക് വഴി പറയുകയോ ചെയ്യാം (നിർത്താൻ "stop" എന്ന് നൽകുക).`,
      `Namukku AI Interview Practice thudangam (${q.category_name}).\n\nQuestion 1: ${q.question_text}\n\nNingalude answer type cheyyuka allengil mic vazhi parayuka (nirthaan "stop" ennu parayuka).`
    );
    metadata = {
      card_type: 'interview_question',
      question_number: 1,
      category: q.category_name,
      difficulty: q.difficulty,
      question_text: q.question_text
    };
  } else if (intent === 'interview_answer') {
    const sess = nextContext.interviewSession;
    const evalResult = evaluatePracticeAnswer(sess.currentQuestion, userText, lang);
    const nextNum = (sess.questionIndex || 1) + 1;

    if (nextNum > 5) {
      nextContext.interviewSession = { active: false };
      reply = `${evalResult.feedback}\n\n${pickLang(
        lang,
        'Great job completing this 5-question quick interview practice! Visit #/mock-interviews for full timed multi-round AI interviews.',
        '5 ചോദ്യങ്ങളുടെ പരിശീലനം വിജയകരമായി പൂർത്തിയാക്കി! മുഴുവൻ മോക്ക് ഇന്റർവ്യൂവിനായി #/mock-interviews സന്ദർശിക്കുക.',
        '5 questions practice complete cheythu! Full timed mock interview-nu #/mock-interviews visit cheyyuka.'
      )}`;
      metadata = { card_type: 'interview_evaluation', evaluation: evalResult, completed: true };
    } else {
      const nextQ = pickPracticeQuestion(sess.topic, sess.askedIds || []);
      nextContext.interviewSession = {
        ...sess,
        questionIndex: nextNum,
        askedIds: [...(sess.askedIds || []), ...(nextQ.id ? [nextQ.id] : [])],
        currentQuestion: nextQ
      };
      reply = `${evalResult.feedback}\n\nQuestion ${nextNum}: ${nextQ.question_text}`;
      metadata = {
        card_type: 'interview_evaluation',
        evaluation: evalResult,
        next_question: {
          question_number: nextNum,
          category: nextQ.category_name,
          difficulty: nextQ.difficulty,
          question_text: nextQ.question_text
        }
      };
    }
  } else if (intent === 'interview_end') {
    nextContext.interviewSession = { active: false };
    reply = pickLang(
      lang,
      'Interview practice session ended. You can start another round anytime or open full Mock Interviews at #/mock-interviews.',
      'ഇന്റർവ്യൂ പരിശീലനം അവസാനിപ്പിച്ചു. ആവശ്യമുള്ളപ്പോൾ വീണ്ടും തുടങ്ങാവുന്നതാണ്.',
      'Interview practice session stop cheythu. Venamenkil eppo venamenkilum veendum thudangam.'
    );
  } else if (intent === 'application_status') {
    if (!ctx.applications.length) {
      reply = pickLang(
        lang,
        'You have not applied to any placement drives yet. Check Smart Matches (#/recommendations) or Drives (#/drives) to apply!',
        'നിങ്ങൾ ഇതുവരെ ഒരു പ്ലേസ്‌മെന്റ് ഡ്രൈവിനും അപേക്ഷിച്ചിട്ടില്ല. Smart Matches (#/recommendations) വഴി അനുയോജ്യമായ ഡ്രൈവുകൾ പരിശോധിക്കുക.',
        'Ningal ithuvare oru drive-num apply cheythittilla. Smart Matches (#/recommendations) nokki apply cheyyuka!'
      );
    } else {
      reply = pickLang(
        lang,
        `You have ${ctx.applications.length} placement application(s) on record. Here is your live status from the portal:`,
        `പോർട്ടലിൽ നിങ്ങളുടെ ${ctx.applications.length} അപേക്ഷകളുടെ നിലവിലെ സ്റ്റാറ്റസ് ഇതാ:`,
        `Portal-il ningalude ${ctx.applications.length} applications-nte live status ithaa:`
      );
      metadata = {
        card_type: 'application_status',
        applications: ctx.applications.slice(0, 8),
        upcoming_interviews: ctx.interviews.slice(0, 4)
      };
    }
  } else if (intent === 'company_drive_info') {
    const qLower = userText.toLowerCase();
    const matched = ctx.openDrives.filter(d =>
      qLower.includes(d.company_name.toLowerCase()) ||
      d.company_name.toLowerCase().split(/\s+/).some(w => w.length > 3 && qLower.includes(w)) ||
      d.title.toLowerCase().split(/\s+/).some(w => w.length > 3 && qLower.includes(w))
    );
    const list = (matched.length ? matched : ctx.openDrives).slice(0, 5);
    reply = list.length
      ? pickLang(
        lang,
        matched.length
          ? `Found ${matched.length} matching open drive(s) in the placement portal:`
          : `There are currently ${ctx.openDrives.length} open placement drive(s) in the portal:`,
        matched.length
          ? `പോർട്ടലിൽ ${matched.length} അനുബന്ധ ഡ്രൈവ് വിവരങ്ങൾ ലഭ്യമാണ്:`
          : `പോർട്ടലിൽ ഇപ്പോൾ ${ctx.openDrives.length} ഓപ്പൺ ഡ്രൈവുകൾ ലഭ്യമാണ്:`,
        matched.length
          ? `Portal-il ${matched.length} matching drive details undu:`
          : `Portal-il ippo ${ctx.openDrives.length} open placement drives undu:`
      )
      : pickLang(
        lang,
        'There are currently no open placement drives in the portal.',
        'നിലവിൽ പോർട്ടലിൽ ഓപ്പൺ ഡ്രൈവുകൾ ഒന്നും ലഭ്യമല്ല.',
        'Ippo portal-il open drives onnum illa.'
      );
    metadata = {
      card_type: 'drive_info',
      drives: list.map(d => ({
        id: d.id,
        title: d.title,
        company_name: d.company_name,
        industry: d.company_industry,
        location: d.location,
        min_cgpa: d.min_cgpa,
        max_backlogs: d.max_backlogs,
        rounds: d.rounds,
        apply_deadline: d.apply_deadline,
        ctc: d.role_type === 'internship'
          ? (d.stipend ? `₹${d.stipend}/mo` : 'Internship')
          : (d.ctc_max ? `₹${d.ctc_min || d.ctc_max}–${d.ctc_max} LPA` : 'Not disclosed')
      }))
    };
  } else if (intent === 'faq') {
    const qLower = userText.toLowerCase();
    const matchedFaq = PLACEMENT_FAQS.filter(f =>
      f.q.toLowerCase().split(/\s+/).some(w => w.length > 3 && qLower.includes(w)) ||
      f.a.toLowerCase().split(/\s+/).some(w => w.length > 4 && qLower.includes(w))
    );
    const items = (matchedFaq.length ? matchedFaq : PLACEMENT_FAQS.slice(0, 3)).map(f => ({
      question: f.q,
      answer: pickLang(lang, f.a, f.ml, f.manglish)
    }));
    reply = items[0].answer;
    metadata = { card_type: 'faq_list', faqs: items };
  } else {
    // General query: try external LLM with strict grounded context if configured
    const groundedSummary = {
      student_first_name: ctx.user?.name?.split(' ')[0],
      department: ctx.student?.department,
      programme: ctx.student?.programme,
      cgpa: ctx.student?.cgpa,
      active_backlogs: ctx.student?.backlogs_active,
      skills: ctx.student?.skills,
      resume_uploaded: Boolean(ctx.student?.resume_path),
      open_drives: ctx.openDrives.slice(0, 8).map(d => ({
        id: d.id, title: d.title, company: d.company_name, min_cgpa: d.min_cgpa,
        max_backlogs: d.max_backlogs, deadline: d.apply_deadline, required_skills: d.required_skills
      })),
      my_applications: ctx.applications.slice(0, 8).map(a => ({
        company: a.company_name, title: a.drive_title, status: a.status, round: a.current_round
      }))
    };

    const langInstruction = lang === 'ml'
      ? 'Respond in clear natural Malayalam (മലയാളം script).'
      : lang === 'manglish'
        ? 'Respond in natural Manglish (Malayalam written in English alphabet mixed with common placement English terms).'
        : 'Respond in clear, encouraging English.';

    const aiResp = await callAiJson(
      `You are CareerBot AI for M.E.S Kalladi College (Autonomous) Placement Portal.
STRICT RULES:
1. NEVER fabricate job vacancies, companies, or application statuses. Use ONLY the grounded JSON provided.
2. NEVER reveal or mention any other student's private data.
3. ${langInstruction}
Return JSON: {"reply": "string", "suggested_action": "none|jobs|ats|roadmap|interview|helpdesk"}`,
      `Student Question: ${userText}\nGrounded Portal Data: ${JSON.stringify(groundedSummary)}`
    );

    if (aiResp?.reply) {
      reply = aiResp.reply;
      if (aiResp.suggested_action && aiResp.suggested_action !== 'none') {
        metadata = { card_type: 'suggestion', action: aiResp.suggested_action };
      }
    } else {
      reply = pickLang(
        lang,
        `I can help you with:\n• ATS Resume Analysis & Scoring\n• Smart Job Recommendations from real open drives\n• Skill Gap Analysis & Personalized Roadmaps\n• AI Interview Practice & Answer Feedback\n• Live Application Status & Company Drive Info\n• Placement FAQs\n\nTry clicking one of the quick action buttons below or ask a specific question!`,
        `ഞാൻ നിങ്ങളെ സഹായിക്കാൻ കഴിയുന്ന കാര്യങ്ങൾ:\n• ATS റെസ്യൂമെ സ്കോറിംഗ് & വിശകലനം\n• യഥാർത്ഥ ഒഴിവുകളിൽ നിന്നുള്ള ജോബ് റെക്കമെൻഡേഷൻ\n• സ്കിൽ ഗ്യാപ്പ് & കരിയർ റോഡ്മാപ്പ്\n• AI ഇന്റർവ്യൂ പരിശീലനം\n• അപേക്ഷയുടെ സ്റ്റാറ്റസ് & കമ്പനി വിവരങ്ങൾ\n\nതാഴെയുള്ള Quick Action ബട്ടണുകൾ ഉപയോഗിക്കുകയോ സംശയം ചോദിക്കുകയോ ചെയ്യുക!`,
        `Njan ningale sahayikkan pattunnathu:\n• ATS Resume Analysis & Score\n• Actual portal drives-il ninnulla Job Recommendations\n• Skill Gap Analysis & Career Roadmap\n• AI Interview Practice & Feedback\n• Application Status & Company Info\n\nThazhe ulla quick buttons click cheyyuka allengil chodikkuka!`
      );
      metadata = { card_type: 'capabilities' };
    }
  }

  return {
    lang,
    intent,
    reply,
    metadata,
    nextContext
  };
}

module.exports = {
  getStudentPortalContext,
  analyzeResumeAts,
  generateCareerBotReply,
  detectLanguage,
  PLACEMENT_FAQS
};
