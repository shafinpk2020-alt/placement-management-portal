'use strict';
/**
 * Tables of MESKC CONNECT, the student community. Called once by db.js.
 *
 * Only new tables are added; no existing table is changed. People, profiles,
 * photos, events, notifications, announcements and the staff activity log are
 * the portal's own and are referred to, never copied.
 *
 * What someone wrote goes with their account (ON DELETE CASCADE). A reply to a
 * comment that is gone stays, one level up (ON DELETE SET NULL).
 */
const CHANNELS = [
  ['general', 'General Community', 'General Discussion', 'users', 'Introductions, campus life and everything that fits nowhere else.'],
  ['careers', 'Job & Career', 'Job & Career', 'briefcase', 'Career choices, applications, interviews and working life.'],
  ['projects', 'Project Development', 'Project Ideas', 'rocket', 'Project ideas, team building and technical help while you build.'],
  ['cybersecurity', 'Cybersecurity', 'Cybersecurity', 'shield', 'Security news, labs, capture the flag and safe practice.'],
  ['ai-ml', 'AI & Machine Learning', 'AI & Machine Learning', 'brain', 'Models, data, papers and applied machine learning.'],
  ['academic-help', 'Academic Help', 'Academic Discussions', 'cap', 'Ask about a subject, share notes and study together.'],
  ['internships', 'Internship & Placement', 'Internship Opportunities', 'target', 'Internship openings, placement preparation and drive experiences.'],
  ['innovation', 'Innovation & Startups', 'Innovation & Startup Ideas', 'lightbulb', 'Startup ideas, prototypes and founders looking for a team.'],
  ['showcase', 'Achievements & Showcase', 'Achievements', 'trophy', 'Finished projects, certificates, prizes and good news.']
];

