'use strict';
/** MESKC CONNECT Project Collaboration: ideas, requests to join, teams, progress and finished work. */
const db = require('../../db');
const C = require('./core');
const F = require('./files');
const R = require('./reputation');
const { notice, seen } = require('./notices');
const { canonicalSkill, skillFamilyMatch } = require('../recommender');

const PAGE = 12;
const CATEGORIES = ['Web Application', 'Mobile App', 'AI & Machine Learning', 'Data Science & Analytics', 'Cybersecurity', 'IoT & Embedded', 'Cloud & DevOps', 'Desktop & Systems', 'Research & Academic', 'Social & Community', 'Business & Startup', 'Other'];
const DIFFICULTY = ['beginner', 'intermediate', 'advanced'];
// The verified Project showcase has its own, shorter list.
const SHOWCASE_CATEGORIES = new Set(CATEGORIES.slice(0, 8));
const link = (id) => `#/connect/projects/${id}`;

const SELECT = `
  SELECT j.*, ${C.PERSON},
    (SELECT COUNT(*) FROM community_project_members pm WHERE pm.project_id = j.id AND pm.left_at IS NULL) AS members,
    (SELECT COUNT(*) FROM community_project_applications pa WHERE pa.project_id = j.id AND pa.status = 'pending') AS waiting,
    (SELECT COUNT(*) FROM community_project_applications pa WHERE pa.project_id = j.id AND pa.status <> 'withdrawn') AS requests,
    (SELECT pa.status FROM community_project_applications pa WHERE pa.project_id = j.id AND pa.student_id = @me) AS my_application,
    (SELECT pm.role FROM community_project_members pm WHERE pm.project_id = j.id AND pm.user_id = @me AND pm.left_at IS NULL) AS my_role
  FROM community_projects j JOIN users u ON u.id = j.owner_id LEFT JOIN students s ON s.user_id = u.id`;

const mySkills = (id) => String(db.prepare('SELECT skills FROM students WHERE user_id = ?').pluck().get(id) || '').split(/[,;\n]+/).map(s => canonicalSkill(s)).filter(Boolean);

function shape(a, rows) {
  if (!rows.length) return [];
  const { group } = require('./posts');
  const ids = rows.map(r => r.id);
  const skills = group(db.prepare(`SELECT project_id, skill, canonical FROM community_project_skills WHERE project_id IN (${C.marks(ids)}) ORDER BY rowid`).all(...ids), 'project_id');
  const have = a.member ? mySkills(a.id) : [];
  return rows.map(r => {
    const need = skills.get(r.id) || [];
    const known = need.filter(n => have.some(h => skillFamilyMatch(h, n.canonical) >= 0.85));
    const places = Math.max(0, r.team_size - r.members);
    const accepting = r.status === 'visible' && ['open', 'in_progress'].includes(r.stage) && !!r.applications_open && places > 0;
    return {
      id: r.id, title: r.title, summary: r.summary, category: r.category, difficulty: r.difficulty, stage: r.stage, progress: r.progress, created_at: r.created_at, completed_at: r.completed_at,
      owner: C.person(r), skills: need.map(n => n.skill), known: known.map(n => n.skill), team_size: r.team_size, members: r.members, places, accepting, applications_open: !!r.applications_open,
      my_role: r.my_role || null, my_application: r.my_application || null, waiting: r.my_role === 'owner' ? r.waiting : undefined, requests: r.requests, status: r.status,
      removed_reason: r.status === 'removed' ? r.removed_reason : undefined,
      can_apply: accepting && !!a.member && !r.my_role && (!r.my_application || ['withdrawn', 'accepted'].includes(r.my_application))
    };
  });
}
const cards = (a, ids) => shape(a, db.prepare(`${SELECT} WHERE j.id IN (${ids.map((_, i) => `@p${i}`).join(',')}) AND j.status = 'visible'`).all({ me: a.id, ...Object.fromEntries(ids.map((v, i) => [`p${i}`, v])) }));

