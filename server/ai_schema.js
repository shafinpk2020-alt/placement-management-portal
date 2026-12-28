'use strict';
/**
 * Tables for the AI service: the switch and limits, what was used, and which
 * students agreed to it. Called once by db.js.
 *
 * ai_usage keeps counts, tokens and an estimated cost. It never holds a prompt,
 * an answer or anything else a student wrote.
 */
module.exports = function createAiTables(db) {
  const isNew = !db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'ai_settings'").get();
  db.exec(`
  CREATE TABLE IF NOT EXISTS ai_settings (
    id                   INTEGER PRIMARY KEY CHECK (id = 1),
    enabled              INTEGER NOT NULL DEFAULT 1,
    student_daily_limit  INTEGER NOT NULL DEFAULT 80,
    portal_daily_limit   INTEGER NOT NULL DEFAULT 2000,
    monthly_budget_usd   REAL NOT NULL DEFAULT 20,
    updated_by           INTEGER REFERENCES users(id) ON DELETE SET NULL,
    updated_at           TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS ai_usage (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id        INTEGER REFERENCES users(id) ON DELETE SET NULL,
    feature        TEXT NOT NULL,
    provider       TEXT NOT NULL,
    model          TEXT NOT NULL,
    outcome        TEXT NOT NULL DEFAULT 'pending',
    input_tokens   INTEGER,
    output_tokens  INTEGER,
    cost_usd       REAL,
    duration_ms    INTEGER,
    created_at     TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_ai_usage_time ON ai_usage(created_at);
  CREATE INDEX IF NOT EXISTS idx_ai_usage_user ON ai_usage(user_id, created_at);
  CREATE TABLE IF NOT EXISTS ai_consent (
    student_id  INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    agreed      INTEGER NOT NULL DEFAULT 0,
    provider    TEXT NOT NULL DEFAULT '',
    version     INTEGER NOT NULL DEFAULT 1,
    updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS resume_analyses (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    source       TEXT NOT NULL,
    source_name  TEXT NOT NULL DEFAULT '',
    job_title    TEXT NOT NULL DEFAULT '',
    drive_id     INTEGER REFERENCES drives(id) ON DELETE SET NULL,
    score        INTEGER NOT NULL,
    job_score    INTEGER,
    result_json  TEXT NOT NULL,
    created_at   TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_resume_analyses_student ON resume_analyses(student_id, id);
  `);
  if (isNew) {
    // Mock interview settings held the only AI switch until now. Off stays off.
    const old = db.prepare('SELECT enable_ai_api FROM mock_interview_settings WHERE id = 1').get();
    db.prepare('INSERT OR IGNORE INTO ai_settings (id, enabled) VALUES (1, ?)').run(old && Number(old.enable_ai_api) === 0 ? 0 : 1);
  }
};
