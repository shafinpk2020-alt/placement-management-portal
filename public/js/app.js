import './motion.js';
import { el, clear, loading, icon, emptyState, themeButton, nameFields } from './ui.js';
import { state, loadSession, loadMeta, signOut, sessionExpired, subscribe, refreshUnread, is, canOpen } from './store.js';
import { onUnauthorized } from './api.js';
import { avatar, canChangePhoto, refreshPhotos } from './photo.js';
import { accountProfile, adminAccount } from './views/account.js';
import { define, match, parseHash, onNavigate, navigate } from './router.js';

import { authView, officerAuthView } from './views/auth.js';
import { syncCareerBotMount } from './components/careerbot.js';
import { logoMark, brandWords } from './brand.js';
import { openQuickSearch, quickSearchButton } from './components/quick_search.js';

/* Role screens load on first use, so the sign-in page downloads only what it
   needs (BUG-031). Each view module is fetched once and then reused. */
const lazyView = (load, name) => (ctx) => load().then((mod) => mod[name](ctx));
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

const root = document.getElementById('app');

/* ==========================================================================
   Routes
   ========================================================================== */
define('/login', authView, { public: true });
define('/register', (ctx) => authView({ ...ctx, query: { ...ctx.query, mode: 'register' } }), { public: true });
define('/officer/login', officerAuthView, { public: true });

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

/* ==========================================================================
   Navigation model
   ========================================================================== */
