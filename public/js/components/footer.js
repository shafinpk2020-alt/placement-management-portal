/* ==========================================================================
   Site footer, and the list of information pages it links to.

   The pages themselves are in views/info_pages.js and views/info_legal.js.
   College details come from COLLEGE in server/config.js, through /api/meta:
   correct them there and every page and the footer follow.
   ========================================================================== */
import { el, icon } from '../ui.js';
import { state, canOpen, is } from '../store.js';
import { logoMark, brandWords } from '../brand.js';

/** Every information page: its name in the footer, breadcrumb, browser tab and quick search. */
export const INFO_PAGES = {
  '/about': { label: 'About Us', icon: 'building', section: 'College' },
  '/help': { label: 'Help Center', icon: 'help', section: 'Support' },
  '/faqs': { label: 'FAQs', icon: 'chat', section: 'Support' },
  '/contact': { label: 'Contact Us', icon: 'mail', section: 'Support' },
  '/terms': { label: 'Terms & Conditions', icon: 'file', section: 'Legal' },
  '/privacy': { label: 'Privacy Policy', icon: 'shield', section: 'Legal' },
  '/cookies': { label: 'Cookie Policy', icon: 'database', section: 'Legal' },
  '/accessibility': { label: 'Accessibility Statement', icon: 'eye', section: 'Legal' }
};

const telHref = (phone) => `tel:${phone.replace(/^0/, '+91').replace(/\s/g, '')}`;
/** The college's own contact details as [icon, name, text, link]. Only what is configured is shown. */
export function collegeContacts(c = state.meta.college || {}) {
  return [
    c.place && ['map-pin', 'Address', `${c.name}, ${c.place}`, null],
    c.phone && ['phone', 'Phone', c.phone, telHref(c.phone)],
    c.email && ['mail', 'Email', c.email, `mailto:${c.email}`],
    c.website && ['globe', 'Website', c.website.replace(/^https?:\/\/|\/$/g, ''), c.website]
  ].filter(Boolean);
}
export const outside = (href) => (/^https?:/.test(href || '') ? { target: '_blank', rel: 'noopener noreferrer' } : {});

/** Main pages for whoever is reading. An officer sees only what they may open. */
function portalLinks() {
  if (!state.user) {
    return [['Sign in', '#/login'], ['Create an account', '#/register'], ['Officer sign-in', '#/officer/login'], ['Verify a certificate', '#/verify']];
  }
  const links = {
    student: [['Placement drives', '#/drives'], ['My applications', '#/applications'], ['Career hub', '#/career'], ['Skill Academy', '#/academy'], ['Events Center', '#/events']],
    recruiter: [['My drives', '#/recruiter/drives'], ['Post a drive', '#/recruiter/new'], ['Student talent', '#/recruiter/talent'], ['Events', '#/events']],
    officer: [['Career resources', '#/cms/career'], ['Assessments', '#/cms/assessments'], ['Question bank', '#/cms/questions'], ['Student talent', '#/recruiter/talent'], ['Events Center', '#/events']],
    admin: [['Drive approvals', '#/admin/drives'], ['Accounts', '#/admin/users'], ['Analytics', '#/admin/analytics'], ['Announcements', '#/admin/announcements'], ['Events Center', '#/events']]
  }[state.user.role] || [];
  return [['Dashboard', '#/'], ...links.filter(([, href]) => canOpen(href))];
}

function supportLinks() {
  const desk = is.student() ? '#/helpdesk' : (is.admin() || is.officer()) && canOpen('#/helpdesk-manage') ? '#/helpdesk-manage' : null;
  return [desk && ['Help desk', desk]].filter(Boolean);
}

function toTop(e) {
  e.preventDefault();
  window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  document.querySelector('.main > [role=main]')?.focus({ preventScroll: true });
}

const copyright = () => `© ${new Date().getFullYear()} ${state.meta.college?.name || 'M.E.S Kalladi College'}. All rights reserved.`;

/**
 * The footer. `compact` is the short strip under the sign-in and certificate
 * check pages. `base` is '/' where the address is not the portal's own ('/verify/CODE').
 * `path` marks the page being read.
 */
export function siteFooter({ compact = false, base = '', path = '' } = {}) {
  const infoLink = ([to, p]) => el('a', {
    href: `${base}#${to}`, 'aria-current': to === path ? 'page' : null, text: p.label,
    onclick: to === path ? toTop : null   // already here: the link would do nothing
  });
  const pages = Object.entries(INFO_PAGES);

  if (compact) {
    return el('footer.site-footer.compact', { 'aria-label': 'Site footer' },
      el('nav.sf-inline', { 'aria-label': 'Help and legal' }, pages.map(infoLink)),
      el('p.sf-copy', { text: copyright() }));
  }

  const c = state.meta.college || {};
  const column = (title, links) => el('nav.sf-col', { 'aria-label': title },
    el('h2', { text: title }),
    el('ul', {}, links.map(a => el('li', {}, a))));
  const inSection = (...names) => pages.filter(([, p]) => names.includes(p.section)).map(infoLink);
  const plain = ([text, href]) => el('a', { href: `${base}${href}`, text });

  return el('footer.site-footer', { 'aria-label': 'Site footer' },
    el('div.sf-inner', {},
      el('div.sf-top', {},
        el('div.sf-brand', {},
          el('a.sf-logo', { href: `${base}#/`, 'aria-label': 'MES Placement Portal, home' }, el('span.brand-logo', {}, logoMark()), brandWords()),
          el('p', { text: 'Training and placement portal for the students, recruiters and placement cell of the college.' }),
          c.accreditation ? el('p.sf-badge', {}, icon('award'), el('span', { text: c.accreditation.replace(/\s*\|\s*/g, ' · ') })) : null),
        column('Portal', portalLinks().map(plain)),
        column('Support', [...inSection('Support'), ...supportLinks().map(plain)]),
        column('College and legal', inSection('College', 'Legal')),
        el('div.sf-col.sf-contact', {},
          el('h2', { text: 'Contact' }),
          el('ul', {}, collegeContacts(c).map(([ico, name, text, href]) => el('li', {},
            icon(ico),
            el('span.sr-only', { text: `${name}: ` }),
            href ? el('a', { href, text, ...outside(href) }) : el('span', { text })))))),
      el('div.sf-bottom', {},
        el('p.sf-copy', { text: copyright() }),
        el('button.sf-up', { type: 'button', onclick: toTop }, icon('sort-up'), 'Back to top'))));
}
