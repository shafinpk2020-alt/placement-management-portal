'use strict';
/**
 * Figures for the events dashboards. Everything is counted from the records at
 * the moment of asking. "Attended" means checked in to at least one session;
 * "completed" means the event's attendance requirement was met. Rates look only
 * at events that have finished, so upcoming ones never drag them down.
 */
const db = require('../db');
const E = require('./events');

const pct = (part, whole) => (whole ? Math.round((part / whole) * 1000) / 10 : null);
const one = (v) => (v === null || v === undefined ? null : Math.round(v * 10) / 10);

function eventAnalytics(user, filters = {}) {
  const scope = E.visibleTo(user);
  const where = [scope.sql, "e.status IN ('published','completed')"];
  const params = [...scope.params];
  if (filters.from) { where.push('e.starts_at >= ?'); params.push(filters.from); }
  if (filters.to) { where.push('e.starts_at < ?'); params.push(`${filters.to}T99`); }
  if (filters.category_id) { where.push('e.category_id = ?'); params.push(filters.category_id); }
  const events = `SELECT e.*, c.name AS category, c.track FROM events e JOIN event_categories c ON c.id = e.category_id WHERE ${where.join(' AND ')}`;
  const dept = filters.department ? 'AND s.department = ?' : '';
  const deptParams = filters.department ? [filters.department] : [];
  const people = [...params, ...deptParams];
  const cte = `WITH ev AS (${events}), reg AS (
    SELECT r.student_id, r.event_id, COALESCE(NULLIF(s.department, ''), 'Not stated') AS department, ev.category, ev.track, ev.title, ev.starts_at, (ev.status = 'completed') AS done,
      EXISTS (SELECT 1 FROM event_attendance a WHERE a.registration_id = r.id AND a.status = 'present') AS attended,
      (r.completed_at IS NOT NULL) AS completed,
      EXISTS (SELECT 1 FROM event_certificates x WHERE x.event_id = r.event_id AND x.student_id = r.student_id AND x.status = 'issued') AS certified
    FROM event_registrations r JOIN ev ON ev.id = r.event_id LEFT JOIN students s ON s.user_id = r.student_id
    WHERE r.status = 'registered' ${dept})`;
  const all = (sql) => db.prepare(`${cte} ${sql}`).all(...people);
  const get = (sql) => db.prepare(`${cte} ${sql}`).get(...people);

  const ev = db.prepare(`WITH ev AS (${events}) SELECT COUNT(*) AS total, COALESCE(SUM(status = 'completed'), 0) AS conducted, COALESCE(SUM(status = 'published'), 0) AS upcoming FROM ev`).get(...params);
  const t = get(`SELECT COUNT(*) AS registrations, COUNT(DISTINCT student_id) AS students, COALESCE(SUM(done), 0) AS due, COALESCE(SUM(done AND attended), 0) AS attended,
    COALESCE(SUM(done AND completed), 0) AS completed, COALESCE(SUM(certified), 0) AS certificates FROM reg`);
  const measures = `COUNT(*) AS registrations, SUM(done) AS due, SUM(done AND attended) AS attended, SUM(done AND completed) AS completed, SUM(certified) AS certificates, COUNT(DISTINCT student_id) AS students`;
  const rate = (r) => ({ ...r, attendance_pct: pct(r.attended, r.due) });

  const strength = new Map(db.prepare("SELECT COALESCE(NULLIF(s.department, ''), 'Not stated') AS d, COUNT(*) AS n FROM students s JOIN users u ON u.id = s.user_id WHERE u.status = 'active' GROUP BY 1").all().map(r => [r.d, r.n]));
  const eventsBy = new Map(db.prepare(`WITH ev AS (${events}) SELECT category, COUNT(*) AS n FROM ev GROUP BY category`).all(...params).map(r => [r.category, r.n]));
  const categories = all(`SELECT category, ${measures} FROM reg GROUP BY category`);
  for (const [category] of eventsBy) if (!categories.some(c => c.category === category)) categories.push({ category, registrations: 0, due: 0, attended: 0, completed: 0, certificates: 0, students: 0 });

  // Feedback counts everyone who rated, within the same events and department.
  const fb = `FROM event_feedback f JOIN ev ON ev.id = f.event_id LEFT JOIN students s ON s.user_id = f.student_id WHERE 1 = 1 ${dept}`;
  const fbAll = (sql) => db.prepare(`WITH ev AS (${events}) ${sql}`).all(...people);
  const [f] = fbAll(`SELECT COUNT(*) AS responses, AVG(f.rating) AS rating, AVG(f.content) AS content, AVG(f.speaker) AS speaker, AVG(f.organisation) AS organisation, AVG(f.recommend) * 100 AS recommend ${fb}`);

  return {
    totals: { events: ev.total, conducted: ev.conducted, upcoming: ev.upcoming, ...t, attendance_pct: pct(t.attended, t.due), completion_pct: pct(t.completed, t.due) },
    categories: categories.map(c => ({ ...rate(c), events: eventsBy.get(c.category) || 0 })).sort((a, b) => b.registrations - a.registrations || b.events - a.events),
    departments: all(`SELECT department, ${measures} FROM reg GROUP BY department ORDER BY students DESC, registrations DESC`).map(d => ({ ...rate(d), strength: strength.get(d.department) || 0 })),
    months: all(`SELECT substr(starts_at, 1, 7) AS month, ${measures} FROM reg GROUP BY 1 ORDER BY 1`),
    workshops: all(`SELECT title, event_id, ${measures} FROM reg WHERE track IN ('workshop','internship','career') AND done GROUP BY event_id ORDER BY starts_at DESC LIMIT 12`).map(w => ({ ...w, completion_pct: pct(w.completed, w.due) })),
    top_events: all(`SELECT title, event_id, category, ${measures} FROM reg GROUP BY event_id ORDER BY registrations DESC, attended DESC LIMIT 8`).map(rate),
    satisfaction: {
      responses: f.responses, rating: one(f.rating), content: one(f.content), speaker: one(f.speaker), organisation: one(f.organisation), recommend_pct: f.recommend === null ? null : Math.round(f.recommend),
      response_pct: pct(f.responses, t.attended),
      spread: [5, 4, 3, 2, 1].map(n => ({ rating: n, count: fbAll(`SELECT COUNT(*) AS n ${fb} AND f.rating = ${n}`)[0].n })),
      categories: fbAll(`SELECT ev.category, COUNT(*) AS responses, AVG(f.rating) AS rating ${fb} GROUP BY ev.category ORDER BY rating DESC`).map(r => ({ ...r, rating: one(r.rating) }))
    }
  };
}

module.exports = { eventAnalytics };
