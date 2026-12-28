import './motion.js';
import { el, clear, loading, icon, emptyState, themeButton, nameFields, outline, failed, errorText, toast } from './ui.js';
import { state, loadSession, loadMeta, signOut, sessionExpired, subscribe, refreshUnread, is, canOpen } from './store.js';
import { onUnauthorized, missed } from './api.js';
import { connection, watchConnection, onRestore, tryLater } from './connection.js';
import { mountConnectionBar } from './components/connection_bar.js';
import { avatar, canChangePhoto, refreshPhotos } from './photo.js';
import { accountProfile, adminAccount } from './views/account.js';
import { define, match, parseHash, onNavigate, navigate } from './router.js';

import { authView, officerAuthView } from './views/auth.js';
import { syncCareerBotMount } from './components/careerbot.js';
import { watchConnect, unreadChats } from './components/connect_live.js';
import { logoMark, brandWords } from './brand.js';
import { openQuickSearch, quickSearchButton } from './components/quick_search.js';
import { siteFooter, INFO_PAGES } from './components/footer.js';

/* Role screens load on first use, so the sign-in page downloads only what it
   needs (BUG-031). Each view module is fetched once and then reused. */
const lazyView = (load, name) => (ctx) => load().then((mod) => mod[name](ctx));
const resumeAnalysisView = lazyView(() => import('./views/resume_analysis.js'), 'resumeAnalysisView');
const adminAiView = lazyView(() => import('./views/admin_ai.js'), 'adminAiView');
const studentModule = () => import('./views/student.js');
const studentDashboard = lazyView(studentModule, 'studentDashboard');
const drivesList = lazyView(studentModule, 'drivesList');
const driveDetail = lazyView(studentModule, 'driveDetail');
const myApplications = lazyView(studentModule, 'myApplications');
const applicationDetail = lazyView(studentModule, 'applicationDetail');
const studentProfile = lazyView(studentModule, 'studentProfile');
const announcementsView = lazyView(studentModule, 'announcementsView');
const notificationsView = lazyView(studentModule, 'notificationsView');
const recruiterModule = () => import('./views/recruiter.js');
const recruiterDashboard = lazyView(recruiterModule, 'recruiterDashboard');
const driveEditor = lazyView(recruiterModule, 'driveEditor');
const recruiterDriveDetail = lazyView(recruiterModule, 'recruiterDriveDetail');
const applicantBoard = lazyView(recruiterModule, 'applicantBoard');
const interviewSlotsView = lazyView(() => import('./views/interview_slots.js'), 'interviewSlotsView');
const recruiterDrives = lazyView(recruiterModule, 'recruiterDrives');
const companyProfile = lazyView(recruiterModule, 'companyProfile');
const adminModule = () => import('./views/admin.js');
const adminDashboard = lazyView(adminModule, 'adminDashboard');
const adminDrives = lazyView(adminModule, 'adminDrives');
const adminUsers = lazyView(adminModule, 'adminUsers');
const adminAnalytics = lazyView(adminModule, 'adminAnalytics');
const adminAnnouncements = lazyView(adminModule, 'adminAnnouncements');
const adminCareerAssessmentView = lazyView(adminModule, 'adminCareerAssessmentView');
const careerStudentModule = () => import('./views/career_student.js');
const careerDashboardView = lazyView(careerStudentModule, 'careerDashboardView');
const resumeBuilderView = lazyView(() => import('./views/resume_builder.js'), 'resumeBuilderView');
const careerResourcesView = lazyView(() => import('./views/career_resources.js'), 'careerResourcesView');
const learningLinksView = lazyView(careerStudentModule, 'learningLinksView');
const interviewPrepView = lazyView(() => import('./views/career_interviews.js'), 'interviewPrepView');
const careerRoadmapsView = lazyView(careerStudentModule, 'careerRoadmapsView');
const assessmentStudentModule = () => import('./views/assessment_student.js');
const assessmentsListView = lazyView(assessmentStudentModule, 'assessmentsListView');
const assessmentDetailView = lazyView(assessmentStudentModule, 'assessmentDetailView');
const assessmentRunnerView = lazyView(assessmentStudentModule, 'assessmentRunnerView');
const assessmentHistoryView = lazyView(assessmentStudentModule, 'assessmentHistoryView');
const assessmentResultView = lazyView(assessmentStudentModule, 'assessmentResultView');
const officerModule = () => import('./views/officer.js');
const officerDashboardView = lazyView(officerModule, 'officerDashboardView');
const cmsCareerView = lazyView(officerModule, 'cmsCareerView');
const cmsAssessmentsView = lazyView(officerModule, 'cmsAssessmentsView');
const cmsAssessmentBuilderView = lazyView(officerModule, 'cmsAssessmentBuilderView');
const cmsQuestionBankView = lazyView(officerModule, 'cmsQuestionBankView');
const cmsReportsView = lazyView(officerModule, 'cmsReportsView');
const cmsAssessmentReportDetailView = lazyView(officerModule, 'cmsAssessmentReportDetailView');
const codingStudentModule = () => import('./views/coding_student.js');
const codingHubView = lazyView(codingStudentModule, 'codingHubView');
const codingProblemView = lazyView(codingStudentModule, 'codingProblemView');
const codingCompetitionsView = lazyView(codingStudentModule, 'codingCompetitionsView');
const codingCompetitionDetailView = lazyView(codingStudentModule, 'codingCompetitionDetailView');
const codingLeaderboardView = lazyView(codingStudentModule, 'codingLeaderboardView');
const codingHistoryView = lazyView(codingStudentModule, 'codingHistoryView');
const projectsStudentModule = () => import('./views/projects_student.js');
const studentProjectsView = lazyView(projectsStudentModule, 'studentProjectsView');
const projectEditorView = lazyView(projectsStudentModule, 'projectEditorView');
const studentProjectDetailView = lazyView(projectsStudentModule, 'studentProjectDetailView');
const recruiterExplorerModule = () => import('./views/recruiter_explorer.js');
const recruiterTalentExplorerView = lazyView(recruiterExplorerModule, 'recruiterTalentExplorerView');
const recruiterStudentProfileView = lazyView(recruiterExplorerModule, 'recruiterStudentProfileView');
const recruiterProjectDetailView = lazyView(recruiterExplorerModule, 'recruiterProjectDetailView');
const cmsCodingProjectsModule = () => import('./views/cms_coding_projects.js');
const cmsCodingView = lazyView(cmsCodingProjectsModule, 'cmsCodingView');
const cmsProjectsVerificationView = lazyView(cmsCodingProjectsModule, 'cmsProjectsVerificationView');
const cmsVisibilityView = lazyView(cmsCodingProjectsModule, 'cmsVisibilityView');
const recommendationsModule = () => import('./views/recommendations.js');
const recommendationsView = lazyView(recommendationsModule, 'recommendationsView');
const recruiterMatchedCandidatesView = lazyView(recommendationsModule, 'recruiterMatchedCandidatesView');
const adminRecommendationsView = lazyView(recommendationsModule, 'adminRecommendationsView');
const mockInterviewStudentModule = () => import('./views/mock_interview_student.js');
const mockInterviewHubView = lazyView(mockInterviewStudentModule, 'mockInterviewHubView');
const mockInterviewRoomView = lazyView(mockInterviewStudentModule, 'mockInterviewRoomView');
const mockInterviewReportView = lazyView(mockInterviewStudentModule, 'mockInterviewReportView');
const mockInterviewHistoryView = lazyView(mockInterviewStudentModule, 'mockInterviewHistoryView');
const mockInterviewRoadmapView = lazyView(mockInterviewStudentModule, 'mockInterviewRoadmapView');
const mockInterviewAdminModule = () => import('./views/mock_interview_admin.js');
const cmsMockInterviewsView = lazyView(mockInterviewAdminModule, 'cmsMockInterviewsView');
const helpdeskModule = () => import('./views/helpdesk.js');
const studentHelpDeskView = lazyView(helpdeskModule, 'studentHelpDeskView');
const ticketDetailView = lazyView(helpdeskModule, 'ticketDetailView');
const manageHelpDeskView = lazyView(helpdeskModule, 'manageHelpDeskView');
const academyStudentModule = () => import('./views/academy_student.js');
const academyOverviewView = lazyView(academyStudentModule, 'academyOverviewView');
const academyCatalogView = lazyView(academyStudentModule, 'academyCatalogView');
const academyCourseView = lazyView(academyStudentModule, 'academyCourseView');
const academyLessonView = lazyView(academyStudentModule, 'academyLessonView');
const academyAttemptView = lazyView(academyStudentModule, 'academyAttemptView');
const academyMyLearningView = lazyView(academyStudentModule, 'academyMyLearningView');
const academyAssignmentsView = lazyView(academyStudentModule, 'academyAssignmentsView');
const academyExamsView = lazyView(academyStudentModule, 'academyExamsView');
const academyCertificatesView = lazyView(academyStudentModule, 'academyCertificatesView');
const academyAdminModule = () => import('./views/academy_admin.js');
const cmsAcademyOverviewView = lazyView(academyAdminModule, 'cmsAcademyOverviewView');
const cmsAcademyCoursesView = lazyView(academyAdminModule, 'cmsAcademyCoursesView');
const cmsAcademyCourseView = lazyView(academyAdminModule, 'cmsAcademyCourseView');
const cmsAcademyEnrollmentsView = lazyView(academyAdminModule, 'cmsAcademyEnrollmentsView');
const cmsAcademyAssessmentsView = lazyView(academyAdminModule, 'cmsAcademyAssessmentsView');
const cmsAcademyEvaluationView = lazyView(academyAdminModule, 'cmsAcademyEvaluationView');
const cmsAcademyCertificatesView = lazyView(academyAdminModule, 'cmsAcademyCertificatesView');
const cmsAcademyReportsView = lazyView(academyAdminModule, 'cmsAcademyReportsView');

