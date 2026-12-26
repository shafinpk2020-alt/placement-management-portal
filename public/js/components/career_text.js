import { el, toast } from '../ui.js';

/* Turns the plain text officers type into a page that is easy to read:
     ## Heading      - item  or  1. item      > a block to copy      **bold**
   Text without any of these simply keeps its line breaks. Everything is added
   as text, never as HTML. */

const HEADING = /^#{1,3}\s+(.+)$/;
const BULLET = /^[-•*]\s+(.+)$/;
const NUMBER = /^(\d+)[.)]\s+(.+)$/;
const BLOCK = /^>\s?(.*)$/;

const bold = (line) => line.split(/\*\*(.+?)\*\*/)
  .map((part, i) => (i % 2 ? el('strong', {}, document.createTextNode(part)) : document.createTextNode(part)));

function copyBlock(text) {
  return el('div.read-block', {},
    el('pre', {}, document.createTextNode(text)),
    el('button.btn.btn-sm', {
      type: 'button', text: 'Copy',
      onclick: async () => {
        try { await navigator.clipboard.writeText(text); toast('Copied.'); }
        catch { toast('Your browser blocked copying. Select the text and copy it instead.', 'error'); }
      }
    }));
}

export function formatText(text) {
  const out = [];
  let run = null;                      // lines of the same kind, gathered until the kind changes
  const flush = () => {
    if (!run) return;
    const { kind, lines, start } = run;
    if (kind === 'ul') out.push(el('ul', {}, lines.map(l => el('li', {}, bold(l)))));
    else if (kind === 'ol') out.push(el('ol', { start }, lines.map(l => el('li', {}, bold(l)))));
    else if (kind === 'block') out.push(copyBlock(lines.join('\n').trim()));
    else out.push(el('p', {}, bold(lines.join('\n'))));
    run = null;
  };
  const add = (kind, line, start) => {
    if (run?.kind !== kind) { flush(); run = { kind, lines: [], start }; }
    run.lines.push(line);
  };

  for (const raw of String(text || '').replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim();
    let m;
    if (!line) flush();
    else if ((m = HEADING.exec(line))) { flush(); out.push(el('h3', {}, bold(m[1]))); }
    else if ((m = BLOCK.exec(line))) add('block', m[1]);
    else if ((m = BULLET.exec(line))) add('ul', m[1]);
    else if ((m = NUMBER.exec(line))) add('ol', m[2], m[1]);
    else add('p', line);
  }
  flush();
  return el('div.read', {}, out);
}

export const wordCount = (text) => (String(text || '').match(/\S+/g) || []).length;

/** Minutes to read, at about 200 words a minute. */
export const readMinutes = (text) => Math.max(1, Math.round(wordCount(text) / 200));
