import { el, icon, modal, dateTime } from '../ui.js';
import { navigate } from '../router.js';

const KEEP_DAYS = 14;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Keeps what is typed in a long form safe. Changes are saved on this device as
 * they are made, put back when the form is next opened, and leaving with
 * unsaved changes asks first.
 *
 *   key    names the draft; include the user, as devices are shared
 *   form   the form's element, used to notice changes and that it is gone
 *   read   returns the form's values as a flat object
 *   write  puts such an object (or part of one) into the form
 *
 * Returns { banner, saved }: a node to show above the form, and a function to
 * call once the server has accepted the changes.
 */
export function guardDraft({ key, form, read, write }) {
  const KEY = `meskc.draft.${key}`;
  const start = read();
  const banner = el('div');
  let done = false;
  let timer;

  const store = {
    get() { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } },
    set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); return true; } catch { return false; } },
    drop() { try { localStorage.removeItem(KEY); } catch { /* storage is off */ } }
  };
  const dirty = () => !done && !same(read(), start);
  /** Only the fields that were changed, so a draft never undoes a newer value in another one. */
  const changes = () => Object.fromEntries(Object.entries(read()).filter(([k, v]) => !same(v, start[k])));
  function keep() {
    clearTimeout(timer);
    if (done) return true;
    if (!dirty()) { store.drop(); return true; }
    return store.set({ at: Date.now(), changes: changes() });
  }

  const onEdit = () => { clearTimeout(timer); timer = setTimeout(keep, 400); };
  form.addEventListener('input', onEdit);
  form.addEventListener('change', onEdit);

  // --- leaving --------------------------------------------------------------
  const gone = () => (form.isConnected ? false : (stop(), true));
  const onUnload = (e) => {
    if (gone()) return;
    keep();
    if (dirty()) e.preventDefault();
  };
  const onLink = (e) => {
    const link = e.target.closest?.('a[href^="#/"]');
    if (!link || link.target === '_blank' || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    if (gone() || !dirty()) return;
    const to = link.getAttribute('href');
    if (to === location.hash) return;
    e.preventDefault();
    e.stopPropagation();
    link.closest('.modal')?.querySelector('.modal-x')?.click();   // the link was in the search box
    const kept = keep();
    modal({
      title: 'Leave this form?',
      body: el('p.muted', {
        text: kept
          ? 'Your changes have not been submitted. If you leave, they stay on this device for 14 days and come back when you open this form again.'
          : 'Your changes have not been submitted, and this browser cannot store them. If you leave, they are lost.'
      }),
      actions: [
        { label: 'Discard changes', variant: 'danger', onClick: () => { finish(); navigate(to); } },
        { label: kept ? 'Leave and keep draft' : 'Leave', onClick: () => { stop(); navigate(to); } },
        { label: 'Stay', variant: 'primary' }
      ]
    });
  };
  // The Back button cannot be held up; the draft is already kept by then.
  const onHash = () => { if (form.isConnected) keep(); setTimeout(gone, 5000); };
  window.addEventListener('beforeunload', onUnload);
  window.addEventListener('hashchange', onHash);
  document.addEventListener('click', onLink, true);
  function stop() {
    clearTimeout(timer);
    window.removeEventListener('beforeunload', onUnload);
    window.removeEventListener('hashchange', onHash);
    document.removeEventListener('click', onLink, true);
  }
  function finish() { done = true; store.drop(); stop(); }

  // --- coming back ----------------------------------------------------------
  const draft = store.get();
  if (draft && Date.now() - draft.at < KEEP_DAYS * 86400000 && Object.keys(draft.changes || {}).length) {
    write(draft.changes);
    if (dirty()) {
      banner.append(el('div.notice.notice-info.draft-note', { role: 'status' },
        icon('history'),
        el('span.grow', { text: `We brought back your unsaved changes from ${dateTime(new Date(draft.at).toISOString())}. Nothing is submitted until you save.` }),
        el('button.btn.btn-sm', { type: 'button', text: 'Discard them', onclick: () => { write(start); store.drop(); banner.replaceChildren(); form.dispatchEvent(new Event('input')); } })
      ));
    }
  } else store.drop();

  return { banner, saved: finish };
}
