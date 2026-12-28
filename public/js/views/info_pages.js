/* ==========================================================================
   Information pages, open to everyone, signed in or not:
   About Us, Help Center, FAQs, Contact Us and the four legal documents.
   Their names and addresses are in components/footer.js, the legal text in
   info_legal.js.
   ========================================================================== */
import { el, icon, date, emptyState, sectionTitle } from '../ui.js';
import { state, loadMeta, canOpen, is } from '../store.js';
import { match, parseHash } from '../router.js';
import { INFO_PAGES, collegeContacts, outside } from '../components/footer.js';
import { LEGAL } from './info_legal.js';

/* -------------------------------------------------------------- helpers */
/** May this reader open that page? */
function opens(href) {
  const path = href.slice(1).split('?')[0];
  if (INFO_PAGES[path] || path === '/verify') return true;
  const route = match(path)?.route;
  if (!route) return false;
  if (!state.user) return !!route.public;
  return !route.public && (!route.roles || route.roles.includes(state.user.role)) && canOpen(href);
}
/** A link, or just its words for someone who cannot open the page. `only` drops it, and the words `before` it, for every other role. */
function go(href, text, { only, before = '' } = {}) {
  if (only && state.user?.role !== only) return '';
  if (before) return [before, go(href, text)];
  return opens(href) ? el('a', { href, text }) : el('b', { text });
}
const inline = (x) => (Array.isArray(x) ? x : [x]);

function block(x) {
  if (typeof x === 'string' || Array.isArray(x)) return el('p', {}, inline(x));
  if (x.list) return el('ul', {}, x.list.map(i => el('li', {}, inline(i))));
  if (x.note) return el('div.notice.notice-info', {}, inline(x.note));
  return el('div.table-wrap', {}, el('table.plain', {},
    el('thead', {}, el('tr', {}, x.table.head.map(h => el('th', { scope: 'col', text: h })))),
    el('tbody', {}, x.table.rows.map(cells => el('tr', {}, cells.map((c, i) => el('td', {}, i ? inline(c) : el('b', { text: c }))))))));
}

/** The title band every information page starts with. The breadcrumb is for visitors: signed-in pages have it in the top bar. */
function head(path, { title, lede, meta, tools }) {
  const page = INFO_PAGES[path];
  return el('header.info-head', {},
    state.user ? null : el('nav.info-crumbs', { 'aria-label': 'Breadcrumb' }, el('ol', {},
      el('li', {}, el('a', { href: '#/login', text: 'Home' })),
      el('li', { text: page.section }),
      el('li', { 'aria-current': 'page', text: page.label }))),
    el('div.info-title', {},
      el('span.info-ico', {}, icon(page.icon)),
      el('div', {}, el('h1', { text: title || page.label }), el('p', { text: lede }))),
    meta || tools ? el('div.info-meta', {}, meta, tools) : null);
}

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Keeps the address in step without reloading the page. */
const setAddress = (path, params) => {
  if (parseHash().path !== path) return;   // the reader has already moved on
  const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString();
  history.replaceState(null, '', `#${path}${q ? `?${q}` : ''}`);
};

