'use strict';
const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const IS_WIN = process.platform === 'win32';
const MAX_OUTPUT_BYTES = 64 * 1024;
const COMPILE_TIMEOUT_MS = 8000;

const SUPPORTED_LANGUAGES = ['python', 'javascript', 'java', 'c', 'cpp'];

/*
 * Security model (see QA_TEST_REPORT.md, BUG-002)
 * ------------------------------------------------
 * Student code is hostile input. Every run happens in a fresh temp folder, in
 * a child process with a cleaned environment, a time limit and an output cap.
 * On top of that:
 *  - JavaScript runs under Node's permission model (it can read only its own
 *    temp folder; no writes, child processes, workers or addons), with code
 *    generation from strings disabled, inside a vm context that never holds a
 *    host object.
 *  - Python needs 3.8 or later: an audit hook blocks file access outside the
 *    temp folder, process launching, sockets, ctypes and introspection.
 *  - C, C++ and Java compile to programs that cannot be restricted this way,
 *    so they are off unless CODE_RUNNER_ALLOW_UNSANDBOXED=1. Set that only on
 *    a private machine, or when the whole portal runs inside a container or VM
 *    that is itself the sandbox.
 * None of this is as strong as an OS-level sandbox (container, VM, nsjail).
 * For a public deployment, run the portal inside one.
 */
const ALLOW_UNSANDBOXED = process.env.CODE_RUNNER_ALLOW_UNSANDBOXED === '1';
const UNSANDBOXED_NOTE = 'Disabled on this server: compiled programs cannot be sandboxed here. ' +
  'An administrator can enable it with CODE_RUNNER_ALLOW_UNSANDBOXED=1 on an isolated host.';

function buildSanitizedEnv(workDir) {
  const env = {
    PATH: process.env.PATH || '',
    HOME: workDir,
    TMP: workDir,
    TEMP: workDir
  };
  if (IS_WIN) {
    if (process.env.SystemRoot) env.SystemRoot = process.env.SystemRoot;
    if (process.env.COMSPEC) env.COMSPEC = process.env.COMSPEC;
    if (process.env.WINDIR) env.WINDIR = process.env.WINDIR;
  }
  return env;
}