module.exports = function createCommunityTables(db) {
  const isNew = !db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'community_channels'").get();

  db.transaction(() => {
    db.exec(`
    -- A student is in the community only after joining it. Left or suspended people keep their row.
    CREATE TABLE IF NOT EXISTS community_members (
      user_id              INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      joined_at            TEXT NOT NULL DEFAULT (datetime('now')),
      left_at              TEXT,
      headline             TEXT NOT NULL DEFAULT '',
      allow_messages       TEXT NOT NULL DEFAULT 'everyone' CHECK (allow_messages IN ('everyone','connections','nobody')),
      show_online          INTEGER NOT NULL DEFAULT 1 CHECK (show_online IN (0, 1)),
      show_links           INTEGER NOT NULL DEFAULT 1 CHECK (show_links IN (0, 1)),
      show_ranking         INTEGER NOT NULL DEFAULT 1 CHECK (show_ranking IN (0, 1)),
      notify_comments      INTEGER NOT NULL DEFAULT 1 CHECK (notify_comments IN (0, 1)),
      notify_likes         INTEGER NOT NULL DEFAULT 1 CHECK (notify_likes IN (0, 1)),
      notify_mentions      INTEGER NOT NULL DEFAULT 1 CHECK (notify_mentions IN (0, 1)),
      notify_connections   INTEGER NOT NULL DEFAULT 1 CHECK (notify_connections IN (0, 1)),
      notify_projects      INTEGER NOT NULL DEFAULT 1 CHECK (notify_projects IN (0, 1)),
      notify_messages      INTEGER NOT NULL DEFAULT 1 CHECK (notify_messages IN (0, 1)),
      notify_groups        INTEGER NOT NULL DEFAULT 1 CHECK (notify_groups IN (0, 1)),
      notify_announcements INTEGER NOT NULL DEFAULT 1 CHECK (notify_announcements IN (0, 1)),
      suspended_at         TEXT,
      suspended_until      TEXT,
      suspended_reason     TEXT NOT NULL DEFAULT '',
      suspended_by         INTEGER REFERENCES users(id) ON DELETE SET NULL,
      warnings             INTEGER NOT NULL DEFAULT 0,
      last_seen_at         TEXT
    );

    CREATE TABLE IF NOT EXISTS community_moderators (
      user_id      INTEGER PRIMARY KEY REFERENCES community_members(user_id) ON DELETE CASCADE,
      appointed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at   TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- One row per pair, whoever asked: low_id is always the smaller id.
    CREATE TABLE IF NOT EXISTS community_connections (
      low_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      high_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      requested_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status       TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted')),
      created_at   TEXT NOT NULL DEFAULT (datetime('now')),
      accepted_at  TEXT,
      PRIMARY KEY (low_id, high_id),
      CHECK (low_id < high_id),
      CHECK (requested_by IN (low_id, high_id))
    );

    CREATE TABLE IF NOT EXISTS community_blocks (
      blocker_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      blocked_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (blocker_id, blocked_id),
      CHECK (blocker_id <> blocked_id)
    );

    CREATE TABLE IF NOT EXISTS community_channels (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      slug        TEXT NOT NULL UNIQUE,
      name        TEXT NOT NULL UNIQUE COLLATE NOCASE,
      category    TEXT NOT NULL,
      icon        TEXT NOT NULL DEFAULT 'chat',
      description TEXT NOT NULL DEFAULT '',
      post_policy TEXT NOT NULL DEFAULT 'everyone' CHECK (post_policy IN ('everyone','moderators')),
      is_active   INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
      sort_order  INTEGER NOT NULL DEFAULT 0,
      created_by  INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at  TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Channels a student follows.
    CREATE TABLE IF NOT EXISTS community_memberships (
      channel_id INTEGER NOT NULL REFERENCES community_channels(id) ON DELETE CASCADE,
      user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (channel_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS community_projects (
      id                INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_id          INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title             TEXT NOT NULL,
      summary           TEXT NOT NULL DEFAULT '',
      description       TEXT NOT NULL,
      category          TEXT NOT NULL,
      difficulty        TEXT NOT NULL CHECK (difficulty IN ('beginner','intermediate','advanced')),
      team_size         INTEGER NOT NULL CHECK (team_size BETWEEN 1 AND 20),
      github_url        TEXT NOT NULL DEFAULT '',
      stage             TEXT NOT NULL DEFAULT 'open' CHECK (stage IN ('open','in_progress','completed','closed')),
      applications_open INTEGER NOT NULL DEFAULT 1 CHECK (applications_open IN (0, 1)),
      progress          INTEGER NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
      outcome           TEXT NOT NULL DEFAULT '',
      completed_at      TEXT,
      status            TEXT NOT NULL DEFAULT 'visible' CHECK (status IN ('visible','removed')),
      removed_reason    TEXT NOT NULL DEFAULT '',
      created_at        TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at        TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS community_project_skills (
      project_id INTEGER NOT NULL REFERENCES community_projects(id) ON DELETE CASCADE,
      skill      TEXT NOT NULL,
      canonical  TEXT NOT NULL,
      PRIMARY KEY (project_id, canonical)
    );

    CREATE TABLE IF NOT EXISTS community_project_links (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL REFERENCES community_projects(id) ON DELETE CASCADE,
      label      TEXT NOT NULL DEFAULT '',
      url        TEXT NOT NULL,
      UNIQUE (project_id, url)
    );

    -- One request per student and project, so asking twice is impossible.
    CREATE TABLE IF NOT EXISTS community_project_applications (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL REFERENCES community_projects(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      message    TEXT NOT NULL DEFAULT '',
      status     TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','declined','withdrawn')),
      reply      TEXT NOT NULL DEFAULT '',
      decided_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      decided_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (project_id, student_id)
    );

    -- Past members keep their row, with left_at set: it is their collaboration history.
    CREATE TABLE IF NOT EXISTS community_project_members (
      project_id          INTEGER NOT NULL REFERENCES community_projects(id) ON DELETE CASCADE,
      user_id             INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role                TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner','member')),
      -- Their copy in the verified Project showcase, so it is added once.
      showcase_project_id INTEGER REFERENCES student_projects(id) ON DELETE SET NULL,
      joined_at           TEXT NOT NULL DEFAULT (datetime('now')),
      left_at             TEXT,
      PRIMARY KEY (project_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS community_project_updates (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL REFERENCES community_projects(id) ON DELETE CASCADE,
      author_id  INTEGER REFERENCES users(id) ON DELETE SET NULL,
      body       TEXT NOT NULL,
      progress   INTEGER NOT NULL CHECK (progress BETWEEN 0 AND 100),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS community_posts (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      author_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      channel_id      INTEGER NOT NULL REFERENCES community_channels(id) ON DELETE RESTRICT,
      category        TEXT NOT NULL,
      title           TEXT NOT NULL DEFAULT '',
      body            TEXT NOT NULL DEFAULT '',
      link_url        TEXT NOT NULL DEFAULT '',
      project_id      INTEGER REFERENCES community_projects(id) ON DELETE SET NULL,
      is_share        INTEGER NOT NULL DEFAULT 0 CHECK (is_share IN (0, 1)),
      shared_post_id  INTEGER REFERENCES community_posts(id) ON DELETE SET NULL,
      is_announcement INTEGER NOT NULL DEFAULT 0 CHECK (is_announcement IN (0, 1)),
      is_pinned       INTEGER NOT NULL DEFAULT 0 CHECK (is_pinned IN (0, 1)),
      comments_locked INTEGER NOT NULL DEFAULT 0 CHECK (comments_locked IN (0, 1)),
      status          TEXT NOT NULL DEFAULT 'visible' CHECK (status IN ('visible','removed')),
      removed_reason  TEXT NOT NULL DEFAULT '',
      removed_by      INTEGER REFERENCES users(id) ON DELETE SET NULL,
      removed_at      TEXT,
      edited_at       TEXT,
      created_at      TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS community_post_tags (
      post_id INTEGER NOT NULL REFERENCES community_posts(id) ON DELETE CASCADE,
      tag     TEXT NOT NULL,
      PRIMARY KEY (post_id, tag)
    );

    CREATE TABLE IF NOT EXISTS community_post_views (
      post_id    INTEGER NOT NULL REFERENCES community_posts(id) ON DELETE CASCADE,
      user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (post_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS community_comments (
      id             INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id        INTEGER NOT NULL REFERENCES community_posts(id) ON DELETE CASCADE,
      parent_id      INTEGER REFERENCES community_comments(id) ON DELETE SET NULL,
      author_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body           TEXT NOT NULL,
      is_helpful     INTEGER NOT NULL DEFAULT 0 CHECK (is_helpful IN (0, 1)),
      status         TEXT NOT NULL DEFAULT 'visible' CHECK (status IN ('visible','deleted','removed')),
      removed_reason TEXT NOT NULL DEFAULT '',
      edited_at      TEXT,
      created_at     TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Who a post or a comment names with @.
    CREATE TABLE IF NOT EXISTS community_mentions (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      post_id    INTEGER REFERENCES community_posts(id) ON DELETE CASCADE,
      comment_id INTEGER REFERENCES community_comments(id) ON DELETE CASCADE,
      UNIQUE (user_id, post_id),
      UNIQUE (user_id, comment_id),
      CHECK ((post_id IS NULL) <> (comment_id IS NULL))
    );

    CREATE TABLE IF NOT EXISTS community_likes (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      post_id    INTEGER REFERENCES community_posts(id) ON DELETE CASCADE,
      comment_id INTEGER REFERENCES community_comments(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (user_id, post_id),
      UNIQUE (user_id, comment_id),
      CHECK ((post_id IS NULL) <> (comment_id IS NULL))
    );

    CREATE TABLE IF NOT EXISTS community_bookmarks (
      user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      post_id    INTEGER NOT NULL REFERENCES community_posts(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, post_id)
    );

    CREATE TABLE IF NOT EXISTS community_polls (
      post_id   INTEGER PRIMARY KEY REFERENCES community_posts(id) ON DELETE CASCADE,
      multiple  INTEGER NOT NULL DEFAULT 0 CHECK (multiple IN (0, 1)),
      closes_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS community_poll_options (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id    INTEGER NOT NULL REFERENCES community_polls(post_id) ON DELETE CASCADE,
      label      TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      UNIQUE (post_id, label)
    );
    CREATE TABLE IF NOT EXISTS community_poll_votes (
      option_id  INTEGER NOT NULL REFERENCES community_poll_options(id) ON DELETE CASCADE,
      user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (option_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS community_conversations (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      kind            TEXT NOT NULL CHECK (kind IN ('direct','group','project','community')),
      title           TEXT NOT NULL DEFAULT '',
      -- 'smaller id:larger id', so two people always share one conversation.
      direct_key      TEXT UNIQUE,
      project_id      INTEGER UNIQUE REFERENCES community_projects(id) ON DELETE CASCADE,
      created_by      INTEGER REFERENCES users(id) ON DELETE SET NULL,
      last_message_at TEXT,
      created_at      TEXT NOT NULL DEFAULT (datetime('now')),
      CHECK ((kind = 'direct') = (direct_key IS NOT NULL)),
      CHECK ((kind = 'project') = (project_id IS NOT NULL))
    );

    CREATE TABLE IF NOT EXISTS community_conversation_members (
      conversation_id INTEGER NOT NULL REFERENCES community_conversations(id) ON DELETE CASCADE,
      user_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role            TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner','member')),
      is_muted        INTEGER NOT NULL DEFAULT 0 CHECK (is_muted IN (0, 1)),
      last_read_id    INTEGER NOT NULL DEFAULT 0,
      joined_at       TEXT NOT NULL DEFAULT (datetime('now')),
      left_at         TEXT,
      PRIMARY KEY (conversation_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS community_messages (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      conversation_id INTEGER NOT NULL REFERENCES community_conversations(id) ON DELETE CASCADE,
      -- Empty for a line written by the portal, such as "Asha joined the team".
      sender_id       INTEGER REFERENCES users(id) ON DELETE CASCADE,
      body            TEXT NOT NULL DEFAULT '',
      reply_to_id     INTEGER REFERENCES community_messages(id) ON DELETE SET NULL,
      -- Chosen by the sender's browser: the same message sent twice is stored once.
      client_id       TEXT,
      deleted_at      TEXT,
      created_at      TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (sender_id, client_id)
    );

    CREATE TABLE IF NOT EXISTS community_reactions (
      message_id INTEGER NOT NULL REFERENCES community_messages(id) ON DELETE CASCADE,
      user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      emoji      TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (message_id, user_id, emoji)
    );

    -- A file belongs to nothing while its author is still writing, then to exactly one thing.
    CREATE TABLE IF NOT EXISTS community_files (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      uploader_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      post_id       INTEGER REFERENCES community_posts(id) ON DELETE CASCADE,
      project_id    INTEGER REFERENCES community_projects(id) ON DELETE CASCADE,
      message_id    INTEGER REFERENCES community_messages(id) ON DELETE CASCADE,
      file_name     TEXT NOT NULL UNIQUE,
      original_name TEXT NOT NULL,
      mime          TEXT NOT NULL,
      size          INTEGER NOT NULL,
      width         INTEGER,
      height        INTEGER,
      created_at    TEXT NOT NULL DEFAULT (datetime('now')),
      CHECK ((post_id IS NOT NULL) + (project_id IS NOT NULL) + (message_id IS NOT NULL) <= 1)
    );

    CREATE TABLE IF NOT EXISTS community_reports (
      id             INTEGER PRIMARY KEY AUTOINCREMENT,
      reporter_id    INTEGER REFERENCES users(id) ON DELETE SET NULL,
      target_type    TEXT NOT NULL CHECK (target_type IN ('post','comment','project','message','member')),
      target_id      INTEGER NOT NULL,
      target_user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      reason         TEXT NOT NULL CHECK (reason IN ('spam','harassment','inappropriate','misinformation','impersonation','other')),
      note           TEXT NOT NULL DEFAULT '',
      -- The words as they were when reported, in case they are edited or deleted.
      excerpt        TEXT NOT NULL DEFAULT '',
      status         TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','actioned','dismissed')),
      outcome        TEXT NOT NULL DEFAULT '',
      handled_by     INTEGER REFERENCES users(id) ON DELETE SET NULL,
      handled_at     TEXT,
      created_at     TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Points, one row each time they are earned. The unique key makes repeats impossible.
    CREATE TABLE IF NOT EXISTS community_reputation (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      reason      TEXT NOT NULL CHECK (reason IN ('resource','discussion','helpful','team_join','project_complete')),
      points      INTEGER NOT NULL CHECK (points > 0),
      source_type TEXT NOT NULL CHECK (source_type IN ('post','comment','project')),
      source_id   INTEGER NOT NULL,
      given_by    INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at  TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (user_id, reason, source_type, source_id)
    );

    CREATE INDEX IF NOT EXISTS idx_cm_conn_high     ON community_connections(high_id, status);
    CREATE INDEX IF NOT EXISTS idx_cm_conn_low      ON community_connections(low_id, status);
    CREATE INDEX IF NOT EXISTS idx_cm_blocked       ON community_blocks(blocked_id);
    CREATE INDEX IF NOT EXISTS idx_cm_follow_user   ON community_memberships(user_id);
    CREATE INDEX IF NOT EXISTS idx_cm_proj_list     ON community_projects(status, stage, created_at);
    CREATE INDEX IF NOT EXISTS idx_cm_proj_owner    ON community_projects(owner_id);
    CREATE INDEX IF NOT EXISTS idx_cm_proj_skill    ON community_project_skills(canonical);
    CREATE INDEX IF NOT EXISTS idx_cm_proj_app      ON community_project_applications(project_id, status);
    CREATE INDEX IF NOT EXISTS idx_cm_proj_app_stu  ON community_project_applications(student_id, status);
    CREATE INDEX IF NOT EXISTS idx_cm_proj_mem      ON community_project_members(user_id, left_at);
    CREATE INDEX IF NOT EXISTS idx_cm_proj_upd      ON community_project_updates(project_id, id);
    CREATE INDEX IF NOT EXISTS idx_cm_post_feed     ON community_posts(status, created_at);
    CREATE INDEX IF NOT EXISTS idx_cm_post_channel  ON community_posts(channel_id, status, id);
    CREATE INDEX IF NOT EXISTS idx_cm_post_author   ON community_posts(author_id, id);
    CREATE INDEX IF NOT EXISTS idx_cm_post_shared   ON community_posts(shared_post_id);
    CREATE INDEX IF NOT EXISTS idx_cm_post_project  ON community_posts(project_id);
    CREATE INDEX IF NOT EXISTS idx_cm_tag           ON community_post_tags(tag, post_id);
    CREATE INDEX IF NOT EXISTS idx_cm_comment_post  ON community_comments(post_id, status, id);
    CREATE INDEX IF NOT EXISTS idx_cm_comment_user  ON community_comments(author_id, id);
    CREATE INDEX IF NOT EXISTS idx_cm_comment_reply ON community_comments(parent_id);
    CREATE INDEX IF NOT EXISTS idx_cm_mention_post  ON community_mentions(post_id);
    CREATE INDEX IF NOT EXISTS idx_cm_mention_com   ON community_mentions(comment_id);
    CREATE INDEX IF NOT EXISTS idx_cm_like_post     ON community_likes(post_id);
    CREATE INDEX IF NOT EXISTS idx_cm_like_comment  ON community_likes(comment_id);
    CREATE INDEX IF NOT EXISTS idx_cm_saved_post    ON community_bookmarks(post_id);
    CREATE INDEX IF NOT EXISTS idx_cm_vote_user     ON community_poll_votes(user_id);
    CREATE INDEX IF NOT EXISTS idx_cm_conv_member   ON community_conversation_members(user_id, left_at);
    CREATE INDEX IF NOT EXISTS idx_cm_msg_conv      ON community_messages(conversation_id, id);
    CREATE INDEX IF NOT EXISTS idx_cm_msg_reply     ON community_messages(reply_to_id);
    CREATE INDEX IF NOT EXISTS idx_cm_file_post     ON community_files(post_id);
    CREATE INDEX IF NOT EXISTS idx_cm_file_project  ON community_files(project_id);
    CREATE INDEX IF NOT EXISTS idx_cm_file_message  ON community_files(message_id);
    CREATE INDEX IF NOT EXISTS idx_cm_file_owner    ON community_files(uploader_id);
    CREATE INDEX IF NOT EXISTS idx_cm_report_open   ON community_reports(status, id);
    CREATE INDEX IF NOT EXISTS idx_cm_report_target ON community_reports(target_type, target_id);
    CREATE UNIQUE INDEX IF NOT EXISTS uq_cm_report  ON community_reports(reporter_id, target_type, target_id) WHERE status = 'open';
    CREATE INDEX IF NOT EXISTS idx_cm_rep_user      ON community_reputation(user_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_cm_rep_source    ON community_reputation(source_type, source_id);
    CREATE INDEX IF NOT EXISTS idx_cm_notes         ON notifications(user_id, category, is_read);
    CREATE INDEX IF NOT EXISTS idx_cm_audit         ON officer_activity_logs(entity_type, id);
    `);

    // The starting channels and the one community chat, added only when the
    // tables are first made, so an admin's changes are never undone.
    if (isNew) {
      const add = db.prepare('INSERT INTO community_channels (slug, name, category, icon, description, sort_order) VALUES (?, ?, ?, ?, ?, ?)');
      CHANNELS.forEach(([slug, name, category, icon, description], i) => add.run(slug, name, category, icon, description, i + 1));
      db.prepare("INSERT INTO community_conversations (kind, title) VALUES ('community', 'Community chat')").run();
    }
  })();
};
module.exports.CHANNELS = CHANNELS;
