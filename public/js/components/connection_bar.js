/* The notice that appears while the portal cannot be reached, with a Retry
   button. connection.js keeps checking by itself; this only shows it. */
import { el, icon } from '../ui.js';
import { connection, watchConnection, check } from '../connection.js';

const TEXT = {
  offline: ['You are offline', 'What you type stays on this page. Nothing is saved until the connection is back.'],
  unreachable: ['The portal is not answering', 'Trying again by itself. What you type stays on this page.']
};
let bar = null;
let hide = null;
let shown = 'online';

export function mountConnectionBar() {
  const title = el('b');
  const line = el('span');
  const mark = el('span.conn-ico', { 'aria-hidden': 'true' });
  const words = el('div.conn-text', { role: 'status' }, title, line);
  const label = el('span', { text: 'Retry' });
  const retry = el('button.btn.btn-sm', { type: 'button' }, icon('refresh'), label);
  const again = el('button.btn.btn-sm.hidden', { type: 'button', text: 'Load again' });
  bar = el('section.conn-bar.hidden', { 'aria-label': 'Connection' }, mark, words, retry, again);
  document.body.append(bar);

  const say = (a, b, glyph) => {
    if (title.textContent !== a) title.textContent = a;
    if (line.textContent !== b) line.textContent = b;
    mark.replaceChildren(icon(glyph));
  };
  const close = () => {
    if (bar.contains(document.activeElement)) document.querySelector('[role="main"]')?.focus({ preventScroll: true });
    bar.classList.add('hidden');
  };
  retry.addEventListener('click', async () => {
    if (connection.checking) return;
    if (!await check()) say(TEXT[connection.state]?.[0] || '', `Still no answer at ${new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', second: '2-digit' })}. Checking again by itself.`, 'cloud-off');
  });

  watchConnection(({ state, checking }) => {
    label.textContent = checking ? 'Checking…' : 'Retry';
    retry.classList.toggle('is-loading', checking);
    if (checking) retry.setAttribute('aria-disabled', 'true'); else retry.removeAttribute('aria-disabled');
    if (state === shown) return;
    shown = state;
    clearTimeout(hide);
    const back = state === 'online';
    bar.classList.toggle('back', back);
    retry.classList.toggle('hidden', back);
    again.classList.add('hidden');
    if (!back) {
      say(...TEXT[state], 'cloud-off');
      bar.classList.remove('hidden');
      return;
    }
    say('Back online', 'You can carry on.', 'check-circle');
    hide = setTimeout(close, 4000);
  });

  /** For a page with unsaved typing on it: the reader decides when it loads again. */
  return {
    offerReload(reload) {
      clearTimeout(hide);
      say('Back online', 'Part of this page did not load. Loading it again clears what you typed.', 'check-circle');
      again.classList.remove('hidden');
      again.onclick = () => { close(); reload(); };
      hide = setTimeout(close, 30000);
    }
  };
}
