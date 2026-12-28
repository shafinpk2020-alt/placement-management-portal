'use strict';
/**
 * The one door to an outside AI service. Every feature asks through askAi().
 *
 * It answers { ok: true, data } only when a real provider replied with
 * something usable. In every other case it answers { ok: false, reason }, and the
 * feature carries on with the portal's own rules and says so. Nothing here
 * throws, and nothing here makes up a reply.
 */
const db = require('../../db');
const { AiError, readConfig, priceOf, costOf, complete } = require('./providers');
const { strip } = require('./privacy');
const { S, shaped } = require('./schema');

/** Raise this when what is sent, or how, changes enough that students should be asked again. */
const CONSENT_VERSION = 1;
const MAX_INPUT = 36000;
const THINKING_ROOM = 3000; // tokens a model may use to think before it writes
const timeoutMs = () => Math.min(60000, Math.max(1000, Number(process.env.AI_TIMEOUT_MS) || 25000));

const FEATURES = {
  careerbot: 'CareerBot', resume: 'Resume analysis', job_match: 'Job match advice', interview: 'Mock interviews', soft_skills: 'Soft skills', test: 'Connection test'
};
const REASONS = {
  no_key: 'No AI service is connected.', off: 'The AI service is turned off.', no_consent: 'You have not agreed to use the AI service.',
  student_limit: 'You have used today\'s AI limit.', portal_limit: 'The portal has used today\'s AI limit.', budget: 'This month\'s AI budget has been used.',
  paused: 'The AI service is having problems. The portal will try it again shortly.',
  auth: 'The AI service did not accept the API key.', quota: 'The AI account has no credit or quota left.', model: 'The AI service does not know the chosen model.',
  rate_limited: 'The AI service is busy.', timeout: 'The AI service took too long to answer.', unavailable: 'The AI service could not be reached.',
  rejected: 'The AI service did not accept the request.', refused: 'The AI service declined to answer.', cut_short: 'The AI reply was incomplete.', bad_response: 'The AI reply could not be used.'
};
/** These will not fix themselves in a moment, so the portal stops asking for a while. */
const BROKEN = ['auth', 'quota', 'model'];
const SLOW = ['timeout', 'unavailable', 'rate_limited'];

/** Kept in memory: after a restart the key may have changed, so nothing is claimed until a call succeeds. */
const health = { ok: null, reason: null, at: null, fails: 0, pausedUntil: 0 };

const settings = () => db.prepare('SELECT * FROM ai_settings WHERE id = 1').get();

/** For staff and for deciding whether to ask. `state` is 'connected' only after a call has really worked. */
function aiStatus() {
  const cfg = readConfig();
  const on = settings().enabled === 1;
  const state = !cfg.configured ? 'not_configured' : !on ? 'off' : health.ok === null ? 'untested' : health.ok ? 'connected' : 'failing';
  return {
    state, configured: cfg.configured, enabled: cfg.configured && on, provider: cfg.provider, label: cfg.label, model: cfg.model, problem: cfg.problem,
    checked_at: health.at, error: health.ok === false ? REASONS[health.reason] : null, priced: Boolean(priceOf(cfg.model))
  };
}

const consentRow = (studentId) => db.prepare('SELECT * FROM ai_consent WHERE student_id = ?').get(studentId);
/** Agreement is to one provider. If the college changes provider, students are asked again. */
function hasConsent(studentId) {
  const row = consentRow(studentId);
  return Boolean(row && row.agreed === 1 && row.version === CONSENT_VERSION && row.provider === readConfig().provider);
}
function setConsent(studentId, agreed) {
  db.prepare(`INSERT INTO ai_consent (student_id, agreed, provider, version, updated_at) VALUES (?, ?, ?, ?, datetime('now'))
    ON CONFLICT (student_id) DO UPDATE SET agreed = excluded.agreed, provider = excluded.provider, version = excluded.version, updated_at = excluded.updated_at`)
    .run(studentId, agreed ? 1 : 0, readConfig().provider, CONSENT_VERSION);
}

// Calls the provider never saw, or turned away at the door, do not use up anyone's limit.
const COUNTED = "outcome NOT IN ('auth', 'quota', 'model', 'rejected') AND feature <> 'test'";
const usedToday = (userId) => db.prepare(`SELECT COUNT(*) n FROM ai_usage WHERE created_at >= date('now') AND ${COUNTED}${userId ? ' AND user_id = ?' : ''}`).get(...(userId ? [userId] : [])).n;
const spentThisMonth = () => db.prepare("SELECT COALESCE(SUM(cost_usd), 0) c FROM ai_usage WHERE created_at >= date('now', 'start of month')").get().c;

