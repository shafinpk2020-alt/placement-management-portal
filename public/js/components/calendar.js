import { api } from '../api.js';
import { el, icon, toast } from '../ui.js';

const save = (path, filename) => api.download(path, filename).catch(e => toast(e.message, 'error'));

/** Downloads one event; phones and computers open it in their own calendar. */
export function interviewCalendarButton(i, { compact = false } = {}) {
  const onclick = () => save(`/applications/${i.application_id}/interviews/${i.id}/calendar`, 'interview.ics');
  return compact
    ? el('button.icon-btn', { type: 'button', title: 'Add to calendar', 'aria-label': `Add ${i.round_name} to calendar`, onclick }, icon('calendar'))
    : el('button.btn.btn-sm', { type: 'button', onclick }, icon('calendar'), 'Add to calendar');
}

export const deadlineCalendarButton = (drive) => el('button.btn.btn-block', {
  type: 'button', style: { marginTop: '8px' },
  onclick: () => save(`/drives/${drive.id}/calendar`, 'application-deadline.ics')
}, icon('calendar'), 'Add deadline to calendar');
