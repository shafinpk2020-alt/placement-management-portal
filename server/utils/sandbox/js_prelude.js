/*
 * Runs INSIDE the student's vm context, before the student's code.
 *
 * It builds console, require('fs'), require('readline') and process from
 * objects that belong to the sandbox itself. The host hands in only two output
 * functions and the input as a plain string. They stay in this closure and are
 * never passed anywhere, so student code never holds a host object (a host
 * object's .constructor is the host's Function, the classic way out of vm).
 *
 * Returns a frozen control object the runner uses after the student's code:
 *   describe(err) -> 'exit:<code>' or 'error:<text>'  (always a string)
 *   flush()       -> delivers stdin events registered by the student's code
 */
(function install(hostOut, hostErr, stdinData) {
  'use strict';

  // Captured now, before student code can replace any of them.
  const getOwn = Object.getOwnPropertyDescriptor;
  const keysOf = Object.keys;
  const isArray = Array.isArray;
  const freeze = Object.freeze;
  const toStr = String;
  const MapCtor = Map;
  const SetCtor = Set;
  const ErrorCtor = Error;
  const DateCtor = Date;
  const RegExpCtor = RegExp;
  const EXIT = Symbol('exit');

  const write = (s) => { hostOut(toStr(s)); };
  const writeErr = (s) => { hostErr(toStr(s)); };

  /* ---- A small util.inspect look-alike for console.log ---- */
  const IDENT = /^[A-Za-z_$][\w$]*$/;
  function quote(s) { return "'" + s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n') + "'"; }
  function inspect(v, depth, seen) {
    if (v === null) return 'null';
    const t = typeof v;
    if (t === 'string') return depth === 0 ? v : quote(v);
    if (t === 'number') return Object.is(v, -0) ? '-0' : toStr(v);
    if (t === 'bigint') return toStr(v) + 'n';
    if (t === 'undefined' || t === 'boolean') return toStr(v);
    if (t === 'symbol') return v.toString();
    if (t === 'function') return v.name ? `[Function: ${v.name}]` : '[Function (anonymous)]';
    if (seen.indexOf(v) !== -1) return '[Circular]';
    if (v instanceof ErrorCtor) return toStr(v.stack || v);
    if (v instanceof DateCtor) return isNaN(v) ? 'Invalid Date' : v.toISOString();
    if (v instanceof RegExpCtor) return toStr(v);
    if (depth > 2) return isArray(v) ? '[Array]' : '[Object]';
    const next = seen.concat([v]);
    const sub = (x) => inspect(x, depth + 1, next);
    if (isArray(v)) {
      if (!v.length) return '[]';
      const items = [];
      for (let i = 0; i < v.length && i < 100; i++) items.push(sub(v[i]));
      if (v.length > 100) items.push(`... ${v.length - 100} more items`);
      return `[ ${items.join(', ')} ]`;
    }
    if (v instanceof MapCtor) {
      const items = [];
      v.forEach((val, key) => items.push(`${sub(key)} => ${sub(val)}`));
      return `Map(${v.size}) ${items.length ? `{ ${items.join(', ')} }` : '{}'}`;
    }
    if (v instanceof SetCtor) {
      const items = [];
      v.forEach((val) => items.push(sub(val)));
      return `Set(${v.size}) ${items.length ? `{ ${items.join(', ')} }` : '{}'}`;
    }
    const keys = keysOf(v);
    if (!keys.length) return '{}';
    const parts = keys.map((k) => `${IDENT.test(k) ? k : quote(k)}: ${sub(v[k])}`);
    return `{ ${parts.join(', ')} }`;
  }
  function formatArgs(args) {
    let rest = args;
    let head = '';
    if (typeof args[0] === 'string' && args.length > 1 && args[0].indexOf('%') !== -1) {
      let i = 1;
      head = args[0].replace(/%[sdifjoOc%]/g, (m) => {
        if (m === '%%') return '%';
        if (i >= args.length) return m;
        const a = args[i++];
        if (m === '%s') return typeof a === 'string' ? a : inspect(a, 1, []);
        if (m === '%d' || m === '%i') return toStr(m === '%i' ? parseInt(a, 10) : Number(a));
        if (m === '%f') return toStr(parseFloat(a));
        if (m === '%j') { try { return JSON.stringify(a); } catch (_) { return '[Circular]'; } }
        if (m === '%c') return '';
        return inspect(a, 1, []);
      });
      rest = args.slice(i);
      return [head].concat(rest.map((a) => inspect(a, 0, []))).join(' ');
    }
    return rest.map((a) => inspect(a, 0, [])).join(' ');
  }

  const consoleShim = freeze({
    log: (...a) => write(formatArgs(a) + '\n'),
    info: (...a) => write(formatArgs(a) + '\n'),
    debug: (...a) => write(formatArgs(a) + '\n'),
    dir: (...a) => write(formatArgs(a) + '\n'),
    table: (...a) => write(formatArgs(a) + '\n'),
    error: (...a) => writeErr(formatArgs(a) + '\n'),
    warn: (...a) => writeErr(formatArgs(a) + '\n'),
    trace: (...a) => writeErr(formatArgs(a) + '\n')
  });

  /* ---- stdin: fs.readFileSync(0), readline, process.stdin events ---- */
  const lines = stdinData.split(/\r?\n/);
  if (lines.length && lines[lines.length - 1] === '') lines.pop();

  const fsShim = freeze({
    readFileSync(file) {
      if (file === 0 || file === '/dev/stdin') return stdinData;
      throw new ErrorCtor('Sandbox policy: file system access is restricted.');
    }
  });

  const pending = []; // callbacks to run once the student's synchronous code has finished
  const readlineShim = freeze({
    createInterface() {
      const handlers = { line: [], close: [] };
      let closed = false;
      const rl = {
        on(ev, cb) { if (handlers[ev]) handlers[ev].push(cb); return rl; },
        once(ev, cb) { return rl.on(ev, cb); },
        close() {
          if (closed) return;
          closed = true;
          handlers.close.forEach((cb) => cb());
        },
        [Symbol.asyncIterator]: async function* iterate() { for (const l of lines) yield l; }
      };
      pending.push(() => {
        for (let i = 0; i < lines.length && !closed; i++) handlers.line.forEach((cb) => cb(lines[i]));
        rl.close();
      });
      return rl;
    }
  });

  const stdinHandlers = { data: [], end: [], readable: [] };
  let stdinRead = false;
  const stdinShim = freeze({
    fd: 0,
    on(ev, cb) { if (stdinHandlers[ev]) stdinHandlers[ev].push(cb); return stdinShim; },
    once(ev, cb) { return stdinShim.on(ev, cb); },
    setEncoding() { return stdinShim; },
    resume() { return stdinShim; },
    pause() { return stdinShim; },
    read() { if (stdinRead) return null; stdinRead = true; return stdinData; }
  });
  pending.push(() => {
    stdinHandlers.readable.forEach((cb) => cb());
    if (stdinData.length) stdinHandlers.data.forEach((cb) => cb(stdinData));
    stdinHandlers.end.forEach((cb) => cb());
  });

  function requireShim(mod) {
    if (mod === 'fs' || mod === 'node:fs') return fsShim;
    if (mod === 'readline' || mod === 'node:readline') return readlineShim;
    throw new ErrorCtor('Sandbox policy: module "' + toStr(mod) + '" is not permitted.');
  }

  const processShim = freeze({
    argv: freeze(['node', 'solution.js']),
    env: freeze({}),
    platform: 'sandbox',
    exit(code) { throw { [EXIT]: Number(code) || 0 }; },
    stdin: stdinShim,
    stdout: freeze({ write(s) { write(s); return true; } }),
    stderr: freeze({ write(s) { writeErr(s); return true; } })
  });

  const moduleShim = { exports: {} };
  globalThis.console = consoleShim;
  globalThis.require = requireShim;
  globalThis.process = processShim;
  globalThis.module = moduleShim;
  globalThis.exports = moduleShim.exports;

  function describe(err) {
    try {
      if (err !== null && typeof err === 'object') {
        const exit = getOwn(err, EXIT);
        if (exit && 'value' in exit) return 'exit:' + toStr(exit.value);
      }
      const stack = err !== null && (typeof err === 'object' || typeof err === 'function') ? err.stack : undefined;
      const text = typeof stack === 'string' ? stack : toStr(err);
      // Keep the student's frames; drop the runner's own and Node internals.
      const kept = text.split('\n').filter((l) => !/__runner|__prelude|node:/.test(l));
      return 'error:' + kept.join('\n');
    } catch (_) {
      return 'error:Error';
    }
  }

  function flush() {
    while (pending.length) pending.shift()();
  }

  return freeze({ describe, flush });
});