function probeBinary(bin, args = ['--version']) {
  try {
    const res = spawnSync(bin, args, {
      encoding: 'utf8',
      timeout: 3000,
      windowsHide: true
    });
    if (res.error) return null;
    if (res.status === 0 || (res.stderr && res.stderr.trim()) || (res.stdout && res.stdout.trim())) {
      const line = String(res.stdout || res.stderr || '').split(/\r?\n/)[0].trim();
      return { bin, version: line || 'available' };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Finds a Python interpreter, preferring one recent enough for the audit-hook
 * sandbox (3.8+). PYTHON_BIN wins when set. On Windows the `py` launcher is
 * tried too, because `python` on PATH is often an older install.
 */
function detectPython() {
  const candidates = process.env.PYTHON_BIN
    ? [[process.env.PYTHON_BIN, []]]
    : [['python3', []], ['python', []], ...(IS_WIN ? [['py', ['-3']]] : [])];
  let oldest = null;
  for (const [bin, prefix] of candidates) {
    const probe = probeBinary(bin, [...prefix, '--version']);
    const m = probe && /Python (\d+)\.(\d+)/.exec(probe.version);
    if (!m) continue;
    const found = { bin, prefixArgs: prefix, version: probe.version, major: +m[1], minor: +m[2] };
    if (found.major > 3 || (found.major === 3 && found.minor >= 8)) return { ...found, sandboxed: true };
    oldest = oldest || found;
  }
  return oldest ? { ...oldest, sandboxed: false } : null;
}

let cachedRuntimes = null;
function detectRuntimes(force = false) {
  if (cachedRuntimes && !force) return cachedRuntimes;

  const py = detectPython();
  const gccProbe = probeBinary(process.env.GCC_BIN || 'gcc', ['--version']);
  const gppProbe = probeBinary(process.env.GPP_BIN || 'g++', ['--version']);
  const javacProbe = probeBinary(process.env.JAVAC_BIN || 'javac', ['-version']);
  const javaProbe = probeBinary(process.env.JAVA_BIN || 'java', ['-version']);

  // A compiled language is offered only when it is installed AND the admin
  // accepted that it runs without a sandbox.
  const native = (probe, missing) => ({
    available: !!probe && ALLOW_UNSANDBOXED,
    version: !probe ? missing : (ALLOW_UNSANDBOXED ? probe.version : UNSANDBOXED_NOTE)
  });

  let pyVersion = 'Python not found on host';
  if (py && py.sandboxed) pyVersion = py.version;
  else if (py) {
    pyVersion = ALLOW_UNSANDBOXED
      ? `${py.version} (unsandboxed)`
      : `${py.version} is too old to sandbox. Install Python 3.8 or later, or point PYTHON_BIN at it.`;
  }

  cachedRuntimes = {
    javascript: {
      available: true,
      mode: 'permission-model-child-vm',
      label: 'JavaScript (Node.js)',
      version: `Node.js ${process.version}`
    },
    python: {
      available: !!py && (py.sandboxed || ALLOW_UNSANDBOXED),
      bin: py?.bin || 'python',
      prefixArgs: py?.prefixArgs || [],
      sandboxed: !!py?.sandboxed,
      mode: py?.sandboxed ? 'audit-hook-child-process' : 'unsandboxed-child-process',
      label: 'Python 3',
      version: pyVersion
    },
    c: {
      ...native(gccProbe, 'GCC compiler not installed on host'),
      bin: gccProbe?.bin || 'gcc',
      mode: 'unsandboxed-child-process',
      label: 'C (GCC)'
    },
    cpp: {
      ...native(gppProbe, 'G++ compiler not installed on host'),
      bin: gppProbe?.bin || 'g++',
      mode: 'unsandboxed-child-process',
      label: 'C++ (G++)'
    },
    java: {
      ...native(javacProbe && javaProbe ? javacProbe : null, 'JDK (javac/java) not installed on host'),
      javacBin: javacProbe?.bin || 'javac',
      javaBin: javaProbe?.bin || 'java',
      mode: 'unsandboxed-child-process',
      label: 'Java (JDK)'
    }
  };
  return cachedRuntimes;
}

function killProcessTree(child) {
  if (!child || !child.pid) return;
  try {
    if (IS_WIN) {
      spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true, timeout: 2500 });
    } else {
      try { process.kill(-child.pid, 'SIGKILL'); } catch { child.kill('SIGKILL'); }
    }
  } catch {
    try { child.kill('SIGKILL'); } catch { /* already exited */ }
  }
}

function runChildProcess(bin, args, { cwd, stdin = '', timeoutMs = 2000 }) {
  return new Promise((resolve) => {
    const start = Date.now();
    let stdout = '';
    let stderr = '';
    let stdoutBytes = 0;
    let stderrBytes = 0;
    let timedOut = false;
    let outputExceeded = false;
    let settled = false;

    const child = spawn(bin, args, {
      cwd,
      env: buildSanitizedEnv(cwd),
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
      detached: !IS_WIN
    });

    const finish = (code, signal) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        code,
        signal,
        stdout,
        stderr,
        timedOut,
        outputExceeded,
        elapsedMs: Date.now() - start
      });
    };

    const timer = setTimeout(() => {
      timedOut = true;
      killProcessTree(child);
      finish(-1, 'SIGKILL');
    }, timeoutMs);

    child.stdout.on('data', (chunk) => {
      stdoutBytes += chunk.length;
      if (stdoutBytes <= MAX_OUTPUT_BYTES) {
        stdout += chunk.toString('utf8');
      } else if (!outputExceeded) {
        outputExceeded = true;
        stderr += '\nOutput limit exceeded (64 KB).';
        killProcessTree(child);
      }
    });

    child.stderr.on('data', (chunk) => {
      stderrBytes += chunk.length;
      if (stderrBytes <= MAX_OUTPUT_BYTES) {
        stderr += chunk.toString('utf8');
      }
    });

    child.on('error', (err) => {
      stderr += err.message;
      finish(-1, null);
    });

    child.on('close', (code, signal) => finish(code, signal));

    try {
      if (stdin) child.stdin.write(String(stdin));
      child.stdin.end();
    } catch { /* stream may close immediately */ }
  });
}

