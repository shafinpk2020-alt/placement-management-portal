# MESKC Placement Portal

A campus Training, Placement, Career Guidance, and Skill Assessment portal for **M.E.S Kalladi College (Autonomous), Mannarkkad** — Palakkad, Kerala.

Four roles share one system: **students** prepare for placements, solve coding challenges, build resumes, showcase projects, and apply to drives; **recruiters** run hiring pipelines and discover talent; **career & assessment officers** curate career resources, assessments, coding contests, and project verifications; and the **placement cell (admin)** oversees approvals, accounts, permissions, and institutional reporting.

---

## Quick start

```bash
npm install          # install dependencies
npm run reset        # create the SQLite database and load demo data
npm start            # start the server at http://localhost:4000
```

Open **http://localhost:4000** and sign in with any seeded account (password for all demo accounts: `meskc@2026`):

| Role | Email | Notes |
|---|---|---|
| Placement cell (Admin) | `placement@meskc.ac.in` | Full administrative access |
| Placement cell (Admin) | `officer@meskc.ac.in` | Training & Placement Officer admin account |
| Career & Assessment Officer | `cao@meskc.ac.in` | Officer CMS portal (`#/officer/login` or standard login) |
| Recruiter | `hr@prodevinfo.com` | Active, verified company |
| Recruiter | `careers@gtec.in` | Active, verified company |
| Recruiter | `talent@infoparkworks.in` | Active, verified company |
| Recruiter | `hiring@southledger.co.in` | Active, verified company |
| Recruiter (pending) | `jobs@zenithanalytics.ai` | Pending placement-cell approval |
| Student | `student1@meskc.ac.in` … `student48@meskc.ac.in` | 48 seeded student profiles |

> **Tip:** `student2@meskc.ac.in` (or an unplaced student with a resume on file) is ideal for testing drive applications and the eligibility ledger.

### Other commands

```bash
npm run dev          # start with node --watch auto-restart
npm run seed         # seed demo data only if the database is empty
npm run reset        # wipe all tables and re-seed fresh demo data
bash test-flow.sh    # end-to-end API smoke test (requires jq and a running server)
```

---

## Features & modules

### 1. Placement Drives & Applicant Tracking
- **Student:** Academic profile (CGPA, Class 10/12 marks, active/historical backlogs, skills, certifications, links, resume upload), profile-strength completeness meter, drive search/filters (`eligible=true`, department, role type), per-drive **eligibility ledger**, cover note submission, stage-by-stage **pipeline rail**, interview details, offer accept/decline, and application withdrawal.
- **Recruiter:** Company profile management, drive builder (CGPA/marks/backlog cut-offs, eligible departments & batches, CTC/stipend, bond, rounds, deadlines), draft/submit workflow, applicant board with search/filter/sort, individual and **bulk stage transitions**, interview scheduling with automatic student notifications, and resume downloads.
- **Offer letters:** once an offer is released, the recruiter (or the placement cell) opens the candidate, selects **Offer letter**, previews a draft PDF and sends it. The student sees only sent letters. Changes after sending go out as a numbered revision, and the letter is fixed once the candidate is hired. (`server/utils/offerLetter.js`, table `offer_letters`)
- **Reminders and calendar:** in-portal reminders the day before a drive closes (eligible students who have not applied), an interview (student and recruiter) and an offer reply date (student), each sent once. Interviews and deadlines can be saved as `.ics` calendar files. (`server/utils/reminders.js`, `server/utils/calendar.js`, table `reminder_log`; tests in `qa/offers-reminders.test.js`)
- **Placement cell (Admin):** Drive approval/rejection queue (approving notifies eligible students), account approval/suspension/reinstatement, analytics dashboard, announcements, and **CSV placement report** export.

### 2. The Eligibility Ledger (`server/utils/eligibility.js`)
Every drive publishes explicit criteria, and students see a live line-by-line check before applying:

```
● CGPA                Needs 6.50 · you have 8.70
● Active backlogs     Allowed up to 0 · you have 0
○ Class 12 marks      Needs 70% · you have 64%
● Resume uploaded     On file
○ Placement status    Already placed — the one-offer policy applies
```

The exact same engine runs **server-side on `POST /api/applications`**, rejecting ineligible or duplicate applications at the API layer and enforcing the campus one-offer policy.

### 3. Career Guidance & Resume Builder
- **Career Hub (`server/routes/career.js`):** Curated career articles, PDF documents (up to 10 MB), external learning links with click tracking, interview prep guides (HR, technical, FAQs, common mistakes), and multi-phase **career roadmaps** across tracks such as Full Stack, Cybersecurity, Python, Java, and more.
- **Resume Builder:** Structured resume editor (`classic`, `modern`, and `executive` templates) with one-click profile sync and pure-Node **PDF export** (`GET /api/career/resume/pdf`).

### 4. Online Assessments (`server/routes/assessments.js`)
- **CMS & Question Bank:** Manage 13+ assessment categories, reusable MCQ question banks (difficulty, subject, marks, explanation), and assessments with duration, passing marks, negative marking, max attempts, availability windows, and question/option randomization.
- **Student Runner:** Timed attempt runner with mark-for-review, auto-save answers, automatic grading on submit/timeout, detailed result breakdown, and attempt history.
- **Reports & Exports:** Subject-wise and student-wise analytics with pure-Node **PDF** (`report.pdf`) and **XLSX** (`report.xlsx`) exports (`server/utils/export.js`).

