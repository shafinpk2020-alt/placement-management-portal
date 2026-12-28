import { connection, reached, lost, doubtful } from './connection.js';

const TOKEN_KEY = 'meskc.token';

export const token = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY)
};

/*
 * What to do when the server says the session is gone (401). app.js sets this
 * to sign the user out of the page once and show the login screen. Only a 401
 * for the token currently stored counts: a slow reply to a request made with
 * an older token must not sign out a fresh login.
 */
let unauthorizedHandler = null;
export function onUnauthorized(fn) { unauthorizedHandler = fn; }
function sessionEnded(usedToken) {
  if (!usedToken || usedToken !== token.get()) return;
  token.clear();
  if (unauthorizedHandler) unauthorizedHandler();
  else location.hash = '#/login';
}

/* What went wrong when a request did not succeed:
     offline   no network          network   network, but the portal did not answer
     timeout   no answer in time   server    the portal answered with a fault of its own
     busy      too many requests   refused   the portal answered no, and said why        */
class ApiError extends Error {
  constructor(message, status, payload, kind = 'refused') {
    super(message);
    this.status = status;
    this.payload = payload;
    this.kind = kind;
  }
  /** True when the portal never answered, or answered with a fault of its own. */
  get unanswered() { return ['offline', 'network', 'timeout', 'server', 'busy'].includes(this.kind); }
}

/* How long to wait. Saving can include an AI answer, which the server itself
   allows a minute for; files can be large and the line slow. */
const LIMIT = { read: 20000, write: 90000, file: 180000 };

/* A write that got no answer may still have reached the server, so nothing
   here may say it was, or was not, saved unless that is certain. */
const TEXTS = {
  offline: ['You are offline. This loads by itself when the connection is back.', 'You are offline. Check that this was saved, then try again. What you typed is still here.'],
  unsent: ['', 'You are offline, so this was not saved. What you typed is still here. Try again when the connection is back.'],
  network: ['The portal cannot be reached right now. This loads by itself when it is back.', 'The portal did not answer, so this may not have been saved. What you typed is still here. Check, then try again.'],
  timeout: ['The portal is taking too long to answer. Try again in a moment.', 'The portal took too long to answer, so this may or may not have been saved. Check before you try again.'],
  server: ['The portal had a problem and could not load this. Try again in a moment.', 'The portal had a problem and could not finish this. Try again in a moment.'],
  busy: ['Too many requests in a short time. Wait a minute, then try again.', 'Too many requests in a short time. Wait a minute, then try again.']
};
const problem = (kind, write, status = 0, payload = null) => new ApiError(TEXTS[kind][write ? 1 : 0], status, payload, kind === 'unsent' ? 'offline' : kind);

/** The words to show for any error. The browser's own, such as "Failed to fetch", never reach the page. */
export function errorText(e, otherwise = 'Something went wrong. Try again.') {
  if (e instanceof ApiError) return e.message || otherwise;
  if (e?.name === 'AbortError') return TEXTS.timeout[0];
  if (/fetch|import|network|load failed|module script/i.test(e?.message || '')) return TEXTS[navigator.onLine === false ? 'offline' : 'network'][0];
  return e?.message || otherwise;
}

/* What the page asked for and did not get, so app.js can load it again once
   the portal is back. Lists that try again themselves are left out. */
export const missed = { hash: null };

/**
 * One request, from start to the last byte: `read` takes the Response and its
 * result is returned. Every failure becomes an ApiError of the right kind.
 */
export async function send(url, { method = 'GET', headers = {}, body, limit, background, tentative, read }) {
  const write = method !== 'GET';
  const wasOffline = navigator.onLine === false;
  const stop = new AbortController();
  let late = false;
  const clock = setTimeout(() => { late = true; stop.abort(); }, limit || (body instanceof FormData ? LIMIT.file : write ? LIMIT.write : LIMIT.read));
  try {
    const res = await fetch(url, { method, headers, body, signal: stop.signal });
    // A proxy in front of the portal answers for it when it is down.
    if ([502, 503, 504].includes(res.status) && !(res.headers.get('content-type') || '').includes('json')) { doubtful(); throw problem('server', write, res.status); }
    reached();
    return await read(res);
  } catch (e) {
    if (e instanceof ApiError) throw e;
    if (late) doubtful(); else if (!tentative) lost();
    if (!write && !background && !tentative) missed.hash = location.hash;
    if (late) throw problem('timeout', write);
    if (navigator.onLine !== false) throw problem('network', write);
    throw problem(write && wasOffline ? 'unsent' : 'offline', write);
  } finally { clearTimeout(clock); }
}

/** The error for an answer that is not a success, in the portal's own words where it gave any. */
function refusal(res, data, write, fallback) {
  if (res.status === 429) return new ApiError(data?.error || TEXTS.busy[0], 429, data, 'busy');
  if (res.status >= 500) return new ApiError(data?.error || TEXTS.server[write ? 1 : 0], res.status, data, 'server');
  return new ApiError(data?.error || fallback, res.status, data);
}

