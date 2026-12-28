'use strict';
const express = require('express');
const fs = require('fs');
const rateLimit = require('express-rate-limit');
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { careerbotResumeUpload } = require('../middleware/upload');
const {
  analyzeResumeAts,
  generateCareerBotReply,
  detectLanguage
} = require('../utils/careerBot');

const router = express.Router();

const careerBotLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 45,
  keyGenerator: (req) => `user:${req.user.id}`, // a whole computer lab can share one address
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many CareerBot requests. Please wait a moment and try again.' }
});

router.use(requireAuth, requireRole('student'), careerBotLimiter);

function parseJson(raw, fallback) {
  try {
    const v = JSON.parse(raw || '');
    return v ?? fallback;
  } catch {
    return fallback;
  }
}

function getOwnedConversation(convId, studentId) {
  return db.prepare(
    'SELECT * FROM chatbot_conversations WHERE id = ? AND student_id = ?'
  ).get(Number(convId), studentId);
}

function welcomeMessage(lang, name) {
  const first = String(name || 'there').split(' ')[0];
  if (lang === 'ml') {
    return `നമസ്കാരം ${first}! ഞാൻ CareerBot AI ആണ്. ATS റെസ്യൂമെ സ്കോർ, ജോബ് മാച്ചുകൾ, സ്കിൽ ഗ്യാപ്പ്, ഇന്റർവ്യൂ പരിശീലനം, കരിയർ റോഡ്മാപ്പ്, അപേക്ഷാ സ്റ്റാറ്റസ് എന്നിവയിൽ എനിക്ക് നിങ്ങളെ സഹായിക്കാം.`;
  }
  if (lang === 'manglish') {
    return `Namaskaram ${first}! Njan CareerBot AI aanu. Resume ATS score, job matches, skill gap, interview practice, career roadmap, application status ennivayil njan sahayikkam.`;
  }
  return `Hi ${first}! I'm CareerBot AI, your MESKC Placement Assistant. I can analyze your resume for ATS score, match you with real open drives, run interview practice, build a career roadmap, and check your application status.`;
}

function serializeMessage(m) {
  return {
    id: m.id,
    conversation_id: m.conversation_id,
    sender: m.sender,
    language: m.language,
    message_text: m.message_text,
    intent: m.intent,
    metadata: parseJson(m.metadata_json, {}),
    created_at: m.created_at
  };
}

/* GET /api/careerbot/conversations ------------------------------------- */
router.get('/conversations', (req, res) => {
  const rows = db.prepare(`
    SELECT c.id, c.title, c.language, c.mode, c.created_at, c.updated_at,
           (SELECT COUNT(*) FROM chatbot_messages m WHERE m.conversation_id = c.id) AS message_count,
           (SELECT m.message_text FROM chatbot_messages m WHERE m.conversation_id = c.id ORDER BY m.id DESC LIMIT 1) AS last_message
    FROM chatbot_conversations c
    WHERE c.student_id = ?
    ORDER BY c.updated_at DESC, c.id DESC
    LIMIT 40
  `).all(req.user.id);

  res.json({ conversations: rows });
});

/* POST /api/careerbot/conversations ------------------------------------ */
router.post('/conversations', (req, res) => {
  const lang = ['en', 'ml', 'manglish'].includes(req.body?.language) ? req.body.language : 'en';
  const title = String(req.body?.title || 'CareerBot Chat').trim().slice(0, 80) || 'CareerBot Chat';

  const info = db.prepare(`
    INSERT INTO chatbot_conversations (student_id, title, language, mode, context_json)
    VALUES (?, ?, ?, 'general', '{}')
  `).run(req.user.id, title, lang);

  const convId = Number(info.lastInsertRowid);
  const welcome = welcomeMessage(lang, req.user.name);
  db.prepare(`
    INSERT INTO chatbot_messages (conversation_id, student_id, sender, language, message_text, intent, metadata_json)
    VALUES (?, ?, 'bot', ?, ?, 'greeting', '{}')
  `).run(convId, req.user.id, lang, welcome);

  const conversation = getOwnedConversation(convId, req.user.id);
  const messages = db.prepare(
    'SELECT * FROM chatbot_messages WHERE conversation_id = ? ORDER BY id ASC'
  ).all(convId).map(serializeMessage);

  res.status(201).json({ conversation, messages });
});

