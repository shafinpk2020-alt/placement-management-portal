'use strict';
const db = require('../db');

const STOP_WORDS = new Set([
  // short words that say nothing about what the student knows
  'is', 'it', 'its', 'of', 'to', 'in', 'on', 'or', 'an', 'as', 'at', 'be', 'by', 'do', 'if', 'no', 'so', 'up', 'we', 'us',
  'my', 'me', 'he', 'am', 'has', 'had', 'did', 'does', 'our', 'you', 'one', 'two', 'any', 'all', 'way', 'may', 'too', 'yes',
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'your', 'have', 'are', 'was',
  'were', 'will', 'can', 'could', 'would', 'should', 'about', 'what', 'when', 'where',
  'which', 'how', 'why', 'who', 'not', 'but', 'use', 'used', 'using', 'such', 'like',
  'more', 'most', 'some', 'than', 'then', 'them', 'they', 'their', 'there', 'here', 'also',
  'only', 'very', 'just', 'make', 'made', 'well', 'been', 'being', 'over', 'each', 'other'
]);

const CONCEPT_SYNONYMS = {
  sql: ['sql', 'mysql', 'sqlite', 'postgres', 'postgresql', 'database', 'dbms', 'query', 'queries'],
  sqli: ['sql injection', 'sqli', 'injection', 'parameterized', 'prepared statement', 'prepared statements', 'bind'],
  cia: ['confidentiality', 'integrity', 'availability', 'encryption', 'hashing', 'redundancy', 'backup', 'rbac'],
  oop: ['encapsulation', 'abstraction', 'inheritance', 'polymorphism', 'class', 'object', 'interface'],
  async: ['event loop', 'call stack', 'microtask', 'macrotask', 'promise', 'promises', 'async', 'await', 'callback'],
  express: ['middleware', 'next', 'router', 'route', 'req', 'res', 'jwt', 'validation', 'error handling'],
  tcp: ['syn', 'ack', 'handshake', 'connection', 'reliable', 'udp', 'connectionless', 'port', 'firewall'],
  owasp: ['owasp', 'xss', 'broken access', 'idor', 'csrf', 'ssrf', 'injection', 'csp', 'misconfiguration'],
  siem: ['siem', 'soc', 'log', 'logs', 'correlation', 'alert', 'triage', 'ip', 'mfa', 'containment'],
  linux: ['chmod', 'chown', 'permission', 'permissions', 'suid', 'sgid', 'ps', 'ss', 'netstat', 'lsof', 'root'],
  star: ['situation', 'task', 'action', 'result', 'team', 'deadline', 'project', 'learned', 'resolved'],
  complexity: ['time', 'space', 'o(1)', 'o(n)', 'o(v', 'hash', 'array', 'collision', 'dfs', 'bfs', 'visited']
};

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
  const settings = db.prepare('SELECT * FROM mock_interview_settings WHERE id = 1').get() || {};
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

