'use strict';
const express = require('express');
const fs = require('fs');
const path = require('path');
const db = require('../db');
const { requireAuth, requireRole, requirePermission } = require('../middleware/auth');
const { projectImageUpload } = require('../middleware/upload');
const { notify } = require('../utils/notify');
const { logActivity } = require('../utils/activity');
const { refreshStudentRecommendations } = require('../utils/recommender');

const router = express.Router();
router.use(requireAuth);

const isStaff = (u) => u && (u.role === 'admin' || u.role === 'officer');

const PROJECT_CATEGORIES = [
  'Web Application',
  'Mobile App',
  'AI & Machine Learning',
  'Data Science & Analytics',
  'Cybersecurity',
  'IoT & Embedded',
  'Cloud & DevOps',
  'Desktop & Systems',
  'Other'
];

const VERIFICATION_STATUSES = [
  'Pending Review',
  'Under Review',
  'Approved',
  'Rejected',
  'Revision Required'
];

function safeHttpUrl(url) {
  if (!url) return '';
  const s = String(url).trim();
  if (!s) return '';
  try {
    const u = new URL(s);
    if (!['http:', 'https:'].includes(u.protocol)) return null;
    return u.toString();
  } catch {
    return null;
  }
}

function parseList(val) {
  if (Array.isArray(val)) return [...new Set(val.map(x => String(x).trim()).filter(Boolean))];
  return [...new Set(String(val || '').split(',').map(x => x.trim()).filter(Boolean))];
}

function hydrateProjects(rows) {
  if (!rows.length) return [];
  const ids = rows.map(r => r.id);
  const ph = ids.map(() => '?').join(',');

  const techs = db.prepare(`SELECT project_id, name, kind FROM project_technologies WHERE project_id IN (${ph}) ORDER BY id ASC`).all(...ids);
  const imgs = db.prepare(`SELECT id, project_id, file_name, caption, sort_order, created_at FROM project_images WHERE project_id IN (${ph}) ORDER BY sort_order ASC, id ASC`).all(...ids);

  const techMap = new Map();
  for (const t of techs) {
    if (!techMap.has(t.project_id)) techMap.set(t.project_id, { technologies: [], languages: [] });
    if (t.kind === 'language') techMap.get(t.project_id).languages.push(t.name);
    else techMap.get(t.project_id).technologies.push(t.name);
  }

  const imgMap = new Map();
  for (const img of imgs) {
    if (!imgMap.has(img.project_id)) imgMap.set(img.project_id, []);
    imgMap.get(img.project_id).push({
      ...img,
      url: `/api/projects/images/${img.id}`
    });
  }

  return rows.map(r => {
    const t = techMap.get(r.id) || { technologies: [], languages: [] };
    return {
      ...r,
      technologies: t.technologies,
      languages: t.languages,
      all_tech: [...t.languages, ...t.technologies],
      images: imgMap.get(r.id) || []
    };
  });
}

function saveProjectTechs(projectId, languages, technologies) {
  db.prepare('DELETE FROM project_technologies WHERE project_id = ?').run(projectId);
  const ins = db.prepare('INSERT OR IGNORE INTO project_technologies (project_id, name, kind) VALUES (?, ?, ?)');
  for (const lang of parseList(languages)) {
    ins.run(projectId, lang, 'language');
  }
  for (const tech of parseList(technologies)) {
    ins.run(projectId, tech, 'technology');
  }
}

/* ==========================================================================
   GET /api/projects/meta
   ========================================================================== */
router.get('/meta', (_req, res) => {
  res.json({ categories: PROJECT_CATEGORIES, statuses: VERIFICATION_STATUSES });
});

/* ==========================================================================
   GET /api/projects/mine (Student)
   ========================================================================== */
