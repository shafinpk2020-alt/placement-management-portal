'use strict';
/** Every page of every role, with ids taken from the test copy. */
module.exports = (db) => {
  const one = (sql, ...p) => { try { return db.prepare(sql).pluck().get(...p); } catch (e) { console.error('  no id:', e.message); return null; } };
  const stu = one("SELECT id FROM users WHERE email = 'student1@meskc.ac.in'");
  const rec = one("SELECT id FROM users WHERE email = 'hr@prodevinfo.com'");
  const id = {
    drive: one('SELECT d.id FROM drives d JOIN companies c ON c.id = d.company_id WHERE c.owner_id = ? ORDER BY (SELECT COUNT(*) FROM applications a WHERE a.drive_id = d.id) DESC', rec),
    app: one('SELECT id FROM applications WHERE student_id = ? ORDER BY id LIMIT 1', stu),
    comp: one("SELECT id FROM coding_competitions WHERE status = 'live'"), problem: one("SELECT id FROM coding_questions WHERE status = 'published'"),
    project: one('SELECT id FROM student_projects WHERE student_id = ?', stu), test: one('SELECT id FROM assessments ORDER BY id'),
    course: one("SELECT id FROM courses WHERE code = 'PY101'"), lesson: one('SELECT id FROM course_lessons ORDER BY id'),
    event: one("SELECT id FROM events WHERE status = 'completed'"), session: one('SELECT id FROM event_sessions WHERE event_id = (SELECT id FROM events WHERE title = ?)', 'QA Two-day Workshop'), ownEvent: one('SELECT id FROM events WHERE company_id IS NOT NULL'), openEvent: one("SELECT id FROM events WHERE status = 'published' ORDER BY id"),
    soft: one('SELECT id FROM ss_courses ORDER BY id'), ticket: one('SELECT id FROM support_tickets ORDER BY id'),
    mock: one("SELECT id FROM mock_interviews WHERE status = 'completed' ORDER BY id"), result: one('SELECT id FROM assessment_results WHERE student_id = ? ORDER BY id', stu)
  };
  const staff = ['/cms/career', '/cms/assessments', `/cms/assessments/${id.test}`, '/cms/questions', '/cms/reports', `/cms/reports/${id.test}`, '/cms/coding', '/cms/projects', '/cms/visibility', '/cms/mock-interviews',
    '/admin/recommendations', '/cms/academy', '/cms/academy/courses', `/cms/academy/courses/${id.course}`, '/cms/academy/enrollments', '/cms/academy/assessments', '/cms/academy/evaluation', '/cms/academy/certificates', '/cms/academy/reports',
    '/cms/soft-skills', id.soft && `/cms/soft-skills/courses/${id.soft}`, `/cms/soft-skills/students/${stu}`, '/helpdesk-manage', id.ticket && `/helpdesk/${id.ticket}`];
  // The Events Center has pages with content only after qa/events.test.js has run on the copy.
  const runs = (e) => ['/events', '/events/manage', '/events/analytics', '/events/new', ...(e ? ['', '?tab=registrations', '?tab=attendance', '?tab=certificates', '?tab=materials', '?tab=messages', '?tab=feedback', '?tab=history', '/edit'].map(t => `/events/manage/${e}${t}`) : [])];
  // MESKC CONNECT shows its joining page until qa/community_pages.test.js has run on the copy (student21 is its member).
  const post = one('SELECT id FROM community_posts ORDER BY id'), team = one('SELECT id FROM community_projects ORDER BY id'), talk = one("SELECT id FROM community_conversations WHERE kind = 'direct' ORDER BY id"), member = one('SELECT user_id FROM community_members ORDER BY user_id');
  const PAGES = {
    student21: ['/connect', '/connect/channels', '/connect/channels/general', post && `/connect/posts/${post}`, '/connect/discussions', '/connect/saved', '/connect/discover', '/connect/search?q=long', '/connect/projects?view=all', '/connect/projects/new', team && `/connect/projects/${team}`, '/connect/people', member && `/connect/people/${member}`, '/connect/leaderboard', '/connect/settings', '/connect/messages', talk && `/connect/messages/${talk}`],
    public: ['/login', '/register', '/officer/login', '/about', '/help', '/faqs', '/contact', '/terms', '/privacy', '/cookies', '/accessibility', '/verify'],
    student1: ['/', '/drives', `/drives/${id.drive}`, '/recommendations', '/applications', id.app && `/applications/${id.app}`, '/profile', '/career', '/career/resume', '/career/resume-analysis', '/recommendations?tab=skills', '/career/resources', '/career/links', '/career/interviews', '/career/roadmaps',
      '/mock-interviews', '/mock-interviews/history', '/mock-interviews/roadmap', id.mock && `/mock-interviews/report/${id.mock}`, '/assessments', '/assessments/history', `/assessments/${id.test}`, id.result && `/assessments/results/${id.result}`],
    student2: ['/events', '/events/browse', '/events/c/workshops', id.openEvent && `/events/${id.openEvent}`, id.event && `/events/${id.event}`, '/events/registrations', '/events/activities', '/events/certificates', '/events/checkin',
      '/coding', `/coding/problems/${id.problem}`, '/coding/competitions', `/coding/competitions/${id.comp}`, '/coding/leaderboard', '/coding/history', '/projects', '/projects/new', id.project && `/projects/${id.project}`, '/announcements', '/notifications', '/helpdesk',
      '/academy', '/academy/courses', `/academy/courses/${id.course}`, id.lesson && `/academy/learn/${id.lesson}`, '/academy/my-learning', '/academy/assignments', '/academy/exams', '/academy/certificates',
      '/soft-skills', '/soft-skills/speaking', '/soft-skills/interview', '/soft-skills/discussion', '/soft-skills/public-speaking', '/soft-skills/evaluator', '/soft-skills/trainer', '/soft-skills/academy', id.soft && `/soft-skills/academy/${id.soft}`, '/soft-skills/challenges', '/soft-skills/roadmap', '/soft-skills/readiness', '/soft-skills/progress'],
    recruiter: ['/', '/recruiter/new', '/recruiter/drives', '/recruiter/applicants', `/recruiter/drives/${id.drive}`, `/recruiter/drives/${id.drive}/edit`, `/recruiter/drives/${id.drive}/applicants`, `/recruiter/drives/${id.drive}/matches`, '/recruiter/matches', '/recruiter/talent', '/recruiter/talent?tab=projects', '/recruiter/talent?tab=coding', `/recruiter/talent/${stu}`, id.project && `/recruiter/projects/${id.project}`, '/company', '/profile', '/coding/leaderboard', ...runs(id.ownEvent)],
    officer: ['/', ...staff, '/profile', '/events', '/events/certificates', id.event && `/events/manage/${id.event}?tab=certificates`],
    admin: ['/', '/connect', '/connect/manage', '/connect/manage?tab=posts', '/connect/manage?tab=channels', '/connect/manage?tab=members', '/connect/manage?tab=activity', '/connect/manage?tab=log', '/admin/ai', '/admin/drives', '/drives', '/admin/users', '/admin/analytics', '/admin/announcements', '/admin/career-assessment', '/account', '/recruiter/talent', ...runs(id.event), '/events/approvals', '/events/categories', '/events/certificates', id.session && `/events/manage/${id.event}/screen/${id.session}`, ...staff]
  };
  return PAGES;
};
