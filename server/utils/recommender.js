'use strict';
const crypto = require('crypto');
const db = require('../db');
const { evaluate, driveOpen, csv, extractQualificationTokens, normaliseProgramme } = require('./eligibility');

/* ==========================================================================
   Skill Normalization, Aliases & Keyword Taxonomy
   ========================================================================== */
const SKILL_ALIASES = new Map([
  ['js', 'javascript'],
  ['ecmascript', 'javascript'],
  ['ts', 'typescript'],
  ['reactjs', 'react'],
  ['react.js', 'react'],
  ['nodejs', 'node.js'],
  ['node', 'node.js'],
  ['expressjs', 'express.js'],
  ['express', 'express.js'],
  ['py', 'python'],
  ['python3', 'python'],
  ['c++', 'cpp'],
  ['c plus plus', 'cpp'],
  ['ml', 'machine learning'],
  ['ai', 'artificial intelligence'],
  ['dl', 'deep learning'],
  ['nlp', 'natural language processing'],
  ['html5', 'html'],
  ['css3', 'css'],
  ['postgres', 'postgresql'],
  ['mongo', 'mongodb'],
  ['powerbi', 'power bi'],
  ['ms excel', 'advanced excel'],
  ['excel', 'advanced excel'],
  ['tally prime', 'tally'],
  ['tally erp', 'tally'],
  ['rest', 'rest api'],
  ['restful api', 'rest api'],
  ['restful apis', 'rest api'],
  ['github', 'git'],
  ['cyber security', 'cybersecurity'],
  ['infosec', 'cybersecurity'],
  ['information security', 'cybersecurity'],
  ['qa', 'testing'],
  ['software testing', 'testing'],
  ['manual testing', 'testing'],
  ['automated testing', 'testing'],
  ['data analytics', 'data analysis'],
  ['ui/ux', 'figma'],
  ['ui ux', 'figma']
]);

const RELATED_SKILL_FAMILIES = [
  ['sql', 'mysql', 'postgresql', 'sqlite', 'oracle', 'dbms', 'pl/sql'],
  ['javascript', 'typescript', 'node.js', 'react', 'express.js'],
  ['python', 'data analysis', 'machine learning', 'artificial intelligence', 'pandas', 'numpy'],
  ['java', 'spring', 'spring boot'],
  ['html', 'css', 'tailwind', 'bootstrap', 'frontend'],
  ['tally', 'accounting', 'bookkeeping', 'gst', 'advanced excel'],
  ['cybersecurity', 'network security', 'ethical hacking', 'siem', 'linux', 'networking'],
  ['cloud computing', 'aws', 'azure', 'gcp', 'docker', 'kubernetes', 'devops'],
  ['communication', 'content writing', 'presentation', 'sales', 'digital marketing'],
  ['power bi', 'tableau', 'data analysis', 'advanced excel']
];

const TAXONOMY_KEYWORDS = [
  ['JavaScript', ['javascript', 'js']],
  ['TypeScript', ['typescript']],
  ['React', ['react', 'reactjs']],
  ['Node.js', ['node.js', 'nodejs']],
  ['Express.js', ['express.js', 'express']],
  ['Java', ['java']],
  ['Python', ['python']],
  ['C++', ['c++', 'cpp']],
  ['SQL', ['sql', 'mysql', 'postgresql', 'sqlite', 'dbms']],
  ['MongoDB', ['mongodb', 'mongo']],
  ['HTML', ['html', 'html5']],
  ['CSS', ['css', 'css3']],
  ['Git', ['git', 'github']],
  ['Figma', ['figma', 'ui/ux']],
  ['Data Analysis', ['data analysis', 'data analytics', 'analytics', 'reporting']],
  ['Power BI', ['power bi', 'powerbi']],
  ['Advanced Excel', ['advanced excel', 'excel']],
  ['Machine Learning', ['machine learning', 'ml', 'ai']],
  ['Tally', ['tally']],
  ['Accounting', ['accounting', 'audit', 'bookkeeping', 'ledger']],
  ['Communication', ['communication', 'group discussion', 'presentation']],
  ['Content Writing', ['content writing', 'copywriting']],
  ['Digital Marketing', ['digital marketing', 'seo', 'marketing']],
  ['Cybersecurity', ['cybersecurity', 'cyber security', 'security analyst', 'it security', 'vulnerability', 'siem', 'soc', 'penetration']],
  ['Networking', ['networking', 'tcp/ip', 'firewall', 'ccna']],
  ['Linux', ['linux']],
  ['Cloud Computing', ['cloud computing', 'aws', 'azure', 'gcp']],
  ['Docker', ['docker', 'kubernetes']],
  ['Testing', ['testing', 'qa', 'regression', 'test cases']],
  ['REST API', ['rest api', 'restful', 'api']]
];

const RELATED_DEPT_CLUSTERS = [
  ['Computer Science', 'Computer Application', 'Data Science and Analytics', 'Mathematics', 'Statistics', 'Physics'],
  ['Commerce', 'Business Administration', 'Economics', 'Tourism and Hospitality Management'],
  ['Journalism and Mass Communication', 'English', 'Malayalam', 'Hindi', 'History', 'Political Science']
];

