'use strict';
/** One-event calendar files (.ics, RFC 5545) for interviews and deadlines. */

const esc = (s) => String(s ?? '').replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, ' ')
  .replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');

/** Lines are at most 75 bytes; longer ones continue after a leading space. */
function fold(line) {
  const out = [];
  let cur = '';
  for (const ch of line) {
    if (Buffer.byteLength(cur + ch) > 73) { out.push(cur); cur = ch; } else cur += ch;
  }
  return [...out, cur].join('\r\n ');
}

const stampUtc = (d) => d.toISOString().replace(/[-:]|\.\d{3}/g, '');

/** "2026-12-24T10:30" as written, moved on by some minutes. */
function wallClock(local, addMinutes = 0) {
  const [, y, mo, d, h, mi] = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(local).map(Number);
  return stampUtc(new Date(Date.UTC(y, mo - 1, d, h, mi + addMinutes))).slice(0, 15);
}

/**
 * Pass `start` (campus time, YYYY-MM-DDTHH:MM) with `minutes`, or `day`
 * (YYYY-MM-DD) for an all-day event. `alarms` are minutes before the start.
 */
function buildEvent({ uid, title, description, location, start, minutes = 60, day, alarms = [] }) {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//MESKC//Placement Portal//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  if (start) {
    lines.push('BEGIN:VTIMEZONE', 'TZID:Asia/Kolkata', 'BEGIN:STANDARD', 'DTSTART:19700101T000000',
      'TZOFFSETFROM:+0530', 'TZOFFSETTO:+0530', 'TZNAME:IST', 'END:STANDARD', 'END:VTIMEZONE');
  }
  lines.push('BEGIN:VEVENT', `UID:${uid}@placement.meskc`, `DTSTAMP:${stampUtc(new Date())}`);
  if (start) {
    lines.push(`DTSTART;TZID=Asia/Kolkata:${wallClock(start)}`, `DTEND;TZID=Asia/Kolkata:${wallClock(start, minutes)}`);
  } else {
    lines.push(`DTSTART;VALUE=DATE:${day.replace(/-/g, '')}`, `DTEND;VALUE=DATE:${wallClock(`${day}T00:00`, 1440).slice(0, 8)}`, 'TRANSP:TRANSPARENT');
  }
  lines.push(`SUMMARY:${esc(title)}`);
  if (location) lines.push(`LOCATION:${esc(location)}`);
  if (description) lines.push(`DESCRIPTION:${esc(description)}`);
  for (const before of alarms) {
    lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(title)}`, `TRIGGER:-PT${before}M`, 'END:VALARM');
  }
  lines.push('END:VEVENT', 'END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}

function sendCalendar(res, filename, event) {
  res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(buildEvent(event));
}

module.exports = { buildEvent, sendCalendar };
