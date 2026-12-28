import { api } from '../api.js';
import { el, clear, toast, relative, STATUS_STYLE, icon, confirmAction } from '../ui.js';
import { state } from '../store.js';
import { navigate } from '../router.js';
import { aiInvite, aiMe, forgetAi } from './ai_consent.js';

let hostNode = null;
let widgetState = {
  open: false,
  expanded: false,
  showHistory: false,
  loading: false,
  typing: false,
  speakEnabled: false,
  recording: false,
  conversations: [],
  activeId: null,
  language: 'en',
  messages: [],
  ai: null
};

let recognition = null;

function speakText(text, lang) {
  if (!('speechSynthesis' in window) || !text) return;
  try {
    window.speechSynthesis.cancel();
    const clean = String(text).replace(/[#*`•]/g, ' ').replace(/\s+/g, ' ').trim();
    const utter = new SpeechSynthesisUtterance(clean.slice(0, 600));
    utter.lang = lang === 'ml' ? 'ml-IN' : 'en-IN';
    const voices = window.speechSynthesis.getVoices() || [];
    const match = voices.find(v => v.lang && v.lang.toLowerCase().startsWith(lang === 'ml' ? 'ml' : 'en-in'))
      || voices.find(v => v.lang && v.lang.toLowerCase().startsWith(lang === 'ml' ? 'ml' : 'en'));
    if (match) utter.voice = match;
    utter.rate = 1.0;
    window.speechSynthesis.speak(utter);
  } catch { /* ignore speech synthesis errors */ }
}

function stopSpeaking() {
  if ('speechSynthesis' in window) {
    try { window.speechSynthesis.cancel(); } catch { /* ignore */ }
  }
}

/** What to ask or open next, and where the reply came from. Under every kind of reply. */
function renderReplyFoot(meta = {}, last) {
  const ask = (c) => el('button.cb-mini-btn', { type: 'button', text: c.label, onclick: () => sendMessage(c.send) });
  const go = (c) => el('a.cb-mini-btn', { href: c.href, text: c.label });
  // Old questions are not offered again further up the chat, but links still work.
  const choices = (meta.choices || []).filter(c => c.href || (last && c.send));
  const from = meta.source === 'ai' ? `Written by ${meta.ai_label || 'the AI service'}. It can be wrong.` : null;
  return [choices.length ? el('div.cb-choices', {}, choices.map(c => (c.href ? go(c) : ask(c)))) : null,
    meta.note || from ? el('div.cb-from', { text: [from, meta.note].filter(Boolean).join(' ') }) : null];
}

const drivesText = (n) => `${n} drive${n === 1 ? '' : 's'}`;

function renderMetadataCard(meta = {}) {
  const type = meta.card_type;
  if (!type) return null;

  if (type === 'answer' && Array.isArray(meta.sections)) {
    const sections = meta.sections.filter(s => s.rows?.length);
    return sections.length ? el('div.cb-card', {}, sections.map(s => el('div.cb-subsec', {},
      s.title ? el('div.cb-sub-title', { text: s.title }) : null,
      s.rows.map(r => el(r.href ? 'a.cb-row' : 'div.cb-row', { href: r.href },
        el('span', {}, el('b', { text: r.text }), r.detail ? el('small', { text: r.detail }) : null),
        r.tone ? el(`span.cb-dot.${r.tone}`, { role: 'img', 'aria-label': r.tone === 'good' ? 'Good' : 'Needs attention' }) : null))))) : null;
  }

  if (type === 'ats_analysis' && meta.ats) {
    const a = meta.ats;
    const scoreCls = a.score >= 75 ? 'good' : a.score >= 55 ? 'mid' : 'low';
    const breakdownRows = Object.values(a.breakdown || {}).map(b => {
      const pct = b.max ? Math.round((b.score / b.max) * 100) : 0;
      return el('div.cb-ats-row', {},
        el('div.cb-ats-row-top', {},
          el('span', { text: b.label }),
          el('span.mono', { text: `${b.score}/${b.max}` })
        ),
        el('div.cb-bar', {}, el('span', { style: { width: `${pct}%` } }))
      );
    });

    return el('div.cb-card', {},
      el('div.cb-ats-head', {},
        el('div.cb-ats-score', { class: scoreCls },
          el('span.mono', { style: { fontSize: '1.25rem', fontWeight: '700' }, text: `${a.score}` }),
          el('span.tiny', { text: '/100' })
        ),
        el('div', {},
          el('div', { style: { fontWeight: '600', fontSize: '.85rem', color: 'var(--text)' }, text: a.grade }),
          el('div.tiny', { style: { color: 'var(--muted)' }, text: `${a.source_label} · ${a.word_count} words` })
        )
      ),
      el('div.cb-ats-bars', {}, breakdownRows),
      a.missing_drive_keywords?.length ? el('div.cb-subsec', {},
        el('div.cb-sub-title', { text: 'Missing high-demand drive keywords' }),
        el('div.cb-pills', {}, a.missing_drive_keywords.slice(0, 6).map(k =>
          el('span.cb-pill.warn', { text: `${k.skill} (${drivesText(k.drives)})` })
        ))
      ) : null,
      a.improvements?.length ? el('div.cb-subsec', {},
        el('div.cb-sub-title', { text: 'Actionable improvements' }),
        el('ul.cb-list', {}, a.improvements.slice(0, 4).map(imp => el('li', { text: imp })))
      ) : null,
      a.top_matching_drives?.length ? el('div.cb-subsec', {},
        el('div.cb-sub-title', { text: 'Best matching open drives' }),
        a.top_matching_drives.map(d => el('button.cb-link-row', {
          type: 'button',
          onclick: () => navigate(`/drives/${d.drive_id}`)
        },
          el('span', { text: `${d.company_name} — ${d.title}` }),
          el('span.cb-pill.good', { text: `${d.match_score}%` })
        ))
      ) : null
    );
  }

  if (type === 'job_matches' && Array.isArray(meta.jobs)) {
    return el('div.cb-card', {},
      meta.jobs.map(j => el('div.cb-job-item', {},
        el('div.row.between', { style: { gap: '8px' } },
          el('div', {},
            el('div', { style: { fontWeight: '600', fontSize: '.86rem', color: 'var(--text)' }, text: j.title }),
            el('div.tiny', { style: { color: 'var(--muted)' }, text: `${j.company_name} · ${j.ctc} · ${j.location}` })
          ),
          el('span.cb-pill', { class: j.eligible ? 'good' : 'warn', text: `${j.match_score}% ${j.eligible ? 'Eligible' : 'Review'}` })
        ),
        j.matching_skills?.length ? el('div.cb-pills', { style: { marginTop: '6px' } },
          j.matching_skills.map(s => el('span.cb-pill.good', { text: `✓ ${s}` })),
          (j.missing_skills || []).map(s => el('span.cb-pill.warn', { text: `+ ${s}` }))
        ) : null,
        el('div.row.between', { style: { marginTop: '7px' } },
          el('span.tiny', { style: { color: 'var(--muted)' }, text: j.apply_deadline ? `Deadline: ${j.apply_deadline}` : 'Open now' }),
          el('button.cb-mini-btn', { type: 'button', text: 'Open drive →', onclick: () => navigate(`/drives/${j.drive_id}`) })
        )
      ))
    );
  }

  if (type === 'skill_gap') {
    return el('div.cb-card', {},
      meta.current_skills?.length ? el('div.cb-subsec', {},
        el('div.cb-sub-title', { text: 'Your current skills' }),
        el('div.cb-pills', {}, meta.current_skills.slice(0, 10).map(s => el('span.cb-pill', { text: s })))
      ) : null,
      meta.missing_skills?.length ? el('div.cb-subsec', {},
        el('div.cb-sub-title', { text: 'Priority skills to learn' }),
        el('div.cb-pills', {}, meta.missing_skills.map(g =>
          el('span.cb-pill.warn', { text: `${g.skill} (${g.estimated_boost > 0 ? `up to +${g.estimated_boost} · ` : ''}${drivesText(g.drive_count)})` })
        )),
        meta.missing_skills.filter(g => g.learn).map(g => el('a.cb-link-row', { href: g.learn.href }, el('span', { text: `${g.skill}: ${g.learn.title}` })))
      ) : null,
      meta.profile_actions?.length ? el('div.cb-subsec', {},
        el('div.cb-sub-title', { text: 'Recommended next actions' }),
        meta.profile_actions.map(act => el('button.cb-link-row', {
          type: 'button',
          onclick: () => navigate(act.href.replace(/^#/, ''))
        },
          el('span', { text: act.title }),
          el('span.cb-pill.good', { text: act.action_label || 'Open' })
        ))
      ) : null
    );
  }

  if (type === 'roadmap' && Array.isArray(meta.phases)) {
    return el('div.cb-card', {},
      meta.phases.map(p => el('div.cb-subsec', {},
        el('div.cb-sub-title', { text: p.phase }),
        el('ul.cb-list', {}, p.tasks.map(t => el('li', { text: t })))
      )),
      meta.portal_roadmap ? el('button.cb-link-row', {
        type: 'button',
        onclick: () => navigate('/career/roadmaps')
      },
        el('span', { text: `Portal track: ${meta.portal_roadmap.title}` }),
        el('span.cb-pill.good', { text: `${meta.portal_roadmap.estimated_weeks} wks →` })
      ) : null
    );
  }

  if (type === 'interview_evaluation' && meta.evaluation) {
    const ev = meta.evaluation;
    return el('div.cb-card', {},
      el('div.row.between', {},
        el('span.cb-pill', { class: ev.overall_score >= 70 ? 'good' : 'warn', text: ev.skipped ? 'Skipped' : `Score: ${ev.overall_score}/100` }),
        el('span.tiny', { style: { color: 'var(--muted)' }, text: ev.verdict })
      ),
      ev.covered_points?.length ? el('div.cb-subsec', {},
        el('div.cb-sub-title', { text: 'Covered well' }),
        el('div.cb-pills', {}, ev.covered_points.map(p => el('span.cb-pill.good', { text: p })))
      ) : null,
      ev.missing_points?.length ? el('div.cb-subsec', {},
        el('div.cb-sub-title', { text: 'Points to add' }),
        el('div.cb-pills', {}, ev.missing_points.map(p => el('span.cb-pill.warn', { text: p })))
      ) : null,
      ev.sample_answer ? el('div.cb-subsec', {},
        el('div.cb-sub-title', { text: 'Stronger sample structure' }),
        el('div.tiny', { style: { color: 'var(--text)', lineHeight: '1.45' }, text: ev.sample_answer })
      ) : null
    );
  }

  if (type === 'application_status' && Array.isArray(meta.applications)) {
    return el('div.cb-card', {},
      meta.applications.map(a => el('button.cb-link-row', {
        type: 'button',
        onclick: () => navigate(`/applications/${a.id}`)
      },
        el('span', { text: `${a.company_name} · ${a.drive_title}` }),
        el('span.cb-pill', {
          class: ['offered', 'hired'].includes(a.status) ? 'good' : a.status === 'rejected' ? 'warn' : '',
          text: STATUS_STYLE[a.status]?.[1] || a.status
        })
      )),
      meta.upcoming_interviews?.length ? el('div.cb-subsec', {},
        el('div.cb-sub-title', { text: 'Scheduled interviews' }),
        meta.upcoming_interviews.map(i => el('div.tiny', {
          style: { color: 'var(--text)', marginTop: '3px' },
          text: `${i.company_name}: ${i.round_name} (${i.scheduled_at || 'TBD'} · ${i.mode})`
        }))
      ) : null
    );
  }

  if (type === 'drive_info' && Array.isArray(meta.drives)) {
    return el('div.cb-card', {},
      meta.drives.map(d => el('div.cb-job-item', {},
        el('div.row.between', {},
          el('div', { style: { fontWeight: '600', fontSize: '.85rem', color: 'var(--text)' }, text: `${d.company_name} — ${d.title}` }),
          el('button.cb-mini-btn', { type: 'button', text: 'Details →', onclick: () => navigate(`/drives/${d.id}`) })
        ),
        el('div.tiny', {
          style: { color: 'var(--muted)', marginTop: '3px' },
          text: `CTC: ${d.ctc} · Min CGPA: ${d.min_cgpa || 0} · Max backlogs: ${d.max_backlogs ?? 'Any'} · Deadline: ${d.apply_deadline || 'Open'}`
        })
      ))
    );
  }

  if (type === 'faq_list' && Array.isArray(meta.faqs)) {
    return el('div.cb-card', {},
      meta.faqs.map(f => el('div.cb-subsec', {},
        el('div.cb-sub-title', { text: f.question }),
        el('div.tiny', { style: { color: 'var(--text)', lineHeight: '1.45' }, text: f.answer })
      ))
    );
  }

  return null;
}

async function ensureActiveConversation() {
  if (widgetState.activeId) return widgetState.activeId;
  const listRes = await api.get('/careerbot/conversations');
  widgetState.conversations = listRes.conversations || [];
  if (widgetState.conversations.length) {
    const first = widgetState.conversations[0];
    const detail = await api.get(`/careerbot/conversations/${first.id}`);
    widgetState.activeId = first.id;
    widgetState.language = detail.conversation.language || 'en';
    widgetState.messages = detail.messages || [];
    return first.id;
  }
  const created = await api.post('/careerbot/conversations', { language: widgetState.language });
  widgetState.activeId = created.conversation.id;
  widgetState.messages = created.messages || [];
  widgetState.conversations = [created.conversation];
  return widgetState.activeId;
}

async function createNewConversation() {
  const created = await api.post('/careerbot/conversations', { language: widgetState.language });
  widgetState.activeId = created.conversation.id;
  widgetState.messages = created.messages || [];
  widgetState.conversations.unshift(created.conversation);
  widgetState.showHistory = false;
  renderWidget();
}

async function switchConversation(id) {
  widgetState.loading = true;
  renderWidget();
  try {
    const detail = await api.get(`/careerbot/conversations/${id}`);
    widgetState.activeId = detail.conversation.id;
    widgetState.language = detail.conversation.language || 'en';
    widgetState.messages = detail.messages || [];
    widgetState.showHistory = false;
  } catch (e) {
    toast(e.message, 'error');
  } finally {
    widgetState.loading = false;
    renderWidget();
  }
}

function deleteConversation(id, ev) {
  ev.stopPropagation();
  confirmAction({
    title: 'Delete this chat?',
    message: 'The messages in it are removed for good.',
    confirmLabel: 'Delete', variant: 'danger',
    onConfirm: () => removeConversation(id)
  });
}

async function removeConversation(id) {
  try {
    await api.del(`/careerbot/conversations/${id}`);
    widgetState.conversations = widgetState.conversations.filter(c => c.id !== id);
    if (widgetState.activeId === id) {
      widgetState.activeId = null;
      widgetState.messages = [];
      await ensureActiveConversation();
    }
    renderWidget();
  } catch (e) {
    toast(e.message, 'error');
  }
}

async function sendMessage(text) {
  const clean = String(text || '').trim();
  if (!clean || widgetState.typing) return;

  await ensureActiveConversation();
  const tempUserMsg = {
    id: `temp-${Date.now()}`,
    sender: 'user',
    language: widgetState.language,
    message_text: clean,
    metadata: {},
    created_at: new Date().toISOString()
  };
  widgetState.messages.push(tempUserMsg);
  widgetState.typing = true;
  renderWidget();

  try {
    const res = await api.post(`/careerbot/conversations/${widgetState.activeId}/messages`, {
      message: clean,
      language: widgetState.language
    });
    widgetState.messages = widgetState.messages.filter(m => m.id !== tempUserMsg.id);
    widgetState.messages.push(res.user_message, res.bot_message);
    if (res.conversation) {
      widgetState.language = res.conversation.language;
      const idx = widgetState.conversations.findIndex(c => c.id === res.conversation.id);
      if (idx >= 0) widgetState.conversations[idx] = res.conversation;
      else widgetState.conversations.unshift(res.conversation);
    }
    if (widgetState.speakEnabled && res.bot_message?.message_text) {
      speakText(res.bot_message.message_text, res.bot_message.language || widgetState.language);
    }
  } catch (e) {
    widgetState.messages = widgetState.messages.filter(m => m.id !== tempUserMsg.id);
    toast(e.message, 'error');
  } finally {
    widgetState.typing = false;
    renderWidget();
  }
}

async function uploadResumeForAts(file) {
  if (!file) return;
  await ensureActiveConversation();
  widgetState.typing = true;
  renderWidget();
  try {
    const fd = new FormData();
    fd.append('resume', file);
    fd.append('conversation_id', String(widgetState.activeId));
    fd.append('language', widgetState.language);
    const res = await api.uploadForm('/careerbot/resume-analyze', fd);
    if (res.bot_message) {
      widgetState.messages.push({
        id: `u-${Date.now()}`,
        sender: 'user',
        language: widgetState.language,
        message_text: `Analyze uploaded resume: ${file.name}`,
        metadata: {}
      }, res.bot_message);
    }
    if (widgetState.speakEnabled && res.bot_message?.message_text) {
      speakText(res.bot_message.message_text, widgetState.language);
    }
    toast(`Resume score: ${res.ats.score}/100`);
  } catch (e) {
    toast(e.message, 'error');
  } finally {
    widgetState.typing = false;
    renderWidget();
  }
}

function toggleVoiceInput(inputBox) {
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition || null;
  if (!SpeechRec) {
    toast('Voice recognition is not supported in this browser. Please type your message.', 'error');
    return;
  }
  if (widgetState.recording && recognition) {
    try { recognition.stop(); } catch { /* ignore */ }
    return;
  }

  recognition = new SpeechRec();
  recognition.lang = widgetState.language === 'ml' ? 'ml-IN' : 'en-IN';
  recognition.interimResults = true;
  recognition.continuous = false;

  const base = inputBox.value ? inputBox.value.trim() + ' ' : '';
  recognition.onstart = () => {
    widgetState.recording = true;
    renderWidget();
  };
  recognition.onresult = (event) => {
    let transcript = '';
    for (let i = event.resultIndex; i < event.results.length; i++) {
      transcript += event.results[i][0].transcript;
    }
    const currentInput = hostNode?.querySelector('.cb-input');
    if (currentInput) {
      currentInput.value = (base + transcript).trim();
    }
  };
  recognition.onerror = (ev) => {
    widgetState.recording = false;
    renderWidget();
    if (ev.error !== 'aborted') toast(`Voice input error: ${ev.error}`, 'error');
  };
  recognition.onend = () => {
    widgetState.recording = false;
    renderWidget();
  };

  try {
    recognition.start();
  } catch {
    widgetState.recording = false;
    renderWidget();
  }
}

/* On phones and tablets the button steps aside while you scroll down, so it never covers
   what you are about to press. It returns on the way up and at either end. */
let lastY = 0;
window.addEventListener('scroll', () => {
  const y = window.scrollY;
  placeButton();
  if (Math.abs(y - lastY) < 6) return;
  const atEnd = y + window.innerHeight >= document.documentElement.scrollHeight - 60;
  hostNode?.classList.toggle('tucked', y > lastY && y > 120 && !atEnd);
  lastY = y;
}, { passive: true });

/* While you type in a form or the code editor on a small screen, the button
   also steps aside, so it never sits over the field (BUG-034). */
const isTypingField = (n) => n instanceof Element && !n.closest('.cb-root')
  && n.matches('input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]), textarea, select, [contenteditable=""], [contenteditable="true"]');
document.addEventListener('focusin', (e) => {
  if (isTypingField(e.target) && matchMedia('(max-width: 1100px), (pointer: coarse)').matches) hostNode?.classList.add('tucked');
});
document.addEventListener('focusout', (e) => {
  if (isTypingField(e.target) && !isTypingField(e.relatedTarget)) hostNode?.classList.remove('tucked');
});

/** Open the panel and show the latest conversation. */
async function openWithHistory() {
  widgetState.open = true;
  widgetState.loading = true;
  renderWidget();
  try {
    await ensureActiveConversation();
    widgetState.ai = await aiMe().catch(() => null);
  } catch (e) {
    toast(e.message, 'error');
  } finally {
    widgetState.loading = false;
    renderWidget();
    hostNode?.querySelector('.cb-input')?.focus();
  }
}

/**
 * The quick actions in one row that scrolls sideways: by touch or touchpad, with
 * a mouse wheel, or with the arrows, which show only on a side that has more.
 * Returns { row, place }: call place(left) once the row is on the page, with where
 * it stood before the panel was drawn again.
 */
function quickActionRow(chips) {
  const bar = el('div.cb-quick-bar', { role: 'group', 'aria-label': 'Quick actions' }, chips);
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const end = () => bar.scrollWidth - bar.clientWidth;
  const glide = (left) => bar.scrollTo({ left, behavior: calm.matches ? 'auto' : 'smooth' });

  // Out of the tab order: the keyboard reaches every action itself.
  const arrow = (side, label, glyph, dir) => el(`button.cb-quick-arrow.${side}`, {
    type: 'button', tabindex: '-1', title: label, 'aria-label': label,
    onclick: () => glide(bar.scrollLeft + dir * bar.clientWidth * 0.7)
  }, icon(glyph));
  const row = el('div.cb-quick', {}, bar,
    arrow('left', 'Previous actions', 'chevron-left', -1),
    arrow('right', 'More actions', 'chevron-right', 1));

  const mark = () => {
    row.classList.toggle('more-left', bar.scrollLeft > 4);
    row.classList.toggle('more-right', bar.scrollLeft < end() - 4);
  };
  bar.addEventListener('scroll', mark, { passive: true });

  // A mouse wheel only turns up and down, so turn that sideways. Touchpads that
  // already move sideways, and zooming, are left to the browser.
  let target = null;
  let rest;
  bar.addEventListener('wheel', (e) => {
    if (e.ctrlKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY) || end() <= 0) return;
    const step = e.deltaY * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? bar.clientWidth : 1);
    e.preventDefault();
    target = Math.max(0, Math.min(end(), (target ?? bar.scrollLeft) + step));
    if (Math.abs(step) >= 40) glide(target); else bar.scrollLeft = target;
    clearTimeout(rest);
    rest = setTimeout(() => { target = null; }, 180);
  }, { passive: false });

  // Tabbing to an action brings it clear of the arrows. Not on a mouse press: it
  // would move the button from under the pointer.
  bar.addEventListener('focusin', (e) => {
    if (e.target.matches(':focus-visible')) e.target.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: calm.matches ? 'auto' : 'smooth' });
  });

  new ResizeObserver(mark).observe(bar);     // the panel can change width
  return { row, place: (left) => { bar.scrollLeft = left; mark(); } };
}