const pause = (ms) => new Promise(r => setTimeout(r, ms));
/* Requests on their way. The same one asked for twice is sent once: a double
   click saves once, and two parts of a page share one answer. */
const reading = new Map();
const writing = new Map();
const copy = (v) => (v && typeof v === 'object' && !(v instanceof Response) ? structuredClone(v) : v);
const formKey = (fd) => JSON.stringify([...fd].map(([k, v]) => [k, v instanceof File ? [v.name, v.size, v.lastModified] : v]));

async function once(method, path, body, opts) {
  const headers = {};
  const t = token.get();
  if (t) headers.Authorization = `Bearer ${t}`;
  const write = method !== 'GET';
  let payload = body;
  if (body && !(body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  return send(`/api${path}`, {
    method, headers, body: payload, limit: opts.limit, background: opts.background, tentative: opts.tentative,
    async read(res) {
      if (res.status === 401 && !opts.quiet) sessionEnded(t);
      const type = res.headers.get('content-type') || '';
      if (!type.includes('application/json')) {
        if (!res.ok) throw refusal(res, null, write, 'Request failed.');
        return res;
      }
      const data = await res.json();
      if (!res.ok) throw refusal(res, data, write, 'Request failed.');
      return data;
    }
  });
}

function request(method, path, body, opts = {}) {
  if (method === 'GET') {
    const going = reading.get(path);
    if (going) return going.then(copy);
    // Loading is safe to repeat, so a brief drop is tried once more, unseen.
    const up = connection.state === 'online';
    const run = once(method, path, null, { ...opts, tentative: up }).catch(async (e) => {
      if (!up || !(['network', 'offline'].includes(e.kind) || [502, 503, 504].includes(e.status))) throw e;
      await pause(700);
      return once(method, path, null, opts);
    }).finally(() => { if (reading.get(path) === run) reading.delete(path); });
    reading.set(path, run);
    return run;
  }
  // Saving is never repeated by itself. Anything read before it is out of date.
  reading.clear();
  const key = `${method} ${path} ${token.get() ? 1 : 0} ${body instanceof FormData ? formKey(body) : JSON.stringify(body ?? null)}`;
  const going = writing.get(key);
  if (going) return going.then(copy);
  const run = once(method, path, body, opts).finally(() => { writing.delete(key); reading.clear(); });
  writing.set(key, run);
  return run;
}

/** An authenticated file as a Blob. */
async function file(url, fallback, opts = {}) {
  const used = token.get();
  return send(url, {
    headers: used ? { Authorization: `Bearer ${used}` } : {}, limit: LIMIT.file, background: true, ...opts,
    async read(res) {
      if (res.status === 401) sessionEnded(used);
      if (!res.ok) throw refusal(res, await res.json().catch(() => null), false, fallback);
      return res.blob();
    }
  });
}

/** Sends a file with progress from 0 to 1, which fetch cannot do. */
export function uploadForm(url, fd, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const used = token.get();
    xhr.open('POST', url);
    xhr.setRequestHeader('Authorization', `Bearer ${used}`);
    xhr.responseType = 'json';
    xhr.timeout = LIMIT.file * 2;
    if (onProgress) xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(e.loaded / e.total); };
    xhr.onerror = () => { lost(); reject(new ApiError('The upload was interrupted. Check your connection and try again.', 0, null, navigator.onLine === false ? 'offline' : 'network')); };
    xhr.ontimeout = () => { doubtful(); reject(problem('timeout', true)); };
    xhr.onload = () => {
      reached();
      if (xhr.status === 401) sessionEnded(used);
      if (xhr.status >= 200 && xhr.status < 300) resolve(xhr.response || {});
      else reject(refusal(xhr, xhr.response, true, 'The upload failed. Try again.'));
    };
    xhr.send(fd);
  });
}

export const api = {
  get:   (p, o)    => request('GET', p, null, o),
  post:  (p, b, o) => request('POST', p, b, o),
  put:   (p, b, o) => request('PUT', p, b, o),
  patch: (p, b, o) => request('PATCH', p, b, o),
  del:   (p, o)    => request('DELETE', p, null, o),

  /** Multipart upload — used for resumes. */
  upload: (p, f, field = 'resume') => {
    const fd = new FormData();
    fd.append(field, f);
    return request('POST', p, fd);
  },

  /** Multipart FormData submit — used for CMS resources with optional PDF. */
  uploadForm: (p, formData, method = 'POST') => request(method, p, formData),

  /** Like upload(), and reports progress from 0 to 1. */
  uploadWithProgress: (p, f, field, onProgress) => {
    const fd = new FormData();
    fd.append(field, f);
    return uploadForm(`/api${p}`, fd, onProgress);
  },

  /** An authenticated file (an image or a PDF) as a Blob, for showing in the page. */
  blob: (p, opts) => file(`/api${p}`, 'Could not load the file.', opts),
  /** The same for a full address the server gave. */
  blobAt: (url, opts) => file(url, 'Could not load the file.', opts),

  /** Trigger a browser download for an authenticated endpoint. */
  async download(p, filename) {
    const blob = await file(`/api${p}`, 'Download failed.');
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename || 'download';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }
};

export { ApiError };
