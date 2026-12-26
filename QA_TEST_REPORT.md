# QA Test Report: M.E.S Kalladi College Placement Management Portal

| | |
|---|---|
| **Build under test** | `mes-placement-portal` 1.0.0 (Node v24.19.0, Express 4, better-sqlite3 12, SQLite in WAL mode) |
| **Test date** | 18 December 2026 |
| **Environment** | Local Windows 11. The server ran on port 4100 against a **copy** of `data/placement.db` and `uploads/`, so live data was never modified |
| **Roles tested** | Admin (placement cell), Student, Recruiter, Career & Assessment Officer (the "Placement Officer" role in the brief) |
| **Methods** | Live API testing (213 routes mapped), browser testing in a Chromium-based browser, a database integrity audit, responsive checks at 9 viewport sizes, a read-only static code review, and an automated regression suite |
| **Status** | Testing complete. No application code was changed during testing. **Update, 18 December 2026: all 39 bugs (3 critical, 11 high, 15 medium, 10 low) are fixed and re-tested** (see sections 4–7 and the fix log at the end). BUG-039 was found while re-testing. |

---

## 1. Overall summary

The portal is **feature-complete and visually polished**:
- All 99 role pages load. There are only two client-side crashes.
- Layouts hold from 320 px to 1920 px with no horizontal scrolling.
- Dark mode is consistent.
- HTML output is escaped everywhere: stored XSS payloads render as plain text.
- SQL is parameterised: no SQL injection was found.
- Route-level role guards held on all 213 API routes.

**It is not production-ready.** Three critical defects each allow a full compromise or an outage from a single request:
1. **Default JWT secret.** With no `.env` file, anyone can forge an admin token.
2. **Sandbox escape.** Student code in the coding module can reach the host Node.js process and read any file, including the database.
3. **Server crash.** One malformed request from any student kills the server process.

Behind those are a group of **business-rule bugs that undermine trust in placement data**:
- Students can edit their own CGPA, marks and backlogs.
- Recruiters can move applications between any statuses.
- Late assessment submissions are still graded.
- Officer permissions fail open.
- An unapproved drive can be published by "closing" it.

### Verdict: **NO-GO for production.** Fix the critical and high bugs first, then re-run `qa/api.security.test.js`.

> **Update after the critical and high fixes:** all 3 critical and 11 high-priority bugs are fixed and verified. The remaining open issues are Medium and Low. The most important of these before going live are BUG-010 (500 errors that leak messages), BUG-011 (resume content not checked), BUG-015 (CGPA on the leaderboard), BUG-023 (CSV formula injection), BUG-029 (demo passwords on the login page) and BUG-036 (no last-admin protection). With those fixed, and the coding module run in a container if it is public, the portal would be a reasonable candidate for a pilot.

---

## 2. Test execution metrics

| Area | Test cases | Passed | Failed | Blocked |
|---|---:|---:|---:|---:|
| Authentication & registration | 25 | 17 | 8 | 0 |
| Session management | 11 | 6 | 5 | 0 |
| Role-based access (sweeps + IDOR) | 17 | 16 | 1 | 0 |
| Student profile, resume & eligibility | 14 | 7 | 7 | 0 |
| Drives & applications (student, recruiter, admin) | 18 | 6 | 12 | 0 |
| Online assessments | 8 | 6 | 2 | 0 |
| Coding challenges & sandbox | 12 | 9 | 3 | 0 |
| Help desk | 13 | 12 | 1 | 0 |
| CareerBot & AI mock interviews | 9 | 7 | 2 | 0 |
| Projects | 4 | 4 | 0 | 0 |
| Notifications | 1 | 0 | 1 | 0 |
| Officer & admin management | 4 | 3 | 1 | 0 |
| UI page-load crawl (all 4 roles, 99 pages) | 99 | 97 | 2 | 0 |
| XSS rendering | 2 | 2 | 0 | 0 |
| Responsive (9 viewports, 54 page checks + mobile drawer) | 55 | 55 | 0 | 0 |
| Dark mode | 1 | 1 | 0 | 0 |
| Performance | 4 | 1 | 3 | 0 |
| Database integrity | 8 | 6 | 2 | 0 |
| Security headers & rate limiting | 3 | 2 | 1 | 0 |
| Cross-browser & external integrations | 6 | 0 | 0 | 6 |
| **Total** | **314** | **257** | **51** | **6** |

### Automated regression suite (`qa/api.security.test.js`)
- 24 tests: **8 passed, 16 failed**.
- Each failure corresponds to a confirmed bug below.
- The last test crashed the test server, as BUG-003 predicts.
- **After the critical fixes:** 24 tests, **11 passed, 13 failed**. BUG-001, BUG-002 and BUG-003 now pass, and the server survives the full run. Each remaining failure is an open, unfixed bug.
- **After the high-priority fixes:** 24 tests, **19 passed, 5 failed**. The five failures are the open Medium bugs BUG-010, 011, 014, 015 and 016. A further 56 targeted checks for the high fixes all passed: API checks, including cases the suite skips when its setup data is missing, plus browser checks of BUG-006, 007, 018 and 019.

### Blocked or not executed
| Item | Reason |
|---|---|
| Mozilla Firefox | Only a Chromium-based browser was available in this environment |
| Microsoft Edge | Not run separately. Edge is Chromium-based, so the results above should carry over, but this is unverified |
| Live AI (CareerBot answers, mock-interview evaluation with an LLM) | No `AI_API_KEY` is configured. Access control and data handling were tested; AI answer quality was not |
| Cloudinary storage and Brave logo search | No keys are configured. Local logo storage was tested |
| C, C++ and Java runners | The compilers are not installed on this machine. JavaScript and Python were tested |
| PDF and XLSX report downloads, resume PDF export | Not executed in this pass. CSV exports were tested |
| Large-volume load testing | Out of scope. API response times were measured instead (section 13) |

---

## 3. Bug summary

| Severity | Count | IDs |
|---|---:|---|
| Critical | 3 | BUG-001, 002, 003 (**all fixed**) |
| High | 11 | BUG-004, 005, 006, 007, 008, 009, 012, 017, 018, 019, 022 (**all fixed**) |
| Medium | 15 | BUG-010, 011, 013, 014, 015, 016, 020, 021, 023, 024, 025, 026, 029, 036, 038 (**all fixed**) |
| Low | 10 | BUG-027, 028, 030, 031, 032, 033, 034, 035, 037, 039 (**all fixed**) |
| **Total** | **39** | |

Every bug below was **reproduced live** on the test copy unless it is marked *code review*.

---

## 4. Critical bugs

### BUG-001: The JWT secret falls back to a public default, so admin tokens can be forged
- **Module:** Authentication (`server/config.js:21`)
- **Severity / Priority:** Critical / P0
- **Steps:**
  1. Note that there is no `.env` file in the project.
  2. Sign `{"id":1,"role":"admin"}` with the string `meskc-placement-dev-secret-change-me`, which is in the source code.
  3. Call `GET /api/admin/stats` with that token.
- **Expected:** 401.
- **Actual:** **200** with full admin statistics. Any account can be impersonated by its user id.
- **Fix:**
  - Refuse to start when `JWT_SECRET` is missing or set to the default.
  - Generate a 32-byte random secret into `.env`.
  - Rotate the secret, which invalidates every existing token.
- **Status: FIXED (18 December 2026).**
  - `server/config.js` no longer has a built-in secret. It uses `JWT_SECRET` when that is at least 32 characters and not a known placeholder. When `JWT_SECRET` is unset, it generates a random 48-byte key on first start and keeps it in `.jwt-secret` next to the database (`data/.jwt-secret`, added to `.gitignore`).
  - A short or placeholder `JWT_SECRET` stops the server from starting with a clear message. `.env.example` and the README no longer ship a usable placeholder.
  - **Effect:** every token issued before the fix is invalid, so all users sign in again once.
  - **Verified:** a token signed with the old default secret now gets 401 (suite test BUG-001 passes).

