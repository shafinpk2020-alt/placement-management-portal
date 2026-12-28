'use strict';
const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');
const { DB_PATH } = require('./config');

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

/**
 * Safely migrate the existing `users` table if its CHECK constraint does not
 * yet permit the `officer` role. Preserves all existing rows and IDs.
 */
function migrateUsersRoleConstraint() {
  const tbl = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'").get();
  if (!tbl || tbl.sql.includes("'officer'")) return;

  db.pragma('foreign_keys = OFF');
  try {
    db.transaction(() => {
      db.exec(`
        CREATE TABLE users_new (
          id            INTEGER PRIMARY KEY AUTOINCREMENT,
          email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
          password_hash TEXT NOT NULL,
          role          TEXT NOT NULL CHECK (role IN ('student','recruiter','admin','officer')),
          name          TEXT NOT NULL,
          phone         TEXT,
          status        TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','pending','suspended')),
          created_at    TEXT NOT NULL DEFAULT (datetime('now'))
        );
        INSERT INTO users_new (id, email, password_hash, role, name, phone, status, created_at)
        SELECT id, email, password_hash, role, name, phone, status, created_at FROM users;
        DROP TABLE users;
        ALTER TABLE users_new RENAME TO users;
      `);
    })();
  } finally {
    db.pragma('foreign_keys = ON');
  }
  const fkErrors = db.pragma('foreign_key_check');
  if (fkErrors.length > 0) {
    throw new Error('Foreign key check failed after users migration: ' + JSON.stringify(fkErrors));
  }
}

