import { api, token } from '../api.js';
import { el, field, input, select, toast, readForm, icon, themeButton } from '../ui.js';
import { loadSession, loadMeta, state } from '../store.js';
import { navigate } from '../router.js';
import { logoMark, brandWords } from '../brand.js';

/* The navy half of both sign-in screens. */
function authPanel({ title, lede, points, figures }) {
  return el('div.auth-art', {},
    el('div.brand', {},
      el('span.brand-logo', {}, logoMark()),
      brandWords('M.E.S Kalladi College · Training and Placement Cell')
    ),
    el('div', {},
      el('h1', { text: title }),
      el('p.lede', { text: lede }),
      el('ul.auth-points', {}, points.map(([ico, head, text]) => el('li', {},
        el('span.pt-ico', {}, icon(ico)),
        el('div', {}, el('b', { text: head }), el('p', { text }))
      )))
    ),
    el('div.auth-figures', {}, figures.map(([n, l]) =>
      el('div.fig', {}, el('div.n', { text: n }), el('div.l', { text: l }))
    ))
  );
}

/* The panel above is hidden on phones, so the form carries the college name. */
const mobileBrand = () => el('div.auth-brand-mobile', {},
  el('span.brand-logo', {}, logoMark()),
  brandWords()
);

const DEMO = [
  ['Placement cell', 'placement@meskc.ac.in'],
  ['Recruiter', 'hr@prodevinfo.com'],
  ['Student', 'student1@meskc.ac.in']
];

export async function authView({ query }) {
  await loadMeta();
  let mode = query.mode === 'register' ? 'register' : 'login';

  const panel = el('div');

  const art = authPanel({
    title: 'Where campus meets career.',
    lede: 'One place for students to apply, for recruiters to run a drive, and for the placement cell to see all of it.',
    points: [
      ['target', 'Students', 'See every drive you qualify for, and exactly why when you do not.'],
      ['briefcase', 'Recruiters', 'Post a drive, review eligible candidates and move them through each stage.'],
      ['chart', 'Placement cell', 'Approve drives, follow applications and report on the season.']
    ],
    figures: [['3,500+', 'Students on campus'], ['26', 'Departments'], ['A++', 'NAAC grade']]
  });

  function render() {
    panel.replaceChildren(mode === 'login' ? loginForm() : registerForm());
  }

  function tabs() {
    return el('div.tabs', {},
      el('button', {
        class: mode === 'login' ? 'active' : '', text: 'Sign in',
        onclick: () => { mode = 'login'; render(); }
      }),
      el('button', {
        class: mode === 'register' ? 'active' : '', text: 'Create account',
        onclick: () => { mode = 'register'; render(); }
      })
    );
  }

  /* ------------------------------------------------------------ sign in */
  function loginForm() {
    const emailBox = input('email', { type: 'email', placeholder: 'you@meskc.ac.in', autocomplete: 'username' });
    const pwBox = input('password', { type: 'password', placeholder: '••••••••', autocomplete: 'current-password' });
    const err = el('div.notice.notice-error.hidden');
    const btn = el('button.btn.btn-primary.btn-lg.btn-block', { text: 'Sign in' });

    const submit = async () => {
      err.classList.add('hidden');
      btn.disabled = true;
      btn.textContent = 'Signing in…';
      try {
        // quiet: a wrong password must show its message here, not be taken
        // as "your session ended" (BUG-013).
        const data = await api.post('/auth/login', { email: emailBox.value.trim(), password: pwBox.value }, { quiet: true });
        token.set(data.token);
        await loadSession();
        navigate('/');
      } catch (e) {
        err.textContent = e.message;
        err.classList.remove('hidden');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Sign in';
      }
    };

    btn.addEventListener('click', submit);
    [emailBox, pwBox].forEach(n => n.addEventListener('keydown', e => { if (e.key === 'Enter') submit(); }));

    return el('div', {},
      el('h2', { text: 'Sign in to the portal' }),
      el('p.muted.small', { text: 'Use the account issued by the placement cell.' }),
      tabs(),
      err,
      field('Email', emailBox),
      field('Password', pwBox),
      btn,
      !state.meta.demo_logins ? null : el('div.demo-keys', {},
        el('div', { style: { marginBottom: '7px' }, text: 'Demo logins: password meskc@2026' }),
        DEMO.map(([role, mail]) => el('div', { class: 'row between' },
          el('span', {}, el('code', { text: mail })),
          el('button', {
            text: `use ${role.toLowerCase()}`,
            onclick: () => { emailBox.value = mail; pwBox.value = 'meskc@2026'; pwBox.focus(); }
          })
        ))
      ),
      el('div', { class: 'center small muted', style: { marginTop: '16px' } },
        'Career and assessment officer? ',
        el('a', { href: '#/officer/login', style: { fontWeight: '600' }, text: 'Officer sign-in →' })
      )
    );
  }

  /* ------------------------------------------------------- create account */
  function registerForm() {
    const wrap = el('div');
    const err = el('div.notice.notice-error.hidden');
    const ok = el('div.notice.notice-info.hidden');

    const roleBox = select('role', [['student', 'Student of MESKC'], ['recruiter', 'Recruiter / company']], 'student');
    const companyField = el('div.hidden', {},
      field('Company name', input('company', { placeholder: 'e.g. Prodev Info Solutions' })));

    roleBox.addEventListener('change', () => {
      companyField.classList.toggle('hidden', roleBox.value !== 'recruiter');
    });

    const btn = el('button.btn.btn-primary.btn-lg.btn-block', { text: 'Create account' });

    btn.addEventListener('click', async () => {
      err.classList.add('hidden'); ok.classList.add('hidden');
      const body = readForm(wrap);
      if (body.password !== body.confirm) {
        err.textContent = 'The two passwords do not match.';
        return err.classList.remove('hidden');
      }
      btn.disabled = true;
      btn.textContent = 'Creating…';
      try {
        const data = await api.post('/auth/register', body);
        if (data.pending) {
          ok.textContent = data.message;
          ok.classList.remove('hidden');
          wrap.querySelectorAll('input').forEach(i => { i.value = ''; });
        } else {
          token.set(data.token);
          await loadSession();
          toast('Account created. Complete your profile to start applying.');
          navigate('/profile');
        }
      } catch (e) {
        err.textContent = e.message;
        err.classList.remove('hidden');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Create account';
      }
    });

    wrap.append(
      el('h2', { text: 'Create your account' }),
      el('p.muted.small', { text: 'Students get access immediately. Recruiter accounts are reviewed by the placement cell first.' }),
      tabs(),
      err, ok,
      field('I am a', roleBox),
      companyField,
      field('Full name', input('name', { placeholder: 'As it appears on your records' })),
      field('Email', input('email', { type: 'email', placeholder: 'you@meskc.ac.in' })),
      field('Phone', input('phone', { type: 'tel', placeholder: '10-digit mobile number' })),
      field('Password', input('password', { type: 'password', autocomplete: 'new-password' }), 'At least 8 characters, with a letter and a number.'),
      field('Confirm password', input('confirm', { type: 'password', autocomplete: 'new-password' })),
      btn
    );
    return wrap;
  }

  render();
  return el('div.auth', {}, art, el('div.auth-form', {}, themeButton(), el('div.inner', {}, mobileBrand(), panel)));
}