function renderWidget() {
  if (!hostNode) return;
  const quickAt = hostNode.querySelector('.cb-quick-bar')?.scrollLeft || 0;

  if (!widgetState.open) {
    clear(hostNode).append(
      el('button.cb-fab', {
        type: 'button',
        'aria-label': 'Open CareerBot AI assistant',
        title: 'CareerBot AI',
        onclick: openWithHistory
      },
        el('span.cb-fab-dot'),
        el('span', { text: '🤖' }),
        el('span.cb-fab-label', { text: 'CareerBot AI' })
      )
    );
    return;
  }

  const fileInput = el('input', {
    type: 'file',
    accept: '.pdf,.doc,.docx,.txt',
    class: 'hidden',
    onchange: (e) => {
      const f = e.target.files?.[0];
      if (f) uploadResumeForAts(f);
      e.target.value = '';
    }
  });

  const langSelect = el('select.cb-lang-select', {
    'aria-label': 'Select language',
    onchange: async (e) => {
      widgetState.language = e.target.value;
      if (widgetState.activeId) {
        api.patch(`/careerbot/conversations/${widgetState.activeId}`, { language: widgetState.language }).catch(() => {});
      }
      renderWidget();
    }
  },
    el('option', { value: 'en', text: 'English', selected: widgetState.language === 'en' }),
    el('option', { value: 'ml', text: 'മലയാളം', selected: widgetState.language === 'ml' }),
    el('option', { value: 'manglish', text: 'Manglish', selected: widgetState.language === 'manglish' })
  );

  const inputBox = el('input.cb-input', {
    type: 'text',
    placeholder: widgetState.language === 'ml'
      ? 'കരിയർ, റെസ്യൂമെ, ജോലി എന്നിവയെക്കുറിച്ച് ചോദിക്കൂ…'
      : widgetState.language === 'manglish'
        ? 'Resume, jobs, interview kurichu chodikkuka…'
        : 'Ask about jobs, resumes or interviews',
    'aria-label': 'Message CareerBot',
    onkeydown: (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        const val = inputBox.value;
        inputBox.value = '';
        sendMessage(val);
      }
    }
  });

  const quickActions = [
    ['📊 Check my resume score', () => sendMessage('Analyze my resume ATS score')],
    ['📎 Upload a resume', () => fileInput.click()],
    ['✨ Find matching jobs', () => sendMessage('Recommend matching jobs from open drives')],
    ['🎯 Show my skill gaps', () => sendMessage('Show my skill gap analysis')],
    ['🗺️ Plan a roadmap', () => sendMessage('Build my personalized career roadmap')],
    ['🎙️ Practise an interview', () => sendMessage('Start mock interview practice')],
    ['📮 Track my applications', () => sendMessage('Check my application status')],
    ['🏢 See open drives', () => sendMessage('Show open company placement drives')],
    ['❓ Placement FAQs', () => sendMessage('Show placement FAQs')]
  ];

  // A new chat only holds the greeting: show the questions in full there, and
  // keep them as a slim scrolling bar once the conversation is going.
  const fresh = !widgetState.loading && !widgetState.typing && widgetState.messages.length <= 1;

  const messagesFeed = el('div.cb-messages', { 'aria-live': 'polite' },
    widgetState.loading
      ? el('div.cb-empty', { text: 'Loading CareerBot AI…' })
      : widgetState.messages.map((m, i) => {
        const isUser = m.sender === 'user';
        return el(`div.cb-msg.${isUser ? 'user' : 'bot'}`, {},
          !isUser ? el('div.cb-avatar', { text: 'AI' }) : null,
          el('div.cb-bubble', {},
            el('div.cb-msg-text', { text: m.message_text }),
            !isUser ? renderMetadataCard(m.metadata) : null,
            !isUser ? renderReplyFoot(m.metadata, i === widgetState.messages.length - 1 && !widgetState.typing) : null,
            !isUser ? el('div.cb-msg-actions', {},
              ('speechSynthesis' in window) ? el('button.cb-speak-btn', {
                type: 'button',
                title: 'Read aloud',
                text: '🔊 Listen',
                onclick: () => speakText(m.message_text, m.language || widgetState.language)
              }) : null,
              el('span.tiny', { style: { color: 'var(--faint)' }, text: m.created_at ? relative(m.created_at) : '' })
            ) : null
          )
        );
      }),
    widgetState.typing ? el('div.cb-msg.bot', {},
      el('div.cb-avatar', { text: 'AI' }),
      el('div.cb-bubble', {},
        el('div.cb-typing', { 'aria-label': 'CareerBot is typing' },
          el('span'), el('span'), el('span')
        )
      )
    ) : null,
    fresh ? el('div.cb-suggest', {},
      el('p', { text: 'Try one of these' }),
      quickActions.map(([label, fn]) => el('button', { type: 'button', text: label, onclick: fn }))
    ) : null
  );

  const historyDrawer = widgetState.showHistory ? el('div.cb-history', {},
    el('div.row.between', { style: { marginBottom: '10px' } },
      el('strong', { style: { color: 'var(--text)', fontSize: '.86rem' }, text: 'Chat history' }),
      el('button.cb-mini-btn', { type: 'button', text: '+ New chat', onclick: createNewConversation })
    ),
    widgetState.conversations.length
      ? el('div.stack-sm', {}, widgetState.conversations.map(c => el('div.cb-hist-item', {
        class: c.id === widgetState.activeId ? 'active' : '',
        onclick: () => switchConversation(c.id)
      },
        el('div.grow', {},
          el('div.ellipsis', { style: { fontSize: '.82rem', fontWeight: '600', color: 'var(--text)' }, text: c.title }),
          el('div.tiny', { style: { color: 'var(--muted)' }, text: `${c.language.toUpperCase()} · ${relative(c.updated_at)}` })
        ),
        el('button.cb-icon-btn', {
          type: 'button',
          title: 'Delete chat',
          'aria-label': 'Delete chat',
          text: '🗑',
          onclick: (ev) => deleteConversation(c.id, ev)
        })
      )))
      : el('div.tiny', { style: { color: 'var(--muted)' }, text: 'No previous conversations yet.' })
  ) : null;

  const quick = fresh || widgetState.loading ? null : quickActionRow(quickActions.map(([label, fn]) =>
    el('button.cb-quick-chip', { type: 'button', text: label, onclick: fn })
  ));

  const panel = el(`div.cb-panel${widgetState.expanded ? '.expanded' : ''}`, {},
    fileInput,
    el('div.cb-header', {},
      el('div.row', { style: { gap: '10px' } },
        el('div.cb-logo', { text: '🤖' }),
        el('div', {},
          el('div.cb-title', { text: 'CareerBot AI' }),
          el('div.cb-subtitle', { text: 'Placement assistant' })
        )
      ),
      el('div.row', { style: { gap: '6px' } },
        langSelect,
        el('button.cb-icon-btn', {
          type: 'button',
          title: 'Chat history',
          'aria-label': 'Chat history',
          class: widgetState.showHistory ? 'active' : '',
          text: '🕘',
          onclick: () => { widgetState.showHistory = !widgetState.showHistory; renderWidget(); }
        }),
        el('button.cb-icon-btn', {
          type: 'button',
          title: widgetState.speakEnabled ? 'Mute auto-voice' : 'Enable auto-voice replies',
          'aria-label': widgetState.speakEnabled ? 'Mute auto-voice' : 'Enable auto-voice replies',
          class: widgetState.speakEnabled ? 'active' : '',
          text: widgetState.speakEnabled ? '🔊' : '🔇',
          onclick: () => {
            widgetState.speakEnabled = !widgetState.speakEnabled;
            if (!widgetState.speakEnabled) stopSpeaking();
            renderWidget();
          }
        }),
        el('button.cb-icon-btn', {
          type: 'button',
          title: widgetState.expanded ? 'Compact view' : 'Expand view',
          'aria-label': widgetState.expanded ? 'Compact view' : 'Expand view',
          text: widgetState.expanded ? '🗗' : '⛶',
          onclick: () => { widgetState.expanded = !widgetState.expanded; renderWidget(); }
        }),
        el('button.cb-icon-btn', {
          type: 'button',
          title: 'Close CareerBot',
          'aria-label': 'Close CareerBot',
          text: '✕',
          onclick: () => { widgetState.open = false; stopSpeaking(); renderWidget(); }
        })
      )
    ),
    aiInvite(widgetState.ai, (me) => { widgetState.ai = me; }),
    historyDrawer,
    messagesFeed,
    quick?.row,
    el('div.cb-input-bar', {},
      el('button.cb-tool-btn', {
        type: 'button',
        title: 'Check a resume file',
        'aria-label': 'Check a resume file',
        text: '📎',
        onclick: () => fileInput.click()
      }),
      el('button.cb-tool-btn', {
        type: 'button',
        title: widgetState.recording ? 'Stop voice input' : 'Speak using microphone',
        'aria-label': widgetState.recording ? 'Stop voice input' : 'Speak using microphone',
        class: widgetState.recording ? 'recording' : '',
        text: widgetState.recording ? '⏹' : '🎤',
        onclick: () => toggleVoiceInput(inputBox)
      }),
      inputBox,
      el('button.cb-send-btn', {
        type: 'button',
        text: 'Send',
        disabled: widgetState.typing,
        onclick: () => {
          const val = inputBox.value;
          inputBox.value = '';
          sendMessage(val);
        }
      })
    )
  );

  clear(hostNode).append(panel);
  quick?.place(quickAt);
  setTimeout(() => {
    // A long answer is shown from its first line, not its last.
    const last = messagesFeed.lastElementChild;
    const tall = last?.classList.contains('bot') && last.offsetHeight > messagesFeed.clientHeight - 20;
    messagesFeed.scrollTop = fresh ? 0 : tall ? messagesFeed.scrollTop + last.getBoundingClientRect().top - messagesFeed.getBoundingClientRect().top - 8 : messagesFeed.scrollHeight;
  }, 15);
}

