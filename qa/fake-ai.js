'use strict';
// A stand-in for an AI provider, on this computer only. It speaks the reply format
// of all three providers, so the portal's real code runs without a key or a cost.
//   const ai = await require('./fake-ai').start();   ai.url, ai.calls, ai.answer = fn, ai.fail = 'timeout' | ...
const http = require('http');

/** A value that fits a JSON Schema, for tests that only need some valid reply. */
function sample(schema, key = '') {
  if (schema.enum) return schema.enum[0];
  if (schema.type === 'string') return `Sample ${key.replace(/_/g, ' ') || 'text'} that is long enough to read.`;
  if (schema.type === 'integer') return 72;
  if (schema.type === 'boolean') return true;
  if (schema.type === 'array') return [0, 1, 2].map(i => { const v = sample(schema.items, key); return typeof v === 'string' && !schema.items.enum ? `${v} ${i + 1}` : v; });
  return Object.fromEntries(Object.entries(schema.properties).map(([k, s]) => [k, sample(s, k)]));
}

function read(url, body) {
  if (body.contents) return { kind: 'gemini', system: body.systemInstruction.parts[0].text, input: body.contents[0].parts[0].text, schema: body.generationConfig.responseFormat?.text.schema };
  if (body.output_config) return { kind: 'claude', system: body.system, input: body.messages[0].content, schema: body.output_config.format.schema };
  if (body.text) return { kind: 'openai', system: body.input[0].content, input: body.input[1].content, schema: body.text.format.schema };
  const system = body.messages[0].content;
  return { kind: 'chat', system, input: body.messages[1].content, schema: JSON.parse(system.slice(system.lastIndexOf('JSON Schema:') + 12)) };
}

const wrap = {
  claude: (text, stop) => ({ model: 'claude-opus-5-6', stop_reason: stop || 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text }], usage: { input_tokens: 1000, output_tokens: 200 } }),
  openai: (text, stop) => (stop === 'refusal'
    ? { model: 'gpt-6.1-terra', status: 'completed', output: [{ type: 'message', content: [{ type: 'refusal', refusal: 'no' }] }], usage: { input_tokens: 1000, output_tokens: 20 } }
    : { model: 'gpt-6.1-terra', status: stop ? 'incomplete' : 'completed', incomplete_details: stop ? { reason: 'max_output_tokens' } : null, output: [{ type: 'reasoning' }, { type: 'message', content: [{ type: 'output_text', text }] }], usage: { input_tokens: 1000, output_tokens: 200 } }),
  gemini: (text, stop) => ({ candidates: [{ finishReason: { refusal: 'SAFETY', max_tokens: 'MAX_TOKENS' }[stop] || 'STOP', content: { parts: [{ text: 'thinking', thought: true }, { text }] } }], usageMetadata: { promptTokenCount: 1000, candidatesTokenCount: 150, thoughtsTokenCount: 50 } }),
  chat: (text, stop) => ({ model: 'local', choices: [{ finish_reason: { refusal: 'content_filter', max_tokens: 'length' }[stop] || 'stop', message: { content: text } }], usage: { prompt_tokens: 1000, completion_tokens: 200 } })
};
const ERRORS = {
  auth: [401, { error: { type: 'authentication_error' } }], quota: [429, { error: { code: 'insufficient_quota' } }], busy: [429, { error: { type: 'rate_limit_error' } }],
  down: [503, { error: { type: 'overloaded' } }], model: [404, { error: { type: 'not_found_error' } }], bad: [400, { error: { type: 'invalid_request_error' } }]
};

/** Real providers turn away a schema like this, so the stand-in must too. */
function schemaFault(s) {
  if (!s || typeof s.type !== 'string') return 'no type';
  if (s.enum && !s.enum.every(v => typeof v === 'string')) return 'enum';
  if (s.type === 'array') return schemaFault(s.items);
  if (s.type !== 'object') return null;
  const keys = Object.keys(s.properties || {});
  if (!keys.length || keys.some(k => !s.required?.includes(k))) return 'required';
  return keys.map(k => schemaFault(s.properties[k])).find(Boolean) || null;
}

function start(port = 0) {
  const self = { faults: [], calls: [], answer: null, fail: null, failOnce: null };
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', c => { raw += c; });
    req.on('end', () => {
      const call = { url: req.url, headers: req.headers, raw, body: JSON.parse(raw), ...read(req.url, JSON.parse(raw)) };
      self.calls.push(call);
      const fail = self.failOnce || self.fail;
      self.failOnce = null;
      const reply = (status, body) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(typeof body === 'string' ? body : JSON.stringify(body)); };
      if (fail === 'timeout') return; // never answers
      if (schemaFault(call.schema)) { self.faults.push(schemaFault(call.schema)); return reply(...ERRORS.bad); }
      if (fail === 'redirect') { res.writeHead(302, { Location: 'http://127.0.0.1:1/' }); return res.end(); }
      if (fail === 'html') return reply(200, '<html>Bad gateway</html>');
      if (fail === 'not_json') return reply(200, wrap[call.kind]('Sure! Here is your answer.'));
      if (fail === 'wrong_shape') return reply(200, wrap[call.kind]('{"hello":"world"}'));
      if (fail === 'refusal' || fail === 'max_tokens') return reply(200, wrap[call.kind]('{', fail));
      if (ERRORS[fail]) return reply(...ERRORS[fail]);
      const out = (self.answer && self.answer(call)) || sample(call.schema);
      reply(200, wrap[call.kind](typeof out === 'string' ? out : JSON.stringify(out)));
    });
  });
  return new Promise(r => server.listen(port, '127.0.0.1', () => {
    self.url = `http://127.0.0.1:${server.address().port}`;
    self.stop = () => { server.closeAllConnections(); server.close(); };
    r(self);
  }));
}
module.exports = { start, sample };
