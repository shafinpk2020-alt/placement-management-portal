'use strict';
/**
 * Turns the plain text of any resume into the same fields the resume builder
 * uses, so both are checked by the same rules. It only sorts what is written:
 * a field that is not in the text stays empty.
 */
const { VERBS, mentions } = require('../../public/js/shared/resume_ats.js');

const HEADINGS = [
  ['summary', /^(?:(?:career|professional|personal|executive)\s+)?(?:summary|objective|profile|overview|statement)$|^about(?: me)?$|^career goals?$/],
  ['soft', /^(?:(?:my|key|personal|core)\s+)*strengths$|^(?:soft|personal|interpersonal|people) skills$/],
  ['skills', /^(?:(?:technical|key|core|professional|computer|it|soft|personal|other|digital|my)\s+)*(?:skills?|competenc(?:y|ies)|technologies|tools|proficienc(?:y|ies)|expertise)(?: set|s)?(?: (?:and|&) (?:tools|technologies|abilities|interests|competencies|expertise|skills))?$|^areas? of expertise$/],
  ['experience', /^(?:(?:work|professional|relevant|industry|industrial|internship|employment|teaching)\s+)*(?:experiences?|history|internships?|employment|trainings?)(?: (?:and|&) (?:internships?|trainings?|experience))?$|^volunteer(?:ing)?(?: (?:experience|work))?$/],
  ['projects', /^(?:(?:academic|personal|major|minor|key|main|mini|college|final year|selected|recent)\s+)*(?:projects?)(?: (?:work|works|experience|undertaken|done|details))?$|^portfolio$/],
  ['education', /^(?:(?:academic|educational)\s+)?(?:education|qualifications?|background|credentials|details)(?: (?:and|&) (?:training|qualifications?))?$|^academics$|^education(?:al)? qualifications?$/],
  ['certifications', /^(?:(?:professional|online|additional)\s+)*(?:certifications?|certificates?|courses|licenses?)(?: (?:and|&) (?:courses|training|trainings|licenses?|workshops|achievements))?$|^(?:courses|trainings?|workshops?) (?:and|&) (?:certifications?|workshops?)$|^workshops?(?: attended)?$/],
  ['achievements', /^(?:(?:academic|key|personal)\s+)*(?:achievements?|awards?|honou?rs|accomplishments|activities)(?: (?:and|&) (?:awards?|honou?rs|achievements|activities))?$|^(?:extra|co)[- ]?curricular(?: activities)?$|^positions? of responsibility$|^leadership$/],
  ['languages', /^languages?(?: (?:known|spoken|proficiency))?$/],
  ['other', /^(?:hobbies|interests|references?|declaration|personal (?:details|information|data)|strengths and weaknesses|hobbies (?:and|&) interests|contact(?: (?:details|information|me))?)$/]
];
const BULLET = /^\s*(?:[•●▪■◦‣○*\u2023\uF0B7\u00B7]|[-–—](?=\s)|\d{1,2}[.)](?=\s)|o(?=\s+[A-Z]))\s*/;
const YEARS = /(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s*,?\s*)?(?:19|20)\d{2}(?:\s*(?:[-–—]|to)\s*(?:(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s*,?\s*)?(?:(?:19|20)\d{2}|\d{2}(?!\s*%))\b|present|current|now|ongoing|till date|pursuing))?/i;
const DEGREE = /\b(?:b\.?\s?(?:sc|com|a|ba|ca|tech|e|ed|voc|sw|des)|m\.?\s?(?:sc|com|a|ba|ca|tech|ed|sw|phil)|ph\.?\s?d|fyug|bachelor(?:'?s)?|master(?:'?s)?|diploma|degree|higher secondary|plus two|\+2|hsc|hsse|sslc|cbse|icse|10th|12th|class (?:x|xii|10|12))\b/i;
const SCORE = /\b(?:cgpa|sgpa|gpa|percentage|marks|aggregate|grade)\b[^\n]{0,18}?\d+(?:\.\d+)?(?:\s*\/\s*\d+)?%?|\b\d{2}(?:\.\d+)?\s?%/i;
const EMAIL = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;
const PHONE = /(?<![\d.])\+?\(?\d(?:[\s().-]{0,2}\d){9,12}(?!\d)/;
const LINK = /(?:https?:\/\/)?(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|in|io|dev|app|org|net|me|co|page|site)(?:\/[^\s|,;)]*)?/gi;

const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const words = (s) => clean(s).split(' ').filter(Boolean);
const startsWithVerb = (s) => VERBS.has((words(s)[0] || '').toLowerCase().replace(/[^a-z]/g, ''));

