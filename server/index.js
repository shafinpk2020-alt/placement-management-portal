'use strict';
const express = require('express');
require('./utils/asyncErrors'); // async route errors reach the error handler instead of crashing
const helmet = require('helmet');
const cors = require('cors');
const path = require('path');
const rateLimit = require('express-rate-limit');

const { PORT, ROOT, COLLEGE } = require('./config');
const db = require('./db');
const { readToken } = require('./middleware/auth');

const authRoutes = require('./routes/auth');
const studentRoutes = require('./routes/students');
const driveRoutes = require('./routes/drives');
const applicationRoutes = require('./routes/applications');
const interviewSlotRoutes = require('./routes/interviewSlots');
const adminRoutes = require('./routes/admin');
const officerRoutes = require('./routes/officer');
const careerRoutes = require('./routes/career');
const assessmentRoutes = require('./routes/assessments');
const codingRoutes = require('./routes/coding');
const projectRoutes = require('./routes/projects');
const explorerRoutes = require('./routes/explorer');
const recommendationRoutes = require('./routes/recommendations');
const mockInterviewRoutes = require('./routes/mockInterviews');
const careerbotRoutes = require('./routes/careerbot');
const aiRoutes = require('./routes/ai');
const resumeAnalysisRoutes = require('./routes/resumeAnalysis');
const helpdeskRoutes = require('./routes/helpdesk');
const insightRoutes = require('./routes/insights');
const reportRoutes = require('./routes/reports');
const photoRoutes = require('./routes/photos');
const companyMediaRoutes = require('./routes/companyMedia');
const companyImages = require('./utils/companyImages');
const softSkillsManageRoutes = require('./routes/softSkillsManage');
const softSkillsRoutes = require('./routes/softSkills');
const eventsManageRoutes = require('./routes/eventsManage');
const eventRoutes = require('./routes/events');
const eventFiles = require('./utils/eventFiles');
const communityManageRoutes = require('./routes/communityManage');
const communityProjectRoutes = require('./routes/communityProjects');
const communityChatRoutes = require('./routes/communityChat');
const communityRoutes = require('./routes/community');
const { startRealtime, stopRealtime } = require('./realtime');
const { ensureSoftSkillsSeeded } = require('./seed_soft_skills');
const { ensureMockInterviewSeeded } = require('./seed_mock_interviews');
const { ensureMockInterviewSet2Seeded } = require('./seed_mock_interviews_2');
const { ensurePracticeContentSeeded } = require('./seed_practice_content');
const { ensureCompetitionsSeeded } = require('./seed_competitions');
const { ensureRoadmapSet2Seeded } = require('./seed_roadmaps_2');
const { ensureAcademySeeded } = require('./seed_academy');
const { ensureDevopsSeeded } = require('./seed_devops');
const { ensureFullstackSeeded } = require('./seed_fullstack');
const { ensureCybersecuritySeeded } = require('./seed_cybersecurity');
const { ensureDataScienceSeeded } = require('./seed_datascience');
const { ensureAimlSeeded } = require('./seed_aiml');
const { ensureDigitalMarketingSeeded } = require('./seed_digitalmarketing');
const { ensureCareerLibrarySeeded } = require('./seed_career_library');
const academyManageRoutes = require('./routes/academyManage');
const academyRoutes = require('./routes/academy').router;
const { company, notifications, announcements, meta } = require('./routes/misc');

ensureMockInterviewSeeded();
ensureMockInterviewSet2Seeded(); // adds two interview categories and more questions once; never re-created after edits or deletion
ensureRoadmapSet2Seeded(); // adds nine career roadmaps once, in the same way
ensurePracticeContentSeeded(); // adds the practice assessments and coding challenges once, in the same way
ensureCompetitionsSeeded(); // adds five coding competitions once, in the same way
ensureAcademySeeded(); // adds the first Skill Academy course once; never overwrites edits
ensureDevopsSeeded(); // adds "DevOps Engineering – Professional Training" (DEVOPS01) once; never re-created after edits or deletion
ensureFullstackSeeded(); // adds "Full Stack Web Development" (FULLST01) once, in the same way
ensureCybersecuritySeeded(); // adds "Cyber Security" (CYBER01) once, in the same way
ensureDataScienceSeeded(); // adds "Data Science and Analytics" (DATASC01) once, in the same way
ensureAimlSeeded(); // adds "Artificial Intelligence and Machine Learning" (AIML01) once, in the same way
ensureDigitalMarketingSeeded(); // adds "Digital Marketing" (DIGMKT01) once, in the same way
ensureCareerLibrarySeeded(); // adds the starter interview guides and career articles once; never re-created after edits or deletion
ensureSoftSkillsSeeded(); // adds the Soft Skills Center's starter courses, questions and prompts once, in the same way
require('./utils/driveLifecycle').startDriveLifecycle(); // close drives past their deadline (BUG-020)
require('./utils/competitionLifecycle').startCompetitionLifecycle(); // open and close coding competitions on time
require('./utils/events').startEventLifecycle(); // mark finished events as completed
require('./utils/reminders').startReminders(); // deadline, interview, offer and event reminders
require('./utils/community/files').sweep(); // community files that were added but never posted

const app = express();

app.disable('x-powered-by');

// Behind a reverse proxy (nginx, a load balancer), set TRUST_PROXY to the
// number of proxies in front of the app, so rate limits see each visitor's own
// address instead of the proxy's. Left unset, the direct connection is used.
if (process.env.TRUST_PROXY) {
  const n = Number(process.env.TRUST_PROXY);
  app.set('trust proxy', Number.isInteger(n) ? n : process.env.TRUST_PROXY);
}

