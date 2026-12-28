'use strict';
/**
 * How to talk to each AI provider. Every adapter turns the same request into
 * that provider's own format, and its reply into { text, model, input, output }.
 * A reply that was cut short, refused or blocked throws an AiError instead.
 *
 * Keys come from the environment, travel only in a request header, and are
 * never logged, returned to a browser or put in an address.
 */
class AiError extends Error {
  constructor(reason, { status = 0, retry = false, wait = 0, usage = null } = {}) {
    super(reason);
    Object.assign(this, { reason, status, retry, wait, usage });
  }
}

const env = (name) => (process.env[name] || '').trim();

const PROVIDERS = {
  claude: { label: 'Anthropic Claude', key: 'ANTHROPIC_API_KEY', model: 'claude-opus-5-6', url: () => 'https://api.anthropic.com/v1/messages' },
  openai: { label: 'OpenAI', key: 'OPENAI_API_KEY', model: 'gpt-6.1-terra', url: () => 'https://api.openai.com/v1/responses' },
  gemini: { label: 'Google Gemini', key: 'GEMINI_API_KEY', model: 'gemini-3.8-flash', url: (m) => `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent` },
  // Any service with an OpenAI-style chat completions address, set in AI_API_URL.
  custom: { label: 'Custom AI service', key: 'AI_API_KEY', model: '', url: () => '' }
};
const NAMES = { anthropic: 'claude', google: 'gemini', 'openai-compatible': 'custom' };

/** US dollars per million tokens, [input, output], from the providers' price pages on 27 December 2026. */
const PRICES = {
  'claude-opus-5-6': [4, 20], 'claude-opus-5-5': [4, 20], 'claude-sonnet-5-6': [2, 10], 'claude-sonnet-5-5': [2, 10],
  'claude-haiku-5-5': [0.1, 0.5], 'claude-fable-5-2': [8, 40],
  'gpt-6.3-astra': [8, 40], 'gpt-6.2-astra': [8, 40], 'gpt-6-astra': [10, 50], 'gpt-6.2-sol': [2, 10], 'gpt-6.1-sol': [2, 10], 'gpt-6-sol': [2, 10],
  'gpt-6.1-terra': [1, 5], 'gpt-6-luna': [0.1, 0.5], 'gpt-5.6-sol': [5, 30], 'gpt-5.6-terra': [2, 12], 'gpt-5.6-luna': [0.2, 1.2],
  'gpt-5.5': [5, 30], 'gpt-5.4': [2.5, 15], 'gpt-5.4-mini': [0.75, 4.5], 'gpt-5.4-nano': [0.2, 1.25],
  'gemini-3.8-flash': [1.5, 7.5], 'gemini-3.7-flash': [1.5, 7.5], 'gemini-3.6-flash': [1.5, 7.5], 'gemini-2.5-flash': [0.3, 2.5]
};

/** The price in use: AI_PRICE_INPUT and AI_PRICE_OUTPUT when both are set, else the table, else null. */
function priceOf(model) {
  const own = [env('AI_PRICE_INPUT'), env('AI_PRICE_OUTPUT')];
  if (own.every(v => v !== '' && Number(v) >= 0)) return own.map(Number);
  return PRICES[model] || null;
}
function costOf(model, input, output) {
  const p = priceOf(model);
  return p && (input || output) ? ((input || 0) * p[0] + (output || 0) * p[1]) / 1e6 : null;
}