function parseJson(raw, fallback) {
  if (raw === null || raw === undefined) return fallback;
  if (typeof raw !== 'string') return raw;
  try {
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function splitTokens(raw) {
  if (Array.isArray(raw)) return [...new Set(raw.map(x => String(x || '').trim()).filter(Boolean))];
  return [...new Set(
    String(raw || '')
      .split(/[,;\n|/]+/)
      .map(s => s.trim())
      .filter(Boolean)
  )];
}

function canonicalSkill(raw) {
  const clean = String(raw || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (!clean) return '';
  return SKILL_ALIASES.get(clean) || clean;
}

/** Whole words only, so "git" is not found in "digital" nor "java" in "javascript". A plural still counts. */
function hasWords(text, words) {
  const esc = String(words).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^a-z0-9+#])${esc}s?($|[^a-z0-9+#])`, 'i').test(String(text));
}

const SQL_DIALECTS = ['mysql', 'postgresql', 'sqlite', 'oracle', 'pl/sql'];

function skillFamilyMatch(canonA, canonB) {
  if (!canonA || !canonB) return 0;
  if (canonA === canonB) return 1;
  if (canonA === 'sql' && SQL_DIALECTS.includes(canonB)) return 0.9;
  if (canonB === 'sql' && SQL_DIALECTS.includes(canonA)) return 0.85;
  if ((canonA.length >= 3 && hasWords(canonB, canonA)) || (canonB.length >= 3 && hasWords(canonA, canonB))) return 0.85;
  for (const fam of RELATED_SKILL_FAMILIES) {
    const hasA = fam.includes(canonA);
    const hasB = fam.includes(canonB);
    if (hasA && hasB) return 0.35;
  }
  return 0;
}

function extractTextKeywords(text) {
  const hay = ` ${String(text || '').toLowerCase()} `;
  const found = [];
  for (const [label, patterns] of TAXONOMY_KEYWORDS) {
    for (const p of patterns) {
      const esc = p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`(^|[^a-z0-9])${esc}([^a-z0-9]|$)`, 'i');
      if (re.test(hay)) {
        found.push(label);
        break;
      }
    }
  }
  return found;
}

function tokeniseWords(text) {
  return new Set(
    String(text || '')
      .toLowerCase()
      .replace(/[^a-z0-9+#.\s-]/g, ' ')
      .split(/\s+/)
      .filter(w => w.length >= 3 && !['and', 'the', 'for', 'with', 'from', 'into', 'your', 'this', 'that', 'will', 'work', 'role', 'team', 'years', 'year', 'freshers'].includes(w))
  );
}

/* ==========================================================================
   Settings Management
   ========================================================================== */
function getSettings() {
  db.prepare('INSERT OR IGNORE INTO recommendation_settings (id) VALUES (1)').run();
  const row = db.prepare('SELECT * FROM recommendation_settings WHERE id = 1').get();
  const totalW = Number(row.weight_skills) + Number(row.weight_academics) +
    Number(row.weight_projects) + Number(row.weight_certifications) + Number(row.weight_interests);
  const scale = totalW > 0 ? 100 / totalW : 1;
  return {
    ...row,
    normalized_weights: {
      skills: Number((Number(row.weight_skills) * scale).toFixed(2)),
      academics: Number((Number(row.weight_academics) * scale).toFixed(2)),
      projects: Number((Number(row.weight_projects) * scale).toFixed(2)),
      certifications: Number((Number(row.weight_certifications) * scale).toFixed(2)),
      interests: Number((Number(row.weight_interests) * scale).toFixed(2))
    }
  };
}

function updateSettings(payload, userId) {
  const cur = getSettings();
  const clamp = (v, min, max, fallback) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
  };
  const next = {
    weight_skills: clamp(payload.weight_skills, 0, 100, cur.weight_skills),
    weight_academics: clamp(payload.weight_academics, 0, 100, cur.weight_academics),
    weight_projects: clamp(payload.weight_projects, 0, 100, cur.weight_projects),
    weight_certifications: clamp(payload.weight_certifications, 0, 100, cur.weight_certifications),
    weight_interests: clamp(payload.weight_interests, 0, 100, cur.weight_interests),
    min_match_score: Math.round(clamp(payload.min_match_score, 0, 100, cur.min_match_score)),
    notify_threshold: Math.round(clamp(payload.notify_threshold, 0, 100, cur.notify_threshold)),
    include_ineligible: payload.include_ineligible === undefined ? cur.include_ineligible : (payload.include_ineligible ? 1 : 0),
    auto_refresh_on_change: payload.auto_refresh_on_change === undefined ? cur.auto_refresh_on_change : (payload.auto_refresh_on_change ? 1 : 0)
  };
  const sum = next.weight_skills + next.weight_academics + next.weight_projects + next.weight_certifications + next.weight_interests;
  if (sum <= 0) {
    throw Object.assign(new Error('At least one scoring weight must be greater than zero.'), { status: 400 });
  }

  db.prepare(`
    UPDATE recommendation_settings SET
      weight_skills = ?, weight_academics = ?, weight_projects = ?,
      weight_certifications = ?, weight_interests = ?,
      min_match_score = ?, notify_threshold = ?,
      include_ineligible = ?, auto_refresh_on_change = ?,
      updated_by = ?, updated_at = datetime('now')
    WHERE id = 1
  `).run(
    next.weight_skills, next.weight_academics, next.weight_projects,
    next.weight_certifications, next.weight_interests,
    next.min_match_score, next.notify_threshold,
    next.include_ineligible, next.auto_refresh_on_change,
    userId || null
  );

  return getSettings();
}

/* ==========================================================================
   Student Profile Aggregation
   ========================================================================== */
function buildStudentProfilesMap(studentIds = null) {
  const where = ["u.role = 'student'"];
  const params = [];
  if (Array.isArray(studentIds)) {
    if (!studentIds.length) return new Map();
    where.push(`u.id IN (${studentIds.map(() => '?').join(',')})`);
    params.push(...studentIds);
  } else {
    where.push("u.status = 'active'");
  }

  const rows = db.prepare(`
    SELECT u.id AS user_id, u.name, u.email, u.status AS user_status,
           s.*,
           COALESCE(v.show_to_recruiters, 1) AS show_to_recruiters,
           COALESCE(v.show_coding_stats, 1) AS show_coding_stats,
           COALESCE(v.show_projects, 1) AS show_projects,
           COALESCE(v.allow_resume_download, 1) AS allow_resume_download,
           COALESCE(v.allow_contact_enquiry, 1) AS allow_contact_enquiry,
           COALESCE(v.show_certifications, 1) AS show_certifications,
           COALESCE(v.officer_approved, 1) AS officer_approved,
           lb.total_score AS coding_score, lb.solved_count AS coding_solved,
           lb.languages_used AS coding_languages_json,
           rr.headline AS resume_headline, rr.summary AS resume_summary,
           rr.technical_skills AS resume_technical_skills,
           rr.soft_skills AS resume_soft_skills,
           rr.projects_json AS resume_projects_json,
           rr.experience_json AS resume_experience_json,
           rr.certifications_json AS resume_certifications_json
    FROM users u
    JOIN students s ON s.user_id = u.id
    LEFT JOIN student_profile_visibility v ON v.student_id = u.id
    LEFT JOIN coding_leaderboard lb ON lb.scope_key = 'global' AND lb.student_id = u.id
    LEFT JOIN resume_records rr ON rr.student_id = u.id
    WHERE ${where.join(' AND ')}
  `).all(...params);

  const ids = rows.map(r => r.user_id);
  const projByStudent = new Map();

  if (ids.length) {
    const ph = ids.map(() => '?').join(',');
    const projs = db.prepare(`
      SELECT id, student_id, title, description, category, verification_status, github_verified, is_featured
      FROM student_projects
      WHERE student_id IN (${ph}) AND verification_status != 'Rejected'
    `).all(...ids);

    const projIds = projs.map(p => p.id);
    const techsByProj = new Map();
    if (projIds.length) {
      const pph = projIds.map(() => '?').join(',');
      const techRows = db.prepare(`SELECT project_id, name, kind FROM project_technologies WHERE project_id IN (${pph})`).all(...projIds);
      for (const t of techRows) {
        if (!techsByProj.has(t.project_id)) techsByProj.set(t.project_id, []);
        techsByProj.get(t.project_id).push(t.name);
      }
    }

    for (const p of projs) {
      if (!projByStudent.has(p.student_id)) projByStudent.set(p.student_id, []);
      projByStudent.get(p.student_id).push({
        ...p,
        techs: techsByProj.get(p.id) || []
      });
    }
  }

  const out = new Map();
  for (const r of rows) {
    const profileSkillsRaw = splitTokens(r.skills);
    const resumeSkillsRaw = splitTokens(r.resume_technical_skills);
    const resumeSoftRaw = splitTokens(r.resume_soft_skills);
    const codingLangs = parseJson(r.coding_languages_json || '[]', []);
    const showcaseProjects = projByStudent.get(r.user_id) || [];
    const projectTechs = showcaseProjects.flatMap(p => p.techs);
    const resumeProjects = parseJson(r.resume_projects_json || '[]', []);
    const resumeExperience = parseJson(r.resume_experience_json || '[]', []);

    const allSkillsDisplay = [];
    const seenCanon = new Set();
    for (const s of [...profileSkillsRaw, ...resumeSkillsRaw, ...projectTechs, ...codingLangs, ...resumeSoftRaw]) {
      const c = canonicalSkill(s);
      if (c && !seenCanon.has(c)) {
        seenCanon.add(c);
        allSkillsDisplay.push(s);
      }
    }

    const resumeCerts = parseJson(r.resume_certifications_json || '[]', [])
      .map(c => (typeof c === 'string' ? c : [c?.name, c?.issuer].filter(Boolean).join(' · ')))
      .filter(Boolean);
    const profileCerts = splitTokens(r.certifications);
    const certifications = [...new Set([...profileCerts, ...resumeCerts])];

    const interests = splitTokens(r.interests);
    const combinedProjectCount = showcaseProjects.length + resumeProjects.length;
    const approvedProjectCount = showcaseProjects.filter(p => p.verification_status === 'Approved').length;

    const projectCorpus = [
      ...showcaseProjects.map(p => `${p.title} ${p.category} ${p.description} ${p.techs.join(' ')}`),
      ...resumeProjects.map(p => `${p?.title || p?.name || ''} ${p?.tech || p?.technologies || ''} ${p?.description || ''}`),
      ...resumeExperience.map(e => `${e?.role || e?.title || ''} ${e?.company || ''} ${e?.description || ''}`)
    ].join(' ');

    const interestCorpus = [
      interests.join(' '),
      r.resume_headline || '',
      r.about || '',
      r.resume_summary || ''
    ].join(' ');

    const snapshotObj = {
      dept: r.department, prog: r.programme, batch: r.batch_year,
      cgpa: r.cgpa, tenth: r.tenth_pct, twelfth: r.twelfth_pct,
      backlogs: r.backlogs_active, placed: r.placed, resume: !!r.resume_path,
      skills: allSkillsDisplay, certs: certifications, interests,
      projCount: combinedProjectCount, approvedProj: approvedProjectCount,
      codingSolved: r.coding_solved || 0
    };
    const snapshotHash = crypto.createHash('sha1').update(JSON.stringify(snapshotObj)).digest('hex').slice(0, 16);

    out.set(r.user_id, {
      ...r,
      project_count: combinedProjectCount,
      approved_project_count: approvedProjectCount,
      experience_count: resumeExperience.length,
      showcase_projects: showcaseProjects,
      all_skills: allSkillsDisplay,
      skill_canon_map: new Map(allSkillsDisplay.map(s => [canonicalSkill(s), s])),
      certifications,
      interests,
      project_corpus: projectCorpus,
      interest_corpus: interestCorpus,
      coding_solved: Number(r.coding_solved || 0),
      coding_score: Number(r.coding_score || 0),
      snapshot_hash: snapshotHash
    });
  }

  return out;
}

function buildStudentProfile(studentId) {
  return buildStudentProfilesMap([studentId]).get(studentId) || null;
}

/* ==========================================================================
   Drive Requirement Extraction
   ========================================================================== */
function extractDriveRequirements(drive) {
  let reqSkills = splitTokens(drive.required_skills);
  const prefSkills = splitTokens(drive.preferred_skills);

  // Dynamic fallback when a legacy or quick-posted drive didn't list explicit required_skills
  if (!reqSkills.length) {
    const inferred = extractTextKeywords([
      drive.title, drive.description, drive.responsibilities,
      drive.experience_domain, drive.company_industry
    ].join(' '));
    reqSkills = inferred;
  }

  const reqCerts = splitTokens(drive.required_certifications);
  const reqQuals = splitTokens(drive.required_qualifications);
  const domainCorpus = [
    drive.title || '',
    drive.experience_domain || '',
    drive.company_industry || '',
    drive.description || '',
    drive.responsibilities || '',
    reqSkills.join(' '),
    prefSkills.join(' ')
  ].join(' ');

  const snapshotObj = {
    title: drive.title, role_type: drive.role_type, min_cgpa: drive.min_cgpa,
    max_backlogs: drive.max_backlogs, min_tenth: drive.min_tenth, min_twelfth: drive.min_twelfth,
    depts: drive.allowed_departments, batches: drive.allowed_batches,
    reqSkills, prefSkills, reqQuals, reqCerts,
    domain: drive.experience_domain, min_projects: drive.min_projects,
    other_elig: drive.other_eligibility, status: drive.status
  };
  const snapshotHash = crypto.createHash('sha1').update(JSON.stringify(snapshotObj)).digest('hex').slice(0, 16);

  return {
    required_skills: reqSkills,
    preferred_skills: prefSkills,
    required_certifications: reqCerts,
    required_qualifications: reqQuals,
    domain_words: tokeniseWords(domainCorpus),
    domain_keywords: extractTextKeywords(domainCorpus),
    snapshot_hash: snapshotHash
  };
}

/* ==========================================================================
   Core Weighted Scoring Algorithm (0–100%) + Separate Mandatory Eligibility
   ========================================================================== */
function scoreStudentForDrive(profile, drive, settings = getSettings()) {
  const elig = evaluate(drive, profile, { projectCount: profile.project_count });
  const reqs = extractDriveRequirements(drive);
  const weights = settings.normalized_weights;

  // --- 1. Technical Skills Match (0..100) ---------------------------------
  const studentCanons = [...profile.skill_canon_map.keys()];
  const matchOneSkill = (targetSkill) => {
    const tCanon = canonicalSkill(targetSkill);
    if (!tCanon) return 0;
    let best = 0;
    for (const sCanon of studentCanons) {
      const m = skillFamilyMatch(tCanon, sCanon);
      if (m > best) best = m;
      if (best === 1) break;
    }
    return best;
  };

  const matchingSkills = [];
  const missingSkills = [];
  let reqHitSum = 0;
  for (const sk of reqs.required_skills) {
    const score = matchOneSkill(sk);
    reqHitSum += score;
    if (score >= 0.8) {
      matchingSkills.push(sk);
    } else {
      missingSkills.push(sk);
    }
  }

  let prefHitSum = 0;
  for (const sk of reqs.preferred_skills) {
    const score = matchOneSkill(sk);
    prefHitSum += score;
    if (score >= 0.8) {
      if (!matchingSkills.some(m => canonicalSkill(m) === canonicalSkill(sk))) {
        matchingSkills.push(sk);
      }
    } else if (!missingSkills.some(m => canonicalSkill(m) === canonicalSkill(sk))) {
      missingSkills.push(sk);
    }
  }

  let skillsScore = 0;
  if (reqs.required_skills.length && reqs.preferred_skills.length) {
    const reqRatio = reqHitSum / reqs.required_skills.length;
    const prefRatio = prefHitSum / reqs.preferred_skills.length;
    skillsScore = (0.8 * reqRatio + 0.2 * prefRatio) * 100;
  } else if (reqs.required_skills.length) {
    skillsScore = (reqHitSum / reqs.required_skills.length) * 100;
  } else if (reqs.preferred_skills.length) {
    skillsScore = (prefHitSum / reqs.preferred_skills.length) * 100;
  } else {
    skillsScore = Math.min(100, 45 + profile.all_skills.length * 10);
  }

  // --- 2. Academic Qualifications & CGPA Fit (0..100) ---------------------
  const allowedDepts = csv(drive.allowed_departments);
  let deptFit = 0.8;
  if (allowedDepts.length) {
    if (allowedDepts.includes(profile.department)) {
      deptFit = 1.0;
    } else if (RELATED_DEPT_CLUSTERS.some(cl => cl.includes(profile.department) && allowedDepts.some(ad => cl.includes(ad)))) {
      deptFit = 0.55;
    } else {
      deptFit = 0.1;
    }
  }

  const reqQualTokens = extractQualificationTokens(drive.required_qualifications);
  let progFit = 1.0;
  if (reqQualTokens.length) {
    const stuProg = normaliseProgramme(profile.programme);
    progFit = stuProg && reqQualTokens.includes(stuProg) ? 1.0 : 0.2;
  }

  const minCgpa = Number(drive.min_cgpa || 0);
  const stuCgpa = Number(profile.cgpa || 0);
  let cgpaFit = 0;
  if (minCgpa > 0) {
    if (stuCgpa >= minCgpa) {
      const headroom = Math.max(1, 10 - minCgpa);
      cgpaFit = 0.75 + 0.25 * Math.min(1, ((stuCgpa - minCgpa) / headroom) * 1.8);
    } else {
      cgpaFit = Math.max(0, 0.65 * (stuCgpa / minCgpa));
    }
  } else {
    cgpaFit = Math.min(1, 0.4 + (stuCgpa / 10) * 0.6);
  }

  const maxBack = Number(drive.max_backlogs);
  const backlogsOk = !Number.isFinite(maxBack) || maxBack >= 99 || Number(profile.backlogs_active || 0) <= maxBack;
  const tenthOk = !Number(drive.min_tenth) || Number(profile.tenth_pct || 0) >= Number(drive.min_tenth);
  const twelfthOk = !Number(drive.min_twelfth) || Number(profile.twelfth_pct || 0) >= Number(drive.min_twelfth);
  const academicChecksFit = ((backlogsOk ? 0.5 : 0) + (tenthOk ? 0.25 : 0.08) + (twelfthOk ? 0.25 : 0.08));

  const academicsScore = (0.4 * ((deptFit + progFit) / 2) + 0.4 * cgpaFit + 0.2 * academicChecksFit) * 100;

  // --- 3. Project Experience & Portfolio Depth (0..100) -------------------
  const projWords = tokeniseWords(profile.project_corpus);
  const projKeywords = extractTextKeywords(profile.project_corpus);
  const targetKeywords = new Set([
    ...reqs.required_skills.map(canonicalSkill),
    ...reqs.preferred_skills.map(canonicalSkill),
    ...reqs.domain_keywords.map(canonicalSkill)
  ].filter(Boolean));

  let projRelevance = 0;
  if (profile.project_count > 0 || profile.experience_count > 0) {
    if (targetKeywords.size) {
      let overlap = 0;
      const projCanons = new Set([
        ...projKeywords.map(canonicalSkill),
        ...[...profile.showcase_projects.flatMap(p => p.techs)].map(canonicalSkill)
      ]);
      for (const tk of targetKeywords) {
        if ([...projCanons].some(pk => skillFamilyMatch(tk, pk) >= 0.7)) {
          overlap++;
        } else if (projWords.has(tk)) {
          overlap += 0.7;
        }
      }
      projRelevance = Math.min(1, overlap / Math.max(1, Math.min(targetKeywords.size, 4)));
    } else {
      projRelevance = 0.7;
    }
  }

  const minProjects = Number(drive.min_projects || 0);
  const depthBase = minProjects > 0
    ? Math.min(1, profile.project_count / minProjects)
    : Math.min(1, (profile.project_count * 0.35) + (profile.experience_count * 0.35));
  const verifiedBonus = Math.min(0.25, profile.approved_project_count * 0.12 + (profile.coding_solved > 0 ? 0.1 : 0));
  const depthFit = Math.min(1, depthBase + verifiedBonus);

  const projectsScore = (profile.project_count === 0 && profile.experience_count === 0)
    ? Math.min(25, profile.coding_solved * 4)
    : (0.6 * Math.max(0.25, projRelevance) + 0.4 * depthFit) * 100;

  // --- 4. Certifications (0..100) -----------------------------------------
  let certificationsScore = 20;
  const certTexts = profile.certifications.map(c => c.toLowerCase());
  if (reqs.required_certifications.length) {
    let certHits = 0;
    for (const rc of reqs.required_certifications) {
      const rcLow = rc.toLowerCase();
      const words = [...tokeniseWords(rcLow)];
      const matched = certTexts.some(ct =>
        ct.includes(rcLow) || rcLow.includes(ct) ||
        (words.length && words.filter(w => ct.includes(w)).length >= Math.ceil(words.length / 2))
      );
      if (matched) certHits++;
    }
    certificationsScore = (certHits / reqs.required_certifications.length) * 100;
  } else if (profile.certifications.length) {
    const certWords = tokeniseWords(certTexts.join(' '));
    const certKeywords = extractTextKeywords(certTexts.join(' ')).map(canonicalSkill);
    const relevantCert = certKeywords.some(ck => [...targetKeywords].some(tk => skillFamilyMatch(tk, ck) >= 0.7))
      || [...reqs.domain_words].some(dw => certWords.has(dw));
    certificationsScore = relevantCert
      ? Math.min(100, 78 + profile.certifications.length * 8)
      : Math.min(72, 45 + profile.certifications.length * 10);
  }

  // --- 5. Interests & Career Alignment (0..100) ---------------------------
  let interestsScore = 30;
  const intWords = tokeniseWords(profile.interest_corpus);
  const intKeywords = extractTextKeywords(profile.interest_corpus).map(canonicalSkill);
  if (profile.interests.length || (profile.resume_headline || '').trim()) {
    let domainOverlap = 0;
    for (const dw of reqs.domain_words) {
      if (intWords.has(dw)) domainOverlap++;
    }
    const kwOverlap = intKeywords.filter(ik => [...targetKeywords].some(tk => skillFamilyMatch(tk, ik) >= 0.7)).length;
    const rawAlign = (domainOverlap * 0.22) + (kwOverlap * 0.35);
    interestsScore = Math.min(100, Math.round(45 + Math.min(1, rawAlign) * 55));
  } else if (intWords.size > 3) {
    const domainOverlap = [...reqs.domain_words].filter(dw => intWords.has(dw)).length;
    interestsScore = Math.min(75, 35 + domainOverlap * 12);
  }

  // --- Total Weighted Score -----------------------------------------------
  const rawTotal =
    (skillsScore * (weights.skills / 100)) +
    (academicsScore * (weights.academics / 100)) +
    (projectsScore * (weights.projects / 100)) +
    (certificationsScore * (weights.certifications / 100)) +
    (interestsScore * (weights.interests / 100));

  const matchScore = Number(Math.max(0, Math.min(100, rawTotal)).toFixed(1));

  // --- Transparent Reasons ------------------------------------------------
  const reasons = [];
  if (reqs.required_skills.length) {
    const reqMatchedCount = reqs.required_skills.filter(sk => matchOneSkill(sk) >= 0.8).length;
    reasons.push(`Matched ${reqMatchedCount} of ${reqs.required_skills.length} required skills${matchingSkills.length ? ` (${matchingSkills.slice(0, 4).join(', ')})` : ''}.`);
  } else {
    reasons.push(`Profile demonstrates ${profile.all_skills.length} technical skills aligned with general role expectations.`);
  }

  if (missingSkills.length) {
    reasons.push(`Skill gaps to address: ${missingSkills.slice(0, 4).join(', ')}${missingSkills.length > 4 ? ` (+${missingSkills.length - 4} more)` : ''}.`);
  }

  if (minCgpa > 0) {
    const diff = stuCgpa - minCgpa;
    reasons.push(diff >= 0
      ? `CGPA ${stuCgpa.toFixed(2)} clears the ${minCgpa.toFixed(2)} cut-off (+${diff.toFixed(2)} margin).`
      : `CGPA ${stuCgpa.toFixed(2)} is below the ${minCgpa.toFixed(2)} minimum requirement.`);
  }

  if (allowedDepts.length) {
    reasons.push(allowedDepts.includes(profile.department)
      ? `Academic stream (${profile.department}) matches eligible departments.`
      : `Department (${profile.department || 'Not set'}) is outside the target list (${allowedDepts.slice(0, 3).join(', ')}).`);
  }

  if (profile.project_count > 0) {
    reasons.push(`${profile.project_count} project${profile.project_count === 1 ? '' : 's'} on profile${profile.approved_project_count ? ` (${profile.approved_project_count} officer-verified)` : ''}.`);
  } else {
    reasons.push('No project experience added yet — adding relevant projects can boost this match.');
  }

  if (profile.certifications.length) {
    reasons.push(`Holds ${profile.certifications.length} certification${profile.certifications.length === 1 ? '' : 's'}${certificationsScore >= 75 ? ' relevant to this domain' : ''}.`);
  }

  if (!elig.eligible) {
    const failedLabels = elig.checks.filter(c => !c.ok).map(c => `${c.label} (${c.detail})`);
    reasons.unshift(`Ineligible due to mandatory criteria: ${failedLabels.join('; ')}.`);
  }

  return {
    match_score: matchScore,
    eligible: elig.eligible,
    hard_fail: elig.hardFail,
    eligibility_checks: elig.checks,
    matching_skills: matchingSkills,
    missing_skills: missingSkills,
    required_skills: reqs.required_skills,
    preferred_skills: reqs.preferred_skills,
    reasons,
    score_breakdown: {
      skills: { score: Math.round(skillsScore), weight: weights.skills },
      academics: { score: Math.round(academicsScore), weight: weights.academics },
      projects: { score: Math.round(projectsScore), weight: weights.projects },
      certifications: { score: Math.round(certificationsScore), weight: weights.certifications },
      interests: { score: Math.round(interestsScore), weight: weights.interests }
    },
    student_snapshot_hash: profile.snapshot_hash,
    drive_snapshot_hash: reqs.snapshot_hash
  };
}

/* ==========================================================================
   Persistence & Recommendation History
   ========================================================================== */
const upsertRecStmt = db.prepare(`
  INSERT INTO job_recommendations (
    student_id, drive_id, match_score, eligible, hard_fail,
    eligibility_checks_json, score_breakdown_json, matching_skills_json,
    missing_skills_json, reasons_json, student_snapshot_hash, drive_snapshot_hash,
    trigger_source, updated_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
  ON CONFLICT(student_id, drive_id) DO UPDATE SET
    match_score = excluded.match_score,
    eligible = excluded.eligible,
    hard_fail = excluded.hard_fail,
    eligibility_checks_json = excluded.eligibility_checks_json,
    score_breakdown_json = excluded.score_breakdown_json,
    matching_skills_json = excluded.matching_skills_json,
    missing_skills_json = excluded.missing_skills_json,
    reasons_json = excluded.reasons_json,
    student_snapshot_hash = excluded.student_snapshot_hash,
    drive_snapshot_hash = excluded.drive_snapshot_hash,
    trigger_source = excluded.trigger_source,
    updated_at = datetime('now')
`);

const insertHistoryStmt = db.prepare(`
  INSERT INTO recommendation_history (
    student_id, drive_id, match_score, previous_score, eligible, previous_eligible,
    matching_skills_json, missing_skills_json, reasons_json, event_type, summary
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

function persistSingleRecommendation(studentId, drive, profile, settings, eventType, summary) {
  const prev = db.prepare(
    'SELECT match_score, eligible, student_snapshot_hash, drive_snapshot_hash FROM job_recommendations WHERE student_id = ? AND drive_id = ?'
  ).get(studentId, drive.id);

  const res = scoreStudentForDrive(profile, drive, settings);
  const eligInt = res.eligible ? 1 : 0;

  upsertRecStmt.run(
    studentId,
    drive.id,
    res.match_score,
    eligInt,
    res.hard_fail ? 1 : 0,
    JSON.stringify(res.eligibility_checks),
    JSON.stringify(res.score_breakdown),
    JSON.stringify(res.matching_skills),
    JSON.stringify(res.missing_skills),
    JSON.stringify(res.reasons),
    res.student_snapshot_hash,
    res.drive_snapshot_hash,
    eventType
  );

  const changed = !prev ||
    Math.abs(Number(prev.match_score) - res.match_score) >= 0.5 ||
    Number(prev.eligible) !== eligInt ||
    prev.student_snapshot_hash !== res.student_snapshot_hash ||
    prev.drive_snapshot_hash !== res.drive_snapshot_hash;

  if (changed) {
    const delta = prev ? Number((res.match_score - Number(prev.match_score)).toFixed(1)) : null;
    const autoSummary = summary || (prev
      ? `${drive.title}: score ${prev.match_score}% → ${res.match_score}% (${delta >= 0 ? '+' : ''}${delta}%), ${res.eligible ? 'Eligible' : 'Ineligible'}`
      : `Initial match for ${drive.title} (${drive.company_name}): ${res.match_score}% (${res.eligible ? 'Eligible' : 'Ineligible'})`);

    insertHistoryStmt.run(
      studentId,
      drive.id,
      res.match_score,
      prev ? Number(prev.match_score) : null,
      eligInt,
      prev ? Number(prev.eligible) : null,
      JSON.stringify(res.matching_skills),
      JSON.stringify(res.missing_skills),
      JSON.stringify(res.reasons),
      eventType,
      autoSummary
    );
  }

  return res;
}

function getOpenDrives() {
  return db.prepare(`
    SELECT d.*, c.name AS company_name, c.website AS company_website,
           c.industry AS company_industry, c.hq AS company_hq,
           c.about AS company_about, c.verified AS company_verified
    FROM drives d
    JOIN companies c ON c.id = d.company_id
    WHERE d.status = 'open'
    ORDER BY d.created_at DESC
  `).all();
}

function refreshStudentRecommendations(studentId, eventType = 'profile_updated', summary = null) {
  const settings = getSettings();
  if (eventType !== 'manual_refresh' && !settings.auto_refresh_on_change) return 0;
  const profile = buildStudentProfile(studentId);
  if (!profile) return 0;
  const drives = getOpenDrives();
  db.transaction(() => {
    for (const d of drives) {
      persistSingleRecommendation(studentId, d, profile, settings, eventType, summary);
    }
  })();
  return drives.length;
}

function refreshDriveRecommendations(driveId, eventType = 'job_updated', summary = null) {
  const settings = getSettings();
  const drive = db.prepare(`
    SELECT d.*, c.name AS company_name, c.website AS company_website,
           c.industry AS company_industry, c.hq AS company_hq,
           c.about AS company_about, c.verified AS company_verified
    FROM drives d
    JOIN companies c ON c.id = d.company_id
    WHERE d.id = ?
  `).get(driveId);
  if (!drive) return 0;

  if (drive.status !== 'open') {
    // Keep history, remove active cache for closed/pending drives only if not open
    db.prepare('DELETE FROM job_recommendations WHERE drive_id = ?').run(driveId);
    return 0;
  }

  const profiles = buildStudentProfilesMap();
  db.transaction(() => {
    for (const [sid, profile] of profiles.entries()) {
      persistSingleRecommendation(sid, drive, profile, settings, eventType, summary);
    }
  })();
  return profiles.size;
}

function refreshAllRecommendations(eventType = 'settings_updated', summary = null) {
  const settings = getSettings();
  const drives = getOpenDrives();
  const profiles = buildStudentProfilesMap();

  db.transaction(() => {
    const openIds = drives.map(d => d.id);
    if (openIds.length) {
      db.prepare(`DELETE FROM job_recommendations WHERE drive_id NOT IN (${openIds.map(() => '?').join(',')})`).run(...openIds);
    } else {
      db.prepare('DELETE FROM job_recommendations').run();
    }
    for (const d of drives) {
      for (const [sid, profile] of profiles.entries()) {
        persistSingleRecommendation(sid, d, profile, settings, eventType, summary);
      }
    }
  })();

  return { students: profiles.size, drives: drives.length, pairs: profiles.size * drives.length };
}

function ensureRecommendationsPopulated() {
  const openCount = db.prepare("SELECT COUNT(*) c FROM drives WHERE status = 'open'").get().c;
  const studentCount = db.prepare("SELECT COUNT(*) c FROM users WHERE role = 'student' AND status = 'active'").get().c;
  if (!openCount || !studentCount) return;

  const recCount = db.prepare(`
    SELECT COUNT(*) c
    FROM job_recommendations jr
    JOIN drives d ON d.id = jr.drive_id
    WHERE d.status = 'open'
  `).get().c;

  if (recCount < openCount * studentCount) {
    refreshAllRecommendations('generated', null);
  }
}

/* ==========================================================================
   Smart Match Notifications (Requirement 9)
   ========================================================================== */
function notifyMatchingStudentsForDrive(driveId, { notifyFallbackDept = true } = {}) {
  const settings = getSettings();
  const drive = db.prepare(`
    SELECT d.*, c.name AS company_name, c.website AS company_website,
           c.industry AS company_industry, c.hq AS company_hq,
           c.about AS company_about, c.verified AS company_verified
    FROM drives d
    JOIN companies c ON c.id = d.company_id
    WHERE d.id = ?
  `).get(driveId);
  if (!drive || drive.status !== 'open') return { matchedNotified: 0, totalNotified: 0 };

  refreshDriveRecommendations(driveId, 'drive_opened', `Drive "${drive.title}" opened for applications.`);

  const rows = db.prepare(`
    SELECT jr.student_id, jr.match_score, jr.eligible, jr.matching_skills_json, jr.notified_at,
           s.department, s.placed
    FROM job_recommendations jr
    JOIN students s ON s.user_id = jr.student_id
    JOIN users u ON u.id = jr.student_id
    WHERE jr.drive_id = ? AND u.status = 'active' AND s.placed = 0
  `).all(driveId);

  const insertNotif = db.prepare(
    'INSERT INTO notifications (user_id, title, body, link, category) VALUES (?, ?, ?, ?, ?)'
  );
  const markNotified = db.prepare(
    "UPDATE job_recommendations SET notified_at = datetime('now') WHERE student_id = ? AND drive_id = ?"
  );

  const depts = csv(drive.allowed_departments);
  let matchedNotified = 0;
  let totalNotified = 0;

  db.transaction(() => {
    for (const r of rows) {
      if (r.notified_at) continue;
      const skills = parseJson(r.matching_skills_json, []);
      if (r.eligible === 1 && Number(r.match_score) >= Number(settings.notify_threshold)) {
        const skillHint = skills.length ? ` · Matched: ${skills.slice(0, 3).join(', ')}` : '';
        insertNotif.run(
          r.student_id,
          `${Math.round(r.match_score)}% Job Match: ${drive.title}`,
          `${drive.company_name} posted a matching role for your profile${skillHint}.`,
          `#/recommendations`,
          'recommendation'
        );
        markNotified.run(r.student_id, driveId);
        matchedNotified++;
        totalNotified++;
      } else if (notifyFallbackDept && (!depts.length || depts.includes(r.department))) {
        insertNotif.run(
          r.student_id,
          `${drive.company_name} is hiring`,
          `"${drive.title}" is open for applications.`,
          `#/drives/${drive.id}`,
          'placement'
        );
        markNotified.run(r.student_id, driveId);
        totalNotified++;
      }
    }
  })();

  return { matchedNotified, totalNotified };
}