router.get('/mine', requireRole('student'), (req, res) => {
  const rows = db.prepare(`
    SELECT p.*, u.name AS verified_by_name
    FROM student_projects p
    LEFT JOIN users u ON u.id = p.verified_by
    WHERE p.student_id = ?
    ORDER BY p.updated_at DESC, p.id DESC
  `).all(req.user.id);

  res.json({ projects: hydrateProjects(rows) });
});

/* ==========================================================================
   GET /api/projects/review/queue (Officer & Admin)
   ========================================================================== */
router.get('/review/queue', requirePermission('manage_project_verification'), (req, res) => {
  const where = [];
  const params = [];
  if (req.query.status && VERIFICATION_STATUSES.includes(req.query.status)) {
    where.push('p.verification_status = ?');
    params.push(req.query.status);
  }
  if (req.query.category) {
    where.push('p.category = ?');
    params.push(req.query.category);
  }
  if (req.query.department) {
    where.push('s.department = ?');
    params.push(req.query.department);
  }
  if (req.query.q) {
    where.push('(p.title LIKE ? OR p.description LIKE ? OR u.name LIKE ? OR s.roll_no LIKE ?)');
    const like = `%${req.query.q}%`;
    params.push(like, like, like, like);
  }

  const rows = db.prepare(`
    SELECT p.*, u.name AS student_name, u.email AS student_email,
           s.roll_no, s.department, s.programme, s.batch_year, s.cgpa,
           v.name AS verified_by_name
    FROM student_projects p
    JOIN users u ON u.id = p.student_id
    LEFT JOIN students s ON s.user_id = p.student_id
    LEFT JOIN users v ON v.id = p.verified_by
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY CASE p.verification_status
      WHEN 'Pending Review' THEN 1
      WHEN 'Under Review' THEN 2
      WHEN 'Revision Required' THEN 3
      WHEN 'Approved' THEN 4
      ELSE 5 END, p.updated_at DESC
  `).all(...params);

  const countsRows = db.prepare(`
    SELECT verification_status, COUNT(*) AS c
    FROM student_projects
    GROUP BY verification_status
  `).all();
  const counts = Object.fromEntries(VERIFICATION_STATUSES.map(s => [s, 0]));
  for (const r of countsRows) counts[r.verification_status] = r.c;

  res.json({ projects: hydrateProjects(rows), counts });
});

/* ==========================================================================
   GET /api/projects/images/:imageId — authenticated screenshot download
   ========================================================================== */
router.get('/images/:imageId', (req, res) => {
  const img = db.prepare(`
    SELECT pi.*, sp.student_id, sp.verification_status
    FROM project_images pi
    JOIN student_projects sp ON sp.id = pi.project_id
    WHERE pi.id = ?
  `).get(req.params.imageId);
  if (!img) return res.status(404).json({ error: 'Screenshot not found.' });

  const isOwner = req.user.id === img.student_id;
  if (!isOwner && !isStaff(req.user)) {
    if (req.user.role === 'recruiter') {
      const vis = db.prepare('SELECT * FROM student_profile_visibility WHERE student_id = ?').get(img.student_id);
      const okVis = !vis || (vis.show_to_recruiters === 1 && vis.show_projects === 1 && vis.officer_approved === 1);
      if (img.verification_status !== 'Approved' || !okVis) {
        return res.status(403).json({ error: 'You do not have permission to view this project screenshot.' });
      }
    } else {
      return res.status(403).json({ error: 'You do not have permission to view this screenshot.' });
    }
  }

  if (!img.file_path || !fs.existsSync(img.file_path)) {
    return res.status(404).json({ error: 'Image file missing on disk.' });
  }
  res.sendFile(path.resolve(img.file_path));
});

/* ==========================================================================
   GET /api/projects/:id
   ========================================================================== */