### BUG-002: The coding sandbox can be escaped, exposing files, the database and `child_process`
- **Module:** Coding challenges (`server/utils/codeRunner.js`, `routes/coding.js:438,475`)
- **Severity / Priority:** Critical / P0
- **Steps:**
  1. Sign in as any student. Any self-registered account works.
  2. Open a coding problem and submit JavaScript that reaches the host `process` object through the VM context's constructor chain.
  3. From `process`, load `fs` and read `package.json` and the database file size.
  4. I used a **read-only** probe and executed no commands.
- **Expected:** Student code is isolated from the host.
- **Actual:** The probe printed `process escaped`, the contents of `package.json`, and `DBSIZE=1691648`. `child_process.execSync` was reachable as a function. Python's `open()` is blocked, but the C, C++ and Java runners have no isolation at all (*code review*). Recruiters and officers can use the runner too.
- **Fix:**
  - Node's `vm` module is not a security boundary. Run submissions in a real sandbox: a separate low-privilege OS user or container with no network, a read-only filesystem, and memory and CPU limits. Options include Docker, nsjail, Judge0, or WebAssembly runtimes.
  - Until then, disable the runner on any shared or production host.
  - Restrict it to students and add a per-user rate limit.
- **Status: FIXED (18 December 2026), with the limits below.**
  - **JavaScript:** each run is a child Node process under Node's permission model (`--permission`, read access to its own temp folder only; no writes, child processes, workers or addons), with `--disallow-code-generation-from-strings` and a 128 MB heap cap. The vm context now holds no host objects: `console`, `require('fs')` (stdin only), `require('readline')` and `process` are rebuilt inside the sandbox (`server/utils/sandbox/js_prelude.js`). `Buffer` is no longer available to student code.
  - **Python:** requires Python 3.8 or later (found through `PYTHON_BIN`, `python3`, `python`, then the Windows `py` launcher; here Python 3.14). An audit hook (`server/utils/sandbox/py_runner.py`) blocks file access outside the temp folder and the Python install, all writes, process launching, sockets, ctypes, frame and gc introspection, `marshal`, and tampering with the hook. Older Pythons are refused.
  - **C, C++ and Java:** these cannot be sandboxed on a plain host, so they are off unless `CODE_RUNNER_ALLOW_UNSANDBOXED=1`. The editor shows them as unavailable. They were not installed here, so nothing that worked before is lost.
  - **Routes:** run and submit now need the student, officer or admin role (recruiters get 403). Each user may make 20 runs a minute, one at a time (429 otherwise).
  - **Verified:**
    - Suite test BUG-002 passes.
    - 18 extra escape attempts are all blocked (8 JavaScript, 10 Python), including constructor chains through `console` and error objects, `eval`, file reads, `os.system` through `sys.modules`, `Popen` through `__subclasses__`, and editing the hook's settings from a traceback.
    - 18 legitimate programs still produce the right output, including the seeded JavaScript and Python starters for questions 1–3 (accepted through the API), `readline` and `process.stdin` styles, and common standard-library imports.
  - **Remaining risk:** these are in-process restrictions, not an operating-system sandbox. A bug in Node or CPython could still allow an escape. Neither runner limits CPU beyond the existing time limit. Node's permission model does not block network access, but the vm context has no way to reach the network. For a public deployment, run the portal in a container with no network access.

### BUG-003: One request crashes the whole server (denial of service)
- **Module:** Coding challenges (`routes/coding.js:475-491`)
- **Severity / Priority:** Critical / P0
- **Steps:** As a student, send `POST /api/coding/questions/1/submit` with `{"language":"python","source_code":"print(1)","competition_id":true}`.
- **Expected:** 400 Bad Request.
- **Actual:** **The connection is reset and the Node process exits.** `/api/health` stops responding. Reproduced twice.
- **Fix:**
  - Validate that `competition_id` is a positive integer.
  - Wrap every async route handler (`express-async-handler` or a small wrapper) so a rejected promise reaches the error middleware.
  - Add `process.on('unhandledRejection')` logging.
  - Run under a process manager such as pm2 or a systemd service so the server restarts.
- **Status: FIXED (18 December 2026).**
  - `competition_id` must be a positive integer, or empty for a practice submission. Anything else gets 400 "Choose a valid competition."
  - New `server/utils/asyncErrors.js`, loaded first in `server/index.js`, passes a rejected promise from **any** route handler (in all five route files with async handlers) to the error handler instead of leaving it unhandled.
  - `process.on('unhandledRejection')` now logs instead of exiting. The error handler also skips responses that were already sent.
  - **Verified:** `competition_id: true` and `{}` both get 400, `/api/health` stays 200, and suite test BUG-003 passes.
  - **Not done (process manager):** running under pm2 or a service is a deployment step, outside the code.

---

## 5. High-priority bugs

### BUG-004: Assessments submitted after the timer expires are still graded
- **Module:** Online assessments (`routes/assessments.js:1035-1060`)
- **Severity / Priority:** High / P1
- **Steps:**
  1. As a student, start assessment 1.
  2. Let the attempt expire. In the test I moved `expires_at` back by 1 hour.
  3. Without opening the attempt again, `POST /attempts/:id/submit` with an `answers` map.
- **Expected:** The late answers are discarded and the score is based on what was saved before expiry.
- **Actual:** The answers are saved, then graded. The result was **100%**, labelled only as "timed_out". That score then appears in officer reports (Highest 10/10).
- **Fix:** Check the expiry **before** storing batch answers. When the attempt is late, ignore the `answers` payload.
- **Status: FIXED (18 December 2026).** The submit route decides lateness first. When the attempt is past its time limit (plus the same 15-second network grace as before), answers in the submit request are not stored, and the attempt is graded on what was saved in time. **Verified:** a submission 1 hour late with every answer correct now scores 0% with 0 answers counted.

### BUG-005: Officer permissions fail open, so revoked modules stay fully usable
- **Module:** Officer RBAC (`utils/activity.js:69`, `hasPermission`)
- **Severity / Priority:** High / P1
- **Steps:**
  1. Sign in as `cao@meskc.ac.in`. `/auth/me` shows `manage_helpdesk`, `manage_project_verification`, `manage_student_visibility`, `manage_recommendations` and `manage_mock_interviews` as **false**.
  2. Call `GET /api/helpdesk/manage/tickets`, `/projects/review/queue`, `/explorer/visibility/students`, `/recommendations/admin/overview` and `/mock-interviews/admin/overview`.
  3. Call `PATCH /helpdesk/manage/tickets/3 {"status":"In Progress"}`.
- **Expected:** 403 for every call.
- **Actual:** **All return 200**, and the ticket update succeeds. `hasPermission` returns `true` when there is no permission row, while the UI treats "no row" as "not granted".
- **Fix:**
  - Change `hasPermission` to deny by default.
  - Seed explicit rows for every officer.
  - Hide sidebar modules the officer lacks (see BUG-037).
- **Status: FIXED (18 December 2026).** `hasPermission` now denies by default: a module is usable only when it was explicitly granted, which matches what the sidebar and the admin permission screen already showed. **Verified:** the officer gets 403 on the help-desk, project review, visibility and recommendations APIs and on the ticket update, and keeps access to granted modules (`view_reports` returns 200). **Note:** the mock-interview overview stays open to officers with `view_reports`, by design (`requireStaffReportAccess`). **Effect:** officers who were relying on the fail-open behaviour lose access to modules they were never granted. An admin can grant them in Officer management.

### BUG-006: Losing the session starts an endless redirect loop and request storm
- **Module:** Frontend session handling (`public/js/api.js:30-33`, `app.js:479`)
- **Severity / Priority:** High / P1
- **Steps:**
  1. Sign in, then remove `meskc.token` from storage. The same happens after logging out in another tab or when the token expires.
  2. Click any menu item, or wait for the 45-second notification poll.