/* ==========================================================================
   Personalized Skill Improvement Engine (Requirement 8)
   ========================================================================== */
function getPersonalizedSkillImprovements(profile, recommendations) {
  const skillGaps = new Map();
  const focusRecs = recommendations.filter(r => !r.hard_fail || r.match_score >= 30);

  for (const r of focusRecs) {
    const missing = r.missing_skills || [];
    for (const sk of missing) {
      const canon = canonicalSkill(sk);
      if (!canon) continue;
      if (!skillGaps.has(canon)) {
        skillGaps.set(canon, {
          skill: sk,
          canonical: canon,
          demand_count: 0,
          eligible_drives: 0,
          drives: []
        });
      }
      const entry = skillGaps.get(canon);
      entry.demand_count++;
      if (r.eligible) entry.eligible_drives++;
      if (entry.drives.length < 4) {
        entry.drives.push({ id: r.drive_id, title: r.title, company_name: r.company_name, match_score: r.match_score });
      }
    }
  }

  // Query published learning resources, learning links, and roadmaps once
  const resources = db.prepare(`
    SELECT id, title, content_type, category, skill_level, resource_format
    FROM career_resources
    WHERE status = 'published' AND is_visible = 1
    LIMIT 60
  `).all();
  const links = db.prepare(`
    SELECT id, title, category, url, resource_type
    FROM learning_links
    WHERE status = 'published' AND is_visible = 1
    LIMIT 60
  `).all();
  const roadmaps = db.prepare(`
    SELECT id, title, role_track, difficulty, estimated_weeks, departments, steps_json
    FROM career_roadmaps
    WHERE status = 'published' AND is_visible = 1
    LIMIT 100
  `).all();
  // Loaded here because roadmapMatch needs this module's skill lists.
  const { matchRoadmap } = require('./roadmapMatch');
  const suggestedRoadmaps = roadmaps
    .map(({ steps_json, departments, ...r }) => [r, matchRoadmap(profile, { ...r, departments, steps: parseJson(steps_json, []) }).score])
    .sort((a, b) => b[1] - a[1])
    .map(([r]) => r);

  const findLearningMatches = (skillLabel) => {
    const words = [...tokeniseWords(skillLabel)];
    const matches = [];
    for (const l of links) {
      const hay = `${l.title} ${l.category}`.toLowerCase();
      if (hay.includes(skillLabel.toLowerCase()) || words.some(w => hay.includes(w))) {
        matches.push({ kind: 'link', title: l.title, subtitle: l.category, href: '#/career/links' });
        break;
      }
    }
    for (const res of resources) {
      const hay = `${res.title} ${res.category} ${res.content_type}`.toLowerCase();
      if (hay.includes(skillLabel.toLowerCase()) || words.some(w => hay.includes(w))) {
        matches.push({ kind: 'resource', title: res.title, subtitle: res.category, href: '#/career/resources' });
        break;
      }
    }
    for (const rm of roadmaps) {
      const hay = `${rm.title} ${rm.role_track}`.toLowerCase();
      if (hay.includes(skillLabel.toLowerCase()) || words.some(w => hay.includes(w))) {
        matches.push({ kind: 'roadmap', title: rm.title, subtitle: `${rm.estimated_weeks} wks`, href: '#/career/roadmaps' });
        break;
      }
    }
    if (!matches.length) {
      matches.push({ kind: 'coding', title: 'Practice Coding & Assessments', subtitle: 'Build hands-on proficiency', href: '#/coding' });
    }
    return matches;
  };

  const topMissingSkills = [...skillGaps.values()]
    .sort((a, b) => b.eligible_drives - a.eligible_drives || b.demand_count - a.demand_count)
    .slice(0, 8)
    .map(g => ({
      ...g,
      estimated_boost: Math.min(25, Math.round(6 + g.demand_count * 3.5)),
      learning_suggestions: findLearningMatches(g.skill)
    }));

  // Profile & Eligibility readiness tips
  const profileActions = [];
  if (!profile.resume_path) {
    profileActions.push({
      priority: 'high',
      title: 'Upload your resume',
      detail: 'A missing resume marks you ineligible for every placement drive.',
      action_label: 'Upload Resume',
      href: '#/profile'
    });
  }
  if (!profile.interests.length) {
    profileActions.push({
      priority: 'medium',
      title: 'Add career interests to your profile',
      detail: 'Adding target roles and domains improves interest-alignment matching.',
      action_label: 'Update Profile',
      href: '#/profile'
    });
  }
  if (!profile.certifications.length) {
    profileActions.push({
      priority: 'medium',
      title: 'Add certifications',
      detail: 'Relevant certifications account for a dedicated share of your compatibility score.',
      action_label: 'Add Certifications',
      href: '#/profile'
    });
  }
  if (profile.project_count < 2) {
    profileActions.push({
      priority: 'medium',
      title: 'Showcase technical projects',
      detail: 'Submit and verify projects in the Project Showcase to strengthen practical experience scores.',
      action_label: 'Add Project',
      href: '#/projects/new'
    });
  }
  if (Number(profile.backlogs_active || 0) > 0) {
    profileActions.push({
      priority: 'high',
      title: 'Clear active backlogs',
      detail: `You currently have ${profile.backlogs_active} active backlog(s), which blocks drives requiring zero backlogs.`,
      action_label: 'View Assessments',
      href: '#/assessments'
    });
  }

  return {
    top_missing_skills: topMissingSkills,
    profile_actions: profileActions,
    recommended_roadmaps: suggestedRoadmaps.slice(0, 4)
  };
}