// Security headers: CSP, X-Frame-Options, X-Content-Type-Options, HSTS, etc.
// crossOriginResourcePolicy is relaxed for images/fonts loaded from Google
// Fonts CDN; everything else stays locked down.
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com'],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
      connectSrc: ["'self'"],
      // Skill Academy video lessons: only privacy-enhanced YouTube and Vimeo
      // players may be framed (utils/academy.js normalizeVideoUrl), and
      // direct https video files may play in <video>.
      frameSrc: ["'self'", 'https://www.youtube-nocookie.com', 'https://player.vimeo.com'],
      mediaSrc: ["'self'", 'https:']
    }
  }
}));

// The frontend is served by this same Express app — it is never a
// cross-origin caller. There is no reason for another site to be able to
// call this API from a browser, so CORS defaults to same-origin only rather
// than the previous wildcard. If a separate frontend deployment is ever
// added, list its exact origin here instead of reopening the wildcard.
app.use(cors({ origin: false }));

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
// One list can show dozens of profile photos, so viewing them has its own,
// per-account limit in routes/photos.js.
const isPhotoView = (req) => req.method === 'GET' && /^\/photos\/\d+$/.test(req.path);
// The whole campus can share one public address, so signed-in requests are
// limited per account (300 a minute each). Requests without a valid sign-in
// are limited per address, with more room because a lab full of students
// opening the login page at once all come from the same address.
app.use(readToken);
app.use('/api', rateLimit({
  windowMs: 60 * 1000,
  max: (req) => (req.user ? 300 : 600),
  keyGenerator: (req) => (req.user ? `user:${req.user.id}` : `ip:${req.ip}`),
  standardHeaders: true,
  legacyHeaders: false,
  skip: isPhotoView
}));

// --- API ------------------------------------------------------------
app.get('/api/health', (_req, res) => res.json({ ok: true, college: COLLEGE.name, time: new Date().toISOString() }));
app.use('/api/meta', meta);
app.use('/api/auth', authRoutes);
app.use('/api/students', studentRoutes);
app.use('/api/drives', driveRoutes);
app.use('/api/applications', applicationRoutes);
app.use('/api/interview-slots', interviewSlotRoutes);
app.use('/api/company', company);
app.use('/api/company', companyMediaRoutes);
app.use('/api/notifications', notifications);
app.use('/api/announcements', announcements);
app.use('/api/admin', adminRoutes);
app.use('/api/officer', officerRoutes);
app.use('/api/career', careerRoutes);
app.use('/api/assessments', assessmentRoutes);
app.use('/api/coding', codingRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/explorer', explorerRoutes);
app.use('/api/recommendations', recommendationRoutes);
app.use('/api/mock-interviews', mockInterviewRoutes);
app.use('/api/careerbot', careerbotRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/resume-analysis', resumeAnalysisRoutes);
app.use('/api/helpdesk', helpdeskRoutes);
app.use('/api/insights', insightRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/photos', photoRoutes);
// Skill Academy: the officer/admin CMS is mounted first so /api/academy/manage
// never falls through to the student router.
app.use('/api/academy/manage', academyManageRoutes);
app.use('/api/academy', academyRoutes);
// Soft Skills Center: staff routes first, for the same reason.
app.use('/api/soft-skills/manage', softSkillsManageRoutes);
app.use('/api/soft-skills', softSkillsRoutes);
// Career Development & Events Center: staff and recruiter routes first, for the same reason.
app.use('/api/events/manage', eventsManageRoutes);
app.use('/api/events', eventRoutes);
// MESKC CONNECT, the student community: the special routers first, for the same reason.
app.use('/api/community/manage', communityManageRoutes);
app.use('/api/community/projects', communityProjectRoutes);
app.use('/api/community/chat', communityChatRoutes);
app.use('/api/community', communityRoutes);

// Logos and cover images. An <img> cannot send a sign-in token, and these are
// public material, so they are open like the rest of the static files.
app.use(companyImages.URL_BASE, companyImages.serveImages);
app.use(eventFiles.BANNER_URL, eventFiles.serveBanners);

// --- Static SPA -----------------------------------------------------
app.use(require('./utils/staticCompression').compressedStatic(path.join(ROOT, 'public'))); // BUG-031
app.use(express.static(path.join(ROOT, 'public')));
app.get(/^\/(?!api).*/, (_req, res) => res.sendFile(path.join(ROOT, 'public', 'index.html')));

// --- Errors ---------------------------------------------------------
app.use((req, res) => res.status(404).json({ error: 'That endpoint does not exist.' }));
app.use((err, req, res, next) => {
  console.error(`${req.method} ${req.originalUrl}`, err);
  if (res.headersSent) return next(err);
  const status = Number(err.status || err.statusCode) || 500;
  // Client errors (bad JSON, a file too large) keep their message. Server
  // errors get a generic one: database and code details stay in the log
  // (BUG-010).
  if (status < 500) {
    return res.status(status).json({ error: err.expose === false ? 'The request could not be processed.' : (err.message || 'The request could not be processed.') });
  }
  res.status(500).json({ error: 'Something went wrong on the server. Please try again.' });
});

const server = app.listen(PORT, () => {
  console.log(`\n  MESKC Placement Portal`);
  console.log(`  ${COLLEGE.name}, ${COLLEGE.place}`);
  console.log(`  Running at http://localhost:${PORT}\n`);
});
startRealtime(server); // MESKC CONNECT messages and online status, on the same port

// A stray rejected promise outside a request is logged, not fatal: one bad
// background task must not take the portal down for every user.
process.on('unhandledRejection', (reason) => {
  console.error('Unhandled promise rejection:', reason);
});

process.on('SIGINT', () => {
  stopRealtime();
  server.close(() => { db.close(); process.exit(0); });
});

module.exports = app;