- **Expected:** The user is sent once to the login page.
- **Actual:** The page bounces between `#/login` and `#/`. It made **250 API calls in 6 seconds** and ended on "Request failed." The storm then used up the shared 300-requests-per-minute IP limit and **broke a separate test run on the same machine**. On a campus network this locks out everyone behind the same IP.
- **Fix:** On a 401, clear `state.user` as well as the token, and guard against re-entrant redirects. Treat a 429 as an error state, not something to retry.
- **Status: FIXED (18 December 2026).** A 401 now runs a single sign-out handler (`public/js/api.js`, `store.js`, `app.js`). It clears the page's signed-in state as well as the token, then shows the login screen once. It acts only when the token that failed is still the current one, so a slow reply to an old request cannot sign out a fresh login. **Verified in the browser:** with the token broken, opening a page made **1** API request in 6 seconds (it was 250) and stayed on the sign-in screen.

### BUG-007: Students can edit their own academic record, which bypasses eligibility
- **Module:** Student profile and eligibility engine (`routes/students.js:41-78`)
- **Severity / Priority:** High / P1
- **Steps:** As a student, send `PUT /api/students/me` with each of these:
  - `{"cgpa":10,"tenth_pct":100,"twelfth_pct":100,"backlogs_active":0,"department":"Computer Science"}`
  - `{"tenth_pct":150,"twelfth_pct":-20,"backlogs_active":-5}`
  - `{"batch_year":"abc","dob":"notadate","department":"Hacking 101"}`
- **Expected:**
  - Academic fields are verified by the placement cell or read-only for students.
  - Values are range-checked.
  - Department, programme and batch come from the official lists.
- **Actual:** All return 200. Only CGPA has a range check (0 to 10). The dashboard then showed "CGPA 10.00", and the student became eligible for drives they had failed before.
- **Fix:**
  - Make CGPA, marks, backlogs, department, programme, batch and roll number read-only for students, or route changes through an officer verification workflow.
  - Validate ranges and enumerations on the server.
- **Status: FIXED (18 December 2026) with a verification workflow.** There was no staff screen for entering marks, so making the fields read-only would have left new students unable to fill them in. Instead:
  - The server validates every profile field: CGPA 0–10, marks 0–100, whole-number backlogs 0–99, department and programme from the official lists, a batch year in range, a real date of birth, gender from the list, a roll-number format, and length caps on free text.
  - New `students.academic_verified` column. Admins, and officers with `manage_student_visibility`, verify or unlock a record with `PATCH /api/students/:id/academic` or the new **Verify academic record** button on the student's profile page. Once verified, the student's academic fields are locked: the form disables them, and the server refuses changes (unchanged values still save). The student is notified.
  - **Verified:** all three payloads from the steps get 400. After verification, a CGPA change gets 403 while other profile edits still save. Checked in the browser on both the staff and the student side.
  - **Not changed:** applying still uses unverified data until the placement cell verifies a record. Requiring verification before applying would block every current student, so that needs a policy decision.

### BUG-008: Applications have no status transition rules, and the "placed" flag drifts
- **Module:** Applications (`routes/applications.js:177-261`)
- **Severity / Priority:** High / P1
- **Steps:** As recruiter `hr@prodevinfo.com`:
  - Send `PATCH /applications/5/status {"status":"offered"}` on a **rejected** application.
  - Move hired application 7 to `rejected`, then to `applied`.
- **Expected:**
  - Only valid forward transitions are allowed.
  - Reversing a hire clears or restores the student's placement.
- **Actual:**
  - Every change succeeds.
  - Student 37 is still marked `placed=1` with no hired application, which the database audit confirmed.
  - Per *code review*, setting `hired` on a withdrawn or declined application force-places the student and auto-withdraws their other applications.
- **Fix:**
  - Add a transition table (for example `applied → shortlisted → in_process → offered → hired`, with `rejected` allowed from any non-terminal state).
  - Block changes out of terminal states.
  - Recompute `students.placed` whenever a hire is reversed.
- **Status: FIXED (18 December 2026).**
  - Active stages only move forward (`applied → shortlisted → in_process → offered → hired`; skipping ahead is allowed). An active application can be rejected at any point. Hired, rejected, withdrawn and declined are final for recruiters, and no rounds can be scheduled on them. Bulk moves skip invalid ones and say how many.
  - An admin can reopen a hired or rejected application to correct a mistake. Undoing a hire recalculates `students.placed` from the student's remaining hires.
  - **Verified:** rejected → offered, shortlisted → applied and a recruiter undoing a hire all get 409. An admin undoing hire 7 set student 37 back to not placed.
  - **Not done:** existing records that already drifted (such as a placed student with no hired application) are not repaired automatically.

### BUG-009: A recruiter can publish an unapproved drive by closing it
- **Module:** Drives (`routes/drives.js:243-253`)
- **Severity / Priority:** High / P1
- **Steps:**
  1. As a recruiter, `POST /api/drives`. The drive is created as pending.
  2. `POST /api/drives/:id/close`.
  3. As a student, `GET /api/drives/:id` and `GET /api/drives`.
- **Expected:** A pending drive stays invisible until the placement cell approves it.
- **Actual:** The student gets 200, and the drive appears in the student's drive list as "Closed". The placement-cell approval step is bypassed.
- **Fix:** Allow `close` only from `open`. Route edits of closed drives back through approval as well.
- **Status: FIXED (18 December 2026).** Only an open drive can be closed. Recruiters can no longer edit a closed drive (admins still can). This is one step stricter than the suggested fix: sending a closed drive back for approval would reopen applications once it was approved. **Verified:** closing a pending drive gets 400 and students still get 404 for it. Closing an open drive still works.

### BUG-012: Tokens are never revoked on logout, password change or suspension-then-reinstatement
- **Module:** Authentication (`routes/auth.js:145,178`)
- **Severity / Priority:** High / P1
- **Steps:**
  1. Change your password. The old token still returns 200 on `/auth/me`.
  2. Log out. The token still returns 200.
- **Expected:** Old tokens stop working.
- **Actual:** Tokens stay valid for their full 7-day lifetime. Suspension does block access while the account is suspended (pass).
- **Fix:**
  - Add a `token_version` (or `password_changed_at`) column, embed it in the JWT and compare on each request.
  - Bump it on logout-all, password change and admin password reset.
  - Shorten expiry and add refresh tokens.
- **Status: FIXED (18 December 2026).**
  - Tokens now carry a `token_version` (new `users` column) and a token id. Changing your password, an admin resetting an officer's password, and suspending an account all raise the version, which signs the user out everywhere. Password change returns a fresh token, so the device that made the change stays signed in.
  - **Sign out** ends only the token in use (new `revoked_tokens` table, pruned as tokens expire), so other devices stay signed in.
  - **Verified:** after a password change, both old tokens get 401 and the fresh one works. A token from before a suspension stays dead after reinstatement. Logout ends that token only.
  - **Not done:** shorter expiry with refresh tokens. Tokens still last 7 days unless revoked.

### BUG-017: Name fields are unvalidated, and one long name makes the admin Accounts page unusable
- **Module:** Registration and profile (`routes/auth.js:33-88`)
- **Severity / Priority:** High / P1
- **Steps:** Register a student with:
  - a whitespace-only name, or
  - a 100,000-character name, or
  - a number as the name.
- **Expected:** 400 with a clear message.
- **Actual:**
  - The whitespace name is accepted and shows as blank in the admin Accounts list, the CSV report and Visibility.
  - The 100K name is accepted. The Accounts row grew to **144,674 px tall**, the page took **~33 seconds** to render, and it hung the browser during resizing.
  - A numeric name gives a 500 ("name.trim is not a function").