/* GET /api/careerbot/conversations/:id --------------------------------- */
router.get('/conversations/:id', (req, res) => {
  const conv = getOwnedConversation(req.params.id, req.user.id);
  if (!conv) return res.status(404).json({ error: 'Conversation not found.' });

  const messages = db.prepare(
    'SELECT * FROM chatbot_messages WHERE conversation_id = ? ORDER BY id ASC'
  ).all(conv.id).map(serializeMessage);

  res.json({
    conversation: { ...conv, context: parseJson(conv.context_json, {}) },
    messages
  });
});

/* PATCH /api/careerbot/conversations/:id ------------------------------- */
router.patch('/conversations/:id', (req, res) => {
  const conv = getOwnedConversation(req.params.id, req.user.id);
  if (!conv) return res.status(404).json({ error: 'Conversation not found.' });

  const lang = ['en', 'ml', 'manglish'].includes(req.body?.language) ? req.body.language : conv.language;
  const title = req.body?.title ? String(req.body.title).trim().slice(0, 80) : conv.title;

  db.prepare(`
    UPDATE chatbot_conversations
    SET language = ?, title = ?, updated_at = datetime('now')
    WHERE id = ? AND student_id = ?
  `).run(lang, title || conv.title, conv.id, req.user.id);

  res.json({ conversation: getOwnedConversation(conv.id, req.user.id), message: 'Updated.' });
});

/* DELETE /api/careerbot/conversations/:id ------------------------------ */
router.delete('/conversations/:id', (req, res) => {
  const conv = getOwnedConversation(req.params.id, req.user.id);
  if (!conv) return res.status(404).json({ error: 'Conversation not found.' });

  db.prepare('DELETE FROM chatbot_conversations WHERE id = ? AND student_id = ?').run(conv.id, req.user.id);
  res.json({ message: 'Conversation deleted.' });
});

/* POST /api/careerbot/conversations/:id/messages ----------------------- */
router.post('/conversations/:id/messages', async (req, res, next) => {
  try {
    const conv = getOwnedConversation(req.params.id, req.user.id);
    if (!conv) return res.status(404).json({ error: 'Conversation not found.' });

    const text = String(req.body?.message || '').trim();
    if (!text) return res.status(400).json({ error: 'Message cannot be empty.' });
    if (text.length > 2500) return res.status(400).json({ error: 'Message is too long (max 2500 characters).' });

    const requestedLang = ['en', 'ml', 'manglish'].includes(req.body?.language) ? req.body.language : conv.language;
    const effectiveLang = detectLanguage(text, requestedLang);
    const history = db.prepare("SELECT sender, message_text, intent FROM chatbot_messages WHERE conversation_id = ? ORDER BY id DESC LIMIT 7").all(conv.id).reverse()
      .filter(m => m.intent !== 'greeting').slice(-6).map(m => ({ from: m.sender === 'user' ? 'student' : 'you', text: m.message_text.slice(0, 600) }));

    const userMsgInfo = db.prepare(`
      INSERT INTO chatbot_messages (conversation_id, student_id, sender, language, message_text, intent, metadata_json)
      VALUES (?, ?, 'user', ?, ?, 'user_input', '{}')
    `).run(conv.id, req.user.id, effectiveLang, text);

    const result = await generateCareerBotReply({
      studentId: req.user.id,
      conversation: conv,
      userText: text,
      requestedLang,
      history
    });

    const botMsgInfo = db.prepare(`
      INSERT INTO chatbot_messages (conversation_id, student_id, sender, language, message_text, intent, metadata_json)
      VALUES (?, ?, 'bot', ?, ?, ?, ?)
    `).run(
      conv.id,
      req.user.id,
      result.lang,
      result.reply,
      result.intent,
      JSON.stringify(result.metadata || {})
    );

    // Auto-title conversation on first real user prompt
    let nextTitle = conv.title;
    if (conv.title === 'CareerBot Chat') {
      nextTitle = text.slice(0, 48) + (text.length > 48 ? '…' : '');
    }

    db.prepare(`
      UPDATE chatbot_conversations
      SET title = ?, language = ?, context_json = ?, updated_at = datetime('now')
      WHERE id = ? AND student_id = ?
    `).run(nextTitle, requestedLang, JSON.stringify(result.nextContext || {}), conv.id, req.user.id);

    const userMsg = db.prepare('SELECT * FROM chatbot_messages WHERE id = ?').get(userMsgInfo.lastInsertRowid);
    const botMsg = db.prepare('SELECT * FROM chatbot_messages WHERE id = ?').get(botMsgInfo.lastInsertRowid);

    res.status(201).json({
      conversation: getOwnedConversation(conv.id, req.user.id),
      user_message: serializeMessage(userMsg),
      bot_message: serializeMessage(botMsg)
    });
  } catch (err) {
    next(err);
  }
});

