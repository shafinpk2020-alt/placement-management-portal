'use strict';
/**
 * Opens and closes coding competitions at their start and end times.
 *   upcoming -> live    at the start time (needs a start time)
 *   upcoming or live -> ended    at the end time (needs an end time)
 * Drafts, ended contests and published results are never changed. Staff can
 * still open a contest early or end it early from the normal form.
 *
 * Runs at start-up, every minute, and before every coding request, so nobody
 * can submit after the end. Times are the college's local time, as saved by the
 * staff form. A missing or unreadable time is ignored.
 */
const db = require('../db');

const NOW = "datetime('now', 'localtime')";
const close = db.prepare(`
  UPDATE coding_competitions SET status = 'ended', updated_at = datetime('now')
  WHERE is_active = 1 AND status IN ('upcoming', 'live') AND datetime(end_at) <= ${NOW}`);
const open = db.prepare(`
  UPDATE coding_competitions SET status = 'live', updated_at = datetime('now')
  WHERE is_active = 1 AND status = 'upcoming' AND datetime(start_at) <= ${NOW}`);

function syncCompetitions() {
  const ended = close.run().changes; // first, so a contest that is already over never opens
  const opened = open.run().changes;
  if (opened || ended) console.log(`  Competitions: ${opened} opened, ${ended} closed on schedule.`);
  return { opened, ended };
}

/** Why these times cannot work with this status, or '' when they can. */
function scheduleProblem(status, startAt, endAt) {
  const t = db.prepare(`SELECT datetime(?) <= datetime(?) AS reversed, datetime(?) <= ${NOW} AS over`).get(endAt || null, startAt || null, endAt || null);
  if (t.reversed) return 'The end time must be after the start time.';
  if (t.over && ['upcoming', 'live'].includes(status)) return 'The end time has already passed. Choose a later end time, or set the status to Ended.';
  return '';
}

function startCompetitionLifecycle() {
  syncCompetitions();
  setInterval(() => {
    try { syncCompetitions(); } catch (e) { console.error('Competition schedule:', e); }
  }, 60 * 1000).unref();
}

module.exports = { syncCompetitions, scheduleProblem, startCompetitionLifecycle };
