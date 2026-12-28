'use strict';
/**
 * Tables of the Career Development & Events Center. Called once by db.js.
 *
 * People are never copied here: students, recruiters, officers and companies
 * stay in their own tables and are referred to by id. Times are campus wall
 * time, 'YYYY-MM-DDTHH:MM', as for interview slots.
 *
 * Rows that must outlive an account (events, approvals, certificates, audit
 * entries) use ON DELETE SET NULL, so deleting an account still works.
 */
const CATEGORIES = [
  ['seminars', 'Events & Seminars', 'seminar', 'megaphone', 'Campus talks, seminars and placement briefings.'],
  ['workshops', 'Workshops & Training', 'workshop', 'settings', 'Hands-on sessions and technical training programmes.'],
  ['webinars', 'Webinars & Guest Lectures', 'webinar', 'video', 'Online sessions and lectures by invited experts.'],
  ['internships', 'Internship Programs', 'internship', 'briefcase', 'Internship drives, orientation and awareness sessions.'],
  ['visits', 'Industrial Visits', 'visit', 'building', 'Guided visits to companies and industrial sites.'],
  ['competitions', 'Hackathons & Competitions', 'competition', 'trophy', 'Hackathons, contests and technical competitions.'],
  ['career-programs', 'Career Development Programs', 'career', 'trend', 'Placement preparation and career guidance programmes.'],
  ['industry', 'Industry Interaction', 'industry', 'handshake', 'Conversations and networking with industry partners.']
];
// Ordinary sections: an admin can rename, hide or delete them.
const MORE = [
  ['alumni', 'Alumni Talks & Mentoring', 'seminar', 'users', 'Former students share their careers and guide current students.'],
  ['job-fairs', 'Job Fairs & Career Expos', 'industry', 'layers', 'Job fairs, recruitment expos and open days with several employers.'],
  ['startups', 'Entrepreneurship & Startups', 'career', 'star', 'Sessions on starting a business, startup ideas and founder stories.'],
  ['higher-studies', 'Higher Studies & Exams', 'career', 'award', 'Guidance on postgraduate study, entrance exams and scholarships.'],
  ['conferences', 'Conferences & Research', 'seminar', 'globe', 'Conferences, paper presentations and research talks.']
];