function row(a, id) {
  const r = db.prepare(`${SELECT} WHERE j.id = @id`).get({ me: a.id, id });
  if (!r || (r.status !== 'visible' && !a.moderator && r.owner_id !== a.id) || (!a.moderator && !r.my_role && C.blocked(a.id, r.owner_id))) throw C.refuse(404, 'That project does not exist, or it has been removed.');
  return r;
}
function owned(a, id) {
  const r = row(a, id);
  if (r.owner_id !== a.id) throw C.refuse(403, 'Only the owner of the project can do this.');
  if (r.status !== 'visible') throw C.refuse(409, 'A moderator removed this project.');
  return r;
}
const active = (r) => { if (!['open', 'in_progress'].includes(r.stage)) throw C.refuse(409, r.stage === 'completed' ? 'This project is finished.' : 'This project is closed.'); return r; };
const team = (id) => db.prepare('SELECT user_id FROM community_project_members WHERE project_id = ? AND left_at IS NULL').pluck().all(id);

const SORTS = {
  newest: 'j.id DESC',
  // Popular: students who asked to join, and likes on its posts, by anyone but the owner.
  popular: `((SELECT COUNT(*) FROM community_project_applications pa WHERE pa.project_id = j.id AND pa.status <> 'withdrawn') * 2
    + (SELECT COUNT(*) FROM community_likes l JOIN community_posts p ON p.id = l.post_id WHERE p.project_id = j.id AND l.user_id <> j.owner_id)) DESC, j.id DESC`
};
function list(a, q = {}) {
  const where = ["j.status = 'visible'", C.notBlocked('j.owner_id')];
  const args = { me: a.id };
  const view = q.view || 'open';
  if (view === 'open') where.push("j.stage IN ('open','in_progress')");
  else if (view === 'joinable') where.push("j.stage IN ('open','in_progress') AND j.applications_open = 1 AND (SELECT COUNT(*) FROM community_project_members pm WHERE pm.project_id = j.id AND pm.left_at IS NULL) < j.team_size");
  else if (view === 'completed') where.push("j.stage = 'completed'");
  else if (view === 'mine') { where.length = 0; where.push('EXISTS (SELECT 1 FROM community_project_members pm WHERE pm.project_id = j.id AND pm.user_id = @me AND pm.left_at IS NULL)'); }
  else if (view === 'requests') { where.length = 0; where.push("j.status = 'visible' AND EXISTS (SELECT 1 FROM community_project_applications pa WHERE pa.project_id = j.id AND pa.student_id = @me AND pa.status IN ('pending','declined'))"); }
  else if (view !== 'all') throw C.refuse(400, 'That list does not exist.');
  if (q.category) { where.push('j.category = @category'); args.category = String(q.category); }
  if (q.difficulty) { where.push('j.difficulty = @difficulty'); args.difficulty = String(q.difficulty); }
  if (q.skill) { where.push('EXISTS (SELECT 1 FROM community_project_skills k WHERE k.project_id = j.id AND k.canonical = @skill)'); args.skill = canonicalSkill(q.skill); }
  String(q.q || '').trim().split(/\s+/).filter(Boolean).slice(0, 6).forEach((w, i) => {
    args[`w${i}`] = C.like(w);
    where.push(`(j.title LIKE @w${i} ESCAPE '\\' OR j.summary LIKE @w${i} ESCAPE '\\' OR j.description LIKE @w${i} ESCAPE '\\' OR u.name LIKE @w${i} ESCAPE '\\' OR EXISTS (SELECT 1 FROM community_project_skills k WHERE k.project_id = j.id AND k.skill LIKE @w${i} ESCAPE '\\'))`);
  });
  const page = Math.max(1, Math.min(1000, C.toId(q.page) || 1));
  const cond = where.join(' AND ');
  const sort = q.sort || 'newest';
  if (sort === 'match') {
    // Those that ask for skills the student has, best first.
    const all = shape(a, db.prepare(`${SELECT} WHERE ${cond} ORDER BY j.id DESC LIMIT 400`).all(args)).filter(p => p.known.length && !p.my_role)
      .sort((x, y) => y.known.length / y.skills.length - x.known.length / x.skills.length || y.known.length - x.known.length || y.id - x.id);
    return { projects: all.slice((page - 1) * PAGE, page * PAGE), next: all.length > page * PAGE ? page + 1 : null, total: all.length };
  }
  if (!SORTS[sort]) throw C.refuse(400, 'Sort by newest, popular or match.');
  const rows = db.prepare(`${SELECT} WHERE ${cond} ORDER BY ${SORTS[sort]} LIMIT ${PAGE + 1} OFFSET @skip`).all({ ...args, skip: (page - 1) * PAGE });
  const total = db.prepare(`SELECT COUNT(*) FROM community_projects j JOIN users u ON u.id = j.owner_id WHERE ${cond}`).pluck().get(args);
  return { projects: shape(a, rows.slice(0, PAGE)), next: rows.length > PAGE ? page + 1 : null, total };
}

