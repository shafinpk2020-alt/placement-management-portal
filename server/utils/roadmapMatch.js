'use strict';
/**
 * How well a career roadmap suits one student, out of 100:
 *   skills they already have 50, department 30, interests, projects and certificates 20.
 * It orders and filters the roadmap page. It is guidance, never an eligibility rule.
 */
const { canonicalSkill, hasWords, RELATED_SKILL_FAMILIES, RELATED_DEPT_CLUSTERS } = require('./recommender');

const STRONG = 60;
const GOOD = 40;
const ENOUGH_SKILLS = 4; // knowing this many of a roadmap's skills is a full skills score

/** "PostgreSQL / SQLite" names two skills; "CI/CD" and "TCP/IP" name one. */
const parts = (skill) => String(skill).split(/\s+\/\s+|\s+&\s+/).map(canonicalSkill).filter(Boolean);

function skillFit(roadmapSkill, mine) {
  let best = 0;
  for (const want of parts(roadmapSkill)) {
    for (const have of mine) {
      if (want === have || hasWords(want, have) || hasWords(have, want)) return 1;
      if (RELATED_SKILL_FAMILIES.some(f => f.includes(want) && f.includes(have))) best = 0.4;
    }
  }
  return best;
}

const departmentList = (raw) => String(raw || '').split(',').map(s => s.trim()).filter(Boolean);

/** Roadmaps can only be matched once the student has given a department or some skills. */
const canMatch = (profile) => Boolean(profile && (profile.department || profile.all_skills.length));

function matchRoadmap(profile, roadmap) {
  const mine = profile.all_skills.map(canonicalSkill).filter(Boolean);
  const skills = [...new Set((roadmap.steps || []).flatMap(s => (Array.isArray(s?.skills) ? s.skills : [])).map(String))];
  const fits = skills.map(s => [s, skillFit(s, mine)]);
  const have = fits.filter(([, f]) => f === 1).map(([s]) => s);
  const next = fits.filter(([, f]) => f < 1).sort((a, b) => b[1] - a[1]).map(([s]) => s);
  const related = Math.min(1, fits.filter(([, f]) => f > 0 && f < 1).length * 0.4);
  const skillScore = Math.min(1, (have.length + related) / Math.min(ENOUGH_SKILLS, skills.length || ENOUGH_SKILLS));

  const depts = departmentList(roadmap.departments);
  const mineDept = profile.department || '';
  const near = RELATED_DEPT_CLUSTERS.find(c => c.includes(mineDept));
  let deptScore = 0;
  if (!depts.length) deptScore = 0.6;
  else if (depts.includes(mineDept)) deptScore = 1;
  else if (near && depts.some(d => near.includes(d))) deptScore = 0.4;

  // Interests, projects and certificates, in the student's own words.
  const corpus = `${profile.interest_corpus} ${profile.project_corpus} ${profile.certifications.join(' ')}`;
  const terms = [...new Set([String(roadmap.role_track || '').toLowerCase(), ...skills.flatMap(parts)])].filter(t => t.length > 2 && t !== 'communication');
  const hits = terms.filter(t => hasWords(corpus, t));
  const interestScore = hits.length > 1 ? 1 : hits.length ? 0.6 : 0;

  const score = Math.round(skillScore * 50 + deptScore * 30 + interestScore * 20);
  const reasons = [];
  if (have.length) reasons.push(`You already know ${have.slice(0, 3).join(', ')}${have.length > 3 ? ` and ${have.length - 3} more` : ''}.`);
  if (deptScore === 1) reasons.push(`It suits ${mineDept} students.`);
  else if (!depts.length) reasons.push('It is open to every department.');
  else if (deptScore) reasons.push(`It suits departments close to ${mineDept}.`);
  if (hits.length) reasons.push('It fits the interests, projects or certificates in your profile.');

  return { score, level: score >= STRONG ? 'strong' : score >= GOOD ? 'good' : 'explore', reasons, have, next: next.slice(0, 5) };
}

module.exports = { matchRoadmap, canMatch, departmentList };
