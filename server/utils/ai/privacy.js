'use strict';
/**
 * Takes personal details out of text before it leaves the portal. The AI
 * service does not need to know who a student is to comment on their work.
 */
const EMAIL = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;
const LINK = /\b(?:https?:\/\/|www\.)\S+|\b(?:linkedin|github|gitlab|behance|facebook|instagram|twitter|x)\.com\/\S+/gi;
const PHONE = /(?<![\w.])\+?\(?\d(?:[\s().-]{0,2}\d){9,13}(?!\w)/g;
const YEARS = /^\(?(?:19|20)\d\d\s*[-–.]\s*(?:19|20)\d\d/;
const SECRET = /\b(pass\s?word|passcode|pass\s?wd|pwd|otp|pin(?: code| number)?|api[ _-]?key|secret|token)\b(\s*(?:is|was|:|=|-)+\s*)\S+/gi;
const KEYLIKE = /\b(?:sk-[\w-]{12,}|AIza[\w-]{20,}|eyJ[\w-]{10,}\.[\w-]+\.[\w-]+)/g;
const PRIVATE_LINE = /^.*\b(?:d\.?o\.?b|date of birth|father'?s? name|mother'?s? name|guardian|(?:permanent |postal |home |present )?address|aadha?ar|passport(?: no| number)|pan (?:no|number|card)|religion|caste|marital status|blood group|nationality)\b\s*[:.\-–].*$/gim;

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** `person` is { name, roll_no }: their name in full, each part of it, and their roll number are removed too. */
function strip(text, person = {}) {
  let out = String(text ?? '')
    .replace(SECRET, '$1$2[removed]').replace(KEYLIKE, '[removed]').replace(EMAIL, '[email]').replace(LINK, '[link]')
    .replace(PHONE, (m) => (YEARS.test(m) ? m : '[phone]')).replace(PRIVATE_LINE, '[personal detail removed]');
  const name = String(person.name || '').trim();
  const parts = [name, ...name.split(/\s+/)].filter(p => p.length > 2);
  for (const p of parts) out = out.replace(new RegExp(`(?<![\\p{L}\\p{N}])${esc(p)}(?![\\p{L}\\p{N}])`, 'giu'), '[name]');
  if (String(person.roll_no || '').length > 3) out = out.replace(new RegExp(esc(String(person.roll_no)), 'gi'), '[roll number]');
  return out;
}

module.exports = { strip };