/* ------------------------------------------------------ legal documents */
export const legalView = (path) => async ({ query = {} }) => {
  await loadMeta().catch(() => {});
  const doc = LEGAL[path]({ go, college: { name: state.meta.college?.name || 'the college' } });
  const sections = doc.sections.map((s, i) => el('section.info-sec', { id: `s-${s.id}`, tabindex: '-1' },
    el('h2', {}, el('span.info-num', { 'aria-hidden': 'true', text: String(i + 1) }), el('span', { text: s.title })),
    s.body.map(block)));

  const jump = (id, smooth = true) => {
    const at = sections.find(s => s.id === `s-${id}`);
    if (!at) return;
    at.scrollIntoView({ behavior: smooth && !calm() ? 'smooth' : 'auto', block: 'start' });
    at.focus({ preventScroll: true });
  };
  const contents = () => el('ol', {}, doc.sections.map(s => el('li', {}, el('a', {
    href: `#${path}?s=${s.id}`, 'data-s': s.id, text: s.title,
    onclick: (e) => {
      if (e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      e.currentTarget.closest('details')?.removeAttribute('open');
      setAddress(path, { s: s.id });
      jump(s.id);
    }
  }))));
  const side = el('nav.info-toc', { 'aria-label': 'On this page' }, el('h2', { text: 'On this page' }), contents());
  const small = el('details.info-toc-small', {}, el('summary', {}, icon('list'), 'On this page'), contents());

  // Marks the section being read.
  const spy = new IntersectionObserver((entries) => entries.forEach(e => {
    if (!e.isIntersecting) {
      // Scrolled back above this section: it is no longer the one being read.
      if (e.boundingClientRect.top > 0) side.querySelector(`a[data-s="${e.target.id.slice(2)}"]`).removeAttribute('aria-current');
      return;
    }
    side.querySelectorAll('a').forEach(a => {
      if (`s-${a.dataset.s}` === e.target.id) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
    });
  }), { rootMargin: '-15% 0px -70% 0px' });
  sections.forEach(s => spy.observe(s));
  if (query.s) setTimeout(() => jump(query.s, false), 60);

  return el('div.page.info-page', {},
    head(path, {
      lede: doc.lede,
      meta: el('span.info-date', {}, icon('calendar'), el('span', {}, 'Last updated ', el('time', { datetime: doc.updated, text: date(doc.updated) }))),
      tools: el('button.btn.btn-sm.no-print', { type: 'button', onclick: () => window.print() }, icon('printer'), 'Print')
    }),
    el('div.info-doc', {},
      el('div.info-body', {},
        el('div.info-sum', {}, el('h2', { text: 'In short' }), el('ul', {}, doc.summary.map(t => el('li', {}, icon('check'), el('span', { text: t }))))),
        small,
        el('article.card.info-article', {}, sections)),
      side),
    otherPages(path));
};

/** Links from one information page to related ones. */
function otherPages(path) {
  const { section } = INFO_PAGES[path];
  const near = Object.entries(INFO_PAGES).filter(([to, p]) => to !== path && (section === 'Legal' ? p.section === 'Legal' : ['/help', '/faqs', '/contact', '/privacy'].includes(to))).slice(0, 3);
  return el('nav.info-more', { 'aria-label': 'Related pages' }, near.map(([to, p]) => el('a.card.info-card', { href: `#${to}` },
    el('span.info-ico', {}, icon(p.icon)), el('b', { text: p.label }), icon('arrow-right'))));
}

/* ---------------------------------------------------------------- about */
export async function aboutView() {
  await loadMeta().catch(() => {});
  const c = state.meta.college || {};
  const does = [
    ['target', 'Placement drives', 'Companies post drives, the placement cell approves them, and students apply to the ones they qualify for.'],
    ['compass', 'Career preparation', 'Resume builder, career guides, roadmaps, mock interviews and soft skills practice.'],
    ['clipboard', 'Assessments and coding', 'Timed tests, coding problems and contests, with results students can learn from.'],
    ['cap', 'Skill Academy', 'Courses with lessons, assignments and exams, and certificates anyone can check.'],
    ['calendar', 'Events', 'Workshops, talks and drives, with registration and attendance.'],
    ['headset', 'Support', 'A help desk where students can ask the placement cell and follow the answer.']
  ];
  const people = [
    ['Students', 'Build a profile, find drives they are eligible for, apply, prepare and track every step.'],
    ['Recruiters', 'Post drives, review applicants, schedule interviews and send offers.'],
    ['Officers', 'Run career content, assessments, courses, events and student support.'],
    ['Placement cell', 'Approves recruiters and drives, manages accounts and reports on the season.']
  ];
  const steps = [
    ['Post', 'A company posts a drive with its conditions.'],
    ['Approve', 'The placement cell checks it and opens it to students.'],
    ['Apply', 'Eligible students apply before the deadline.'],
    ['Select', 'The company shortlists and interviews candidates.'],
    ['Offer', 'The student accepts or declines. One accepted offer closes the rest.']
  ];
  const departments = state.meta.departments || [];
  return el('div.page.info-page', {},
    head('/about', { lede: `The training and placement portal of ${c.name || 'the college'}.` }),
    el('section.card.info-college', {},
      el('div', {},
        el('h2', { text: c.name || 'The college' }),
        el('p', { text: 'The college is in Mannarkkad, in the Palakkad district of Kerala. This portal brings its students, the companies that hire them and the placement cell together in one place.' }),
        c.website ? el('a.btn.btn-sm', { href: c.website, ...outside(c.website) }, 'College website', icon('external')) : null),
      el('dl.info-facts', {}, [
        ['Status', 'Autonomous college'],
        ['Accreditation', c.accreditation?.replace(/\s*\|\s*/g, ', ')],
        ['Location', c.place]
      ].filter(([, v]) => v).map(([k, v]) => el('div', {}, el('dt', { text: k }), el('dd', { text: v }))))),
    el('section', {}, sectionTitle('What the portal does'),
      el('div.info-grid.three', {}, does.map(([ico, t, text]) => el('div.card.info-tile', {}, el('span.info-ico', {}, icon(ico)), el('h3', { text: t }), el('p', { text }))))),
    el('section', {}, sectionTitle('How a placement drive runs'),
      el('ol.info-steps', {}, steps.map(([t, text], i) => el('li.card', {}, el('span.info-num', { 'aria-hidden': 'true', text: String(i + 1) }), el('h3', { text: t }), el('p', { text }))))),
    el('section', {}, sectionTitle('Who uses it'),
      el('dl.card.info-people', {}, people.map(([who, text]) => el('div', {}, el('dt', { text: who }), el('dd', { text }))))),
    departments.length ? el('section', {}, sectionTitle('Departments on the portal'),
      el('ul.info-chips', {}, departments.map(d => el('li', { text: d })))) : null,
    otherPages('/about'));
}

/* -------------------------------------------------------------- contact */
export async function contactView() {
  await loadMeta().catch(() => {});
  const c = state.meta.college || {};
  const mail = c.email ? `mailto:${c.email}` : null;
  const desk = is.student() ? ['#/helpdesk', 'Open the help desk'] : (is.admin() || is.officer()) && canOpen('#/helpdesk-manage') ? ['#/helpdesk-manage', 'Open the help desk'] : null;
  const ways = [
    ['Students', 'headset', 'Use the help desk for drives, applications, your profile, tests or a fault. You can attach files and follow the reply.',
      is.student() ? desk : !state.user ? ['#/login', 'Sign in to use the help desk'] : null],
    ['Recruiters', 'briefcase', 'For your account, a drive waiting for approval or anything else, email or phone the college and give your company name.',
      !is.student() && mail ? [mail, 'Email the college'] : null],
    ['Checking a certificate', 'award', 'You do not need to contact anyone. Enter the certificate ID to see if it is genuine.', ['#/verify', 'Check a certificate']],
    ['Privacy or accessibility', 'shield', 'To correct or remove your information, or to report something that is hard to use, write to the college.', mail ? [mail, 'Email the college'] : null]
  ];
  if (desk && !is.student()) ways.unshift(['Staff', 'headset', 'Student requests are answered in the help desk.', desk]);
  const map = c.place ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${c.name}, ${c.place}`)}` : null;

  return el('div.page.info-page', {},
    head('/contact', { lede: 'How to reach the college, and the quickest way to get an answer.' }),
    el('section', {}, sectionTitle('College office'),
      el('div.info-grid.four', {}, collegeContacts(c).map(([ico, name, text, href]) => {
        const to = href || (ico === 'map-pin' ? map : null);
        return el(to ? 'a.card.info-reach' : 'div.card.info-reach', { href: to, ...outside(to) },
          el('span.info-ico', {}, icon(ico)), el('span.info-k', { text: name }), el('span.info-v', { text }),
          ico === 'map-pin' && to ? el('span.info-act', {}, 'Find on the map', icon('external')) : null);
      })),
      el('p.small.muted.info-foot', { text: 'These are the general contact details of the college. Say that your message is about the placement portal, so that it reaches the right person.' })),
    el('section', {}, sectionTitle('What do you need?'),
      el('div.info-grid.two', {}, ways.map(([t, ico, text, link]) => el('div.card.info-way', {},
        el('span.info-ico', {}, icon(ico)),
        el('div', {}, el('h3', { text: t }), el('p', { text }), link ? el('a.info-go', { href: link[0] }, link[1], icon('arrow-right')) : null))))),
    otherPages('/contact'));
}

/* ----------------------------------------------------------------- FAQs */
const TOPICS = [
  ['accounts', 'Accounts and sign-in', 'lock', 'Registering, passwords and approval'],
  ['drives', 'Drives and applications', 'target', 'Eligibility, applying and following progress'],
  ['offers', 'Interviews and offers', 'handshake', 'Interview times, offers and what happens next'],
  ['profile', 'Profile and privacy', 'shield', 'Your details and what recruiters see'],
  ['learning', 'Tests, courses and certificates', 'cap', 'Assessments, the Skill Academy and events'],
  ['recruiters', 'For recruiters', 'briefcase', 'Posting drives and finding students'],
  ['technical', 'Problems and support', 'headset', 'Files, faults and getting help']
];
const FAQS = [
  ['accounts', 'Who can create an account?', () => ['Students of the college and recruiters. Officer and placement cell accounts are created by the placement cell.']],
  ['accounts', 'Why can\'t I sign in to my new recruiter account?', () => ['The placement cell approves every recruiter account first. You can sign in once it is approved.']],
  ['accounts', 'What are the rules for a password?', () => ['Use at least 8 characters, with a letter and a number.']],
  ['accounts', 'How do I change my password?', () => ['Students, recruiters and officers can change it in ', go('#/profile', 'My profile'), '. Your other devices are then signed out.']],
  ['accounts', 'I forgot my password. What can I do?', () => ['The portal cannot send a reset link by email. An officer can ask the placement cell to set a new password. Everyone else should ', go('#/contact', 'contact the college'), '.']],
  ['accounts', 'My account is suspended. Why?', () => ['Only the placement cell can suspend or restore an account. ', go('#/contact', 'Contact the college'), ' to ask about it.']],

  ['drives', 'How do I become eligible for a drive?', () => ['Complete ', go('#/profile', 'My profile'), ' with your department, programme, batch, CGPA, 10th and 12th marks, backlogs and skills, and upload a resume. Each drive checks its own conditions against your profile.']],
  ['drives', 'Can I apply if I have active backlogs?', () => ['It depends on the drive. Some allow none, others allow one or more. The page of each drive shows every condition and whether you meet it.']],
  ['drives', 'Why does a drive say I am not eligible?', () => ['Open the drive to see which condition you do not meet. If your profile is wrong or incomplete, correct it. If your academic details are already verified, ask the placement cell to correct them.']],
  ['drives', 'Can I apply to more than one drive?', () => ['Yes, to as many open drives as you qualify for, once each. After you accept an offer, your other open applications are withdrawn.']],
  ['drives', 'Can I withdraw an application?', () => ['Yes, in ', go('#/applications', 'My applications'), ', until an offer is made. You cannot apply to the same drive again afterwards. If you already have an offer, accept or decline it instead.']],
  ['drives', 'How is my match score worked out?', () => ['It compares your skills, marks, projects, certifications and career interests with what a drive asks for. It is a guide, not a decision by the company.']],

  ['offers', 'How will I know about an interview or an offer?', () => ['You get a message in ', go('#/notifications', 'Notifications'), ', and the application shows its new stage. The portal does not send email or SMS, so sign in regularly.']],
  ['offers', 'Can I choose my interview time?', () => ['When the company opens times for you, you can book one from your application, up to 1 hour before it starts. You can move or cancel it up to 12 hours before.']],
  ['offers', 'What happens when I accept an offer?', () => ['You are marked as placed with that company, and your other open applications are withdrawn. Read the offer carefully first.']],
  ['offers', 'Can I accept two offers?', () => ['No. The portal follows a one-offer policy.']],

  ['profile', 'Who can see my profile?', () => ['New student profiles are hidden from recruiters. They appear in the talent explorer only when you share them and the placement cell approves. Companies you apply to can see your profile and resume. More in the ', go('#/privacy?s=recruiters', 'Privacy Policy'), '.']],
  ['profile', 'Why can\'t I edit my CGPA or roll number?', () => ['Your academic details have been verified by the placement cell, which locks them. Ask the placement cell to correct a mistake.']],
  ['profile', 'Which files can I use for my resume and photo?', () => ['A resume can be PDF, DOC or DOCX. A photo can be JPG, PNG or WEBP, up to 5 MB.']],
  ['profile', 'How do I delete my account?', () => ['There is no button for this in the portal. ', go('#/contact', 'Contact the college'), ' and ask. You can delete your photo and projects yourself.']],

  ['learning', 'What if my connection drops during a test?', () => ['Sign in again and reopen the test. The clock keeps running, so return as soon as you can. If a fault cost you time, report it to the placement cell.']],
  ['learning', 'How do I get a course certificate?', () => ['Finish everything the course asks for. Its page shows what is left. Your certificates are in ', go('#/academy/certificates', 'Certificates'), '.']],
  ['learning', 'How do I check that a certificate is genuine?', () => ['Enter its ID on the ', go('#/verify', 'certificate check'), ' page, or scan the QR code on it. You do not need an account.']],
  ['learning', 'Can I cancel an event registration?', () => ['Yes, until the event starts. If there is a waiting list, your place goes to the next person.']],
  ['learning', 'Do practice scores affect my applications?', () => ['No. Mock interviews and soft skills practice are for you to improve.']],

  ['recruiters', 'How do I post a drive?', () => ['Use ', go('#/recruiter/new', 'Post a drive'), '. You can save a draft or submit it. Students see it after the placement cell approves it.']],
  ['recruiters', 'My drive was sent back. What now?', () => ['Open it in ', go('#/recruiter/drives', 'My drives'), ' to read the reason, change what is needed and submit it again.']],
  ['recruiters', 'Why can\'t I download a student\'s resume?', () => ['You can open the resume of anyone who applied to your drive. For other students, it depends on whether they allow resume downloads.']],
  ['recruiters', 'Why can\'t I move an application back a stage?', () => ['Stages only move forward, so that students can rely on what they see. Rejected, withdrawn and declined are final.']],

  ['technical', 'How do I report a problem?', () => ['Students can open a request in the ', go('#/helpdesk', 'help desk'), ' and attach a screenshot. Everyone else can ', go('#/contact', 'contact the college'), '.']],
  ['technical', 'Why was my file not accepted?', () => ['The file may be too large, of a type that is not allowed, or not really the type its name says. Save it again in one of the listed types and try once more.']],
  ['technical', 'The page looks wrong or out of date. What should I try?', () => ['Reload the page. If that does not help, sign out, close the tab and sign in again.']],
  ['technical', 'How do I switch between light and dark?', () => ['Use the sun or moon button at the top right of any page.']],
  ['technical', 'Voice typing does not work. Why?', () => ['It needs a browser that supports speech recognition, and your permission to use the microphone. You can always type instead.']]
].map(([topic, q, answer], i) => ({ id: `q${i + 1}`, topic, q, answer }));

function faqItem(f, open = false) {
  return el('details.info-faq', { id: f.id, open: open ? '' : null }, el('summary', {}, el('span', { text: f.q }), icon('chevron-down')), el('div', {}, el('p', {}, f.answer())));
}
/** Questions that contain every word, those with the words in the question itself first. */
function search(text) {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  const has = (t) => words.every(w => t.toLowerCase().includes(w));
  return FAQS.map(f => ({ f, inQ: has(f.q), all: has(`${f.q} ${el('p', {}, f.answer()).textContent}`) }))
    .filter(x => x.inQ || x.all).sort((a, b) => b.inQ - a.inQ).map(x => x.f);
}
function searchBox(value, label, oninput) {
  const box = el('input', { type: 'search', value, placeholder: 'Search, for example: backlogs, offer, password', 'aria-label': label, autocomplete: 'off', oninput: () => oninput(box.value.trim()) });
  return el('div.info-search', { role: 'search' }, icon('search'), box);
}
const nothing = (q) => emptyState('search', `Nothing found for "${q}"`, 'Try a shorter word, or contact the college.', el('a.btn', { href: '#/contact', text: 'Contact Us' }));

export async function faqsView({ query = {} }) {
  await loadMeta().catch(() => {});
  let q = query.q || '';
  let topic = TOPICS.some(([k]) => k === query.topic) ? query.topic : '';
  const list = el('div.info-faqs');
  const count = el('p.small.muted', { role: 'status' });
  const chips = [['', 'All'], ...TOPICS].map(([k, name]) => el('button.info-chip', {
    type: 'button', 'data-k': k, text: name, onclick: () => { topic = k; draw(); }
  }));
  function draw() {
    const hits = (q ? search(q) : FAQS).filter(f => !topic || f.topic === topic);
    chips.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.k === topic)));
    count.textContent = q || topic ? `${hits.length} ${hits.length === 1 ? 'question' : 'questions'}` : '';
    list.replaceChildren(...(hits.length ? TOPICS.map(([k, name, ico]) => {
      const own = hits.filter(f => f.topic === k);
      return own.length ? el('section.card.info-group', {}, el('h2', {}, icon(ico), el('span', { text: name })), own.map(f => faqItem(f, !!q && hits.length <= 3))) : null;
    }).filter(Boolean) : [el('div.card', {}, nothing(q || TOPICS.find(([k]) => k === topic)?.[1]))]));
    setAddress('/faqs', { q, topic });
  }
  const page = el('div.page.info-page', {},
    head('/faqs', { title: 'Frequently asked questions', lede: 'Short answers about using the portal.' }),
    searchBox(q, 'Search the questions', (v) => { q = v; draw(); }),
    el('div.info-chipbar', { role: 'group', 'aria-label': 'Topic' }, chips),
    count, list,
    otherPages('/faqs'));
  draw();
  return page;
}