async function callExternalAiJson(systemPrompt, userPrompt) {
  const cfg = getAiConfig();
  if (!cfg.enabled) return null;

  try {
    if (cfg.provider === 'gemini') {
      const endpoint = cfg.apiUrl ||
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(12000),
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

    // OpenAI-compatible chat completions endpoint
    const endpoint = cfg.apiUrl || 'https://api.openai.com/v1/chat/completions';
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiKey}`
      },
      signal: AbortSignal.timeout(12000),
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

function tokenise(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9+#./()\-\s]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length >= 2 && !STOP_WORDS.has(w));
}

function expandConceptTerms(text) {
  const lower = String(text || '').toLowerCase();
  const base = tokenise(lower);
  const expanded = new Set(base);
  for (const list of Object.values(CONCEPT_SYNONYMS)) {
    if (list.some(term => lower.includes(term))) {
      for (const term of list) expanded.add(term);
    }
  }
  return expanded;
}

/** A word without its common ending, so that "learned", "learning" and "learns" count as the same word. */
function stem(word) {
  const w = word.replace(/(ations?|ments?|ings?|ied|ies|ed|es|ly|s|e|y)$/, '');
  return w.length >= 4 ? w : word;
}

function scoreExpectedPoint(answerLower, answerWords, pointText) {
  const ptTokens = tokenise(pointText);
  if (!ptTokens.length) return 0;
  const stems = new Set([...answerWords].map(stem));
  let hits = 0;
  for (const tok of ptTokens) {
    // Part-word matches only for longer words: "or" must not match "football".
    if ((tok.length >= 5 && answerLower.includes(tok)) || answerWords.has(tok) || stems.has(stem(tok))) {
      hits += 1;
      continue;
    }
    // Check synonym cluster overlap
    for (const list of Object.values(CONCEPT_SYNONYMS)) {
      if (list.includes(tok) && list.some(syn => answerLower.includes(syn))) {
        hits += 0.85;
        break;
      }
    }
  }
  // Nobody repeats a point word for word: about 60% of its key words is a full answer.
  return Math.min(1, (hits / ptTokens.length) / 0.6);
}

function clampScore(n) {
  return Math.max(0, Math.min(100, Math.round(Number(n) || 0)));
}

/* ==========================================================================
   Dynamic Question & Follow-up Generation
   ========================================================================== */
const LEVELS = ['Beginner', 'Intermediate', 'Advanced'];

/**
 * The level for the next question. It starts at the level the student chose,
 * goes one step up after two strong answers in a row, and one step down after
 * a weak or skipped answer.
 */
function nextDifficulty(chosen, historyRows) {
  const base = Math.max(0, LEVELS.indexOf(chosen));
  const scores = historyRows.map(h => (h.answer?.is_skipped ? 0 : Number(h.evaluation?.overall_score || 0)));
  const [last, before] = [scores[scores.length - 1], scores[scores.length - 2]];
  if (last === undefined) return LEVELS[base];
  if (last < 42) return LEVELS[Math.max(0, base - 1)];
  if (last >= 70 && before >= 70) return LEVELS[Math.min(LEVELS.length - 1, base + 1)];
  return LEVELS[base];
}

/**
 * Choose the next bank question: never one already asked in this interview,
 * and preferably on a chosen topic, new to this student, at the right level
 * and on a topic not yet covered. A lower penalty is a better match.
 */
function pickFallbackBankQuestion({ categoryId, difficulty, targetRole, askedBankIds, askedTopics, focusTopics, seenBankIds }) {
  const asked = new Set(askedBankIds || []);
  const seen = new Set(seenBankIds || []);
  const covered = askedTopics || new Set();
  const focus = new Set((focusTopics || []).map(t => t.toLowerCase()));
  const role = String(targetRole || '').toLowerCase();
  const all = db.prepare(`
    SELECT q.*, c.name AS category_name
    FROM interview_question_bank q
    JOIN interview_categories c ON c.id = q.category_id
    WHERE q.is_active = 1 AND c.is_active = 1
    ORDER BY q.id ASC
  `).all();

  let pool = all.filter(q => !asked.has(q.id));
  const inCategory = pool.filter(q => Number(q.category_id) === Number(categoryId));
  if (categoryId && inCategory.length) pool = inCategory;
  if (!pool.length) return null;

  const penalty = (q) => {
    const topic = q.topic.toLowerCase();
    const wanted = q.target_role.toLowerCase();
    return (focus.size && !focus.has(topic) ? 20 : 0)
      + (seen.has(q.id) ? 6 : 0)
      + Math.abs(LEVELS.indexOf(q.difficulty) - LEVELS.indexOf(difficulty)) * 4
      + (covered.has(topic) ? 3 : 0)
      + (wanted === 'any' || role.includes(wanted) || wanted.includes(role) ? 0 : 2);
  };
  const ranked = pool.map(q => [penalty(q), q]);
  const best = Math.min(...ranked.map(([p]) => p));
  const choices = ranked.filter(([p]) => p === best);
  return choices[Math.floor(Math.random() * choices.length)][1];
}

/** Bank questions this student was asked in earlier interviews. */
function previouslyAsked(studentId, interviewId) {
  return db.prepare(`
    SELECT DISTINCT q.bank_question_id AS id
    FROM interview_questions q JOIN mock_interviews mi ON mi.id = q.interview_id
    WHERE mi.student_id = ? AND mi.id != ? AND q.bank_question_id IS NOT NULL
  `).all(studentId, interviewId).map(r => r.id);
}

/** Which question category fits a company round. The role decides what a "technical" round is about. */
function mapRoundToCategory(roundName, targetRole = '') {
  const r = String(roundName || '').toLowerCase();
  if (r.includes('hr') || r.includes('behavior') || r.includes('managerial') || r.includes('culture')) {
    return 'HR Interview';
  }
  if (r.includes('cyber') || r.includes('security') || r.includes('soc') || r.includes('infosec')) {
    return 'Cybersecurity Interview';
  }
  if (r.includes('aptitude') || r.includes('logic') || r.includes('quant') || r.includes('screen') || r.includes('reasoning')) {
    return 'Aptitude Interview';
  }
  const role = String(targetRole).toLowerCase();
  if (/\b(data|analytics|statistic\w*|mis)\b/.test(role) && !/engineer|developer/.test(role)) return 'Data Analytics Interview';
  if (/\b(account\w*|financ\w*|bank\w*|audit\w*|tax|sales|marketing|business|management|commerce)\b/.test(role)) return 'Business and Finance Interview';
  return 'Technical Interview';
}

function buildCompanySkillQuestion({ drive, roundName, targetRole, difficulty, questionNumber, askedTopics }) {
  const skills = String(drive?.required_skills || drive?.preferred_skills || '')
    .split(/[,;\n|/]+/).map(s => s.trim()).filter(Boolean);
  const unusedSkill = skills.find(s => !askedTopics.has(s.toLowerCase())) || skills[0] || targetRole;
  const companyName = drive?.company_name || 'the target company';

  const catName = mapRoundToCategory(roundName);
  if (catName === 'HR Interview') {
    return {
      topic: 'Role Alignment & Behavioral Fit',
      question_text: `Considering the ${targetRole} role described by ${companyName}, why does this position align with your strengths, and how would you contribute in your first 90 days?`,
      expected_points: [
        `Clear reference to ${targetRole} responsibilities`,
        'Concrete past project or academic skill matching the role',
        'Structured 30-60-90 day onboarding mindset',
        'Enthusiasm for learning team processes and delivering value'
      ],
      interviewer_prompt: `We are now moving into the ${roundName}. Let's look at how your background fits this specific opportunity.`
    };
  }
  if (catName === 'Aptitude Interview') {
    return {
      topic: 'Analytical & Role Reasoning',
      question_text: `Suppose ${companyName}'s ${targetRole} team notices a sudden spike in error reports right after a weekly release. Walk me through your step-by-step analytical process to isolate the root cause.`,
      expected_points: [
        'Verify scope, metrics, and timeline against the recent release',
        'Isolate variables using logs, reproduction steps, or recent commits',
        'Prioritize severity and immediate mitigation vs long-term fix',
        'Clear, structured root-cause communication'
      ],
      interviewer_prompt: `In this ${roundName} question, I'd like to see how you approach structured problem-solving on the job.`
    };
  }

  // Technical or Cybersecurity JD-tailored practice question
  const skillLower = unusedSkill.toLowerCase();
  if (skillLower.includes('security') || skillLower.includes('owasp') || skillLower.includes('siem') || skillLower.includes('network')) {
    return {
      topic: unusedSkill,
      question_text: `The job description highlights ${unusedSkill} for the ${targetRole} role. Explain the core security risks you would check first in a production application and how you would mitigate them.`,
      expected_points: [
        `Accurate explanation of ${unusedSkill} concepts`,
        'Common attack vectors or misconfigurations',
        'Concrete preventive controls and monitoring',
        'Least-privilege and defense-in-depth mindset'
      ],
      interviewer_prompt: `For the ${roundName}, let's focus on ${unusedSkill}, which is listed in the portal job description.`
    };
  }

  return {
    topic: unusedSkill,
    question_text: `The job description for ${targetRole} lists ${unusedSkill} as a key skill. Explain a core concept in ${unusedSkill}, a common mistake people make with it, and how you have applied (or would apply) it in a real project.`,
    expected_points: [
      `Clear, accurate explanation of ${unusedSkill} fundamentals`,
      'Practical use case or project implementation detail',
      'Awareness of a real pitfall, edge case, or performance trade-off',
      'Best practices for maintainability or testing'
    ],
    interviewer_prompt: questionNumber === 1
      ? `Welcome to your company-specific practice interview for ${targetRole} (${companyName}). We'll base our rounds on the portal job description.`
      : `Continuing the ${roundName}, let's explore your practical depth in ${unusedSkill}.`
  };
}

/* What a good reply to an open follow-up does. These describe the style of the
   answer, not words it must contain, so the rubric scores them differently. */
const OPEN_FOLLOW_UP_POINTS = [
  'A direct answer to the follow-up question',
  'A reason for it',
  'An example or a case where it matters'
];

function buildContextualFollowUp({ previousQuestion, previousAnswer, previousEvaluation, targetRole, neutral }) {
  const ans = String(previousAnswer?.answer_text || '').trim();
  const hints = parseJson(previousQuestion.follow_up_hints_json || '[]', []);
  const missing = parseJson(previousEvaluation?.missing_points_json || '[]', []);

  // Pick a key noun/concept the student used to make the follow-up feel genuinely attentive
  const words = tokenise(ans).filter(w => w.length >= 4);
  const anchor = words.find(w => ['index', 'indexes', 'jwt', 'promise', 'promises', 'encryption', 'hashing',
    'firewall', 'sql', 'cache', 'testing', 'deadline', 'team', 'conflict', 'array', 'graph',
    'middleware', 'authentication', 'xss', 'siem', 'linux', 'probability', 'median', 'outliers', 'customer',
    'customers', 'budget', 'invoice', 'profit', 'project', 'backup'].includes(w)); // no match: say nothing specific

  if (missing.length > 0 && previousEvaluation && previousEvaluation.overall_score < 78) {
    const focusMiss = missing[0];
    return {
      topic: previousQuestion.topic,
      question_type: 'followup',
      parent_question_id: previousQuestion.id,
      interviewer_prompt: neutral ? 'Let me ask one more thing about that.' : anchor
        ? `Thanks for sharing your thoughts on ${anchor}. Before we move on, let's dig a little deeper into one aspect you touched on briefly.`
        : `Thank you for that response. Let's follow up briefly to explore one important detail.`,
      question_text: `Follow-up on ${previousQuestion.topic}: Could you elaborate specifically on "${focusMiss}" and how it applies in practice for a ${targetRole} role?`,
      expected_points: missing.slice(0, 3),
      source: 'hybrid_followup'
    };
  }

  if (hints.length > 0) {
    return {
      topic: previousQuestion.topic,
      question_type: 'followup',
      parent_question_id: previousQuestion.id,
      interviewer_prompt: neutral ? 'Let me ask one more thing about that.' : anchor
        ? `Good point mentioning ${anchor}. Let me ask a quick follow-up to test your practical reasoning.`
        : `Great — let's take that one step further with a quick follow-up.`,
      question_text: hints[0],
      expected_points: [...OPEN_FOLLOW_UP_POINTS],
      source: 'hybrid_followup'
    };
  }

  return null;
}