const unreadLabel = () => (state.unread > 99 ? '99+' : String(state.unread || 0));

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
      { group: 'Career and skills' },
      { label: 'Career guidance', href: '#/career', icon: 'compass' },
      { label: 'AI mock interview', href: '#/mock-interviews', icon: 'mic' },
      { label: 'Resume builder', href: '#/career/resume', icon: 'file' },
      { label: 'Online assessments', href: '#/assessments', icon: 'clipboard' },
      { label: 'My results', href: '#/assessments/history', icon: 'award' },
      { label: 'Coding challenges', href: '#/coding', icon: 'code' },
      { label: 'Competitions', href: '#/coding/competitions', icon: 'trophy' },
      { label: 'Project showcase', href: '#/projects', icon: 'rocket' },
      { group: 'Soft skills' },
      { label: 'Soft skills center', href: '#/soft-skills', icon: 'chat' },
      { label: 'Daily challenges', href: '#/soft-skills/challenges', icon: 'puzzle' },
      { label: 'Skills roadmap', href: '#/soft-skills/roadmap', icon: 'map' },
      { label: 'Soft skills progress', href: '#/soft-skills/progress', icon: 'trend' },
      { group: 'Skill Academy' },
      { label: 'Academy overview', href: '#/academy', icon: 'cap' },
      { label: 'Explore courses', href: '#/academy/courses', icon: 'layers' },
      { label: 'My learning', href: '#/academy/my-learning', icon: 'book' },
      { label: 'My certificates', href: '#/academy/certificates', icon: 'award' },
      { group: 'You' },
      { label: 'My profile', href: '#/profile', icon: 'user' },
      { label: 'AI help desk', href: '#/helpdesk', icon: 'headset' },
      ...common
    ];
  }

  if (is.recruiter()) {
    return [
      { group: 'Hiring' },
      { label: 'My drives', href: '#/', icon: 'home' },
      { label: 'Post a drive', href: '#/recruiter/new', icon: 'plus' },
      { label: 'Candidate matches', href: '#/recruiter/matches', icon: 'sparkle' },
      { group: 'Talent and projects' },
      { label: 'Talent explorer', href: '#/recruiter/talent', icon: 'search' },
      { label: 'Verified projects', href: '#/recruiter/talent?tab=projects', icon: 'rocket' },
      { label: 'Coding performance', href: '#/recruiter/talent?tab=coding', icon: 'code' },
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
      { label: 'Dashboard', href: '#/', icon: 'home' },
      { group: 'Career guidance' },
      { label: 'Resources and guides', href: '#/cms/career', icon: 'compass' },
      { group: 'Online assessment' },
      { label: 'Assessments', href: '#/cms/assessments', icon: 'clipboard' },
      { label: 'Question bank', href: '#/cms/questions', icon: 'help' },
      { label: 'Reports and exports', href: '#/cms/reports', icon: 'report' },
      { group: 'Coding and projects' },
      { label: 'Coding challenges', href: '#/cms/coding', icon: 'code' },
      { label: 'Project verification', href: '#/cms/projects', icon: 'rocket' },
      { label: 'Recruiter visibility', href: '#/cms/visibility', icon: 'eye' },
      { label: 'AI mock interviews', href: '#/cms/mock-interviews', icon: 'mic' },
      { label: 'Job recommendations', href: '#/admin/recommendations', icon: 'sparkle' },
      { group: 'Skill Academy' },
      { label: 'Academy overview', href: '#/cms/academy', icon: 'cap' },
      { label: 'Courses and content', href: '#/cms/academy/courses', icon: 'book' },
      { label: 'Student enrolment', href: '#/cms/academy/enrollments', icon: 'user-plus' },
      { label: 'Quizzes and exams', href: '#/cms/academy/assessments', icon: 'clipboard' },
      { label: 'Assignment evaluation', href: '#/cms/academy/evaluation', icon: 'file-check' },
      { label: 'Certificate approval', href: '#/cms/academy/certificates', icon: 'award' },
      { label: 'Academy reports', href: '#/cms/academy/reports', icon: 'report' },
      { group: 'Soft skills' },
      { label: 'Soft skills center', href: '#/cms/soft-skills', icon: 'chat' },
      { group: 'Communication' },
      { label: 'AI help desk', href: '#/helpdesk-manage', icon: 'headset' },
      { group: 'You' },
      { label: 'My profile', href: '#/profile', icon: 'user' },
      ...common
    ]);
  }

  return [
    { group: 'Placement cell' },
    { label: 'Overview', href: '#/', icon: 'home' },
    { label: 'Job recommendations', href: '#/admin/recommendations', icon: 'sparkle' },
    { label: 'Drive approvals', href: '#/admin/drives', icon: 'check-circle' },
    { label: 'All drives', href: '#/drives', icon: 'target' },
    { label: 'Accounts', href: '#/admin/users', icon: 'users' },
    { label: 'Analytics', href: '#/admin/analytics', icon: 'chart' },
    { group: 'Career and assessment' },
    { label: 'Officer and module hub', href: '#/admin/career-assessment', icon: 'shield' },
    { label: 'Career content', href: '#/cms/career', icon: 'compass' },
    { label: 'AI mock interviews', href: '#/cms/mock-interviews', icon: 'mic' },
    { label: 'Assessments', href: '#/cms/assessments', icon: 'clipboard' },
    { label: 'Question bank', href: '#/cms/questions', icon: 'help' },
    { label: 'Assessment reports', href: '#/cms/reports', icon: 'report' },
    { group: 'Coding and projects' },
    { label: 'Coding challenges', href: '#/cms/coding', icon: 'code' },
    { label: 'Project verification', href: '#/cms/projects', icon: 'rocket' },
    { label: 'Recruiter visibility', href: '#/cms/visibility', icon: 'eye' },
    { label: 'Talent explorer', href: '#/recruiter/talent', icon: 'search' },
    { group: 'Skill Academy' },
    { label: 'Academy overview', href: '#/cms/academy', icon: 'cap' },
    { label: 'Courses and content', href: '#/cms/academy/courses', icon: 'book' },
    { label: 'Student enrolment', href: '#/cms/academy/enrollments', icon: 'user-plus' },
    { label: 'Quizzes and exams', href: '#/cms/academy/assessments', icon: 'clipboard' },
    { label: 'Assignment evaluation', href: '#/cms/academy/evaluation', icon: 'file-check' },
    { label: 'Certificate approval', href: '#/cms/academy/certificates', icon: 'award' },
    { label: 'Academy reports', href: '#/cms/academy/reports', icon: 'report' },
    { group: 'Soft skills' },
    { label: 'Soft skills center', href: '#/cms/soft-skills', icon: 'chat' },
    { group: 'Communication' },
    { label: 'AI help desk', href: '#/helpdesk-manage', icon: 'headset' },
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
  // Drop group headings left with nothing under them.
  return allowed.filter((item, i) => !item.group || (allowed[i + 1] && !allowed[i + 1].group));
}

