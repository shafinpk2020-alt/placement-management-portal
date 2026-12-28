'use strict';
/**
 * Event certificates: who may get one, issuing, revoking and drawing them.
 * They use the Skill Academy's certificate design with the event's own words,
 * and are drawn from the stored record each time, so no file can be swapped.
 */
const crypto = require('crypto');
const db = require('../db');
const { COLLEGE, PUBLIC_BASE_URL } = require('../config');
const { buildCertificatePdf, buildCertificateSvg } = require('./certificatePdf');
const { notify } = require('./notify');
const E = require('./events');

const CODE_RX = /^MEVT-\d{4}-[A-HJ-NP-Z2-9]{10}$/;
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => `MEVT-${new Date().getFullYear()}-${[...crypto.randomBytes(10)].map(b => LETTERS[b % 32]).join('')}`;
const COMPLETION_TRACKS = ['workshop', 'internship', 'career'];

const findCertificate = (code) => {
  const c = String(code || '').trim().toUpperCase();
  return CODE_RX.test(c) ? db.prepare('SELECT * FROM event_certificates WHERE certificate_code = ?').get(c) || null : null;
};
const verifyUrl = (req, code) => `${PUBLIC_BASE_URL || `${req.protocol}://${req.get('host')}`}/verify/${code}`;

/** Every confirmed participant with what decides their certificate. */
function certificateRows(eventId) {
  return db.prepare(`
    SELECT r.id AS registration_id, r.student_id, r.completed_at, u.name, s.roll_no, s.department, s.batch_year,
      (SELECT COUNT(*) FROM event_attendance a WHERE a.registration_id = r.id AND a.status = 'present') AS present,
      c.certificate_code, c.issue_date, c.issued_by_name,
      (SELECT COUNT(*) FROM event_certificates x WHERE x.event_id = r.event_id AND x.student_id = r.student_id AND x.status = 'revoked') AS revoked
    FROM event_registrations r JOIN users u ON u.id = r.student_id LEFT JOIN students s ON s.user_id = r.student_id
    LEFT JOIN event_certificates c ON c.event_id = r.event_id AND c.student_id = r.student_id AND c.status = 'issued'
    WHERE r.event_id = ? AND r.status = 'registered' ORDER BY u.name`).all(eventId);
}

/** Issues to the given students, or to everyone who qualifies. Returns how many were issued. */
const issue = db.transaction((event, user, studentIds, signatory) => {
  if (!event.certificate_enabled) E.refuse(409, 'This event does not award certificates.');
  if (event.status !== 'completed') E.refuse(409, 'Certificates can be issued once the event has finished.');
  if (signatory?.name) {
    db.prepare("UPDATE events SET signatory_name = ?, signatory_title = ?, updated_at = datetime('now') WHERE id = ?").run(signatory.name, signatory.title, event.id);
    event = E.getEvent(event.id);
  }
  if (!event.signatory_name || !event.signatory_title) E.refuse(400, 'Enter the name and title of the person who signs the certificates.');
  const ready = certificateRows(event.id).filter(r => r.completed_at && !r.certificate_code);
  // A revoked certificate is replaced only when that student is chosen by name.
  const chosen = studentIds ? ready.filter(r => studentIds.includes(r.student_id)) : ready.filter(r => !r.revoked);
  if (studentIds && chosen.length !== new Set(studentIds).size) E.refuse(409, 'One of the chosen students has not met the attendance requirement, or already has a certificate.');
  if (!chosen.length) E.refuse(409, 'Nobody is waiting for a certificate.');
  const insert = db.prepare(`
    INSERT INTO event_certificates (certificate_code, event_id, student_id, student_name, student_roll_no, event_title, category_name, starts_on, ends_on, hours,
      host_name, signatory_name, signatory_title, issue_date, issued_by, issued_by_name) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const hours = E.hoursOf(E.sessionsOf(event.id));
  for (const r of chosen) {
    insert.run(newCode(), event.id, r.student_id, r.name, r.roll_no || null, event.title, event.category_name, event.starts_at.slice(0, 10), event.ends_at.slice(0, 10), hours,
      event.company_name || event.organiser || '', event.signatory_name, event.signatory_title, E.local().slice(0, 10), user.id, user.name);
    notify(r.student_id, `Certificate ready: ${event.title}`, 'Your verified certificate can be downloaded now. The skills from this event are on your career profile.', '#/events/certificates');
  }
  return chosen.length;
});

function revoke(cert, user, reason) {
  db.prepare("UPDATE event_certificates SET status = 'revoked', revoked_at = datetime('now'), revoked_by = ?, revoke_reason = ? WHERE id = ? AND status = 'issued'").run(user.id, reason, cert.id);
  if (cert.student_id) notify(cert.student_id, `Certificate revoked: ${cert.event_title}`, `Reason: ${reason}`, '#/events/certificates');
}

const recordCheck = (cert, source, userId = null) => db.prepare('INSERT INTO certificate_verifications (certificate_id, result, source, checked_by) VALUES (?, ?, ?, ?)')
  .run(cert.id, cert.status === 'issued' ? 'valid' : 'revoked', source, userId);

const shortDate = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

/** The stored record in the shape the certificate design expects. */
function drawing(cert, track) {
  const completion = COMPLETION_TRACKS.includes(track);
  const days = cert.starts_on === cert.ends_on ? shortDate(cert.starts_on) : `${shortDate(cert.starts_on)} to ${shortDate(cert.ends_on)}`;
  return {
    certificate_code: cert.certificate_code, student_name: cert.student_name, student_roll_no: cert.student_roll_no,
    course_title: cert.event_title, completed_on: cert.ends_on, issue_date: cert.issue_date,
    signatory_name: cert.signatory_name, signatory_title: cert.signatory_title, status: cert.status, template_key: 'academic',
    wording: {
      heading: completion ? 'OF COMPLETION' : 'OF PARTICIPATION',
      programme: 'CAREER & EVENTS CENTER',
      seal: 'M.E.S KALLADI COLLEGE • CAREER & EVENTS CENTER • ',
      watermark: 'M.E.S KALLADI COLLEGE • CAREER DEVELOPMENT & EVENTS CENTER • ',
      statement: completion ? 'has completed, with the required attendance,' : 'has taken part, with the required attendance, in',
      facts: [cert.category_name, cert.hours ? `${cert.hours} hour${cert.hours === 1 ? '' : 's'}` : null, days].filter(Boolean).join('   •   '),
      detail: `${cert.host_name ? `Conducted with ${cert.host_name}` : 'Conducted'} through the Career Development & Events Center, Training and Placement Cell`,
      issuedThrough: 'the Career Development & Events Center',
      subject: 'Career Development & Events Center certificate'
    }
  };
}
const trackOf = (cert) => db.prepare('SELECT c.track FROM events e JOIN event_categories c ON c.id = e.category_id WHERE e.id = ?').get(cert.event_id)?.track || 'seminar';
const certificatePdf = (cert, url) => buildCertificatePdf(drawing(cert, trackOf(cert)), COLLEGE, url);
const certificateSvg = (cert, url) => buildCertificateSvg(drawing(cert, trackOf(cert)), COLLEGE, url, { showStatus: true });

module.exports = { findCertificate, verifyUrl, certificateRows, issue, revoke, recordCheck, certificatePdf, certificateSvg };