- **Fix:**
  - Trim the name, require 2–100 characters, and reject non-strings.
  - Apply the same rules to every free-text field: subjects, titles, about, skills.
  - Paginate `/admin/users`.
- **Status: FIXED (18 December 2026).**
  - New `server/utils/validate.js`. Names (registration, student profile, admin-created accounts, officer edits, company name and contact person) must be text of 2–100 characters with at least one letter. Spaces are tidied and control characters removed.
  - Length caps on other free text: profile fields, company details, help-desk subjects (150) and descriptions (5000), drive titles (150) and other drive text (5000), project titles (150) and descriptions (5000).
  - **Verified:** a whitespace-only, numeric, digits-only or 101-character name gets 400, and `"  Anjali   K  "` is saved as `"Anjali K"`.
  - **Not done:** paginating `/admin/users`, and cleaning up long names already stored. The QA test names were only ever created on the test copy.

### BUG-018: Admin "All drives", then opening any drive, crashes the page
- **Module:** Admin UI (`public/js/views/student.js:622`, `components.js:42`)
- **Severity / Priority:** High / P1
- **Steps:** Sign in as admin, open All drives (`#/drives`), and click any drive card (for example `#/drives/1`).
- **Expected:** The drive detail page loads.
- **Actual:** The page shows **"Cannot read properties of undefined (reading 'open')"**. The admin is using the student view, which expects eligibility data that the server sends only to students. The list page copy is also student-oriented ("Drives open to your department").
- **Fix:** Give admins their own drive detail view (or the recruiter one), or guard `win`/`eligibility` when they are missing.
- **Status: FIXED (18 December 2026).** For admins, `#/drives/:id` now opens the drive management page (the one recruiters use, which admins could already open). The All drives page has admin wording, and the student view no longer crashes if eligibility data is missing. **Verified in the browser:** an admin opening drive 1 sees the candidate funnel and drive details. **Small leftover:** that page's back link reads "Back to my drives".

### BUG-019: The answer key is shown after the first attempt, so retakes are trivial
- **Module:** Online assessments (`routes/assessments.js:1085-1105`)
- **Severity / Priority:** High / P1
- **Steps:**
  1. As a student, finish attempt 1 of an assessment that allows 3 attempts.
  2. `GET /api/assessments/results/:id`.
- **Expected:** Correct answers are hidden until the student has no attempts left, or until the window closes.
- **Actual:** The response includes `is_correct` for every option. Option ids do not change between attempts, so attempts 2 and 3 can score 100%.
- **Fix:** Show the breakdown only when `attempts_used >= max_attempts` or after `end_at`. Never send `is_correct` in the middle of an assessment window.
- **Status: FIXED (18 December 2026).** Students see the question-by-question review only after their last allowed attempt, or once the assessment's end date has passed. Until then the response has no breakdown and no `is_correct` fields, the question order is no longer sent, and the page explains when the review will open. Staff always see it. **Verified:** with 1 of 3 attempts used, the student gets no breakdown and the page explains why, while staff see all 5 questions.

### BUG-022: Per-IP rate limits will lock out a whole campus
- **Module:** Server middleware (`server/index.js:68`, `routes/auth.js:13`)
- **Severity / Priority:** High / P1
- **Steps:** From one IP address, make 30 login requests, successful or not, within 10 minutes. Or make 300 API calls within a minute (the dashboard alone fires 14 per visit).
- **Expected:** Students who share a college NAT or Wi-Fi address can still sign in.
- **Actual:** During testing, **valid logins were refused** with "Too many attempts" for 10 minutes, and other API calls returned 429. On campus, every student shares the same public IP.
- **Fix:**
  - Key the login limiter on IP plus email, and count only **failed** attempts (`skipSuccessfulRequests: true`).
  - Raise the global limit, or key it by user id for authenticated requests.
  - Set `app.set('trust proxy', …)` correctly behind a reverse proxy.
- **Status: FIXED (18 December 2026).**
  - Sign-in limits count only failed attempts: 10 per email per address, and 100 failures per address, each over 10 minutes. Registration has its own limit of 100 per address per 10 minutes.
  - The global API limit runs after the token is read. It is keyed per account when signed in (300 a minute each) and per address otherwise (600 a minute).
  - A new `TRUST_PROXY` setting makes the portal use each visitor's real address when it runs behind a reverse proxy.
  - **Verified:** 35 successful sign-ins in a row were all accepted. The 11th wrong password for one account got 429, and another account on the same address could still sign in.

---

## 6. Medium-priority bugs

### BUG-010: Type-confusion inputs cause 500 errors that leak internal messages
- **Module:** Several APIs, through the global error handler (`server/index.js:108`)
- **Severity / Priority:** Medium / P2
- **Steps and actual results:**
  - `POST /auth/login {"email":{"a":1}}` → 500 "Too few parameter values were provided".
  - `POST /auth/register {"name":12345,…}` → 500 "name.trim is not a function".
  - `POST /announcements {"title":{"a":1}}` → 500 "title.trim is not a function".
- **Expected:** 400 with a friendly message.
- **Fix:**
  - Add schema validation (zod or joi) on every route body.
  - Return a generic message for 5xx errors and log the detail on the server.
- **Status: FIXED (18 December 2026).**
  - Login, registration and announcements check that each field is text before using it, and return 400 with a plain message.
  - Server errors (500) now return a generic message; the detail goes to the server log only.
  - **Verified:** a number as a name, objects as email, password or title, an array as an announcement body, and malformed JSON all return 400. A real server error (the BUG-039 photo failure) returned only "Something went wrong on the server. Please try again."

### BUG-011: Resume upload accepts any content with a .pdf name
- **Module:** Resume upload (`middleware/upload.js`)
- **Severity / Priority:** Medium / P2
- **Steps:** As a student, upload a text file or an HTML file with a `<script>` tag, named `resume.pdf` and declared as `application/pdf`.
- **Expected:** "Not a valid PDF/Word file".
- **Actual:** 200 "Resume uploaded." Recruiters then download it as the candidate's resume. Profile photos and company logos are checked correctly (pass), and so are a >5 MB file, `.exe` and path-traversal file names (pass).
- **Fix:** Check magic bytes: `%PDF-` for PDF, and the ZIP header plus `word/` entry for DOCX. Apply the same check to career PDFs, help-desk attachments and project images.
- **Status: FIXED (18 December 2026).**
  - Every document and image upload is checked by its content, not only its name and declared type: PDF (`%PDF-`), Word (.doc and .docx), PNG, JPG, GIF, WEBP, and text.
  - Covers resumes, career PDFs, CareerBot resumes, help-desk attachments and project screenshots. A refused upload is deleted at once.
  - **Verified:** HTML named `resume.pdf` and text named `.docx` are refused and leave no file behind; a real PDF is accepted. A fake PNG help-desk attachment is refused and a real PNG is accepted.

### BUG-013: Login errors disappear, and officer login falls back to the standard login page
- **Module:** Login UI (`public/js/views/auth.js:91,214`)
- **Severity / Priority:** Medium / P2
- **Steps:**
  1. Open `http://localhost:4100/` (no hash) and enter a wrong password.
  2. On `#/officer/login`, enter a wrong password.
- **Expected:** "Email or password is incorrect" is shown, and the typed email is kept.
- **Actual:**
  1. The form resets with **no message** and an empty email field.
  2. The user lands on the normal student/recruiter login with no message.
- **Fix:** Pass `{quiet:true}` on the login calls so a 401 there does not trigger the global redirect.
- **Status: FIXED (18 December 2026).**
  - Both login forms send their request so that a wrong password is not treated as "your session ended".
  - **Verified in the browser** (with a stale token in storage, the case that used to fail): the standard and officer logins each stay on their own page, show "Email or password is incorrect." and keep the email.