/** How the interviewer moves on. Without a score (feedback at the end) it gives nothing away. */
function nextLine(picked, score, qNum) {
  const topic = picked?.topic || 'another area';
  if (score >= 70) return `That was a strong answer. Let's move to ${topic}.`;
  if (score !== null && score !== undefined && score < 42) return `Thank you. That one was hard, so let's try something different: ${topic}.`;
  return [`Thank you. Next, ${topic}.`, `All right, let's talk about ${topic}.`, `Noted. Now a question on ${topic}.`][qNum % 3];
}

async function generateNextQuestion({ interview, student, historyRows, drive, settings }) {
  const qNum = historyRows.length + 1;
  const rounds = parseJson(interview.rounds_json, ['Main Round']);
  const totalPlanned = Number(interview.total_questions_planned || 6);
  const roundIdx = Math.min(
    rounds.length - 1,
    Math.floor(((qNum - 1) / Math.max(1, totalPlanned)) * rounds.length)
  );
  const currentRound = rounds[roundIdx] || interview.category_name;

  const lastTurn = historyRows[historyRows.length - 1] || null;
  const followupsAskedSoFar = historyRows.filter(h => h.question.question_type === 'followup').length;
  const maxFollowups = Number(settings?.max_followups_per_topic ?? 1);

  const shouldConsiderFollowUp = Boolean(
    lastTurn &&
    lastTurn.question.question_type === 'primary' &&
    lastTurn.answer &&
    !lastTurn.answer.is_skipped &&
    followupsAskedSoFar < Math.max(1, maxFollowups * 2) &&
    qNum <= totalPlanned &&
    (qNum % 2 === 0 || (lastTurn.evaluation && lastTurn.evaluation.overall_score < 75))
  );

  // 1. Attempt external AI API if enabled & configured
  const cfg = getAiConfig();
  if (cfg.enabled) {
    const priorSummary = historyRows.slice(-3).map(h => ({
      number: h.question.question_number,
      topic: h.question.topic,
      type: h.question.question_type,
      question: h.question.question_text,
      answer: h.answer?.is_skipped ? '[SKIPPED]' : (h.answer?.answer_text || ''),
      score: h.evaluation?.overall_score ?? null
    }));

    const jdContext = drive ? {
      company_name: drive.company_name,
      role_title: drive.title,
      description: (drive.description || '').slice(0, 700),
      responsibilities: (drive.responsibilities || '').slice(0, 500),
      required_skills: drive.required_skills || '',
      preferred_skills: drive.preferred_skills || '',
      current_round: currentRound
    } : null;

    const sysPrompt = `You are a professional, supportive campus placement interviewer conducting Question ${qNum} of ${totalPlanned}.
Return ONLY valid JSON with keys:
- "interviewer_prompt": brief conversational greeting or natural transition acknowledging the previous answer (1-2 sentences)
- "question_text": one clear, realistic interview question
- "topic": short topic label (2-4 words)
- "question_type": "primary" or "followup"
- "expected_points": array of 3-4 concise key points a strong candidate covers
Rules:
- Ask ONE question only.${interview.feedback_mode === 'end' ? '\n- Stay neutral: do not say whether earlier answers were good or bad.' : ''}
- Preferred topics, if any: ${JSON.stringify(parseJson(interview.focus_topics_json, []))}. Difficulty for this question: "${nextDifficulty(interview.difficulty, historyRows)}".
- Match target role "${interview.target_role}", category "${interview.category_name}", difficulty "${interview.difficulty}".
- If previous answer exists and shouldConsiderFollowUp=${shouldConsiderFollowUp}, ask a relevant follow-up probing their previous answer; otherwise move to a new subtopic.
- Never claim leaked or real proprietary company questions; base company-specific questions strictly on the provided job description.`;

    const userPrompt = JSON.stringify({
      student_department: student?.department || 'General',
      student_skills: student?.skills || '',
      target_role: interview.target_role,
      category: interview.category_name,
      difficulty: interview.difficulty,
      mode: interview.mode,
      current_round: currentRound,
      jd_context: jdContext,
      previous_turns: priorSummary
    });

    const aiRes = await callExternalAiJson(sysPrompt, userPrompt);
    if (aiRes && aiRes.question_text) {
      return {
        bank_question_id: null,
        question_number: qNum,
        round_name: currentRound,
        topic: String(aiRes.topic || currentRound).slice(0, 80),
        question_type: aiRes.question_type === 'followup' && lastTurn ? 'followup' : 'primary',
        parent_question_id: aiRes.question_type === 'followup' && lastTurn ? lastTurn.question.id : null,
        interviewer_prompt: String(aiRes.interviewer_prompt || `Let's move to Question ${qNum}.`),
        question_text: String(aiRes.question_text),
        expected_points: Array.isArray(aiRes.expected_points) ? aiRes.expected_points.slice(0, 5).map(String) : [],
        source: 'ai'
      };
    }
  }

  // 2. Intelligent Hybrid Local Interviewer + Fallback Question Bank
  if (shouldConsiderFollowUp && lastTurn?.question) {
    // Look up hints from bank if available
    let bankRow = null;
    if (lastTurn.question.bank_question_id) {
      bankRow = db.prepare('SELECT follow_up_hints_json FROM interview_question_bank WHERE id = ?')
        .get(lastTurn.question.bank_question_id);
    }
    const follow = buildContextualFollowUp({
      previousQuestion: {
        ...lastTurn.question,
        follow_up_hints_json: bankRow?.follow_up_hints_json || '[]'
      },
      previousAnswer: lastTurn.answer,
      previousEvaluation: lastTurn.evaluation,
      targetRole: interview.target_role,
      neutral: interview.feedback_mode === 'end'
    });
    if (follow) {
      return {
        bank_question_id: null,
        question_number: qNum,
        round_name: currentRound,
        ...follow
      };
    }
  }

  const askedBankIds = historyRows.map(h => h.question.bank_question_id).filter(Boolean);
  const level = nextDifficulty(interview.difficulty, historyRows);
  const askedTopics = new Set(historyRows.map(h => String(h.question.topic || '').toLowerCase()));

  if (interview.mode === 'company' && drive && (qNum === 1 || qNum % 2 === 1)) {
    const jdQ = buildCompanySkillQuestion({
      drive,
      roundName: currentRound,
      targetRole: interview.target_role,
      difficulty: interview.difficulty,
      questionNumber: qNum,
      askedTopics
    });
    return {
      bank_question_id: null,
      question_number: qNum,
      round_name: currentRound,
      topic: jdQ.topic,
      question_type: 'primary',
      parent_question_id: null,
      interviewer_prompt: jdQ.interviewer_prompt,
      question_text: jdQ.question_text,
      expected_points: jdQ.expected_points,
      source: 'jd_tailored'
    };
  }

  // Resolve category for bank lookup
  let targetCatId = interview.category_id;
  if (interview.mode === 'company') {
    const mappedName = mapRoundToCategory(currentRound, interview.target_role);
    const catRow = db.prepare('SELECT id FROM interview_categories WHERE name = ?').get(mappedName);
    if (catRow) targetCatId = catRow.id;
  }

  const picked = pickFallbackBankQuestion({
    categoryId: targetCatId,
    difficulty: level,
    targetRole: interview.target_role,
    askedBankIds,
    askedTopics,
    focusTopics: parseJson(interview.focus_topics_json, []),
    seenBankIds: previouslyAsked(interview.student_id, interview.id)
  });

  const firstName = (student?.name || 'Candidate').split(' ')[0];
  const intro = qNum === 1
    ? `Hello ${firstName}! Welcome to your ${interview.category_name} mock session for the ${interview.target_role} role. Take your time and answer clearly.`
    : lastTurn?.answer?.is_skipped
      ? `No problem—let's move on to Question ${qNum} on ${picked?.topic || 'our next topic'}.`
      : nextLine(picked, interview.feedback_mode === 'end' ? null : lastTurn?.evaluation?.overall_score, qNum);

  if (!picked) {
    return {
      bank_question_id: null,
      question_number: qNum,
      round_name: currentRound,
      topic: interview.category_name,
      question_type: 'primary',
      parent_question_id: null,
      interviewer_prompt: intro,
      question_text: `Describe a challenging problem you solved relevant to ${interview.target_role}, how you approached it, and what outcome you achieved.`,
      expected_points: ['Clear context', 'Structured problem breakdown', 'Concrete solution steps', 'Outcome or lesson learned'],
      source: 'fallback_bank'
    };
  }

  return {
    bank_question_id: picked.id,
    question_number: qNum,
    round_name: currentRound,
    topic: picked.topic,
    question_type: 'primary',
    parent_question_id: null,
    interviewer_prompt: intro,
    question_text: picked.question_text,
    expected_points: parseJson(picked.expected_points_json, []),
    source: 'fallback_bank'
  };
}

