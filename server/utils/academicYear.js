'use strict';
/* ==========================================================================
   The college's academic year, and the calendar day a record belongs to.

   A year runs from 1 June to 31 May and is written "2026-27". The database
   keeps times in UTC, while the college works in Indian time, so every record
   is first moved to its Indian calendar day: an application sent at 1 am on
   1 June belongs to the new year, although its stored time says 31 May.
   ========================================================================== */
const START_MONTH = 6;
const IST = 5.5 * 3600 * 1000;
const pad = (n) => String(n).padStart(2, '0');

/** '2026-05-31 19:00:00' (UTC, as SQLite stores it) -> '2026-06-01'. Null when there is no usable time. */
function localDay(stored) {
  const text = String(stored || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  const m = text.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(?::\d{2})?)/);
  if (!m) return null;
  const at = Date.parse(`${m[1]}T${m[2]}Z`);
  return Number.isNaN(at) ? null : new Date(at + IST).toISOString().slice(0, 10);
}

const today = (now = Date.now()) => new Date(now + IST).toISOString().slice(0, 10);

const labelFor = (startYear) => `${startYear}-${pad((startYear + 1) % 100)}`;
/** The academic year a calendar day falls in. */
const yearOf = (day) => (day ? labelFor(Number(day.slice(0, 4)) - (Number(day.slice(5, 7)) < START_MONTH ? 1 : 0)) : null);

/** '2026-27' -> { label, start_year, from: '2026-06-01', to: '2027-05-31' }, or null when it is not a year. */
function academicYear(label) {
  const m = String(label || '').match(/^(\d{4})-(\d{2})$/);
  if (!m) return null;
  const y = Number(m[1]);
  if (y < 2000 || y > 2100 || label !== labelFor(y)) return null;
  const last = new Date(Date.UTC(y + 1, START_MONTH - 1, 0)).toISOString().slice(0, 10);
  return { label, start_year: y, from: `${y}-${pad(START_MONTH)}-01`, to: last };
}
const previousYear = (label) => academicYear(labelFor(academicYear(label).start_year - 1));

/** A real calendar day written as YYYY-MM-DD. */
function isDay(text) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(text || ''))) return false;
  const d = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === text;
}

/** The same day one year earlier; 29 February becomes 28 February. */
function yearBefore(day) {
  const y = Number(day.slice(0, 4)) - 1;
  return isDay(`${y}${day.slice(4)}`) ? `${y}${day.slice(4)}` : `${y}-02-28`;
}

module.exports = { START_MONTH, localDay, today, yearOf, labelFor, academicYear, previousYear, isDay, yearBefore };