function detail(a, id) {
  const r = row(a, id);
  const p = shape(a, [r])[0];
  const people = db.prepare(`SELECT ${C.PERSON}, pm.role, pm.joined_at, pm.left_at, pm.showcase_project_id FROM community_project_members pm JOIN users u ON u.id = pm.user_id LEFT JOIN students s ON s.user_id = u.id
    WHERE pm.project_id = ? ORDER BY pm.role = 'owner' DESC, pm.joined_at`).all(id);
  const inTeam = !!r.my_role;
  Object.assign(p, {
    description: r.description, github_url: r.github_url, outcome: r.outcome, updated_at: r.updated_at,
    links: db.prepare('SELECT label, url FROM community_project_links WHERE project_id = ? ORDER BY id').all(id),
    files: F.filesOf('project_id', [id]).get(id),
    team: people.filter(m => !m.left_at).map(m => ({ ...C.person(m), team_role: m.role, joined_at: m.joined_at })),
    past: r.stage === 'completed' ? people.filter(m => m.left_at).map(m => C.person(m)) : [],
    updates: db.prepare(`SELECT x.id, x.body, x.progress, x.created_at, u.name AS author FROM community_project_updates x LEFT JOIN users u ON u.id = x.author_id WHERE x.project_id = ? ORDER BY x.id DESC LIMIT 30`).all(id),
    conversation_id: inTeam ? db.prepare('SELECT id FROM community_conversations WHERE project_id = ?').pluck().get(id) || null : null,
    in_showcase: inTeam ? people.find(m => m.person_id === a.id)?.showcase_project_id || null : null,
    can_edit: r.owner_id === a.id && r.status === 'visible', can_moderate: a.moderator && r.owner_id !== a.id
  });
  const mine = db.prepare('SELECT id, status, message, reply, created_at FROM community_project_applications WHERE project_id = ? AND student_id = ?').get(id, a.id);
  if (mine) p.application = mine;
  if (r.owner_id === a.id) p.applications = applications(a, id);
  seen(a.id, ['project'], link(id));
  return p;
}
function applications(a, id) {
  return db.prepare(`SELECT pa.id, pa.message, pa.status, pa.reply, pa.created_at, ${C.PERSON}, s.skills FROM community_project_applications pa JOIN users u ON u.id = pa.student_id LEFT JOIN students s ON s.user_id = u.id
    WHERE pa.project_id = ? AND pa.status IN ('pending','declined') ORDER BY pa.status = 'pending' DESC, pa.updated_at DESC`).all(id)
    .map(x => ({ id: x.id, message: x.message, status: x.status, reply: x.reply, created_at: x.created_at, person: C.person(x), skills: String(x.skills || '').split(/[,;\n]+/).map(s => s.trim()).filter(Boolean).slice(0, 12) }));
}