router.get('/:id', (req, res) => {
  const row = db.prepare(`
    SELECT p.*, u.name AS student_name, u.email AS student_email, u.phone AS student_phone,
           s.roll_no, s.department, s.programme, s.batch_year, s.cgpa, s.skills, s.github AS student_github,
           s.linkedin AS student_linkedin, s.resume_path, s.resume_name, s.certifications,
           v.name AS verified_by_name
    FROM student_projects p
    JOIN users u ON u.id = p.student_id
    LEFT JOIN students s ON s.user_id = p.student_id
    LEFT JOIN users v ON v.id = p.verified_by
    WHERE p.id = ?
  `).get(req.params.id);

  if (!row) return res.status(404).json({ error: 'Project not found.' });

  const isOwner = req.user.id === row.student_id;
  if (!isOwner && !isStaff(req.user)) {
    if (req.user.role !== 'recruiter') {
      return res.status(403).json({ error: 'Not available for your account type.' });
    }
    const vis = db.prepare('SELECT * FROM student_profile_visibility WHERE student_id = ?').get(row.student_id);
    const okVis = !vis || (vis.show_to_recruiters === 1 && vis.show_projects === 1 && vis.officer_approved === 1);
    if (row.verification_status !== 'Approved' || !okVis) {
      return res.status(403).json({ error: 'This project is not available in the verified recruiter showcase.' });
    }
  }

  const [project] = hydrateProjects([row]);
  const reviews = (isOwner || isStaff(req.user))
    ? db.prepare(`
        SELECT r.*, u.name AS reviewer_name, u.role AS reviewer_role
        FROM project_reviews r
        LEFT JOIN users u ON u.id = r.reviewer_id
        WHERE r.project_id = ?
        ORDER BY r.created_at DESC, r.id DESC
      `).all(row.id)
    : [];

  const vis = db.prepare('SELECT * FROM student_profile_visibility WHERE student_id = ?').get(row.student_id) || {
    show_to_recruiters: 1, show_coding_stats: 1, show_projects: 1,
    allow_resume_download: 1, allow_contact_enquiry: 1, show_certifications: 1, officer_approved: 1
  };

  let codingStats = null;
  if (isOwner || isStaff(req.user) || vis.show_coding_stats === 1) {
    const lb = db.prepare("SELECT * FROM coding_leaderboard WHERE scope_key = 'global' AND student_id = ?").get(row.student_id);
    codingStats = lb ? {
      total_score: lb.total_score,
      solved_count: lb.solved_count,
      easy_solved: lb.easy_solved,
      medium_solved: lb.medium_solved,
      hard_solved: lb.hard_solved,
      global_rank: lb.rank_position
    } : { total_score: 0, solved_count: 0, easy_solved: 0, medium_solved: 0, hard_solved: 0, global_rank: null };
  }

  let shortlist = null;
  if (req.user.role === 'recruiter') {
    shortlist = db.prepare('SELECT * FROM recruiter_shortlists WHERE recruiter_id = ? AND student_id = ?').get(req.user.id, row.student_id) || null;
  }

  // Respect privacy for recruiter contact & resume fields
  if (req.user.role === 'recruiter') {
    if (!vis.allow_contact_enquiry) {
      project.student_email = null;
      project.student_phone = null;
    }
    project.allow_resume_download = !!vis.allow_resume_download && !!row.resume_path;
    project.allow_contact_enquiry = !!vis.allow_contact_enquiry;
    delete project.resume_path;
  }

  res.json({
    project,
    reviews,
    coding_stats: codingStats,
    visibility: vis,
    shortlist
  });
});

/* ==========================================================================
   POST /api/projects (Student creates project)
   ========================================================================== */