/* ==========================================================================
   Dedicated Career & Assessment Officer Login
   ========================================================================== */
export async function officerAuthView() {
  await loadMeta();
  const emailBox = input('email', { type: 'email', placeholder: 'cao@meskc.ac.in', autocomplete: 'username' });
  const pwBox = input('password', { type: 'password', placeholder: '••••••••', autocomplete: 'current-password' });
  const err = el('div.notice.notice-error.hidden');
  const btn = el('button.btn.btn-primary.btn-lg.btn-block', { text: 'Sign in as officer' });

  const submit = async () => {
    err.classList.add('hidden');
    btn.disabled = true;
    btn.textContent = 'Signing in…';
    try {
      const data = await api.post('/auth/officer-login', {
        email: emailBox.value.trim(),
        password: pwBox.value
      }, { quiet: true });
      token.set(data.token);
      await loadSession();
      navigate('/');
    } catch (e) {
      err.textContent = e.message;
      err.classList.remove('hidden');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Sign in as officer';
    }
  };

  btn.addEventListener('click', submit);
  [emailBox, pwBox].forEach(n => n.addEventListener('keydown', e => { if (e.key === 'Enter') submit(); }));

  const art = authPanel({
    title: 'Run career guidance and assessments.',
    lede: 'Manage career resources, learning roadmaps, question banks, timed assessments and student performance reports.',
    points: [
      ['compass', 'Career content', 'Publish guides, roadmaps and interview preparation for students.'],
      ['clipboard', 'Assessments', 'Build timed tests from the question bank and schedule them.'],
      ['trend', 'Reports', 'Follow student performance and export it as PDF or Excel.']
    ],
    figures: [['CMS', 'Dynamic resources'], ['13+', 'Test categories'], ['PDF / XLSX', 'Instant reports']]
  });

  const form = el('div', {},
    el('h2', { text: 'Officer sign-in' }),
    el('p.muted.small', { style: { marginBottom: '20px' }, text: 'For authorised career and assessment officers only.' }),
    err,
    field('Officer email', emailBox),
    field('Password', pwBox),
    btn,
    !state.meta.demo_logins ? null : el('div.demo-keys', {},
      el('div', { style: { marginBottom: '6px' }, text: 'Demo officer login: password meskc@2026' }),
      el('div', { class: 'row between' },
        el('code', { text: 'cao@meskc.ac.in' }),
        el('button', {
          text: 'use officer',
          onclick: () => { emailBox.value = 'cao@meskc.ac.in'; pwBox.value = 'meskc@2026'; pwBox.focus(); }
        })
      )
    ),
    el('div', { class: 'center small muted', style: { marginTop: '16px' } },
      el('a', { href: '#/login', text: '← Student, recruiter and placement cell sign-in' })
    )
  );

  return el('div.auth', {}, art, el('div.auth-form', {}, themeButton(), el('div.inner', {}, mobileBrand(), form)));
}
