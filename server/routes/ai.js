'use strict';
/**
 * The AI service: what a student agrees to, and the placement cell's switch,
 * limits and usage figures. The API key itself is never sent by any route.
 */
const express = require('express');
const rateLimit = require('express-rate-limit');
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { checkBody } = require('../utils/validate');
const { logActivity } = require('../utils/activity');
const ai = require('../utils/ai');

const router = express.Router();
router.use(requireAuth);

function studentView(id) {
  const s = ai.aiStatus();
  const reason = ai.blockedReason(id);
  const row = ai.consentRow(id);
  return {
    available: s.enabled, provider: s.enabled ? s.label : null, model: s.enabled ? s.model : null,
    agreed: s.enabled && ai.hasConsent(id), answered: Boolean(row), asked_before: Boolean(row?.agreed), agreed_at: row?.agreed ? row.updated_at : null,
    ready: reason === null, note: reason && reason !== 'no_key' ? ai.REASONS[reason] : null,
    used_today: ai.usedToday(id), daily_limit: ai.settings().student_daily_limit
  };
}

router.get('/me', requireRole('student'), (req, res) => res.json(studentView(req.user.id)));

router.put('/consent', requireRole('student'), (req, res) => {
  const { agree, adult } = req.body || {};
  if (typeof agree !== 'boolean') return res.status(400).json({ error: 'Choose whether to use the AI service.' });
  if (agree && !ai.aiStatus().enabled) return res.status(409).json({ error: 'No AI service is connected, so there is nothing to agree to yet.' });
  if (agree && adult !== true) return res.status(400).json({ error: 'You must be 18 or older to use the AI service.' });
  ai.setConsent(req.user.id, agree);
  res.json({ message: agree ? 'The AI service is on for you.' : 'The AI service is off for you. The portal\'s own rules will be used.', ...studentView(req.user.id) });
});

/* ---------------------------------------------------------- placement cell */
const admin = requireRole('admin');

router.get('/admin', admin, (_req, res) => {
  const since = "created_at >= date('now', '-29 days')";
  const total = (where) => db.prepare(`SELECT COUNT(*) calls, COALESCE(SUM(outcome = 'ok'), 0) ok, COALESCE(SUM(input_tokens), 0) input_tokens, COALESCE(SUM(output_tokens), 0) output_tokens, SUM(cost_usd) cost FROM ai_usage WHERE ${where}`).get();
  res.json({
    status: ai.aiStatus(), settings: ai.settings(),
    today: total("created_at >= date('now')"), month: total("created_at >= date('now', 'start of month')"), last30: total(since),
    by_feature: db.prepare(`SELECT feature, COUNT(*) calls, SUM(outcome = 'ok') ok, COALESCE(SUM(input_tokens), 0) + COALESCE(SUM(output_tokens), 0) tokens, SUM(cost_usd) cost, ROUND(AVG(CASE WHEN outcome = 'ok' THEN duration_ms END)) avg_ms
      FROM ai_usage WHERE ${since} GROUP BY feature ORDER BY calls DESC`).all().map(r => ({ ...r, label: ai.FEATURES[r.feature] || r.feature })),
    by_day: db.prepare(`SELECT date(created_at) day, COUNT(*) calls, SUM(cost_usd) cost FROM ai_usage WHERE ${since} GROUP BY day ORDER BY day`).all(),
    problems: db.prepare(`SELECT outcome, COUNT(*) calls, MAX(created_at) last_at FROM ai_usage WHERE ${since} AND outcome NOT IN ('ok', 'pending') GROUP BY outcome ORDER BY calls DESC`).all().map(r => ({ ...r, text: ai.REASONS[r.outcome] || r.outcome })),
    students: { agreed: db.prepare('SELECT COUNT(*) n FROM ai_consent WHERE agreed = 1 AND provider = ? AND version = ?').get(ai.aiStatus().provider, ai.CONSENT_VERSION).n, total: db.prepare("SELECT COUNT(*) n FROM users WHERE role = 'student' AND status = 'active'").get().n }
  });
});

const LIMITS = { student_daily_limit: ['The limit for one student', 0, 1000], portal_daily_limit: ['The limit for the whole portal', 0, 100000], monthly_budget_usd: ['The monthly budget', 0, 10000] };

router.put('/settings', admin, checkBody({ numbers: Object.keys(LIMITS) }), (req, res) => {
  const next = { ...ai.settings() };
  for (const [key, [label, lo, hi]] of Object.entries(LIMITS)) {
    if (req.body[key] === undefined || req.body[key] === null || req.body[key] === '') continue;
    const v = Number(req.body[key]);
    if (v < lo || v > hi) return res.status(400).json({ error: `${label} must be from ${lo} to ${hi}.` });
    next[key] = key === 'monthly_budget_usd' ? Math.round(v * 100) / 100 : Math.round(v);
  }
  if (typeof req.body.enabled === 'boolean') next.enabled = req.body.enabled ? 1 : 0;
  db.prepare("UPDATE ai_settings SET enabled = ?, student_daily_limit = ?, portal_daily_limit = ?, monthly_budget_usd = ?, updated_by = ?, updated_at = datetime('now') WHERE id = 1")
    .run(next.enabled, next.student_daily_limit, next.portal_daily_limit, next.monthly_budget_usd, req.user.id);
  logActivity(req.user, 'ai_settings_updated', 'ai_settings', 1, `AI service ${next.enabled ? 'on' : 'off'}: ${next.student_daily_limit} requests a student and ${next.portal_daily_limit} in all a day, budget $${next.monthly_budget_usd} a month`);
  res.json({ message: 'AI settings saved.', settings: ai.settings(), status: ai.aiStatus() });
});

const testLimiter = rateLimit({ windowMs: 60 * 1000, max: 5, standardHeaders: true, legacyHeaders: false, message: { error: 'Wait a minute before testing again.' } });
router.post('/test', admin, testLimiter, async (req, res) => {
  const r = await ai.testConnection(req.user.id);
  res.json({ ok: r.ok, message: r.ok ? `Connected. ${r.label} answered.` : ai.REASONS[r.reason], status: ai.aiStatus() });
});

module.exports = router;
