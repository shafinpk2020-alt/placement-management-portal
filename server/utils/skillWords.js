'use strict';
/** Finds skills in free text. One list of spellings, shared with the resume builder. */
const R = require('../../public/js/shared/resume_ats.js');

/** A test for one skill: does this text name it, in any common spelling? */
const SPELLINGS_OF = (skill) => (text) => R.mentions(text, skill);

// Skills the resume builder's list does not have, asked for by campus employers.
const EXTRA = ['C', 'R', 'Go', 'Rust', 'Ruby', 'SAS', 'Hadoop', 'Spark', 'Scikit-learn', 'PyTorch', 'NLP', 'Computer Vision', 'Data Visualization', 'Data Science', 'Data Structures', 'Algorithms',
  'Cloud Computing', 'Ansible', 'Terraform', 'Microservices', 'Redis', 'GraphQL', 'Sass', 'React Native', 'Android', 'iOS', 'Unity', 'Penetration Testing', 'SIEM', 'Firewall', 'Wireshark', 'Kali Linux', 'Ethical Hacking',
  'Zoho Books', 'Balance Sheet', 'Budgeting', 'Banking', 'Google Analytics', 'Google Ads', 'Email Marketing', 'Video Editing', 'Copywriting', 'Editing', 'Reporting', 'Translation', 'Research',
  'Laboratory Skills', 'Food Safety', 'HACCP', 'Quality Control', 'Microbiology', 'Hospitality', 'Front Office', 'Tourism', 'Coaching', 'Counseling', 'Public Speaking', 'Critical Thinking', 'Adaptability', 'Teamwork', 'Critical Analysis'];
// Too short or too ordinary to trust in a sentence: only counted inside a list of skills.
const NEEDS_LIST = new Set(['C', 'R', 'Go', 'Editing', 'Reporting', 'Research', 'Banking', 'Tourism', 'Coaching', 'Teaching', 'Sales', 'Typing', 'Translation', 'Spark', 'Unity', 'Swift', 'Rust', 'Ruby', 'Dart', 'Oracle', 'Express.js']);
const LIST_LINE = /[,|;•/]|skills?\s*:/i;

function skillsIn(text) {
  const lines = String(text || '').split(/\r?\n/);
  const whole = lines.join('\n');
  const found = [...new Set([...R.keywordsIn(whole), ...EXTRA.filter(k => R.mentions(whole, k))])];
  return found.filter(k => !NEEDS_LIST.has(k) || lines.some(l => LIST_LINE.test(l) && l.split(/[,|;•/:()]|\band\b/i).some(part => part.trim().toLowerCase().replace(/\.$/, '') === k.toLowerCase()) || (k === 'Express.js' && R.mentions(l, 'Express.js') && R.mentions(whole, 'Node.js'))));
}

const SOFT = new Set(['Communication', 'Presentation', 'Leadership', 'Time Management', 'Negotiation', 'Teamwork', 'Problem Solving', 'Public Speaking', 'Critical Thinking', 'Adaptability', 'Customer Service']);

module.exports = { SPELLINGS_OF, skillsIn, SOFT, mentions: R.mentions };