### BUG-014: Drives accept impossible criteria, and admins can approve expired drives
- **Module:** Drives and admin approvals (`routes/drives.js:34-46`)
- **Severity / Priority:** Medium / P2
- **Steps:**
  - As a recruiter, `POST /drives` with `min_cgpa:15, ctc_min:10, ctc_max:2, openings:-3, max_backlogs:-1, apply_deadline:"2020-01-01"`. Also try `apply_deadline:"next tuesday"`.
  - As admin, approve the drive.
- **Expected:** 400 for each invalid field.
- **Actual:**
  - Both drives are created with 201.
  - The admin approval succeeded and **notified 43 students** about a drive whose deadline had already passed.
  - Per *code review*, a blank "Max active backlogs" in the UI becomes 0, meaning "no backlogs allowed".
- **Fix:**
  - Validate: 0 ≤ CGPA ≤ 10, 0–100 for percentages, min ≤ max, openings ≥ 1, ISO dates, and deadline in the future and before the drive date.
  - Block approval of drives whose deadline has passed.
- **Status: FIXED (18 December 2026).**
  - Drives are checked on create and edit: CGPA 0–10; Class 10 and 12 percentages 0–100; backlogs 0–99; openings at least 1; package minimum not above the maximum; real YYYY-MM-DD dates; a new deadline not in the past; drive date not before the deadline.
  - Editing other fields of an older drive does not re-check its existing dates.
  - Admins cannot approve a drive whose deadline has passed; the recruiter must set a new one first.
  - The drive form sends a blank "Maximum active backlogs" as "no limit" (99), not 0, and blank openings as 1.
  - **Verified:** 10 kinds of invalid drive are refused with 400; a valid one is created; an expired drive cannot be approved until its deadline is moved.

### BUG-015: The coding leaderboard exposes every student's CGPA and roll number
- **Module:** Coding leaderboard (`routes/coding.js:946-983`)
- **Severity / Priority:** Medium / P2
- **Steps:** As a student, `GET /api/coding/leaderboard`.
- **Expected:** Name, rank and score only.
- **Actual:** The response includes `cgpa`, `roll_no` and `batch_year` for all students. Per *code review*, it also lists standings for unpublished competitions.
- **Fix:** Return only the fields the UI shows, and respect the competition's publish state.
- **Status: FIXED (18 December 2026).**
  - The leaderboard returns only what the page shows: name, department, scores and languages. CGPA and batch are never sent. Roll numbers go to staff only.
  - A competition's standings are shown to students only while it is live or after results are published (the same rule as the competition page).
  - Recruiters see only students who opted in and were approved; a missing privacy row now counts as hidden.
  - **Verified:** the student response has none of `cgpa`, `roll_no`, `batch_year`; an unpublished competition returns an empty, hidden list to students and full standings to staff.

### BUG-016: Mock interviews leak unapproved drive details and the expected answers
- **Module:** AI mock interview (`routes/mockInterviews.js:78-95,406-415`)
- **Severity / Priority:** Medium / P2
- **Steps:**
  1. A recruiter creates a drive (pending) with a confidential description.
  2. A student sends `POST /mock-interviews/start {"mode":"company","drive_id":<pending id>}`.
- **Expected:** Only approved, open drives can be used, and the expected points stay hidden until the student answers.
- **Actual:** 201, and the response contains the pending drive's title and description. Each question also includes `expected_points` before the student answers.
- **Fix:** Filter by `status IN ('open','closed')`. Strip `expected_points` from unanswered questions.
- **Status: FIXED (18 December 2026).**
  - Company mock interviews can only use approved drives (open, closed or completed), the same list the student is offered.
  - A question's expected points are sent only after the student has answered or skipped it.
  - **Verified:** a pending drive returns 404 with none of its text; a new interview's questions carry no expected points; after answering, that question shows its 4 points.

### BUG-020: Expired drives still show as "Open" and inflate the dashboards
- **Module:** Drives and dashboards
- **Severity / Priority:** Medium / P2
- **Steps:**
  - Check the student dashboard ("Open drives 8", "7/8 eligible").
  - Open drive 1, whose deadline was 20 Aug 2026 and drive date 30 Aug 2026.
- **Expected:** Drives past their deadline are shown as closed or "Applications closed", and are not counted as open.
- **Actual:** The drive is badged **Open**, while an apply attempt returns "The application deadline has passed." **7 drives in your real database** are open with a past deadline.
- **Fix:** Close drives automatically after their deadline (a scheduled job, or compute the state when reading). Show "Deadline passed" in the UI.
- **Status: FIXED (18 December 2026).**
  - Open drives close automatically once their deadline day has passed: at start-up, every 5 minutes, and before drives are listed. Badges, counts and dashboards all read the stored status, so they agree.
  - **Verified:** at start-up the test copy closed exactly the 7 expired drives. No open drive with a past deadline remains, and a drive that expired while the server ran was closed on the next listing.
  - **Note:** this changes the stored status of those drives from open to closed. On your real database that is the 7 drives with past deadlines.

### BUG-021: Deleting an officer who posted an announcement returns 500
- **Module:** Admin, officer management (`db.js:183`)
- **Severity / Priority:** Medium / P2
- **Steps:**
  1. As the officer, post an announcement.
  2. As admin, `DELETE /api/admin/officers/58`.
- **Expected:** The officer is deleted, or deactivated with a clear message.
- **Actual:** 500 "FOREIGN KEY constraint failed". `drives.created_by` and `application_events.actor_id` have the same problem.
- **Fix:** Add `ON DELETE SET NULL` to these author and actor foreign keys, or soft-delete officers.
- **Status: FIXED (18 December 2026).**
  - Deleting an officer keeps their announcements and application history, shown without an author.
  - An officer who created a drive cannot be deleted (409, with a message to deactivate instead), because drives must keep their creator.
  - **Verified:** an officer who had posted an announcement was deleted with 200, and the announcement remained.

### BUG-023: CSV exports allow formula injection
- **Module:** Admin and help-desk CSV export (`admin.js:455`, `helpdesk.js:709`)
- **Severity / Priority:** Medium / P2
- **Steps:**
  1. As a student, create a ticket with the subject `=HYPERLINK("http://evil.example","click")`.
  2. As an officer, export the help-desk CSV.
- **Expected:** The cell is neutralised, for example by prefixing `'`.
- **Actual:** The exported value starts with `=`, so Excel runs it as a formula when staff open the file.
- **Fix:** Prefix any cell that starts with `= + - @` or a tab/CR with a single quote.
- **Status: FIXED (18 December 2026).**
  - Both CSV exports (placement report and help-desk report) prefix any cell starting with `=`, `+`, `-`, `@`, a tab or a carriage return with `'`. Plain numbers such as `-5` are left alone.
  - **Verified:** a ticket subject `=HYPERLINK(…)` exports as `'=HYPERLINK(…)`.
  - **Note:** phone numbers stored as `+91…` also get the `'` prefix in the export.

### BUG-024: Profile and company URLs are not validated
- **Module:** Student profile and company profile (`students.js:12-16`, `misc.js:27-31`)
- **Severity / Priority:** Medium / P2
- **Steps:** Save GitHub as `javascript:alert(1)` or `github.com/x`, or a company website as `javascript:alert(1)`.
- **Expected:** Only `https://` URLs are accepted.
- **Actual:** Saved with 200. A value without a scheme becomes a relative link that opens the portal itself. Helmet's CSP currently blocks `javascript:` execution, but the protection depends on CSP alone.
- **Fix:** Reuse the existing `safeHttpUrl` helper (already used for projects) for these fields.
- **Status: FIXED (18 December 2026).**
  - GitHub, LinkedIn and company website links must be http or https web addresses. A link with no scheme, such as `github.com/x`, is saved as `https://github.com/x`. A blank value clears the link.
  - **Verified:** `javascript:` and `data:` links are refused with 400; `github.com/qa-user` is saved as `https://github.com/qa-user`.