/** What .env asks for. `problem` says, without the key, why it cannot be used. */
function readConfig() {
  const shared = env('AI_API_KEY');
  let provider = env('AI_PROVIDER').toLowerCase();
  provider = NAMES[provider] || provider;
  if (!provider) {
    provider = Object.keys(PROVIDERS).find(p => p !== 'custom' && env(PROVIDERS[p].key))
      || (shared.startsWith('sk-ant-') ? 'claude' : shared.startsWith('AIza') ? 'gemini' : shared ? 'openai' : '');
  }
  const known = PROVIDERS[provider];
  // A provider's own variable wins, so three keys can sit side by side while AI_PROVIDER picks one.
  const apiKey = known ? env(known.key) || shared : '';
  const model = env('AI_MODEL') || known?.model || '';
  const url = env('AI_API_URL') || known?.url(model) || '';
  let problem = null;
  if (provider && !known) problem = 'AI_PROVIDER must be claude, openai, gemini or custom.';
  else if (apiKey && !model) problem = 'Set AI_MODEL to the name of the model to use.';
  else if (apiKey && !url) problem = 'Set AI_API_URL to the address of the AI service.';
  else if (apiKey && !safeUrl(url)) problem = 'AI_API_URL must start with https://.';
  return { provider, label: known?.label || '', apiKey, model, url, problem, configured: Boolean(apiKey && !problem) };
}
/** https only, so a key is never sent in the clear. Plain http is for a service on this computer. */
function safeUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' || (u.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname));
  } catch { return false; }
}

const isChat = (url) => /\/chat\/completions\/?(\?|$)/.test(url);
const jsonHint = (system, schema) => `${system}\n\nReply with one JSON object only, matching this JSON Schema:\n${JSON.stringify(schema)}`;

function chatCompletions(cfg, r) {
  return {
    headers: { Authorization: `Bearer ${cfg.apiKey}` },
    body: { model: cfg.model, response_format: { type: 'json_object' }, messages: [{ role: 'system', content: jsonHint(r.system, r.schema) }, { role: 'user', content: r.input }] },
    read(d) {
      const c = d?.choices?.[0];
      const usage = { model: d?.model, input: d?.usage?.prompt_tokens, output: d?.usage?.completion_tokens };
      if (c?.finish_reason === 'length') throw new AiError('cut_short', { usage });
      if (c?.finish_reason === 'content_filter' || c?.message?.refusal) throw new AiError('refused', { usage });
      return { ...usage, text: c?.message?.content };
    }
  };
}