function isNavItemActive(item, items, currentPath, currentQuery = {}) {
  const [path, qs = ''] = item.href.slice(1).split('?');
  const itemQuery = Object.fromEntries(new URLSearchParams(qs));

  if (path === '/') return currentPath === '/' || currentPath.startsWith('/recruiter/drives') || currentPath === '/recruiter/applicants';
  if (path === '/career') {
    return currentPath === '/career'
      || (currentPath.startsWith('/career/') && !currentPath.startsWith('/career/resume'));
  }
  if (path === '/coding') {
    return currentPath === '/coding'
      || currentPath.startsWith('/coding/problems')
      || currentPath.startsWith('/coding/leaderboard')
      || currentPath.startsWith('/coding/history');
  }
  if (path === '/assessments') {
    return currentPath === '/assessments'
      || (currentPath.startsWith('/assessments/') && !currentPath.startsWith('/assessments/history') && !currentPath.startsWith('/assessments/results'));
  }
  if (path === '/assessments/history') {
    return currentPath === '/assessments/history' || currentPath.startsWith('/assessments/results');
  }
  if (path === '/soft-skills') {
    return currentPath === path || (currentPath.startsWith(`${path}/`) && !['challenges', 'roadmap', 'progress'].includes(currentPath.split('/')[2]));
  }
  if (path === '/helpdesk-manage') return currentPath.startsWith('/helpdesk');
  if (path === '/academy') return ['/academy', '/academy/assignments', '/academy/exams'].includes(currentPath);
  if (path === '/academy/my-learning') {
    return currentPath === path || currentPath.startsWith('/academy/learn/') || currentPath.startsWith('/academy/attempt/');
  }
  if (path === '/cms/academy') return currentPath === '/cms/academy';
  if (path === '/recruiter/talent') {
    const activeTab = currentQuery.tab || 'students';
    const hasTabItem = (tabName) => items.some(other => {
      if (!other.href) return false;
      const [otherPath, otherQs = ''] = other.href.slice(1).split('?');
      if (otherPath !== '/recruiter/talent') return false;
      return new URLSearchParams(otherQs).get('tab') === tabName;
    });

    if (itemQuery.tab) {
      if (itemQuery.tab === 'projects') {
        return (currentPath === '/recruiter/talent' && activeTab === 'projects')
          || currentPath === '/recruiter/projects'
          || currentPath.startsWith('/recruiter/projects/');
      }
      return currentPath === '/recruiter/talent' && activeTab === itemQuery.tab;
    }

    if (currentPath === '/recruiter/projects' || currentPath.startsWith('/recruiter/projects/')) {
      return !hasTabItem('projects');
    }
    if (currentPath === '/recruiter/talent') {
      return !hasTabItem(activeTab);
    }
    return currentPath.startsWith('/recruiter/talent/');
  }

  return currentPath === path || currentPath.startsWith(`${path}/`);
}