### BUG-025: Clearing the company name causes a 500
- **Module:** Company profile (`misc.js:147-162`)
- **Severity / Priority:** Medium / P2
- **Steps:** As a recruiter, `PUT /api/company/me {"name":""}`.
- **Expected:** 400 "Company name is required".
- **Actual:** 500 "NOT NULL constraint failed: companies.name".
- **Fix:** Validate required fields before the update.
- **Status: FIXED (18 December 2026).**
  - The company name is required and checked before saving (400 "Company name is required."). The contact person may still be cleared.
  - **Verified** on the test copy.

### BUG-026: Recruiters (and, per code review, officers) cannot change their password
- **Module:** Account and profile UI (`public/js/views/account.js`)
- **Severity / Priority:** Medium / P2
- **Steps:** Sign in as a recruiter and open My profile.
- **Expected:** A change-password section is available.
- **Actual:** There is no password field. The API exists, but only students have the UI.
- **Fix:** Add the existing student password form to the recruiter and officer profiles, and to an admin settings page.
- **Status: FIXED (18 December 2026).**
  - Recruiters and officers have a Password card on My profile, with the same change-password dialog students use.
  - Admins have a new "My account" page in the sidebar with their details and the same card.
  - **Verified in the browser:** the recruiter changed their password from the profile page and stayed signed in.

### BUG-029: Demo credentials are shown on the login page
- **Module:** Login UI
- **Severity / Priority:** Medium / P2
- **Steps:** Open the login page.
- **Expected:** No credentials appear in production.
- **Actual:** The page shows "Demo logins: password meskc@2026" with admin, recruiter and student shortcuts.
- **Fix:**
  - Show the demo panel only when `NODE_ENV !== 'production'`.
  - Force a password reset for every seeded account before go-live.
- **Status: FIXED (18 December 2026).**
  - The demo sign-in shortcuts are shown only when `NODE_ENV` is not `production`. `SHOW_DEMO_LOGINS=0` hides them in development too (documented in `.env.example`).
  - **Verified:** `/api/meta` reports demo logins on in development and off with `NODE_ENV=production`.
  - **Still to do before go-live:** change the passwords of every seeded account.

### BUG-036: Any admin can suspend any other admin, with no last-admin protection
- **Module:** Admin account management (`routes/admin.js`)
- **Severity / Priority:** Medium / P2
- **Steps:** As admin 2, `PATCH /api/admin/users/1/status {"status":"suspended"}`.
- **Expected:** A confirmation step, and refusal when the action would leave no active admin.
- **Actual:** 200. Admin 1 is locked out immediately (`/auth/me` returns 401). Admins can also create new admin accounts.
- **Fix:** Block suspending the last active admin, and consider a super-admin role for admin management.
- **Status: FIXED (18 December 2026).**
  - Suspending another admin requires the acting admin's own password, in a single dialog. The server refuses it if no other active admin would remain.
  - Reactivating an admin, and status changes for other roles, work as before.
  - **Verified:** without a password or with a wrong one, the request returns 403 and the dialog shows the reason; with the right password the admin is suspended and signed out at once. A second admin cannot suspend the first without entering their own password.
  - A separate super-admin role was not added.

### BUG-038: New students are visible to recruiters by default, with resume download enabled
- **Module:** Privacy and Talent Explorer
- **Severity / Priority:** Medium / P2
- **Steps:**
  1. Register a new student.
  2. Inspect `student_profile_visibility`.
- **Expected:** Opt-in, with resume sharing off until the student and the officer approve.
- **Actual:** `show_to_recruiters=1`, `officer_approved=1` and `allow_resume_download=1` from the start. Any recruiter can download the new student's resume.
- **Fix:**
  - Default to private.
  - Require explicit student consent and officer approval.
  - Consider the DPDP Act 2023 obligations for student personal data.
- **Status: FIXED (18 December 2026).**
  - New students start private: not shown to recruiters, resume download and direct enquiries off, and not authorized by the placement cell.
  - Recruiters see a student only after the student opts in **and** the placement cell approves. The student's profile explains this, and the Recruiter visibility list marks opted-in students "Awaiting approval".
  - **Existing students keep their current settings.**
  - **Verified:** a newly registered student is hidden from the talent explorer, stays hidden after opting in alone, and appears once approved. 50 existing students remained visible.

---

## 7. Low-priority bugs

| ID | Module | Title | Steps → Actual | Fix | Status |
|---|---|---|---|---|---|
| BUG-027 | Student profile | Updating only name or phone fails | `PUT /students/me {"name":"X","phone":"1"}` → 400 "Nothing to save." | Count `name`/`phone` as savable fields, and validate them | **Fixed** (with BUG-007): name or phone alone now saves. Verified: 200 |
| BUG-028 | Notifications | Marking someone else's notification returns success | `PATCH /notifications/19/read` as a student (19 belongs to the admin) → 200 "Marked as read.", with no change made | Return 404 when `changes === 0` | **Fixed**: 404 "Notification not found." when nothing changed. Verified |
| BUG-030 | Router | A malformed hash throws an uncaught error | `#/drives/%` → "URIError: URI malformed" | Wrap `decodeURIComponent` in try/catch and show the 404 view | **Fixed**: a malformed address shows the "That page does not exist" page. Verified in the browser |
| BUG-031 | Performance | Assets are uncompressed and unbundled | 34 JS modules (~844 KB) and 144 KB of CSS are served with no gzip and `max-age=0`, all loaded on the login page | Add `compression`, long-cache hashed assets, and lazy-load role views | **Fixed**: JS, CSS, HTML and SVG are served with Brotli or gzip (built-in zlib, no new dependency) and revalidate with ETags (304 when unchanged). Role screens load on first use: the sign-in page now loads 14 script files instead of 34, about 63 KB compressed instead of 269 KB. Long-lived caching was not added, because asset names carry no content hash, so it would serve stale code after an update. Verified: 44 pages across student, recruiter and admin render with no script errors |
| BUG-032 | Applications | Offer CTC and interview date are not validated | `offer_ctc:"lots"` is stored as text; `scheduled_at:"yesterday-ish"` is stored; interviews can be scheduled on rejected or hired applications | Validate number and ISO date types, and block scheduling on terminal states | **Fixed**: offer package must be a number from 0 to 1000 (LPA) and is stored as a number; interview date must be a real date and time, not more than a day in the past; mode must be campus, online or office; text lengths are capped. Scheduling on final states was blocked earlier (BUG-008). Verified |
| BUG-033 | Passwords | Weak password rules | `12345678` is accepted; the new password may equal the old one; there is no maximum length (bcrypt ignores bytes after 72) | Require a minimum strength, reject the old password, and cap the length at 72 bytes | **Fixed** for new passwords (register, change, admin-created accounts, officer reset): 8–72 characters, a letter and a number, not a common password, not the email, and a change must differ from the current one. Existing passwords still work. Verified |
| BUG-034 | Mobile UI | The CareerBot button covers content | At 320–390 px the floating button covers the bottom-right of the coding samples and forms | Add bottom padding to `.page` on mobile, or make the button collapsible | **Fixed**: on phones and tablets the button also slides aside while a form field or the code editor has focus, and pages have more room at the bottom. (It already slid aside while scrolling down.) Verified in a 375 px viewport |
| BUG-035 | Admin UI copy | Student wording on admin screens | Admin sees "Back to my applications", "Back to my projects" and "Drives open to your department" | Choose the wording by role | **Fixed**: back links follow the role (admin drive page "Back to all drives", staff project page "Back to project verification", staff application page "Back to the drive"). "All drives" wording was fixed with BUG-018. Verified in the browser |
| BUG-039 | File serving | Profile photos fail when `UPLOAD_DIR` is a relative path | Found while re-testing: with `UPLOAD_DIR=qa/.tmp/uploads`, `GET /api/photos/:id` returns 500 "path must be absolute". The default setting is absolute, so a normal install is not affected | Resolve `UPLOAD_DIR` to an absolute path in `server/config.js` | **Fixed**: `UPLOAD_DIR` is resolved to a full path. Verified: with a relative `UPLOAD_DIR`, photos are served (200) |
| BUG-037 | Officer UI | The sidebar ignores permissions | The officer sees every CMS module, including ones not granted (once BUG-005 is fixed, those pages will return 403) | Filter the nav by `state.permissions` | **Fixed**: the officer sidebar lists only granted modules, and empty groups are hidden. Mock interviews stays visible with `view_reports`, matching the server. Verified with the seeded officer (5 modules hidden). The officer dashboard can still show a "Verify projects" prompt to an officer without that module |