/* ==========================================================================
   Student Query Helpers
   ========================================================================== */
function getStudentRecommendations(studentId, filters = {}) {
  ensureRecommendationsPopulated();
  const settings = getSettings();
  const profile = buildStudentProfile(studentId);
  if (!profile) return null;

  // Ensure this specific student has rows for all open drives
  const openCount = db.prepare("SELECT COUNT(*) c FROM drives WHERE status = 'open'").get().c;
  const stuCount = db.prepare(`
    SELECT COUNT(*) c FROM job_recommendations jr
    JOIN drives d ON d.id = jr.drive_id
    WHERE jr.student_id = ? AND d.status = 'open'
  `).get(studentId).c;
  if (stuCount < openCount) {
    refreshStudentRecommendations(studentId, 'generated', null);
  }

  const rows = db.prepare(`
    SELECT jr.*,
           d.title, d.role_type, d.description, d.responsibilities, d.location,
           d.ctc_min, d.ctc_max, d.stipend, d.bond_months, d.openings,
           d.min_cgpa, d.max_backlogs, d.min_tenth, d.min_twelfth,
           d.allowed_departments, d.allowed_batches, d.rounds,
           d.apply_deadline, d.drive_date, d.status AS drive_status,
           d.required_skills, d.preferred_skills, d.required_qualifications,
           d.required_certifications, d.experience_domain, d.min_projects, d.other_eligibility,
           c.id AS company_id, c.name AS company_name, c.logo_url AS company_logo, c.website AS company_website,
           c.industry AS company_industry, c.hq AS company_hq,
           c.about AS company_about, c.verified AS company_verified,
           a.id AS application_id, a.status AS my_status
    FROM job_recommendations jr
    JOIN drives d ON d.id = jr.drive_id
    JOIN companies c ON c.id = d.company_id
    LEFT JOIN applications a ON a.drive_id = d.id AND a.student_id = jr.student_id
    WHERE jr.student_id = ? AND d.status = 'open'
    ORDER BY jr.match_score DESC, jr.eligible DESC, d.created_at DESC
  `).all(studentId);

  let items = rows.map(r => ({
    ...r,
    eligible: r.eligible === 1,
    hard_fail: r.hard_fail === 1,
    eligibility_checks: parseJson(r.eligibility_checks_json, []),
    score_breakdown: parseJson(r.score_breakdown_json, {}),
    matching_skills: parseJson(r.matching_skills_json, []),
    missing_skills: parseJson(r.missing_skills_json, []),
    reasons: parseJson(r.reasons_json, []),
    window: driveOpen({ status: r.drive_status, apply_deadline: r.apply_deadline })
  }));

  const allItemsForImprovements = items;

  if (!settings.include_ineligible && filters.include_ineligible !== 'true') {
    items = items.filter(i => i.eligible || i.my_status);
  }
  if (filters.eligible === 'true') {
    items = items.filter(i => i.eligible);
  } else if (filters.eligible === 'false') {
    items = items.filter(i => !i.eligible);
  }
  if (filters.min_score) {
    const ms = Number(filters.min_score);
    if (Number.isFinite(ms)) items = items.filter(i => i.match_score >= ms);
  }
  if (filters.q) {
    const q = String(filters.q).trim().toLowerCase();
    items = items.filter(i =>
      i.title.toLowerCase().includes(q) ||
      i.company_name.toLowerCase().includes(q) ||
      (i.location || '').toLowerCase().includes(q) ||
      i.matching_skills.some(s => s.toLowerCase().includes(q)) ||
      i.missing_skills.some(s => s.toLowerCase().includes(q))
    );
  }

  // Always maintain strict descending order of matching percentage
  items.sort((a, b) => b.match_score - a.match_score || (Number(b.eligible) - Number(a.eligible)));

  const skillImprovements = getPersonalizedSkillImprovements(profile, allItemsForImprovements);

  return {
    recommendations: items,
    skill_improvements: skillImprovements,
    settings: {
      weights: settings.normalized_weights,
      min_match_score: settings.min_match_score,
      notify_threshold: settings.notify_threshold,
      include_ineligible: !!settings.include_ineligible
    },
    summary: {
      total_open: allItemsForImprovements.length,
      eligible_count: allItemsForImprovements.filter(i => i.eligible).length,
      ineligible_count: allItemsForImprovements.filter(i => !i.eligible).length,
      strong_matches: allItemsForImprovements.filter(i => i.eligible && i.match_score >= settings.min_match_score).length,
      top_score: allItemsForImprovements.length ? allItemsForImprovements[0].match_score : 0,
      avg_score: allItemsForImprovements.length
        ? Number((allItemsForImprovements.reduce((s, i) => s + i.match_score, 0) / allItemsForImprovements.length).toFixed(1))
        : 0
    }
  };
}

module.exports = {
  getSettings,
  updateSettings,
  buildStudentProfile,
  buildStudentProfilesMap,
  extractDriveRequirements,
  scoreStudentForDrive,
  refreshStudentRecommendations,
  refreshDriveRecommendations,
  refreshAllRecommendations,
  ensureRecommendationsPopulated,
  notifyMatchingStudentsForDrive,
  getStudentRecommendations,
  canonicalSkill,
  hasWords,
  skillFamilyMatch,
  RELATED_SKILL_FAMILIES,
  RELATED_DEPT_CLUSTERS
};
