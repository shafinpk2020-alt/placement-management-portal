'use strict';
/**
 * One CSV cell, quoted. A value that starts with = + - @ (or a tab or carriage
 * return) gets a leading apostrophe, so Excel and Sheets show it as text
 * instead of running it as a formula (BUG-023). Plain numbers are left alone
 * so negative amounts still read as numbers.
 */
function csvCell(v) {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s;
  return `"${s.replace(/"/g, '""')}"`;
}
module.exports = { csvCell };