---

## 8. Security vulnerabilities (consolidated)

| # | Vulnerability | Bug | Severity |
|---|---|---|---|
| 1 | Hard-coded JWT secret allows token forgery and full account takeover | BUG-001 | Critical (**fixed**) |
| 2 | Code-runner sandbox escape: host file read, `child_process` reachable | BUG-002 | Critical (**fixed**; container still recommended) |
| 3 | Unauthenticated-equivalent DoS: one student request kills the server | BUG-003 | Critical (**fixed**) |
| 4 | Officer permission checks fail open (broken access control) | BUG-005 | High (**fixed**) |
| 5 | No token revocation (logout, password change) | BUG-012 | High (**fixed**) |
| 6 | Self-asserted academic data used for hiring decisions | BUG-007 | High (**fixed**: validation plus a verification lock) |
| 7 | Answer keys leaked mid-window; late submissions graded | BUG-019, 004 | High (**fixed**) |
| 8 | Rate limiting causes campus-wide lockout | BUG-022 | High (**fixed**) |
| 9 | Unapproved drive data disclosed (close bypass, mock interview) | BUG-009, 016 | High / Medium (**fixed**) |
| 10 | PII over-exposure (leaderboard CGPA, default-public profiles) | BUG-015, 038 | Medium (**fixed**) |
| 11 | Resume content not verified | BUG-011 | Medium (**fixed**) |
| 12 | CSV formula injection | BUG-023 | Medium (**fixed**) |
| 13 | Internal error messages returned to clients | BUG-010 | Medium (**fixed**) |
| 14 | `javascript:` URLs stored (mitigated only by CSP) | BUG-024 | Medium (**fixed**) |
| 15 | Demo credentials published on the login page | BUG-029 | Medium (**fixed** in code; change seeded passwords before go-live) |
| 16 | JWT kept in `localStorage`, so any future XSS can read it | — | Advisory |

**Passed security checks:**
- SQL injection on login and search: parameterised, rejected.
- Stored XSS (names, ticket subjects and descriptions with `<img onerror>` and `<script>`): rendered as text.
- `alg:none` JWT: rejected.
- Unauthenticated access to all 213 routes: 401.
- Student access to staff routes and recruiter access to admin routes: 403.
- Cross-user access (IDOR) on applications, tickets, CareerBot conversations, mock interviews, coding submissions, projects and resumes: blocked.
- Path traversal in upload filenames: sanitised.
- Content checks on profile photos and company logos: present.
- Helmet headers present (CSP, nosniff, X-Frame-Options, HSTS, Referrer-Policy).
- CORS is same-origin only.
- CSRF: not applicable, because auth uses a Bearer header rather than cookies.
- Passwords are hashed with bcrypt (cost 10).

---

## 9. UI/UX issues
- BUG-006: request storm ending in "Request failed." after the session is lost.
- BUG-013: login errors vanish.
- BUG-018: admin drive detail crash.
- BUG-017: blank or giant names break the Accounts list.
- BUG-020: expired drives badged "Open".
- BUG-034: CareerBot button overlap.
- BUG-035: student wording on admin screens.
- BUG-037: officer sidebar shows modules without permission.
- *Code review:* modal confirm buttons have no double-click guard or error toast (help-desk "Submit ticket", drive "Submit for approval"), so a failed action can leave the dialog open silently.
- *Code review:* multer accepts 6 screenshots per request while the UI says "max 8", which gives a raw "Too many files" error.
- **Passed:** design is consistent across all four roles; icons and avatars align; logos render with an initials fallback; empty states are present on lists; dark mode has no contrast gaps (no near-black text on the dark background).

## 10. Responsive design results

| Viewport | Pages checked | Horizontal overflow | Notes |
|---|---:|---|---|
| 320 × 700 | 13 student | None | Mobile drawer opens and closes; tables turn into cards |
| 375 × 812 | 8 student | None | |
| 390 × 844 | 10 admin/officer | None | |
| 430 × 932 | 4 admin | None | |
| 768 × 1024 | 6 admin | None | Accounts page very slow (BUG-017) |
| 1024 × 768 | 4 admin | None | Slim icon sidebar |
| 1366 × 768 | 3 admin | None | Dark mode verified here |
| 1440 × 900 | 2 admin | None | |
| 1920 × 1080 | 4 admin | None | Content capped at 1520 px and centred |

No hidden buttons or broken navigation were found. The only mobile issue is BUG-034.

## 11. Performance results
- **API latency (local):** most endpoints answer in 3–35 ms. `/explorer/students` (150 KB) took 35 ms and `/admin/users` (122 KB, not paginated) took 8 ms.
- **Frontend:** the admin Accounts page took **~33 s** to render with one oversized record (BUG-017). The dashboard fires 14 parallel API calls on every visit. The 45-second unread-count poll keeps running in background tabs.
- **Assets:** no compression and no bundling (BUG-031). Images are small: logos 10–23 KB, photos ~54 KB.
- **Memory and timers:** no interval leaks were found (*code review*). The assessment and mock-interview timers count ticks rather than wall-clock time, so they may drift in background tabs (*code review*; the server enforces expiry anyway).

## 12. Database results

| Check | Real DB | Test copy after testing |
|---|---|---|
| `PRAGMA integrity_check` | ok | ok |
| `PRAGMA foreign_key_check` | 0 violations | 0 |
| Foreign keys enforced, WAL mode | Yes | Yes |
| Student users without a `students` row, recruiters without a company | 0 | 0 |
| Duplicate roll numbers or emails (emails are case-insensitive UNIQUE) | 0 | 0 |
| `placed=1` without a hired application | 0 | **1** (caused by BUG-008) |
| Open drives past their deadline | **7** | 8 (BUG-020) |
| Text stored in numeric columns | 0 | **1** (`offer_ctc='lots'`, BUG-032) |
| Data persists after logout and login | Yes | Yes |

Database issues:
- BUG-021: missing `ON DELETE` rules on author and actor foreign keys.
- No CHECK constraints on `applications.status`, `drives.status`, or the student percentage columns.
- `students.placed` is denormalised and can drift (BUG-008).
- *Code review:* missing indexes on `interviews(application_id)`, `drives(company_id)`, `companies(owner_id)`, `coding_submissions(question_id)` and `student_answers(question_id)`.
- *Code review:* editing a question deletes and recreates its options, which turns past students' selected answers into NULL.

---

## 13. Findings from code review not reproduced live
These were reported by the read-only code review. They are plausible but were **not executed**, so treat them as "to verify":
- **One-offer bypass:** the one-offer check compares company *names*, so a recruiter could rename their company to match the student's placed company (`applications.js:65`).
- **Unreviewed projects count:** the minimum-projects drive criterion counts `Pending Review` projects, so junk projects satisfy it.
- **Decompression bomb:** a crafted .docx sent to `/careerbot/resume-analyze` could exhaust memory (`inflateSync` without `maxOutputLength`).
- **Answer race:** two parallel mock-interview answers for the same question cause a 500 (UNIQUE race).
- **Screenshot edits skip review:** adding or removing screenshots on an approved project does not send it back for review.
- **Hidden test output:** stdout and stderr from test case 0 are always returned, even when case 0 is hidden.
- **Time zones:** assessment and career availability windows compare server-local time with UTC.
- **Orphan uploads:** help-desk reply attachments are written to disk before the access check runs.