const softSkillsModule = () => import('./views/soft_skills_student.js');
const softSkillsHubView = lazyView(softSkillsModule, 'softSkillsHubView');
const progressView = lazyView(softSkillsModule, 'progressView');
const roadmapView = lazyView(softSkillsModule, 'roadmapView');
const trainerView = lazyView(softSkillsModule, 'trainerView');
const readinessView = lazyView(softSkillsModule, 'readinessView');
const skillsAcademyView = lazyView(softSkillsModule, 'skillsAcademyView');
const skillsCourseView = lazyView(softSkillsModule, 'skillsCourseView');
const softPracticeModule = () => import('./views/soft_skills_practice.js');
const speakingView = lazyView(softPracticeModule, 'speakingView');
const interviewStudioView = lazyView(softPracticeModule, 'interviewStudioView');
const discussionView = lazyView(softPracticeModule, 'discussionView');
const publicSpeakingView = lazyView(softPracticeModule, 'publicSpeakingView');
const evaluatorView = lazyView(softPracticeModule, 'evaluatorView');
const challengesView = lazyView(softPracticeModule, 'challengesView');
const softSessionView = lazyView(softPracticeModule, 'sessionView');
const softAdminModule = () => import('./views/soft_skills_admin.js');
const cmsSoftSkillsView = lazyView(softAdminModule, 'cmsSoftSkillsView');
const cmsSoftSkillsCourseView = lazyView(softAdminModule, 'cmsSoftSkillsCourseView');
const cmsSoftSkillsStudentView = lazyView(softAdminModule, 'cmsSoftSkillsStudentView');

/* Career Development & Events Center */
const eventsStudent = () => import('./views/events_student.js');
const eventsManage = () => import('./views/events_manage.js');
const eventsEvent = () => import('./views/events_event.js');
/** The same address shows students their page and everyone else the staff page. */
const byRole = (student, staff) => (ctx) => (is.student() ? student : staff)(ctx);

const root = document.getElementById('app');

/* ==========================================================================
   Routes
   ========================================================================== */
define('/login', authView, { public: true });
define('/register', (ctx) => authView({ ...ctx, query: { ...ctx.query, mode: 'register' } }), { public: true });
define('/officer/login', officerAuthView, { public: true });

/* Help, contact and legal pages, linked from the footer. Anyone may read them, signed in or not. */
const infoModule = () => import('./views/info_pages.js');
const INFO_VIEWS = { '/about': 'aboutView', '/help': 'helpView', '/faqs': 'faqsView', '/contact': 'contactView' };
for (const path of Object.keys(INFO_PAGES)) {
  define(path, INFO_VIEWS[path]
    ? lazyView(infoModule, INFO_VIEWS[path])
    : (ctx) => infoModule().then(m => m.legalView(path)(ctx)), { info: true });
}

// Home resolves by role.
define('/', (ctx) => {
  if (is.student()) return studentDashboard(ctx);
  if (is.recruiter()) return recruiterDashboard(ctx);
  if (is.officer()) return officerDashboardView(ctx);
  return adminDashboard(ctx);
});

define('/drives', drivesList, { roles: ['student', 'admin'] });
// Admins see the management view of a drive; the student view needs the
// eligibility data the server sends only to students (BUG-018).
define('/drives/:id', (ctx) => (state.user?.role === 'admin' ? recruiterDriveDetail(ctx) : driveDetail(ctx)), { roles: ['student', 'admin'] });
define('/recommendations', recommendationsView, { roles: ['student'] });
define('/applications', myApplications, { roles: ['student'] });
define('/applications/:id', applicationDetail);
define('/profile', (at) => (is.student() ? studentProfile(at) : accountProfile(at)), { roles: ['student', 'recruiter', 'officer'] });
define('/account', adminAccount, { roles: ['admin'] });

/* --- Student Career Guidance routes --- */
define('/career', careerDashboardView, { roles: ['student'] });
define('/career/resume', resumeBuilderView, { roles: ['student'] });
define('/career/resume-analysis', resumeAnalysisView, { roles: ['student'] });
define('/career/resources', careerResourcesView, { roles: ['student'] });
define('/career/links', learningLinksView, { roles: ['student'] });
define('/career/interviews', interviewPrepView, { roles: ['student'] });
define('/career/roadmaps', careerRoadmapsView, { roles: ['student'] });

/* --- Student AI Mock Interview routes --- */
define('/mock-interviews', mockInterviewHubView, { roles: ['student'] });
define('/mock-interviews/history', mockInterviewHistoryView, { roles: ['student'] });
define('/mock-interviews/roadmap', mockInterviewRoadmapView, { roles: ['student'] });
define('/mock-interviews/session/:id', mockInterviewRoomView, { roles: ['student'] });
define('/mock-interviews/report/:id', mockInterviewReportView, { roles: ['student', 'officer', 'admin'] });

/* --- Student Online Assessment routes --- */
define('/assessments', assessmentsListView, { roles: ['student'] });
define('/assessments/history', assessmentHistoryView, { roles: ['student'] });
define('/assessments/attempt/:attemptId', assessmentRunnerView, { roles: ['student'] });
define('/assessments/results/:resultId', assessmentResultView, { roles: ['student', 'officer', 'admin'] });
define('/assessments/:id', assessmentDetailView, { roles: ['student'] });

/* --- Officer & Admin CMS routes --- */
define('/officer/dashboard', officerDashboardView, { roles: ['officer', 'admin'] });
define('/cms/career', cmsCareerView, { roles: ['officer', 'admin'] });
define('/cms/assessments', cmsAssessmentsView, { roles: ['officer', 'admin'] });
define('/cms/assessments/:id', cmsAssessmentBuilderView, { roles: ['officer', 'admin'] });
define('/cms/questions', cmsQuestionBankView, { roles: ['officer', 'admin'] });
define('/cms/reports', cmsReportsView, { roles: ['officer', 'admin'] });
define('/cms/reports/:id', cmsAssessmentReportDetailView, { roles: ['officer', 'admin'] });
define('/cms/coding', cmsCodingView, { roles: ['officer', 'admin'] });
define('/cms/projects', cmsProjectsVerificationView, { roles: ['officer', 'admin'] });
define('/cms/visibility', cmsVisibilityView, { roles: ['officer', 'admin'] });
define('/cms/mock-interviews', cmsMockInterviewsView, { roles: ['officer', 'admin'] });