/** Why this student's request cannot go to the AI service right now, or null when it can. */
function blockedReason(studentId) {
  const cfg = readConfig();
  const s = settings();
  if (!cfg.configured) return 'no_key';
  if (s.enabled !== 1) return 'off';
  if (!hasConsent(studentId)) return 'no_consent';
  if (Date.now() < health.pausedUntil) return 'paused';
  if (usedToday(studentId) >= s.student_daily_limit) return 'student_limit';
  if (usedToday() >= s.portal_daily_limit) return 'portal_limit';
  if (s.monthly_budget_usd > 0 && spentThisMonth() >= s.monthly_budget_usd) return 'budget';
  return null;
}
const canAsk = (studentId) => blockedReason(studentId) === null;

function noteHealth(reason) {
  health.at = new Date().toISOString();
  if (!reason || !(BROKEN.includes(reason) || SLOW.includes(reason) || reason === 'rejected')) {
    Object.assign(health, { ok: true, reason: null, fails: 0, pausedUntil: 0 }); // it answered, even if the answer was no use
    return;
  }
  health.fails += 1;
  Object.assign(health, { ok: false, reason });
  // Do not make every student wait for a service that is down.
  if (BROKEN.includes(reason)) health.pausedUntil = Date.now() + 120000;
  else if (health.fails >= 3) health.pausedUntil = Date.now() + 60000;
}

async function run({ userId, feature, system, input, schema, maxTokens = 1500, check }) {
  const cfg = readConfig();
  // The row goes in first, so requests made at the same moment still count towards the limits.
  const id = db.prepare('INSERT INTO ai_usage (user_id, feature, provider, model) VALUES (?, ?, ?, ?)').run(userId, feature, cfg.provider, cfg.model).lastInsertRowid;
  const started = Date.now();
  let usage = null;
  let reason = null;
  let data;
  try {
    usage = await complete(cfg, { system, input: String(input).slice(0, MAX_INPUT), schema, maxTokens: maxTokens + THINKING_ROOM }, timeoutMs());
    let parsed;
    try { parsed = JSON.parse(String(usage.text || '').replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, '')); } catch { throw new AiError('bad_response'); }
    data = shaped(parsed, schema);
    // A feature's own check may tidy the reply, or refuse it by returning null.
    if (data !== undefined && check) data = check(data);
    if (data === undefined || data === null) throw new AiError('bad_response');
  } catch (e) {
    reason = e instanceof AiError ? e.reason : 'bad_response';
    usage = e.usage || usage;
    if (!(e instanceof AiError)) console.error(`AI ${feature}: the reply could not be handled:`, e.message);
    else console.warn(`AI ${feature}: ${reason}${e.status ? ` (HTTP ${e.status})` : ''}`);
  }
  noteHealth(reason);
  const model = usage?.model || cfg.model;
  db.prepare('UPDATE ai_usage SET outcome = ?, model = ?, input_tokens = ?, output_tokens = ?, cost_usd = ?, duration_ms = ? WHERE id = ?')
    .run(reason || 'ok', model, usage?.input ?? null, usage?.output ?? null, usage ? costOf(model, usage.input, usage.output) ?? costOf(cfg.model, usage.input, usage.output) : null, Date.now() - started, id);
  return reason ? { ok: false, reason } : { ok: true, data, label: cfg.label, model };
}

/**
 * Asks the AI service on behalf of one student.
 *   feature  a key of FEATURES        system  the instructions
 *   input    text or an object        schema  built with S
 *   check    (data) => data or null, for rules a schema cannot say
 * Personal details are taken out of `input` here, so no feature can forget to.
 */
async function askAi({ studentId, feature, system, input, schema, maxTokens, check }) {
  const reason = blockedReason(studentId);
  if (reason) return { ok: false, reason };
  const person = db.prepare('SELECT u.name, s.roll_no FROM users u LEFT JOIN students s ON s.user_id = u.id WHERE u.id = ?').get(studentId);
  const text = typeof input === 'string' ? input : JSON.stringify(input, null, 1);
  return run({ userId: studentId, feature, system, input: strip(text, person), schema, maxTokens, check });
}

/** Staff press a button for this. It sends one fixed sentence and nothing about anyone. */
function testConnection(userId) {
  if (!readConfig().configured) return Promise.resolve({ ok: false, reason: 'no_key' });
  return run({ userId, feature: 'test', system: 'You are checking that a connection works.', input: 'Set "reply" to the single word: ready', schema: S.obj({ reply: S.text }), maxTokens: 50 });
}

module.exports = {
  S, FEATURES, REASONS, CONSENT_VERSION, aiStatus, askAi, canAsk, blockedReason, hasConsent, consentRow, setConsent, settings, usedToday, spentThisMonth, testConnection, strip
};
