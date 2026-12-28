/**
 * A student's choice about the outside AI service. Nothing is sent to it until
 * they agree, and every tool here works without it.
 */
import { api } from '../api.js';
import { el, icon, modal, toast } from '../ui.js';

let known = null;      // what the server last said, so a page does not ask twice
export const forgetAi = () => { known = null; };
export async function aiMe(fresh = false) {
  if (!known || fresh) known = await api.get('/ai/me');
  return known;
}

const SENT = [
  ['CareerBot', 'your question, the last few messages, and what is needed to answer: department, programme, batch, CGPA, backlogs, skills, interests, projects, applications and matching jobs'],
  ['Resume analysis', 'the words of the resume you chose, and the job you compared it with'],
  ['Job match advice', 'the job, your match and skills, and your project descriptions'],
  ['Mock interviews', 'your department, skills, chosen role, job description, questions and answers'],
  ['Soft skills', 'the exercise and your answer, or your practice scores']
];

/** Explains what is sent and asks. `done(me)` runs once they have agreed. */
export function askAiConsent(me, done) {
  const adult = el('input', { type: 'checkbox', name: 'adult' });
  modal({
    title: `Use ${me.provider}?`, width: '620px',
    body: el('div.stack-sm', {},
      el('p', { text: `The college has connected ${me.provider}, an outside service. If you agree, the portal sends it what each tool needs, and it writes more personal replies.` }),
      el('div', {}, el('h3', { text: 'What is sent, only when you use the tool' }),
        el('ul.ai-sent', {}, SENT.map(([tool, what]) => el('li', {}, el('b', { text: `${tool}: ` }), what + '.')))),
      el('p', { text: 'Your name, email, phone number, roll number and links are taken out first. This is done by software, so do not type private details about yourself or others.' }),
      el('p', { text: 'The service handles what it receives under its own terms. It never decides your eligibility, match score or applications. You can turn it off at any time in My profile.' }),
      el('label.check', {}, adult, el('span', { text: 'I am 18 or older' }))),
    actions: [
      { label: 'Not now' },
      { label: 'Agree and turn on', variant: 'primary', onClick: async () => {
        if (!adult.checked) { toast('Tick the box to confirm you are 18 or older.', 'error'); return false; }
        try {
          known = await api.put('/ai/consent', { agree: true, adult: true });
          toast(known.message);
          done?.(known);
        } catch (e) { toast(e.message, 'error'); return false; }
      } }
    ]
  });
}

/** One quiet line for a page or the chat. Nothing at all when no service is connected or the student has answered. */
export function aiInvite(me, done) {
  if (!me?.available || me.agreed || (me.answered && !me.asked_before)) return null;
  const row = el('div.ai-invite', {},
    icon('sparkle'),
    el('span', { text: `Better replies are available from ${me.provider}, if you agree.` }),
    el('button.btn.btn-sm', { type: 'button', text: 'See what is sent', onclick: () => askAiConsent(me, (next) => { row.remove(); done?.(next); }) }),
    el('button.icon-btn', { type: 'button', 'aria-label': 'No thanks', onclick: async () => {
      row.remove();
      try { known = await api.put('/ai/consent', { agree: false }); } catch { /* asked again next time */ }
    } }, icon('x')));
  return row;
}

/** The switch on the student's profile. */
export async function aiChoiceCard() {
  let me;
  try { me = await aiMe(true); } catch { return null; }
  const card = el('div.card');
  const draw = () => {
    const toggle = el('input', { type: 'checkbox', checked: me.agreed, onchange: async () => {
      if (toggle.checked) {
        toggle.checked = false;
        return askAiConsent(me, (next) => { me = next; draw(); });
      }
      try { me = known = await api.put('/ai/consent', { agree: false }); toast(me.message); } catch (e) { toast(e.message, 'error'); }
      draw();
    } });
    card.replaceChildren(
      el('h3', { style: { marginBottom: '6px' }, text: 'AI service' }),
      me.available
        ? el('div.stack-sm', {},
          el('p.tiny.muted', { text: `The college has connected ${me.provider}. It is used for you only if you agree.` }),
          el('label.check', {}, toggle, el('span', { text: `Use ${me.provider} for CareerBot and my practice` })),
          me.agreed ? el('p.tiny.muted', { text: `${me.used_today} of ${me.daily_limit} requests used today.` }) : null)
        : el('p.tiny.muted', { text: 'No outside AI service is connected. CareerBot, resume analysis, mock interviews and soft skills use the portal\'s own rules, and nothing you type is sent outside.' }));
  };
  draw();
  return card;
}

/** Who wrote a piece of advice. */
export const aiTag = (label) => el('span.ai-tag', {}, icon('sparkle'), `Written by ${label}`);

/**
 * A button that asks for AI advice, and what comes back. Shows nothing when no
 * service is connected. `ask()` calls the server; `show(answer)` draws it.
 */
export function aiAdviceBox({ label, ask, show }) {
  const host = el('div.ai-advice');
  const run = async (button) => {
    button.disabled = true;
    button.textContent = 'Writing…';
    try {
      const out = await ask();
      if (out.ai) return host.replaceChildren(aiTag(out.ai.label), show(out.ai), el('p.tiny.muted', { text: 'AI can be wrong. Check it before you use it.' }));
      host.replaceChildren(el('div.notice.notice-info', { text: out.message }));
    } catch (e) { host.replaceChildren(el('div.notice.notice-warn', { text: e.message })); }
  };
  aiMe().then((me) => {
    if (!me.available) return host.remove();
    const button = el('button.btn', { type: 'button', text: label, onclick: () => (me.agreed ? run(button) : askAiConsent(me, (next) => { me = next; run(button); })) });
    host.append(button);
  }).catch(() => host.remove());
  return host;
}