### 5. Coding Challenges & Competitions (`server/routes/coding.js`, `server/utils/codeRunner.js`)
- **Multi-language Runner:** Supports **JavaScript (Node.js)** out of the box, plus **Python 3**, **C (GCC)**, **C++ (G++)**, and **Java (JDK)** when installed on the host (`GET /api/coding/runtimes` reports detected compilers/runtimes).
- **Execution & Judging:** Isolated temporary working directories, sanitized environment variables, compile/run timeouts (`200–10,000 ms`), 64 KB output caps, sample runs (`POST /api/coding/questions/:id/run`), and full hidden test-case grading (`POST /api/coding/questions/:id/submit`).
- **Competitions & Leaderboards:** Timed coding contests with registration, competition-scoped scoring, result publishing, and global/contest leaderboards.

### 6. Student Project Showcase & Recruiter Talent Explorer (`server/routes/projects.js`, `server/routes/explorer.js`)
- **Project Showcase:** Students publish individual or team projects with technologies/languages, GitHub/demo links, and up to 6 screenshot uploads (PNG/JPG/WEBP/GIF, 5 MB each).
- **Officer Verification:** Officers/admins review projects (`Pending Review`, `Under Review`, `Approved`, `Rejected`, `Revision Required`), leave feedback, mark featured projects, and run GitHub repository URL checks (`POST /api/projects/:id/verify-github`).
- **Recruiter Talent Explorer & Privacy Controls:** Students and officers control profile visibility (`show_to_recruiters`, `show_coding_stats`, `show_projects`, `allow_resume_download`, `allow_contact_enquiry`, `show_certifications`). Recruiters browse verified students, projects, and coding stats, manage shortlists, and send enquiries.

### 7. Officer Permissions & Audit Trail (`server/routes/officer.js`, `server/routes/admin.js`, `server/utils/activity.js`)
Admins can create/manage `officer` accounts, toggle 12 granular module permissions (`manage_career_resources`, `manage_assessments`, `manage_coding_challenges`, `manage_project_verification`, `manage_student_visibility`, `view_reports`, etc.), and inspect the `officer_activity_logs` audit feed.

