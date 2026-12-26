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

class ApiError extends Error {
  constructor(message, status, payload) {
    super(message);
    this.status = status;
    this.payload = payload;
  }
}

async function request(method, path, body, opts = {}) {
  const headers = {};
  const t = token.get();
  if (t) headers.Authorization = `Bearer ${t}`;

  let payload = body;
  if (body && !(body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  const res = await fetch(`/api${path}`, { method, headers, body: payload });

  if (res.status === 401 && !opts.quiet) sessionEnded(t);

  const type = res.headers.get('content-type') || '';
  if (!type.includes('application/json')) {
    if (!res.ok) throw new ApiError('Request failed.', res.status, null);
    return res;
  }

  const data = await res.json();
  if (!res.ok) throw new ApiError(data.error || 'Request failed.', res.status, data);
  return data;
}

export const api = {
  get:   (p, o)    => request('GET', p, null, o),
  post:  (p, b, o) => request('POST', p, b, o),
  put:   (p, b, o) => request('PUT', p, b, o),
  patch: (p, b, o) => request('PATCH', p, b, o),
  del:   (p, o)    => request('DELETE', p, null, o),

  /** Multipart upload — used for resumes. */
  upload: (p, file, field = 'resume') => {
    const fd = new FormData();
    fd.append(field, file);
    return request('POST', p, fd);
  },

  /** Multipart FormData submit — used for CMS resources with optional PDF. */
  uploadForm: (p, formData, method = 'POST') => request(method, p, formData),

  /** Like upload(), and reports progress from 0 to 1. fetch cannot do that. */
  uploadWithProgress: (p, file, field, onProgress) => new Promise((resolve, reject) => {
    const fd = new FormData();
    fd.append(field, file);
    const xhr = new XMLHttpRequest();
    const used = token.get();
    xhr.open('POST', `/api${p}`);
    xhr.setRequestHeader('Authorization', `Bearer ${used}`);
    xhr.responseType = 'json';
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(e.loaded / e.total); };
    xhr.onerror = () => reject(new ApiError('The upload was interrupted. Check your connection and try again.', 0, null));
    xhr.onload = () => {
      if (xhr.status === 401) sessionEnded(used);
      if (xhr.status >= 200 && xhr.status < 300) resolve(xhr.response || {});
      else reject(new ApiError(xhr.response?.error || 'The upload failed. Try again.', xhr.status, xhr.response));
    };
    xhr.send(fd);
  }),

  /** An authenticated file (an image or a PDF) as a Blob, for showing in the page. */
  async blob(p) {
    const used = token.get();
    const res = await fetch(`/api${p}`, { headers: { Authorization: `Bearer ${used}` } });
    if (res.status === 401) sessionEnded(used);
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      throw new ApiError(d.error || 'Could not load the file.', res.status, d);
    }
    return res.blob();
  },

  /** Trigger a browser download for an authenticated endpoint. */
  async download(p, filename) {
    const used = token.get();
    const res = await fetch(`/api${p}`, { headers: { Authorization: `Bearer ${used}` } });
    if (res.status === 401) sessionEnded(used);
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      throw new ApiError(d.error || 'Download failed.', res.status, d);
    }
    const blob = await res.blob();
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