/** The menu as a flat list for quick search, each entry with its section heading. */
function searchPages() {
  let section = '';
  return navItems().flatMap(item => {
    if (item.group) { section = item.group; return []; }
    return [{ label: item.label, href: item.href, icon: item.icon, section }];
  });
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

function sidebar(items, activeItem) {
  const side = el('aside.sidebar', { id: 'sidebar' },
    brand(),
    el('button.icon-btn.menu-x', { type: 'button', 'aria-label': 'Close menu', onclick: () => closeMenu?.(true) }, icon('x')),
    el('nav.nav', { 'aria-label': 'Main' }, items.map(item => {
      if (item.group) return el('div.nav-label', { text: item.group });
      const active = item === activeItem;
      return el('a', { href: item.href, class: active ? 'active' : '', 'aria-current': active ? 'page' : null },
        el('span.ico', {}, icon(item.icon)),
        el('span.label', { text: item.label }),
        item.extra || null
      );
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
    const link = e.target.closest('.nav a');
    if (!link || !window.portalMenu.isSlim() || side.classList.contains('open')) return;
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
  page.inert = true;                       // nothing behind the menu can be reached
  opener.setAttribute('aria-expanded', 'true');
  sidebarNode.querySelector('.nav a.active, .nav a')?.focus({ preventScroll: true });
}
window.portalMenu.onChange(() => closeMenu?.());

function topbar(sidebarNode, section, pageLabel) {
  const menuBtn = el('button.icon-btn.hamburger', {
    type: 'button', 'aria-label': 'Menu', 'aria-controls': 'sidebar',
    'aria-expanded': String(!window.portalMenu.slides() && !window.portalMenu.isSlim()),
    onclick: () => {
      if (window.portalMenu.slides()) return openMenu(sidebarNode, menuBtn);
      window.portalMenu.toggle();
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
    clear(root).append(view);
    mountedHash = null;
    return;
  }

  // --- not signed in ---------------------------------------------------
  if (!state.user) {
    syncCareerBotMount();
    const view = path === '/officer/login'
      ? await officerAuthView({ params: {}, query })
      : await authView({ params: {}, query: path === '/register' ? { mode: 'register' } : query });
    if (my !== renderToken) return;
    clear(root).append(view);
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
    mountedHash = null;
    mount(el('div.page', {},
      el('div.notice.notice-error', { text: e.message || 'Could not load this page.' })
    ), path, query);
  }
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
const FOCUS_PAGES = /^\/(assessments\/attempt|academy\/attempt|mock-interviews\/session|soft-skills\/session)\//;

function tabbar(items, activeItem, sidebarNode, path, query) {
  if (FOCUS_PAGES.test(path) || (path.startsWith('/coding/problems/') && query.competition_id)) return null;
  const tabs = Object.entries(TABS[state.user.role] || {}).map(([href, label]) => ({ label, item: items.find(i => i.href === href) })).filter(t => t.item);
  const menu = el('button', {
    type: 'button', 'aria-label': 'Menu, all pages', 'aria-controls': 'sidebar', 'aria-expanded': 'false', onclick: () => openMenu(sidebarNode, menu)
  }, icon('menu'), el('span', { text: 'Menu' }));
  return el('nav.tabbar', { 'aria-label': 'Main pages', style: { gridTemplateColumns: `repeat(${tabs.length + 1}, minmax(0, 1fr))` } },
    tabs.map(({ label, item }) => el('a', { href: item.href, class: item === activeItem ? 'active' : '', 'aria-current': item === activeItem ? 'page' : null },
      icon(item.icon), el('span', { text: label }))),
    menu);
}

function mount(view, path, query = {}) {
  closeMenu?.();
  const items = navItems();
  const activeItem = items.find(i => i.href && isNavItemActive(i, items, path, query));
  const section = activeItem
    ? items.slice(0, items.indexOf(activeItem)).filter(i => i.group).pop()?.group
    : null;
  const pageLabel = activeItem?.label || 'Placement Portal';
  const menuScroll = root.querySelector('.nav')?.scrollTop || 0;

  const bar = sidebar(items, activeItem);
  clear(root).append(
    el('a.skip-link', { href: '#content', text: 'Skip to content', onclick: (e) => { e.preventDefault(); main.focus(); } }),
    el('div.shell', {}, bar, el('div.main', {}, topbar(bar, section, pageLabel), view, tabbar(items, activeItem, bar, path, query)))
  );
  const main = view;
  main.setAttribute('tabindex', '-1');
  main.setAttribute('role', 'main');
  main.style.outline = 'none';
  document.title = `${pageLabel} · MESKC Placement Portal`;

  // The shell is rebuilt on each navigation; keep the menu where it was.
  const nav = bar.querySelector('.nav');
  nav.scrollTop = menuScroll;
  const here = nav.querySelector('a.active');
  if (here && (here.offsetTop < nav.scrollTop || here.offsetTop + here.offsetHeight > nav.scrollTop + nav.clientHeight)) {
    nav.scrollTop = here.offsetTop - nav.clientHeight / 2;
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
    document.querySelectorAll('.main .page .loading').forEach(box =>
      box.replaceWith(el('div.notice.notice-error', { role: 'alert', text: reason.message })));
  });

  await loadSession();
  if (state.user) await loadMeta().catch(() => {});

  // Filters, pop-ups and tabs redraw on their own, so name new controls as they appear.
  let naming = 0;
  new MutationObserver(() => {
    if (naming) return;
    naming = setTimeout(() => { naming = 0; nameFields(document.body); }, 60);
  }).observe(document.body, { childList: true, subtree: true });

  onNavigate(render);
  subscribe(() => { /* re-render happens on navigation; state is read at render time */ });

  await render();

  // Keep the unread badge honest without a websocket.
  setInterval(async () => {
    if (!state.user) return;
    if (!document.hidden) refreshPhotos();
    const before = state.unread;
    await refreshUnread();
    if (state.unread !== before) {
      // Update in place: re-rendering here would discard whatever is being typed.
      document.querySelectorAll('.nav .pill, .topbar .count').forEach(badge => {
        badge.textContent = unreadLabel();
        badge.classList.toggle('hidden', !state.unread);
      });
    }
  }, 45000);
})();