### 8. MESKC Skill Academy: Learning & Certification (`server/routes/academy.js`, `server/routes/academyManage.js`, `server/utils/academy.js`)
- **Courses → modules → lessons:** reading, video (YouTube in privacy-enhanced mode, Vimeo or an https video file) and practical lessons with notes, worked code examples and learning objectives. Practicals are run on the server by the coding runner and either checked against an expected output or recorded for review.
- **Assessments:** a timed, multiple-choice quiz per module and a final examination (pass mark, attempts, time limit, question draw, shuffle and an optional open/close window are all configurable). Marks are calculated only on the server; the answer key of the final exam is never sent to students. Officers can grant extra attempts with a recorded reason.
- **Assignments and the final project:** students submit code, text or links (versioned, with deadlines and late rules); officers approve, request a revision or reject, with marks and feedback. The final practical project can be linked to a Project Showcase entry.
- **Enrolment:** open self-enrolment or assignment by an officer (in bulk, with a due date). One enrolment per student per course; leaving and re-joining keeps progress.
- **Completion and certificates:** the server decides completion from the live record (mandatory modules, passed quizzes, approved assignments and project, final exam at or above its pass mark). An eligible student requests a certificate; an officer with `approve_academy_certificates` reviews the request against the live record and approves (the PDF is generated with a unique ID and QR code) or rejects with feedback. Certificates can be revoked, never edited or deleted. Anyone can check a certificate at `/verify/<certificate ID>`, which shows only what is printed on it.
- **Certificates (`server/utils/certificatePdf.js`):** one layout engine draws each certificate as both the PDF download and an SVG preview, so the preview and print match the file exactly. A4 landscape, always on white: college emblem and name, MESKC Skill Academy mark, student name and student ID, course, level, learning hours and course period, certificate ID, completion and issue dates, coordinator and authorised signatory, gold seal, watermark and a QR code that opens that certificate's own `/verify/<ID>` page. Every printed value is a snapshot taken from the database when it is issued. Two designs, **Academic navy and gold** and **Classic gold frame**; each course chooses one, with its signatory, an optional coordinator and whether to **issue automatically** (off by default: the student requests it and an officer approves). Automatic issue happens when the server finds every requirement met, and switching it on issues to students who have already completed; a revoked certificate is never reissued automatically. Students preview, download, print and share certificates from **My certificates** and see earned ones on their dashboard. Staff use **Certificates** for requests, every issued certificate (search by student name, student ID, certificate ID or course; filter by status and course; preview; a record check against the request, student, enrolment and stored PDF; revoke) and **Templates and signatories** with a live preview. Stored PDFs drawn with an older design version are redrawn on their next download.
- **Integration:** Academy cards on the student, officer and admin dashboards and in Career Guidance; issued certificates appear in the Recruiter Talent Explorer under the student's existing "show certifications" setting; notifications for assignments, reviews, requests and certificates. The placement eligibility ledger and one-offer policy are not touched.
- **Permissions:** `manage_academy_courses`, `manage_academy_content`, `manage_academy_quizzes`, `manage_academy_exams`, `manage_academy_enrollments`, `evaluate_academy_assignments`, `approve_academy_certificates`, `view_academy_reports`. Existing officers have none of them until the placement cell grants them under **Officers → Edit**.
- **First course:** *Introduction to Python – Beginner to Advanced* (`PY101`, 5 modules, 24 lessons, 5 quizzes, 5 assignments, a final project and a 25-question final exam) is added on first start if it is not there. Every part of it can be edited in **Skill Academy → Courses and content**.
- **DevOps Engineering – Professional Training** (`DEVOPS01`, `server/seed_devops.js`): category *Cloud Computing & Software Engineering*, 60 hours, *Beginner to Intermediate*, online, for BCA, BSc CS, MCA and other IT students. 8 modules (Introduction to DevOps 4h; Linux & Shell Scripting 8h; Git & GitHub 6h; Docker & Containerization 8h; CI/CD with Jenkins 8h; Cloud Computing & AWS 8h; Kubernetes 8h; Monitoring & Final Project 10h), 33 lessons with video links, 7 auto-checked practicals, a 6-question quiz and an assignment per module, PDF study notes per module, a final project and a 30-question final exam (20 drawn per attempt, 70% to pass). Its certificate is **issued automatically**, but only once the server finds every requirement met. It is added once on start: the seed is skipped when the code exists or when a `course_activity_logs` entry records that it was seeded, so a course an officer renamed or deleted is never re-created.
- **Full Stack Web Development – Professional Training** (`FULLST01`, `server/seed_fullstack.js`) and **Cyber Security – Professional Training** (`CYBER01`, `server/seed_cybersecurity.js`): 60 hours and 8 modules each, with the same parts and rules as the DevOps course (video lessons, notes, PDF study notes, an auto-checked practical, a quiz and an assignment per module, a final project, a 30-question exam bank and an automatic certificate once everything is met). Full stack practicals run as JavaScript and cyber security practicals as Python 3. Both are added once on start through `server/utils/courseSeeder.js`.
- **Data Science and Analytics** (`DATASC01`, `server/seed_datascience.js`), **Artificial Intelligence and Machine Learning** (`AIML01`, `server/seed_aiml.js`) and **Digital Marketing** (`DIGMKT01`, `server/seed_digitalmarketing.js`), all *Professional Training*: 60 hours, 8 modules and 32 lessons each, with the same parts and rules as above. Data science and AI practicals run as Python 3 (standard library only). Digital Marketing needs no programming: its practicals are **written worksheets** (activity language `text`, submitted for the record, never run), which staff can also choose for their own lessons.
- **Course details:** each course also has a course type, delivery mode (`Online`, `Offline`, `Hybrid`, `Self-paced online`), target audience, per-module planned hours, and a technology stack (up to 10 of a fixed list: DevOps, Linux, Bash, Git, GitHub, Docker, Jenkins, CI/CD, AWS, Cloud, Kubernetes, Monitoring, YAML, Python, JavaScript, SQL, Agile, HTML, CSS, React, Node.js, MongoDB, Security, Networking, Cryptography, NumPy, pandas, Statistics, Data visualisation, Power BI, Excel, Artificial intelligence, Machine learning, Neural networks, Language models, SEO, Content, Social media, Online ads, Email marketing, Analytics). The technologies show as icons on the course card and course page (`public/js/views/tech_icons.js`, original line glyphs, not vendor logos). The catalogue filters by level and category.
- **Study materials (`server/utils/academyMaterials.js`):** staff with `manage_academy_content` upload PDFs (up to `ACADEMY_MAX_PDF_MB`, default 25) and MP4/WebM videos (up to `ACADEMY_MAX_VIDEO_MB`, default 250) to a module, as draft or published, and rename, hide or delete them. Files are checked by their content, not just the extension, and stored in `uploads/academy_materials`. Because sign-in uses a bearer token, students open them through a link signed for them that expires after 6 hours (`/api/academy/materials/:id/file`); the server checks the enrolment, module lock and status again on every request, so a student who leaves a course loses access to links issued earlier.
- **Learners and progress:** the course builder's **Learners and progress** tab (for `view_academy_reports` or `manage_academy_enrollments`) shows enrolled, in progress, completed, average progress and certificates for that course, a per-module completion funnel and each learner's progress. Students see their completed and pending modules on the course page, and their certificates on **My profile**.