/* --- Student Coding Challenge routes --- */
define('/coding', codingHubView, { roles: ['student'] });
define('/coding/problems/:id', codingProblemView, { roles: ['student', 'officer', 'admin'] });
define('/coding/competitions', codingCompetitionsView, { roles: ['student', 'officer', 'admin'] });
define('/coding/competitions/:id', codingCompetitionDetailView, { roles: ['student', 'officer', 'admin'] });
define('/coding/leaderboard', codingLeaderboardView, { roles: ['student', 'officer', 'admin', 'recruiter'] });
define('/coding/history', codingHistoryView, { roles: ['student'] });

/* --- Student Project Showcase routes --- */
define('/projects', studentProjectsView, { roles: ['student'] });
define('/projects/new', projectEditorView, { roles: ['student'] });
define('/projects/:id/edit', projectEditorView, { roles: ['student'] });
define('/projects/:id', studentProjectDetailView, { roles: ['student', 'officer', 'admin'] });

/* --- Recruiter routes --- */
define('/recruiter/new', driveEditor, { roles: ['recruiter', 'admin'] });
define('/recruiter/drives', recruiterDrives, { roles: ['recruiter'] });
define('/recruiter/applicants', applicantBoard, { roles: ['recruiter'] });
define('/recruiter/drives/:id', recruiterDriveDetail, { roles: ['recruiter', 'admin'] });
define('/recruiter/drives/:id/edit', driveEditor, { roles: ['recruiter', 'admin'] });
define('/recruiter/drives/:id/applicants', applicantBoard, { roles: ['recruiter', 'admin'] });
define('/recruiter/drives/:id/slots', interviewSlotsView, { roles: ['recruiter', 'admin'] });
define('/recruiter/drives/:id/matches', recruiterMatchedCandidatesView, { roles: ['recruiter', 'admin', 'officer'] });
define('/recruiter/matches', recruiterMatchedCandidatesView, { roles: ['recruiter', 'admin', 'officer'] });
define('/recruiter/talent', recruiterTalentExplorerView, { roles: ['recruiter', 'admin', 'officer'] });
define('/recruiter/talent/:id', recruiterStudentProfileView, { roles: ['recruiter', 'admin', 'officer'] });
define('/recruiter/projects/:id', recruiterProjectDetailView, { roles: ['recruiter', 'admin', 'officer'] });
define('/company', companyProfile, { roles: ['recruiter'] });

/* --- Admin routes --- */
define('/admin/drives', adminDrives, { roles: ['admin'] });
define('/admin/users', adminUsers, { roles: ['admin'] });
define('/admin/analytics', adminAnalytics, { roles: ['admin'] });
define('/admin/ai', adminAiView, { roles: ['admin'] });
define('/admin/announcements', adminAnnouncements, { roles: ['admin'] });
define('/admin/career-assessment', adminCareerAssessmentView, { roles: ['admin'] });
define('/admin/recommendations', adminRecommendationsView, { roles: ['admin', 'officer'] });

define('/announcements', announcementsView);
define('/notifications', notificationsView);

/* --- AI Help Desk routes --- */
define('/helpdesk', studentHelpDeskView, { roles: ['student'] });
define('/helpdesk/:id', ticketDetailView, { roles: ['student', 'officer', 'admin'] });
define('/helpdesk-manage', manageHelpDeskView, { roles: ['officer', 'admin'] });

// MESKC Skill Academy (learning and certification)
define('/academy', academyOverviewView, { roles: ['student'] });
define('/academy/courses', academyCatalogView, { roles: ['student'] });
define('/academy/courses/:id', academyCourseView, { roles: ['student'] });
define('/academy/learn/:id', academyLessonView, { roles: ['student'] });
define('/academy/attempt/:kind/:id', academyAttemptView, { roles: ['student'] });
define('/academy/my-learning', academyMyLearningView, { roles: ['student'] });
define('/academy/assignments', academyAssignmentsView, { roles: ['student'] });
define('/academy/exams', academyExamsView, { roles: ['student'] });
define('/academy/certificates', academyCertificatesView, { roles: ['student'] });
define('/cms/academy', cmsAcademyOverviewView, { roles: ['officer', 'admin'] });
define('/cms/academy/courses', cmsAcademyCoursesView, { roles: ['officer', 'admin'] });
define('/cms/academy/courses/:id', cmsAcademyCourseView, { roles: ['officer', 'admin'] });
define('/cms/academy/enrollments', cmsAcademyEnrollmentsView, { roles: ['officer', 'admin'] });
define('/cms/academy/assessments', cmsAcademyAssessmentsView, { roles: ['officer', 'admin'] });
define('/cms/academy/evaluation', cmsAcademyEvaluationView, { roles: ['officer', 'admin'] });
define('/cms/academy/certificates', cmsAcademyCertificatesView, { roles: ['officer', 'admin'] });
define('/cms/academy/reports', cmsAcademyReportsView, { roles: ['officer', 'admin'] });

// AI Soft Skills Development Center
define('/soft-skills', softSkillsHubView, { roles: ['student'] });
define('/soft-skills/speaking', speakingView, { roles: ['student'] });
define('/soft-skills/interview', interviewStudioView, { roles: ['student'] });
define('/soft-skills/discussion', discussionView, { roles: ['student'] });
define('/soft-skills/public-speaking', publicSpeakingView, { roles: ['student'] });
define('/soft-skills/evaluator', evaluatorView, { roles: ['student'] });
define('/soft-skills/trainer', trainerView, { roles: ['student'] });
define('/soft-skills/academy', skillsAcademyView, { roles: ['student'] });
define('/soft-skills/academy/:id', skillsCourseView, { roles: ['student'] });
define('/soft-skills/challenges', challengesView, { roles: ['student'] });
define('/soft-skills/roadmap', roadmapView, { roles: ['student'] });
define('/soft-skills/readiness', readinessView, { roles: ['student'] });
define('/soft-skills/progress', progressView, { roles: ['student'] });
define('/soft-skills/session/:id', softSessionView, { roles: ['student'] });
define('/cms/soft-skills', cmsSoftSkillsView, { roles: ['officer', 'admin'] });
define('/cms/soft-skills/courses/:id', cmsSoftSkillsCourseView, { roles: ['officer', 'admin'] });
define('/cms/soft-skills/students/:id', cmsSoftSkillsStudentView, { roles: ['officer', 'admin'] });

// Career Development & Events Center. Fixed addresses come before /events/:id.
const RUNS_EVENTS = { roles: ['admin', 'officer', 'recruiter'] };
define('/events', byRole(lazyView(eventsStudent, 'eventsHubView'), lazyView(eventsManage, 'eventsStaffHubView')));
define('/events/c/:slug', byRole(lazyView(eventsStudent, 'eventsBrowseView'), lazyView(eventsManage, 'eventsListView')));
define('/events/certificates', byRole(lazyView(eventsStudent, 'eventCertificatesView'), lazyView(eventsManage, 'eventCertificatesStaffView')), { roles: ['student', 'admin', 'officer'] });
define('/events/browse', lazyView(eventsStudent, 'eventsBrowseView'), { roles: ['student'] });
define('/events/registrations', lazyView(eventsStudent, 'eventRegistrationsView'), { roles: ['student'] });
define('/events/activities', lazyView(eventsStudent, 'eventActivitiesView'), { roles: ['student'] });
define('/events/checkin', lazyView(eventsStudent, 'eventCheckinView'), { roles: ['student'] });
define('/events/checkin/:token', lazyView(eventsStudent, 'eventCheckinView'), { roles: ['student'] });
define('/events/manage', lazyView(eventsManage, 'eventsListView'), RUNS_EVENTS);
define('/events/approvals', lazyView(eventsManage, 'eventApprovalsView'), { roles: ['admin'] });
define('/events/categories', lazyView(eventsManage, 'eventCategoriesView'), { roles: ['admin'] });
define('/events/analytics', lazyView(eventsManage, 'eventAnalyticsView'), RUNS_EVENTS);
define('/events/new', lazyView(eventsEvent, 'eventEditorView'), RUNS_EVENTS);
define('/events/manage/:id', lazyView(eventsEvent, 'eventManageView'), RUNS_EVENTS);
define('/events/manage/:id/edit', lazyView(eventsEvent, 'eventEditorView'), RUNS_EVENTS);
define('/events/manage/:id/screen/:sid', lazyView(eventsEvent, 'eventScreenView'), RUNS_EVENTS);
define('/events/:id', byRole(lazyView(eventsStudent, 'eventDetailView'), lazyView(eventsEvent, 'eventManageView')));

