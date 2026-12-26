'use strict';
/*
 * Runs in a child Node process started by codeRunner.js with:
 *   --permission --allow-fs-read=<this temp folder>
 *   --disallow-code-generation-from-strings --max-old-space-size=...
 * so even code that escaped the vm context could not read other files, write,
 * start processes or build new code from strings.
 */
const fs = require('fs');
const vm = require('vm');

const stdinData = fs.readFileSync(0, 'utf8');
const userCode = fs.readFileSync('./solution.js', 'utf8');
const preludeSource = fs.readFileSync('./__prelude.js', 'utf8');

// The only host values that enter the sandbox. They accept a string, return
// nothing and never throw, so nothing from the host can leak back through them.
function writeOut(s) { try { if (typeof s === 'string') process.stdout.write(s); } catch (_) { /* closed */ } }
function writeErr(s) { try { if (typeof s === 'string') process.stderr.write(s); } catch (_) { /* closed */ } }

// A global with no prototype: `this.constructor` inside finds the sandbox's
// own Object, never the host's. eval and new Function are disabled inside.
const context = vm.createContext(Object.create(null), {
  name: 'solution',
  codeGeneration: { strings: false, wasm: false }
});
const control = vm.runInContext(preludeSource, context, { filename: '__prelude.js' })(writeOut, writeErr, stdinData);

let exited = false;
function report(err) {
  if (exited) return;
  // Errors made by the host (a syntax error while compiling the student's
  // code) are host objects: print them here, never hand them to the sandbox.
  if (err instanceof Error) {
    writeErr(String(err.stack || err).split('\n').filter((l) => !/__runner|node:/.test(l)).join('\n') + '\n');
    process.exitCode = 1;
    return;
  }
  const r = control.describe(err);
  if (typeof r === 'string' && r.startsWith('exit:')) {
    exited = true;
    process.exitCode = Number(r.slice(5)) || 0;
    return;
  }
  writeErr((typeof r === 'string' ? r.slice(6) : 'Error') + '\n');
  process.exitCode = 1;
}

process.on('uncaughtException', report);
process.on('unhandledRejection', report);

try {
  vm.runInContext(userCode, context, { filename: 'solution.js', displayErrors: true });
  control.flush();
} catch (err) {
  report(err);
}