// Runner files copied into each submission's temp folder (see sandbox/).
const SANDBOX_DIR = path.join(__dirname, 'sandbox');
const JS_RUNNER = fs.readFileSync(path.join(SANDBOX_DIR, 'js_runner.js'), 'utf8');
const JS_PRELUDE = fs.readFileSync(path.join(SANDBOX_DIR, 'js_prelude.js'), 'utf8');
const PY_RUNNER = fs.readFileSync(path.join(SANDBOX_DIR, 'py_runner.py'), 'utf8');
const JS_HEAP_MB = 128;

function extractJavaClassName(sourceCode) {
  const m = String(sourceCode || '').match(/public\s+class\s+([A-Za-z_][A-Za-z0-9_]*)/);
  if (m) return m[1];
  const anyClass = String(sourceCode || '').match(/class\s+([A-Za-z_][A-Za-z0-9_]*)/);
  return anyClass ? anyClass[1] : 'Main';
}

function normalizeOutput(str) {
  return String(str || '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map(line => line.replace(/[ \t]+$/g, ''))
    .join('\n')
    .trimEnd();
}

async function prepareExecution(language, sourceCode, workDir) {
  const runtimes = detectRuntimes();
  const rt = runtimes[language];
  if (!rt || !rt.available) {
    return {
      ok: false,
      status: 'runner_unavailable',
      error: `${rt?.label || language} execution runtime is not installed on this server host (${rt?.version || 'missing'}).`
    };
  }

  if (language === 'javascript') {
    fs.writeFileSync(path.join(workDir, 'solution.js'), String(sourceCode || ''), 'utf8');
    fs.writeFileSync(path.join(workDir, '__runner.js'), JS_RUNNER, 'utf8');
    fs.writeFileSync(path.join(workDir, '__prelude.js'), JS_PRELUDE, 'utf8');
    return {
      ok: true,
      bin: process.execPath,
      args: [
        '--permission', `--allow-fs-read=${workDir}`,
        '--disallow-code-generation-from-strings',
        `--max-old-space-size=${JS_HEAP_MB}`,
        '__runner.js'
      ]
    };
  }

  if (language === 'python') {
    fs.writeFileSync(path.join(workDir, 'solution.py'), String(sourceCode || ''), 'utf8');
    fs.writeFileSync(path.join(workDir, '__runner.py'), PY_RUNNER, 'utf8');
    // -I: ignore PYTHON* variables and user site-packages; -B: write no .pyc files.
    const args = [...(rt.prefixArgs || []), '-I', '-B', '__runner.py'];
    if (!rt.sandboxed) args.push('--unsandboxed'); // only reachable with CODE_RUNNER_ALLOW_UNSANDBOXED=1
    return { ok: true, bin: rt.bin, args };
  }

  if (language === 'c') {
    const src = path.join(workDir, 'main.c');
    const out = path.join(workDir, IS_WIN ? 'main.exe' : 'main');
    fs.writeFileSync(src, String(sourceCode || ''), 'utf8');
    const comp = await runChildProcess(rt.bin, ['-O2', '-std=c11', 'main.c', '-o', path.basename(out), '-lm'], {
      cwd: workDir,
      timeoutMs: COMPILE_TIMEOUT_MS
    });
    if (comp.timedOut || comp.code !== 0) {
      return {
        ok: false,
        status: 'compile_error',
        error: comp.stderr || comp.stdout || 'C compilation failed.'
      };
    }
    return { ok: true, bin: out, args: [] };
  }

  if (language === 'cpp') {
    const src = path.join(workDir, 'main.cpp');
    const out = path.join(workDir, IS_WIN ? 'main.exe' : 'main');
    fs.writeFileSync(src, String(sourceCode || ''), 'utf8');
    const comp = await runChildProcess(rt.bin, ['-O2', '-std=c++17', 'main.cpp', '-o', path.basename(out)], {
      cwd: workDir,
      timeoutMs: COMPILE_TIMEOUT_MS
    });
    if (comp.timedOut || comp.code !== 0) {
      return {
        ok: false,
        status: 'compile_error',
        error: comp.stderr || comp.stdout || 'C++ compilation failed.'
      };
    }
    return { ok: true, bin: out, args: [] };
  }

  if (language === 'java') {
    const className = extractJavaClassName(sourceCode);
    const fileName = `${className}.java`;
    fs.writeFileSync(path.join(workDir, fileName), String(sourceCode || ''), 'utf8');
    const comp = await runChildProcess(rt.javacBin, [fileName], {
      cwd: workDir,
      timeoutMs: COMPILE_TIMEOUT_MS
    });
    if (comp.timedOut || comp.code !== 0) {
      return {
        ok: false,
        status: 'compile_error',
        error: comp.stderr || comp.stdout || 'Java compilation failed.'
      };
    }
    return { ok: true, bin: rt.javaBin, args: ['-Xmx128m', '-cp', '.', className] };
  }

  return { ok: false, status: 'runner_unavailable', error: `Unsupported language: ${language}` };
}

async function evaluateTestCases({ language, sourceCode, testCases, timeLimitMs = 2000 }) {
  if (!SUPPORTED_LANGUAGES.includes(language)) {
    return {
      status: 'runner_unavailable',
      passedCases: 0,
      totalCases: testCases.length,
      executionTimeMs: 0,
      stdout: '',
      stderr: `Unsupported language "${language}".`,
      testResults: []
    };
  }
  if (!String(sourceCode || '').trim()) {
    return {
      status: 'compile_error',
      passedCases: 0,
      totalCases: testCases.length,
      executionTimeMs: 0,
      stdout: '',
      stderr: 'Source code cannot be empty.',
      testResults: []
    };
  }

  const clampedTime = Math.min(10000, Math.max(500, Number(timeLimitMs || 2000)));
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'meskc-sandbox-'));

  try {
    const prep = await prepareExecution(language, sourceCode, workDir);
    if (!prep.ok) {
      return {
        status: prep.status,
        passedCases: 0,
        totalCases: testCases.length,
        executionTimeMs: 0,
        stdout: '',
        stderr: prep.error,
        testResults: []
      };
    }

    const testResults = [];
    let passedCases = 0;
    let maxTime = 0;
    let firstStdout = '';
    let firstStderr = '';
    let hasTle = false;
    let hasRuntimeErr = false;

    for (let i = 0; i < testCases.length; i++) {
      const tc = testCases[i];
      const run = await runChildProcess(prep.bin, prep.args, {
        cwd: workDir,
        stdin: tc.input_data || '',
        timeoutMs: clampedTime
      });

      maxTime = Math.max(maxTime, run.elapsedMs);
      if (i === 0) {
        firstStdout = run.stdout;
        firstStderr = run.stderr;
      }

      const actualNorm = normalizeOutput(run.stdout);
      const expectedNorm = normalizeOutput(tc.expected_output);

      let tcStatus = 'wrong_answer';
      let passed = false;

      if (run.timedOut) {
        tcStatus = 'time_limit_exceeded';
        hasTle = true;
      } else if (run.code !== 0 || run.outputExceeded) {
        tcStatus = 'runtime_error';
        hasRuntimeErr = true;
      } else if (actualNorm === expectedNorm) {
        tcStatus = 'passed';
        passed = true;
        passedCases++;
      }

      testResults.push({
        test_case_id: tc.id || i + 1,
        index: i + 1,
        is_sample: !!tc.is_sample,
        is_hidden: !!tc.is_hidden,
        weight: Number(tc.weight || 1),
        passed,
        status: tcStatus,
        execution_time_ms: run.elapsedMs,
        input: tc.is_hidden ? null : (tc.input_data || ''),
        expected_output: tc.is_hidden ? null : expectedNorm,
        actual_output: tc.is_hidden ? null : actualNorm,
        stderr: tc.is_hidden ? (run.stderr ? 'Runtime error on hidden test case' : '') : run.stderr
      });
    }

    let overall = 'wrong_answer';
    if (passedCases === testCases.length && testCases.length > 0) overall = 'accepted';
    else if (passedCases > 0) overall = 'partial';
    else if (hasTle) overall = 'time_limit_exceeded';
    else if (hasRuntimeErr) overall = 'runtime_error';

    return {
      status: overall,
      passedCases,
      totalCases: testCases.length,
      executionTimeMs: maxTime,
      stdout: firstStdout,
      stderr: firstStderr,
      testResults
    };
  } finally {
    fs.rm(workDir, { recursive: true, force: true }, () => {});
  }
}

module.exports = {
  SUPPORTED_LANGUAGES,
  detectRuntimes,
  evaluateTestCases,
  normalizeOutput
};