/* ==========================================================================
   AI Answer Evaluation (5 Criteria + Fairness toward Grammar/Accents)
   ========================================================================== */
async function evaluateAnswer({ interview, question, answerText, answerMode, isSkipped }) {
  if (isSkipped) {
    return {
      overall_score: 0,
      relevance_score: 0,
      technical_score: 0,
      explanation_score: 0,
      communication_score: 0,
      problem_solving_score: 0,
      verdict: 'skipped',
      positive_feedback: 'Question was skipped.',
      mistakes: [],
      missing_points: parseJson(question.expected_points_json, []),
      improvements: ['Review this topic before your next attempt so you are comfortable tackling similar questions.'],
      stronger_answer: getSampleAnswerForQuestion(question),
      evaluator_source: 'system_skip'
    };
  }

  const expectedPoints = parseJson(question.expected_points_json, []);
  const cfg = getAiConfig();

  if (cfg.enabled) {
    const sysPrompt = `You are a fair, constructive technical & placement interviewer evaluating a student's practice answer.
IMPORTANT FAIRNESS RULE: Do NOT unfairly penalize minor grammar mistakes, spelling typos, or speech-to-text accent transcription artifacts when evaluating technical knowledge, relevance, or problem-solving.
Return ONLY valid JSON with exact keys:
- "overall_score": number 0..100
- "relevance_score": number 0..100
- "technical_score": number 0..100
- "explanation_score": number 0..100
- "communication_score": number 0..100
- "problem_solving_score": number 0..100
- "verdict": "correct" | "partially_correct" | "needs_improvement"
- "positive_feedback": 1-2 encouraging sentences noting what was right
- "mistakes": array of strings (factual/conceptual mistakes, empty array if none)
- "missing_points": array of strings (important expected concepts omitted)
- "improvements": array of 2-3 actionable suggestions
- "stronger_answer": concise model answer (3-5 sentences)`;

    const userPrompt = JSON.stringify({
      target_role: interview.target_role,
      category: interview.category_name,
      difficulty: interview.difficulty,
      topic: question.topic,
      question: question.question_text,
      expected_points: expectedPoints,
      answer_mode: answerMode,
      student_answer: answerText
    });

    const aiEval = await callExternalAiJson(sysPrompt, userPrompt);
    if (aiEval && typeof aiEval.overall_score === 'number') {
      const overall = clampScore(aiEval.overall_score);
      const verdict = ['correct', 'partially_correct', 'needs_improvement'].includes(aiEval.verdict)
        ? aiEval.verdict
        : (overall >= 70 ? 'correct' : overall >= 42 ? 'partially_correct' : 'needs_improvement');

      return {
        overall_score: overall,
        relevance_score: clampScore(aiEval.relevance_score ?? overall),
        technical_score: clampScore(aiEval.technical_score ?? overall),
        explanation_score: clampScore(aiEval.explanation_score ?? overall),
        communication_score: clampScore(aiEval.communication_score ?? overall),
        problem_solving_score: clampScore(aiEval.problem_solving_score ?? overall),
        verdict,
        positive_feedback: String(aiEval.positive_feedback || 'Good attempt addressing the question.'),
        mistakes: Array.isArray(aiEval.mistakes) ? aiEval.mistakes.map(String).slice(0, 5) : [],
        missing_points: Array.isArray(aiEval.missing_points) ? aiEval.missing_points.map(String).slice(0, 6) : [],
        improvements: Array.isArray(aiEval.improvements) ? aiEval.improvements.map(String).slice(0, 5) : [],
        stronger_answer: String(aiEval.stronger_answer || getSampleAnswerForQuestion(question)),
        evaluator_source: 'ai'
      };
    }
  }

  // Deterministic Rubric Evaluator (offline / fallback)
  return evaluateWithRubric({ interview, question, expectedPoints, answerText, answerMode });
}

function getSampleAnswerForQuestion(question) {
  if (question.bank_question_id) {
    const row = db.prepare('SELECT sample_answer FROM interview_question_bank WHERE id = ?').get(question.bank_question_id);
    if (row?.sample_answer) return row.sample_answer;
  }
  const pts = parseJson(question.expected_points_json, []);
  if (pts.length) {
    return `A strong response clearly defines ${question.topic}, covers key points (${pts.slice(0, 3).join('; ')}), and illustrates them with a concrete example or trade-off.`;
  }
  return `A strong response directly answers the question on ${question.topic} using structured reasoning, concrete examples, and clear real-world impact.`;
}

/** Questions that ask for something the student has done. The answer is a story, so its shape matters most. */
function isStoryQuestion(question) {
  return /\b(tell me about a time|describe a time|describe a challenging)\b/i.test(question.question_text || '');
}

/** The four parts of a well-told example (the STAR method), each with whether it was found. */
function storyParts(lower) {
  const has = (re) => re.test(lower);
  return [
    ['Situation', has(/\b(when|during|while|before|last year|semester|in my|in our|our team|project|internship|college)\b/)],
    ['Task', has(/\b(had to|needed|deadline|goal|responsible|my role|problem|was asked|supposed to|wrong|lost|late|conflict|disagree\w*)\b/)],
    ['Action', has(/\b(i|we) (then |also |first |quickly |immediately )?(\w+ed|made|built|took|spoke|led|wrote|split|found|chose|began|told|went|gave|kept|set|did|ran)\b/)],
    ['Result', has(/\b(result|finally|in the end|outcome|achieved|finished|completed|delivered|scored|improved|on time|learn(ed|t)|since then|both|succe\w+)\b/)]
  ];
}

