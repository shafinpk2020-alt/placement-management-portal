'use strict';
const express = require('express');
const fs = require('fs');
const path = require('path');
const db = require('../db');
const { requireAuth, requireRole, requirePermission } = require('../middleware/auth');
const { checkBody, cleanText } = require('../utils/validate');
const { careerPdfUpload } = require('../middleware/upload');
const { notifyRole } = require('../utils/notify');
const { logActivity } = require('../utils/activity');
const { buildResumePdf, buildResumeDocx } = require('../utils/resumeDoc');
const { TEMPLATES } = require('../../public/js/shared/resume_ats.js');
const { refreshStudentRecommendations, buildStudentProfile } = require('../utils/recommender');
const { matchRoadmap, canMatch, departmentList } = require('../utils/roadmapMatch');
const roadmapProgress = require('../utils/roadmapProgress');
const { DEPARTMENTS } = require('../config');

const router = express.Router();
router.use(requireAuth);

const isStaff = (u) => u && (u.role === 'admin' || u.role === 'officer');

const publishedFilter = (alias = '') => {
  const p = alias ? `${alias}.` : '';
  return `((${p}status = 'published' OR (${p}status = 'scheduled' AND ${p}publish_at IS NOT NULL AND ${p}publish_at <= datetime('now'))) AND ${p}is_visible = 1)`;
};
const PUBLISHED_FILTER = publishedFilter();