router.post('/', requireRole('student'), (req, res) => {
  const b = req.body || {};
  if (typeof b.title !== 'string' || typeof b.description !== 'string' || !b.title.trim() || !b.description.trim()) {
    return res.status(400).json({ error: 'Project title and description are required.' });
  }
  if (b.title.trim().length > 150) return res.status(400).json({ error: 'Keep the project title to 150 characters or fewer.' });
  if (b.description.trim().length > 5000) return res.status(400).json({ error: 'Keep the project description to 5000 characters or fewer.' });
  const category = PROJECT_CATEGORIES.includes(b.category) ? b.category : 'Web Application';
  const githubUrl = safeHttpUrl(b.github_url);
  if (githubUrl === null) return res.status(400).json({ error: 'GitHub repository URL must start with http:// or https://.' });
  const liveUrl = safeHttpUrl(b.live_demo_url);
  if (liveUrl === null) return res.status(400).json({ error: 'Live demo URL must start with http:// or https://.' });

  const projectType = b.project_type === 'team' ? 'team' : 'individual';
  const teamSize = projectType === 'team' ? Math.max(2, Number(b.team_size || 2)) : 1;

  const projectId = db.transaction(() => {
    const info = db.prepare(`
      INSERT INTO student_projects (
        student_id, title, description, category, github_url, live_demo_url,
        completion_date, project_type, team_size, team_members, contribution, verification_status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending Review')
    `).run(
      req.user.id,
      b.title.trim(),
      b.description.trim(),
      category,
      githubUrl,
      liveUrl,
      b.completion_date || '',
      projectType,
      teamSize,
      b.team_members || '',
      b.contribution || ''
    );
    const pid = info.lastInsertRowid;
    saveProjectTechs(pid, b.languages, b.technologies);
    db.prepare(`
      INSERT INTO project_reviews (project_id, reviewer_id, from_status, to_status, github_verified, feedback)
      VALUES (?, ?, NULL, 'Pending Review', 0, 'Project submitted for placement officer verification.')
    `).run(pid, req.user.id);
    return pid;
  })();

  try {
    refreshStudentRecommendations(req.user.id, 'profile_updated', `Submitted project "${b.title.trim()}".`);
  } catch (e) { console.error('Project recommendation refresh failed:', e); }

  res.status(201).json({ id: projectId, message: 'Project submitted and queued for verification.' });
});

/* ==========================================================================
   PUT /api/projects/:id (Student edits own project)
   ========================================================================== */