/* ------------------------------------------------------------- writing */
function check(b, current) {
  const v = {
    title: C.text(b.title, 'Title', 120, { required: true, min: 5 }).replace(/\s+/g, ' '),
    summary: C.text(b.summary, 'Short summary', 200).replace(/\s+/g, ' '),
    description: C.text(b.description, 'Description', 6000, { required: true, min: 30 }),
    category: C.oneOf(b.category, CATEGORIES, 'Choose a category from the list.'),
    difficulty: C.oneOf(b.difficulty, DIFFICULTY, 'Choose beginner, intermediate or advanced.'),
    team_size: Number(b.team_size), github_url: C.url(b.github_url, 'GitHub repository'), applications_open: b.applications_open === undefined ? (current?.applications_open ?? 1) : C.flag(b.applications_open)
  };
  if (!Number.isInteger(v.team_size) || v.team_size < 1 || v.team_size > 20) throw C.refuse(400, 'The team can have 1 to 20 members, counting you.');
  if (v.github_url && !/^https?:\/\/(www\.)?github\.com\/[^/]+\/[^/]+/i.test(v.github_url)) throw C.refuse(400, 'The GitHub link must open a repository, for example https://github.com/name/project');
  const raw = Array.isArray(b.skills) ? b.skills : String(b.skills || '').split(',');
  const skills = new Map();
  for (const s of raw) { const t = C.text(s, 'Each skill', 40).replace(/\s+/g, ' '); const c = canonicalSkill(t); if (c && !skills.has(c)) skills.set(c, t); }
  if (!skills.size) throw C.refuse(400, 'Add at least one skill the project needs.');
  if (skills.size > 12) throw C.refuse(400, 'Add up to 12 skills.');
  if (b.links !== undefined && !Array.isArray(b.links)) throw C.refuse(400, 'Reference links must be a list.');
  const links = new Map();
  for (const l of b.links || []) { const u = C.url(typeof l === 'string' ? l : l?.url, 'Each reference link'); if (u) links.set(u, C.text(typeof l === 'string' ? '' : l.label, 'Link name', 80)); }
  if (links.size > 5) throw C.refuse(400, 'Add up to 5 reference links.');
  return { v, skills, links };
}
function saveParts(id, skills, links) {
  db.prepare('DELETE FROM community_project_skills WHERE project_id = ?').run(id);
  skills.forEach((s, c) => db.prepare('INSERT INTO community_project_skills (project_id, skill, canonical) VALUES (?, ?, ?)').run(id, s, c));
  db.prepare('DELETE FROM community_project_links WHERE project_id = ?').run(id);
  links.forEach((label, u) => db.prepare('INSERT INTO community_project_links (project_id, label, url) VALUES (?, ?, ?)').run(id, label, u));
}
/** Puts the project into the feed, in the channel made for it (or the first open one). */
function announceInFeed(a, id, slug, category, body) {
  const ch = db.prepare("SELECT id FROM community_channels WHERE is_active = 1 AND post_policy = 'everyone' ORDER BY slug = ? DESC, sort_order LIMIT 1").pluck().get(slug);
  if (ch) db.prepare('INSERT INTO community_posts (author_id, channel_id, category, body, project_id) VALUES (?, ?, ?, ?, ?)').run(a.id, ch, category, body, id);
}