/* ---------------------------------------------------------- help center */
const GUIDES = {
  student: ['Students', [
    ['Complete your profile', 'Add your marks, department and skills, and upload a resume.', '#/profile', 'My profile'],
    ['Find a drive', 'See every open drive and whether you qualify.', '#/drives', 'Placement drives'],
    ['Follow your applications', 'Check stages, book interview times and answer offers.', '#/applications', 'My applications'],
    ['Prepare', 'Build a resume, practise interviews and take tests.', '#/career', 'Career hub']
  ]],
  recruiter: ['Recruiters', [
    ['Register your company', 'The placement cell approves your account before you can sign in.', '#/register', 'Create an account'],
    ['Post a drive', 'Describe the job and its conditions, then submit it for approval.', '#/recruiter/new', 'Post a drive'],
    ['Review applicants', 'Shortlist candidates, set interview times and send offers.', '#/recruiter/drives', 'My drives'],
    ['Find students', 'Browse students who chose to share their profile.', '#/recruiter/talent', 'Student talent']
  ]],
  officer: ['Officers', [
    ['Publish career content', 'Add guides, links, interview preparation and roadmaps.', '#/cms/career', 'Career resources'],
    ['Run an assessment', 'Build a test from the question bank and schedule it.', '#/cms/assessments', 'Assessments'],
    ['Answer students', 'Reply to help desk requests and close them when solved.', '#/helpdesk-manage', 'Help desk'],
    ['Cannot see an area?', 'The placement cell decides which areas each officer can open.', null, null]
  ]],
  admin: ['Placement cell', [
    ['Approve accounts', 'Check new recruiters before they can sign in.', '#/admin/users', 'Accounts'],
    ['Approve drives', 'Open a drive to students, or send it back with a reason.', '#/admin/drives', 'Drive approvals'],
    ['Answer students', 'Reply to help desk requests or assign them to an officer.', '#/helpdesk-manage', 'Help desk'],
    ['Follow the season', 'See applications, offers and placements by department.', '#/admin/analytics', 'Analytics']
  ]]
};