/* No assistant during an interview, a test or a competition problem: it would cover the
   answer buttons, and those are the student's own work. */
const BUSY_PAGES = /^#\/(mock-interviews\/session|assessments\/attempt|academy\/attempt)\/|^#\/coding\/problems\/[^?]*\?(.*&)?competition_id=/;

/** The name shows only at the top of the dashboard. Anywhere else the button is a small icon. */
function placeButton() {
  if (!hostNode) return;
  const hash = location.hash || '#/';
  const busy = BUSY_PAGES.test(hash);
  if (busy && widgetState.open) { stopSpeaking(); widgetState.open = false; renderWidget(); }
  hostNode.hidden = busy;
  hostNode.classList.toggle('mini', !/^#\/?(\?|$)/.test(hash) || window.scrollY > 120);
}

export function syncCareerBotMount() {
  const isStudent = state.user?.role === 'student';
  if (!isStudent) {
    if (hostNode) {
      stopSpeaking();
      hostNode.remove();
      hostNode = null;
      widgetState.open = false;
      widgetState.activeId = null;
      widgetState.messages = [];
      widgetState.conversations = [];
      widgetState.ai = null;
      forgetAi();
    }
    return;
  }

  if (!hostNode) {
    hostNode = el('div#careerbot-root.cb-root');
    document.body.append(hostNode);
    renderWidget();
  }
  placeButton();
}

export function openCareerBotWithPrompt(promptText) {
  syncCareerBotMount();
  if (!promptText) return openWithHistory();
  widgetState.open = true;
  renderWidget();
  sendMessage(promptText);
}