/** Add a column to an existing table if it does not already exist. */
function ensureColumn(table, column, definition) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!cols.some(c => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('student','recruiter','admin','officer')),
  name          TEXT NOT NULL,
  phone         TEXT,
  status        TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','pending','suspended')),
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS students (
  user_id           INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  roll_no           TEXT UNIQUE,
  department        TEXT,
  programme         TEXT,
  batch_year        INTEGER,
  gender            TEXT,
  dob               TEXT,
  cgpa              REAL DEFAULT 0,
  tenth_pct         REAL DEFAULT 0,
  twelfth_pct       REAL DEFAULT 0,
  backlogs_active   INTEGER DEFAULT 0,
  backlogs_history  INTEGER DEFAULT 0,
  skills            TEXT DEFAULT '',
  about             TEXT DEFAULT '',
  github            TEXT DEFAULT '',
  linkedin          TEXT DEFAULT '',
  resume_path       TEXT,
  resume_name       TEXT,
  placed            INTEGER NOT NULL DEFAULT 0,
  placed_company    TEXT,
  placed_package    REAL,
  updated_at        TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS companies (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name          TEXT NOT NULL,
  website       TEXT,
  industry      TEXT,
  hq            TEXT,
  about         TEXT,
  contact_person TEXT,
  verified      INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS drives (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id         INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  created_by         INTEGER NOT NULL REFERENCES users(id),
  title              TEXT NOT NULL,
  role_type          TEXT NOT NULL DEFAULT 'fulltime',
  description        TEXT,
  responsibilities   TEXT,
  location           TEXT,
  ctc_min            REAL DEFAULT 0,
  ctc_max            REAL DEFAULT 0,
  stipend            REAL DEFAULT 0,
  bond_months        INTEGER DEFAULT 0,
  openings           INTEGER DEFAULT 1,
  min_cgpa           REAL DEFAULT 0,
  max_backlogs       INTEGER DEFAULT 99,
  min_tenth          REAL DEFAULT 0,
  min_twelfth        REAL DEFAULT 0,
  allowed_departments TEXT DEFAULT '',
  allowed_batches    TEXT DEFAULT '',
  rounds             TEXT DEFAULT 'Aptitude Test,Technical Interview,HR Interview',
  apply_deadline     TEXT,
  drive_date         TEXT,
  status             TEXT NOT NULL DEFAULT 'pending',
  reject_reason      TEXT,
  created_at         TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at         TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS applications (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  drive_id      INTEGER NOT NULL REFERENCES drives(id) ON DELETE CASCADE,
  student_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status        TEXT NOT NULL DEFAULT 'applied',
  current_round TEXT,
  cover_note    TEXT,
  offer_ctc     REAL,
  applied_at    TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (drive_id, student_id)
);

CREATE TABLE IF NOT EXISTS application_events (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  application_id INTEGER NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  actor_id       INTEGER REFERENCES users(id),
  from_status    TEXT,
  to_status      TEXT,
  note           TEXT,
  created_at     TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS interviews (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  application_id INTEGER NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  round_name     TEXT NOT NULL,
  scheduled_at   TEXT,
  mode           TEXT DEFAULT 'campus',
  venue          TEXT,
  note           TEXT,
  created_at     TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS notifications (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title      TEXT NOT NULL,
  body       TEXT,
  link       TEXT,
  is_read    INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS announcements (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  author_id  INTEGER REFERENCES users(id),
  title      TEXT NOT NULL,
  body       TEXT,
  pinned     INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

/* ==========================================================================
   Career & Assessment Officer tables
   ========================================================================== */
CREATE TABLE IF NOT EXISTS officers (
  user_id       INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  employee_id   TEXT UNIQUE,
  designation   TEXT NOT NULL DEFAULT 'Career & Assessment Officer',
  department    TEXT NOT NULL DEFAULT 'Training & Placement Cell',
  bio           TEXT DEFAULT '',
  is_active     INTEGER NOT NULL DEFAULT 1,
  last_login_at TEXT,
  created_by    INTEGER REFERENCES users(id) ON DELETE SET NULL,
  updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS officer_permissions (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  officer_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  permission_key TEXT NOT NULL,
  granted        INTEGER NOT NULL DEFAULT 1,
  granted_by     INTEGER REFERENCES users(id) ON DELETE SET NULL,
  updated_at     TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (officer_id, permission_key)
);

CREATE TABLE IF NOT EXISTS officer_activity_logs (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_id    INTEGER REFERENCES users(id) ON DELETE SET NULL,
  actor_role  TEXT NOT NULL,
  action      TEXT NOT NULL,
  entity_type TEXT,
  entity_id   INTEGER,
  summary     TEXT NOT NULL,
  metadata    TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

/* ==========================================================================
   Career Guidance Module tables
   ========================================================================== */
CREATE TABLE IF NOT EXISTS career_resources (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  title           TEXT NOT NULL,
  summary         TEXT,
  content         TEXT,
  content_type    TEXT NOT NULL CHECK (content_type IN (
    'article','instructions','interview_guide','technical',
    'communication','aptitude','gd_tips','job_application','professional_dev','announcement'
  )),
  category        TEXT NOT NULL DEFAULT 'General',
  skill_level     TEXT NOT NULL DEFAULT 'Beginner' CHECK (skill_level IN ('Beginner','Intermediate','Advanced')),
  resource_format TEXT NOT NULL DEFAULT 'Article' CHECK (resource_format IN ('Article','Video','YouTube','PDF','Course','Website')),
  external_url    TEXT,
  file_path       TEXT,
  file_name       TEXT,
  file_size       INTEGER,
  is_recommended  INTEGER NOT NULL DEFAULT 0,
  status          TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','scheduled')),
  is_visible      INTEGER NOT NULL DEFAULT 1,
  publish_at      TEXT,
  views_count     INTEGER NOT NULL DEFAULT 0,
  created_by      INTEGER REFERENCES users(id) ON DELETE SET NULL,
  updated_by      INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS learning_links (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  title          TEXT NOT NULL,
  description    TEXT,
  category       TEXT NOT NULL,
  url            TEXT NOT NULL,
  thumbnail_url  TEXT,
  icon           TEXT DEFAULT '🔗',
  skill_level    TEXT NOT NULL DEFAULT 'Beginner' CHECK (skill_level IN ('Beginner','Intermediate','Advanced')),
  resource_type  TEXT NOT NULL DEFAULT 'Website' CHECK (resource_type IN ('Video','Website','PDF','Course','Article')),
  publish_date   TEXT,
  status         TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published','scheduled')),
  is_visible     INTEGER NOT NULL DEFAULT 1,
  is_recommended INTEGER NOT NULL DEFAULT 0,
  clicks_count   INTEGER NOT NULL DEFAULT 0,
  created_by     INTEGER REFERENCES users(id) ON DELETE SET NULL,
  updated_by     INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at     TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at     TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS interview_guides (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  title         TEXT NOT NULL,
  guide_type    TEXT NOT NULL CHECK (guide_type IN ('hr','technical','faq','tips','mock_guide','common_mistakes')),
  category      TEXT NOT NULL DEFAULT 'General',
  question      TEXT,
  sample_answer TEXT,
  content       TEXT,
  difficulty    TEXT NOT NULL DEFAULT 'Intermediate' CHECK (difficulty IN ('Beginner','Intermediate','Advanced')),
  status        TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published','scheduled')),
  is_visible    INTEGER NOT NULL DEFAULT 1,
  publish_at    TEXT,
  created_by    INTEGER REFERENCES users(id) ON DELETE SET NULL,
  updated_by    INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS career_roadmaps (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  title           TEXT NOT NULL,
  slug            TEXT UNIQUE,
  role_track      TEXT NOT NULL,
  summary         TEXT,
  difficulty      TEXT NOT NULL DEFAULT 'Beginner' CHECK (difficulty IN ('Beginner','Intermediate','Advanced')),
  estimated_weeks INTEGER NOT NULL DEFAULT 12,
  steps_json      TEXT NOT NULL DEFAULT '[]',
  status          TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published','scheduled')),
  is_visible      INTEGER NOT NULL DEFAULT 1,
  publish_at      TEXT,
  created_by      INTEGER REFERENCES users(id) ON DELETE SET NULL,
  updated_by      INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

/* What a student saved, finished and wrote. item_id is an interview guide or a
   career resource, by kind; the row goes when that item is deleted. */
CREATE TABLE IF NOT EXISTS career_progress (
  student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind       TEXT NOT NULL CHECK (kind IN ('guide','resource')),
  item_id    INTEGER NOT NULL,
  saved      INTEGER NOT NULL DEFAULT 0,
  status     TEXT NOT NULL DEFAULT '' CHECK (status IN ('','learning','done')),
  note       TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (student_id, kind, item_id)
);

CREATE TABLE IF NOT EXISTS resume_records (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id          INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  template            TEXT NOT NULL DEFAULT 'classic' CHECK (template IN ('classic','modern','executive')),
  full_name           TEXT,
  email               TEXT,
  phone               TEXT,
  location            TEXT,
  headline            TEXT,
  summary             TEXT,
  linkedin            TEXT,
  github              TEXT,
  portfolio           TEXT,
  education_json      TEXT NOT NULL DEFAULT '[]',
  technical_skills    TEXT DEFAULT '',
  soft_skills         TEXT DEFAULT '',
  projects_json       TEXT NOT NULL DEFAULT '[]',
  experience_json     TEXT NOT NULL DEFAULT '[]',
  certifications_json TEXT NOT NULL DEFAULT '[]',
  achievements_json   TEXT NOT NULL DEFAULT '[]',
  languages           TEXT DEFAULT '',
  updated_at          TEXT NOT NULL DEFAULT (datetime('now'))
);

/* ==========================================================================
   Online Assessment Module tables
   ========================================================================== */
CREATE TABLE IF NOT EXISTS assessment_categories (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT NOT NULL UNIQUE COLLATE NOCASE,
  slug        TEXT UNIQUE,
  description TEXT,
  icon        TEXT DEFAULT '📝',
  is_active   INTEGER NOT NULL DEFAULT 1,
  created_by  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS assessments (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  category_id         INTEGER NOT NULL REFERENCES assessment_categories(id) ON DELETE RESTRICT,
  title               TEXT NOT NULL,
  description         TEXT,
  instructions        TEXT,
  duration_minutes    INTEGER NOT NULL DEFAULT 30 CHECK (duration_minutes > 0),
  total_marks         REAL NOT NULL DEFAULT 0,
  passing_marks       REAL NOT NULL DEFAULT 0,
  negative_marking    REAL NOT NULL DEFAULT 0 CHECK (negative_marking >= 0),
  randomize_questions INTEGER NOT NULL DEFAULT 0,
  randomize_options   INTEGER NOT NULL DEFAULT 0,
  show_answers_after  INTEGER NOT NULL DEFAULT 1,
  max_attempts        INTEGER NOT NULL DEFAULT 1 CHECK (max_attempts > 0),
  start_at            TEXT,
  end_at              TEXT,
  status              TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','closed')),
  is_available        INTEGER NOT NULL DEFAULT 1,
  created_by          INTEGER REFERENCES users(id) ON DELETE SET NULL,
  updated_by          INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at          TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at          TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS questions (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  category_id   INTEGER NOT NULL REFERENCES assessment_categories(id) ON DELETE RESTRICT,
  subject       TEXT NOT NULL DEFAULT 'General',
  difficulty    TEXT NOT NULL DEFAULT 'Medium' CHECK (difficulty IN ('Easy','Medium','Hard')),
  question_text TEXT NOT NULL,
  marks         REAL NOT NULL DEFAULT 1 CHECK (marks > 0),
  explanation   TEXT,
  is_active     INTEGER NOT NULL DEFAULT 1,
  created_by    INTEGER REFERENCES users(id) ON DELETE SET NULL,
  updated_by    INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS question_options (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  question_id INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  option_text TEXT NOT NULL,
  is_correct  INTEGER NOT NULL DEFAULT 0,
  sort_order  INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS assessment_questions (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  assessment_id INTEGER NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
  question_id   INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  marks         REAL,
  sort_order    INTEGER NOT NULL DEFAULT 0,
  UNIQUE (assessment_id, question_id)
);

CREATE TABLE IF NOT EXISTS assessment_attempts (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  assessment_id       INTEGER NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
  student_id          INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  attempt_number      INTEGER NOT NULL DEFAULT 1,
  question_order_json TEXT NOT NULL DEFAULT '[]',
  option_order_json   TEXT NOT NULL DEFAULT '{}',
  marked_review_json  TEXT NOT NULL DEFAULT '[]',
  status              TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress','submitted','timed_out')),
  started_at          TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at          TEXT NOT NULL,
  submitted_at        TEXT
);

CREATE TABLE IF NOT EXISTS student_answers (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  attempt_id         INTEGER NOT NULL REFERENCES assessment_attempts(id) ON DELETE CASCADE,
  question_id        INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  selected_option_id INTEGER REFERENCES question_options(id) ON DELETE SET NULL,
  is_marked_review   INTEGER NOT NULL DEFAULT 0,
  is_correct         INTEGER,
  marks_awarded      REAL NOT NULL DEFAULT 0,
  answered_at        TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (attempt_id, question_id)
);

CREATE TABLE IF NOT EXISTS assessment_results (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  attempt_id         INTEGER NOT NULL UNIQUE REFERENCES assessment_attempts(id) ON DELETE CASCADE,
  assessment_id      INTEGER NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
  student_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  total_questions    INTEGER NOT NULL,
  answered_count     INTEGER NOT NULL DEFAULT 0,
  correct_count      INTEGER NOT NULL DEFAULT 0,
  wrong_count        INTEGER NOT NULL DEFAULT 0,
  unanswered_count   INTEGER NOT NULL DEFAULT 0,
  total_marks        REAL NOT NULL,
  obtained_marks     REAL NOT NULL,
  negative_deducted  REAL NOT NULL DEFAULT 0,
  percentage         REAL NOT NULL,
  passed             INTEGER NOT NULL DEFAULT 0,
  time_taken_seconds INTEGER NOT NULL DEFAULT 0,
  evaluated_at       TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_drives_status        ON drives(status);
CREATE INDEX IF NOT EXISTS idx_apps_student         ON applications(student_id);
CREATE INDEX IF NOT EXISTS idx_apps_drive           ON applications(drive_id);
CREATE INDEX IF NOT EXISTS idx_notif_user           ON notifications(user_id, is_read);
CREATE INDEX IF NOT EXISTS idx_events_app           ON application_events(application_id);

CREATE INDEX IF NOT EXISTS idx_officer_logs_actor   ON officer_activity_logs(actor_id, created_at);
CREATE INDEX IF NOT EXISTS idx_resources_status     ON career_resources(status, is_visible, content_type);
CREATE INDEX IF NOT EXISTS idx_links_status         ON learning_links(status, is_visible, category);
CREATE INDEX IF NOT EXISTS idx_guides_status        ON interview_guides(status, is_visible, guide_type);
CREATE INDEX IF NOT EXISTS idx_roadmaps_status      ON career_roadmaps(status, is_visible);
CREATE INDEX IF NOT EXISTS idx_assessments_status   ON assessments(status, is_available, category_id);
CREATE INDEX IF NOT EXISTS idx_questions_cat        ON questions(category_id, difficulty, is_active);
CREATE INDEX IF NOT EXISTS idx_options_question     ON question_options(question_id);
CREATE INDEX IF NOT EXISTS idx_aq_assessment        ON assessment_questions(assessment_id);
CREATE INDEX IF NOT EXISTS idx_attempts_student     ON assessment_attempts(student_id, assessment_id);
CREATE INDEX IF NOT EXISTS idx_results_student      ON assessment_results(student_id, assessment_id);

/* ==========================================================================
   Coding Challenge Module tables
   ========================================================================== */
CREATE TABLE IF NOT EXISTS coding_questions (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  title               TEXT NOT NULL,
  slug                TEXT UNIQUE,
  description         TEXT NOT NULL,
  difficulty          TEXT NOT NULL DEFAULT 'Easy' CHECK (difficulty IN ('Easy','Medium','Hard')),
  marks               REAL NOT NULL DEFAULT 10 CHECK (marks > 0),
  time_limit_ms       INTEGER NOT NULL DEFAULT 2000 CHECK (time_limit_ms >= 200 AND time_limit_ms <= 10000),
  memory_limit_mb     INTEGER NOT NULL DEFAULT 256,
  input_format        TEXT DEFAULT '',
  output_format       TEXT DEFAULT '',
  constraints_text    TEXT DEFAULT '',
  sample_input        TEXT DEFAULT '',
  sample_output       TEXT DEFAULT '',
  supported_languages TEXT NOT NULL DEFAULT '["python","javascript","java","c","cpp"]',
  starter_code_json   TEXT NOT NULL DEFAULT '{}',
  tags                TEXT DEFAULT '',
  status              TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published','archived')),
  is_active           INTEGER NOT NULL DEFAULT 1,
  created_by          INTEGER REFERENCES users(id) ON DELETE SET NULL,
  updated_by          INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at          TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at          TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS coding_test_cases (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  question_id     INTEGER NOT NULL REFERENCES coding_questions(id) ON DELETE CASCADE,
  input_data      TEXT NOT NULL DEFAULT '',
  expected_output TEXT NOT NULL DEFAULT '',
  is_sample       INTEGER NOT NULL DEFAULT 0,
  is_hidden       INTEGER NOT NULL DEFAULT 1,
  weight          REAL NOT NULL DEFAULT 1 CHECK (weight > 0),
  sort_order      INTEGER NOT NULL DEFAULT 0,
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS coding_competitions (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  title             TEXT NOT NULL,
  description       TEXT DEFAULT '',
  rules             TEXT DEFAULT '',
  start_at          TEXT,
  end_at            TEXT,
  duration_minutes  INTEGER NOT NULL DEFAULT 90 CHECK (duration_minutes > 0),
  status            TEXT NOT NULL DEFAULT 'upcoming' CHECK (status IN ('draft','upcoming','live','ended','results_published')),
  results_published INTEGER NOT NULL DEFAULT 0,
  is_active         INTEGER NOT NULL DEFAULT 1,
  created_by        INTEGER REFERENCES users(id) ON DELETE SET NULL,
  updated_by        INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at        TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at        TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS competition_questions (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  competition_id INTEGER NOT NULL REFERENCES coding_competitions(id) ON DELETE CASCADE,
  question_id    INTEGER NOT NULL REFERENCES coding_questions(id) ON DELETE CASCADE,
  marks          REAL,
  sort_order     INTEGER NOT NULL DEFAULT 0,
  UNIQUE (competition_id, question_id)
);

CREATE TABLE IF NOT EXISTS coding_participants (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  competition_id     INTEGER NOT NULL REFERENCES coding_competitions(id) ON DELETE CASCADE,
  student_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status             TEXT NOT NULL DEFAULT 'registered' CHECK (status IN ('registered','active','completed')),
  total_score        REAL NOT NULL DEFAULT 0,
  solved_count       INTEGER NOT NULL DEFAULT 0,
  joined_at          TEXT NOT NULL DEFAULT (datetime('now')),
  last_submission_at TEXT,
  UNIQUE (competition_id, student_id)
);

CREATE TABLE IF NOT EXISTS coding_submissions (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  question_id       INTEGER NOT NULL REFERENCES coding_questions(id) ON DELETE CASCADE,
  competition_id    INTEGER REFERENCES coding_competitions(id) ON DELETE SET NULL,
  student_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  language          TEXT NOT NULL CHECK (language IN ('python','javascript','java','c','cpp')),
  source_code       TEXT NOT NULL,
  status            TEXT NOT NULL CHECK (status IN (
    'accepted','partial','wrong_answer','runtime_error','compile_error','time_limit_exceeded','runner_unavailable'
  )),
  passed_cases      INTEGER NOT NULL DEFAULT 0,
  total_cases       INTEGER NOT NULL DEFAULT 0,
  score             REAL NOT NULL DEFAULT 0,
  max_score         REAL NOT NULL DEFAULT 0,
  execution_time_ms INTEGER NOT NULL DEFAULT 0,
  stdout            TEXT DEFAULT '',
  stderr            TEXT DEFAULT '',
  test_results_json TEXT NOT NULL DEFAULT '[]',
  is_run_only       INTEGER NOT NULL DEFAULT 0,
  submitted_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS coding_leaderboard (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  scope_key         TEXT NOT NULL,
  competition_id    INTEGER REFERENCES coding_competitions(id) ON DELETE CASCADE,
  student_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  total_score       REAL NOT NULL DEFAULT 0,
  solved_count      INTEGER NOT NULL DEFAULT 0,
  easy_solved       INTEGER NOT NULL DEFAULT 0,
  medium_solved     INTEGER NOT NULL DEFAULT 0,
  hard_solved       INTEGER NOT NULL DEFAULT 0,
  submissions_count INTEGER NOT NULL DEFAULT 0,
  languages_used    TEXT NOT NULL DEFAULT '[]',
  rank_position     INTEGER,
  last_accepted_at  TEXT,
  updated_at        TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (scope_key, student_id)
);

/* ==========================================================================
   Student Project Showcase & Recruiter Explorer tables
   ========================================================================== */
CREATE TABLE IF NOT EXISTS student_projects (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id          INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title               TEXT NOT NULL,
  description         TEXT NOT NULL,
  category            TEXT NOT NULL DEFAULT 'Web Application',
  github_url          TEXT DEFAULT '',
  live_demo_url       TEXT DEFAULT '',
  completion_date     TEXT DEFAULT '',
  project_type        TEXT NOT NULL DEFAULT 'individual' CHECK (project_type IN ('individual','team')),
  team_size           INTEGER NOT NULL DEFAULT 1 CHECK (team_size >= 1),
  team_members        TEXT DEFAULT '',
  contribution        TEXT DEFAULT '',
  verification_status TEXT NOT NULL DEFAULT 'Pending Review' CHECK (verification_status IN (
    'Pending Review','Under Review','Approved','Rejected','Revision Required'
  )),
  github_verified     INTEGER NOT NULL DEFAULT 0,
  verified_by         INTEGER REFERENCES users(id) ON DELETE SET NULL,
  verified_at         TEXT,
  officer_feedback    TEXT DEFAULT '',
  is_featured         INTEGER NOT NULL DEFAULT 0,
  created_at          TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at          TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS project_technologies (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES student_projects(id) ON DELETE CASCADE,
  name       TEXT NOT NULL,
  kind       TEXT NOT NULL DEFAULT 'technology' CHECK (kind IN ('language','technology')),
  UNIQUE (project_id, name)
);

CREATE TABLE IF NOT EXISTS project_images (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES student_projects(id) ON DELETE CASCADE,
  file_path  TEXT NOT NULL,
  file_name  TEXT,
  caption    TEXT DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS project_reviews (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id      INTEGER NOT NULL REFERENCES student_projects(id) ON DELETE CASCADE,
  reviewer_id     INTEGER REFERENCES users(id) ON DELETE SET NULL,
  from_status     TEXT,
  to_status       TEXT NOT NULL,
  github_verified INTEGER NOT NULL DEFAULT 0,
  feedback        TEXT DEFAULT '',
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS recruiter_shortlists (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  recruiter_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  student_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  project_id      INTEGER REFERENCES student_projects(id) ON DELETE SET NULL,
  status          TEXT NOT NULL DEFAULT 'shortlisted' CHECK (status IN ('shortlisted','contacted','interviewing','archived')),
  note            TEXT DEFAULT '',
  enquiry_message TEXT DEFAULT '',
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (recruiter_id, student_id)
);

CREATE TABLE IF NOT EXISTS student_profile_visibility (
  student_id            INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  show_to_recruiters    INTEGER NOT NULL DEFAULT 1,
  show_coding_stats     INTEGER NOT NULL DEFAULT 1,
  show_projects         INTEGER NOT NULL DEFAULT 1,
  allow_resume_download INTEGER NOT NULL DEFAULT 1,
  allow_contact_enquiry INTEGER NOT NULL DEFAULT 1,
  show_certifications   INTEGER NOT NULL DEFAULT 1,
  officer_approved      INTEGER NOT NULL DEFAULT 1,
  officer_note          TEXT DEFAULT '',
  updated_by            INTEGER REFERENCES users(id) ON DELETE SET NULL,
  updated_at            TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_coding_q_status      ON coding_questions(status, difficulty, is_active);
CREATE INDEX IF NOT EXISTS idx_coding_tc_q          ON coding_test_cases(question_id, is_sample);
CREATE INDEX IF NOT EXISTS idx_coding_comp_status   ON coding_competitions(status, is_active);
CREATE INDEX IF NOT EXISTS idx_coding_part_comp     ON coding_participants(competition_id, student_id);
CREATE INDEX IF NOT EXISTS idx_coding_sub_student   ON coding_submissions(student_id, question_id, is_run_only);
CREATE INDEX IF NOT EXISTS idx_coding_sub_comp      ON coding_submissions(competition_id, student_id);
CREATE INDEX IF NOT EXISTS idx_coding_lb_scope      ON coding_leaderboard(scope_key, total_score DESC);
CREATE INDEX IF NOT EXISTS idx_proj_student         ON student_projects(student_id, verification_status);
CREATE INDEX IF NOT EXISTS idx_proj_status          ON student_projects(verification_status, category);
CREATE INDEX IF NOT EXISTS idx_proj_tech            ON project_technologies(project_id, name);
CREATE INDEX IF NOT EXISTS idx_proj_img             ON project_images(project_id);
CREATE INDEX IF NOT EXISTS idx_proj_rev             ON project_reviews(project_id);
CREATE INDEX IF NOT EXISTS idx_shortlist_rec        ON recruiter_shortlists(recruiter_id, student_id);
`);

migrateUsersRoleConstraint();
ensureColumn('users', 'photo_path', 'TEXT');
// The newer resume templates. resume_records.template only accepts the first three.
ensureColumn('resume_records', 'template_style', 'TEXT');
// Sign-in tokens carry this number. Raising it signs the user out everywhere
// (password change, admin password reset, suspension).
ensureColumn('users', 'token_version', 'INTEGER NOT NULL DEFAULT 0');
// Single tokens ended by "Sign out", kept until they would have expired anyway.
db.exec(`
CREATE TABLE IF NOT EXISTS revoked_tokens (
  jti        TEXT PRIMARY KEY,
  expires_at INTEGER NOT NULL
);
`);
// Company logo and cover: the image's address, its id in cloud storage, and
// the page it came from when it was picked from an image search.
for (const name of ['logo', 'cover']) {
  ensureColumn('companies', `${name}_url`, 'TEXT');
  ensureColumn('companies', `${name}_public_id`, 'TEXT');
  ensureColumn('companies', `${name}_source`, 'TEXT');
}
ensureColumn('announcements', 'category', "TEXT NOT NULL DEFAULT 'placement'");
ensureColumn('notifications', 'category', "TEXT NOT NULL DEFAULT 'general'");
ensureColumn('students', 'certifications', "TEXT DEFAULT ''");
// Set by the placement cell. Once set, the student can no longer change the
// academic fields that drive eligibility (BUG-007).
ensureColumn('students', 'academic_verified', 'INTEGER NOT NULL DEFAULT 0');
ensureColumn('students', 'academic_verified_by', 'INTEGER REFERENCES users(id) ON DELETE SET NULL');
ensureColumn('students', 'academic_verified_at', 'TEXT');
ensureColumn('students', 'interests', "TEXT DEFAULT ''");

ensureColumn('drives', 'required_skills', "TEXT DEFAULT ''");
ensureColumn('drives', 'preferred_skills', "TEXT DEFAULT ''");
ensureColumn('drives', 'required_qualifications', "TEXT DEFAULT ''");
ensureColumn('drives', 'required_certifications', "TEXT DEFAULT ''");
ensureColumn('drives', 'experience_domain', "TEXT DEFAULT ''");
ensureColumn('drives', 'min_projects', 'INTEGER DEFAULT 0');
ensureColumn('drives', 'other_eligibility', "TEXT DEFAULT ''");

/* ==========================================================================
   Smart Job Recommendation Module tables
   ========================================================================== */
db.exec(`
CREATE TABLE IF NOT EXISTS recommendation_settings (
  id                     INTEGER PRIMARY KEY CHECK (id = 1),
  weight_skills          REAL NOT NULL DEFAULT 40,
  weight_academics       REAL NOT NULL DEFAULT 20,
  weight_projects        REAL NOT NULL DEFAULT 18,
  weight_certifications  REAL NOT NULL DEFAULT 12,
  weight_interests       REAL NOT NULL DEFAULT 10,
  min_match_score        INTEGER NOT NULL DEFAULT 30,
  notify_threshold       INTEGER NOT NULL DEFAULT 50,
  include_ineligible     INTEGER NOT NULL DEFAULT 1,
  auto_refresh_on_change INTEGER NOT NULL DEFAULT 1,
  updated_by             INTEGER REFERENCES users(id) ON DELETE SET NULL,
  updated_at             TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS job_recommendations (
  id                       INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id               INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  drive_id                 INTEGER NOT NULL REFERENCES drives(id) ON DELETE CASCADE,
  match_score              REAL NOT NULL DEFAULT 0,
  eligible                 INTEGER NOT NULL DEFAULT 0,
  hard_fail                INTEGER NOT NULL DEFAULT 0,
  eligibility_checks_json  TEXT NOT NULL DEFAULT '[]',
  score_breakdown_json     TEXT NOT NULL DEFAULT '{}',
  matching_skills_json     TEXT NOT NULL DEFAULT '[]',
  missing_skills_json      TEXT NOT NULL DEFAULT '[]',
  reasons_json             TEXT NOT NULL DEFAULT '[]',
  student_snapshot_hash    TEXT DEFAULT '',
  drive_snapshot_hash      TEXT DEFAULT '',
  trigger_source           TEXT NOT NULL DEFAULT 'system',
  notified_at              TEXT,
  created_at               TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at               TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (student_id, drive_id)
);

CREATE TABLE IF NOT EXISTS recommendation_history (
  id                   INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id           INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  drive_id             INTEGER NOT NULL REFERENCES drives(id) ON DELETE CASCADE,
  match_score          REAL NOT NULL,
  previous_score       REAL,
  eligible             INTEGER NOT NULL,
  previous_eligible    INTEGER,
  matching_skills_json TEXT NOT NULL DEFAULT '[]',
  missing_skills_json  TEXT NOT NULL DEFAULT '[]',
  reasons_json         TEXT NOT NULL DEFAULT '[]',
  event_type           TEXT NOT NULL DEFAULT 'generated',
  summary              TEXT NOT NULL,
  created_at           TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_job_rec_student   ON job_recommendations(student_id, match_score DESC);
CREATE INDEX IF NOT EXISTS idx_job_rec_drive     ON job_recommendations(drive_id, match_score DESC);
CREATE INDEX IF NOT EXISTS idx_job_rec_elig      ON job_recommendations(eligible, match_score DESC);
CREATE INDEX IF NOT EXISTS idx_rec_hist_student  ON recommendation_history(student_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_rec_hist_drive    ON recommendation_history(drive_id, created_at DESC);

INSERT OR IGNORE INTO recommendation_settings (id) VALUES (1);
`);

/* ==========================================================================
   AI Mock Interview System tables
   ========================================================================== */
db.exec(`
CREATE TABLE IF NOT EXISTS interview_categories (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  name           TEXT NOT NULL UNIQUE COLLATE NOCASE,
  slug           TEXT UNIQUE,
  description    TEXT DEFAULT '',
  icon           TEXT DEFAULT '🎙️',
  subtopics_json TEXT NOT NULL DEFAULT '[]',
  is_active      INTEGER NOT NULL DEFAULT 1,
  sort_order     INTEGER NOT NULL DEFAULT 0,
  created_by     INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at     TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS interview_question_bank (
  id                   INTEGER PRIMARY KEY AUTOINCREMENT,
  category_id          INTEGER NOT NULL REFERENCES interview_categories(id) ON DELETE CASCADE,
  topic                TEXT NOT NULL DEFAULT 'General',
  target_role          TEXT NOT NULL DEFAULT 'Any',
  difficulty           TEXT NOT NULL DEFAULT 'Intermediate' CHECK (difficulty IN ('Beginner','Intermediate','Advanced')),
  question_text        TEXT NOT NULL,
  expected_points_json TEXT NOT NULL DEFAULT '[]',
  follow_up_hints_json TEXT NOT NULL DEFAULT '[]',
  sample_answer        TEXT DEFAULT '',
  is_active            INTEGER NOT NULL DEFAULT 1,
  created_by           INTEGER REFERENCES users(id) ON DELETE SET NULL,
  updated_by           INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at           TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at           TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS mock_interview_settings (
  id                         INTEGER PRIMARY KEY CHECK (id = 1),
  default_duration_minutes   INTEGER NOT NULL DEFAULT 15 CHECK (default_duration_minutes >= 5 AND default_duration_minutes <= 90),
  default_question_count     INTEGER NOT NULL DEFAULT 6 CHECK (default_question_count >= 2 AND default_question_count <= 20),
  max_followups_per_topic    INTEGER NOT NULL DEFAULT 1 CHECK (max_followups_per_topic >= 0 AND max_followups_per_topic <= 3),
  allow_voice_answers        INTEGER NOT NULL DEFAULT 1,
  allow_skip_question        INTEGER NOT NULL DEFAULT 1,
  enable_ai_api              INTEGER NOT NULL DEFAULT 1,
  allow_staff_answer_review  INTEGER NOT NULL DEFAULT 0,
  updated_by                 INTEGER REFERENCES users(id) ON DELETE SET NULL,
  updated_at                 TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS mock_interviews (
  id                      INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id              INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mode                    TEXT NOT NULL DEFAULT 'standard' CHECK (mode IN ('standard','company')),
  category_id             INTEGER REFERENCES interview_categories(id) ON DELETE SET NULL,
  category_name           TEXT NOT NULL,
  target_role             TEXT NOT NULL,
  difficulty              TEXT NOT NULL DEFAULT 'Intermediate' CHECK (difficulty IN ('Beginner','Intermediate','Advanced')),
  duration_minutes        INTEGER NOT NULL DEFAULT 15 CHECK (duration_minutes > 0),
  company_id              INTEGER REFERENCES companies(id) ON DELETE SET NULL,
  drive_id                INTEGER REFERENCES drives(id) ON DELETE SET NULL,
  rounds_json             TEXT NOT NULL DEFAULT '[]',
  current_round_index     INTEGER NOT NULL DEFAULT 0,
  total_questions_planned INTEGER NOT NULL DEFAULT 6,
  status                  TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress','completed','timed_out','abandoned')),
  ai_mode                 TEXT NOT NULL DEFAULT 'hybrid',
  started_at              TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at              TEXT NOT NULL,
  completed_at            TEXT,
  created_at              TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at              TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS interview_questions (
  id                   INTEGER PRIMARY KEY AUTOINCREMENT,
  interview_id         INTEGER NOT NULL REFERENCES mock_interviews(id) ON DELETE CASCADE,
  bank_question_id     INTEGER REFERENCES interview_question_bank(id) ON DELETE SET NULL,
  question_number      INTEGER NOT NULL,
  round_name           TEXT NOT NULL DEFAULT 'Main Round',
  topic                TEXT NOT NULL DEFAULT 'General',
  question_type        TEXT NOT NULL DEFAULT 'primary' CHECK (question_type IN ('primary','followup')),
  parent_question_id   INTEGER REFERENCES interview_questions(id) ON DELETE SET NULL,
  interviewer_prompt   TEXT NOT NULL,
  question_text        TEXT NOT NULL,
  expected_points_json TEXT NOT NULL DEFAULT '[]',
  source               TEXT NOT NULL DEFAULT 'ai',
  status               TEXT NOT NULL DEFAULT 'asked' CHECK (status IN ('asked','answered','skipped')),
  asked_at             TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS interview_answers (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  interview_id     INTEGER NOT NULL REFERENCES mock_interviews(id) ON DELETE CASCADE,
  question_id      INTEGER NOT NULL UNIQUE REFERENCES interview_questions(id) ON DELETE CASCADE,
  student_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  answer_mode      TEXT NOT NULL DEFAULT 'text' CHECK (answer_mode IN ('text','voice','skipped')),
  answer_text      TEXT NOT NULL DEFAULT '',
  raw_transcript   TEXT DEFAULT '',
  is_skipped       INTEGER NOT NULL DEFAULT 0,
  response_seconds INTEGER NOT NULL DEFAULT 0,
  submitted_at     TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS interview_evaluations (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  interview_id          INTEGER NOT NULL REFERENCES mock_interviews(id) ON DELETE CASCADE,
  question_id           INTEGER NOT NULL UNIQUE REFERENCES interview_questions(id) ON DELETE CASCADE,
  answer_id             INTEGER NOT NULL UNIQUE REFERENCES interview_answers(id) ON DELETE CASCADE,
  overall_score         REAL NOT NULL DEFAULT 0,
  relevance_score       REAL NOT NULL DEFAULT 0,
  technical_score       REAL NOT NULL DEFAULT 0,
  explanation_score     REAL NOT NULL DEFAULT 0,
  communication_score   REAL NOT NULL DEFAULT 0,
  problem_solving_score REAL NOT NULL DEFAULT 0,
  verdict               TEXT NOT NULL DEFAULT 'partially_correct' CHECK (verdict IN ('correct','partially_correct','needs_improvement','skipped')),
  positive_feedback     TEXT NOT NULL DEFAULT '',
  mistakes_json         TEXT NOT NULL DEFAULT '[]',
  missing_points_json   TEXT NOT NULL DEFAULT '[]',
  improvements_json     TEXT NOT NULL DEFAULT '[]',
  stronger_answer       TEXT NOT NULL DEFAULT '',
  evaluator_source      TEXT NOT NULL DEFAULT 'rubric_fallback',
  evaluated_at          TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS interview_reports (
  id                        INTEGER PRIMARY KEY AUTOINCREMENT,
  interview_id              INTEGER NOT NULL UNIQUE REFERENCES mock_interviews(id) ON DELETE CASCADE,
  student_id                INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  overall_score             REAL NOT NULL DEFAULT 0,
  total_questions           INTEGER NOT NULL DEFAULT 0,
  answered_count            INTEGER NOT NULL DEFAULT 0,
  skipped_count             INTEGER NOT NULL DEFAULT 0,
  correct_count             INTEGER NOT NULL DEFAULT 0,
  partially_correct_count   INTEGER NOT NULL DEFAULT 0,
  needs_improvement_count   INTEGER NOT NULL DEFAULT 0,
  technical_knowledge_score REAL NOT NULL DEFAULT 0,
  communication_score       REAL NOT NULL DEFAULT 0,
  problem_solving_score     REAL NOT NULL DEFAULT 0,
  category_breakdown_json   TEXT NOT NULL DEFAULT '[]',
  round_breakdown_json      TEXT NOT NULL DEFAULT '[]',
  strengths_json            TEXT NOT NULL DEFAULT '[]',
  weaknesses_json           TEXT NOT NULL DEFAULT '[]',
  weak_topics_json          TEXT NOT NULL DEFAULT '[]',
  recommendations_json      TEXT NOT NULL DEFAULT '[]',
  roadmap_links_json        TEXT NOT NULL DEFAULT '[]',
  company_readiness_json    TEXT,
  summary_text              TEXT NOT NULL DEFAULT '',
  disclaimer                TEXT NOT NULL DEFAULT 'AI-generated practice guidance only. This feedback is for learning purposes and is not an official recruitment decision.',
  generated_at              TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS interview_history (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  interview_id          INTEGER NOT NULL UNIQUE REFERENCES mock_interviews(id) ON DELETE CASCADE,
  student_id            INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category_name         TEXT NOT NULL,
  target_role           TEXT NOT NULL,
  difficulty            TEXT NOT NULL,
  mode                  TEXT NOT NULL DEFAULT 'standard',
  company_name          TEXT,
  overall_score         REAL NOT NULL DEFAULT 0,
  previous_score        REAL,
  score_delta           REAL,
  technical_score       REAL NOT NULL DEFAULT 0,
  communication_score   REAL NOT NULL DEFAULT 0,
  problem_solving_score REAL NOT NULL DEFAULT 0,
  duration_used_seconds INTEGER NOT NULL DEFAULT 0,
  weak_topics_json      TEXT NOT NULL DEFAULT '[]',
  recorded_at           TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_iq_bank_cat          ON interview_question_bank(category_id, difficulty, is_active);
CREATE INDEX IF NOT EXISTS idx_mock_int_student     ON mock_interviews(student_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_mock_int_cat         ON mock_interviews(category_id, difficulty);
CREATE INDEX IF NOT EXISTS idx_int_q_interview      ON interview_questions(interview_id, question_number);
CREATE INDEX IF NOT EXISTS idx_int_ans_interview    ON interview_answers(interview_id, student_id);
CREATE INDEX IF NOT EXISTS idx_int_eval_interview   ON interview_evaluations(interview_id);
CREATE INDEX IF NOT EXISTS idx_int_rep_student      ON interview_reports(student_id, generated_at DESC);
CREATE INDEX IF NOT EXISTS idx_int_hist_student     ON interview_history(student_id, recorded_at DESC);

INSERT OR IGNORE INTO mock_interview_settings (id) VALUES (1);
`);

/* ==========================================================================
   CareerBot AI & AI Help Desk tables
   ========================================================================== */
db.exec(`
CREATE TABLE IF NOT EXISTS chatbot_conversations (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title        TEXT NOT NULL DEFAULT 'CareerBot Chat',
  language     TEXT NOT NULL DEFAULT 'en' CHECK (language IN ('en','ml','manglish')),
  mode         TEXT NOT NULL DEFAULT 'general',
  context_json TEXT NOT NULL DEFAULT '{}',
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS chatbot_messages (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  conversation_id INTEGER NOT NULL REFERENCES chatbot_conversations(id) ON DELETE CASCADE,
  student_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sender          TEXT NOT NULL CHECK (sender IN ('user','bot')),
  language        TEXT NOT NULL DEFAULT 'en' CHECK (language IN ('en','ml','manglish')),
  message_text    TEXT NOT NULL,
  intent          TEXT NOT NULL DEFAULT 'general',
  metadata_json   TEXT NOT NULL DEFAULT '{}',
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS support_tickets (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket_code        TEXT NOT NULL UNIQUE,
  student_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  assigned_to        INTEGER REFERENCES users(id) ON DELETE SET NULL,
  category           TEXT NOT NULL CHECK (category IN (
    'Placement Drive Issue',
    'Application Status',
    'Resume & Profile',
    'Eligibility Query',
    'Technical / Portal Bug',
    'Assessment / Coding Issue',
    'Offer & Documentation',
    'Other'
  )),
  subject            TEXT NOT NULL,
  description        TEXT NOT NULL,
  priority           TEXT NOT NULL DEFAULT 'Medium' CHECK (priority IN ('Low','Medium','High','Urgent')),
  status             TEXT NOT NULL DEFAULT 'Open' CHECK (status IN ('Open','Pending','In Progress','Resolved','Closed')),
  related_drive_id   INTEGER REFERENCES drives(id) ON DELETE SET NULL,
  ai_triage_json     TEXT NOT NULL DEFAULT '{}',
  resolution_summary TEXT DEFAULT '',
  resolved_at        TEXT,
  closed_at          TEXT,
  created_at         TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at         TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS support_ticket_messages (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket_id        INTEGER NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
  sender_id        INTEGER REFERENCES users(id) ON DELETE SET NULL,
  sender_role      TEXT NOT NULL CHECK (sender_role IN ('student','admin','officer','system')),
  message          TEXT NOT NULL,
  is_system_event  INTEGER NOT NULL DEFAULT 0,
  created_at       TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS support_ticket_attachments (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket_id   INTEGER NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
  message_id  INTEGER REFERENCES support_ticket_messages(id) ON DELETE SET NULL,
  uploaded_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  file_path   TEXT NOT NULL,
  file_name   TEXT NOT NULL,
  mime_type   TEXT NOT NULL,
  file_size   INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS support_ticket_feedback (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket_id  INTEGER NOT NULL UNIQUE REFERENCES support_tickets(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rating     INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment    TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_cb_conv_student      ON chatbot_conversations(student_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_cb_msg_conv          ON chatbot_messages(conversation_id, created_at ASC, id ASC);
CREATE INDEX IF NOT EXISTS idx_tickets_student      ON support_tickets(student_id, status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_tickets_status_prio  ON support_tickets(status, priority, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_tickets_assigned     ON support_tickets(assigned_to, status);
CREATE INDEX IF NOT EXISTS idx_tickets_code         ON support_tickets(ticket_code);
CREATE INDEX IF NOT EXISTS idx_ticket_msgs_ticket   ON support_ticket_messages(ticket_id, created_at ASC, id ASC);
CREATE INDEX IF NOT EXISTS idx_ticket_att_ticket    ON support_ticket_attachments(ticket_id);
CREATE INDEX IF NOT EXISTS idx_ticket_fb_ticket     ON support_ticket_feedback(ticket_id);
`);

/* ==========================================================================
   MESKC Skill Academy (LMS & certification) tables

   Additive only: every table is created IF NOT EXISTS and no existing table
   is altered. Student rows cascade with the student; staff references are
   set to NULL when a staff account is deleted. Issued certificates keep a
   snapshot of the name, course and signatory so a certificate stays
   verifiable even if the course is edited later.
   ========================================================================== */
db.exec(`
CREATE TABLE IF NOT EXISTS courses (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  code                  TEXT NOT NULL UNIQUE COLLATE NOCASE,
  title                 TEXT NOT NULL,
  subtitle              TEXT NOT NULL DEFAULT '',
  description           TEXT NOT NULL DEFAULT '',
  level                 TEXT NOT NULL DEFAULT 'Beginner'
                        CHECK (level IN ('Beginner','Intermediate','Advanced','Beginner to Advanced','Beginner to Intermediate')),
  category              TEXT NOT NULL DEFAULT 'Programming',
  duration_hours        INTEGER NOT NULL DEFAULT 0,
  outcomes_json         TEXT NOT NULL DEFAULT '[]',
  prerequisites         TEXT NOT NULL DEFAULT '',
  accent                TEXT NOT NULL DEFAULT 'blue',
  status                TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','archived')),
  open_enrollment       INTEGER NOT NULL DEFAULT 1,
  sequential_modules    INTEGER NOT NULL DEFAULT 1,
  require_all_modules   INTEGER NOT NULL DEFAULT 1,
  require_quizzes       INTEGER NOT NULL DEFAULT 1,
  require_assignments   INTEGER NOT NULL DEFAULT 1,
  require_project       INTEGER NOT NULL DEFAULT 1,
  require_final_exam    INTEGER NOT NULL DEFAULT 1,
  certificate_enabled   INTEGER NOT NULL DEFAULT 1,
  project_title         TEXT NOT NULL DEFAULT '',
  project_brief         TEXT NOT NULL DEFAULT '',
  project_requirements_json TEXT NOT NULL DEFAULT '[]',
  project_max_marks     INTEGER NOT NULL DEFAULT 100,
  project_pass_marks    INTEGER NOT NULL DEFAULT 50,
  signatory_name        TEXT NOT NULL DEFAULT 'Principal',
  signatory_title       TEXT NOT NULL DEFAULT 'M.E.S Kalladi College (Autonomous)',
  created_by            INTEGER REFERENCES users(id) ON DELETE SET NULL,
  updated_by            INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at            TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at            TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS course_modules (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  course_id        INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  title            TEXT NOT NULL,
  summary          TEXT NOT NULL DEFAULT '',
  objectives_json  TEXT NOT NULL DEFAULT '[]',
  sort_order       INTEGER NOT NULL DEFAULT 0,
  is_mandatory     INTEGER NOT NULL DEFAULT 1,
  status           TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published')),
  created_at       TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at       TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS course_lessons (
  id                       INTEGER PRIMARY KEY AUTOINCREMENT,
  module_id                INTEGER NOT NULL REFERENCES course_modules(id) ON DELETE CASCADE,
  course_id                INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  title                    TEXT NOT NULL,
  lesson_type              TEXT NOT NULL DEFAULT 'reading' CHECK (lesson_type IN ('reading','video','practical')),
  summary                  TEXT NOT NULL DEFAULT '',
  content                  TEXT NOT NULL DEFAULT '',
  code_example             TEXT NOT NULL DEFAULT '',
  code_language            TEXT NOT NULL DEFAULT 'python',
  video_url                TEXT NOT NULL DEFAULT '',
  duration_minutes         INTEGER NOT NULL DEFAULT 10,
  activity_check           TEXT NOT NULL DEFAULT 'none' CHECK (activity_check IN ('none','auto','submit')),
  activity_instructions    TEXT NOT NULL DEFAULT '',
  activity_starter_code    TEXT NOT NULL DEFAULT '',
  activity_language        TEXT NOT NULL DEFAULT 'python',
  activity_stdin           TEXT NOT NULL DEFAULT '',
  activity_expected_output TEXT NOT NULL DEFAULT '',
  sort_order               INTEGER NOT NULL DEFAULT 0,
  is_mandatory             INTEGER NOT NULL DEFAULT 1,
  status                   TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published')),
  created_at               TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at               TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS course_enrollments (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  course_id        INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  student_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status           TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','completed','dropped','suspended')),
  source           TEXT NOT NULL DEFAULT 'self' CHECK (source IN ('self','assigned')),
  assigned_by      INTEGER REFERENCES users(id) ON DELETE SET NULL,
  assigned_note    TEXT NOT NULL DEFAULT '',
  due_date         TEXT,
  progress_pct     REAL NOT NULL DEFAULT 0,
  enrolled_at      TEXT NOT NULL DEFAULT (datetime('now')),
  last_activity_at TEXT,
  completed_at     TEXT,
  updated_at       TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (course_id, student_id)
);

-- Lesson-level progress: one row per enrolment and lesson.
CREATE TABLE IF NOT EXISTS course_progress (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  enrollment_id    INTEGER NOT NULL REFERENCES course_enrollments(id) ON DELETE CASCADE,
  lesson_id        INTEGER NOT NULL REFERENCES course_lessons(id) ON DELETE CASCADE,
  student_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status           TEXT NOT NULL DEFAULT 'viewed' CHECK (status IN ('viewed','completed')),
  first_viewed_at  TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at     TEXT,
  activity_code    TEXT,
  activity_passed  INTEGER,
  activity_output  TEXT,
  activity_runs    INTEGER NOT NULL DEFAULT 0,
  UNIQUE (enrollment_id, lesson_id)
);

-- Module-level roll-up, recomputed by the server after every graded event.
CREATE TABLE IF NOT EXISTS module_progress (
  id                   INTEGER PRIMARY KEY AUTOINCREMENT,
  enrollment_id        INTEGER NOT NULL REFERENCES course_enrollments(id) ON DELETE CASCADE,
  module_id            INTEGER NOT NULL REFERENCES course_modules(id) ON DELETE CASCADE,
  lessons_done         INTEGER NOT NULL DEFAULT 0,
  lessons_total        INTEGER NOT NULL DEFAULT 0,
  quiz_required        INTEGER NOT NULL DEFAULT 0,
  quiz_passed          INTEGER NOT NULL DEFAULT 0,
  quiz_best_pct        REAL,
  assignments_approved INTEGER NOT NULL DEFAULT 0,
  assignments_total    INTEGER NOT NULL DEFAULT 0,
  status               TEXT NOT NULL DEFAULT 'not_started'
                       CHECK (status IN ('locked','not_started','in_progress','completed')),
  completed_at         TEXT,
  updated_at           TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (enrollment_id, module_id)
);

CREATE TABLE IF NOT EXISTS course_quizzes (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  course_id             INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  module_id             INTEGER NOT NULL UNIQUE REFERENCES course_modules(id) ON DELETE CASCADE,
  title                 TEXT NOT NULL,
  instructions          TEXT NOT NULL DEFAULT '',
  pass_pct              REAL NOT NULL DEFAULT 60 CHECK (pass_pct >= 0 AND pass_pct <= 100),
  max_attempts          INTEGER NOT NULL DEFAULT 3 CHECK (max_attempts >= 1),
  time_limit_minutes    INTEGER NOT NULL DEFAULT 15 CHECK (time_limit_minutes >= 1),
  questions_per_attempt INTEGER,
  shuffle_questions     INTEGER NOT NULL DEFAULT 1,
  is_mandatory          INTEGER NOT NULL DEFAULT 1,
  status                TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published')),
  created_at            TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at            TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS course_final_exams (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  course_id             INTEGER NOT NULL UNIQUE REFERENCES courses(id) ON DELETE CASCADE,
  title                 TEXT NOT NULL,
  instructions          TEXT NOT NULL DEFAULT '',
  pass_pct              REAL NOT NULL DEFAULT 70 CHECK (pass_pct >= 0 AND pass_pct <= 100),
  max_attempts          INTEGER NOT NULL DEFAULT 2 CHECK (max_attempts >= 1),
  time_limit_minutes    INTEGER NOT NULL DEFAULT 60 CHECK (time_limit_minutes >= 1),
  questions_per_attempt INTEGER,
  shuffle_questions     INTEGER NOT NULL DEFAULT 1,
  available_from        TEXT,
  available_until       TEXT,
  status                TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published')),
  created_at            TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at            TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Questions belong to exactly one module quiz or one final exam.
CREATE TABLE IF NOT EXISTS course_quiz_questions (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  quiz_id        INTEGER REFERENCES course_quizzes(id) ON DELETE CASCADE,
  exam_id        INTEGER REFERENCES course_final_exams(id) ON DELETE CASCADE,
  question_text  TEXT NOT NULL,
  code_snippet   TEXT NOT NULL DEFAULT '',
  options_json   TEXT NOT NULL,
  correct_index  INTEGER NOT NULL CHECK (correct_index >= 0),
  marks          REAL NOT NULL DEFAULT 1 CHECK (marks > 0),
  explanation    TEXT NOT NULL DEFAULT '',
  difficulty     TEXT NOT NULL DEFAULT 'Easy' CHECK (difficulty IN ('Easy','Medium','Hard')),
  sort_order     INTEGER NOT NULL DEFAULT 0,
  is_active      INTEGER NOT NULL DEFAULT 1,
  created_at     TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at     TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK ((quiz_id IS NULL) <> (exam_id IS NULL))
);

CREATE TABLE IF NOT EXISTS course_quiz_attempts (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  quiz_id           INTEGER NOT NULL REFERENCES course_quizzes(id) ON DELETE CASCADE,
  enrollment_id     INTEGER NOT NULL REFERENCES course_enrollments(id) ON DELETE CASCADE,
  student_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  attempt_no        INTEGER NOT NULL,
  status            TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress','submitted','expired')),
  question_ids_json TEXT NOT NULL DEFAULT '[]',
  answers_json      TEXT NOT NULL DEFAULT '{}',
  score             REAL NOT NULL DEFAULT 0,
  max_score         REAL NOT NULL DEFAULT 0,
  percentage        REAL NOT NULL DEFAULT 0,
  passed            INTEGER NOT NULL DEFAULT 0,
  started_at        TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at        TEXT NOT NULL,
  submitted_at      TEXT,
  UNIQUE (quiz_id, student_id, attempt_no)
);

CREATE TABLE IF NOT EXISTS course_exam_attempts (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  exam_id           INTEGER NOT NULL REFERENCES course_final_exams(id) ON DELETE CASCADE,
  enrollment_id     INTEGER NOT NULL REFERENCES course_enrollments(id) ON DELETE CASCADE,
  student_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  attempt_no        INTEGER NOT NULL,
  status            TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress','submitted','expired')),
  question_ids_json TEXT NOT NULL DEFAULT '[]',
  answers_json      TEXT NOT NULL DEFAULT '{}',
  score             REAL NOT NULL DEFAULT 0,
  max_score         REAL NOT NULL DEFAULT 0,
  percentage        REAL NOT NULL DEFAULT 0,
  passed            INTEGER NOT NULL DEFAULT 0,
  started_at        TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at        TEXT NOT NULL,
  submitted_at      TEXT,
  UNIQUE (exam_id, student_id, attempt_no)
);

-- Extra attempts an officer grants one student on one quiz or exam.
CREATE TABLE IF NOT EXISTS course_attempt_grants (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  kind        TEXT NOT NULL CHECK (kind IN ('quiz','exam')),
  ref_id      INTEGER NOT NULL,
  student_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  extra       INTEGER NOT NULL DEFAULT 1 CHECK (extra >= 1 AND extra <= 5),
  reason      TEXT NOT NULL DEFAULT '',
  granted_by  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS course_assignments (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  course_id        INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  module_id        INTEGER REFERENCES course_modules(id) ON DELETE CASCADE,
  title            TEXT NOT NULL,
  instructions     TEXT NOT NULL DEFAULT '',
  submission_type  TEXT NOT NULL DEFAULT 'code' CHECK (submission_type IN ('text','link','code','text_link')),
  max_marks        INTEGER NOT NULL DEFAULT 10 CHECK (max_marks > 0),
  pass_marks       INTEGER NOT NULL DEFAULT 5 CHECK (pass_marks >= 0),
  due_days         INTEGER,
  due_at           TEXT,
  allow_late       INTEGER NOT NULL DEFAULT 1,
  max_submissions  INTEGER NOT NULL DEFAULT 3 CHECK (max_submissions >= 1),
  is_mandatory     INTEGER NOT NULL DEFAULT 1,
  status           TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published')),
  sort_order       INTEGER NOT NULL DEFAULT 0,
  created_at       TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at       TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS assignment_submissions (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  assignment_id  INTEGER NOT NULL REFERENCES course_assignments(id) ON DELETE CASCADE,
  enrollment_id  INTEGER NOT NULL REFERENCES course_enrollments(id) ON DELETE CASCADE,
  student_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  version        INTEGER NOT NULL DEFAULT 1,
  content_text   TEXT NOT NULL DEFAULT '',
  link_url       TEXT NOT NULL DEFAULT '',
  code           TEXT NOT NULL DEFAULT '',
  language       TEXT NOT NULL DEFAULT 'python',
  status         TEXT NOT NULL DEFAULT 'submitted'
                 CHECK (status IN ('submitted','approved','revision_required','rejected')),
  is_late        INTEGER NOT NULL DEFAULT 0,
  marks          REAL,
  submitted_at   TEXT NOT NULL DEFAULT (datetime('now')),
  reviewed_at    TEXT,
  reviewed_by    INTEGER REFERENCES users(id) ON DELETE SET NULL,
  UNIQUE (assignment_id, student_id, version)
);

CREATE TABLE IF NOT EXISTS assignment_reviews (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  submission_id  INTEGER NOT NULL REFERENCES assignment_submissions(id) ON DELETE CASCADE,
  reviewer_id    INTEGER REFERENCES users(id) ON DELETE SET NULL,
  decision       TEXT NOT NULL CHECK (decision IN ('approved','revision_required','rejected')),
  marks          REAL,
  feedback       TEXT NOT NULL DEFAULT '',
  created_at     TEXT NOT NULL DEFAULT (datetime('now'))
);

-- A student's final practical project for a course (one living record,
-- resubmissions raise the version; every review is kept below).
CREATE TABLE IF NOT EXISTS course_projects (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  course_id           INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  enrollment_id       INTEGER NOT NULL REFERENCES course_enrollments(id) ON DELETE CASCADE,
  student_id          INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title               TEXT NOT NULL,
  summary             TEXT NOT NULL DEFAULT '',
  repo_url            TEXT NOT NULL DEFAULT '',
  demo_url            TEXT NOT NULL DEFAULT '',
  showcase_project_id INTEGER REFERENCES student_projects(id) ON DELETE SET NULL,
  technologies        TEXT NOT NULL DEFAULT '',
  status              TEXT NOT NULL DEFAULT 'submitted'
                      CHECK (status IN ('submitted','approved','revision_required','rejected')),
  marks               REAL,
  version             INTEGER NOT NULL DEFAULT 1,
  submitted_at        TEXT NOT NULL DEFAULT (datetime('now')),
  reviewed_at         TEXT,
  reviewed_by         INTEGER REFERENCES users(id) ON DELETE SET NULL,
  UNIQUE (course_id, student_id)
);

CREATE TABLE IF NOT EXISTS course_project_reviews (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id   INTEGER NOT NULL REFERENCES course_projects(id) ON DELETE CASCADE,
  version      INTEGER NOT NULL,
  reviewer_id  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  decision     TEXT NOT NULL CHECK (decision IN ('approved','revision_required','rejected')),
  marks        REAL,
  feedback     TEXT NOT NULL DEFAULT '',
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS certificate_requests (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  course_id         INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  enrollment_id     INTEGER NOT NULL REFERENCES course_enrollments(id) ON DELETE CASCADE,
  student_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status            TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','cancelled')),
  eligibility_json  TEXT NOT NULL DEFAULT '{}',
  student_note      TEXT NOT NULL DEFAULT '',
  requested_at      TEXT NOT NULL DEFAULT (datetime('now')),
  reviewed_by       INTEGER REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at       TEXT,
  officer_feedback  TEXT NOT NULL DEFAULT '',
  certificate_id    INTEGER
);

CREATE TABLE IF NOT EXISTS certificates (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  certificate_code  TEXT NOT NULL UNIQUE,
  request_id        INTEGER UNIQUE REFERENCES certificate_requests(id) ON DELETE SET NULL,
  course_id         INTEGER REFERENCES courses(id) ON DELETE SET NULL,
  student_id        INTEGER REFERENCES users(id) ON DELETE SET NULL,
  enrollment_id     INTEGER REFERENCES course_enrollments(id) ON DELETE SET NULL,
  student_name      TEXT NOT NULL,
  course_title      TEXT NOT NULL,
  course_level      TEXT NOT NULL,
  course_code       TEXT NOT NULL,
  duration_hours    INTEGER NOT NULL DEFAULT 0,
  final_exam_pct    REAL,
  issue_date        TEXT NOT NULL,
  signatory_name    TEXT NOT NULL,
  signatory_title   TEXT NOT NULL,
  approved_by       INTEGER REFERENCES users(id) ON DELETE SET NULL,
  approved_by_name  TEXT NOT NULL DEFAULT '',
  status            TEXT NOT NULL DEFAULT 'issued' CHECK (status IN ('issued','revoked')),
  revoked_at        TEXT,
  revoked_by        INTEGER REFERENCES users(id) ON DELETE SET NULL,
  revoke_reason     TEXT NOT NULL DEFAULT '',
  pdf_path          TEXT,
  pdf_sha256        TEXT,
  verification_count INTEGER NOT NULL DEFAULT 0,
  last_verified_at  TEXT,
  created_at        TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Permanent Academy audit trail. No foreign keys on purpose: entries outlive
-- the rows they describe, and the API offers no way to edit or delete them.
CREATE TABLE IF NOT EXISTS course_activity_logs (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  course_id    INTEGER,
  student_id   INTEGER,
  actor_id     INTEGER,
  actor_role   TEXT NOT NULL,
  action       TEXT NOT NULL,
  entity_type  TEXT,
  entity_id    INTEGER,
  summary      TEXT NOT NULL,
  details_json TEXT,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_course_status        ON courses(status);
CREATE INDEX IF NOT EXISTS idx_cmod_course          ON course_modules(course_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_clesson_module       ON course_lessons(module_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_clesson_course       ON course_lessons(course_id);
CREATE INDEX IF NOT EXISTS idx_cenroll_student      ON course_enrollments(student_id, status);
CREATE INDEX IF NOT EXISTS idx_cenroll_course       ON course_enrollments(course_id, status);
CREATE INDEX IF NOT EXISTS idx_cprog_enroll         ON course_progress(enrollment_id, status);
CREATE INDEX IF NOT EXISTS idx_mprog_enroll         ON module_progress(enrollment_id);
CREATE INDEX IF NOT EXISTS idx_cquiz_course         ON course_quizzes(course_id);
CREATE INDEX IF NOT EXISTS idx_cqq_quiz             ON course_quiz_questions(quiz_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_cqq_exam             ON course_quiz_questions(exam_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_cqa_student          ON course_quiz_attempts(student_id, quiz_id, status);
CREATE INDEX IF NOT EXISTS idx_cea_student          ON course_exam_attempts(student_id, exam_id, status);
CREATE INDEX IF NOT EXISTS idx_cgrant_ref           ON course_attempt_grants(kind, ref_id, student_id);
CREATE INDEX IF NOT EXISTS idx_cassign_course       ON course_assignments(course_id, module_id);
CREATE INDEX IF NOT EXISTS idx_asub_assignment      ON assignment_submissions(assignment_id, student_id, version);
CREATE INDEX IF NOT EXISTS idx_asub_status          ON assignment_submissions(status, submitted_at);
CREATE INDEX IF NOT EXISTS idx_areview_sub          ON assignment_reviews(submission_id);
CREATE INDEX IF NOT EXISTS idx_cproj_status         ON course_projects(status, submitted_at);
CREATE INDEX IF NOT EXISTS idx_cprojrev_proj        ON course_project_reviews(project_id);
CREATE INDEX IF NOT EXISTS idx_certreq_status       ON certificate_requests(status, requested_at);
CREATE INDEX IF NOT EXISTS idx_certreq_student      ON certificate_requests(student_id, course_id);
CREATE INDEX IF NOT EXISTS idx_cert_student         ON certificates(student_id, status);
CREATE INDEX IF NOT EXISTS idx_clog_course          ON course_activity_logs(course_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_clog_student         ON course_activity_logs(student_id, created_at DESC);

-- At most one open (pending or approved) request, and at most one issued
-- certificate, per student and course.
CREATE UNIQUE INDEX IF NOT EXISTS uq_certreq_open
  ON certificate_requests(course_id, student_id) WHERE status IN ('pending','approved');
CREATE UNIQUE INDEX IF NOT EXISTS uq_cert_issued
  ON certificates(course_id, student_id) WHERE status = 'issued';
`);

// A certificate made from demonstration/test data (for example for a project
// presentation). It is labelled as such on the PDF, the verification page and
// the student's screens, and is never shown to recruiters.
ensureColumn('certificates', 'is_demo', 'INTEGER NOT NULL DEFAULT 0');

// Certificate design and signatories, per course. The template is one of the
// designs in utils/certificatePdf.js (TEMPLATES). With auto_issue_certificate
// set, a certificate is issued as soon as a student meets every requirement;
// otherwise the student requests it and an officer approves it.
ensureColumn('courses', 'certificate_template', "TEXT NOT NULL DEFAULT 'academic'");
ensureColumn('courses', 'coordinator_name', "TEXT NOT NULL DEFAULT ''");
ensureColumn('courses', 'coordinator_title', "TEXT NOT NULL DEFAULT 'Coordinator, MESKC Skill Academy'");
ensureColumn('courses', 'auto_issue_certificate', 'INTEGER NOT NULL DEFAULT 0');

/**
 * Databases created before the "Beginner to Intermediate" level existed have
 * the older CHECK list on courses.level. SQLite cannot change a CHECK in
 * place, so the table is rebuilt once from its own stored definition (every
 * column, row, id and index kept), the same way the users table was migrated.
 */
function widenCourseLevels() {
  const tbl = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'courses'").get();
  if (!tbl || tbl.sql.includes("'Beginner to Intermediate'")) return;
  const oldList = "'Beginner to Advanced')";
  if (!tbl.sql.includes(oldList)) {
    console.warn('courses.level has an unexpected CHECK constraint; "Beginner to Intermediate" was not added.');
    return;
  }
  const createNew = tbl.sql
    .replace(/^CREATE TABLE\s+("?)courses\1/i, 'CREATE TABLE courses_new')
    .replace(oldList, "'Beginner to Advanced','Beginner to Intermediate')");
  const indexes = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'index' AND tbl_name = 'courses' AND sql IS NOT NULL").all().map(r => r.sql);
  const seq = db.prepare("SELECT seq FROM sqlite_sequence WHERE name = 'courses'").get()?.seq || 0;
  db.pragma('foreign_keys = OFF');
  try {
    db.transaction(() => {
      db.exec(createNew);
      db.exec('INSERT INTO courses_new SELECT * FROM courses');
      db.exec('DROP TABLE courses');
      db.exec('ALTER TABLE courses_new RENAME TO courses');
      for (const sql of indexes) db.exec(sql);
      db.prepare("UPDATE sqlite_sequence SET seq = MAX(seq, ?) WHERE name = 'courses'").run(seq);
    })();
  } finally {
    db.pragma('foreign_keys = ON');
  }
  const fkErrors = db.pragma('foreign_key_check');
  if (fkErrors.length > 0) {
    throw new Error('Foreign key check failed after courses level migration: ' + JSON.stringify(fkErrors));
  }
}
widenCourseLevels();

// Course facts shown on cards and the course page. tech_stack_json holds keys
// from utils/academy.js TECH_STACK (they pick the technology icons).
ensureColumn('courses', 'course_type', "TEXT NOT NULL DEFAULT ''");
ensureColumn('courses', 'delivery_mode', "TEXT NOT NULL DEFAULT 'Online'");
ensureColumn('courses', 'target_audience', "TEXT NOT NULL DEFAULT ''");
ensureColumn('courses', 'tech_stack_json', "TEXT NOT NULL DEFAULT '[]'");
// Planned learning hours of a module (the course's hours split by module).
// Display only; completion never depends on it.
ensureColumn('course_modules', 'duration_hours', 'REAL');

// Study materials staff upload to a module: PDF notes and video files. The
// file lives in uploads/academy_materials; students enrolled in the course
// open it through a short-lived signed link (routes/academy.js).
db.exec(`
CREATE TABLE IF NOT EXISTS course_materials (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  course_id      INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  module_id      INTEGER NOT NULL REFERENCES course_modules(id) ON DELETE CASCADE,
  title          TEXT NOT NULL,
  description    TEXT NOT NULL DEFAULT '',
  kind           TEXT NOT NULL CHECK (kind IN ('pdf','video')),
  file_name      TEXT NOT NULL UNIQUE,
  original_name  TEXT NOT NULL DEFAULT '',
  mime_type      TEXT NOT NULL,
  size_bytes     INTEGER NOT NULL DEFAULT 0,
  sort_order     INTEGER NOT NULL DEFAULT 0,
  status         TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published')),
  uploaded_by    INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at     TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at     TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_cmat_module ON course_materials(module_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_cmat_course ON course_materials(course_id);
`);

// More of the certificate is kept as printed at issue: the student ID, the
// course period, the coordinator and the template. pdf_design records the
// layout a stored PDF was drawn with, so an older one is redrawn on download.
ensureColumn('certificates', 'student_roll_no', 'TEXT');
ensureColumn('certificates', 'started_on', 'TEXT');
ensureColumn('certificates', 'completed_on', 'TEXT');
ensureColumn('certificates', 'coordinator_name', "TEXT NOT NULL DEFAULT ''");
ensureColumn('certificates', 'coordinator_title', "TEXT NOT NULL DEFAULT ''");
ensureColumn('certificates', 'template_key', "TEXT NOT NULL DEFAULT 'academic'");
ensureColumn('certificates', 'pdf_design', 'TEXT');

// Mock interviews: chosen topics, when feedback is shown, and speaking time for voice answers.
ensureColumn('mock_interviews', 'focus_topics_json', "TEXT NOT NULL DEFAULT '[]'");
ensureColumn('mock_interviews', 'feedback_mode', "TEXT NOT NULL DEFAULT 'each'"); // 'each' or 'end'
ensureColumn('interview_answers', 'speaking_seconds', 'INTEGER NOT NULL DEFAULT 0');

// Departments a career roadmap suits, comma-separated. Blank means every department.
ensureColumn('career_roadmaps', 'departments', "TEXT NOT NULL DEFAULT ''");
db.exec(`
  CREATE INDEX IF NOT EXISTS idx_cert_roll ON certificates(student_roll_no);
  -- Certificates issued before these columns existed: fill them once from the
  -- records they were issued for. Rows already filled are never touched.
  UPDATE certificates SET student_roll_no = (SELECT s.roll_no FROM students s WHERE s.user_id = certificates.student_id)
    WHERE student_roll_no IS NULL AND student_id IS NOT NULL;
  UPDATE certificates SET
      started_on = COALESCE(started_on, (SELECT substr(e.enrolled_at, 1, 10) FROM course_enrollments e WHERE e.id = certificates.enrollment_id)),
      completed_on = COALESCE(completed_on, (SELECT substr(e.completed_at, 1, 10) FROM course_enrollments e WHERE e.id = certificates.enrollment_id))
    WHERE (started_on IS NULL OR completed_on IS NULL) AND enrollment_id IS NOT NULL;
`);

// Offer letters: one per application, holding exactly what the letter says.
// sent_at stays empty while it is a draft that only the company can see.
db.exec(`
CREATE TABLE IF NOT EXISTS offer_letters (
  application_id     INTEGER PRIMARY KEY REFERENCES applications(id) ON DELETE CASCADE,
  ref_no             TEXT NOT NULL,
  letter_date        TEXT NOT NULL,
  company_name       TEXT NOT NULL,
  student_name       TEXT NOT NULL,
  student_roll_no    TEXT,
  student_department TEXT,
  designation        TEXT NOT NULL,
  role_type          TEXT NOT NULL,
  location           TEXT,
  package_lpa        REAL,
  stipend_month      REAL,
  joining_date       TEXT,
  respond_by         TEXT,
  bond_months        INTEGER NOT NULL DEFAULT 0,
  terms              TEXT NOT NULL DEFAULT '',
  signatory_name     TEXT NOT NULL DEFAULT '',
  signatory_title    TEXT NOT NULL DEFAULT '',
  revision           INTEGER NOT NULL DEFAULT 1,
  sent_at            TEXT,
  created_by         INTEGER REFERENCES users(id) ON DELETE SET NULL,
  updated_at         TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Career roadmaps a student is following. done_json holds the titles of finished phases (utils/roadmapProgress.js).
CREATE TABLE IF NOT EXISTS roadmap_progress (
  student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  roadmap_id INTEGER NOT NULL REFERENCES career_roadmaps(id) ON DELETE CASCADE,
  done_json  TEXT NOT NULL DEFAULT '[]',
  started_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (student_id, roadmap_id)
);

-- Reminders already sent (utils/reminders.js). A changed date is a new row.
CREATE TABLE IF NOT EXISTS reminder_log (
  kind    TEXT NOT NULL,
  ref_id  INTEGER NOT NULL,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  due     TEXT NOT NULL,
  sent_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (kind, ref_id, user_id, due)
);
`);

/* ==========================================================================
   AI Soft Skills Development Center (utils/softSkills.js)
   A score is only ever written when a student's own answers were marked:
     est_score       estimated by the AI provider or the built-in rubric
     verified_score  marked against an answer key on the server
   ========================================================================== */
db.exec(`
-- Prompts and scenarios for every practice activity. details_json depends on the kind.
CREATE TABLE IF NOT EXISTS ss_content (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  kind         TEXT NOT NULL CHECK (kind IN ('speaking','interview','gd','public_speaking','challenge','readiness')),
  title        TEXT NOT NULL,
  prompt       TEXT NOT NULL,
  level        TEXT NOT NULL DEFAULT 'Beginner' CHECK (level IN ('Beginner','Intermediate','Advanced')),
  details_json TEXT NOT NULL DEFAULT '{}',
  is_active    INTEGER NOT NULL DEFAULT 1,
  created_by   INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS ss_courses (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  title        TEXT NOT NULL UNIQUE COLLATE NOCASE,
  skill        TEXT NOT NULL DEFAULT 'Communication',
  level        TEXT NOT NULL DEFAULT 'Beginner' CHECK (level IN ('Beginner','Intermediate','Advanced')),
  description  TEXT NOT NULL DEFAULT '',
  icon         TEXT NOT NULL DEFAULT 'book',
  status       TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')),
  sort_order   INTEGER NOT NULL DEFAULT 0,
  created_by   INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS ss_lessons (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  course_id  INTEGER NOT NULL REFERENCES ss_courses(id) ON DELETE CASCADE,
  title      TEXT NOT NULL,
  body       TEXT NOT NULL,
  try_it     TEXT NOT NULL DEFAULT '',
  minutes    INTEGER NOT NULL DEFAULT 5,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS ss_lesson_progress (
  student_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lesson_id    INTEGER NOT NULL REFERENCES ss_lessons(id) ON DELETE CASCADE,
  completed_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (student_id, lesson_id)
);

-- Multiple-choice questions with an answer key. course_id is set for a course's own test.
CREATE TABLE IF NOT EXISTS ss_questions (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  area         TEXT NOT NULL CHECK (area IN ('grammar','vocabulary','workplace')),
  course_id    INTEGER REFERENCES ss_courses(id) ON DELETE CASCADE,
  topic        TEXT NOT NULL,
  level        TEXT NOT NULL DEFAULT 'Beginner' CHECK (level IN ('Beginner','Intermediate','Advanced')),
  question     TEXT NOT NULL,
  options_json TEXT NOT NULL,
  answer_index INTEGER NOT NULL CHECK (answer_index >= 0),
  explanation  TEXT NOT NULL DEFAULT '',
  is_active    INTEGER NOT NULL DEFAULT 1,
  created_by   INTEGER REFERENCES users(id) ON DELETE SET NULL,
  updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS ss_resources (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  title       TEXT NOT NULL,
  skill       TEXT NOT NULL DEFAULT 'Communication',
  type        TEXT NOT NULL DEFAULT 'article' CHECK (type IN ('article','video','website','template')),
  level       TEXT NOT NULL DEFAULT 'Beginner' CHECK (level IN ('Beginner','Intermediate','Advanced')),
  summary     TEXT NOT NULL DEFAULT '',
  body        TEXT NOT NULL DEFAULT '',
  url         TEXT NOT NULL DEFAULT '',
  status      TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')),
  created_by  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- One row per practice, test or conversation.
CREATE TABLE IF NOT EXISTS ss_sessions (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind           TEXT NOT NULL CHECK (kind IN ('speaking','interview','gd','public_speaking','evaluator','challenge','test','readiness')),
  area           TEXT,
  content_id     INTEGER REFERENCES ss_content(id) ON DELETE SET NULL,
  course_id      INTEGER REFERENCES ss_courses(id) ON DELETE SET NULL,
  title          TEXT NOT NULL,
  prompt         TEXT NOT NULL DEFAULT '',
  config_json    TEXT NOT NULL DEFAULT '{}',
  status         TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress','completed','expired')),
  mode           TEXT NOT NULL DEFAULT 'text' CHECK (mode IN ('text','voice')),
  est_score      INTEGER,
  verified_score INTEGER,
  scores_json    TEXT NOT NULL DEFAULT '{}',
  feedback_json  TEXT NOT NULL DEFAULT '{}',
  evaluator      TEXT CHECK (evaluator IN ('ai','rubric','answer_key')),
  word_count     INTEGER NOT NULL DEFAULT 0,
  seconds        INTEGER NOT NULL DEFAULT 0,
  started_at     TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at   TEXT
);

CREATE TABLE IF NOT EXISTS ss_turns (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id   INTEGER NOT NULL REFERENCES ss_sessions(id) ON DELETE CASCADE,
  speaker      TEXT NOT NULL,
  is_student   INTEGER NOT NULL DEFAULT 0,
  text         TEXT NOT NULL,
  mode         TEXT NOT NULL DEFAULT 'text' CHECK (mode IN ('text','voice')),
  seconds      INTEGER NOT NULL DEFAULT 0,
  spoken_words INTEGER NOT NULL DEFAULT 0,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS ss_test_answers (
  session_id  INTEGER NOT NULL REFERENCES ss_sessions(id) ON DELETE CASCADE,
  question_id INTEGER NOT NULL REFERENCES ss_questions(id) ON DELETE CASCADE,
  chosen      INTEGER,
  is_correct  INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (session_id, question_id)
);

-- The day's challenges are fixed the first time anyone opens them.
CREATE TABLE IF NOT EXISTS ss_daily (
  day        TEXT NOT NULL,
  slot       TEXT NOT NULL,
  content_id INTEGER NOT NULL REFERENCES ss_content(id) ON DELETE CASCADE,
  PRIMARY KEY (day, slot)
);

CREATE TABLE IF NOT EXISTS ss_plans (
  student_id   INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  goal         TEXT NOT NULL,
  steps_json   TEXT NOT NULL,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS ss_summaries (
  student_id     INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  text           TEXT NOT NULL,
  source         TEXT NOT NULL,
  practice_count INTEGER NOT NULL DEFAULT 0,
  created_at     TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS ss_assignments (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  title       TEXT NOT NULL,
  note        TEXT NOT NULL DEFAULT '',
  kind        TEXT NOT NULL,
  area        TEXT,
  course_id   INTEGER REFERENCES ss_courses(id) ON DELETE CASCADE,
  times       INTEGER NOT NULL DEFAULT 1,
  min_score   INTEGER,
  due_date    TEXT,
  audience    TEXT NOT NULL DEFAULT '',
  created_by  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS ss_assignment_students (
  assignment_id INTEGER NOT NULL REFERENCES ss_assignments(id) ON DELETE CASCADE,
  student_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (assignment_id, student_id)
);

CREATE INDEX IF NOT EXISTS idx_ss_sessions_student ON ss_sessions(student_id, status, completed_at DESC);
CREATE INDEX IF NOT EXISTS idx_ss_sessions_done    ON ss_sessions(status, completed_at);
CREATE INDEX IF NOT EXISTS idx_ss_turns_session    ON ss_turns(session_id, id);
CREATE INDEX IF NOT EXISTS idx_ss_answers_question ON ss_test_answers(question_id);
CREATE INDEX IF NOT EXISTS idx_ss_assign_student   ON ss_assignment_students(student_id);
`);

// Interview slots: times a recruiter opens for one round, and who may book them.
// A booking is an `interviews` row whose slot_id points here.
db.exec(`
CREATE TABLE IF NOT EXISTS interview_slots (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  drive_id     INTEGER NOT NULL REFERENCES drives(id) ON DELETE CASCADE,
  round_name   TEXT NOT NULL,
  starts_at    TEXT NOT NULL,
  duration_min INTEGER NOT NULL DEFAULT 30,
  capacity     INTEGER NOT NULL DEFAULT 1,
  mode         TEXT NOT NULL DEFAULT 'campus',
  venue        TEXT,
  note         TEXT,
  created_by   INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (drive_id, round_name, starts_at)
);

CREATE TABLE IF NOT EXISTS interview_slot_invites (
  application_id INTEGER NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  round_name     TEXT NOT NULL,
  created_at     TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (application_id, round_name)
);
`);
ensureColumn('interviews', 'slot_id', 'INTEGER REFERENCES interview_slots(id) ON DELETE SET NULL');
db.exec('CREATE INDEX IF NOT EXISTS idx_interviews_slot ON interviews(slot_id)');

// Career Development & Events Center (utils/events.js), and the job a student is working towards.
require('./events_schema')(db);
ensureColumn('students', 'target_role', "TEXT NOT NULL DEFAULT ''");

// Ensure every student has a visibility row without overwriting any existing
// rows. A missing row is created private (BUG-038).
db.exec(`
  INSERT OR IGNORE INTO student_profile_visibility
    (student_id, show_to_recruiters, allow_resume_download, allow_contact_enquiry, officer_approved)
  SELECT user_id, 0, 0, 0, 0 FROM students;
`);

require('./ai_schema')(db);

// Demonstration records. The seed script's accounts and the "(Demo drive)"
// listings are marked once, when the columns are first added; everything
// registered or posted from then on starts unmarked.
require('./demo_records')(db);

// MESKC CONNECT, the student community (utils/community).
require('./community_schema')(db);

module.exports = db;