### 9. AI Soft Skills Development Center (`server/routes/softSkills.js`, `server/routes/softSkillsManage.js`, `server/utils/softSkills*.js`)
- **Students (Soft skills in the menu):** speaking coach, interview studio, group discussion with simulated members, public speaking, communication check, grammar and vocabulary tests, skills academy (short courses with a test), daily challenges, a personal roadmap, a readiness assessment, a progress page and a PDF report.
- **Two kinds of score, never mixed:** *Estimated* scores come from the evaluator reading spoken or typed practice. *Verified* scores come from timed tests marked on the server against an answer key. An overall estimate appears only after three scored practices, and an answer too short to judge gets no score.
- **Evaluator:** with `AI_API_KEY` set, answers go to the chosen AI service without the student's name or ID, up to `SOFT_SKILLS_AI_DAILY_LIMIT` calls per student a day. Without a key, or when the service fails, the built-in rubric in `server/utils/softSkillsEval.js` scores the answer. Every result says which one was used.
- **Speech:** the browser turns speech into text and the portal stores only the text. Browsers without speech recognition fall back to typing.
- **Staff (`#/cms/soft-skills`):** analytics, student progress, department reports (PDF and Excel), assigned training, courses, resources, practice topics and the question bank. Permissions: `manage_soft_skills`, `assign_soft_skills`, `view_soft_skills_reports`; the placement cell grants them to officers.
- **Courses:** 14 to begin with (6 in `server/seed_soft_skills_content.js`, 8 in `server/seed_soft_skills_courses2.js`). Staff can add more under **Soft skills center → Courses**.
- **Starter content** is added once on first start and is never re-created after staff edit or delete it.

### 10. Career Development & Events Center (`server/routes/events.js`, `server/routes/eventsManage.js`, `server/utils/event*.js`, `server/events_schema.js`)
- **Sections:** seminars, workshops, webinars, internships, industrial visits, competitions, career programmes and industry interaction, plus alumni talks, job fairs, startups, higher studies and conferences. The placement cell can rename, hide or add sections.
- **Workflow:** draft, sent for approval, approved, published, finished. Officers and recruiters need the placement cell's approval, and every external event is reviewed. Each step is recorded in the event's history.
- **Registration:** the server checks department, batch, CGPA, deadline and places. A full event keeps a waiting list, and the next student gets a freed place automatically.
- **Attendance:** the check-in screen (**Event → Check-in screen**) shows a QR code and a six-character code that change constantly. Only registered students can use them, once per session, from 30 minutes before a session until 15 minutes after it. Staff corrections need a reason and go to a permanent log.
- **Certificates:** issued by staff after the event to students who met the attendance requirement, with an ID that starts with `MEVT-` and the same public `/verify` page as the Skill Academy.
- **Skills:** completing an event verifies its skills. They are shown apart from the skills a student typed in, and recruiters see them only when the student shows certifications.
- **Suggestions** use fixed rules in `server/utils/eventRecommend.js`, and each card shows its points. There is no AI in them.
- **Recruiters** manage their own company's events. They see a participant's name, department, programme and batch only if the student agreed to share it, and never contact details.
- **Officer permissions:** `manage_events`, `issue_event_certificates`, `view_event_analytics`. The placement cell grants them; an officer named as coordinator can run that event without them.
- **QR codes** hold the portal's address, so phones must be able to reach it. Set `PUBLIC_BASE_URL` in production.

### 11. Placement analytics and reports (`server/utils/placementAnalytics.js`, `server/utils/placementReports.js`)
- **Where:** Analytics (placement cell), with the reports under **PDF and Excel reports**. Officers get **Placement reports** on their dashboard once the placement cell ticks `view_placement_reports`. It is never granted by itself, for new officers either.
- **Filters:** academic year or own dates, graduating batch, department, company, job, placement status, and real or demonstration records. The server checks them, and a report uses exactly the filters of the page.
- **Academic year:** 1 June to 31 May by the Indian calendar day (`START_MONTH` in `server/utils/academicYear.js`). It is not the graduating batch.

| Figure | Source | Formula |
|---|---|---|
| Applications | `applications.applied_at` | Application records sent in the period |
| Shortlisted, Offers released | `applications.status`, `application_events` | Applications that ever reached that stage, or a later one |
| Interview invited | `interviews`, `interview_slot_invites` | Applications with an interview or an invitation to book one |
| Interview attended | none | **Not recorded.** Attendance and interview-to-selection rates stay empty |
| Selected | same as Offers released | The portal has no separate "selected" status |
| Offers accepted, Students hired | `applications.status = 'hired'` | Application records; different students |
| Application-to-interview rate | | Interview invited ÷ Applications × 100 |
| Offer acceptance rate | | Offers accepted ÷ Offers released × 100 |
| Placement rate | `students.placed` | Students placed ÷ active students × 100, each student once |
| Average, median, highest package | `students.placed_package` | Placed students with a package above zero |
| Eligible students | `drives` criteria, `students` | Students who meet at least one drive's academic criteria with today's marks; running year only |
| Difference, Growth | | This year − last year; that ÷ last year × 100 |

- **Missing data:** "Not recorded" means the portal has no such data. A dash means there is nothing to divide by. Neither is ever shown as zero.
- **Year comparison:** while a year is running, both years stop on the same day. A year before the first record is "Not recorded".
- **Reports:** overall summary, student details, companies, applications, interviews, packages, and academic year. Only the student report names people (name, roll number, department, programme, batch, CGPA, placement). None has an email address, phone number or date of birth. Each download is written to the activity log, 30 a minute per account, and a PDF stops at 5,000 rows (Excel does not).

---

## Architecture

