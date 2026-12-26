'use strict';
/**
 * Closes open drives whose application deadline has passed (BUG-020). A drive
 * stays open through its deadline day, matching the apply check in
 * utils/eligibility.js (deadline + 23:59:59, local time).
 *
 * Runs at start-up, every few minutes, and before drives are listed, so the
 * badges, counts and dashboards never show an expired drive as open.
 */
const db = require('../db');

let lastRun = 0;
function closeExpiredDrives({ force = false } = {}) {
  const now = Date.now();
  if (!force && now - lastRun < 30 * 1000) return 0; // at most twice a minute
  lastRun = now;
  const expired = db.prepare(`
    SELECT id, title FROM drives
    WHERE status = 'open' AND apply_deadline IS NOT NULL AND apply_deadline != ''
      AND date(apply_deadline) < date('now', 'localtime')
  `).all();
  if (!expired.length) return 0;
  const close = db.prepare("UPDATE drives SET status = 'closed', updated_at = datetime('now') WHERE id = ? AND status = 'open'");
  db.transaction(() => { for (const d of expired) close.run(d.id); })();
  // Recommendations for these drives are stale now; refresh them, but never
  // let that stop the close.
  try {
    const { refreshDriveRecommendations } = require('./recommender');
    for (const d of expired) {
      try { refreshDriveRecommendations(d.id, 'job_updated', `Drive "${d.title}" closed after its deadline.`); } catch (_) { /* best effort */ }
    }
  } catch (_) { /* recommender unavailable */ }
  console.log(`  Closed ${expired.length} drive(s) past their application deadline.`);
  return expired.length;
}

function startDriveLifecycle() {
  closeExpiredDrives({ force: true });
  const timer = setInterval(() => closeExpiredDrives({ force: true }), 5 * 60 * 1000);
  timer.unref();
}

module.exports = { closeExpiredDrives, startDriveLifecycle };
