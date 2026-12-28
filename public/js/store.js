import { api, token } from './api.js';

export const state = {
  user: null,
  student: null,
  company: null,
  officer: null,
  permissions: null,
  unread: 0,
  meta: { departments: [], programmes: [], batches: [], college: {} }
};

const listeners = new Set();
export const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
export const emit = () => listeners.forEach(fn => fn(state));

export async function loadMeta() {
  if (state.meta.departments.length) return state.meta;
  state.meta = await api.get('/meta');
  return state.meta;
}

export async function loadSession() {
  if (!token.get()) {
    state.user = state.student = state.company = state.officer = state.permissions = null;
    return null;
  }
  try {
    const data = await api.get('/auth/me', { quiet: true });
    state.user = data.user;
    state.student = data.student || null;
    state.company = data.company || null;
    state.officer = data.officer || null;
    state.permissions = data.permissions || null;
    state.unread = data.unread || 0;
  } catch (e) {
    // Only the server can end a session. No answer is not a sign-out.
    if (e.unanswered) throw e;
    token.clear();
    state.user = state.student = state.company = state.officer = state.permissions = null;
  }
  emit();
  return state.user;
}

export async function refreshUnread() {
  if (!state.user) return;
  try {
    const { unread } = await api.get('/notifications', { background: true });
    state.unread = unread;
    emit();
  } catch { /* silent — the badge is not critical */ }
}

function clearSession() {
  const wasOfficer = state.user?.role === 'officer';
  token.clear();
  state.user = state.student = state.company = state.officer = state.permissions = null;
  state.unread = 0;
  emit();
  return wasOfficer ? '#/officer/login' : '#/login';
}

export function signOut() {
  if (token.get()) {
    api.post('/auth/logout', {}, { quiet: true }).catch(() => {});
  }
  location.hash = clearSession();
}

/**
 * The server ended the session (signed out elsewhere, password changed, token
 * expired). Clear it here too, so the login screen stays put instead of
 * bouncing back to the dashboard. Returns the login address to show, or null
 * when the page was already signed out.
 */
export function sessionExpired() {
  if (!state.user) return null;
  return clearSession();
}

export const is = {
  student:   () => state.user?.role === 'student',
  recruiter: () => state.user?.role === 'recruiter',
  admin:     () => state.user?.role === 'admin',
  officer:   () => state.user?.role === 'officer',
  staff:     () => state.user?.role === 'admin' || state.user?.role === 'officer'
};

/* What an officer must have been granted to open each staff page. */
const ACADEMY_KEYS = [
  'manage_academy_courses', 'manage_academy_content', 'manage_academy_quizzes', 'manage_academy_exams',
  'manage_academy_enrollments', 'evaluate_academy_assignments', 'approve_academy_certificates', 'view_academy_reports'
];
const OFFICER_NAV_PERMISSIONS = {
  '#/connect': ['manage_community'], '#/connect/manage': ['manage_community'], '#/connect/channels': ['manage_community'], '#/connect/projects': ['manage_community'],
  '#/cms/career': ['manage_career_resources', 'manage_learning_links', 'manage_interview_guides', 'manage_roadmaps'],
  '#/cms/assessments': ['manage_assessments'],
  '#/cms/questions': ['manage_question_bank'],
  '#/cms/reports': ['view_reports'],
  '#/cms/coding': ['manage_coding_challenges', 'manage_coding_competitions'],
  '#/coding/leaderboard': ['manage_coding_challenges', 'manage_coding_competitions'],
  '#/cms/projects': ['manage_project_verification'],
  '#/cms/visibility': ['manage_student_visibility'],
  '#/cms/mock-interviews': ['manage_mock_interviews', 'view_reports'],
  '#/admin/recommendations': ['manage_recommendations'],
  '#/helpdesk-manage': ['manage_helpdesk'],
  '#/cms/soft-skills': ['manage_soft_skills', 'assign_soft_skills', 'view_soft_skills_reports'],
  '#/events/certificates': ['issue_event_certificates'],
  '#/events/analytics': ['view_event_analytics'],
  '#/cms/academy': ACADEMY_KEYS,
  '#/cms/academy/courses': ACADEMY_KEYS,
  '#/cms/academy/enrollments': ['manage_academy_enrollments', 'view_academy_reports'],
  '#/cms/academy/assessments': ['manage_academy_quizzes', 'manage_academy_exams', 'view_academy_reports'],
  '#/cms/academy/evaluation': ['evaluate_academy_assignments'],
  '#/cms/academy/certificates': ['approve_academy_certificates', 'view_academy_reports'],
  '#/cms/academy/reports': ['view_academy_reports']
};
/* Tabs of a staff page that need a permission of their own. */
const TAB_PERMISSIONS = {
  '#/cms/career': {
    resources: 'manage_career_resources', links: 'manage_learning_links',
    interviews: 'manage_interview_guides', roadmaps: 'manage_roadmaps', announcements: 'manage_announcements'
  },
  '#/cms/coding': { questions: 'manage_coding_challenges', competitions: 'manage_coding_competitions' },
  '#/cms/soft-skills': {
    overview: 'view_soft_skills_reports', students: 'view_soft_skills_reports', departments: 'view_soft_skills_reports', training: 'assign_soft_skills',
    courses: 'manage_soft_skills', resources: 'manage_soft_skills', topics: 'manage_soft_skills', questions: 'manage_soft_skills'
  }
};
/**
 * May the signed-in person open this staff address? Only officers have
 * per-area permissions; links they cannot use should not be shown to them.
 */
export function canOpen(href) {
  if (!is.officer()) return true;
  const [path, query] = href.split('?');
  const perms = state.permissions || {};
  const tab = TAB_PERMISSIONS[path]?.[new URLSearchParams(query || '').get('tab')];
  if (tab) return !!perms[tab];
  const need = OFFICER_NAV_PERMISSIONS[path];
  return !need || need.some(key => perms[key]);
}
