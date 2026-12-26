import { setLabel, el, select, toast } from '../ui.js';

const LANG_LABELS = {
  python: 'Python 3',
  javascript: 'JavaScript (Node.js)',
  java: 'Java (JDK)',
  c: 'C (GCC)',
  cpp: 'C++ (G++)'
};

const KEYWORDS = {
  python: new Set([
    'False', 'None', 'True', 'and', 'as', 'assert', 'async', 'await', 'break', 'class',
    'continue', 'def', 'del', 'elif', 'else', 'except', 'finally', 'for', 'from', 'global',
    'if', 'import', 'in', 'is', 'lambda', 'nonlocal', 'not', 'or', 'pass', 'raise', 'return',
    'try', 'while', 'with', 'yield', 'print', 'len', 'range', 'int', 'str', 'list', 'dict', 'set', 'map'
  ]),
  javascript: new Set([
    'const', 'let', 'var', 'function', 'return', 'if', 'else', 'for', 'while', 'do', 'switch',
    'case', 'break', 'continue', 'try', 'catch', 'finally', 'throw', 'new', 'class', 'extends',
    'import', 'export', 'default', 'async', 'await', 'true', 'false', 'null', 'undefined',
    'console', 'require', 'Math', 'Number', 'String', 'Array', 'Object', 'Set', 'Map'
  ]),
  java: new Set([
    'public', 'private', 'protected', 'static', 'final', 'class', 'interface', 'extends',
    'implements', 'void', 'int', 'long', 'double', 'float', 'boolean', 'char', 'String',
    'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'break', 'continue', 'return',
    'new', 'import', 'package', 'try', 'catch', 'finally', 'throw', 'throws', 'true', 'false', 'null', 'System'
  ]),
  c: new Set([
    'int', 'long', 'float', 'double', 'char', 'void', 'const', 'static', 'struct', 'typedef',
    'enum', 'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'break', 'continue', 'return',
    'sizeof', 'include', 'define', 'printf', 'scanf', 'NULL'
  ]),
  cpp: new Set([
    'int', 'long', 'float', 'double', 'char', 'bool', 'void', 'auto', 'const', 'static', 'class',
    'struct', 'public', 'private', 'using', 'namespace', 'std', 'vector', 'string', 'map', 'set',
    'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'break', 'continue', 'return',
    'include', 'define', 'cin', 'cout', 'endl', 'true', 'false', 'nullptr'
  ])
};

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function highlightCode(code, lang) {
  const kw = KEYWORDS[lang] || KEYWORDS.javascript;
  const src = String(code || '');
  const tokenRe = /(\/\/[^\n]*|#[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;

  let out = '';
  let last = 0;
  let m;
  while ((m = tokenRe.exec(src)) !== null) {
    if (m.index > last) out += escapeHtml(src.slice(last, m.index));
    const tok = m[0];
    if ((lang === 'python' && tok.startsWith('#')) || tok.startsWith('//') || tok.startsWith('/*')) {
      out += `<span class="tok-com">${escapeHtml(tok)}</span>`;
    } else if (tok.startsWith('"') || tok.startsWith("'") || tok.startsWith('`')) {
      out += `<span class="tok-str">${escapeHtml(tok)}</span>`;
    } else if (/^\d/.test(tok)) {
      out += `<span class="tok-num">${escapeHtml(tok)}</span>`;
    } else if (kw.has(tok)) {
      out += `<span class="tok-kw">${escapeHtml(tok)}</span>`;
    } else {
      out += escapeHtml(tok);
    }
    last = m.index + tok.length;
  }
  if (last < src.length) out += escapeHtml(src.slice(last));
  return out + (src.endsWith('\n') ? ' ' : '');
}

/**
 * Self-hosted interactive online code editor with syntax highlighting,
 * line-number gutter, auto-indent, bracket pairing, and keyboard shortcuts.
 */
export function createCodeEditor({
  languages = ['python', 'javascript', 'java', 'c', 'cpp'],
  initialLanguage = 'python',
  starterMap = {},
  runtimes = {},
  onLanguageChange,
  onRun,
  onSubmit
}) {
  let currentLang = languages.includes(initialLanguage) ? initialLanguage : (languages[0] || 'python');
  const codeByLang = { ...starterMap };
  let isLight = false;
  // Below 16px, an iPhone zooms the page when the code is touched.
  let fontSize = matchMedia('(max-width: 860px), (pointer: coarse)').matches ? 16 : 13.5;

  const langSel = select('language', languages.map(l => {
    const ok = runtimes[l]?.available !== false;
    return [l, `${LANG_LABELS[l] || l}${ok ? '' : ' (Compiler not installed)'}`];
  }), currentLang, { style: { width: 'auto', minWidth: '185px' } });

  const rtBadge = el('span.tiny.mono');
  function updateRuntimeBadge() {
    const rt = runtimes[currentLang];
    if (!rt || rt.available) {
      rtBadge.className = 'badge badge-green';
      setLabel(rtBadge, rt?.version ? `● Ready (${rt.version.split(' ').slice(0, 2).join(' ')})` : '● Sandbox ready');
    } else {
      rtBadge.className = 'badge badge-ochre';
      setLabel(rtBadge, '○ Compiler unavailable on host');
    }
  }
  updateRuntimeBadge();

  const gutter = el('div.ce-gutter', { 'aria-hidden': 'true' });
  const pre = el('pre.ce-highlight', { 'aria-hidden': 'true' });
  const textarea = el('textarea.ce-textarea', {
    spellcheck: 'false',
    autocomplete: 'off',
    autocapitalize: 'off',
    wrap: 'off'
  });

  function syncRender() {
    const val = textarea.value;
    codeByLang[currentLang] = val;
    pre.innerHTML = highlightCode(val, currentLang);
    const lines = val.split('\n').length;
    const nums = [];
    for (let i = 1; i <= lines; i++) nums.push(i);
    gutter.textContent = nums.join('\n');
  }

  function syncScroll() {
    pre.scrollTop = textarea.scrollTop;
    pre.scrollLeft = textarea.scrollLeft;
    gutter.scrollTop = textarea.scrollTop;
  }

  textarea.value = codeByLang[currentLang] || '';
  syncRender();

  textarea.addEventListener('input', syncRender);
  textarea.addEventListener('scroll', syncScroll);

  const PAIRS = { '(': ')', '[': ']', '{': '}', '"': '"', "'": "'" };
  textarea.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      if (e.shiftKey) onSubmit?.();
      else onRun?.();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      const s = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const v = textarea.value;
      if (e.shiftKey) {
        const lineStart = v.lastIndexOf('\n', s - 1) + 1;
        const slice = v.slice(lineStart, end);
        const dedented = slice.replace(/^ {1,4}/gm, '');
        textarea.value = v.slice(0, lineStart) + dedented + v.slice(end);
        textarea.selectionStart = Math.max(lineStart, s - (slice.length - dedented.length));
        textarea.selectionEnd = textarea.selectionStart;
      } else {
        textarea.value = v.slice(0, s) + '    ' + v.slice(end);
        textarea.selectionStart = textarea.selectionEnd = s + 4;
      }
      syncRender();
      return;
    }
    if (e.key === 'Enter') {
      const s = textarea.selectionStart;
      const v = textarea.value;
      const lineStart = v.lastIndexOf('\n', s - 1) + 1;
      const curLine = v.slice(lineStart, s);
      const indentMatch = curLine.match(/^\s*/);
      let indent = indentMatch ? indentMatch[0] : '';
      if (/[:{]\s*$/.test(curLine)) indent += '    ';
      if (indent) {
        e.preventDefault();
        textarea.value = v.slice(0, s) + '\n' + indent + v.slice(textarea.selectionEnd);
        textarea.selectionStart = textarea.selectionEnd = s + 1 + indent.length;
        syncRender();
      }
      return;
    }
    if (PAIRS[e.key] && textarea.selectionStart === textarea.selectionEnd) {
      const s = textarea.selectionStart;
      const v = textarea.value;
      e.preventDefault();
      textarea.value = v.slice(0, s) + e.key + PAIRS[e.key] + v.slice(s);
      textarea.selectionStart = textarea.selectionEnd = s + 1;
      syncRender();
    }
  });

  langSel.addEventListener('change', () => {
    codeByLang[currentLang] = textarea.value;
    currentLang = langSel.value;
    textarea.value = codeByLang[currentLang] ?? starterMap[currentLang] ?? '';
    syncRender();
    updateRuntimeBadge();
    onLanguageChange?.(currentLang);
  });

  const surface = el('div.ce-surface', {},
    gutter,
    el('div.ce-code-area', {}, pre, textarea)
  );
  surface.style.fontSize = `${fontSize}px`;

  const themeBtn = el('button.btn.btn-sm.btn-ghost', {
    type: 'button',
    text: '☀️ Light',
    onclick: () => {
      isLight = !isLight;
      root.classList.toggle('ce-light', isLight);
      setLabel(themeBtn, isLight ? '🌙 Dark' : '☀️ Light');
    }
  });

  const resetBtn = el('button.btn.btn-sm.btn-ghost', {
    type: 'button',
    text: '↺ Reset',
    onclick: () => {
      textarea.value = starterMap[currentLang] || '';
      syncRender();
      toast('Reset to starter template.');
    }
  });

  const copyBtn = el('button.btn.btn-sm.btn-ghost', {
    type: 'button',
    text: '📋 Copy',
    onclick: async () => {
      try {
        await navigator.clipboard.writeText(textarea.value);
        toast('Code copied.');
      } catch {
        toast('Select and copy manually.', 'error');
      }
    }
  });

  const root = el('div.ce-wrap', {},
    el('div.ce-toolbar', {},
      el('div.row.wrap', { style: { gap: '8px' } }, langSel, rtBadge),
      el('div.row', { style: { gap: '4px' } },
        el('button.btn.btn-sm.btn-ghost', {
          type: 'button', text: 'A-',
          onclick: () => { fontSize = Math.max(11.5, fontSize - 1); surface.style.fontSize = `${fontSize}px`; }
        }),
        el('button.btn.btn-sm.btn-ghost', {
          type: 'button', text: 'A+',
          onclick: () => { fontSize = Math.min(18, fontSize + 1); surface.style.fontSize = `${fontSize}px`; }
        }),
        themeBtn, resetBtn, copyBtn
      )
    ),
    surface,
    el('div.ce-footer', {},
      el('span.tiny.muted', { text: 'Tip: Ctrl+Enter to run sample · Ctrl+Shift+Enter to submit' })
    )
  );

  return {
    el: root,
    getLanguage: () => currentLang,
    getCode: () => textarea.value,
    setCode: (lang, code) => {
      if (lang && languages.includes(lang)) {
        currentLang = lang;
        langSel.value = lang;
        updateRuntimeBadge();
      }
      textarea.value = code || '';
      syncRender();
    }
  };
}