// MESKC CONNECT, the student community. The server decides who may do what.
const connectFeed = () => import('./views/connect_feed.js');
const connectProjects = () => import('./views/connect_projects.js');
const connectPeople = () => import('./views/connect_people.js');
const connectChat = () => import('./views/connect_chat.js');
const COMMUNITY = { roles: ['student', 'officer', 'admin'] };
[
  ['', connectFeed, 'connectHomeView'], ['/channels', connectFeed, 'connectChannelsView'], ['/channels/:slug', connectFeed, 'connectChannelView'], ['/posts/:id', connectFeed, 'connectPostView'],
  ['/discussions', connectFeed, 'connectDiscussionsView'], ['/saved', connectFeed, 'connectSavedView'], ['/discover', connectFeed, 'connectDiscoverView'], ['/search', connectFeed, 'connectSearchView'],
  ['/projects', connectProjects, 'connectProjectsView'], ['/projects/new', connectProjects, 'connectProjectFormView'], ['/projects/:id', connectProjects, 'connectProjectView'], ['/projects/:id/edit', connectProjects, 'connectProjectFormView'],
  ['/people', connectPeople, 'connectPeopleView'], ['/people/:id', connectPeople, 'connectProfileView'], ['/leaderboard', connectPeople, 'connectLeaderboardView'], ['/settings', connectPeople, 'connectSettingsView'],
  ['/messages', connectChat, 'connectMessagesView'], ['/messages/:id', connectChat, 'connectMessagesView'], ['/manage', () => import('./views/connect_manage.js'), 'connectManageView']
].forEach(([path, load, view]) => define(`/connect${path}`, lazyView(load, view), COMMUNITY));

/* ==========================================================================
   Navigation model
   ========================================================================== */
const unreadLabel = () => (state.unread > 99 ? '99+' : String(state.unread || 0));

/* The menu is a flat list. { group } is a heading, { fold } a module that opens
   and closes, and `under` puts a page inside the module with that name.
   `also` lists addresses outside the entry's own that belong to it. */
const module = (fold, label, icn, pages) => [{ fold, label, icon: icn }, ...pages.filter(Boolean).map(([name, href, i, also, extra]) => ({ label: name, href, icon: i, under: fold, also, extra }))];

/** MESKC CONNECT. Absent until the server has it, and never shown to recruiters. */
function connectNav() {
  if (!state.meta.community || is.recruiter()) return [];
  const waiting = () => el(`span.pill${unreadChats() ? '' : '.hidden'}`, { 'data-connect-unread': '', text: unreadChats() > 99 ? '99+' : String(unreadChats()) });
  return [
    { group: 'Community' },
    ...module('connect', 'MESKC Connect', 'share', is.student() ? [
      ['Community home', '#/connect', 'home', /^\/connect\/(posts|search|discover)/],
      ['My discussions', '#/connect/discussions', 'quote'],
      ['Project collaboration', '#/connect/projects', 'rocket'],
      ['Channels', '#/connect/channels', 'hash'],
      ['Messages', '#/connect/messages', 'chat', null, waiting],
      ['My groups', '#/connect/messages?kind=groups', 'users'],
      ['People', '#/connect/people', 'user-plus'],
      ['Saved posts', '#/connect/saved', 'bookmark'],
      ['Community leaderboard', '#/connect/leaderboard', 'trophy'],
      ['Community settings', '#/connect/settings', 'settings']
    ] : [
      ['Community home', '#/connect', 'home', /^\/connect\/(posts|search|discover|leaderboard)/],
      ['Reports and moderation', '#/connect/manage', 'shield'],
      ['Channels', '#/connect/channels', 'hash'],
      ['Student projects', '#/connect/projects', 'rocket'],
      ['Members', '#/connect/manage?tab=members', 'users', /^\/connect\/people/],
      ['Community activity', '#/connect/manage?tab=activity', 'chart']
    ])
  ];
}

function eventsNav() {
  const own = is.student()
    ? [['My registrations', '#/events/registrations', 'clipboard'], ['My career activities', '#/events/activities', 'activity'], ['Event certificates', '#/events/certificates', 'award']]
    : [is.admin() && ['Event approvals', '#/events/approvals', 'check-circle'], [is.recruiter() ? 'Our events' : 'All events', '#/events/manage', 'list', /^\/events\/new$/],
      !is.recruiter() && ['Event certificates', '#/events/certificates', 'award'], ['Event analytics', '#/events/analytics', 'chart']];
  return module('events', 'Events', 'calendar', [
    ['Events Center', '#/events', 'home'],
    ...(state.meta.event_sections || []).map(s => [s.name, `#/events/c/${s.slug}`, s.icon]), ...own
  ]);
}