/** Questions about the student (background, strengths, goals). Good answers share a shape, not words. */
function personalScore(question, lower) {
  if (!/\b(about yourself|your (greatest )?strengths|see your career|why should we hire)\b/i.test(question.question_text || '')) return 0;
  const has = (re) => re.test(lower);
  return [
    has(/\b(student|graduate|degree|bca|bsc|b\.sc|b\.com|bba|studying|studied|final[- ]year|computer science|commerce|skills?|strengths?)\b/),
    has(/\b(project|internship|built|developed|organised|organized|led|course|certificate|practi[cs]\w+|experience)\b/),
    has(/\b(role|position|company|goal|years?|career|contribute|become|motivated|excited|weakness)\b/),
    has(/\b(learn\w*|improv\w*|grow\w*|responsib\w*|better|enjoy\w*|interest\w*|worked on|working on|ownership)\b/)
  ].filter(Boolean).length / 4;
}

function evaluateWithRubric({ interview, question, expectedPoints, answerText, answerMode }) {
  const clean = String(answerText || '').trim();
  const lower = clean.toLowerCase();
  const words = clean.split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  const answerTerms = expandConceptTerms(clean);

  // 1. Expected point coverage
  const covered = [];
  const missing = [];
  let pointScoreSum = 0;

  for (const pt of expectedPoints) {
    const ratio = scoreExpectedPoint(lower, answerTerms, pt);
    pointScoreSum += ratio;
    if (ratio >= 0.5) covered.push(pt);
    else missing.push(pt);
  }

  let coverageRatio = expectedPoints.length ? (pointScoreSum / expectedPoints.length) : Math.min(1, wordCount / 40);

  // 2. Relevance to question & topic
  const qTokens = tokenise(`${question.topic} ${question.question_text} ${interview.target_role}`);
  let qOverlap = 0;
  for (const qt of qTokens) {
    if (answerTerms.has(qt) || (qt.length >= 5 && lower.includes(qt))) qOverlap++;
  }
  let topicRatio = qTokens.length ? Math.min(1, qOverlap / Math.max(3, Math.min(qTokens.length, 6))) : 0.6;

  // 3. Depth & Explanation signals (examples, reasoning connectors, structure)
  const story = isStoryQuestion(question);
  const toldParts = story ? storyParts(lower).filter(([, ok]) => ok).length / 4 : 0;
  const hasExample = toldParts >= 0.75 || /\bin (my|our) ([\w-]+ ){0,2}(project|college|internship|course|team)\b/i.test(clean) || /\b(for example|for instance|e\.g\.|like when|in my project|during|such as|suppose|consider)\b/i.test(clean);
  const hasReasoning = /\b(because|therefore|since|so that|which means|trade-off|whereas|however|step|first|second|finally|prevent|mitigate)\b/i.test(clean);
  const hasNumbersOrComplexity = /\b(o\(|%|days|hours|minutes|port|443|22|1nf|2nf|3nf|\d+)\b/i.test(clean);

  // An open follow-up has no key words to look for: judge the direct answer, the reason and the example.
  if (expectedPoints.length && expectedPoints.every((p, i) => p === OPEN_FOLLOW_UP_POINTS[i])) {
    const met = [topicRatio >= 0.3 && wordCount >= 8, hasReasoning, hasExample];
    coverageRatio = met.filter(Boolean).length / 3;
    covered.length = 0;
    missing.length = 0;
    expectedPoints.forEach((p, i) => (met[i] ? covered : missing).push(p));
  }

  // A story is judged mainly on its four parts, because no two students have the same story.
  if (story && wordCount >= 25) {
    // Two parts can turn up by chance in any text, so credit starts after that.
    const told = Math.max(0, (toldParts - 0.5) * 2);
    coverageRatio = Math.max(coverageRatio, coverageRatio * 0.3 + told * 0.7);
    topicRatio = Math.max(topicRatio, told * 0.8);
  }

  const personal = wordCount >= 25 ? Math.max(0, (personalScore(question, lower) - 0.5) * 2) : 0;
  if (personal) {
    coverageRatio = Math.max(coverageRatio, coverageRatio * 0.3 + personal * 0.7);
    topicRatio = Math.max(topicRatio, personal * 0.8);
  }

  const lengthScore = wordCount >= 55 ? 100 : wordCount >= 30 ? 84 : wordCount >= 15 ? 65 : wordCount >= 7 ? 42 : 20;

  const relevanceScore = clampScore(30 + topicRatio * 38 + coverageRatio * 32);
  const technicalScore = clampScore(20 + coverageRatio * 62 + (hasNumbersOrComplexity ? 10 : 0) + (wordCount >= 20 ? 8 : 0));
  const explanationScore = clampScore(22 + coverageRatio * 36 + (hasExample ? 18 : 0) + (hasReasoning ? 14 : 0) + (lengthScore * 0.1));

  // Fairness rule: voice transcripts naturally lack punctuation & may have minor recognition slips;
  // evaluate communication on clarity, structure, and flow rather than punctuation/grammar perfection.
  const sentences = clean.split(/[.!?\n]+/).filter(s => s.trim().length > 3).length;
  const structureBonus = answerMode === 'voice'
    ? (wordCount >= 18 ? 18 : 10)
    : (sentences >= 2 || hasReasoning ? 16 : 8);
  const communicationScore = clampScore(35 + (lengthScore * 0.42) + structureBonus + (hasExample ? 8 : 0));
  const problemSolvingScore = clampScore(24 + coverageRatio * 42 + (hasReasoning ? 18 : 0) + (hasExample ? 10 : 0) + (hasNumbersOrComplexity ? 8 : 0));

  let overallScore = clampScore(
    relevanceScore * 0.22 +
    technicalScore * 0.30 +
    explanationScore * 0.18 +
    communicationScore * 0.15 +
    problemSolvingScore * 0.15
  );

  // Guard against ultra-short / non-answers like "idk", "test", "yes"
  const lowEffort = wordCount < 5 || /\b(i don't know|dont know|no idea|not sure|skip|na|n\/a)\b/i.test(lower);
  if (lowEffort && wordCount < 12) {
    overallScore = Math.min(overallScore, 24);
  }

  // Fluent, but on none of the expected points: it did not answer the question.
  if (expectedPoints.length && !covered.length && !story && !personal) {
    overallScore = Math.min(overallScore, 35);
  }

  const verdict = overallScore >= 70 ? 'correct' : overallScore >= 42 ? 'partially_correct' : 'needs_improvement';

  const mistakes = [];
  if (lowEffort) {
    mistakes.push('The answer is too brief or uncertain to demonstrate understanding of the core concept.');
  } else {
    if (wordCount < 15) {
      mistakes.push('Response is very brief — interviewers expect supporting reasoning or a concrete example.');
    }
    if (topicRatio < 0.25) {
      mistakes.push(`Parts of the answer do not directly address "${question.topic}". Focus directly on what the question asks.`);
    }
    if (question.topic.toLowerCase().includes('sql injection') && /client[- ]side|only escape/i.test(lower) && !/parameter|prepared/i.test(lower)) {
      mistakes.push('Relying only on client-side checks or ad-hoc escaping is unsafe; parameterized queries (prepared statements) are essential.');
    }
  }

  const positiveParts = [];
  if (covered.length > 0) {
    positiveParts.push(`You covered key expectations well (${covered.slice(0, 2).join('; ')}).`);
  } else if (topicRatio >= 0.4 && wordCount >= 12) {
    positiveParts.push(`Your response stayed relevant to ${question.topic}.`);
  }
  if (hasExample) positiveParts.push('Including a concrete example helped make your explanation practical.');
  if (hasReasoning) positiveParts.push('Good use of cause-and-effect reasoning to explain how and why.');
  if (!positiveParts.length) {
    positiveParts.push('Good effort attempting the question; building out the key technical or situational steps will raise your score quickly.');
  }

  const improvements = [];
  if (missing.length > 0) {
    improvements.push(`Explicitly address: ${missing.slice(0, 2).join(' and ')}.`);
  }
  if (!hasExample) {
    improvements.push('Support your explanation with a brief project scenario, code pattern, or real-world example.');
  }
  if (interview.category_name.toLowerCase().includes('hr') && !/\b(result|outcome|learned|achieved|delivered)\b/i.test(lower)) {
    improvements.push('Close HR/situational answers with the measurable Result and what you learned (STAR method).');
  }
  if (!improvements.length) {
    improvements.push('Mention edge cases or scalability/security trade-offs to turn a solid answer into a standout Advanced response.');
  }

  return {
    overall_score: overallScore,
    relevance_score: relevanceScore,
    technical_score: technicalScore,
    explanation_score: explanationScore,
    communication_score: communicationScore,
    problem_solving_score: problemSolvingScore,
    verdict,
    positive_feedback: positiveParts.join(' '),
    mistakes,
    missing_points: missing.slice(0, 5),
    improvements: improvements.slice(0, 4),
    stronger_answer: getSampleAnswerForQuestion(question),
    evaluator_source: 'rubric_fallback'
  };
}

/* ==========================================================================
   Delivery: how the answer was given, apart from what it said
   ========================================================================== */
const FILLERS = ['um', 'uh', 'umm', 'erm', 'you know', 'i mean', 'sort of', 'kind of', 'basically', 'actually', 'literally'];

/** Facts about one answer that the student can act on. Not part of the score. */
function analyseDelivery({ question, answer }) {
  const text = String(answer.answer_text || '').trim();
  const lower = text.toLowerCase();
  const words = text ? text.split(/\s+/).length : 0;
  const spoken = answer.answer_mode === 'voice';
  const seconds = Number(answer.speaking_seconds || 0);
  // Below five seconds a pace would be a guess.
  const pace = spoken && seconds >= 5 ? Math.round(words / (seconds / 60)) : null;
  const fillers = FILLERS
    .map(f => ({ word: f, count: (lower.match(new RegExp(`\\b${f}\\b`, 'g')) || []).length }))
    .filter(f => f.count)
    .sort((a, b) => b.count - a.count);
  const fillerTotal = fillers.reduce((n, f) => n + f.count, 0);

  const has = (re) => re.test(lower);
  const story = isStoryQuestion(question);
  const parts = story
    ? storyParts(lower)
    : [
      ['Reason', has(/\b(because|therefore|since|so that|which means|as a result|that is why|due to)\b/)],
      ['Example', has(/\b(for example|for instance|such as|in my project|in our project|suppose|imagine|e\.g)/)]
    ];

  const tips = [];
  if (words < 25) tips.push('Say a little more: aim for 60 to 150 words, or about a minute.');
  else if (words > 230) tips.push('Make it shorter: keep to the main points in under two minutes.');
  if (pace !== null && pace > 165) tips.push(`You spoke fast (${pace} words a minute). 110 to 160 is easier to follow.`);
  if (pace !== null && pace < 90) tips.push(`You spoke slowly (${pace} words a minute). Planning the first sentence before you start can help.`);
  if (fillerTotal >= 3) tips.push(`You used filler words ${fillerTotal} times, mostly "${fillers[0].word}". Try a short pause instead.`);
  const absent = parts.filter(([, ok]) => !ok).map(([p]) => p.toLowerCase());
  if (absent.length) {
    tips.push(story
      ? `Your story could show the ${absent.join(' and the ')}.`
      : `Try adding ${absent.map(p => (p === 'example' ? 'an example' : `a ${p}`)).join(' and ')}.`);
  }

  return { words, pace, filler_total: fillerTotal, fillers: fillers.slice(0, 3), story, parts: parts.map(([name, found]) => ({ name, found })), tips };
}

/* ==========================================================================
   Final Report & Personalized Roadmap Generator (Connected to Portal Modules)
   ========================================================================== */
function buildPortalRoadmapLinks(weakTopics, categoryName, targetRole) {
  const keywords = [...new Set([
    ...weakTopics.map(t => t.toLowerCase()),
    categoryName.toLowerCase(),
    targetRole.toLowerCase()
  ].filter(Boolean))];

  const roadmaps = db.prepare(`
    SELECT id, title, slug, role_track, difficulty, estimated_weeks
    FROM career_roadmaps
    WHERE status = 'published' AND is_visible = 1
    ORDER BY id ASC
  `).all();

  const resources = db.prepare(`
    SELECT id, title, content_type, category, skill_level, resource_format, external_url
    FROM career_resources
    WHERE status = 'published' AND is_visible = 1
    ORDER BY is_recommended DESC, id DESC
  `).all();

  const links = db.prepare(`
    SELECT id, title, category, url, skill_level, resource_type
    FROM learning_links
    WHERE status = 'published' AND is_visible = 1
    ORDER BY is_recommended DESC, id DESC
  `).all();

  const codingQs = db.prepare(`
    SELECT id, title, difficulty, tags
    FROM coding_questions
    WHERE status = 'published' AND is_active = 1
    ORDER BY id ASC LIMIT 20
  `).all();

  const assessments = db.prepare(`
    SELECT a.id, a.title, c.name AS category
    FROM assessments a
    JOIN assessment_categories c ON c.id = a.category_id
    WHERE a.status = 'published' AND a.is_available = 1
    ORDER BY a.id DESC LIMIT 15
  `).all();

  const matchesText = (txt) => {
    const low = String(txt || '').toLowerCase();
    return keywords.some(k => k.split(/\s+/).some(w => w.length >= 3 && low.includes(w)));
  };

  const matchedRoadmaps = roadmaps.filter(r => matchesText(`${r.title} ${r.role_track}`)).slice(0, 3);
  const matchedResources = resources.filter(r => matchesText(`${r.title} ${r.category} ${r.content_type}`)).slice(0, 4);
  const matchedLinks = links.filter(l => matchesText(`${l.title} ${l.category}`)).slice(0, 4);
  const matchedCoding = codingQs.filter(q => matchesText(`${q.title} ${q.tags}`)).slice(0, 3);
  const matchedAssessments = assessments.filter(a => matchesText(`${a.title} ${a.category}`)).slice(0, 3);

  const items = [];
  for (const r of (matchedRoadmaps.length ? matchedRoadmaps : roadmaps.slice(0, 2))) {
    items.push({ kind: 'roadmap', id: r.id, title: r.title, subtitle: `${r.role_track} · ${r.estimated_weeks} weeks`, href: '#/career/roadmaps' });
  }
  for (const r of (matchedResources.length ? matchedResources : resources.slice(0, 2))) {
    items.push({ kind: 'resource', id: r.id, title: r.title, subtitle: `${r.category} · ${r.resource_format}`, href: '#/career/resources' });
  }
  for (const l of (matchedLinks.length ? matchedLinks : links.slice(0, 2))) {
    items.push({ kind: 'link', id: l.id, title: l.title, subtitle: `${l.category} · ${l.resource_type}`, href: '#/career/links', external_url: l.url });
  }
  for (const c of (matchedCoding.length ? matchedCoding : codingQs.slice(0, 2))) {
    items.push({ kind: 'coding', id: c.id, title: c.title, subtitle: `Coding Practice · ${c.difficulty}`, href: `#/coding/problems/${c.id}` });
  }
  for (const a of (matchedAssessments.length ? matchedAssessments : assessments.slice(0, 2))) {
    items.push({ kind: 'assessment', id: a.id, title: a.title, subtitle: `Online Assessment · ${a.category}`, href: `#/assessments/${a.id}` });
  }
  items.push({ kind: 'guides', title: 'Interview Preparation Guides & STAR Samples', subtitle: 'HR, Technical & Common Mistakes', href: '#/career/interviews' });

  return items;
}

function buildLearningRecommendations({ weakTopics, categoryName, techScore, commScore, psScore }) {
  const recs = {
    technical_topics: [],
    programming_practice: [],
    cybersecurity_activities: [],
    communication_exercises: [],
    hr_preparation: [],
    certifications: []
  };

  for (const topic of weakTopics) {
    recs.technical_topics.push(`Revise fundamentals and key trade-offs in "${topic}" and write a 1-page summary with real examples.`);
  }
  if (!recs.technical_topics.length) {
    recs.technical_topics.push(`Deepen advanced system design and real-world edge cases within ${categoryName}.`);
  }

  if (/business|finance/i.test(categoryName)) {
    recs.programming_practice.push('Practise SUMIFS, lookups and pivot tables on a small sales sheet, and explain each step aloud.');
    recs.programming_practice.push('Read one company\'s yearly results and explain its profit, costs and cash in five sentences.');
  } else if (categoryName.toLowerCase().includes('technical') || techScore < 72 || psScore < 72) {
    recs.programming_practice.push('Solve 3–5 Easy/Medium problems in the Coding Challenges module focusing on Arrays, Hash Maps, and SQL joins.');
    recs.programming_practice.push('Build and explain one REST endpoint with input validation and parameterized SQL queries in your portfolio.');
  } else {
    recs.programming_practice.push('Keep sharpening timed problem-solving in the Coding Challenges & Competitions workspace.');
  }

  if (categoryName.toLowerCase().includes('cyber') || weakTopics.some(t => /sql injection|owasp|\bcia\b|network|linux|siem|\bsoc\b|hack/i.test(t))) {
    recs.cybersecurity_activities.push('Practice inspecting HTTP requests/responses and testing SQLi/XSS defenses in safe local labs.');
    recs.cybersecurity_activities.push('Review the OWASP Top 10 checklist and practice Linux socket/process auditing commands (ss, lsof, journalctl).');
    recs.certifications.push('ISC2 Certified in Cybersecurity (CC) or CompTIA Security+');
  }

  if (commScore < 75) {
    recs.communication_exercises.push('Practice answering 2 questions aloud daily using Voice Mode, structuring each response as: Definition → How it works → Example.');
    recs.communication_exercises.push('Keep answers concise (45–90 seconds) and highlight key terms upfront.');
  } else {
    recs.communication_exercises.push('Maintain your clear pacing and add quantitative outcomes when describing project impact.');
  }

  recs.hr_preparation.push('Prepare 3 STAR-method stories covering Teamwork/Conflict, Ownership/Leadership, and Handling Tight Deadlines.');
  recs.hr_preparation.push('Review the HR & Behavioral samples in Career Guidance → Interview Prep.');

  if (categoryName.toLowerCase().includes('technical')) {
    recs.certifications.push('freeCodeCamp JavaScript Algorithms / Back End Development and APIs', 'SQL & Relational Databases Certification');
  } else if (categoryName.toLowerCase().includes('aptitude')) {
    recs.certifications.push('Timed Quantitative & Logical Assessment Drills in Online Assessments');
  } else if (!recs.certifications.length) {
    recs.certifications.push('Business Communication & Interview Readiness Track');
  }

  return recs;
}

function finalizeInterviewReport(interviewId, finalStatus = 'completed') {
  const interview = db.prepare(`
    SELECT mi.*, c.name AS company_name, d.title AS drive_title, d.required_skills, d.preferred_skills
    FROM mock_interviews mi
    LEFT JOIN companies c ON c.id = mi.company_id
    LEFT JOIN drives d ON d.id = mi.drive_id
    WHERE mi.id = ?
  `).get(interviewId);
  if (!interview) return null;

  // Return existing report if already generated
  const existingReport = db.prepare('SELECT * FROM interview_reports WHERE interview_id = ?').get(interviewId);
  if (existingReport && interview.status !== 'in_progress') {
    return existingReport;
  }

  const questions = db.prepare('SELECT * FROM interview_questions WHERE interview_id = ? ORDER BY question_number ASC').all(interviewId);
  const answers = db.prepare('SELECT * FROM interview_answers WHERE interview_id = ?').all(interviewId);
  const evaluations = db.prepare('SELECT * FROM interview_evaluations WHERE interview_id = ?').all(interviewId);

  const ansByQ = new Map(answers.map(a => [a.question_id, a]));
  const evalByQ = new Map(evaluations.map(e => [e.question_id, e]));

  let answeredCount = 0;
  let skippedCount = 0;
  let correctCount = 0;
  let partialCount = 0;
  let needsImpCount = 0;

  let totalScoreSum = 0;
  let techSum = 0;
  let commSum = 0;
  let psSum = 0;

  const topicMap = new Map();
  const roundMap = new Map();
  const strengthsSet = new Set();
  const weaknessesSet = new Set();
  const weakTopicsSet = new Set();

  for (const q of questions) {
    const a = ansByQ.get(q.id);
    const ev = evalByQ.get(q.id);

    if (!a || a.is_skipped || q.status === 'skipped') {
      skippedCount++;
      weakTopicsSet.add(q.topic);
      continue;
    }

    answeredCount++;
    const score = Number(ev?.overall_score || 0);
    totalScoreSum += score;
    techSum += Number(ev?.technical_score || score);
    commSum += Number(ev?.communication_score || score);
    psSum += Number(ev?.problem_solving_score || score);

    if (ev?.verdict === 'correct' || score >= 70) correctCount++;
    else if (ev?.verdict === 'partially_correct' || score >= 42) partialCount++;
    else needsImpCount++;

    if (!topicMap.has(q.topic)) topicMap.set(q.topic, { topic: q.topic, sum: 0, count: 0 });
    const tEntry = topicMap.get(q.topic);
    tEntry.sum += score;
    tEntry.count += 1;

    if (!roundMap.has(q.round_name)) roundMap.set(q.round_name, { round: q.round_name, sum: 0, count: 0 });
    const rEntry = roundMap.get(q.round_name);
    rEntry.sum += score;
    rEntry.count += 1;

    if (score >= 70) {
      strengthsSet.add(`Strong performance in ${q.topic} (${Math.round(score)}/100).`);
    } else {
      weakTopicsSet.add(q.topic);
      const missing = parseJson(ev?.missing_points_json, []);
      if (missing.length) {
        weaknessesSet.add(`${q.topic}: missed ${missing[0]}.`);
      } else {
        weaknessesSet.add(`Needs deeper coverage in ${q.topic} (${Math.round(score)}/100).`);
      }
    }
  }

  const overallScore = answeredCount > 0 ? Number((totalScoreSum / answeredCount).toFixed(1)) : 0;
  const techScore = answeredCount > 0 ? Number((techSum / answeredCount).toFixed(1)) : 0;
  const commScore = answeredCount > 0 ? Number((commSum / answeredCount).toFixed(1)) : 0;
  const psScore = answeredCount > 0 ? Number((psSum / answeredCount).toFixed(1)) : 0;

  const categoryBreakdown = [...topicMap.values()].map(t => ({
    topic: t.topic,
    questions: t.count,
    average_score: Number((t.sum / t.count).toFixed(1))
  }));

  const roundBreakdown = [...roundMap.values()].map(r => ({
    round: r.round,
    questions: r.count,
    average_score: Number((r.sum / r.count).toFixed(1))
  }));

  const weakTopics = [...weakTopicsSet];
  const strengths = [...strengthsSet];
  if (!strengths.length && answeredCount > 0) {
    if (commScore >= 65) strengths.push('Clear and steady communication across answers.');
    if (psScore >= 65) strengths.push('Demonstrated logical reasoning in responses.');
    if (!strengths.length) strengths.push('Completed the interview practice session and engaged with feedback.');
  }

  const weaknesses = [...weaknessesSet];
  if (skippedCount > 0) {
    weaknesses.push(`Skipped ${skippedCount} question${skippedCount === 1 ? '' : 's'} — focus on building baseline confidence in those topics.`);
  }

  const recommendations = buildLearningRecommendations({
    weakTopics,
    categoryName: interview.category_name,
    techScore,
    commScore,
    psScore
  });
  const roadmapLinks = buildPortalRoadmapLinks(weakTopics, interview.category_name, interview.target_role);

  let companyReadiness = null;
  if (interview.mode === 'company') {
    const reqSkills = String(interview.required_skills || '').split(/[,;\n|/]+/).map(s => s.trim()).filter(Boolean);
    companyReadiness = {
      company_name: interview.company_name || 'Target Company',
      drive_title: interview.drive_title || interview.target_role,
      required_skills: reqSkills,
      rounds_simulated: roundBreakdown,
      readiness_level: overallScore >= 75 ? 'Interview Ready' : overallScore >= 55 ? 'Moderately Prepared' : 'Needs Targeted Prep'
    };
  }

  const summaryText = answeredCount === 0
    ? 'Session ended before any answers were submitted.'
    : `Completed ${answeredCount} of ${questions.length} questions in ${interview.category_name} (${interview.difficulty}) for ${interview.target_role}, achieving an overall practice score of ${overallScore}/100.`;

  db.transaction(() => {
    db.prepare(`
      UPDATE mock_interviews
      SET status = ?, completed_at = COALESCE(completed_at, datetime('now')), updated_at = datetime('now')
      WHERE id = ?
    `).run(finalStatus, interviewId);

    db.prepare(`
      INSERT INTO interview_reports (
        interview_id, student_id, overall_score, total_questions, answered_count, skipped_count,
        correct_count, partially_correct_count, needs_improvement_count,
        technical_knowledge_score, communication_score, problem_solving_score,
        category_breakdown_json, round_breakdown_json, strengths_json, weaknesses_json,
        weak_topics_json, recommendations_json, roadmap_links_json, company_readiness_json, summary_text
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(interview_id) DO UPDATE SET
        overall_score = excluded.overall_score,
        total_questions = excluded.total_questions,
        answered_count = excluded.answered_count,
        skipped_count = excluded.skipped_count,
        correct_count = excluded.correct_count,
        partially_correct_count = excluded.partially_correct_count,
        needs_improvement_count = excluded.needs_improvement_count,
        technical_knowledge_score = excluded.technical_knowledge_score,
        communication_score = excluded.communication_score,
        problem_solving_score = excluded.problem_solving_score,
        category_breakdown_json = excluded.category_breakdown_json,
        round_breakdown_json = excluded.round_breakdown_json,
        strengths_json = excluded.strengths_json,
        weaknesses_json = excluded.weaknesses_json,
        weak_topics_json = excluded.weak_topics_json,
        recommendations_json = excluded.recommendations_json,
        roadmap_links_json = excluded.roadmap_links_json,
        company_readiness_json = excluded.company_readiness_json,
        summary_text = excluded.summary_text,
        generated_at = datetime('now')
    `).run(
      interviewId,
      interview.student_id,
      overallScore,
      questions.length,
      answeredCount,
      skippedCount,
      correctCount,
      partialCount,
      needsImpCount,
      techScore,
      commScore,
      psScore,
      JSON.stringify(categoryBreakdown),
      JSON.stringify(roundBreakdown),
      JSON.stringify(strengths),
      JSON.stringify(weaknesses),
      JSON.stringify(weakTopics),
      JSON.stringify(recommendations),
      JSON.stringify(roadmapLinks),
      companyReadiness ? JSON.stringify(companyReadiness) : null,
      summaryText
    );

    const prevHist = db.prepare(`
      SELECT overall_score FROM interview_history
      WHERE student_id = ? AND interview_id != ?
      ORDER BY recorded_at DESC, id DESC LIMIT 1
    `).get(interview.student_id, interviewId);

    const prevScore = prevHist ? Number(prevHist.overall_score) : null;
    const delta = prevScore !== null ? Number((overallScore - prevScore).toFixed(1)) : null;

    const elapsedRow = db.prepare(`
      SELECT CAST((julianday('now') - julianday(started_at)) * 86400 AS INTEGER) AS secs
      FROM mock_interviews WHERE id = ?
    `).get(interviewId);
    const durationUsed = Math.max(0, Number(elapsedRow?.secs || 0));

    db.prepare(`
      INSERT INTO interview_history (
        interview_id, student_id, category_name, target_role, difficulty, mode, company_name,
        overall_score, previous_score, score_delta,
        technical_score, communication_score, problem_solving_score,
        duration_used_seconds, weak_topics_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(interview_id) DO UPDATE SET
        overall_score = excluded.overall_score,
        technical_score = excluded.technical_score,
        communication_score = excluded.communication_score,
        problem_solving_score = excluded.problem_solving_score,
        duration_used_seconds = excluded.duration_used_seconds,
        weak_topics_json = excluded.weak_topics_json
    `).run(
      interviewId,
      interview.student_id,
      interview.category_name,
      interview.target_role,
      interview.difficulty,
      interview.mode,
      interview.company_name || null,
      overallScore,
      prevScore,
      delta,
      techScore,
      commScore,
      psScore,
      durationUsed,
      JSON.stringify(weakTopics)
    );
  })();

  return db.prepare('SELECT * FROM interview_reports WHERE interview_id = ?').get(interviewId);
}

module.exports = {
  getAiConfig,
  callExternalAiJson,
  tokenise,
  scoreExpectedPoint,
  generateNextQuestion,
  evaluateAnswer,
  analyseDelivery,
  finalizeInterviewReport,
  buildPortalRoadmapLinks,
  buildLearningRecommendations
};