router.put('/:id', requireRole('student'), (req, res) => {
  const existing = db.prepare('SELECT * FROM student_projects WHERE id = ? AND student_id = ?').get(req.params.id, req.user.id);
  if (!existing) return res.status(404).json({ error: 'Project not found.' });

  const b = req.body || {};
  if (typeof b.title !== 'string' || typeof b.description !== 'string' || !b.title.trim() || !b.description.trim()) {
    return res.status(400).json({ error: 'Project title and description are required.' });
  }
  if (b.title.trim().length > 150) return res.status(400).json({ error: 'Keep the project title to 150 characters or fewer.' });
  if (b.description.trim().length > 5000) return res.status(400).json({ error: 'Keep the project description to 5000 characters or fewer.' });
  const category = PROJECT_CATEGORIES.includes(b.category) ? b.category : existing.category;
  const githubUrl = b.github_url !== undefined ? safeHttpUrl(b.github_url) : existing.github_url;
  if (githubUrl === null) return res.status(400).json({ error: 'GitHub repository URL must start with http:// or https://.' });
  const liveUrl = b.live_demo_url !== undefined ? safeHttpUrl(b.live_demo_url) : existing.live_demo_url;
  if (liveUrl === null) return res.status(400).json({ error: 'Live demo URL must start with http:// or https://.' });

  const projectType = b.project_type === 'team' ? 'team' : 'individual';
  const teamSize = projectType === 'team' ? Math.max(2, Number(b.team_size || 2)) : 1;

  const needsReReview = ['Approved', 'Rejected', 'Revision Required'].includes(existing.verification_status);
  const nextStatus = needsReReview ? 'Pending Review' : existing.verification_status;
  const nextGithubVerified = needsReReview ? 0 : existing.github_verified;

  db.transaction(() => {
    db.prepare(`
      UPDATE student_projects SET
        title = ?, description = ?, category = ?, github_url = ?, live_demo_url = ?,
        completion_date = ?, project_type = ?, team_size = ?, team_members = ?, contribution = ?,
        verification_status = ?, github_verified = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(
      b.title.trim(), b.description.trim(), category, githubUrl, liveUrl,
      b.completion_date ?? existing.completion_date, projectType, teamSize,
      b.team_members ?? existing.team_members, b.contribution ?? existing.contribution,
      nextStatus, nextGithubVerified, existing.id
    );
    if (b.languages !== undefined || b.technologies !== undefined) {
      saveProjectTechs(existing.id, b.languages ?? [], b.technologies ?? []);
    }
    if (needsReReview) {
      db.prepare(`
        INSERT INTO project_reviews (project_id, reviewer_id, from_status, to_status, github_verified, feedback)
        VALUES (?, ?, ?, 'Pending Review', 0, 'Project updated by student; queued for re-verification.')
      `).run(existing.id, req.user.id, existing.verification_status);
    }
  })();

  try {
    refreshStudentRecommendations(req.user.id, 'profile_updated', `Updated project "${b.title.trim()}".`);
  } catch (e) { console.error('Project recommendation refresh failed:', e); }

  res.json({
    message: needsReReview ? 'Project updated and resubmitted for verification.' : 'Project updated.',
    verification_status: nextStatus
  });
});

/* ==========================================================================
   DELETE /api/projects/:id (Student deletes own project; staff can delete any)
   ========================================================================== */
router.delete('/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM student_projects WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Project not found.' });
  if (existing.student_id !== req.user.id && !isStaff(req.user)) {
    return res.status(403).json({ error: 'You cannot delete another student’s project.' });
  }

  const imgs = db.prepare('SELECT file_path FROM project_images WHERE project_id = ?').all(existing.id);
  db.prepare('DELETE FROM student_projects WHERE id = ?').run(existing.id);
  for (const img of imgs) {
    if (img.file_path) fs.promises.unlink(img.file_path).catch(() => {});
  }

  res.json({ message: 'Project deleted.' });
});

/* ==========================================================================
   Project Screenshots Upload & Delete
   ========================================================================== */
router.post('/:id/images', requireRole('student'), (req, res) => {
  const project = db.prepare('SELECT * FROM student_projects WHERE id = ? AND student_id = ?').get(req.params.id, req.user.id);
  if (!project) return res.status(404).json({ error: 'Project not found.' });

  projectImageUpload(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.message });
    const files = req.files || [];
    if (!files.length) return res.status(400).json({ error: 'Select one or more PNG/JPG/WEBP screenshots.' });

    const existingCount = db.prepare('SELECT COUNT(*) c FROM project_images WHERE project_id = ?').get(project.id).c;
    if (existingCount + files.length > 8) {
      files.forEach(f => fs.promises.unlink(f.path).catch(() => {}));
      return res.status(400).json({ error: 'Maximum 8 screenshots allowed per project.' });
    }

    const captions = Array.isArray(req.body?.captions) ? req.body.captions : [req.body?.caption || ''];
    const ins = db.prepare('INSERT INTO project_images (project_id, file_path, file_name, caption, sort_order) VALUES (?,?,?,?,?)');
    const added = [];
    files.forEach((f, idx) => {
      const id = ins.run(project.id, f.path, f.originalname, captions[idx] || '', existingCount + idx).lastInsertRowid;
      added.push({ id, file_name: f.originalname, url: `/api/projects/images/${id}` });
    });

    res.status(201).json({ message: `${added.length} screenshot(s) uploaded.`, images: added });
  });
});

router.delete('/:id/images/:imageId', requireRole('student'), (req, res) => {
  const img = db.prepare(`
    SELECT pi.* FROM project_images pi
    JOIN student_projects sp ON sp.id = pi.project_id
    WHERE pi.id = ? AND pi.project_id = ? AND sp.student_id = ?
  `).get(req.params.imageId, req.params.id, req.user.id);
  if (!img) return res.status(404).json({ error: 'Screenshot not found.' });

  db.prepare('DELETE FROM project_images WHERE id = ?').run(img.id);
  if (img.file_path) fs.promises.unlink(img.file_path).catch(() => {});
  res.json({ message: 'Screenshot removed.' });
});

/* ==========================================================================
   Officer & Admin Verification Workflow
   ========================================================================== */
router.patch('/:id/review', requirePermission('manage_project_verification'), (req, res) => {
  const existing = db.prepare('SELECT * FROM student_projects WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Project not found.' });

  const { verification_status, github_verified, officer_feedback, is_featured } = req.body || {};
  if (!VERIFICATION_STATUSES.includes(verification_status)) {
    return res.status(400).json({ error: 'Invalid verification status.' });
  }
  const ghVerified = github_verified !== undefined ? (github_verified ? 1 : 0) : existing.github_verified;
  const feedback = String(officer_feedback ?? '').trim();

  if (['Rejected', 'Revision Required'].includes(verification_status) && !feedback) {
    return res.status(400).json({ error: 'Provide feedback explaining why revision or rejection is needed.' });
  }

  db.transaction(() => {
    db.prepare(`
      UPDATE student_projects SET
        verification_status = ?, github_verified = ?, officer_feedback = ?,
        verified_by = ?, verified_at = datetime('now'),
        is_featured = COALESCE(?, is_featured), updated_at = datetime('now')
      WHERE id = ?
    `).run(
      verification_status,
      ghVerified,
      feedback,
      req.user.id,
      is_featured !== undefined ? (is_featured ? 1 : 0) : null,
      existing.id
    );

    db.prepare(`
      INSERT INTO project_reviews (project_id, reviewer_id, from_status, to_status, github_verified, feedback)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(existing.id, req.user.id, existing.verification_status, verification_status, ghVerified, feedback);
  })();

  logActivity(req.user, 'review_project', 'student_project', existing.id,
    `Set project "${existing.title}" to ${verification_status}`);

  notify(
    existing.student_id,
    `Project ${verification_status}: ${existing.title}`,
    feedback || `Your project status is now "${verification_status}".`,
    `#/projects/${existing.id}`
  );

  try {
    refreshStudentRecommendations(existing.student_id, 'profile_updated', `Project "${existing.title}" marked ${verification_status}.`);
  } catch (e) { console.error('Project review recommendation refresh failed:', e); }

  res.json({ message: `Project marked as ${verification_status}.` });
});

router.post('/:id/verify-github', requirePermission('manage_project_verification'), async (req, res) => {
  const existing = db.prepare('SELECT * FROM student_projects WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Project not found.' });
  if (!existing.github_url) {
    return res.status(400).json({ error: 'This project does not have a GitHub URL.' });
  }

  let validRepoFormat = false;
  let parsedUrl = null;
  try {
    parsedUrl = new URL(existing.github_url);
    const parts = parsedUrl.pathname.split('/').filter(Boolean);
    validRepoFormat = (parsedUrl.hostname === 'github.com' || parsedUrl.hostname === 'www.github.com') && parts.length >= 2;
  } catch {
    validRepoFormat = false;
  }

  let reachable = null;
  let httpStatus = null;
  if (validRepoFormat && typeof fetch === 'function') {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 3000);
      const r = await fetch(existing.github_url, { method: 'HEAD', signal: ctrl.signal });
      clearTimeout(t);
      httpStatus = r.status;
      reachable = r.ok;
    } catch {
      reachable = null; // network disabled or offline environment
    }
  }

  res.json({
    github_url: existing.github_url,
    valid_repo_format: validRepoFormat,
    reachable,
    http_status: httpStatus
  });
});

module.exports = router;
module.exports.PROJECT_CATEGORIES = PROJECT_CATEGORIES;
module.exports.VERIFICATION_STATUSES = VERIFICATION_STATUSES;
module.exports.hydrateProjects = hydrateProjects;