/** The modules students learn with. Every entry is a page of its own. */
const studentModules = () => [
  ...eventsNav(),
  ...module('career', 'Career & Skills', 'compass', [
    ['Career guidance', '#/career', 'compass'],
    ['Career roadmaps', '#/career/roadmaps', 'map'],
    ['Skill gap analysis', '#/recommendations?tab=skills', 'gauge'],
    ['Learning resources', '#/career/resources', 'book'],
    ['Learning links', '#/career/links', 'link'],
    ['Interview preparation', '#/career/interviews', 'chat'],
    ['AI mock interview', '#/mock-interviews', 'mic'],
    ['Resume builder', '#/career/resume', 'file'],
    ['Resume analysis', '#/career/resume-analysis', 'gauge'],
    ['Project showcase', '#/projects', 'rocket']
  ]),
  ...module('assessment', 'Online Assessment', 'clipboard', [
    ['All assessments', '#/assessments', 'list'],
    ['Aptitude tests', '#/assessments?group=aptitude', 'brain'],
    ['Technical assessments', '#/assessments?group=technical', 'settings'],
    ['Programming assessments', '#/assessments?group=programming', 'code'],
    ['Assessment history', '#/assessments/history', 'history', /^\/assessments\/results\//]
  ]),
  ...module('coding', 'Coding Challenge', 'code', [
    ['Practice problems', '#/coding', 'code'],
    ['Programming contests', '#/coding/competitions', 'trophy'],
    ['Leaderboard', '#/coding/leaderboard', 'bars'],
    ['My submissions', '#/coding/history', 'history']
  ]),
  ...module('soft', 'Soft Skills', 'chat', [
    ['Soft skills center', '#/soft-skills', 'home'],
    ['Speaking coach', '#/soft-skills/speaking', 'chat'],
    ['Communication check', '#/soft-skills/evaluator', 'gauge'],
    ['Interview studio', '#/soft-skills/interview', 'mic'],
    ['Group discussion', '#/soft-skills/discussion', 'users'],
    ['Public speaking', '#/soft-skills/public-speaking', 'megaphone'],
    ['Grammar and vocabulary', '#/soft-skills/trainer', 'pencil'],
    ['Soft skills courses', '#/soft-skills/academy', 'cap'],
    ['Daily challenges', '#/soft-skills/challenges', 'puzzle'],
    ['Skills roadmap', '#/soft-skills/roadmap', 'map'],
    ['Interview readiness', '#/soft-skills/readiness', 'shield'],
    ['Progress tracking', '#/soft-skills/progress', 'trend']
  ]),
  ...module('academy', 'Skill Academy', 'cap', [
    ['Academy dashboard', '#/academy', 'home'],
    ['Browse courses', '#/academy/courses', 'layers'],
    ['My learning', '#/academy/my-learning', 'book', /^\/academy\/(learn|attempt)\//],
    ['Assignments', '#/academy/assignments', 'file-check'],
    ['Examinations', '#/academy/exams', 'clipboard'],
    ['Completed courses', '#/academy/my-learning?tab=completed', 'history'],
    ['My certificates', '#/academy/certificates', 'award']
  ])
];

/** The same modules as the officer and the placement cell run them. */
const staffModules = () => [
  ...eventsNav(),
  ...module('career', 'Career & Skills', 'compass', [
    ['Career resources', '#/cms/career?tab=resources', 'book'],
    ['Learning links', '#/cms/career?tab=links', 'link'],
    ['Interview guides', '#/cms/career?tab=interviews', 'chat'],
    ['Career roadmaps', '#/cms/career?tab=roadmaps', 'map'],
    ['Career announcements', '#/cms/career?tab=announcements', 'megaphone'],
    ['AI mock interviews', '#/cms/mock-interviews', 'mic', /^\/mock-interviews\/report\//],
    ['Project verification', '#/cms/projects', 'rocket', /^\/projects\//]
  ]),
  ...module('assessment', 'Online Assessment', 'clipboard', [
    ['Assessments', '#/cms/assessments', 'clipboard'],
    ['Question bank', '#/cms/questions', 'help'],
    ['Assessment reports', '#/cms/reports', 'report', /^\/assessments\/results\//]
  ]),
  ...module('coding', 'Coding Challenge', 'code', [
    ['Coding questions', '#/cms/coding?tab=questions', 'code', /^\/coding\/problems\//],
    ['Coding competitions', '#/cms/coding?tab=competitions', 'trophy', /^\/coding\/competitions/],
    ['Student submissions', '#/cms/coding?tab=submissions', 'history'],
    ['Leaderboard', '#/coding/leaderboard', 'bars']
  ]),
  ...module('soft', 'Soft Skills', 'chat', [
    ['Skills analytics', '#/cms/soft-skills?tab=overview', 'chart'],
    ['Student progress', '#/cms/soft-skills?tab=students', 'trend', /^\/cms\/soft-skills\/students\//],
    ['Departments', '#/cms/soft-skills?tab=departments', 'building'],
    ['Assigned training', '#/cms/soft-skills?tab=training', 'user-check'],
    ['Soft skills courses', '#/cms/soft-skills?tab=courses', 'cap', /^\/cms\/soft-skills\/courses\//],
    ['Training resources', '#/cms/soft-skills?tab=resources', 'book'],
    ['Practice topics', '#/cms/soft-skills?tab=topics', 'list'],
    ['Skills question bank', '#/cms/soft-skills?tab=questions', 'help']
  ]),
  ...module('academy', 'Skill Academy', 'cap', [
    ['Academy overview', '#/cms/academy', 'home'],
    ['Courses and content', '#/cms/academy/courses', 'book'],
    ['Student enrolment', '#/cms/academy/enrollments', 'user-plus'],
    ['Quizzes and exams', '#/cms/academy/assessments', 'clipboard'],
    ['Assignment evaluation', '#/cms/academy/evaluation', 'file-check'],
    ['Certificate approval', '#/cms/academy/certificates', 'award'],
    ['Academy reports', '#/cms/academy/reports', 'report']
  ])
];

/** One drive and its applicants belong to the first page of whoever runs it. */
const RUNS_DRIVES = /^\/recruiter\/(drives|applicants)/;

function navItems() {
  const unread = el(`span.pill${state.unread ? '' : '.hidden'}`, { text: unreadLabel() });

  const common = [
    { label: 'Announcements', href: '#/announcements', icon: 'megaphone' },
    { label: 'Notifications', href: '#/notifications', icon: 'bell', extra: unread }
  ];

  if (is.student()) {
    return [
      { group: 'Placement' },
      { label: 'Dashboard', href: '#/', icon: 'home' },
      { label: 'Smart matches', href: '#/recommendations', icon: 'sparkle' },
      { label: 'Drives', href: '#/drives', icon: 'target' },
      { label: 'My applications', href: '#/applications', icon: 'send' },
      { group: 'Learning and development' },
      ...studentModules(),
      ...connectNav(),
      { group: 'You' },
      { label: 'My profile', href: '#/profile', icon: 'user' },
      { label: 'AI help desk', href: '#/helpdesk', icon: 'headset' },
      ...common
    ];
  }

  if (is.recruiter()) {
    return [
      { group: 'Hiring' },
      { label: 'My drives', href: '#/', icon: 'home', also: RUNS_DRIVES },
      { label: 'Post a drive', href: '#/recruiter/new', icon: 'plus' },
      { label: 'Candidate matches', href: '#/recruiter/matches', icon: 'sparkle' },
      { group: 'Talent and engagement' },
      ...module('talent', 'Talent Explorer', 'search', [
        ['Student talent', '#/recruiter/talent', 'users'],
        ['Verified projects', '#/recruiter/talent?tab=projects', 'rocket', /^\/recruiter\/projects\//],
        ['Coding performance', '#/recruiter/talent?tab=coding', 'code'],
        ['Shortlisted candidates', '#/recruiter/talent?tab=shortlists', 'star']
      ]),
      ...eventsNav(),
      { group: 'Company' },
      { label: 'Company profile', href: '#/company', icon: 'building' },
      { group: 'You' },
      { label: 'My profile', href: '#/profile', icon: 'user' },
      ...common
    ];
  }

  if (is.officer()) {
    return officerNav([
      { group: 'Workspace' },
      { label: 'Dashboard', href: '#/', icon: 'home', also: RUNS_DRIVES },
      { label: 'Job recommendations', href: '#/admin/recommendations', icon: 'sparkle' },
      { label: 'Recruiter visibility', href: '#/cms/visibility', icon: 'eye' },
      { group: 'Learning and development' },
      ...staffModules(),
      ...connectNav(),
      { group: 'Communication' },
      { label: 'AI help desk', href: '#/helpdesk-manage', icon: 'headset', also: /^\/helpdesk\// },
      { group: 'You' },
      { label: 'My profile', href: '#/profile', icon: 'user' },
      ...common
    ]);
  }

  return [
    { group: 'Placement cell' },
    { label: 'Overview', href: '#/', icon: 'home', also: RUNS_DRIVES },
    { label: 'Job recommendations', href: '#/admin/recommendations', icon: 'sparkle' },
    { label: 'Drive approvals', href: '#/admin/drives', icon: 'check-circle' },
    { label: 'All drives', href: '#/drives', icon: 'target' },
    { label: 'Talent explorer', href: '#/recruiter/talent', icon: 'search', also: /^\/recruiter\/projects\// },
    { label: 'Recruiter visibility', href: '#/cms/visibility', icon: 'eye' },
    { label: 'Accounts', href: '#/admin/users', icon: 'users' },
    { label: 'Officer and module hub', href: '#/admin/career-assessment', icon: 'shield' },
    { label: 'AI service', href: '#/admin/ai', icon: 'sparkle' },
    { label: 'Analytics', href: '#/admin/analytics', icon: 'chart' },
    { group: 'Learning and development' },
    ...staffModules(),
    ...connectNav(),
    { group: 'Communication' },
    { label: 'AI help desk', href: '#/helpdesk-manage', icon: 'headset', also: /^\/helpdesk\// },
    { label: 'Post announcements', href: '#/admin/announcements', icon: 'pencil' },
    { group: 'You' },
    { label: 'My account', href: '#/account', icon: 'user' },
    ...common
  ];
}

/* The officer menu shows only modules the officer has been granted; the
   pages themselves are refused by the server otherwise (BUG-037). */
function officerNav(items) {
  const allowed = items.filter(item => !item.href || canOpen(item.href));
  // Drop modules, then headings, left with nothing in them.
  const filled = allowed.filter(item => !item.fold || allowed.some(i => i.under === item.fold));
  return filled.filter((item, i) => !item.group || (filled[i + 1] && !filled[i + 1].group));
}

const addressOf = (item) => {
  const [path, qs = ''] = item.href.slice(1).split('?');
  return { path, query: Object.entries(Object.fromEntries(new URLSearchParams(qs))) };
};

/** The entry for the page on screen: its exact tab, else a page that belongs to it, else the closest address above it. */
function findActive(items, currentPath, currentQuery) {
  const links = items.filter(i => i.href).map(item => ({ item, ...addressOf(item) }));
  const tab = links.find(l => l.query.length && l.path === currentPath && l.query.every(([k, v]) => currentQuery[k] === v));
  const owner = tab || links.find(l => l.item.also?.test(currentPath));
  if (owner) return owner.item;
  const above = links.filter(l => currentPath === l.path || currentPath.startsWith(`${l.path}/`));
  return above.reduce((best, l) => (!best || l.path.length > best.path.length ? l : best), null)?.item;
}

/** The menu as a flat list for quick search, each entry with its module or section heading. */
function searchPages() {
  let section = '';
  let inside = '';
  return navItems().flatMap(item => {
    if (item.group) { section = item.group; return []; }
    if (item.fold) { inside = item.label; return []; }
    return [{ label: item.label, href: item.href, icon: item.icon, section: item.under ? inside : section }];
  }).concat(Object.entries(INFO_PAGES).map(([path, p]) => ({ label: p.label, href: `#${path}`, icon: p.icon, section: p.section })));
}
const quickSearch = () => { if (state.user) openQuickSearch(searchPages()); };
document.addEventListener('keydown', (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== 'k' || !state.user) return;
  e.preventDefault();
  closeMenu?.();
  quickSearch();
});

const ROLE_LABEL = {
  student: 'Student',
  recruiter: 'Recruiter',
  officer: 'Career and assessment officer',
  admin: 'Placement cell'
};

function brand() {
  return el('a.brand', { href: '#/', 'aria-label': 'MES Placement Portal, M.E.S Kalladi College: home' },
    el('span.brand-logo', {}, logoMark()),
    brandWords()
  );
}

/** The placement cell has no photo, so its avatar stays as initials. */
const ownAvatar = () => avatar(canChangePhoto() ? state.user.id : null, state.user.name);

/** Modules the reader opened or closed by hand; the others follow the page on screen. */
const menuChoice = new Map();
let lastPage = null;

/** Icons only, so a module's pages open beside it instead of below. */
const slimNow = (side) => window.portalMenu.isSlim() && !side.classList.contains('open');

/** A module: a button that opens and closes the list of its pages. */
function navFold(item, items, activeItem, link, getSide) {
  const kids = items.filter(i => i.under === item.fold);
  const here = kids.includes(activeItem);
  const id = `nav-${item.fold}`;
  const list = el('div.nav-sub', { id, role: 'group', 'aria-label': item.label }, el('div.nav-sub-in', {}, kids.map(link)));
  let open = menuChoice.get(item.fold) ?? here;
  const show = () => {
    list.inert = !open;                    // closed pages cannot be reached with the keyboard either
    list.classList.toggle('open', open);
    head.setAttribute('aria-expanded', String(open && !slimNow(getSide())));
  };
  const head = el(`button.nav-head${here ? '.holds-active' : ''}`, {
    type: 'button', 'aria-controls': id, 'aria-expanded': String(open),
    onclick: () => {
      const side = getSide();
      if (slimNow(side)) return openFly(side, head, item, kids.map(link));
      open = !open;
      menuChoice.set(item.fold, open);
      show();
      if (open) setTimeout(() => reveal(head, list), 260);
    }
  }, el('span.ico', {}, icon(item.icon)), el('span.label', { text: item.label }), el('span.nav-chev', {}, icon('chevron-down')));
  return { nodes: [head, list], show };
}

/** Scrolls a list opened near the bottom into view, keeping its heading in sight. */
function reveal(head, list) {
  const nav = head.closest('.nav');
  if (!nav || list.inert) return;
  const box = nav.getBoundingClientRect();
  const below = list.getBoundingClientRect().bottom + 8 - box.bottom;
  const room = head.getBoundingClientRect().top - box.top - 4;
  if (below > 0 && room > 0) nav.scrollBy({ top: Math.min(below, room), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

let closeFly = null;

/** The slim menu's version of an open module: its pages in a panel beside the icon. */
function openFly(side, head, item, links) {
  const same = closeFly?.head === head;
  closeFly?.();
  if (same) return;
  side.querySelector('.menu-tip')?.remove();
  const off = new AbortController();
  const on = (target, type, fn, opts) => target.addEventListener(type, fn, { signal: off.signal, ...opts });
  const panel = el('div.nav-fly', { role: 'group', 'aria-label': item.label }, el('div.nav-fly-title', { text: item.label }), links);
  const close = (refocus) => {
    off.abort();
    closeFly = null;
    panel.remove();
    head.setAttribute('aria-expanded', 'false');
    if (refocus === true) head.focus({ preventScroll: true });
  };
  close.head = head;
  closeFly = close;
  head.setAttribute('aria-expanded', 'true');
  side.append(panel);
  const at = head.getBoundingClientRect();
  panel.style.left = `${at.right + 14}px`;
  panel.style.top = `${Math.max(12, Math.min(at.top - 6, window.innerHeight - panel.offsetHeight - 12))}px`;
  (panel.querySelector('a.active') || panel.querySelector('a')).focus({ preventScroll: false });
  on(panel, 'click', (e) => { if (e.target.closest('a')) close(); });
  on(panel, 'focusout', (e) => { if (e.relatedTarget && !panel.contains(e.relatedTarget) && e.relatedTarget !== head) close(); });
  on(document, 'keydown', (e) => { if (e.key === 'Escape') close(true); });
  on(document, 'pointerdown', (e) => { if (!panel.contains(e.target) && !head.contains(e.target)) close(); });
  on(side.querySelector('.nav'), 'scroll', close, { passive: true });
  on(window, 'resize', close);
  on(window, 'hashchange', close);
}

function sidebar(items, activeItem) {
  const link = (item) => {
    const active = item === activeItem;
    return el('a', { href: item.href, class: active ? 'active' : '', 'aria-current': active ? 'page' : null },
      el('span.ico', {}, icon(item.icon)),
      el('span.label', { text: item.label }),
      (typeof item.extra === 'function' ? item.extra() : item.extra) || null
    );
  };
  const folds = [];
  const fold = (item) => {
    const made = navFold(item, items, activeItem, link, () => side);
    folds.push(made);
    return made.nodes;
  };
  const side = el('aside.sidebar', { id: 'sidebar' },
    brand(),
    el('button.icon-btn.menu-x', { type: 'button', 'aria-label': 'Close menu', onclick: () => closeMenu?.(true) }, icon('x')),
    el('nav.nav', { 'aria-label': 'Main' }, items.map(item => {
      if (item.group) return el('div.nav-label', { text: item.group });
      if (item.under) return null;
      return item.fold ? fold(item) : link(item);
    })),
    el('div.sidebar-foot', {},
      ownAvatar(),
      el('div.who', {},
        el('b', { text: state.user.name }),
        el('span', { text: state.user.email, title: state.user.email })
      ),
      el('button.icon-btn', { type: 'button', title: 'Sign out', 'aria-label': 'Sign out', onclick: signOut }, icon('logout'))
    )
  );
  nameIcons(side);
  // The full and the slim menu show an open module differently.
  side.syncFolds = () => { closeFly?.(); folds.forEach(f => f.show()); };
  side.syncFolds();
  // Choosing the page you are on changes nothing, so close the menu here too.
  side.addEventListener('click', (e) => { if (e.target.closest('a')) closeMenu?.(); });
  let from = null;
  side.addEventListener('touchstart', (e) => { from = e.touches[0]; }, { passive: true });
  side.addEventListener('touchend', (e) => {
    const to = e.changedTouches[0];
    if (from && from.clientX - to.clientX > 60 && Math.abs(from.clientY - to.clientY) < 50) closeMenu?.(true);
    from = null;
  }, { passive: true });
  return side;
}

/** The slim menu shows icons only, so pointing at one or tabbing to it names it. */
function nameIcons(side) {
  let tip = null;
  const hide = () => { tip?.remove(); tip = null; };
  const show = (e) => {
    hide();
    const link = e.target.closest('.nav :is(a, .nav-head)');
    if (!link || !slimNow(side) || closeFly) return;
    const r = link.getBoundingClientRect();
    tip = el('div.menu-tip', { 'aria-hidden': 'true', style: { left: `${r.right + 10}px`, top: `${r.top + r.height / 2}px` }, text: link.querySelector('.label').textContent });
    side.append(tip);
  };
  side.addEventListener('mouseover', show);
  side.addEventListener('focusin', show);
  side.addEventListener('mouseleave', hide);
  side.addEventListener('focusout', hide);
  side.querySelector('.nav').addEventListener('scroll', hide, { passive: true });
}

/* Set while the menu lies over the page; pass true to return focus to its button. */
let closeMenu = null;

function openMenu(sidebarNode, opener) {
  const page = sidebarNode.nextElementSibling;
  const onKey = (e) => { if (e.key === 'Escape') closeMenu(true); };
  const scrim = el('div.scrim', { onclick: () => closeMenu(true) });
  closeMenu = (refocus) => {
    closeMenu = null;
    sidebarNode.classList.remove('open');
    sidebarNode.syncFolds();
    scrim.remove();
    page.inert = false;
    document.body.classList.remove('menu-open');
    document.removeEventListener('keydown', onKey);
    opener.setAttribute('aria-expanded', 'false');
    if (refocus) opener.focus({ preventScroll: true });
  };
  document.body.append(scrim);
  document.body.classList.add('menu-open');
  document.addEventListener('keydown', onKey);
  sidebarNode.classList.add('open');
  sidebarNode.syncFolds();
  page.inert = true;                       // nothing behind the menu can be reached
  opener.setAttribute('aria-expanded', 'true');
  sidebarNode.querySelector('.nav a.active, .nav a')?.focus({ preventScroll: true });
}
window.portalMenu.onChange(() => { closeMenu?.(); document.getElementById('sidebar')?.syncFolds?.(); });

function topbar(sidebarNode, section, pageLabel) {
  const menuBtn = el('button.icon-btn.hamburger', {
    type: 'button', 'aria-label': 'Menu', 'aria-controls': 'sidebar',
    'aria-expanded': String(!window.portalMenu.slides() && !window.portalMenu.isSlim()),
    onclick: () => {
      if (window.portalMenu.slides()) return openMenu(sidebarNode, menuBtn);
      window.portalMenu.toggle();
      sidebarNode.syncFolds();
      menuBtn.setAttribute('aria-expanded', String(!window.portalMenu.isSlim()));
    }
  }, icon('menu'));

  return el('header.topbar', {},
    menuBtn,
    el('div.crumbs.grow', {},
      section ? el('span.root', { text: section }) : null,
      section ? el('span.sep', { text: '/' }) : null,
      el('b', { text: pageLabel })
    ),
    quickSearchButton(quickSearch),
    themeButton(),
    el('a.icon-btn', { href: '#/notifications', title: 'Notifications', 'aria-label': 'Notifications' },
      icon('bell'),
      el(`span.count${state.unread ? '' : '.hidden'}`, { text: unreadLabel() })
    ),
    el(canChangePhoto() ? 'a.row.topbar-user' : 'div.row.topbar-user', {
      style: { gap: '10px' },
      href: canChangePhoto() ? '#/profile' : null,
      title: canChangePhoto() ? 'My profile' : null,
      'aria-label': canChangePhoto() ? `My profile, ${state.user.name}` : null
    },
      ownAvatar(),
      el('div.small.topbar-name', { style: { lineHeight: '1.3' } },
        el('div', { style: { fontWeight: '600' }, text: state.user.name.split(' ').slice(0, 2).join(' ').replace(/,$/, '') }),
        el('div.tiny.faint', { text: ROLE_LABEL[state.user.role] })
      )
    )
  );
}

/* ==========================================================================
   Render loop
   ========================================================================== */
let renderToken = 0;
let mountedHash = null;

async function render() {
  const my = ++renderToken;
  const { path, query } = parseHash();
  const found = match(path);

  // --- public certificate verification (signed in or not) ---------------
  // QR codes point at /verify/CODE; inside the app it is #/verify/CODE.
  const fromPath = location.pathname.match(/^\/verify\/?([^/]*)$/);
  if (fromPath || path === '/verify' || path.startsWith('/verify/')) {
    let code = fromPath ? fromPath[1] : (path.split('/')[2] || '');
    try { code = decodeURIComponent(code); } catch (_) { code = ''; }
    const { academyVerifyView } = await import('./views/academy_student.js');
    const view = await academyVerifyView(code);
    if (my !== renderToken) return;
    clear(root).append(el('div.with-footer', {}, view, siteFooter({ compact: true, base: '/' })));
    mountedHash = null;
    return;
  }

  // --- not signed in ---------------------------------------------------
  if (!state.user) {
    syncCareerBotMount();
    if (found?.route.info) {
      const view = await found.route.handler({ params: {}, query });
      if (my !== renderToken) return;
      return mountForVisitor(view, path);
    }
    const view = path === '/officer/login'
      ? await officerAuthView({ params: {}, query })
      : await authView({ params: {}, query: path === '/register' ? { mode: 'register' } : query });
    if (my !== renderToken) return;
    clear(root).append(el('div.with-footer', {}, view, siteFooter({ compact: true })));
    asMain(view);
    mountedHash = null;
    document.title = 'Sign in · MESKC Placement Portal';
    return;
  }

  if (path === '/login' || path === '/register' || path === '/officer/login') return navigate('/');

  if (!found) {
    return mount(el('div.page', {},
      emptyState('compass', 'That page does not exist', 'The link may be out of date.',
        el('a.btn.btn-primary', { href: '#/', text: 'Go to dashboard' }))
    ), path, query);
  }

  const { route, params } = found;

  if (route.roles && !route.roles.includes(state.user.role)) {
    return mount(el('div.page', {},
      emptyState('lock', 'Not available for your account', 'Sign in with an account that has access to this area.',
        el('a.btn.btn-primary', { href: '#/', text: 'Go to dashboard' }))
    ), path, query);
  }

  // Refreshing the page already on screen: keep it, and the reader's place,
  // until the new version is ready.
  const hash = location.hash || '#/';
  const isRefresh = hash === mountedHash;
  if (!isRefresh) mount(el('div.page', {}, loading('Loading…')), path, query);

  try {
    const view = await route.handler({ params, query });
    if (my !== renderToken) return;
    const keepAt = isRefresh ? window.scrollY : 0;
    mount(view, path, query);
    mountedHash = hash;
    window.scrollTo(0, keepAt);
  } catch (e) {
    if (my !== renderToken) return;
    // Loading the page on screen again, with no answer: what is there is
    // better than an error in its place, and may hold something typed.
    if (isRefresh && e.unanswered) { toast(errorText(e), 'error'); return; }
    mountedHash = null;
    // A page's code that failed to arrive needs a full load; no answer to a
    // question only needs asking again.
    const code = !('unanswered' in e) && /import|module/i.test(e.message || '');
    const again = code ? () => location.reload() : render;
    mount(el('div.page', {}, failed(code || e.unanswered || e.message ? e : new Error('Could not load this page.'), again)), path, query);
    if (code) onRestore(() => { if (my === renderToken) location.reload(); });
  }
}

/* Anything typed on the page since it was drawn. Search boxes and filters do
   not count: they are quick to set again. */
let typed = false;
document.addEventListener('input', (e) => {
  if (!e.target.closest('.filters, .filter-bar, .pager, .card-sort, [type="search"], .cb-root')) typed = true;
}, true);

/** The portal is back: load whatever this page is missing. */
function catchUp(bar) {
  if (state.user && !state.meta.departments.length) loadMeta().catch(() => {});
  if (state.user) refreshPhotos();
  if (missed.hash === null) return;
  const here = missed.hash === location.hash;
  missed.hash = null;
  const { path, query } = parseHash();
  if (!here || isFocused(path, query)) return;
  if (typed || document.querySelector('#modal-root > *')) bar.offerReload(() => { mountedHash = null; render(); });
  else { mountedHash = null; render(); }
}

/* The bottom bar on phones: the pages each role opens most, in thumb reach, and
   the full menu. Pages an officer may not open are left out, like in the menu. */
const TABS = {
  student: { '#/': 'Home', '#/drives': 'Drives', '#/applications': 'Applied', '#/career': 'Career' },
  recruiter: { '#/': 'Home', '#/recruiter/new': 'Post', '#/recruiter/matches': 'Matches', '#/recruiter/talent': 'Talent' },
  officer: { '#/': 'Home', '#/cms/career': 'Guides', '#/cms/assessments': 'Tests', '#/helpdesk-manage': 'Help desk' },
  admin: { '#/': 'Home', '#/admin/drives': 'Approvals', '#/admin/users': 'Accounts', '#/admin/analytics': 'Analytics' }
};
/* Timed tests, live interviews and contests: nothing here should lead away by accident. */
const FOCUS_PAGES = /^\/(assessments\/attempt|academy\/attempt|mock-interviews\/session|soft-skills\/session|events\/manage\/\d+\/screen)\//;

const isFocused = (path, query) => FOCUS_PAGES.test(path) || (path.startsWith('/coding/problems/') && !!query.competition_id);

function tabbar(items, activeItem, sidebarNode, path, query) {
  if (isFocused(path, query)) return null;
  const tabs = Object.entries(TABS[state.user.role] || {}).map(([href, label]) => ({ label, item: items.find(i => i.href?.split('?')[0] === href) })).filter(t => t.item);
  // A tab stands for its whole module, so it stays lit on every page inside.
  const lit = (item) => item === activeItem || (!!item.under && item.under === activeItem?.under);
  const menu = el('button', {
    type: 'button', 'aria-label': 'Menu, all pages', 'aria-controls': 'sidebar', 'aria-expanded': 'false', onclick: () => openMenu(sidebarNode, menu)
  }, icon('menu'), el('span', { text: 'Menu' }));
  return el('nav.tabbar', { 'aria-label': 'Main pages', style: { gridTemplateColumns: `repeat(${tabs.length + 1}, minmax(0, 1fr))` } },
    tabs.map(({ label, item }) => el('a', { href: item.href, class: lit(item) ? 'active' : '', 'aria-current': item === activeItem ? 'page' : null },
      icon(item.icon), el('span', { text: label }))),
    menu);
}

/** The page itself: where "Skip to content" goes. */
function asMain(view) {
  view.setAttribute('tabindex', '-1');
  view.setAttribute('role', 'main');
  view.style.outline = 'none';
}
const skipLink = (view) => el('a.skip-link', { href: '#content', text: 'Skip to content', onclick: (e) => { e.preventDefault(); view.focus(); } });

/** An information page for someone who is not signed in: a small bar, the page, the full footer. */
function mountForVisitor(view, path) {
  clear(root).append(skipLink(view), el('div.main', {},
    el('header.info-top', {}, el('div', {},
      el('a.sf-logo', { href: '#/login', 'aria-label': 'MES Placement Portal, home' }, el('span.brand-logo', {}, logoMark()), brandWords()),
      themeButton(),
      el('a.btn.btn-primary', { href: '#/login', text: 'Sign in' }))),
    view, siteFooter({ path })));
  asMain(view);
  document.title = `${INFO_PAGES[path].label} · MESKC Placement Portal`;
  mountedHash = null;
  if (!parseHash().query.s) window.scrollTo(0, 0);
}

function mount(view, path, query = {}) {
  closeMenu?.();
  typed = false;
  const items = navItems();
  const activeItem = findActive(items, path, query);
  const info = INFO_PAGES[path];
  const section = info ? info.section : activeItem?.under
    ? items.find(i => i.fold === activeItem.under).label
    : activeItem ? items.slice(0, items.indexOf(activeItem)).filter(i => i.group).pop()?.group : null;
  // Arriving at a page opens its module, even one closed by hand before.
  const page = `${path}?${new URLSearchParams(query)}`;
  if (page !== lastPage && activeItem?.under) menuChoice.delete(activeItem.under);
  lastPage = page;
  const pageLabel = info?.label || activeItem?.label || 'Placement Portal';
  const menuScroll = root.querySelector('.nav')?.scrollTop || 0;

  const bar = sidebar(items, activeItem);
  clear(root).append(
    skipLink(view),
    el('div.shell', {}, bar, el('div.main', {}, topbar(bar, section, pageLabel), view, isFocused(path, query) ? null : siteFooter({ path }), tabbar(items, activeItem, bar, path, query)))
  );
  asMain(view);
  document.title = `${pageLabel} · MESKC Placement Portal`;

  // The shell is rebuilt on each navigation; keep the menu where it was.
  const nav = bar.querySelector('.nav');
  nav.scrollTop = menuScroll;
  let here = nav.querySelector('a.active');
  if (here && !here.offsetHeight || here?.closest('[inert]')) here = nav.querySelector('.nav-head.holds-active');
  if (here) {
    const top = here.getBoundingClientRect().top - nav.getBoundingClientRect().top;
    if (top < 0 || top + here.offsetHeight > nav.clientHeight) nav.scrollTop += top - nav.clientHeight / 2;
  }
  syncCareerBotMount();
}

/* ==========================================================================
   Boot
   ========================================================================== */
(async function boot() {
  // A 401 signs the page out once and shows the login screen. Before this, the
  // page kept its signed-in state, so the login route bounced straight back to
  // the dashboard, whose requests failed again: an endless loop.
  onUnauthorized(() => {
    const target = sessionExpired();
    if (!target) return;
    if (location.hash === target) render();
    else location.hash = target;
  });

  // A list that cannot load says so, instead of showing its placeholder for ever.
  window.addEventListener('unhandledrejection', ({ reason }) => {
    if (!reason?.message || reason.status === 401) return;
    const stuck = document.querySelectorAll('.main .page .loading');
    stuck.forEach(box => box.replaceWith(el('div.notice.notice-error', { role: 'alert', text: errorText(reason) })));
    // A button whose code or request got no answer must not fail in silence.
    if (!stuck.length && (reason.unanswered || /import|fetch/i.test(reason.message))) toast(errorText(reason), 'error');
  });

  const bar = mountConnectionBar();
  // Opened with no connection: stay signed in, and start as soon as it is back.
  while (true) {
    try { await loadSession(); break; } catch (e) {
      await new Promise(done => {
        clear(root).append(el('div.boot-failed', {}, failed(e, done)));
        tryLater(e, done);
      });
      clear(root).append(el('div.auth-form', {}, el('div.inner.center.muted', { text: 'Loading the portal…' })));
    }
  }
  let state0 = connection.state;
  watchConnection(({ state: now }) => { if (now === 'online' && state0 !== 'online') catchUp(bar); state0 = now; });
  if (state.user) await loadMeta().catch(() => {});

  // Filters, pop-ups and tabs redraw on their own, so name new controls as they appear.
  let naming = 0;
  new MutationObserver(() => {
    if (naming) return;
    naming = setTimeout(() => { naming = 0; nameFields(document.body); outline(root.querySelector('[role=main]'), document.title.split(' · ')[0]); }, 60);
  }).observe(document.body, { childList: true, subtree: true });

  onNavigate(render);
  subscribe(() => { /* re-render happens on navigation; state is read at render time */ });

  watchConnect();
  await render();

  // Keep the unread badge honest without a websocket.
  setInterval(async () => {
    if (!state.user) return;
    if (!document.hidden) refreshPhotos();
    const before = state.unread;
    await refreshUnread();
    if (state.unread !== before) {
      // Update in place: re-rendering here would discard whatever is being typed.
      document.querySelectorAll('.nav .pill:not([data-connect-unread]), .topbar .count').forEach(badge => {
        badge.textContent = unreadLabel();
        badge.classList.toggle('hidden', !state.unread);
      });
    }
  }, 45000);
})();