```
mes-placement-portal/
├── server/
│   ├── index.js                    Express app, security middleware, route mounts, SPA fallback
│   ├── config.js                   Environment config, college info, departments, programmes
│   ├── db.js                       SQLite (WAL) connection, schema, safe migrations
│   ├── seed.js                     Core demo seed (users, companies, drives, applications)
│   ├── seed_modules.js             Officer account, assessment categories/questions, career content
│   ├── seed_coding_projects.js     Coding problems, competitions, student projects, visibility
│   ├── middleware/
│   │   ├── auth.js                 JWT signing/verification, role & permission guards
│   │   └── upload.js               Multer handlers (resumes, career PDFs, project screenshots, profile photos, company images)
│   ├── utils/
│   │   ├── activity.js             Officer permission checks & audit logging
│   │   ├── companyImages.js        Keeps company logos and cover images, here or in Cloudinary
│   │   ├── cloudinary.js           Optional cloud storage for company images
│   │   ├── imageSearch.js          Web search for official logos, and safe fetching of a chosen one
│   │   ├── svg.js                  Rebuilds uploaded SVG logos from safe drawing elements only
│   │   ├── codeRunner.js           Multi-language code compiler/runner with resource limits
│   │   ├── eligibility.js          Drive eligibility rules engine
│   │   ├── export.js               Pure-Node PDF 1.4 & XLSX generators
│   │   └── notify.js               Single-user & role-wide notifications
│   └── routes/
│       ├── auth.js                 Register, login, officer-login, session, password
│       ├── students.js             Student profile, resume upload/download, applications, stats
│       ├── drives.js               Drive CRUD, submit/close, applicants
│       ├── applications.js         Apply, stage changes, bulk updates, interviews, offers
│       ├── admin.js                Admin stats, analytics, users, officers, drive approvals, CSV
│       ├── officer.js              Officer dashboard & activity feed
│       ├── insights.js             Read-only figures behind the dashboard charts
│       ├── photos.js               Profile photo upload, removal and viewing
│       ├── companyMedia.js         Company logo and cover image: upload, search, removal
│       ├── career.js               Career resources, links, interview guides, roadmaps, resume builder
│       ├── assessments.js          Categories, question bank, assessments, attempts, PDF/XLSX reports
│       ├── coding.js               Runtimes, coding problems, run/submit, competitions, leaderboard
│       ├── projects.js             Student project CRUD, screenshots, officer review & GitHub check
│       ├── explorer.js             Visibility controls, talent explorer, shortlists, enquiries
│       └── misc.js                 Company profile, notifications, announcements, metadata
└── public/
    ├── index.html
    ├── favicon.ico, favicon.svg    Browser tab icons (also site.webmanifest for phones)
    ├── assets/brand/               Logo set: mark, app icon, horizontal and compact logos (SVG + PNG)
    ├── css/styles.css              Design tokens and component styles
    └── js/
        ├── app.js                  SPA shell, sidebar navigation, hash route registration
        ├── api.js                  Fetch wrapper with JWT handling
        ├── store.js                Client session state & role helpers
        ├── router.js               Hash router with role guards
        ├── ui.js                   DOM helpers, modals, toasts, formatters
        ├── theme.js                Light and dark mode switch
        ├── photo.js                Avatars: initials, photos, caching and live updates
        ├── company.js              Company logos and cover images, with initials as the fallback
        ├── icons.js                Lucide icons used by the DOM helpers
        ├── brand.js                The portal's logo mark and wordmark, drawn inline so they follow the theme
        ├── charts.js               SVG chart library: donut, bar, line, funnel, radar, scatter, histogram
        ├── components/             Code editor, project media gallery, profile photo dialog, company logo and cover cards
        └── views/                  Modular views for student, recruiter, officer, and admin areas
```

**Stack:** Node.js, Express, SQLite (`better-sqlite3`), JWT, `bcryptjs`, Multer, Helmet, `express-rate-limit` on the backend; zero-build vanilla ES modules on the frontend.

---

## Data model

The SQLite database (`server/db.js`, WAL mode with foreign keys enabled) is organized into five domain groups:

- **Core Placement:** `users`, `students`, `companies`, `drives`, `applications` (`UNIQUE (drive_id, student_id)`), `application_events`, `interviews`, `notifications`, `announcements`
- **Officer RBAC & Audit:** `officers`, `officer_permissions`, `officer_activity_logs`
- **Career Guidance:** `career_resources`, `learning_links`, `interview_guides`, `career_roadmaps`, `resume_records`
- **Online Assessments:** `assessment_categories`, `assessments`, `questions`, `question_options`, `assessment_questions`, `assessment_attempts`, `student_answers`, `assessment_results`
- **Skill Academy:** `courses`, `course_modules`, `course_lessons`, `course_enrollments` (`UNIQUE (course_id, student_id)`), `course_progress`, `module_progress`, `course_quizzes`, `course_final_exams`, `course_quiz_questions`, `course_quiz_attempts`, `course_exam_attempts`, `course_attempt_grants`, `course_assignments`, `assignment_submissions`, `assignment_reviews`, `course_projects`, `course_project_reviews`, `certificate_requests`, `certificates`, `course_materials` (module PDFs and videos), `course_activity_logs` (permanent audit trail)
- **Coding & Projects:** `coding_questions`, `coding_test_cases`, `coding_competitions`, `competition_questions`, `coding_participants`, `coding_submissions`, `coding_leaderboard`, `student_projects`, `project_technologies`, `project_images`, `project_reviews`, `recruiter_shortlists`, `student_profile_visibility`
- **Soft skills:** the `ss_*` tables (`ss_content`, `ss_sessions`, courses, resources, questions, assignments and more)

