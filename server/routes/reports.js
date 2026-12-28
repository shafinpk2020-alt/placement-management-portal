'use strict';
/* ==========================================================================
   Placement reports as PDF and Excel.

     GET /api/reports/placement                  the reports, for the dialog
     GET /api/reports/placement/:report.:format  the file; format is pdf or xlsx

   Admins, and officers an admin has given "view_placement_reports". The
   filters are those of the analytics page and are checked by the same code.
   ========================================================================== */
const express = require('express');
const rateLimit = require('express-rate-limit');
const { requireAuth, requirePermission } = require('../middleware/auth');
const { logActivity } = require('../utils/activity');
const { FilterError, KEYS, parseFilters, select } = require('../utils/placementAnalytics');
const { REPORTS, buildReport } = require('../utils/placementReports');
const { buildReportPdf } = require('../utils/reportPdf');
const { buildReportXlsx } = require('../utils/reportXlsx');
const { today } = require('../utils/academicYear');

const router = express.Router();
router.use(requireAuth, requirePermission('view_placement_reports'));

/** Beyond this a PDF would run to hundreds of pages. Excel has no such limit. */
const PDF_ROWS = 5000;
const FORMAT = {
  pdf: ['application/pdf', buildReportPdf],
  xlsx: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buildReportXlsx]
};
// A report reads every record, so one account cannot ask for them without end.
const limit = rateLimit({
  windowMs: 60 * 1000, max: 30, keyGenerator: (req) => `report:${req.user.id}`, standardHeaders: true, legacyHeaders: false,
  handler: (_req, res) => res.status(429).json({ error: 'Too many reports at once. Wait a minute and try again.' })
});

router.get('/placement', (_req, res) => res.json({ reports: Object.entries(REPORTS).map(([key, title]) => ({ key, title })), formats: Object.keys(FORMAT) }));

router.get('/placement/:file', limit, (req, res) => {
  const m = req.params.file.match(/^([a-z]+)\.([a-z]+)$/);
  if (!m || !Object.hasOwn(REPORTS, m[1]) || !Object.hasOwn(FORMAT, m[2])) return res.status(404).json({ error: 'There is no such report.' });
  const [, key, format] = m;
  try {
    const unknown = Object.keys(req.query).find(k => !KEYS.includes(k));
    if (unknown) throw new FilterError(`Unknown filter "${unknown.slice(0, 40)}".`);
    const filters = parseFilters(req.query);
    if (key === 'yearly' && (filters.from || filters.to)) throw new FilterError('The academic year report takes an academic year, not dates.');
    const report = buildReport(key, select(filters));
    const rows = report.sections.reduce((n, s) => n + s.rows.length, 0);
    if (format === 'pdf' && rows > PDF_ROWS) throw new FilterError(`This report has ${rows.toLocaleString('en-IN')} rows, too many for a PDF. Choose Excel, or narrow the filters.`, 413);
    const file = FORMAT[format][1](report);
    logActivity(req.user, 'placement_report_exported', 'report', null, `Exported "${report.title}" (${format.toUpperCase()})`, { report: key, format, filters: req.query, rows });
    res.set({
      'Content-Type': FORMAT[format][0],
      'Content-Disposition': `attachment; filename="meskc-placement-${key}-${today()}.${format}"`,
      'Cache-Control': 'no-store', 'Content-Length': file.length
    });
    res.end(file);
  } catch (e) {
    if (e instanceof FilterError) return res.status(e.status).json({ error: e.message });
    throw e;
  }
});

module.exports = router;