const ADAPTERS = {
  custom: chatCompletions,

  claude(cfg, r) {
    // Fable, Opus and Sonnet can hand a request their safety checks decline to another Claude model.
    const spare = /^claude-(opus|sonnet|fable)-5/.test(cfg.model);
    const five = /^claude-(opus|sonnet|haiku|fable)-5/.test(cfg.model);
    return {
      headers: { 'x-api-key': cfg.apiKey, 'anthropic-version': '2026-10-21', ...(spare ? { 'anthropic-beta': 'server-side-fallback-2026-07-01' } : {}) },
      body: {
        model: cfg.model, max_tokens: r.maxTokens, system: r.system, messages: [{ role: 'user', content: r.input }],
        output_config: { ...(five ? { effort: 'low' } : {}), format: { type: 'json_schema', schema: r.schema } },
        ...(spare ? { fallbacks: 'default' } : {})
      },
      read(d) {
        const u = d?.usage || {};
        const usage = { model: d?.model, input: (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0), output: u.output_tokens };
        if (d?.stop_reason !== 'end_turn') throw new AiError({ refusal: 'refused', max_tokens: 'cut_short' }[d?.stop_reason] || 'bad_response', { usage });
        return { ...usage, text: (d.content || []).filter(b => b?.type === 'text').pop()?.text };
      }
    };
  },

  openai(cfg, r) {
    if (isChat(cfg.url)) return chatCompletions(cfg, r);
    return {
      headers: { Authorization: `Bearer ${cfg.apiKey}` },
      body: {
        model: cfg.model, store: false, max_output_tokens: r.maxTokens,
        input: [{ role: 'system', content: r.system }, { role: 'user', content: r.input }],
        text: { format: { type: 'json_schema', name: 'reply', schema: r.schema, strict: true } },
        ...(/^(gpt-[5-9]|o\d)/.test(cfg.model) ? { reasoning: { effort: 'low' } } : {})
      },
      read(d) {
        const usage = { model: d?.model, input: d?.usage?.input_tokens, output: d?.usage?.output_tokens };
        const parts = (d?.output || []).filter(o => o?.type === 'message').flatMap(o => o.content || []);
        if (parts.some(p => p?.type === 'refusal')) throw new AiError('refused', { usage });
        if (d?.status !== 'completed') throw new AiError({ max_output_tokens: 'cut_short', content_filter: 'refused' }[d?.incomplete_details?.reason] || 'bad_response', { usage });
        return { ...usage, text: parts.filter(p => p?.type === 'output_text').map(p => p.text).join('') };
      }
    };
  },

  gemini(cfg, r, plain) {
    return {
      headers: { 'x-goog-api-key': cfg.apiKey },
      body: {
        systemInstruction: { parts: [{ text: plain ? jsonHint(r.system, r.schema) : r.system }] },
        contents: [{ role: 'user', parts: [{ text: r.input }] }],
        generationConfig: {
          maxOutputTokens: r.maxTokens,
          ...(plain ? { responseMimeType: 'application/json' } : { responseFormat: { text: { mimeType: 'APPLICATION_JSON', schema: r.schema } } }),
          ...(/^gemini-[3-9]/.test(cfg.model) ? { thinkingConfig: { thinkingLevel: 'LOW' } } : {})
        }
      },
      read(d) {
        const u = d?.usageMetadata || {};
        const usage = { model: cfg.model, input: u.promptTokenCount, output: (u.candidatesTokenCount || 0) + (u.thoughtsTokenCount || 0) };
        const c = d?.candidates?.[0];
        if (!c || d?.promptFeedback?.blockReason) throw new AiError('refused', { usage });
        if (c.finishReason === 'MAX_TOKENS') throw new AiError('cut_short', { usage });
        if (c.finishReason !== 'STOP') throw new AiError(['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'RECITATION', 'SPII'].includes(c.finishReason) ? 'refused' : 'bad_response', { usage });
        return { ...usage, text: (c.content?.parts || []).filter(p => !p.thought).map(p => p.text || '').join('') };
      }
    };
  }
};

/** The reason behind an HTTP error, told from its status and the provider's error code. */
function errorFor(status, body, headers) {
  const code = `${body?.error?.type || ''} ${body?.error?.code || ''} ${body?.error?.status || ''}`.toLowerCase();
  const wait = Math.max(0, Number(headers.get('retry-after')) || 0) * 1000;
  if (/insufficient_quota|billing/.test(code) || status === 402) return new AiError('quota', { status });
  if (status === 429) return new AiError('rate_limited', { status, retry: true, wait });
  if (status === 401 || status === 403 || /api_key|authentication/.test(code)) return new AiError('auth', { status });
  if (status === 404) return new AiError('model', { status });
  if (status >= 500) return new AiError('unavailable', { status, retry: true, wait });
  return new AiError('rejected', { status });
}

async function send(cfg, call, signal) {
  let res;
  try {
    // A redirect would carry the key to another address, so it is an error.
    res = await fetch(cfg.url, { method: 'POST', redirect: 'error', signal, headers: { 'Content-Type': 'application/json', ...call.headers }, body: JSON.stringify(call.body) });
    const raw = await res.text();
    let data = null;
    try { data = JSON.parse(raw); } catch { /* handled below */ }
    if (!res.ok) throw errorFor(res.status, data, res.headers);
    if (!data) throw new AiError('bad_response', { status: res.status });
    return call.read(data);
  } catch (e) {
    if (e instanceof AiError) throw e;
    throw new AiError(signal.aborted ? 'timeout' : 'unavailable', { retry: !signal.aborted });
  }
}

const pause = (ms) => new Promise(r => setTimeout(r, ms));

/** One request, tried again once when the provider is busy. Everything shares one time limit. */
async function complete(cfg, request, timeoutMs) {
  const signal = AbortSignal.timeout(timeoutMs);
  const started = Date.now();
  const build = ADAPTERS[cfg.provider];
  let call = build(cfg, request);
  for (let attempt = 1; ; attempt++) {
    try {
      return await send(cfg, call, signal);
    } catch (e) {
      const wait = Math.max(e.wait, 700);
      if (attempt > 1 || Date.now() - started + wait > timeoutMs / 2) throw e;
      if (cfg.provider === 'gemini' && e.status === 400 && e.reason === 'rejected') call = build(cfg, request, true); // an older model without schema support
      else if (e.retry && e.wait <= 4000) await pause(wait);
      else throw e;
    }
  }
}

module.exports = { AiError, PROVIDERS, readConfig, priceOf, costOf, complete };