---

## Security

- **Profile Photos:** Students, recruiters and officers can change only their own photo; the placement cell has none. Files (JPG, PNG, WEBP, up to 5 MB) are identified from their contents, not their name. `users.photo_path` stores the file and the API never returns that path. Recruiters see photos of students who share their profile or applied to their drives; students see officers only.
- **Company Images:** A recruiter can change only their own company's logo and cover image; the placement cell can change any. Files are identified from their contents. SVG logos (accepted only with Cloudinary) are rebuilt from a list of safe drawing elements, refused if they hold scripts, links or outside files, and shown as PNG. An image from a web search is used only after somebody ticks that they checked it, and the server fetches it over HTTPS from public addresses only.
- **Authentication & RBAC:** `bcryptjs` password hashing, signed JWT bearer tokens (7-day default expiry), per-route `requireRole(...)` and `requirePermission(...)` guards, and recruiter approval checks before posting drives.
- **Data Isolation:** Recruiters can only view applicants and download resumes for drives belonging to their own company; Talent Explorer respects both student privacy flags and officer visibility approval.
- **Upload & Query Safety:** Parameterized SQL throughout (`better-sqlite3`), strict extension + MIME validation on uploads (resumes `.pdf/.doc/.docx` up to `MAX_RESUME_MB`; career docs `.pdf` up to 10 MB; project images `.png/.jpg/.jpeg/.webp/.gif` up to 5 MB), Helmet CSP headers, same-origin CORS default, and rate limiting (`/api` at 300 req/min; `/api/auth/login`, `/api/auth/register`, and `/api/auth/officer-login` at 30 attempts per 10 min).

---

## Configuration

Copy `.env.example` to `.env` to override defaults:

```env
PORT=4000
# JWT_SECRET=   (optional, 32+ random characters; generated into data/.jwt-secret when unset)
JWT_EXPIRES=7d
DB_PATH=./data/placement.db
UPLOAD_DIR=./uploads
MAX_RESUME_MB=5
# PUBLIC_BASE_URL=https://placements.meskc.ac.in   (address printed in certificate QR codes; set it in production)
# AI_PROVIDER=claude | openai | gemini | custom, AI_API_KEY=, AI_MODEL=   (optional AI service, see .env.example)
# SOFT_SKILLS_AI_DAILY_LIMIT=80   (AI calls per student per day; needs AI_API_KEY)
# ACADEMY_MAX_PDF_MB=25     (largest Skill Academy PDF study material)
# ACADEMY_MAX_VIDEO_MB=250  (largest Skill Academy MP4/WebM video)
```

### AI service

Every AI tool works without an outside service. To connect one, set `AI_PROVIDER`, `AI_API_KEY` and, if needed, `AI_MODEL` in `.env`, restart, and open **AI service** in the admin menu to test it and set limits.

- `server/utils/ai/` is the only code that calls a provider (`askAi()`): time limits, one retry, checks on every reply, limits per student and per day, a monthly budget, and a pause while the service is failing. When it cannot answer, the feature uses the portal's own rules and says so.
- Nothing is sent for a student who has not agreed. Names, emails, phone numbers, roll numbers and links are removed first (`privacy.js`).
- `ai_usage` keeps counts, tokens and estimated cost, never what was written.
- Eligibility, match scores and resume scores always come from fixed rules (`eligibility.js`, `recommender.js`, `resumeAnalyzer.js`). The AI service only explains and suggests.
- CareerBot reads the question with `server/utils/botBrain.js` and answers from the student's records in `server/utils/careerBot.js`.

### Portal logo

The logo is a solid P (Placement) whose counter is a rising ramp, an up-right arrow for career growth, next to the words **MES** Placement Portal. Colours: Deep Blue `#0A66C2`, Navy `#12345A`, Sky Blue `#4DA3FF`; type: Inter.

`public/assets/brand/` holds every version: `mes-mark*` (icon only, including black, white and dark-background versions), `mes-app-icon*` (square tile, 16 to 1024 px), `mes-logo-horizontal*` (icon, name and college) and `mes-logo-compact*` (navbar), each as SVG and transparent PNG, with `-dark` versions for dark backgrounds. The pages draw the mark inline from `public/js/brand.js`; the certificate PDF draws the same shape in `server/utils/certificatePdf.js`. Change all three together.

### Company logos and cover images

These work without any setup. Images (JPG, PNG or WEBP, up to 5 MB) are kept in `UPLOAD_DIR/company_images`, and the `companies` table stores each image's path. A company without a logo shows its initials.