/* POST /api/careerbot/resume-analyze ----------------------------------- */
router.post('/resume-analyze', (req, res) => {
  const ct = req.headers['content-type'] || '';
  const handleAnalyze = (file) => {
    const convId = req.body?.conversation_id ? Number(req.body.conversation_id) : null;
    const lang = ['en', 'ml', 'manglish'].includes(req.body?.language) ? req.body.language : 'en';
    const rawText = req.body?.resume_text ? String(req.body.resume_text).slice(0, 25000) : '';

    let conv = convId ? getOwnedConversation(convId, req.user.id) : null;
    if (convId && !conv) {
      return res.status(404).json({ error: 'Conversation not found.' });
    }

    let ats;
    try {
      ats = analyzeResumeAts(req.user.id, {
        filePath: file ? file.path : null,
        fileName: file ? file.originalname : null,
        rawText,
        lang
      });
    } finally {
      if (file) fs.unlink(file.path, () => {}); // read once, never kept
    }
    if (ats.error) return res.status(422).json({ error: ats.error });

    if (conv) {
      const userPrompt = file
        ? `Analyze uploaded resume: ${file.originalname}`
        : 'Analyze my portal resume for ATS score';

      db.prepare(`
        INSERT INTO chatbot_messages (conversation_id, student_id, sender, language, message_text, intent, metadata_json)
        VALUES (?, ?, 'user', ?, ?, 'resume_ats', '{}')
      `).run(conv.id, req.user.id, lang, userPrompt);

      const botMsgInfo = db.prepare(`
        INSERT INTO chatbot_messages (conversation_id, student_id, sender, language, message_text, intent, metadata_json)
        VALUES (?, ?, 'bot', ?, ?, 'resume_ats', ?)
      `).run(
        conv.id,
        req.user.id,
        lang,
        ats.summary,
        JSON.stringify({ card_type: 'ats_analysis', ats, source: 'portal', choices: [{ label: 'Full report', href: '#/career/resume-analysis' }] })
      );

      db.prepare("UPDATE chatbot_conversations SET updated_at = datetime('now') WHERE id = ?").run(conv.id);
      const botMsg = db.prepare('SELECT * FROM chatbot_messages WHERE id = ?').get(botMsgInfo.lastInsertRowid);
      return res.json({ ats, bot_message: serializeMessage(botMsg) });
    }

    return res.json({ ats });
  };

  if (ct.includes('multipart/form-data')) {
    careerbotResumeUpload(req, res, (err) => {
      if (err) return res.status(400).json({ error: err.message });
      if (!req.file) return res.status(400).json({ error: 'Select a resume file (.pdf, .doc, .docx, .txt).' });
      handleAnalyze(req.file);
    });
  } else {
    handleAnalyze(null);
  }
});

module.exports = router;