## 14. Recommendations
1. **Before any deployment (P0):**
   - ~~Fix BUG-001, 002 and 003.~~ Done, 18 December 2026.
   - Run the portal inside a container if the coding module is exposed publicly (see the BUG-002 fix notes).
   - Rotate the JWT secret, force password resets for the seeded accounts, and remove the demo panel.
2. **Integrity of placement data (P1):**
   - Make academic fields officer-verified.
   - Add application state transitions.
   - Fix assessment timing and the answer-key exposure.
   - Make officer permissions deny by default.
   - Fix the drive approval bypass.
3. **Input validation layer:** add one schema library (zod or joi) and validate every request body, query and parameter. This resolves about 12 of the bugs above.
4. **Session hardening:** token versioning, shorter-lived tokens, and the 401-loop fix. Consider httpOnly cookies with CSRF tokens instead of `localStorage`.
5. **Operational:**
   - A process manager with auto-restart, structured logging, an `unhandledRejection` handler, and generic 5xx messages.
   - Rate limits keyed by user, aware of the campus NAT.
   - Scheduled closing of expired drives.
6. **Privacy:** private-by-default visibility, a minimal leaderboard payload, and a data-retention policy for resumes and help-desk attachments.
7. **Performance:** compression, bundling with cache headers, pagination for admin lists, and pausing polling in background tabs.
8. **Test coverage:**
   - Keep `qa/api.security.test.js` in CI: all 24 tests should pass after the fixes.
   - Add Playwright end-to-end flows (login, apply, approve, assess) once Playwright is installed. It was not installed, and I did not add dependencies.
   - Re-test in Firefox and Edge.

---

## Appendix A: How to re-run the automated suite (PowerShell)
```powershell
node qa/make-test-copy.js
```
```powershell
$env:PORT=4100; $env:DB_PATH="qa/.tmp/placement.db"; $env:UPLOAD_DIR="$PWD\qa\.tmp\uploads"; node server/index.js
```
Then, in a second terminal:
```powershell
$env:QA_BASE_URL="http://localhost:4100"; $env:QA_DB_PATH="qa/.tmp/placement.db"; node --test qa/api.security.test.js
```
- Add `$env:QA_DESTRUCTIVE="1"` to include the BUG-003 crash test.
- The suite refuses to run against port 4000 by default, to protect real data.
- Re-run `make-test-copy.js` to reset the copy.

## Appendix B: Test accounts used
The seeded demo accounts from the README (password `meskc@2026`): `placement@meskc.ac.in`, `officer@meskc.ac.in` (admin), `cao@meskc.ac.in` (officer), `hr@prodevinfo.com`, `careers@gtec.in` (recruiters), and `student1`–`student3@meskc.ac.in`.

Test records (`qa_*@test.local` users, "QA …" drives and tickets) exist **only** in the throwaway copies, never in `data/placement.db`.

---

## Appendix C: Fix log

| Date | Bugs | Files changed | Re-test |
|---|---|---|---|
| 18 December 2026 | BUG-001, BUG-002, BUG-003 (critical) | `server/config.js`, `server/index.js`, `server/routes/coding.js`, `server/utils/codeRunner.js`, new `server/utils/asyncErrors.js`, new `server/utils/sandbox/js_runner.js`, `js_prelude.js`, `py_runner.py`, `.env.example`, `README.md`, `.gitignore` | Suite: 11 passed, 13 failed (each remaining failure is an open bug). Runner checks: 36/36. End-to-end coding checks on the test copy: all as expected |
| 18 December 2026 | BUG-004, 005, 006, 007, 008, 009, 012, 017, 018, 019, 022 (high) | `server/db.js` (new columns `users.token_version`, `students.academic_verified*`, new table `revoked_tokens`), `server/index.js`, `server/middleware/auth.js`, `server/utils/activity.js`, new `server/utils/validate.js`, routes `auth`, `admin`, `students`, `explorer`, `applications`, `drives`, `assessments`, `misc`, `helpdesk`, `projects`; `public/js/api.js`, `store.js`, `app.js`, `views/student.js`, `views/recruiter_explorer.js`, `views/assessment_student.js`; `.env.example` | Suite: 19 passed, 5 failed (all open Medium bugs). Targeted API and browser checks: 56/56 |
| 18 December 2026 | BUG-010, 011, 013, 014, 015, 016, 020, 021, 023, 024, 025, 026, 029, 036, 038 (medium) | `server/index.js`, `server/db.js`, `server/middleware/upload.js`, new `server/utils/fileType.js`, `csvCell.js`, `driveLifecycle.js`, `server/utils/validate.js`, routes `auth`, `admin`, `drives`, `coding`, `mockInterviews`, `misc`, `students`, `explorer`, `helpdesk`; `public/js/app.js`, `views/auth.js`, `account.js`, `admin.js`, `recruiter.js`, `student.js`, `coding_student.js`, `cms_coding_projects.js`; `.env.example` | Suite: **24 passed, 0 failed** (including the BUG-003 crash test). Targeted API checks: 72/72. Browser checks of the changed screens: all as expected |
| 18 December 2026 | BUG-027, 028, 030, 031, 032, 033, 034, 035, 037, 039 (low) | `server/config.js`, `server/index.js`, new `server/utils/staticCompression.js`, `server/utils/validate.js`, routes `auth`, `admin`, `applications`, `misc`; `public/js/app.js`, `router.js`, `components/careerbot.js`, `views/account.js`, `admin.js`, `auth.js`, `student.js`, `recruiter.js`, `projects_student.js`; `public/css/styles.css`; `qa/api.security.test.js` (its sample password now meets the new rules) | Suite: **24 passed, 0 failed**. Targeted API checks: 36/36. Browser: 44 pages across three roles, plus the officer sidebar, back links, malformed address and phone layout |

Behaviour changes to know about:
- Everyone must sign in again once (new signing key).
- Python runs need 3.8 or later. C, C++ and Java need `CODE_RUNNER_ALLOW_UNSANDBOXED=1`.
- Recruiters can no longer run code. Students, officers and admins have 20 runs a minute, one at a time.
- Student JavaScript no longer has `Buffer` or Node modules other than `fs` (stdin) and `readline`, which matches what the problems need.

Behaviour changes from the high-priority fixes:
- Officers lose access to any module not explicitly granted to them. Admins can grant modules in Officer management.
- Changing a password signs out every other device. Sign out ends only the current device's session. Suspension ends all sessions.
- Recruiters cannot move applications backwards, reopen final ones, close drives that are not open, or edit closed drives.
- Students see the assessment answer review only after their last attempt or after the assessment closes.
- Placement-cell staff can verify a student's academic record, after which the student can no longer change it.
- On first start, the server adds the new columns and table to the existing database automatically. No existing data is changed.

Behaviour changes from the medium-priority fixes:
- **Drives past their deadline are closed automatically**, at start-up and every 5 minutes. On the real database this closes the 7 open drives whose deadlines have passed.
- New students are private until they opt in and the placement cell approves them. Existing students keep their settings.
- Uploads whose content does not match their file type are refused.
- Suspending another admin needs your own password.
- Login pages show demo shortcuts only outside production.
- Server errors return a generic message; details are in the server log.
- The coding leaderboard no longer sends CGPA, batch or (to students) roll numbers.

Behaviour changes from the low-priority fixes:
- New passwords need 8–72 characters with a letter and a number, and cannot be a common password. Existing passwords keep working.
- Interviews cannot be scheduled more than a day in the past.
- Officers see only the modules they are granted in the sidebar.
- Static files are compressed, and role screens download on first use.