To keep new images in [Cloudinary](https://cloudinary.com) instead, for example on a host without a persistent disk, set these values. Logos may then also be SVG files. Images uploaded earlier stay where they are until they are replaced.

```env
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=
BRAVE_SEARCH_API_KEY=
```

1. Optional: create a Cloudinary account and copy the cloud name, API key and API secret into `.env`, or into your host's environment settings. A single `CLOUDINARY_URL` also works.
2. Optional: add a [Brave Search API](https://brave.com/search/api/) key to search for logos inside the portal. Google's Custom Search API is closed to new customers and ends on 1 January 2027, so it is not used. Without a key, "Find online" links to Google Images and the company's website.
3. Restart the portal.

> **When deploying:** the database (`DB_PATH`), resumes, profile photos and other uploads (`UPLOAD_DIR`) are still files on the server. Use a host with a persistent disk and point both settings at it, otherwise those files, including the saved logo addresses, are lost on each redeploy.

### Code runner

Optional environment variables for the multi-language code runner (`server/utils/codeRunner.js`):
- `PYTHON_BIN`, `GCC_BIN`, `GPP_BIN`, `JAVAC_BIN`, `JAVA_BIN`
- `CODE_RUNNER_ALLOW_UNSANDBOXED=1` turns on C, C++ and Java (and Python older than 3.8). These run without a sandbox, so set it only on a private machine or when the whole portal runs inside a container or VM.

JavaScript runs under Node's permission model, and Python (3.8 or later; on Windows the `py` launcher is tried too) runs under an audit hook. Both can read only their own temp folder and cannot start programs or open network connections. This is a strong layer but not an operating-system sandbox: for a public deployment, run the portal inside a container.

> **Sign-in key:** when `JWT_SECRET` is not set, the server generates a random key on first start and keeps it in `data/.jwt-secret` (next to `DB_PATH`). Keep that file private and on persistent storage; deleting it signs everyone out. A `JWT_SECRET` shorter than 32 characters, or the old placeholder value, stops the server from starting.

---

## API reference

Protected endpoints require `Authorization: Bearer <token>`.

| Prefix | Coverage |
|---|---|
| `/api/health`, `/api/meta` | Health check, college metadata, departments, programmes, batch years |
| `/api/auth` | Register, login, officer login, logout, current session (`/me`), password change |
| `/api/students` | Student profile, resume upload/download, applications, dashboard stats |
| `/api/drives` | Drive listing, details + eligibility check, create/edit/submit/close, drive applicants |
| `/api/applications` | Apply, detail + audit timeline, single/bulk status update, interview scheduling, offer accept/decline, withdraw |
| `/api/company` | Recruiter company profile and hiring stats. Logo and cover image: `GET /:who/media`, `POST` and `DELETE /:who/logo` or `/:who/cover`, `GET /:who/image-search`, `POST /:who/logo/from-web`, where `:who` is `me` or, for the placement cell, a company id |
| `/api/notifications`, `/api/announcements` | Per-user notifications (with assessment deadline alerts) & notice board |
| `/api/admin` | Placement stats/analytics, user management, officer CRUD & permissions, activity logs, drive approvals, `/report.csv` |
| `/api/officer` | Officer workspace dashboard and activity log |
| `/api/insights` | Read-only chart data: `/placement` (placement cell, officers), `/recruiter` (own company), `/student` (self) |
| `/api/insights/compare` | One academic year beside the year before (placement cell, officers) |
| `/api/reports` | Placement reports: `/placement` (list), `/placement/:report.pdf`, `/placement/:report.xlsx` (placement cell, officers with `view_placement_reports`) |
| `/api/photos` | Profile photos: `POST /me` and `DELETE /me` (students, recruiters, officers), `GET /?ids=` versions, `GET /:id` image |
| `/api/career` | Career resources + PDFs, learning links, interview guides, roadmaps, resume builder + `/resume/pdf` |
| `/api/assessments` | Categories, question bank, assessments, timed attempts, results, `/report.pdf`, `/report.xlsx` |
| `/api/coding` | Runtime detection, coding problems, run/submit, submissions, competitions, leaderboards |
| `/api/projects` | Student project showcase CRUD, screenshot uploads, officer review queue & GitHub check |
| `/api/explorer` | Student/officer visibility controls, recruiter talent search, project explorer, shortlists, enquiries |
| `/api/academy` | Skill Academy for students: `/overview`, `/courses`, `/courses/:id` (+ `/enroll`, `/drop`, `/project`, `/certificate-request`), `/lessons/:id` (+ `/complete`, `/activity`), `/quizzes/:id/start`, `/exams/:id/start`, `/attempts/:kind/:id` (+ `/answers`, `/submit`), `/exams`, `/assignments` (+ `/:id/submit`), `/certificates`, `/certificates/:code/pdf`, `/certificates/:code/preview.svg`, `/certificates/:code/qr`, `/materials/:id/file` (signed link, no sign-in header); public `GET /verify/:code` |
| `/api/academy/manage` | Skill Academy for officers and the placement cell: courses, modules, lessons, assignments, quizzes, exams and questions (CRUD and ordering), enrolments and bulk assignment, attempts and extra-attempt grants, submission and project reviews, certificate requests (approve/reject), certificates (search, `/:id/check`, revoke), `/certificate-templates`, `/courses/:id/certificate-settings`, `/courses/:id/certificate-preview.svg` and `.pdf` (sample data), `/modules/:id/materials` (upload), `/materials/:id` (edit, delete), `/reports`, `/reports.xlsx`, `/logs` |

---

## Testing

`test-flow.sh` runs end-to-end checks across student, recruiter, and placement-cell workflows (authentication, eligibility gate enforcement, duplicate prevention, cross-company isolation, drive approvals, bulk stage updates, notifications, and CSV export):

```bash
npm start          # terminal 1
bash test-flow.sh  # terminal 2
```

The `qa/` suites run against a copy of the database on a second port, never against `data/placement.db`:

```bash
node qa/make-test-copy.js
PORT=4100 DB_PATH=qa/.tmp/placement.db UPLOAD_DIR=qa/.tmp/uploads node server/index.js   # terminal 1
QA_BASE_URL=http://localhost:4100 QA_DB_PATH=qa/.tmp/placement.db node --test qa/academy.test.js   # terminal 2
```

`qa/academy.test.js` covers Skill Academy authorization, duplicate enrolment, server-side marking, exam limits, completion eligibility, the approval workflow and public verification. Make a fresh copy before each run.

Paging, offline handling, dashboard numbers and accessibility have their own checks. The browser ones need Google Chrome or Edge and no package (`qa/browser.js`):

- `qa/pagination.test.js`: page sizes, limits, sorting, filters and bad input on every paged list of the API. `qa/paging_ui.test.js` uses the page bar in all four roles.
- `qa/offline.test.js`: network lost, server down, timeouts, server errors, Retry, typed text kept, nothing sent twice, timed tests.
- `qa/stats.test.js`: every dashboard number against SQL written separately, for each role. The definitions are in `server/utils/placementStats.js`.
- `qa/keyboard.test.js` and `qa/a11y-audit.js`: keyboard use, and the parts of WCAG 2.2 AA a script can judge, on every page in both themes. Results are in `ACCESSIBILITY_REPORT.md`.

Accounts and drives made by the seed or demo scripts carry `is_demo = 1` (`server/demo_records.js`), so dashboards can say how much of a number is demonstration data.

`qa/certificates.test.js` builds a small course through the staff API and checks the certificate system: eligibility, the printed details, unique IDs, the PDF, preview and QR, who may open a certificate, public verification, automatic issue, staff search and record check, sample previews and revocation. It uses its own course code each run.

`qa/practice.test.js` checks the practice assessments, solves every added coding challenge in Python and JavaScript, and walks through the AI mock interviews.

**MESKC CONNECT**, the student community (feed, channels, project teams, live messages, profiles, leaderboard, moderation), is described in [MESKC_CONNECT.md](MESKC_CONNECT.md), with its database tables, API, live connection and tests.

Career roadmaps are matched to each student by skills (50), department (30), and interests, projects and certificates (20) in `server/utils/roadmapMatch.js`. Staff choose the departments when they edit a roadmap. `qa/roadmaps.test.js` checks this on a test copy. Students can start a roadmap and tick off its phases (`roadmap_progress`, `server/utils/roadmapProgress.js`), and each phase links to the published course, tests and coding challenge that fit its skills; `qa/roadmap_progress.test.js` checks this.

`qa/ai_service.test.js` checks the AI layer by itself, and `qa/ai_features.test.js` checks CareerBot, resume analysis, match advice, consent, limits and failures. Both use a stand-in provider on this computer (`qa/fake-ai.js`), so they need no key and cost nothing. They start their own servers on copies:

```bash
QA_DB_PATH=qa/.tmp/placement.db node qa/ai_service.test.js
QA_DB_PATH=qa/.tmp/placement.db node qa/ai_features.test.js
```

`qa/reports.test.js` counts the interview funnel, the year comparison and the reports a second time with its own SQL, and checks academic-year limits, missing values, permissions, both file formats and 6,000 students. `qa/reports_ui.test.js` uses the Analytics page and the report dialog in a real browser.

`qa/events.test.js` checks the Events Center: approval, who may do what, registration and waiting list, check-in codes, the attendance log, certificates, feedback, privacy for recruiters, reminders and analytics.

`qa/soft_skills.test.js` checks the soft skills center: honest scoring, tests, conversations, readiness, courses, the report, permissions and staff tools.

`qa/new-courses.test.js` does the same walk for one of the newer courses, chosen with `QA_COURSE=fullstack` or `QA_COURSE=cybersecurity`.

`qa/devops.test.js` walks one student through the whole DevOps course and checks that no certificate exists until every requirement is met (lessons, practicals run against the seed's reference solutions, quizzes, approved assignments and project, final exam), then that it is issued automatically with 60 hours and a unique ID. It also checks the signed material links, upload validation, material editing and deletion and the new course fields. Make a fresh copy before each run.

---

## Demo data note

Department names, programme lists, and **Prodev Info Solutions Pvt. Ltd.** (campus IT-park partner) reflect M.E.S Kalladi College references. All other seeded companies, drives, student records, assessment items, coding submissions, projects, and placement metrics are synthetic demo data.

Built as a college project. Licensed under the [MIT License](package.json).