function safeHttpUrl(url) {
  if (!url) return null;
  const s = String(url).trim();
  if (!s) return null;
  try {
    const parsed = new URL(s);
    if (!['http:', 'https:'].includes(parsed.protocol)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function parseJsonArr(raw) {
  if (Array.isArray(raw)) return raw;
  try {
    const parsed = JSON.parse(raw || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function slugify(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

function maybeUploadCareerPdf(req, res, next) {
  const ct = req.headers['content-type'] || '';
  if (ct.includes('multipart/form-data')) {
    careerPdfUpload(req, res, (err) => {
      if (err) return res.status(400).json({ error: err.message });
      next();
    });
  } else {
    next();
  }
}

/* ==========================================================================
   Student Career Guidance Dashboard Summary
   ========================================================================== */
router.get('/dashboard', (req, res) => {
  const recommended = db.prepare(`
    SELECT id, title, summary, content_type, category, skill_level, resource_format, external_url, file_name, publish_at, created_at
    FROM career_resources
    WHERE ${PUBLISHED_FILTER} AND is_recommended = 1
    ORDER BY updated_at DESC LIMIT 6
  `).all();

  const recentResources = db.prepare(`
    SELECT id, title, summary, content_type, category, skill_level, resource_format, external_url, file_name, publish_at, created_at
    FROM career_resources
    WHERE ${PUBLISHED_FILTER}
    ORDER BY COALESCE(publish_at, created_at) DESC LIMIT 8
  `).all();

  const recentLinks = db.prepare(`
    SELECT * FROM learning_links
    WHERE ((status = 'published' OR (status = 'scheduled' AND publish_date IS NOT NULL AND publish_date <= date('now'))) AND is_visible = 1)
    ORDER BY is_recommended DESC, created_at DESC LIMIT 8
  `).all();

  const roadmaps = db.prepare(`
    SELECT id, title, slug, role_track, summary, difficulty, estimated_weeks, steps_json, departments
    FROM career_roadmaps
    WHERE ${PUBLISHED_FILTER}
    ORDER BY id ASC
  `).all().map(r => ({ ...r, steps: parseJsonArr(r.steps_json) }));
  addMatches(req.user, roadmaps);
  if (req.user.role === 'student') roadmapProgress.addProgress(req.user.id, roadmaps);

  const interviewHighlights = db.prepare(`
    SELECT id, title, guide_type, category, question, sample_answer, content, difficulty
    FROM interview_guides
    WHERE ${PUBLISHED_FILTER}
    ORDER BY created_at DESC LIMIT 6
  `).all();

  const careerAnnouncements = db.prepare(`
    SELECT a.*, u.name AS author, u.role AS author_role
    FROM announcements a
    LEFT JOIN users u ON u.id = a.author_id
    WHERE a.category = 'career'
    ORDER BY a.pinned DESC, a.created_at DESC LIMIT 6
  `).all();

  const resume = req.user.role === 'student'
    ? db.prepare('SELECT id, COALESCE(template_style, template) AS template, headline, updated_at FROM resume_records WHERE student_id = ?').get(req.user.id)
    : null;

  res.json({
    recommended_resources: recommended,
    recent_resources: recentResources,
    learning_links: recentLinks,
    roadmaps,
    interview_highlights: interviewHighlights,
    career_announcements: careerAnnouncements,
    resume_status: resume
  });
});

/* ==========================================================================
   A student's own progress: saved items, read / ready marks, written answers
   ========================================================================== */
const PROGRESS_TABLES = { guide: 'interview_guides', resource: 'career_resources' };
const PROGRESS_STATUS = ['', 'learning', 'done'];
const forgetProgress = db.prepare('DELETE FROM career_progress WHERE kind = ? AND item_id = ?');

router.get('/progress', requireRole('student'), (req, res) => {
  res.json({
    items: db.prepare('SELECT kind, item_id, saved, status, note, updated_at FROM career_progress WHERE student_id = ?').all(req.user.id)
  });
});

/** Changes only the fields that are sent: saved, status, note. */
router.put('/progress/:kind/:id', requireRole('student'), (req, res) => {
  const { kind } = req.params;
  const table = Object.hasOwn(PROGRESS_TABLES, kind) ? PROGRESS_TABLES[kind] : null;
  const item = table && db.prepare(`SELECT id FROM ${table} WHERE id = ? AND ${PUBLISHED_FILTER}`).get(req.params.id);
  if (!item) return res.status(404).json({ error: 'This item is no longer available.' });

  const b = req.body || {};
  if (b.saved !== undefined && typeof b.saved !== 'boolean') return res.status(400).json({ error: 'Saved must be true or false.' });
  if (b.status !== undefined && !PROGRESS_STATUS.includes(b.status)) return res.status(400).json({ error: 'Status must be learning, done or blank.' });
  const note = cleanText(b.note, 'Your answer', 3000);
  if (note.error) return res.status(400).json({ error: note.error });

  const now = db.prepare('SELECT saved, status, note FROM career_progress WHERE student_id = ? AND kind = ? AND item_id = ?')
    .get(req.user.id, kind, item.id) || { saved: 0, status: '', note: '' };
  const next = {
    saved: b.saved === undefined ? now.saved : Number(b.saved),
    status: b.status === undefined ? now.status : b.status,
    note: b.note === undefined ? now.note : note.value
  };
  db.prepare(`
    INSERT INTO career_progress (student_id, kind, item_id, saved, status, note) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT (student_id, kind, item_id)
    DO UPDATE SET saved = excluded.saved, status = excluded.status, note = excluded.note, updated_at = datetime('now')
  `).run(req.user.id, kind, item.id, next.saved, next.status, next.note);
  res.json({ item: { kind, item_id: item.id, ...next } });
});

/* ==========================================================================
   Career Development Resources
   ========================================================================== */
router.get('/resources', (req, res) => {
  const { q, content_type, category, skill_level, resource_format, status } = req.query;
  const where = [];
  const params = [];

  if (!isStaff(req.user)) {
    where.push(publishedFilter('r'));
  } else if (status) {
    where.push('r.status = ?');
    params.push(status);
  }

  if (content_type) { where.push('r.content_type = ?'); params.push(content_type); }
  if (category)     { where.push('r.category = ?');     params.push(category); }
  if (skill_level)  { where.push('r.skill_level = ?');  params.push(skill_level); }
  if (resource_format) { where.push('r.resource_format = ?'); params.push(resource_format); }
  if (q) {
    where.push('(r.title LIKE ? OR r.summary LIKE ? OR r.category LIKE ? OR r.content LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }

  const rows = db.prepare(`
    SELECT r.*, u.name AS author_name
    FROM career_resources r
    LEFT JOIN users u ON u.id = r.created_by
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY r.is_recommended DESC, COALESCE(r.publish_at, r.created_at) DESC, r.id DESC
    LIMIT 300
  `).all(...params);

  const categories = db.prepare(
    'SELECT DISTINCT category FROM career_resources ORDER BY category ASC'
  ).all().map(x => x.category);

  res.json({ resources: rows, categories });
});

router.get('/resources/:id', (req, res) => {
  const r = db.prepare(`
    SELECT r.*, u.name AS author_name
    FROM career_resources r
    LEFT JOIN users u ON u.id = r.created_by
    WHERE r.id = ?
  `).get(req.params.id);

  if (!r) return res.status(404).json({ error: 'Resource not found.' });
  const publishedNow = r.is_visible === 1 && (r.status === 'published' || (r.status === 'scheduled' && r.publish_at && r.publish_at <= new Date().toISOString().replace('T', ' ').slice(0, 19)));
  if (!isStaff(req.user) && !publishedNow) {
    return res.status(403).json({ error: 'This resource is not currently published.' });
  }
  if (req.user.role === 'student') {
    db.prepare('UPDATE career_resources SET views_count = views_count + 1 WHERE id = ?').run(r.id);
    r.views_count += 1;
  }
  res.json({ resource: r });
});

router.get('/resources/:id/file', (req, res) => {
  const r = db.prepare('SELECT * FROM career_resources WHERE id = ?').get(req.params.id);
  if (!r || !r.file_path) return res.status(404).json({ error: 'No PDF attached to this resource.' });
  const publishedNow = r.is_visible === 1 && (r.status === 'published' || (r.status === 'scheduled' && r.publish_at && r.publish_at <= new Date().toISOString().replace('T', ' ').slice(0, 19)));
  if (!isStaff(req.user) && !publishedNow) {
    return res.status(403).json({ error: 'This document is not published.' });
  }
  if (!fs.existsSync(r.file_path)) {
    return res.status(404).json({ error: 'Attached file is missing on server.' });
  }
  res.download(r.file_path, r.file_name || path.basename(r.file_path));
});

const LEVELS = ['Beginner', 'Intermediate', 'Advanced'];
const RESOURCE_TYPES = ['article', 'instructions', 'interview_guide', 'technical', 'communication', 'aptitude', 'gd_tips', 'job_application', 'professional_dev', 'announcement'];
const RESOURCE_FORMATS = ['Article', 'Video', 'YouTube', 'PDF', 'Course', 'Website'];

const resourceBody = checkBody({
  text: ['title', 'summary', 'content', 'content_type', 'category', 'skill_level', 'resource_format', 'external_url', 'publish_at']
});

router.post('/resources', requirePermission('manage_career_resources'), maybeUploadCareerPdf, resourceBody, (req, res) => {
  const b = req.body || {};
  if (!b.title || !String(b.title).trim()) {
    return res.status(400).json({ error: 'Resource title is required.' });
  }
  const allowedTypes = RESOURCE_TYPES;
  const contentType = allowedTypes.includes(b.content_type) ? b.content_type : 'article';
  const skillLevel = ['Beginner', 'Intermediate', 'Advanced'].includes(b.skill_level) ? b.skill_level : 'Beginner';
  const format = RESOURCE_FORMATS.includes(b.resource_format)
    ? b.resource_format
    : (req.file ? 'PDF' : 'Article');
  const status = ['draft', 'published', 'scheduled'].includes(b.status) ? b.status : 'published';
  const isVisible = b.is_visible === false || b.is_visible === 'false' || b.is_visible === '0' || b.is_visible === 0 ? 0 : 1;
  const isRec = b.is_recommended === true || b.is_recommended === 'true' || b.is_recommended === '1' || b.is_recommended === 1 ? 1 : 0;

  let externalUrl = null;
  if (b.external_url && String(b.external_url).trim()) {
    externalUrl = safeHttpUrl(b.external_url);
    if (!externalUrl) return res.status(400).json({ error: 'External URL must be a valid http(s) address.' });
  }

  const publishAt = status === 'scheduled' && b.publish_at
    ? b.publish_at.replace('T', ' ').slice(0, 19)
    : (status === 'published' ? new Date().toISOString().replace('T', ' ').slice(0, 19) : null);

  const info = db.prepare(`
    INSERT INTO career_resources (
      title, summary, content, content_type, category, skill_level, resource_format,
      external_url, file_path, file_name, file_size, is_recommended, status, is_visible,
      publish_at, created_by, updated_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    b.title.trim(),
    b.summary ? String(b.summary).trim() : null,
    b.content ? String(b.content) : null,
    contentType,
    (b.category || 'General').trim(),
    skillLevel,
    format,
    externalUrl,
    req.file ? req.file.path : null,
    req.file ? req.file.originalname : null,
    req.file ? req.file.size : null,
    isRec,
    status,
    isVisible,
    publishAt,
    req.user.id,
    req.user.id
  );

  const id = info.lastInsertRowid;
  logActivity(req.user, 'create_resource', 'career_resource', id,
    `Created career resource "${b.title.trim()}" (${status})`);

  if (status === 'published' && isVisible === 1) {
    notifyRole('student', `New Career Resource: ${b.title.trim()}`,
      b.summary || `New ${contentType.replace('_', ' ')} material published in Career Guidance.`, '#/career/resources');
  }

  res.status(201).json({
    id,
    resource: db.prepare('SELECT * FROM career_resources WHERE id = ?').get(id),
    message: status === 'published' ? 'Resource published.' : 'Resource saved.'
  });
});

router.put('/resources/:id', requirePermission('manage_career_resources'), maybeUploadCareerPdf, resourceBody,
  checkBody({ choices: { content_type: RESOURCE_TYPES, skill_level: LEVELS, resource_format: RESOURCE_FORMATS } }), (req, res) => {
  const existing = db.prepare('SELECT * FROM career_resources WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Resource not found.' });

  const b = req.body || {};
  const title = b.title ? String(b.title).trim() : existing.title;
  if (!title) return res.status(400).json({ error: 'Resource title is required.' });

  let externalUrl = existing.external_url;
  if (Object.prototype.hasOwnProperty.call(b, 'external_url')) {
    if (!b.external_url || !String(b.external_url).trim()) {
      externalUrl = null;
    } else {
      externalUrl = safeHttpUrl(b.external_url);
      if (!externalUrl) return res.status(400).json({ error: 'External URL must be a valid http(s) address.' });
    }
  }

  const nextStatus = ['draft', 'published', 'scheduled'].includes(b.status) ? b.status : existing.status;
  const nextVisible = b.is_visible !== undefined
    ? (b.is_visible === false || b.is_visible === 'false' || b.is_visible === '0' || b.is_visible === 0 ? 0 : 1)
    : existing.is_visible;
  const nextRec = b.is_recommended !== undefined
    ? (b.is_recommended === true || b.is_recommended === 'true' || b.is_recommended === '1' || b.is_recommended === 1 ? 1 : 0)
    : existing.is_recommended;

  let filePath = existing.file_path;
  let fileName = existing.file_name;
  let fileSize = existing.file_size;
  if (req.file) {
    if (existing.file_path) fs.promises.unlink(existing.file_path).catch(() => {});
    filePath = req.file.path;
    fileName = req.file.originalname;
    fileSize = req.file.size;
  }

  const publishAt = nextStatus === 'scheduled' && b.publish_at
    ? b.publish_at.replace('T', ' ').slice(0, 19)
    : (nextStatus === 'published' ? (existing.publish_at || new Date().toISOString().replace('T', ' ').slice(0, 19)) : existing.publish_at);

  db.prepare(`
    UPDATE career_resources SET
      title = ?, summary = ?, content = ?, content_type = ?, category = ?,
      skill_level = ?, resource_format = ?, external_url = ?,
      file_path = ?, file_name = ?, file_size = ?,
      is_recommended = ?, status = ?, is_visible = ?, publish_at = ?,
      updated_by = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(
    title,
    b.summary !== undefined ? (b.summary ? String(b.summary).trim() : null) : existing.summary,
    b.content !== undefined ? b.content : existing.content,
    b.content_type || existing.content_type,
    b.category ? String(b.category).trim() : existing.category,
    b.skill_level || existing.skill_level,
    b.resource_format || existing.resource_format,
    externalUrl,
    filePath, fileName, fileSize,
    nextRec, nextStatus, nextVisible, publishAt,
    req.user.id,
    existing.id
  );

  logActivity(req.user, 'update_resource', 'career_resource', existing.id, `Updated career resource "${title}"`);

  if (existing.status !== 'published' && nextStatus === 'published' && nextVisible === 1) {
    notifyRole('student', `New Career Resource: ${title}`,
      b.summary || existing.summary || 'New career guidance material is now live.', '#/career/resources');
  } else if (nextStatus === 'published' && nextVisible === 1 && (b.content_type || existing.content_type) === 'instructions') {
    notifyRole('student', `Career Guidance Updated: ${title}`,
      b.summary || existing.summary || 'Important career guidance instructions were updated.', '#/career/resources');
  }

  res.json({
    resource: db.prepare('SELECT * FROM career_resources WHERE id = ?').get(existing.id),
    message: 'Resource updated.'
  });
});

router.patch('/resources/:id/visibility', requirePermission('manage_career_resources'), (req, res) => {
  const existing = db.prepare('SELECT * FROM career_resources WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Resource not found.' });

  const status = ['draft', 'published', 'scheduled'].includes(req.body?.status) ? req.body.status : existing.status;
  const isVisible = req.body?.is_visible !== undefined ? (req.body.is_visible ? 1 : 0) : existing.is_visible;

  db.prepare(`
    UPDATE career_resources SET status = ?, is_visible = ?,
      publish_at = CASE WHEN ? = 'published' AND publish_at IS NULL THEN datetime('now') ELSE publish_at END,
      updated_by = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(status, isVisible, status, req.user.id, existing.id);

  logActivity(req.user, 'toggle_resource_visibility', 'career_resource', existing.id,
    `Set resource "${existing.title}" to status=${status}, visible=${isVisible}`);

  if (existing.status !== 'published' && status === 'published' && isVisible === 1) {
    notifyRole('student', `New Career Resource: ${existing.title}`,
      existing.summary || 'New career guidance material published.', '#/career/resources');
  }

  res.json({ message: 'Visibility updated.' });
});

router.delete('/resources/:id', requirePermission('manage_career_resources'), (req, res) => {
  const existing = db.prepare('SELECT * FROM career_resources WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Resource not found.' });
  if (existing.file_path) fs.promises.unlink(existing.file_path).catch(() => {});
  db.prepare('DELETE FROM career_resources WHERE id = ?').run(existing.id);
  forgetProgress.run('resource', existing.id);
  logActivity(req.user, 'delete_resource', 'career_resource', existing.id, `Deleted career resource "${existing.title}"`);
  res.json({ message: 'Resource deleted.' });
});

/* ==========================================================================
   Learning Links Management
   ========================================================================== */
router.get('/links', (req, res) => {
  const { q, category, skill_level, resource_type, status } = req.query;
  const where = [];
  const params = [];

  if (!isStaff(req.user)) {
    where.push("((status = 'published' OR (status = 'scheduled' AND publish_date IS NOT NULL AND publish_date <= date('now'))) AND is_visible = 1)");
  } else if (status) {
    where.push('status = ?');
    params.push(status);
  }

  if (category)      { where.push('category = ?');      params.push(category); }
  if (skill_level)   { where.push('skill_level = ?');   params.push(skill_level); }
  if (resource_type) { where.push('resource_type = ?'); params.push(resource_type); }
  if (q) {
    where.push('(title LIKE ? OR description LIKE ? OR category LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like);
  }

  const links = db.prepare(`
    SELECT * FROM learning_links
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY is_recommended DESC, COALESCE(publish_date, created_at) DESC, id DESC
    LIMIT 300
  `).all(...params);

  const categories = db.prepare('SELECT DISTINCT category FROM learning_links ORDER BY category ASC').all().map(x => x.category);
  res.json({ links, categories });
});

router.post('/links/:id/click', (req, res) => {
  const link = db.prepare('SELECT * FROM learning_links WHERE id = ?').get(req.params.id);
  if (!link) return res.status(404).json({ error: 'Learning link not found.' });
  db.prepare('UPDATE learning_links SET clicks_count = clicks_count + 1 WHERE id = ?').run(link.id);
  res.json({ url: link.url });
});

router.post('/links', requirePermission('manage_learning_links'), (req, res) => {
  const b = req.body || {};
  if (!b.title || !String(b.title).trim()) return res.status(400).json({ error: 'Link title is required.' });
  const validUrl = safeHttpUrl(b.url);
  if (!validUrl) return res.status(400).json({ error: 'Enter a valid http:// or https:// URL.' });

  let thumbUrl = null;
  if (b.thumbnail_url && String(b.thumbnail_url).trim()) {
    thumbUrl = safeHttpUrl(b.thumbnail_url);
    if (!thumbUrl) return res.status(400).json({ error: 'Thumbnail URL must be a valid http(s) URL.' });
  }

  const status = ['draft', 'published', 'scheduled'].includes(b.status) ? b.status : 'published';
  const isVisible = b.is_visible === false ? 0 : 1;
  const skillLevel = ['Beginner', 'Intermediate', 'Advanced'].includes(b.skill_level) ? b.skill_level : 'Beginner';
  const rType = ['Video', 'Website', 'PDF', 'Course', 'Article'].includes(b.resource_type) ? b.resource_type : 'Website';
  const publishDate = b.publish_date || new Date().toISOString().slice(0, 10);

  const info = db.prepare(`
    INSERT INTO learning_links (
      title, description, category, url, thumbnail_url, icon, skill_level,
      resource_type, publish_date, status, is_visible, is_recommended, created_by, updated_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    b.title.trim(),
    b.description ? String(b.description).trim() : null,
    (b.category || 'General').trim(),
    validUrl,
    thumbUrl,
    b.icon || '🔗',
    skillLevel,
    rType,
    publishDate,
    status,
    isVisible,
    b.is_recommended ? 1 : 0,
    req.user.id,
    req.user.id
  );

  const id = info.lastInsertRowid;
  logActivity(req.user, 'create_learning_link', 'learning_link', id, `Added learning link "${b.title.trim()}"`);

  if (status === 'published' && isVisible === 1) {
    notifyRole('student', `New Learning Link: ${b.title.trim()}`,
      b.description || `Explore this ${rType} resource under ${(b.category || 'General').trim()}.`, '#/career/links');
  }

  res.status(201).json({ id, link: db.prepare('SELECT * FROM learning_links WHERE id = ?').get(id), message: 'Learning link saved.' });
});

router.put('/links/:id', requirePermission('manage_learning_links'), (req, res) => {
  const existing = db.prepare('SELECT * FROM learning_links WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Learning link not found.' });

  const b = req.body || {};
  const title = b.title ? String(b.title).trim() : existing.title;
  const validUrl = b.url ? safeHttpUrl(b.url) : existing.url;
  if (!validUrl) return res.status(400).json({ error: 'Enter a valid http:// or https:// URL.' });

  const nextStatus = ['draft', 'published', 'scheduled'].includes(b.status) ? b.status : existing.status;
  const nextVisible = b.is_visible !== undefined ? (b.is_visible ? 1 : 0) : existing.is_visible;

  db.prepare(`
    UPDATE learning_links SET
      title = ?, description = ?, category = ?, url = ?, thumbnail_url = ?, icon = ?,
      skill_level = ?, resource_type = ?, publish_date = ?, status = ?, is_visible = ?,
      is_recommended = ?, updated_by = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(
    title,
    b.description !== undefined ? b.description : existing.description,
    b.category ? String(b.category).trim() : existing.category,
    validUrl,
    b.thumbnail_url !== undefined ? (safeHttpUrl(b.thumbnail_url) || null) : existing.thumbnail_url,
    b.icon || existing.icon,
    b.skill_level || existing.skill_level,
    b.resource_type || existing.resource_type,
    b.publish_date || existing.publish_date,
    nextStatus,
    nextVisible,
    b.is_recommended !== undefined ? (b.is_recommended ? 1 : 0) : existing.is_recommended,
    req.user.id,
    existing.id
  );

  logActivity(req.user, 'update_learning_link', 'learning_link', existing.id, `Updated learning link "${title}"`);
  if (existing.status !== 'published' && nextStatus === 'published' && nextVisible === 1) {
    notifyRole('student', `New Learning Link: ${title}`, b.description || existing.description || 'New external learning resource published.', '#/career/links');
  }
  res.json({ link: db.prepare('SELECT * FROM learning_links WHERE id = ?').get(existing.id), message: 'Learning link updated.' });
});

router.patch('/links/:id/visibility', requirePermission('manage_learning_links'), (req, res) => {
  const existing = db.prepare('SELECT * FROM learning_links WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Learning link not found.' });
  const status = ['draft', 'published', 'scheduled'].includes(req.body?.status) ? req.body.status : existing.status;
  const isVisible = req.body?.is_visible !== undefined ? (req.body.is_visible ? 1 : 0) : existing.is_visible;
  db.prepare("UPDATE learning_links SET status = ?, is_visible = ?, updated_by = ?, updated_at = datetime('now') WHERE id = ?")
    .run(status, isVisible, req.user.id, existing.id);
  logActivity(req.user, 'toggle_learning_link', 'learning_link', existing.id, `Updated link visibility for "${existing.title}"`);
  res.json({ message: 'Visibility updated.' });
});

router.delete('/links/:id', requirePermission('manage_learning_links'), (req, res) => {
  const existing = db.prepare('SELECT * FROM learning_links WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Learning link not found.' });
  db.prepare('DELETE FROM learning_links WHERE id = ?').run(existing.id);
  logActivity(req.user, 'delete_learning_link', 'learning_link', existing.id, `Deleted learning link "${existing.title}"`);
  res.json({ message: 'Learning link deleted.' });
});

/* ==========================================================================
   Interview Preparation Guides
   ========================================================================== */
router.get('/interviews', (req, res) => {
  const { q, guide_type, category, difficulty, status } = req.query;
  const where = [];
  const params = [];

  if (!isStaff(req.user)) {
    where.push(PUBLISHED_FILTER);
  } else if (status) {
    where.push('status = ?');
    params.push(status);
  }

  if (guide_type) { where.push('guide_type = ?'); params.push(guide_type); }
  if (category)   { where.push('category = ?');   params.push(category); }
  if (difficulty) { where.push('difficulty = ?'); params.push(difficulty); }
  if (q) {
    where.push('(title LIKE ? OR question LIKE ? OR sample_answer LIKE ? OR content LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }

  const guides = db.prepare(`
    SELECT * FROM interview_guides
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY created_at DESC, id DESC LIMIT 300
  `).all(...params);

  res.json({ guides });
});

const GUIDE_TYPES = ['hr', 'technical', 'faq', 'tips', 'mock_guide', 'common_mistakes'];
const guideBody = checkBody({ text: ['title', 'guide_type', 'category', 'question', 'sample_answer', 'content', 'difficulty'] });

router.post('/interviews', requirePermission('manage_interview_guides'), guideBody, (req, res) => {
  const b = req.body || {};
  if (!b.title || !String(b.title).trim()) return res.status(400).json({ error: 'Guide title is required.' });
  const guideType = GUIDE_TYPES.includes(b.guide_type) ? b.guide_type : 'hr';
  const status = ['draft', 'published', 'scheduled'].includes(b.status) ? b.status : 'published';
  const isVisible = b.is_visible === false ? 0 : 1;

  const info = db.prepare(`
    INSERT INTO interview_guides (
      title, guide_type, category, question, sample_answer, content, difficulty,
      status, is_visible, publish_at, created_by, updated_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), ?, ?)
  `).run(
    b.title.trim(), guideType, (b.category || 'General').trim(),
    b.question || null, b.sample_answer || null, b.content || null,
    ['Beginner', 'Intermediate', 'Advanced'].includes(b.difficulty) ? b.difficulty : 'Intermediate',
    status, isVisible, req.user.id, req.user.id
  );

  const id = info.lastInsertRowid;
  logActivity(req.user, 'create_interview_guide', 'interview_guide', id, `Added interview guide "${b.title.trim()}"`);

  if (status === 'published' && isVisible === 1) {
    notifyRole('student', `New Interview Prep Guide: ${b.title.trim()}`,
      'New interview questions, sample answers, or tips are now available.', '#/career/interviews');
  }
  res.status(201).json({ id, guide: db.prepare('SELECT * FROM interview_guides WHERE id = ?').get(id), message: 'Interview guide saved.' });
});

router.put('/interviews/:id', requirePermission('manage_interview_guides'), guideBody,
  checkBody({ choices: { guide_type: GUIDE_TYPES, difficulty: LEVELS } }), (req, res) => {
  const existing = db.prepare('SELECT * FROM interview_guides WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Interview guide not found.' });
  const b = req.body || {};
  const title = b.title ? String(b.title).trim() : existing.title;
  const status = ['draft', 'published', 'scheduled'].includes(b.status) ? b.status : existing.status;
  const isVisible = b.is_visible !== undefined ? (b.is_visible ? 1 : 0) : existing.is_visible;

  db.prepare(`
    UPDATE interview_guides SET
      title = ?, guide_type = ?, category = ?, question = ?, sample_answer = ?, content = ?,
      difficulty = ?, status = ?, is_visible = ?, updated_by = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(
    title, b.guide_type || existing.guide_type, (b.category || existing.category).trim(),
    b.question !== undefined ? b.question : existing.question,
    b.sample_answer !== undefined ? b.sample_answer : existing.sample_answer,
    b.content !== undefined ? b.content : existing.content,
    b.difficulty || existing.difficulty, status, isVisible, req.user.id, existing.id
  );

  logActivity(req.user, 'update_interview_guide', 'interview_guide', existing.id, `Updated interview guide "${title}"`);
  res.json({ guide: db.prepare('SELECT * FROM interview_guides WHERE id = ?').get(existing.id), message: 'Interview guide updated.' });
});

router.delete('/interviews/:id', requirePermission('manage_interview_guides'), (req, res) => {
  const existing = db.prepare('SELECT * FROM interview_guides WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Interview guide not found.' });
  db.prepare('DELETE FROM interview_guides WHERE id = ?').run(existing.id);
  forgetProgress.run('guide', existing.id);
  logActivity(req.user, 'delete_interview_guide', 'interview_guide', existing.id, `Deleted interview guide "${existing.title}"`);
  res.json({ message: 'Interview guide deleted.' });
});

/* ==========================================================================
   Career Roadmaps
   ========================================================================== */
/** For a student, adds how well each roadmap fits and puts the best first. False when the profile is too empty to tell. */
function addMatches(user, roadmaps) {
  if (user.role !== 'student') return false;
  const profile = buildStudentProfile(user.id);
  if (!canMatch(profile)) return false;
  for (const r of roadmaps) r.match = matchRoadmap(profile, r);
  roadmaps.sort((a, b) => b.match.score - a.match.score || a.id - b.id);
  return true;
}

/** Keeps the college's own department names, once each. */
const cleanDepartments = (raw) => [...new Set(Array.isArray(raw) ? raw : departmentList(raw))].filter(d => DEPARTMENTS.includes(d)).join(', ');

router.get('/roadmaps', (req, res) => {
  const { q, difficulty, status } = req.query;
  const where = [];
  const params = [];

  if (!isStaff(req.user)) {
    where.push(PUBLISHED_FILTER);
  } else if (status) {
    where.push('status = ?');
    params.push(status);
  }
  if (difficulty) { where.push('difficulty = ?'); params.push(difficulty); }
  if (q) {
    where.push('(title LIKE ? OR role_track LIKE ? OR summary LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like);
  }

  const rows = db.prepare(`
    SELECT * FROM career_roadmaps
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY id ASC
  `).all(...params).map(r => ({ ...r, steps: parseJsonArr(r.steps_json) }));

  if (req.user.role === 'student') {
    roadmapProgress.addProgress(req.user.id, rows);
    roadmapProgress.addLinks(req.user.id, rows);
  }
  res.json({ roadmaps: rows, profile_ready: addMatches(req.user, rows) });
});

/* A student's own progress on a roadmap: start it, tick a phase, or stop following it. */
function openRoadmap(req, res, next) {
  const row = db.prepare(`SELECT id, title, steps_json FROM career_roadmaps WHERE id = ? AND ${PUBLISHED_FILTER}`).get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Roadmap not found.' });
  req.roadmap = { ...row, steps: parseJsonArr(row.steps_json) };
  next();
}

router.post('/roadmaps/:id/progress', requireRole('student'), openRoadmap, (req, res) => {
  res.json({ progress: roadmapProgress.start(req.user.id, req.roadmap) });
});

router.put('/roadmaps/:id/progress', requireRole('student'), openRoadmap, (req, res) => {
  const { phase, title, done } = req.body || {};
  const step = Number.isInteger(phase) ? req.roadmap.steps[phase] : null;
  if (!step || typeof done !== 'boolean') return res.status(400).json({ error: 'Choose a phase of this roadmap.' });
  // The career team may have changed the phases while this page was open.
  if (title !== undefined && title !== step.title) return res.status(409).json({ error: 'This roadmap was just updated. Refresh the page and try again.' });
  if (!db.prepare('SELECT 1 FROM roadmap_progress WHERE student_id = ? AND roadmap_id = ?').get(req.user.id, req.roadmap.id)) {
    return res.status(409).json({ error: 'Start this roadmap first.' });
  }
  res.json({ progress: roadmapProgress.setPhase(req.user.id, req.roadmap, phase, done) });
});

router.delete('/roadmaps/:id/progress', requireRole('student'), (req, res) => {
  roadmapProgress.stop(req.user.id, req.params.id);
  res.json({ message: 'You are no longer following this roadmap.' });
});

const roadmapBody = checkBody({ text: ['title', 'role_track', 'summary', 'difficulty'], numbers: ['estimated_weeks'] });

router.post('/roadmaps', requirePermission('manage_roadmaps'), roadmapBody, (req, res) => {
  const b = req.body || {};
  if (!b.title || !String(b.title).trim()) return res.status(400).json({ error: 'Roadmap title is required.' });
  const roleTrack = (b.role_track || b.title).trim();
  const slug = `${slugify(b.title)}-${Date.now().toString(36).slice(-4)}`;
  const steps = Array.isArray(b.steps) ? b.steps : parseJsonArr(b.steps_json);
  const status = ['draft', 'published', 'scheduled'].includes(b.status) ? b.status : 'published';
  const isVisible = b.is_visible === false ? 0 : 1;

  const info = db.prepare(`
    INSERT INTO career_roadmaps (
      title, slug, role_track, summary, difficulty, estimated_weeks, steps_json,
      status, is_visible, publish_at, created_by, updated_by, departments
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), ?, ?, ?)
  `).run(
    b.title.trim(), slug, roleTrack, b.summary || '',
    ['Beginner', 'Intermediate', 'Advanced'].includes(b.difficulty) ? b.difficulty : 'Beginner',
    Math.max(1, Number(b.estimated_weeks || 12)),
    JSON.stringify(steps), status, isVisible, req.user.id, req.user.id, cleanDepartments(b.departments)
  );

  const id = info.lastInsertRowid;
  logActivity(req.user, 'create_roadmap', 'career_roadmap', id, `Created career roadmap "${b.title.trim()}"`);

  if (status === 'published' && isVisible === 1) {
    notifyRole('student', `New Career Roadmap: ${b.title.trim()}`,
      b.summary || `Step-by-step career track for ${roleTrack} is now available.`, '#/career/roadmaps');
  }
  const created = db.prepare('SELECT * FROM career_roadmaps WHERE id = ?').get(id);
  res.status(201).json({ id, roadmap: { ...created, steps }, message: 'Career roadmap created.' });
});

router.put('/roadmaps/:id', requirePermission('manage_roadmaps'), roadmapBody,
  checkBody({ choices: { difficulty: LEVELS } }), (req, res) => {
  const existing = db.prepare('SELECT * FROM career_roadmaps WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Roadmap not found.' });
  const b = req.body || {};
  const title = b.title ? String(b.title).trim() : existing.title;
  const steps = b.steps !== undefined ? (Array.isArray(b.steps) ? b.steps : parseJsonArr(b.steps)) : parseJsonArr(existing.steps_json);
  const status = ['draft', 'published', 'scheduled'].includes(b.status) ? b.status : existing.status;
  const isVisible = b.is_visible !== undefined ? (b.is_visible ? 1 : 0) : existing.is_visible;

  db.prepare(`
    UPDATE career_roadmaps SET
      title = ?, role_track = ?, summary = ?, difficulty = ?, estimated_weeks = ?,
      steps_json = ?, departments = ?, status = ?, is_visible = ?, updated_by = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(
    title,
    (b.role_track || existing.role_track).trim(),
    b.summary !== undefined ? b.summary : existing.summary,
    b.difficulty || existing.difficulty,
    Math.max(1, Number(b.estimated_weeks || existing.estimated_weeks)),
    JSON.stringify(steps),
    b.departments === undefined ? existing.departments : cleanDepartments(b.departments),
    status, isVisible, req.user.id, existing.id
  );

  logActivity(req.user, 'update_roadmap', 'career_roadmap', existing.id, `Updated career roadmap "${title}"`);
  const updated = db.prepare('SELECT * FROM career_roadmaps WHERE id = ?').get(existing.id);
  res.json({ roadmap: { ...updated, steps }, message: 'Career roadmap updated.' });
});

router.delete('/roadmaps/:id', requirePermission('manage_roadmaps'), (req, res) => {
  const existing = db.prepare('SELECT * FROM career_roadmaps WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Roadmap not found.' });
  db.prepare('DELETE FROM career_roadmaps WHERE id = ?').run(existing.id);
  logActivity(req.user, 'delete_roadmap', 'career_roadmap', existing.id, `Deleted career roadmap "${existing.title}"`);
  res.json({ message: 'Career roadmap deleted.' });
});

/* ==========================================================================
   Resume & CV Builder (Student)
   ========================================================================== */
function buildProfileDefaultResume(userId) {
  const user = db.prepare('SELECT id, name, email, phone FROM users WHERE id = ?').get(userId);
  const s = db.prepare('SELECT * FROM students WHERE user_id = ?').get(userId) || {};
  const edu = [];
  if (s.programme || s.department) {
    edu.push({
      degree: [s.programme, s.department].filter(Boolean).join(' in '),
      institution: 'M.E.S Kalladi College (Autonomous), Mannarkkad',
      period: s.batch_year ? `Graduating ${s.batch_year}` : '',
      score: s.cgpa ? `${s.cgpa} CGPA` : ''
    });
  }
  if (s.twelfth_pct) {
    edu.push({ degree: 'Higher Secondary (Class XII)', institution: 'Board of Higher Secondary Education', period: '', score: `${s.twelfth_pct}%` });
  }
  if (s.tenth_pct) {
    edu.push({ degree: 'Secondary (Class X)', institution: 'Secondary School', period: '', score: `${s.tenth_pct}%` });
  }
  return {
    student_id: userId,
    template: 'classic',
    full_name: user?.name || '',
    email: user?.email || '',
    phone: user?.phone || '',
    location: 'Mannarkkad, Kerala',
    headline: s.department ? `${s.programme || 'Graduate'} · ${s.department}` : 'Final Year Student',
    summary: s.about || '',
    linkedin: s.linkedin || '',
    github: s.github || '',
    portfolio: '',
    education: edu,
    technical_skills: s.skills || '',
    soft_skills: 'Communication, Teamwork, Problem Solving, Time Management',
    projects: [],
    experience: [],
    certifications: [],
    achievements: [],
    languages: 'English, Malayalam'
  };
}

function formatResumeRow(row) {
  return {
    ...row,
    template: row.template_style || row.template,
    education: parseJsonArr(row.education_json),
    projects: parseJsonArr(row.projects_json),
    experience: parseJsonArr(row.experience_json),
    certifications: parseJsonArr(row.certifications_json),
    achievements: parseJsonArr(row.achievements_json)
  };
}

const RESUME_OPTIONS = { formats: ['pdf', 'docx'], templates: Object.keys(TEMPLATES) };
const BASE_TEMPLATES = ['classic', 'modern', 'executive']; // what the template column accepts

router.get('/resume', requireRole('student'), (req, res) => {
  const row = db.prepare('SELECT * FROM resume_records WHERE student_id = ?').get(req.user.id);
  if (!row) {
    return res.json({ resume: buildProfileDefaultResume(req.user.id), saved: false, ...RESUME_OPTIONS });
  }
  res.json({ resume: formatResumeRow(row), saved: true, ...RESUME_OPTIONS });
});

router.post('/resume/sync-profile', requireRole('student'), (req, res) => {
  const fresh = buildProfileDefaultResume(req.user.id);
  const existing = db.prepare('SELECT * FROM resume_records WHERE student_id = ?').get(req.user.id);
  if (existing) {
    const cur = formatResumeRow(existing);
    return res.json({
      resume: {
        ...cur,
        full_name: fresh.full_name || cur.full_name,
        email: fresh.email || cur.email,
        phone: fresh.phone || cur.phone,
        headline: fresh.headline || cur.headline,
        summary: fresh.summary || cur.summary,
        linkedin: fresh.linkedin || cur.linkedin,
        github: fresh.github || cur.github,
        technical_skills: fresh.technical_skills || cur.technical_skills,
        education: fresh.education.length ? fresh.education : cur.education
      }
    });
  }
  res.json({ resume: fresh });
});

const resumeBody = checkBody({
  text: ['full_name', 'email', 'phone', 'location', 'headline', 'summary', 'linkedin', 'github', 'portfolio', 'technical_skills', 'soft_skills', 'languages']
});

router.put('/resume', requireRole('student'), resumeBody, (req, res) => {
  const b = req.body || {};
  const style = Object.hasOwn(TEMPLATES, b.template) ? b.template : 'classic';
  const template = BASE_TEMPLATES.includes(style) ? style : 'classic';
  const education = parseJsonArr(b.education);
  const projects = parseJsonArr(b.projects);
  const experience = parseJsonArr(b.experience);
  const certifications = parseJsonArr(b.certifications);
  const achievements = parseJsonArr(b.achievements);

  db.prepare(`
    INSERT INTO resume_records (
      student_id, template, full_name, email, phone, location, headline, summary,
      linkedin, github, portfolio, education_json, technical_skills, soft_skills,
      projects_json, experience_json, certifications_json, achievements_json, languages, template_style, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(student_id) DO UPDATE SET
      template = excluded.template,
      full_name = excluded.full_name,
      email = excluded.email,
      phone = excluded.phone,
      location = excluded.location,
      headline = excluded.headline,
      summary = excluded.summary,
      linkedin = excluded.linkedin,
      github = excluded.github,
      portfolio = excluded.portfolio,
      education_json = excluded.education_json,
      technical_skills = excluded.technical_skills,
      soft_skills = excluded.soft_skills,
      projects_json = excluded.projects_json,
      experience_json = excluded.experience_json,
      certifications_json = excluded.certifications_json,
      achievements_json = excluded.achievements_json,
      languages = excluded.languages,
      template_style = excluded.template_style,
      updated_at = datetime('now')
  `).run(
    req.user.id,
    template,
    b.full_name || req.user.name,
    b.email || req.user.email,
    b.phone || '',
    b.location || '',
    b.headline || '',
    b.summary || '',
    b.linkedin || '',
    b.github || '',
    b.portfolio || '',
    JSON.stringify(education),
    b.technical_skills || '',
    b.soft_skills || '',
    JSON.stringify(projects),
    JSON.stringify(experience),
    JSON.stringify(certifications),
    JSON.stringify(achievements),
    b.languages || '',
    style
  );

  const row = db.prepare('SELECT * FROM resume_records WHERE student_id = ?').get(req.user.id);
  try {
    refreshStudentRecommendations(req.user.id, 'profile_updated', 'Resume Builder profile updated.');
  } catch (e) { console.error('Resume recommendation refresh failed:', e); }
  res.json({ resume: formatResumeRow(row), message: 'Resume saved.' });
});

function resumeForDownload(req) {
  const row = db.prepare('SELECT * FROM resume_records WHERE student_id = ?').get(req.user.id);
  const data = row ? formatResumeRow(row) : buildProfileDefaultResume(req.user.id);
  if (Object.hasOwn(TEMPLATES, req.query.template)) data.template = req.query.template;
  return data;
}

function sendResume(res, data, buf, type, ext) {
  const safeName = (data.full_name || 'resume').replace(/[^a-zA-Z0-9_-]/g, '_');
  res.setHeader('Content-Type', type);
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}-resume.${ext}"`);
  res.send(buf);
}

router.get('/resume/pdf', requireRole('student'), (req, res) => {
  const data = resumeForDownload(req);
  sendResume(res, data, buildResumePdf(data), 'application/pdf', 'pdf');
});

router.get('/resume/docx', requireRole('student'), (req, res) => {
  const data = resumeForDownload(req);
  sendResume(res, data, buildResumeDocx(data), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'docx');
});

module.exports = router;