/** A heading stands alone on its line, or comes before a colon: "Skills: Python, SQL". */
function headingOf(line) {
  const bare = line.replace(BULLET, '').trim();
  if (!bare || bare.length > 60 && !/^[A-Za-z &/-]{3,40}:/.test(bare)) return null;
  const m = /^([A-Za-z][A-Za-z &/'’+-]{2,40}?)\s*(?::\s*(.*)|[-–—_\s]*)$/.exec(bare);
  if (!m) return null;
  const label = m[1].toLowerCase().replace(/\s*\/\s*/g, ' and ').replace(/\s+/g, ' ').trim();
  const hit = HEADINGS.find(([, re]) => re.test(label));
  return hit ? { key: hit[0], label: m[1].trim(), rest: (m[2] || '').trim() } : null;
}

/** Work and project entries: a short line starts one, and the lines under it describe it. */
function entries(lines) {
  const out = [];
  let cur = null;
  let gap = true;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) { gap = true; continue; }
    const isBullet = BULLET.test(line);
    const text = clean(line.replace(BULLET, ''));
    if (!text) continue;
    const label = /^(?:technolog(?:y|ies)|tech(?:nical)? stack|tools(?: used)?|languages? used|link|url|github|role|duration|description|team size)\s*(?:used)?\s*[:\-–]\s*/i.exec(text);
    const looksLikeTitle = !isBullet && !label && words(text).length <= 14 && !/[.;,]$/.test(text) && !startsWithVerb(text) && !/^[a-z]/.test(text);
    const lone = isBullet && !label && !cur?.titled && words(text).length <= 9 && !startsWithVerb(text) && !/\.$/.test(text);
    if (!cur || (looksLikeTitle && (gap || cur.points.length)) || lone) {
      cur = { title: '', points: [], extra: [], titled: !isBullet };
      out.push(cur);
      // "Library App: a website that…" and "Library App - built with…" hold both parts.
      const both = /^(.{3,60}?)\s*(?::|\s[-–—]\s)\s*(.{25,})$/.exec(text);
      if (both && !YEARS.test(both[2].slice(0, 25))) { cur.title = both[1]; cur.points.push(both[2]); } else if (looksLikeTitle || lone || words(text).length <= 14) cur.title = text; else cur.points.push(text);
    } else if (label) cur.extra.push(text);
    else if (looksLikeTitle && !cur.points.length && cur.extra.length < 3) cur.extra.push(text);
    else if (!isBullet && cur.points.length && /^[a-z0-9(]/.test(text)) cur.points[cur.points.length - 1] += ` ${text}`; // the line before ran on
    else cur.points.push(text);
    gap = false;
  }
  return out;
}

const linkIn = (s) => (s.match(LINK) || []).find(l => !EMAIL.test(s.slice(Math.max(0, s.indexOf(l) - 40), s.indexOf(l) + l.length)) && /\/|www|github|vercel|netlify/.test(l)) || '';

function readResume(text) {
  const lines = String(text || '').replace(/\r/g, '').split('\n');
  const parts = {};
  const found = [];
  let key = 'top';
  for (const line of lines) {
    const h = headingOf(line);
    // "Technologies: Python" under a project describes that project.
    if (h && !(h.rest && h.key === 'skills' && ['projects', 'experience'].includes(key))) {
      key = h.key;
      if (!found.some(f => f.key === key)) found.push({ key, label: h.label });
      (parts[key] = parts[key] || []).push('');
      if (h.rest) parts[key].push(h.rest);
    } else (parts[key] = parts[key] || []).push(line);
  }
  const get = (k) => (parts[k] || []).map(l => l.trim());
  const top = get('top').filter(Boolean);
  const all = lines.join('\n');
  const noMail = all.replace(new RegExp(EMAIL, 'gi'), ' ');

  const links = noMail.match(LINK) || [];
  const linkOf = (re) => links.find(l => re.test(l)) || '';
  const bare = (l) => l.replace(new RegExp(EMAIL, 'gi'), ' ').replace(new RegExp(PHONE, 'g'), ' ').replace(LINK, ' ').replace(/\b(?:e-?mail|phone|mobile|mob|ph|contact|linkedin|github|address)\b\s*(?:no\.?)?\s*:?/gi, ' ');
  const topPieces = top.slice(0, 8).flatMap(l => bare(l).split(/[|•·]|\s{3,}/)).map(clean).filter(p => p && /\p{L}{2}/u.test(p));
  const name = topPieces.find(p => words(p).length <= 5 && !/\d|,/.test(p) && !/^(?:resume|curriculum vitae|cv|bio-?data)$/i.test(p)) || '';
  const place = top.flatMap(l => bare(l).split(/[|•·]/)).map(clean).find(p => p !== name && words(p).length <= 9
    && (/^[A-Z][\p{L} .'-]+,\s*[A-Z][\p{L} .'-]+(?:,.*)?$/u.test(p) || /\b(?:kerala|tamil nadu|karnataka|india|palakkad|mannarkkad|malappuram|kochi|kozhikode|thrissur|bengaluru|bangalore|chennai)\b/i.test(p))) || '';
  const headline = topPieces.slice(topPieces.indexOf(name) + 1).find(p => p !== place && words(p).length <= 14 && words(p).length >= 2 && !/,.*,/.test(p)) || '';
  // With no heading, a paragraph near the top is the summary.
  const summary = clean(get('summary').join(' ')) || (parts.summary ? '' : clean(top.find(l => words(l).length >= 15 && !EMAIL.test(l)) || ''));

  const skillLines = get('skills').filter(Boolean).map(l => clean(l.replace(BULLET, '')));
  const softLine = [...skillLines.filter(l => /^(?:soft|personal|interpersonal)\b/i.test(l)), ...get('soft').filter(Boolean).map(l => clean(l.replace(BULLET, '')))];
  const technical = skillLines.filter(l => !softLine.includes(l)).map(l => l.replace(/^[A-Za-z &/]{3,35}:\s*/, '')).join(', ');

  const toWork = (e) => {
    const head = [e.title, ...e.extra].join(' | ');
    const period = YEARS.exec(head)?.[0] || '';
    const bits = head.replace(period, '').split(/\s*(?:[|,]|\s[-–—]\s|\bat\b)\s*/).map(clean).filter(b => b && /\p{L}/u.test(b));
    return { role: bits[0] || '', company: bits.slice(1, 3).join(', '), period: clean(period), description: e.points.join('\n') };
  };
  const toProject = (e) => {
    const all1 = [e.title, ...e.extra].join(' | ');
    const tech = e.extra.map(x => /^(?:technolog\w*|tech\w*(?: stack)?|tools(?: used)?|languages? used)\s*(?:used)?\s*[:\-–]\s*(.+)$/i.exec(x)?.[1]).find(Boolean) || /\(([^)]{2,90})\)/.exec(e.title)?.[1] || (/[|]\s*([^|]{2,90})$/.exec(e.title)?.[1] ?? '');
    return { title: clean(e.title.replace(/\([^)]*\)/, '').replace(/[|].*$/, '').replace(YEARS, '').replace(/[\s,–-]+$/, '')), tech: clean(tech), link: linkIn(`${all1} ${e.points.join(' ')}`), description: e.points.join('\n') };
  };
  const list = (k) => get(k).filter(Boolean).map(l => clean(l.replace(BULLET, ''))).filter(l => words(l).length <= 40 && l.length > 2);

  const education = [];
  for (const line of (parts.education ? get('education') : lines.filter(l => DEGREE.test(l) && YEARS.test(l))).filter(Boolean).map(l => clean(l.replace(BULLET, '')))) {
    const startsNew = DEGREE.test(line) || !education.length;
    if (startsNew) education.push({ line });
    else education[education.length - 1].line += ` | ${line}`;
  }

  return {
    record: {
      full_name: name, email: EMAIL.exec(all)?.[0] || '', phone: clean(PHONE.exec(all)?.[0]), location: place, headline, summary,
      linkedin: linkOf(/linkedin\.com/i), github: linkOf(/git(?:hub|lab)\.com|bitbucket/i), portfolio: linkOf(/behance|dribbble|vercel|netlify|github\.io|portfolio|\.dev|\.me\b/i),
      education: education.map(({ line }) => {
        const bits = line.split(/\s*[|,]\s*|\s+[-–—]\s+/);
        return { degree: DEGREE.test(line) ? bits[0] : '', institution: bits.find(b => /college|university|school|institute|polytechnic|academy|board|\b[GVN]H?SS?\b/i.test(b)) || bits[1] || '', period: clean(YEARS.exec(line)?.[0]), score: clean(SCORE.exec(line)?.[0]) || (/^\d(?:\.\d+)?$/.test(bits[bits.length - 1]) ? bits[bits.length - 1] : ''), line };
      }),
      technical_skills: technical, soft_skills: softLine.map(l => l.replace(/^[^:]*:\s*/, '')).join(', '), languages: list('languages').join(', '),
      experience: entries(parts.experience || []).map(toWork).filter(x => x.role || x.description),
      projects: entries(parts.projects || []).map(toProject).filter(x => x.title || x.description),
      certifications: list('certifications'), achievements: list('achievements')
    },
    sections: found, text: all
  };
}

/** Is there anything here that reads like a resume? */
function looksLikeResume(r) {
  const has = [r.record.email || r.record.phone, r.record.education.length, r.record.technical_skills, r.record.projects.length || r.record.experience.length].filter(Boolean).length;
  return words(r.text).length >= 30 && has >= 2;
}

module.exports = { readResume, looksLikeResume, headingOf, YEARS, DEGREE, startsWithVerb, mentions };