module.exports = function createEventTables(db) {
  const isNew = !db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'event_categories'").get();

  db.exec(`
  CREATE TABLE IF NOT EXISTS event_categories (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    slug        TEXT NOT NULL UNIQUE,
    name        TEXT NOT NULL UNIQUE COLLATE NOCASE,
    track       TEXT NOT NULL CHECK (track IN ('seminar','workshop','webinar','internship','visit','competition','career','industry')),
    icon        TEXT NOT NULL DEFAULT 'calendar',
    description TEXT NOT NULL DEFAULT '',
    is_builtin  INTEGER NOT NULL DEFAULT 0,
    is_active   INTEGER NOT NULL DEFAULT 1,
    sort_order  INTEGER NOT NULL DEFAULT 0,
    created_by  INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at  TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS events (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    category_id         INTEGER NOT NULL REFERENCES event_categories(id) ON DELETE RESTRICT,
    title               TEXT NOT NULL,
    summary             TEXT NOT NULL DEFAULT '',
    description         TEXT NOT NULL DEFAULT '',
    mode                TEXT NOT NULL DEFAULT 'campus' CHECK (mode IN ('campus','online','hybrid')),
    venue               TEXT NOT NULL DEFAULT '',
    meeting_url         TEXT NOT NULL DEFAULT '',
    -- The first session's start and the last one's end, kept in step with event_sessions.
    starts_at           TEXT NOT NULL,
    ends_at             TEXT NOT NULL,
    reg_deadline        TEXT NOT NULL,
    capacity            INTEGER NOT NULL DEFAULT 0 CHECK (capacity >= 0),
    waitlist_enabled    INTEGER NOT NULL DEFAULT 1,
    waitlist_limit      INTEGER NOT NULL DEFAULT 0 CHECK (waitlist_limit >= 0),
    allowed_departments TEXT NOT NULL DEFAULT '',
    allowed_batches     TEXT NOT NULL DEFAULT '',
    min_cgpa            REAL NOT NULL DEFAULT 0,
    eligibility_note    TEXT NOT NULL DEFAULT '',
    target_roles        TEXT NOT NULL DEFAULT '',
    registration_mode   TEXT NOT NULL DEFAULT 'portal' CHECK (registration_mode IN ('portal','external')),
    min_attendance_pct  INTEGER NOT NULL DEFAULT 75 CHECK (min_attendance_pct BETWEEN 1 AND 100),
    certificate_enabled INTEGER NOT NULL DEFAULT 1,
    signatory_name      TEXT NOT NULL DEFAULT '',
    signatory_title     TEXT NOT NULL DEFAULT '',
    banner_file         TEXT,
    company_id          INTEGER REFERENCES companies(id) ON DELETE SET NULL,
    is_external         INTEGER NOT NULL DEFAULT 0,
    status              TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','pending','changes_requested','rejected','approved','published','cancelled','completed')),
    review_note         TEXT NOT NULL DEFAULT '',
    created_by          INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_role        TEXT NOT NULL,
    published_at        TEXT,
    completed_at        TEXT,
    created_at          TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at          TEXT NOT NULL DEFAULT (datetime('now')),
    CHECK (ends_at > starts_at)
  );

  CREATE TABLE IF NOT EXISTS event_sessions (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id   INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    title      TEXT NOT NULL,
    starts_at  TEXT NOT NULL,
    ends_at    TEXT NOT NULL,
    venue      TEXT NOT NULL DEFAULT '',
    -- Signs this session's check-in codes. Never sent to a browser.
    qr_secret  TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    CHECK (ends_at > starts_at)
  );

  CREATE TABLE IF NOT EXISTS event_speakers (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id     INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    user_id      INTEGER REFERENCES users(id) ON DELETE SET NULL,
    name         TEXT NOT NULL,
    title        TEXT NOT NULL DEFAULT '',
    organisation TEXT NOT NULL DEFAULT '',
    bio          TEXT NOT NULL DEFAULT '',
    status       TEXT NOT NULL DEFAULT 'invited' CHECK (status IN ('invited','confirmed','declined')),
    invited_by   INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at   TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (event_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS event_coordinators (
    event_id    INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    assigned_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at  TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (event_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS event_skills (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id  INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    skill     TEXT NOT NULL,
    canonical TEXT NOT NULL,
    UNIQUE (event_id, canonical)
  );

  CREATE TABLE IF NOT EXISTS event_registrations (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id      INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    student_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status        TEXT NOT NULL CHECK (status IN ('registered','waitlisted','cancelled','removed')),
    -- The student agreed that the hosting company may see their name, department and batch.
    share_profile INTEGER NOT NULL DEFAULT 0,
    queued_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%d %H:%M:%f','now')),
    promoted_at   TEXT,
    cancelled_at  TEXT,
    -- Set while the student's attendance meets the event's requirement.
    completed_at  TEXT,
    created_at    TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at    TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (event_id, student_id)
  );

  CREATE TABLE IF NOT EXISTS event_attendance (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id      INTEGER NOT NULL REFERENCES event_sessions(id) ON DELETE CASCADE,
    registration_id INTEGER NOT NULL REFERENCES event_registrations(id) ON DELETE CASCADE,
    status          TEXT NOT NULL CHECK (status IN ('present','absent')),
    method          TEXT NOT NULL CHECK (method IN ('qr','code','manual')),
    checked_in_at   TEXT,
    marked_by       INTEGER REFERENCES users(id) ON DELETE SET NULL,
    updated_at      TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (session_id, registration_id)
  );

  -- Every change to attendance. No foreign keys: entries outlive what they describe.
  CREATE TABLE IF NOT EXISTS event_attendance_log (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id    INTEGER NOT NULL,
    session_id  INTEGER NOT NULL,
    student_id  INTEGER NOT NULL,
    actor_id    INTEGER,
    actor_role  TEXT NOT NULL,
    method      TEXT NOT NULL,
    from_status TEXT,
    to_status   TEXT NOT NULL,
    reason      TEXT NOT NULL DEFAULT '',
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS event_feedback (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id     INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    student_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    rating       INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    content      INTEGER CHECK (content BETWEEN 1 AND 5),
    speaker      INTEGER CHECK (speaker BETWEEN 1 AND 5),
    organisation INTEGER CHECK (organisation BETWEEN 1 AND 5),
    recommend    INTEGER CHECK (recommend IN (0, 1)),
    comment      TEXT NOT NULL DEFAULT '',
    created_at   TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at   TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (event_id, student_id)
  );

  CREATE TABLE IF NOT EXISTS event_resources (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id      INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    title         TEXT NOT NULL,
    kind          TEXT NOT NULL CHECK (kind IN ('file','link')),
    url           TEXT NOT NULL DEFAULT '',
    file_name     TEXT,
    original_name TEXT,
    file_size     INTEGER,
    audience      TEXT NOT NULL DEFAULT 'registered' CHECK (audience IN ('everyone','registered','attended')),
    uploaded_by   INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at    TEXT NOT NULL DEFAULT (datetime('now'))
  );

  -- What was issued, exactly as printed. The PDF is drawn from this row each time.
  CREATE TABLE IF NOT EXISTS event_certificates (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    certificate_code  TEXT NOT NULL UNIQUE,
    event_id          INTEGER REFERENCES events(id) ON DELETE SET NULL,
    student_id        INTEGER REFERENCES users(id) ON DELETE SET NULL,
    student_name      TEXT NOT NULL,
    student_roll_no   TEXT,
    event_title       TEXT NOT NULL,
    category_name     TEXT NOT NULL,
    starts_on         TEXT NOT NULL,
    ends_on           TEXT NOT NULL,
    hours             REAL NOT NULL DEFAULT 0,
    host_name         TEXT NOT NULL DEFAULT '',
    signatory_name    TEXT NOT NULL,
    signatory_title   TEXT NOT NULL,
    issue_date        TEXT NOT NULL,
    issued_by         INTEGER REFERENCES users(id) ON DELETE SET NULL,
    issued_by_name    TEXT NOT NULL,
    status            TEXT NOT NULL DEFAULT 'issued' CHECK (status IN ('issued','revoked')),
    revoked_at        TEXT,
    revoked_by        INTEGER REFERENCES users(id) ON DELETE SET NULL,
    revoke_reason     TEXT NOT NULL DEFAULT '',
    created_at        TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS certificate_verifications (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    certificate_id INTEGER NOT NULL REFERENCES event_certificates(id) ON DELETE CASCADE,
    result         TEXT NOT NULL CHECK (result IN ('valid','revoked')),
    source         TEXT NOT NULL CHECK (source IN ('public','staff')),
    checked_by     INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at     TEXT NOT NULL DEFAULT (datetime('now'))
  );

  -- Messages sent to an event's participants. Each person's copy is in notifications.
  CREATE TABLE IF NOT EXISTS event_notifications (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id   INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    kind       TEXT NOT NULL,
    title      TEXT NOT NULL,
    body       TEXT NOT NULL DEFAULT '',
    recipients INTEGER NOT NULL DEFAULT 0,
    sent_by    INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  -- Every step of the approval workflow.
  CREATE TABLE IF NOT EXISTS event_approvals (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id    INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    action      TEXT NOT NULL,
    from_status TEXT,
    to_status   TEXT NOT NULL,
    actor_id    INTEGER REFERENCES users(id) ON DELETE SET NULL,
    actor_role  TEXT NOT NULL,
    note        TEXT NOT NULL DEFAULT '',
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
  );

  -- What makes an event external: who runs it, where, and how the review went.
  CREATE TABLE IF NOT EXISTS external_event_submissions (
    event_id         INTEGER PRIMARY KEY REFERENCES events(id) ON DELETE CASCADE,
    external_type    TEXT NOT NULL CHECK (external_type IN ('technical_event','webinar','hackathon','conference','internship_awareness')),
    organiser        TEXT NOT NULL,
    source_url       TEXT NOT NULL,
    registration_url TEXT NOT NULL DEFAULT '',
    submitted_by     INTEGER REFERENCES users(id) ON DELETE SET NULL,
    reviewed_by      INTEGER REFERENCES users(id) ON DELETE SET NULL,
    reviewed_at      TEXT,
    created_at       TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_ev_status       ON events(status, starts_at);
  CREATE INDEX IF NOT EXISTS idx_ev_category     ON events(category_id, status);
  CREATE INDEX IF NOT EXISTS idx_ev_creator      ON events(created_by);
  CREATE INDEX IF NOT EXISTS idx_ev_company      ON events(company_id);
  CREATE INDEX IF NOT EXISTS idx_ev_sessions     ON event_sessions(event_id, starts_at);
  CREATE INDEX IF NOT EXISTS idx_ev_speakers     ON event_speakers(user_id, status);
  CREATE INDEX IF NOT EXISTS idx_ev_coord_user   ON event_coordinators(user_id);
  CREATE INDEX IF NOT EXISTS idx_ev_skills       ON event_skills(canonical);
  CREATE INDEX IF NOT EXISTS idx_ev_reg_queue    ON event_registrations(event_id, status, queued_at);
  CREATE INDEX IF NOT EXISTS idx_ev_reg_student  ON event_registrations(student_id, status);
  CREATE INDEX IF NOT EXISTS idx_ev_att_reg      ON event_attendance(registration_id, status);
  CREATE INDEX IF NOT EXISTS idx_ev_att_log      ON event_attendance_log(event_id, id);
  CREATE INDEX IF NOT EXISTS idx_ev_resources    ON event_resources(event_id);
  CREATE UNIQUE INDEX IF NOT EXISTS uq_ev_cert   ON event_certificates(event_id, student_id) WHERE status = 'issued';
  CREATE INDEX IF NOT EXISTS idx_ev_cert_student ON event_certificates(student_id, status);
  CREATE INDEX IF NOT EXISTS idx_ev_verif        ON certificate_verifications(certificate_id);
  CREATE INDEX IF NOT EXISTS idx_ev_approvals    ON event_approvals(event_id, id);
  CREATE INDEX IF NOT EXISTS idx_ev_notes        ON event_notifications(event_id, id);
  `);

  // The module's sections, added only when the table is first made, so an
  // admin's renames and hidden sections are never undone.
  if (isNew) {
    const add = db.prepare('INSERT INTO event_categories (slug, name, track, icon, description, is_builtin, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)');
    db.transaction(() => [...CATEGORIES, ...MORE].forEach(([slug, name, track, icon, description], i) => add.run(slug, name, track, icon, description, i < CATEGORIES.length ? 1 : 0, i + 1)))();
  }
};
module.exports.MORE = MORE;