export async function helpView({ query = {} }) {
  await loadMeta().catch(() => {});
  let role = GUIDES[query.for] ? query.for : state.user?.role || 'student';
  const roles = state.user ? [state.user.role] : ['student', 'recruiter'];
  if (!roles.includes(role)) role = roles[0];

  const results = el('div.info-results', { 'aria-live': 'polite' });
  const find = (q) => {
    const hits = q ? search(q) : [];
    results.replaceChildren(...(!q ? [] : hits.length ? [
      el('section.card.info-group', {}, el('h2', { text: 'Answers' }), hits.slice(0, 5).map((f, i) => faqItem(f, i === 0))),
      hits.length > 5 ? el('a.info-go', { href: `#/faqs?q=${encodeURIComponent(q)}` }, `See all ${hits.length} answers`, icon('arrow-right')) : null
    ].filter(Boolean) : [el('div.card', {}, nothing(q))]));
  };

  const steps = el('ol.info-steps.four');
  const tabs = roles.length > 1 ? el('div.info-chipbar', { role: 'group', 'aria-label': 'I am a' }, roles.map(r => el('button.info-chip', {
    type: 'button', 'data-k': r, text: GUIDES[r][0], onclick: () => { role = r; draw(); }
  }))) : null;
  function draw() {
    tabs?.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.k === role)));
    steps.replaceChildren(...GUIDES[role][1].filter(([, , href]) => !(state.user && href === '#/register')).map(([t, text, href, label], i) => el('li.card', {},
      el('span.info-num', { 'aria-hidden': 'true', text: String(i + 1) }), el('h3', { text: t }), el('p', { text }),
      href && opens(href) ? el('a.info-go', { href }, label, icon('arrow-right')) : null)));
  }
  draw();

  const desk = is.student() ? '#/helpdesk' : null;
  return el('div.page.info-page', {},
    head('/help', { lede: 'Find an answer, learn the basics or get in touch.' }),
    searchBox('', 'Search for help', find), results,
    el('section', {}, sectionTitle('Browse by topic'),
      el('div.info-grid', {}, TOPICS.map(([k, name, ico, text]) => el('a.card.info-topic', { href: `#/faqs?topic=${k}` },
        el('span.info-ico', {}, icon(ico)), el('span', {}, el('b', { text: name }), el('span.small.muted', { text })), icon('arrow-right'))))),
    el('section', {}, sectionTitle('Getting started'), tabs, steps),
    el('section.card.info-still', {},
      el('div', {}, el('h2', { text: 'Still need help?' }), el('p.muted', { text: desk ? 'Open a request and the placement cell will answer in the portal.' : 'Contact the college and mention the placement portal.' })),
      el('div.row.wrap', {}, desk ? el('a.btn.btn-primary', { href: desk, text: 'Open the help desk' }) : null, el(`a.btn${desk ? '' : '.btn-primary'}`, { href: '#/contact', text: 'Contact Us' }))));
}
