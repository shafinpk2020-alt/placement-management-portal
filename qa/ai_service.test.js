'use strict';
// The AI service layer by itself: formats, failures, limits, consent, cost and privacy.
// Uses a stand-in provider on this computer. No key is needed and nothing is sent out.
const test = require('node:test');
const assert = require('node:assert/strict');
if (!process.env.QA_DB_PATH || /[\\/]data[\\/]placement\.db$/.test(process.env.QA_DB_PATH)) throw new Error('Set QA_DB_PATH to a test copy.');
process.env.DB_PATH = process.env.QA_DB_PATH;
const KEY = 'test-key-not-real-000';
const setEnv = (o) => { for (const k of ['AI_PROVIDER', 'AI_API_KEY', 'AI_MODEL', 'AI_API_URL', 'ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'GEMINI_API_KEY', 'AI_PRICE_INPUT', 'AI_PRICE_OUTPUT']) delete process.env[k]; process.env.AI_TIMEOUT_MS = '2000'; Object.assign(process.env, o); };
setEnv({});
const db = require('../server/db');
const load = () => { for (const k of Object.keys(require.cache)) if (/server[\\/]utils[\\/]ai[\\/]/.test(k)) delete require.cache[k]; return require('../server/utils/ai'); };
let ai = load();
const { S } = ai;
const SHAPE = S.obj({ reply: S.text, score: S.int });
const me = db.prepare("SELECT u.id, u.name, s.roll_no FROM users u JOIN students s ON s.user_id = u.id WHERE u.email = 'student1@meskc.ac.in'").get();
const ask = (more = {}) => ai.askAi({ studentId: me.id, feature: 'careerbot', system: 'sys', input: 'hello', schema: SHAPE, ...more });
const last = () => db.prepare('SELECT * FROM ai_usage ORDER BY id DESC LIMIT 1').get();
let fake;
const PATHS = { claude: '/v1/messages', openai: '/v1/responses', gemini: '/v1beta/models/x:generateContent', custom: '/v1/chat/completions' };
function connect(provider, more = {}) {
  setEnv({ AI_PROVIDER: provider, AI_API_KEY: KEY, AI_API_URL: fake.url + PATHS[provider], ...(provider === 'custom' ? { AI_MODEL: 'local' } : {}), ...more });
  ai = load();
  db.exec("DELETE FROM ai_usage; DELETE FROM ai_consent; UPDATE ai_settings SET enabled = 1, student_daily_limit = 80, portal_daily_limit = 2000, monthly_budget_usd = 20");
  ai.setConsent(me.id, true);
  Object.assign(fake, { calls: [], answer: null, fail: null, failOnce: null });
}
test('setup', async () => { fake = await require('./fake-ai').start(); });
test.after(() => fake.stop());

test('without a key nothing is claimed and nothing is sent', async () => {
  setEnv({}); ai = load(); ai.setConsent(me.id, true);
  assert.deepEqual([ai.aiStatus().state, ai.aiStatus().enabled, (await ask()).reason, (await ai.testConnection(me.id)).reason], ['not_configured', false, 'no_key', 'no_key']);
  setEnv({ AI_PROVIDER: 'gemini', AI_MODEL: 'gemini-3.8-flash' }); ai = load();
  assert.equal(ai.aiStatus().state, 'not_configured');
  assert.equal(fake.calls.length, 0);
});

test('bad settings are explained, never used', () => {
  for (const [env, re] of [[{ AI_PROVIDER: 'llama', AI_API_KEY: KEY }, /AI_PROVIDER/], [{ AI_PROVIDER: 'custom', AI_API_KEY: KEY }, /AI_MODEL/], [{ AI_PROVIDER: 'openai', AI_API_KEY: KEY, AI_API_URL: 'http://example.com/v1' }, /https/]]) {
    setEnv(env); ai = load();
    assert.equal(ai.aiStatus().configured, false); assert.match(ai.aiStatus().problem, re);
  }
});

test('the provider is found from its key name', () => {
  for (const [name, p] of [['ANTHROPIC_API_KEY', 'claude'], ['OPENAI_API_KEY', 'openai'], ['GEMINI_API_KEY', 'gemini']]) { setEnv({ [name]: KEY }); ai = load(); assert.equal(ai.aiStatus().provider, p); }
  setEnv({ AI_PROVIDER: 'claude', ANTHROPIC_API_KEY: KEY, OPENAI_API_KEY: 'other' }); ai = load();
  assert.deepEqual([ai.aiStatus().provider, ai.aiStatus().model], ['claude', 'claude-opus-5-6']);
});

for (const p of ['claude', 'openai', 'gemini', 'custom']) {
  test(`${p}: a good reply, with tokens and cost, and the key only in a header`, async () => {
    connect(p);
    fake.answer = () => ({ reply: 'Hi', score: 7 });
    assert.equal(ai.aiStatus().state, 'untested');
    const r = await ask();
    assert.deepEqual([r.ok, r.data], [true, { reply: 'Hi', score: 7 }]);
    assert.equal(ai.aiStatus().state, 'connected');
    const row = last();
    assert.deepEqual([row.outcome, row.input_tokens, row.output_tokens, row.user_id], ['ok', 1000, 200, me.id]);
    if (p === 'custom') assert.equal(row.cost_usd, null); // unknown price: not guessed
    else assert.ok(Math.abs(row.cost_usd - { claude: 0.008, openai: 0.002, gemini: 0.003 }[p]) < 1e-9, String(row.cost_usd));
    const c = fake.calls[0];
    assert.ok(Object.values(c.headers).some(h => String(h).includes(KEY)));
    assert.ok(!c.url.includes(KEY) && !c.raw.includes(KEY));
    assert.ok(!('temperature' in c.body));
    assert.ok(!JSON.stringify([ai.aiStatus(), db.prepare('SELECT * FROM ai_usage').all()]).includes(KEY));
  });
  test(`${p}: every failure gives a reason and no data`, async () => {
    for (const [fail, reason] of [['not_json', 'bad_response'], ['wrong_shape', 'bad_response'], ['html', 'bad_response'], ['refusal', 'refused'], ['max_tokens', 'cut_short'], ['auth', 'auth'], ['quota', 'quota'], ['model', 'model'], ['bad', 'rejected'], ['redirect', 'unavailable']]) {
      connect(p); fake.fail = fail;
      const r = await ask();
      assert.deepEqual([r.ok, r.reason, last().outcome], [false, reason, reason], `${fail}`);
      assert.equal('data' in r, false);
      assert.ok(ai.REASONS[reason]);
    }
  });
}

test('a busy provider is asked once more; a slow one is given up on', async () => {
  connect('claude'); fake.failOnce = 'busy';
  assert.equal((await ask()).ok, true); assert.equal(fake.calls.length, 2);
  connect('claude'); fake.fail = 'down';
  assert.equal((await ask()).reason, 'unavailable'); assert.equal(fake.calls.length, 2);
  connect('claude'); fake.fail = 'timeout';
  const t = Date.now();
  assert.equal((await ask()).reason, 'timeout'); assert.ok(Date.now() - t < 3500);
});

test('a broken service is left alone for a while', async () => {
  connect('claude'); fake.fail = 'auth';
  await ask(); fake.fail = null;
  assert.equal((await ask()).reason, 'paused'); assert.equal(fake.calls.length, 1);
  assert.equal(ai.aiStatus().state, 'failing');
  assert.equal((await ai.testConnection(me.id)).ok, true); // staff can check again at once
  assert.equal((await ask()).ok, true);
});

test('a feature can refuse a reply', async () => {
  connect('claude');
  assert.equal((await ask({ check: () => null })).reason, 'bad_response');
  assert.equal((await ask({ check: () => { throw new Error('x'); } })).reason, 'bad_response');
  assert.deepEqual((await ask({ check: (d) => ({ n: d.score }) })).data, { n: 72 });
});

test('nothing is sent without consent, and consent is for one provider', async () => {
  connect('claude'); ai.setConsent(me.id, false);
  assert.equal((await ask()).reason, 'no_consent');
  ai.setConsent(me.id, true); assert.equal((await ask()).ok, true);
  process.env.AI_PROVIDER = 'openai';
  assert.equal((await ask()).reason, 'no_consent');
  assert.equal(fake.calls.length, 1);
});

test('the switch, the limits and the budget are kept', async () => {
  connect('claude'); db.exec('UPDATE ai_settings SET enabled = 0');
  assert.deepEqual([(await ask()).reason, ai.aiStatus().state], ['off', 'off']);
  db.exec('UPDATE ai_settings SET enabled = 1, student_daily_limit = 2');
  const all = await Promise.all([ask(), ask(), ask(), ask()]); // at the same moment
  assert.deepEqual(all.map(r => r.reason || 'ok').sort(), ['ok', 'ok', 'student_limit', 'student_limit']);
  db.exec('UPDATE ai_settings SET student_daily_limit = 80, portal_daily_limit = 2');
  assert.equal((await ask()).reason, 'portal_limit');
  db.exec('UPDATE ai_settings SET portal_daily_limit = 2000, monthly_budget_usd = 0.01');
  assert.equal((await ask()).reason, 'budget');
  assert.equal(fake.calls.length, 2);
});

test('personal details are taken out before sending', async () => {
  connect('claude');
  const first = me.name.split(' ')[0];
  await ask({ input: `I am ${me.name}, ${first.toUpperCase()}. Roll ${me.roll_no}. Mail a.b@gmail.com, call +91 98470 12345 or 9847012345, linkedin.com/in/abc and https://x.dev/me.
Date of Birth: 12/03/2005
Permanent Address: Rose Villa, Mannarkkad
my password is Hunter22! and my api key: sk-ant-abcdefghijklmnop
Studied 2021 - 2024 with CGPA 8.45, built an API for 1200 users, scored 91% in 2023.` });
  const sent = fake.calls[0].input;
  for (const x of [me.name, first, me.roll_no, 'gmail', '98470', '9847012345', 'linkedin.com', 'x.dev', '12/03/2005', 'Rose Villa', 'Hunter22', 'sk-ant']) assert.ok(!sent.toLowerCase().includes(String(x).toLowerCase()), x);
  for (const x of ['2021 - 2024', '8.45', '1200 users', '91% in 2023']) assert.ok(sent.includes(x), x);
});

test('usage rows hold no words from the student', async () => {
  connect('claude'); await ask({ input: 'zebra-secret-text' });
  assert.ok(!JSON.stringify(db.prepare('SELECT * FROM ai_usage').all()).includes('zebra'));
});
