import { token } from '../api.js';
import { el, modal, date } from '../ui.js';
import { avatar } from '../photo.js';

const DIFF_CLS = {
  Easy: 'badge-green',
  Medium: 'badge-ochre',
  Hard: 'badge-clay'
};

export function difficultyBadge(diff) {
  return el(`span.badge.${DIFF_CLS[diff] || 'badge'}`, { text: diff || 'Easy' });
}

const SUB_STYLE = {
  accepted: ['badge-green', 'Accepted'],
  partial: ['badge-ochre', 'Partial'],
  wrong_answer: ['badge-clay', 'Wrong answer'],
  runtime_error: ['badge-clay', 'Runtime error'],
  compile_error: ['badge-clay', 'Compile error'],
  time_limit_exceeded: ['badge-ochre', 'Time limit exceeded'],
  runner_unavailable: ['badge', 'Runtime unavailable']
};

export function submissionStatusBadge(status) {
  const [cls, label] = SUB_STYLE[status] || ['badge', status];
  return el(`span.badge.${cls}`, { text: label });
}

const PROJ_STYLE = {
  'Pending Review': ['badge-ochre', 'Pending review'],
  'Under Review': ['badge-ink', 'Under review'],
  'Approved': ['badge-green', 'Approved'],
  'Rejected': ['badge-clay', 'Rejected'],
  'Revision Required': ['badge-ochre', 'Revision required']
};

export function projectStatusBadge(status) {
  const [cls, label] = PROJ_STYLE[status] || ['badge', status || 'Pending Review'];
  return el(`span.badge.${cls}`, { text: label });
}

/**
 * Loads an authenticated image URL (via Bearer token) into a Blob object URL
 * so private / access-controlled project screenshots obey CSP and RBAC.
 */
export function authImage(url, alt = 'Project screenshot', props = {}) {
  const img = el('img', {
    alt,
    ...props,
    src: 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="100%" height="100%" fill="#ece9df"/><text x="50%" y="50%" font-family="sans-serif" font-size="12" fill="#7c877f" text-anchor="middle">Loading screenshot…</text></svg>')
  });

  fetch(url, { headers: { Authorization: `Bearer ${token.get()}` } })
    .then(res => (res.ok ? res.blob() : Promise.reject(new Error('Image unavailable'))))
    .then(blob => {
      const objUrl = URL.createObjectURL(blob);
      img.src = objUrl;
      img.dataset.blobUrl = objUrl;
    })
    .catch(() => {
      img.alt = 'Screenshot unavailable';
    });

  return img;
}

export function openImageLightbox(images, startIndex = 0) {
  if (!images || !images.length) return;
  let idx = startIndex;
  const host = el('div.stack');

  function renderSlide() {
    const cur = images[idx];
    const big = authImage(cur.url, cur.caption || cur.file_name || 'Screenshot', {
      style: { width: '100%', maxHeight: '64vh', objectFit: 'contain', borderRadius: 'var(--r)', background: '#071428' }
    });
    host.replaceChildren(
      big,
      el('div.row.between.wrap', {},
        el('span.small.muted', { text: cur.caption || cur.file_name || `Screenshot ${idx + 1} of ${images.length}` }),
        images.length > 1 ? el('div.row', {},
          el('button.btn.btn-sm', {
            text: '← Prev',
            onclick: () => { idx = (idx - 1 + images.length) % images.length; renderSlide(); }
          }),
          el('span.mono.small', { text: `${idx + 1} / ${images.length}` }),
          el('button.btn.btn-sm', {
            text: 'Next →',
            onclick: () => { idx = (idx + 1) % images.length; renderSlide(); }
          })
        ) : null
      )
    );
  }
  renderSlide();
  modal({ title: 'Project screenshots', width: '780px', body: host, actions: [{ label: 'Close' }] });
}

export function screenshotGallery(images = []) {
  if (!images.length) {
    return el('div.notice.notice-info.small', { text: 'No screenshots uploaded for this project yet.' });
  }
  return el('div.proj-gallery', {}, images.map((img, idx) =>
    el('div.proj-thumb-card', {
      role: 'button', tabindex: '0',
      onclick: () => openImageLightbox(images, idx),
      onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openImageLightbox(images, idx); } },
      title: 'Click to enlarge'
    },
      authImage(img.url, img.caption || img.file_name || 'Screenshot', { class: 'proj-thumb-img' }),
      img.caption ? el('div.tiny.muted.ellipsis', { style: { padding: '6px 8px' }, text: img.caption }) : null
    )
  ));
}

export function renderTechBadges(languages = [], technologies = []) {
  return el('div.row.wrap', { style: { gap: '6px' } },
    languages.map(l => el('span.badge.badge-green', { text: l })),
    technologies.map(t => el('span.badge.badge-ink', { text: t }))
  );
}

export function projectSummaryCard(p, { href, actions = [] } = {}) {
  const thumb = p.images?.[0]
    ? authImage(p.images[0].url, p.title, { class: 'proj-card-cover' })
    : el('div.proj-card-cover.proj-cover-empty', {}, el('span', { text: '💻' }));

  return el('article.card.proj-card', {},
    el('a', { 'aria-label': `Open ${p.title}`, href: href || `#/projects/${p.id}`, style: { display: 'block', textDecoration: 'none' } }, thumb),
    el('div.row.between.wrap', { style: { gap: '8px', marginTop: '12px' } },
      el('span.badge', { text: p.category || 'Project' }),
      projectStatusBadge(p.verification_status)
    ),
    el('h3', { style: { marginTop: '8px' } },
      el('a', { href: href || `#/projects/${p.id}`, text: p.title })
    ),
    p.student_name ? el('div.byline', {}, avatar(p.student_id, p.student_name, 'div.avatar.avatar-xs'), el('span.tiny.muted', {
      text: `${p.student_name}${p.department ? ' · ' + p.department : ''}${p.cgpa ? ' · CGPA ' + Number(p.cgpa).toFixed(2) : ''}`
    })) : null,
    el('p.small.muted', {
      style: { margin: '6px 0 10px', display: '-webkit-box', WebkitLineClamp: '2', WebkitBoxOrient: 'vertical', overflow: 'hidden' },
      text: p.description || ''
    }),
    renderTechBadges(p.languages || [], (p.technologies || []).slice(0, 4)),
    el('div.row.between.wrap', { style: { marginTop: 'auto', paddingTop: '12px', gap: '8px' } },
      el('div.row', { style: { gap: '6px' } },
        p.github_verified ? el('span.badge.badge-green', { text: '✓ GitHub verified' }) : null,
        p.completion_date ? el('span.tiny.faint', { text: date(p.completion_date) }) : null
      ),
      el('div.row', { style: { gap: '6px' } }, ...actions)
    )
  );
}
