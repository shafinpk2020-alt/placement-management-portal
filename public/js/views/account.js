/* "My profile" for recruiters and officers: their photo and account details.
   Students have a fuller page of their own in student.js. */
import { api, token } from '../api.js';
import { el, icon, linkRow, sectionHead, facts, profileHero, words, modal, field, input, toast } from '../ui.js';
import { state, is } from '../store.js';
import { companyLogo } from '../company.js';
import { editablePhoto, photoButton } from '../components/photo_dialog.js';

export async function accountProfile() {
  return is.officer() ? officerProfile() : recruiterProfile();
}

/* Change-password card, the same flow students have (BUG-026). */
export function passwordCard() {
  return el('div.card', {},
    sectionHead('Password', { hint: 'Changing it signs you out on your other devices.' }),
    el('button.btn.btn-sm', {
      text: 'Change password',
      onclick: () => {
        const cur = input('current', { type: 'password', autocomplete: 'current-password' });
        const nxt = input('next', { type: 'password', autocomplete: 'new-password' });
        modal({
          title: 'Change password',
          body: el('div', {}, field('Current password', cur), field('New password', nxt, 'At least 8 characters, with a letter and a number.')),
          actions: [
            { label: 'Cancel' },
            {
              label: 'Save password', variant: 'primary',
              onClick: async () => {
                try {
                  const r = await api.put('/auth/password', { current: cur.value, next: nxt.value });
                  if (r?.token) token.set(r.token); // keep this session
                  toast(r?.message || 'Password changed.');
                } catch (e) { toast(e.message, 'error'); return false; }
              }
            }
          ]
        });
      }
    }));
}

/* "My account" for placement cell admins: account details and password. */
export function adminAccount() {
  return el('div.page', {},
    el('div.page-head', {}, el('h1', { text: 'My account' })),
    el('div.grid.grid-2', {},
      el('div.card', {},
        sectionHead('Your account'),
        facts([
          ['Name', state.user.name],
          ['Email', state.user.email],
          ['Phone', state.user.phone || 'Not added'],
          ['Account type', 'Placement cell']
        ])),
      passwordCard()));
}

async function recruiterProfile() {
  const { company, stats } = await api.get('/company/me');
  return el('div.page', {},
    profileHero({
      face: editablePhoto(),
      name: state.user.name,
      sub: ['Recruiter', company?.name].filter(Boolean).join(' · '),
      tags: [company ? el(`span.badge.${company.verified ? 'badge-green' : 'badge-ochre'}`, { text: company.verified ? 'Verified company' : 'Company in review' }) : null],
      actions: [photoButton()],
      facts: [
        ['layers', 'Drives posted', String(stats.drives)],
        ['target', 'Live now', String(stats.open)],
        ['users', 'Applications', String(stats.applicants)],
        ['user-check', 'Hired', String(stats.hired)]
      ]
    }),
    el('div.grid.grid-2', {},
      el('div.card', {},
        sectionHead('Your account'),
        facts([
          ['Name', state.user.name],
          ['Email', state.user.email],
          ['Phone', state.user.phone || 'Not added'],
          ['Account type', 'Recruiter']
        ])),
      el('div.card', {},
        sectionHead('Your company', { hint: 'Students see the company profile on your drives.' }),
        el('div.link-list', {},
          linkRow({ href: '#/company', glyph: 'building', mark: company?.logo_url ? companyLogo(company.name, company.logo_url, 'span.logo-chip.logo-chip-sm', 96) : null, title: company?.name || 'Company profile', sub: company?.industry || 'Add your company details' }),
          linkRow({ href: '#/', glyph: 'briefcase', title: 'My drives', sub: 'Review candidates and move them through your rounds' }))),
      passwordCard())
  );
}

function officerProfile() {
  const o = state.officer || {};
  const granted = Object.entries(state.permissions || {}).filter(([, on]) => on).map(([key]) => key);
  return el('div.page', {},
    profileHero({
      face: editablePhoto(),
      name: state.user.name,
      sub: [o.designation, o.department].filter(Boolean).join(' · '),
      tags: [el('span.badge.badge-ink', { text: 'Career guidance officer' })],
      actions: [photoButton()],
      facts: [
        ['shield', 'Employee ID', o.employee_id || 'Not added'],
        ['check-circle', 'Permissions', String(granted.length)]
      ]
    }),
    el('div.grid.grid-2', {},
      el('div.card', {},
        sectionHead('Your account', { hint: 'The placement cell keeps these details up to date.' }),
        facts([
          ['Name', state.user.name],
          ['Email', state.user.email],
          ['Phone', state.user.phone || 'Not added'],
          ['Designation', o.designation || 'Not added'],
          ['Department', o.department || 'Not added']
        ]),
        o.bio ? el('p.small.muted', { style: { margin: '14px 0 0', whiteSpace: 'pre-wrap' }, text: o.bio }) : null),
      el('div.card', {},
        sectionHead('What you can manage'),
        granted.length
          ? el('ul.photo-perms', {}, granted.map(key => el('li', {}, icon('check'), el('span', { text: words(key) }))))
          : el('p.small.muted', { text: 'No permissions granted yet.' })),
      passwordCard())
  );
}