function create(a, b) {
  const { v, skills, links } = check(b);
  if (db.prepare("SELECT 1 FROM community_projects WHERE owner_id = ? AND title = ? AND stage IN ('open','in_progress') AND status = 'visible'").get(a.id, v.title)) throw C.refuse(409, 'You already have a project with this title.');
  if (db.prepare("SELECT COUNT(*) FROM community_projects WHERE owner_id = ? AND stage IN ('open','in_progress') AND status = 'visible'").pluck().get(a.id) >= 10) throw C.refuse(409, 'You already run 10 projects. Finish or close one first.');
  return db.transaction(() => {
    const id = db.prepare('INSERT INTO community_projects (owner_id, title, summary, description, category, difficulty, team_size, github_url, applications_open) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(a.id, v.title, v.summary, v.description, v.category, v.difficulty, v.team_size, v.github_url, v.applications_open).lastInsertRowid;
    saveParts(id, skills, links);
    F.attach('project_id', id, a.id, b.files);
    db.prepare("INSERT INTO community_project_members (project_id, user_id, role) VALUES (?, ?, 'owner')").run(id, a.id);
    if (C.flag(b.share)) announceInFeed(a, id, 'projects', 'Project Ideas', v.team_size > 1 ? 'I am looking for people to build this with.' : 'I am working on this project.');
    return id;
  })();
}
function edit(a, id, b) {
  const r = owned(a, id);
  const { v, skills, links } = check(b, r);
  if (v.team_size < r.members) throw C.refuse(409, `The team already has ${r.members} members.`);
  db.transaction(() => {
    db.prepare("UPDATE community_projects SET title = ?, summary = ?, description = ?, category = ?, difficulty = ?, team_size = ?, github_url = ?, applications_open = ?, updated_at = datetime('now') WHERE id = ?")
      .run(v.title, v.summary, v.description, v.category, v.difficulty, v.team_size, v.github_url, v.applications_open, id);
    saveParts(id, skills, links);
    F.attach('project_id', id, a.id, b.files);
    db.prepare("UPDATE community_conversations SET title = ? WHERE project_id = ?").run(v.title, id);
  })();
}
/** Only a project without a team can vanish. Others are closed, so members keep their history and chat. */
function remove(a, id) {
  owned(a, id);
  if (db.prepare("SELECT COUNT(*) FROM community_project_members WHERE project_id = ? AND role = 'member'").pluck().get(id)) throw C.refuse(409, 'Other students worked on this project, so it cannot be deleted. Close it instead.');
  db.transaction(() => {
    F.discard('project_id', id);
    R.revoke('project', id);
    db.prepare("DELETE FROM community_posts WHERE project_id = ? AND author_id = ?").run(id, a.id);
    db.prepare('DELETE FROM community_projects WHERE id = ?').run(id);
  })();
}

/* ------------------------------------------------------------ the team */
function apply(a, id, b) {
  const r = active(row(a, id));
  if (r.my_role) throw C.refuse(409, 'You are already in this team.');
  if (r.my_application === 'pending') throw C.refuse(409, 'You already asked to join this project.');
  if (r.my_application === 'declined') throw C.refuse(409, 'The owner declined your request for this project.');
  if (r.status !== 'visible' || !r.applications_open) throw C.refuse(409, 'This project is not taking requests now.');
  if (r.members >= r.team_size) throw C.refuse(409, 'This team is full.');
  const message = C.text(b.message, 'Message', 1000, { required: true, min: 10 });
  if (db.prepare("SELECT COUNT(*) FROM community_project_applications WHERE student_id = ? AND status = 'pending'").pluck().get(a.id) >= 15) throw C.refuse(409, 'You have 15 requests waiting for an answer. Withdraw one first.');
  db.prepare(`INSERT INTO community_project_applications (project_id, student_id, message) VALUES (?, ?, ?)
    ON CONFLICT (project_id, student_id) DO UPDATE SET status = 'pending', message = excluded.message, reply = '', decided_by = NULL, decided_at = NULL, updated_at = datetime('now')`).run(id, a.id, message);
  notice(r.owner_id, 'project', { title: `${a.user.name} wants to join ${r.title}`, body: message, link: link(id), from: a.id });
}
function withdraw(a, id) {
  if (!db.prepare("UPDATE community_project_applications SET status = 'withdrawn', updated_at = datetime('now') WHERE project_id = ? AND student_id = ? AND status = 'pending'").run(id, a.id).changes) throw C.refuse(409, 'You have no request waiting for this project.');
}
function decide(a, id, applicationId, b) {
  const r = active(owned(a, id));
  const accept = C.oneOf(b.decision, ['accept', 'decline'], 'Choose accept or decline.') === 'accept';
  const reply = C.text(b.reply, 'Reply', 500);
  const student = db.transaction(() => {
    const x = db.prepare('SELECT * FROM community_project_applications WHERE id = ? AND project_id = ?').get(applicationId, id);
    if (!x) throw C.refuse(404, 'That request does not exist.');
    if (x.status !== 'pending' && !(accept && x.status === 'declined')) throw C.refuse(409, x.status === 'withdrawn' ? 'The student withdrew this request.' : 'You already answered this request.');
    if (accept) {
      if (team(id).length >= r.team_size) throw C.refuse(409, 'The team is full. Raise the team size first.');
      if (!C.activeMember(x.student_id)) throw C.refuse(409, 'This student is not active in the community now.');
      db.prepare(`INSERT INTO community_project_members (project_id, user_id) VALUES (?, ?) ON CONFLICT (project_id, user_id) DO UPDATE SET left_at = NULL, joined_at = datetime('now')`).run(id, x.student_id);
    }
    db.prepare("UPDATE community_project_applications SET status = ?, reply = ?, decided_by = ?, decided_at = datetime('now'), updated_at = datetime('now') WHERE id = ?").run(accept ? 'accepted' : 'declined', reply, a.id, x.id);
    if (accept) R.award(x.student_id, 'team_join', 'project', id, a.id);
    return x.student_id;
  })();
  if (accept) require('./chat').syncProject(id, `${C.personById(student).name} joined the team`);
  notice(student, 'project', accept
    ? { title: `You are in the team of ${r.title}`, body: reply || `${a.user.name} accepted your request. Say hello in the team chat.`, link: link(id), from: a.id }
    : { title: `Your request for ${r.title} was declined`, body: reply || 'Look for another project that needs your skills.', link: link(id), from: a.id });
}
function leaveTeam(id, userId, line) {
  db.prepare("UPDATE community_project_members SET left_at = datetime('now') WHERE project_id = ? AND user_id = ? AND left_at IS NULL").run(id, userId);
  require('./chat').syncProject(id, line);
}
function removeMember(a, id, userId) {
  const r = active(owned(a, id));
  if (userId === a.id) throw C.refuse(400, 'You own this project. Hand it over first.');
  if (!team(id).includes(userId)) throw C.refuse(404, 'That student is not in the team.');
  leaveTeam(id, userId, `${C.personById(userId).name} left the team`);
  // They may not simply ask again: that is for the owner to change, by accepting them.
  db.prepare("UPDATE community_project_applications SET status = 'declined', updated_at = datetime('now') WHERE project_id = ? AND student_id = ?").run(id, userId);
  notice(userId, 'project', { title: `You were removed from ${r.title}`, body: 'The project owner changed the team.', link: link(id), from: a.id });
}
function leave(a, id) {
  const r = active(row(a, id));
  if (!r.my_role) throw C.refuse(409, 'You are not in this team.');
  if (r.my_role === 'owner') throw C.refuse(409, 'You own this project. Hand it over to a team member, or close it.');
  leaveTeam(id, a.id, `${a.user.name} left the team`);
  db.prepare("UPDATE community_project_applications SET status = 'withdrawn', updated_at = datetime('now') WHERE project_id = ? AND student_id = ?").run(id, a.id);
  notice(r.owner_id, 'project', { title: `${a.user.name} left ${r.title}`, body: '', link: link(id), from: a.id });
}
function handOver(a, id, userId) {
  const r = owned(a, id);
  if (userId === a.id || !team(id).includes(userId)) throw C.refuse(400, 'Choose a member of the team.');
  if (!C.activeMember(userId)) throw C.refuse(409, 'This student is not active in the community now.');
  db.transaction(() => {
    db.prepare('UPDATE community_projects SET owner_id = ? WHERE id = ?').run(userId, id);
    db.prepare("UPDATE community_project_members SET role = CASE user_id WHEN ? THEN 'owner' ELSE 'member' END WHERE project_id = ?").run(userId, id);
  })();
  require('./chat').syncProject(id, `${C.personById(userId).name} now runs the project`);
  notice(userId, 'project', { title: `You now run ${r.title}`, body: `${a.user.name} handed the project over to you.`, link: link(id), from: a.id });
}

/* ------------------------------------------------------------ progress */
function update(a, id, b) {
  const r = active(row(a, id));
  if (!r.my_role) throw C.refuse(403, 'Only the team can update the project.');
  if (r.status !== 'visible') throw C.refuse(409, 'A moderator removed this project.');
  const body = C.text(b.body, 'Update', 1000, { required: true, min: 5 });
  const progress = b.progress === undefined || b.progress === '' ? r.progress : Number(b.progress);
  if (!Number.isInteger(progress) || progress < 0 || progress > 100) throw C.refuse(400, 'Progress must be a whole number from 0 to 100.');
  db.transaction(() => {
    db.prepare('INSERT INTO community_project_updates (project_id, author_id, body, progress) VALUES (?, ?, ?, ?)').run(id, a.id, body, progress);
    db.prepare("UPDATE community_projects SET progress = ?, stage = 'in_progress', updated_at = datetime('now') WHERE id = ?").run(progress, id);
  })();
  team(id).forEach(u => notice(u, 'project', { title: `New update on ${r.title}`, body, link: link(id), from: a.id, fold: true }));
}
function complete(a, id, b) {
  const r = active(owned(a, id));
  const outcome = C.text(b.outcome, 'Result', 2000, { required: true, min: 20 });
  db.transaction(() => {
    db.prepare("UPDATE community_projects SET stage = 'completed', progress = 100, applications_open = 0, outcome = ?, completed_at = datetime('now'), updated_at = datetime('now') WHERE id = ?").run(outcome, id);
    db.prepare("UPDATE community_project_applications SET status = 'declined', reply = 'The project is finished.', updated_at = datetime('now') WHERE project_id = ? AND status = 'pending'").run(id);
    if (C.flag(b.share)) announceInFeed(a, id, 'showcase', 'Achievements', outcome);
    R.completeProject(id);
  })();
  team(id).forEach(u => notice(u, 'project', { title: `${r.title} is finished`, body: 'Well done. You can add it to your Project showcase from the project page.', link: link(id), from: a.id }));
}
/** Stops a project that will not be finished, or opens a closed or finished one again. */
function setStage(a, id, stage) {
  const r = owned(a, id);
  C.oneOf(stage, ['closed', 'in_progress'], 'Choose closed or in_progress.');
  if (stage === 'closed') active(r);
  else if (!['closed', 'completed'].includes(r.stage)) throw C.refuse(409, 'This project is already open.');
  db.transaction(() => {
    db.prepare("UPDATE community_projects SET stage = ?, completed_at = NULL, updated_at = datetime('now') WHERE id = ?").run(stage, id);
    if (stage === 'closed') db.prepare("UPDATE community_project_applications SET status = 'declined', reply = 'The project was closed.', updated_at = datetime('now') WHERE project_id = ? AND status = 'pending'").run(id);
    if (r.stage === 'completed') R.revoke('project', id, 'project_complete');
  })();
  team(id).forEach(u => notice(u, 'project', { title: `${r.title} was ${stage === 'closed' ? 'closed' : 'opened again'}`, body: '', link: link(id), from: a.id }));
}

/**
 * Copies a finished project into the student's own Project showcase, where an
 * officer verifies it as usual. Each team member does this for themselves and
 * says what their part was.
 */
function toShowcase(a, id, b) {
  const r = row(a, id);
  if (!r.my_role || r.stage !== 'completed') throw C.refuse(409, 'Only the team of a finished project can do this.');
  const contribution = C.text(b.contribution, 'Your contribution', 1000, { required: true, min: 15 });
  if (db.prepare('SELECT showcase_project_id FROM community_project_members WHERE project_id = ? AND user_id = ?').pluck().get(id, a.id)) throw C.refuse(409, 'This project is already in your showcase.');
  const names = team(id).map(u => C.personById(u).name);
  const made = db.transaction(() => {
    const pid = db.prepare(`INSERT INTO student_projects (student_id, title, description, category, github_url, completion_date, project_type, team_size, team_members, contribution) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(a.id, r.title, `${r.description}\n\nResult: ${r.outcome}`.slice(0, 5000), SHOWCASE_CATEGORIES.has(r.category) ? r.category : 'Other', r.github_url, r.completed_at.slice(0, 10), names.length > 1 ? 'team' : 'individual', names.length, names.length > 1 ? names.join(', ') : '', contribution).lastInsertRowid;
    db.prepare('SELECT skill FROM community_project_skills WHERE project_id = ?').pluck().all(id).forEach(s => db.prepare("INSERT OR IGNORE INTO project_technologies (project_id, name, kind) VALUES (?, ?, 'technology')").run(pid, s));
    db.prepare("INSERT INTO project_reviews (project_id, reviewer_id, from_status, to_status, github_verified, feedback) VALUES (?, ?, NULL, 'Pending Review', 0, 'Added from a finished MESKC CONNECT project.')").run(pid, a.id);
    db.prepare('UPDATE community_project_members SET showcase_project_id = ? WHERE project_id = ? AND user_id = ?').run(pid, id, a.id);
    return pid;
  })();
  try { require('../recommender').refreshStudentRecommendations(a.id, 'profile_updated', `Submitted project "${r.title}".`); } catch (e) { console.error('Project recommendation refresh failed:', e); }
  return made;
}

/** What a person worked on, for their profile. */
const historyOf = (a, userId) => shape(a, db.prepare(`${SELECT} JOIN community_project_members h ON h.project_id = j.id AND h.user_id = @u WHERE j.status = 'visible' AND ${C.notBlocked('j.owner_id')} ORDER BY j.stage = 'completed' DESC, h.joined_at DESC LIMIT 20`).all({ me: a.id, u: userId }))
  .map(p => ({ ...p, role: p.owner.id === userId ? 'Owner' : 'Team member' }));

module.exports = { CATEGORIES, DIFFICULTY, cards, list, detail, create, edit, remove, apply, withdraw, decide, removeMember, leave, handOver, update, complete, setStage, toShowcase, historyOf, team, link };
