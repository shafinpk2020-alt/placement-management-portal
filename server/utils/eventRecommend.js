'use strict';
/**
 * Which events suit a student. Fixed rules with published points, no AI:
 * the page shows every point and the reason for it.
 */
const db = require('../db');
const E = require('./events');
const { buildStudentProfile, canonicalSkill, hasWords, skillFamilyMatch } = require('./recommender');

const RULES = [
  { key: 'role', label: 'Fits your target job', points: 25 },
  { key: 'missing', label: 'Teaches skills you are missing', points: 25 },
  { key: 'interests', label: 'Matches your interests', points: 20 },
  { key: 'skills', label: 'Builds on skills you have', points: 10 },
  { key: 'department', label: 'Meant for your department', points: 10 },
  { key: 'history', label: 'Like events you attended', points: 10 }
];
const list = (raw) => { try { const v = JSON.parse(raw || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
const words = (raw) => String(raw || '').split(/[,;\n]+/).map(s => s.trim()).filter(Boolean);
const either = (a, b) => hasWords(a, b) || hasWords(b, a);

/** Everything the rules look at, read once for a student. */
function studentContext(studentId) {
  const profile = buildStudentProfile(studentId);
  if (!profile) return null;
  const have = new Set(profile.all_skills.map(canonicalSkill));
  for (const s of E.verifiedSkills(studentId)) have.add(s.canonical);

  const roadmaps = db.prepare("SELECT r.id, r.role_track, r.steps_json, (p.student_id IS NOT NULL) AS followed FROM career_roadmaps r LEFT JOIN roadmap_progress p ON p.roadmap_id = r.id AND p.student_id = ? WHERE r.status = 'published' AND r.is_visible = 1").all(studentId);
  const target = String(profile.target_role || '').trim();
  const roles = [...new Set([target, ...roadmaps.filter(r => r.followed).map(r => r.role_track)].filter(Boolean))];

  // Missing skills: what the student's target roadmap teaches and what drives that suit them ask for.
  const missing = new Map();
  const need = (skill, why) => { const c = canonicalSkill(skill); if (c && !have.has(c) && !missing.has(c)) missing.set(c, { skill, why }); };
  roadmaps.filter(r => r.followed || (target && either(r.role_track, target)))
    .forEach(r => list(r.steps_json).forEach(s => (Array.isArray(s?.skills) ? s.skills : []).forEach(k => need(String(k), `the ${r.role_track} roadmap`))));
  db.prepare(`SELECT j.missing_skills_json FROM job_recommendations j JOIN drives d ON d.id = j.drive_id
    WHERE j.student_id = ? AND d.status = 'open' AND j.hard_fail = 0 ORDER BY j.match_score DESC LIMIT 5`).all(studentId)
    .forEach(r => list(r.missing_skills_json).forEach(k => need(String(k), 'open drives that suit you')));

  const history = new Map(db.prepare(`
    SELECT c.track, MAX(COALESCE(f.rating, 0)) AS best FROM event_registrations r JOIN events e ON e.id = r.event_id JOIN event_categories c ON c.id = e.category_id
    LEFT JOIN event_feedback f ON f.event_id = e.id AND f.student_id = r.student_id
    WHERE r.student_id = ? AND r.status = 'registered' AND EXISTS (SELECT 1 FROM event_attendance a WHERE a.registration_id = r.id AND a.status = 'present')
    GROUP BY c.track`).all(studentId).map(h => [h.track, h.best]));

  return { profile, have, target, roles, missing, interests: profile.interests, history };
}

function scoreEvent(ctx, event, skills) {
  const canon = skills.map(s => [s, canonicalSkill(s)]);
  const text = [event.title, event.summary, event.target_roles, skills.join(', ')].join('. ');
  const points = {};
  const reasons = [];
  const give = (key, share, reason) => {
    points[key] = Math.round(RULES.find(r => r.key === key).points * share);
    if (reason) reasons.push(reason);
  };

  const eventRoles = words(event.target_roles);
  const role = ctx.roles.find(r => eventRoles.some(t => either(t, r))) || ctx.roles.find(r => hasWords(event.title, r));
  if (role) give('role', 1, `It is aimed at ${role}, a job you are working towards.`);

  const gaps = canon.filter(([, c]) => ctx.missing.has(c));
  if (gaps.length) give('missing', gaps.length > 1 ? 1 : 0.7, `It covers ${gaps.slice(0, 3).map(([s]) => s).join(', ')}, which ${gaps.length > 1 ? 'are' : 'is'} asked for by ${ctx.missing.get(gaps[0][1]).why} and not on your profile.`);

  const liked = ctx.interests.filter(i => i.length > 2 && hasWords(text, i));
  if (liked.length) give('interests', liked.length > 1 ? 1 : 0.7, `It matches your interest in ${liked.slice(0, 2).join(' and ')}.`);

  const known = canon.filter(([, c]) => ctx.have.has(c) || [...ctx.have].some(h => skillFamilyMatch(h, c) >= 0.35));
  if (known.length) give('skills', known.length > 1 ? 1 : 0.6, `It builds on what you know: ${known.slice(0, 2).map(([s]) => s).join(', ')}.`);

  if (ctx.history.has(event.track)) {
    const enjoyed = ctx.history.get(event.track) >= 4;
    give('history', enjoyed ? 1 : 0.5, enjoyed ? 'You rated a similar event highly.' : 'You attended a similar event.');
  }
  const personal = reasons.length > 0;
  if (event.allowed_departments) give('department', 1, `It is meant for ${ctx.profile.department} students.`);
  else give('department', 0.5, null);

  return { score: Object.values(points).reduce((a, b) => a + b, 0), personal, reasons, breakdown: RULES.map(r => ({ ...r, got: points[r.key] || 0 })) };
}

/** Upcoming events the student may join and has not joined, best first. */
function recommendEvents(studentId, limit = 6) {
  const ctx = studentContext(studentId);
  if (!ctx) return { items: [], rules: RULES, based_on: {} };
  const rows = db.prepare(`${E.EVENT_SQL} WHERE e.status = 'published' AND e.ends_at > ? AND NOT EXISTS (
    SELECT 1 FROM event_registrations r WHERE r.event_id = e.id AND r.student_id = ? AND r.status IN ('registered','waitlisted','removed'))`).all(E.local(), studentId);
  const items = rows
    .filter(e => E.eligibility(e, ctx.profile).eligible && (e.registration_mode === 'external' || E.registrationState(e).open))
    .map(e => ({ event: e, match: scoreEvent(ctx, e, E.skillsOf(e.id)) }))
    .filter(x => x.match.personal)
    .sort((a, b) => b.match.score - a.match.score || a.event.starts_at.localeCompare(b.event.starts_at))
    .slice(0, limit);
  return {
    items, rules: RULES,
    based_on: {
      target_role: ctx.target, roles: ctx.roles, interests: ctx.interests, skills: ctx.profile.all_skills.slice(0, 12),
      missing: [...ctx.missing.values()].slice(0, 8).map(m => m.skill)
    }
  };
}

module.exports = { recommendEvents, RULES };
