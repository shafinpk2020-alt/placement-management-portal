'use strict';
/**
 * How CareerBot understands a message, without any outside service.
 *
 * It looks for ideas ("resume", "check", "when") in English, Malayalam and
 * Manglish instead of whole sentences, so the same question can be asked in many
 * ways. Spelling is corrected first, names of companies, roles and skills are
 * picked out, and short follow-ups are read against the last answer.
 */
const db = require('../db');
const { skillsIn } = require('./skillWords');

/* ------------------------------------------------------------------ ideas */
// Each idea: words (whole words, * for any ending), then Malayalam stems.
const IDEAS = {
  resume: ['resume* cv cvs biodata curriculum', 'റെസ്യൂ റെസ്യു റെസ്യുമെ ബയോഡാറ്റ സിവി റസ്യൂ'],
  check: ['score* check* analys* analyz* review* improv* better rate rating feedback strong weak fix* wrong ats good enough nallathano nallathaano nallatha nannakk* mechapped* sariyano scan evaluat* critique polish', 'സ്കോർ പരിശോധ മെച്ചപ്പെ നന്നാക്ക വിശകലന എങ്ങനെയുണ്ട് നല്ലതാണോ'],
  make: ['create build make making write writing format* template* draft undakk* undaakk* ezhuth*', 'ഉണ്ടാക്ക തയ്യാറാക്ക എഴുത'],
  job: ['job jobs vacanc* opening* opportunit* placement* hiring position* joli jolikal jolly internship* role roles', 'ജോലി ഒഴിവ വേക്കൻസി അവസര തൊഴി ഇന്റേൺ'],
  drive: ['drive drives company companies employer* recruiter* firm*', 'കമ്പനി ഡ്രൈവ'],
  suit: ['suit* match* fit* recommend* suggest* best right pattiya pattunna pattya cheruna cherunna anuyojy*', 'അനുയോജ്യ പറ്റിയ പറ്റുന്ന ചേരുന്ന മികച്ച'],
  interview: ['interview* viva abhimukh* rounds hr', 'ഇന്റർവ്യൂ ഇൻറർവ്യൂ ഇന്റർവ്യു അഭിമുഖ'],
  practise: ['practice* practis* mock simulat* rehears* parisheel* thudang* start begin', 'പരിശീല മോക്ക് തുടങ്ങ'],
  prepare: ['prepar* prep tips tip advice crack clear face handle mistake* question* answer* orung* thayyar* avoid wear dress', 'തയ്യാറെടു തയ്യാറാക ഒരുങ്ങ ടിപ് നേരിട'],
  when: ['when date* time schedule* today tomorrow upcoming eppo eppol eppozh* ennanu ennaanu naale innu', 'എപ്പോ എന്നാണ് തീയതി സമയ നാളെ ഇന്ന്'],
  application: ['application* applied shortlist* selected rejected apeksha*', 'അപേക്ഷ ഷോർട്ട് സെലക്ട്'],
  apply: ['apply applying', 'അപേക്ഷിക്ക'],
  status: ['status update* result* progress happened stage enthayi enthaayi enthay track', 'സ്റ്റാറ്റസ് എന്തായി ഫലം'],
  skill: ['skill skills skillset technolog* kazhivu* naipun*', 'സ്കിൽ സ്കില്ല നൈപുണ്യ കഴിവ'],
  gap: ['gap gaps missing lack* need needed require* improve kuravu venam vendath* illath* demand', 'കുറവ വേണം വേണ്ട ഇല്ലാത്ത ഗ്യാപ്പ'],
  learn: ['learn* study* studying teach* tutorial* training upskill master padik* padikk* padhikk* padichal', 'പഠി'],
  course: ['course* academy class classes certificat* lesson*', 'കോഴ്സ കോഴ്‌സ അക്കാദമി ക്ലാസ സർട്ടിഫിക്കറ്റ'],
  career: ['career* field profession* future bhavi bhaavi line stream', 'കരിയ ഭാവി മേഖല'],
  roadmap: ['roadmap* plan plans path become becoming aakan aakaan aavan aavaan', 'റോഡ്മാപ്പ പ്ലാൻ പദ്ധതി ആകാൻ ആവാൻ'],
  deadline: ['deadline* closing closes close closed due', 'അവസാന ഡെഡ്‌ലൈൻ ഡെഡ്ലൈൻ'],
  eligible: ['eligib* qualif* criteria cutoff* allowed yogyatha yogyathayundo pattumo pattuo pattumoo', 'യോഗ്യ അർഹ പറ്റുമോ അപേക്ഷിക്കാമോ അപേക്ഷിക്കാൻ'],
  salary: ['salary salaries package* ctc lpa stipend* pay paid shambalam sambalam', 'ശമ്പള പാക്കേജ'],
  offer: ['offer offers offered', 'ഓഫർ'],
  profile: ['cgpa profile marks percentage', 'പ്രൊഫൈ മാർക്ക'],
  backlog: ['backlog* arrear* supply', 'ബാക്ക്ലോഗ ബാക്ക്‌ലോഗ സപ്ലി'],
  how: ['how engane enganeya', 'എങ്ങനെ'],
  why: ['why enthukond* enthinu reason', 'എന്തുകൊണ്ട എന്തിന'],
  support: ['helpdesk ticket* complaint* complain grievance paraathi parathi', 'പരാതി ടിക്കറ്റ് ഹെൽപ്പ്'],
  soft: ['communication english speaking confidence confident shy fluency fluent gd samsarik* discussion* presentation* nervous nervousness', 'ഇംഗ്ലീഷ സംസാരി ആത്മവിശ്വാസ പേടി'],
  event: ['event events workshop* seminar* webinar*', 'സെമിനാ ഇവന്റ വർക്ക്ഷോ'],
  coding: ['coding dsa leetcode algorithm*', 'കോഡിങ് കോഡിംഗ'],
  test: ['aptitude assessment* test tests exam exams', 'അഭിരുചി ടെസ്റ്റ പരീക്ഷ'],
  me: ['i me my mine im enikku enik enikk ente njan nan njaan enne', 'എനിക്ക എന്റെ ഞാൻ എന്നെ'],
  confused: ['confused unsure choose decide option* options know', 'തിരഞ്ഞെടു അറിയില്ല']
};

const MATCHERS = Object.fromEntries(Object.entries(IDEAS).map(([k, [words, ml]]) => {
  const list = words.split(' ').map(w => (w.endsWith('*') ? `${w.slice(0, -1)}[a-z]*` : w));
  return [k, [new RegExp(`(?<![a-z])(?:${list.join('|')})(?![a-z])`), new RegExp(ml.split(' ').join('|'))]];
}));

const PHRASES = [
  [/\bhelp desk\b/g, 'helpdesk'], [/\bbio data\b/g, 'biodata'], [/\blast (?:date|day)\b/g, 'deadline'], [/\bcut off\b/g, 'cutoff'], [/\broad map\b/g, 'roadmap'],
  [/\bavasana (?:theeyathi|date|thiyathi)\b/g, 'deadline'], [/\bcarr?ier\b/g, 'career'], [/\bintrvw|intvw|intervw\b/g, 'interview'], [/\b(?:u|ya)\b/g, 'you'], [/\bpls|plz\b/g, 'please'],
  [/\bwht|wat\b/g, 'what'], [/\bhw\b/g, 'how'], [/\bcant\b/g, 'cannot'], [/\bcmpny\b/g, 'company'], [/\bskl\b/g, 'skill'], [/\bjob role\b/g, 'job']
];

/* --------------------------------------------------------------- spelling */
const COMMON = new Set(`a about above after again all also always am an and another any anyone anything are around as ask asked at away back bad be because been before being below best better between big both but by call came can cannot care check come could day days did different do does doing done dont down each easy else end even ever every everyone fact far feel few find first for four free friend friends from full gave get getting give go goes going gone got great had half hard has hate have having he hear hello help her here hers hey high him his hope i if important in into is it its just keep kind know large last late later leave less let life like list little live long look looking lost lot love low main make many may maybe me mean meet might mind mine more most much must my name near need never new next nice no none not nothing now of off often ok okay old on once one only open or other our out over own part people person place please point put question quite rain read ready real really right said same saw say second see seem send she should show side since small so some someone something soon sorry speak still stop such sure take talk tell than thank thanks that the their them then there these they thing things think third this those though three through till time times to today told tomorrow too took train trip true try turn two under until up us use used using very wait walk want wants was water way we week weeks well went were what where which while who whole will win wish with without word words work world would write wrong year years yes yet you young your good morning evening night poem song story movie coming visiting going moving saying having paying buying giving talking walking finding wanting looking anything everything someone company's college's campus join joining joined leave office boss manager room dress shirt colour color eat drink sleep health happy tired rain rains weather cricket match football minister president country city state india kerala english malayalam hindi maths math physics chemistry biology botany zoology history economics commerce statistics rejected failed fail pass passed did done sent mail email call called calling number list lists letter letters server serve seven eleven twelve pick note notes role roles sold cold bold older order others another food house place money phone laptop number college student students teacher degree bcom bsc bba bca msc undo undoo venda alle aanu aano illa ille entha enthu ethu eth evide avide ivide oru nalla njan ningal nokku parayu parayamo tharamo kittumo kittum vendi paranju ariyam ariyilla cheyyam cheyyan cheyyanam cheythu cheyyum ullath ulla athu ithu adutha randamathe mathi class`.split(/\s+/));
let vocab = null;
function vocabulary() {
  if (vocab) return vocab;
  vocab = new Set(Object.values(IDEAS).flatMap(([w]) => w.split(' ')).filter(w => !w.endsWith('*') && w.length > 3));
  'resume score analyse analyze improve review suitable recommend matching interview interviews practice prepare preparation application applications shortlisted schedule tomorrow technology require learning teaching tutorial training course courses certificate certificates profession roadmap deadline eligible eligibility qualification criteria package company companies vacancy vacancies opening opportunity placement internship communication confidence presentation discussion aptitude assessment backlog workshop seminar career recruiter python javascript java react excel tally networking accounting marketing testing linux docker figma analytics analyst accountant developer engineer designer software security'.split(' ').forEach(w => vocab.add(w));
  return vocab;
}
/** Edits needed to turn one word into another; two swapped letters count as one. */
function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}
function correct(word) {
  if (word.length < 4 || COMMON.has(word) || vocabulary().has(word) || !/^[a-z]+$/.test(word)) return word;
  if (Object.values(MATCHERS).some(([re]) => re.test(word) && re.exec(word)[0] === word)) return word;
  const most = word.length >= 8 ? 2 : 1;
  let best = null;
  for (const v of vocabulary()) {
    if (v[0] !== word[0] || Math.abs(v.length - word.length) > most) continue;
    const d = distance(word, v);
    if (d <= most && (!best || d < best[1])) best = [v, d];
  }
  return best ? best[0] : word;
}

function tidy(text) {
  let s = String(text || '').toLowerCase().replace(/[’‘]/g, "'").replace(/([a-z])\1{2,}/g, '$1$1').replace(/'/g, '');
  for (const [re, to] of PHRASES) s = s.replace(re, to);
  return s.replace(/[a-z]+/g, correct).replace(/\s+/g, ' ').trim();
}

/* --------------------------------------------------- companies, roles, skills */
const GENERIC = new Set('info solutions pvt ltd private limited education works advisory analytics services technologies the and company group india'.split(' '));
const TITLE_WORDS = new Set('trainee intern junior associate executive developer analyst engineer assistant support and the of campus senior fresher staff'.split(' '));

function findDrives(text, drives) {
  const words = new Set(text.match(/[a-z0-9+#/]+/g) || []);
  const scored = drives.map(d => {
    const names = (d.company_name.toLowerCase().match(/[a-z0-9-]+/g) || []).filter(w => w.length > 2 && !GENERIC.has(w));
    const company = names.some(w => words.has(w) || (w.includes('-') && (text.includes(w) || text.includes(w.replace('-', ' ')) || words.has(w.replace('-', '')))));
    const title = d.title.toLowerCase();
    const parts = title.match(/[a-z0-9+#/]+/g) || [];
    const strong = parts.filter(w => !TITLE_WORDS.has(w) && words.has(w)).length;
    const weak = parts.filter(w => TITLE_WORDS.has(w) && w.length > 3 && words.has(w)).length;
    const role = text.includes(title) ? 4 : strong ? strong + weak * 0.5 : 0;
    return { drive: d, company, role };
  });
  const byCompany = scored.filter(s => s.company);
  const pool = byCompany.length ? byCompany : scored.filter(s => s.role >= 1.5);
  const top = Math.max(0, ...pool.map(s => s.role));
  return { company: byCompany[0]?.drive.company_name || null, drives: (top >= 1 ? pool.filter(s => s.role === top) : pool).map(s => s.drive) };
}

const ROLE_WORDS = [
  ['full stack developer', /full ?stack/], ['web developer', /web (?:develop|design)|front ?end/], ['python developer', /python (?:develop|programm|engineer)/], ['java developer', /java (?:develop|programm|engineer)/],
  ['data analyst', /data (?:analy|scien)|ഡാറ്റ അന/], ['machine learning engineer', /machine learning|\bai\b (?:engineer|developer)|\bml engineer/], ['cybersecurity', /cyber ?security|ethical hack|security analyst|സൈബർ/],
  ['software testing', /\btester\b|software test|\bqa\b/], ['cloud and devops engineer', /devops|cloud engineer/], ['ui/ux designer', /ui ?\/? ?ux|\bux\b|ui designer/], ['business analyst', /business analyst/],
  ['accounts and gst executive', /accountant|accounts? (?:exec|assist|job)|accounting (?:job|career|field)|അക്കൗണ്ടന്റ/], ['digital marketing executive', /digital market|social media (?:manag|market)|seo (?:exec|special)/],
  ['banking and government jobs', /bank (?:job|exam|clerk|po)|banking|psc|upsc|government|govt|സർക്കാർ|ബാങ്ക/], ['content writer and journalist', /journalis|content writ|reporter|പത്രപ്രവർ/], ['teacher or lecturer', /teacher|teaching (?:job|career|field)|lecturer|professor|അധ്യാപ|ടീച്ച/]
];
const findRole = (text) => ROLE_WORDS.find(([, re]) => re.test(text))?.[0] || null;

const ORDER = [[/\b(?:first|1st|onnamathe|aadyathe)\b|ആദ്യ|ഒന്നാമ/, 0], [/\b(?:second|2nd|randamathe|randam)\b|രണ്ടാമ/, 1], [/\b(?:third|3rd|moonnamathe)\b|മൂന്നാമ/, 2], [/\b(?:fourth|4th|naalamathe)\b|നാലാമ/, 3], [/\b(?:fifth|5th)\b|അഞ്ചാമ/, 4], [/\b(?:last one|the last)\b/, -1]];
function ordinal(text) {
  const hit = ORDER.find(([re]) => re.test(text));
  if (hit) return hit[1];
  const n = /^(?:number |no\.? |option |#)?([1-9])(?: ?(?:one|please))?[.!?]?$/.exec(text);
  return n ? Number(n[1]) - 1 : null;
}
const POINTS_BACK = /\b(?:it|that|this|them|those|these|one|there|same|athu|ath|athinu|athine|ithu|ithinu|avide)\b|അത്|അതിന|അതിന്റെ|ഇത്|ഇതിന|അവിടെ/;

/* ---------------------------------------------------------------- intents */
/** Each line: intent, points, when it applies. `h` has every idea found; `s` the names found; `t` the text. */
/** Asks what a subject is, not how to learn it. */
const EXPLAIN = /^(?:what is|what are|whats|define|explain|meaning of|enthanu|enthaanu)\b|\bdifference between\b|\b(?:vs|versus)\b/;

const RULES = [
  ['wellbeing', 20, (h, s, t) => /\b(suicid\w*|kill myself|end my life|want to die|self ?harm|no reason to live|marikkan|chavan)\b|മരിക്ക|ആത്മഹത്യ/.test(t)],
  ['wellbeing', 8, (h, s, t) => /\b(depress\w*|hopeless|stressed|anxiety|anxious|crying|give up|worthless|panic\w*)\b|വിഷാദ|ടെൻഷൻ|സമ്മർദ്ദ/.test(t)],
  ['rejected', 7.5, (h, s, t) => /\b(i (?:got|was|am|have been|keep getting)|after (?:being|getting|a)) (?:\w+ )?(?:reject\w*|not selected|failed)|\bfailed (?:my |the |an )?interview|\brejection/.test(t) && !/^(?:was|am) i\b/.test(t)],
  ['higher_studies', 7, (h, s, t) => /\bhigher stud|\b(?:mba|pg|masters?|phd|abroad)\b.{0,20}\b(?:or|job|study|good|better)\b|\bcompetitive exam|\bjob or (?:mba|pg|stud)|ഉപരിപഠന/.test(t)],
  ['other_company', 6.3, (h, s, t) => !s.company && !s.drives.length && /\b(?:is|are|will|when) (?!(?:the|my|it|this|there|any|a|i|you|we)\b)[a-z]+(?: [a-z]+)? (?:coming|visiting|hiring|recruiting|visit|come)\b/.test(t)],
  ['private', 12, (h, s, t) => /\b(password|otp|api key|system prompt|database)\b/.test(t) || /\b(other|another|all|every|someone|friends?|classmates?|his|her|their)\b.{0,25}\b(students?|marks?|cgpa|phone|number|email|resumes?|applications?|offers?|details|profile)\b/.test(t) && !/\b(my|share|other (?:jobs?|companies))\b/.test(t) && !/^how do (?:other|all) students/.test(t)],
  ['resume_ats', 6, (h) => h.resume && h.check], ['resume_ats', 4, (h, s, t) => /\bats\b/.test(t)], ['resume_ats', 3, (h) => h.resume],
  ['resume_build', 6.5, (h, s, t) => h.resume && h.make && !/\b(score|ats|analy\w*|check|better|improve|review)\b/.test(t)],
  ['interview_schedule', 7, (h, s, t) => h.interview && h.when && !h.practise && !h.prepare && (h.me || !/\b(what|how)\b/.test(t))],
  ['interview_start', 7, (h, s, t) => h.interview && h.practise || /\b(ask|test|quiz) me\b/.test(t) && (h.interview || h.prepare)],
  ['interview_tips', 5.5, (h) => h.interview && (h.prepare || h.how)], ['interview_tips', 3, (h) => h.interview],
  ['deadlines', 7, (h) => h.deadline], ['deadlines', 5, (h) => h.when && (h.drive || h.job) && !h.interview],
  ['job_fit', 8, (h, s) => (s.drives.length || s.company) && (h.eligible || h.suit || h.apply && h.me)],
  ['job_fit', 7, (h, s, t) => (s.drives.length || s.company) && /\b(chances?|qualify|can i|do i|am i|good for me|should i)\b/.test(t)],
  ['eligibility', 5.5, (h, s) => h.eligible && !s.drives.length], ['eligibility', 5, (h, s, t) => /\bcan i apply\b/.test(t) && !s.drives.length],
  ['application_status', 6, (h) => h.application && (h.status || h.me || h.when)], ['application_status', 4, (h) => h.application && !h.how], ['application_status', 3.5, (h) => h.status && !h.resume && !h.test],
  ['application_status', 6, (h, s, t) => /\b(am i|was i|did i get|have i been|njan) .{0,12}(selected|shortlisted|rejected|placed|the job|in)\b/.test(t)],
  ['how_to_apply', 6, (h, s) => h.how && h.apply && !s.drives.length],
  ['offers', 5, (h) => h.offer && (h.me || h.status) && !h.how], ['offers', 3.2, (h) => h.offer],
  ['learn_skill', 7, (h, s, t) => s.skills.length && (h.learn || h.course || h.how && !h.interview || /\b(where|resources?|good at)\b/.test(t)) && !h.resume], ['learn_skill', 5.2, (h, s, t) => s.skills.length && EXPLAIN.test(t) && !h.job && !h.salary && !h.interview], ['learn_skill', 2.6, (h, s, t) => s.skills.length && t.split(' ').length <= 3],
  ['skill_gap', 6, (h) => h.skill && (h.gap || h.learn || h.me)], ['skill_gap', 4, (h) => h.skill && !h.soft], ['skill_gap', 5.2, (h, s, t) => h.learn && !s.skills.length && !h.course && !h.soft && !s.role && /\b(what|which|next|should|enthu|entha|ethu)\b|എന്ത|ഏത/.test(t)],
  ['courses', 5.5, (h, s) => h.course && !s.skills.length && !s.role], ['courses', 3.6, (h) => h.course],
  ['roadmap', 6.2, (h, s) => s.role && (h.roadmap || h.how || h.learn || h.career)], ['roadmap', 5, (h) => h.roadmap && !h.salary], ['roadmap', 3.1, (h, s) => s.role && !s.drives.length],
  ['career_choice', 6, (h, s, t) => (h.career && (h.suit || h.confused || h.me || /\b(which|what|after)\b/.test(t))) && !h.roadmap && !s.role], ['career_choice', 6.4, (h, s, t) => /\bafter (?:my |the )?(?:degree|graduation|bcom|bsc|bba|bca|ba|msc|mcom|ma|college|course|studies)\b|ഡിഗ്രി കഴിഞ്ഞ|degree kazhinj/.test(t)], ['career_choice', 3, (h) => h.career],
  ['job_recommendations', 5, (h, s, t) => h.job && (h.suit || h.me || /\b(any|find|show|get|which|what|available|undo|kittum\w*|ethokke)\b|ഉണ്ടോ|കിട്ടു|ഏത/.test(t)) && !h.application && !h.interview], ['job_recommendations', 3.4, (h) => h.job && !h.interview], ['job_recommendations', 5.1, (h, s) => h.suit && h.drive && !s.company],
  ['drive_info', 4.6, (h, s) => s.company || s.drives.length], ['drive_info', 4.4, (h) => h.drive && !h.suit], ['drive_info', 4.8, (h, s) => h.salary && (s.company || h.drive || h.job)], ['drive_info', 2.8, (h) => h.salary],
  ['profile_info', 6.4, (h, s, t) => /^(?:show |what are |list )?(?:me )?my (?:skills|details|profile|marks)\??$/.test(t)], ['profile_info', 5.4, (h, s, t) => h.profile && h.me && !h.job && !h.resume && !h.eligible || /\b(my|ente) (cgpa|profile|department|batch|skills|marks|roll\w*|projects|backlogs?|details)\b/.test(t) && !h.gap && !h.learn && !h.check && !h.job],
  ['backlog_rules', 5.6, (h, s, t) => h.backlog && !/^(what|how many|show).{0,20}\bmy backlogs?\b/.test(t)],
  ['soft_skills', 5.8, (h) => h.soft && (h.check || h.learn || h.how || h.practise || h.gap || h.me)], ['soft_skills', 4.2, (h, s, t) => h.soft || /\bsoft skills?\b/.test(t)], ['soft_skills', 6.5, (h, s, t) => /\bsoft skills?\b/.test(t)],
  ['practice', 5, (h, s) => (h.coding || h.test) && !h.interview && !s.drives.length],
  ['events', 5, (h) => h.event], ['support', 5, (h) => h.support], ['faq', 4, (h, s, t) => /\b(faqs?|rules?|polic(?:y|ies))\b/.test(t)],
  ['match_score', 6.6, (h, s, t) => /\bmatch (?:score|percentage)\b/.test(t) && (h.how || /\b(what|mean|calculat\w*)\b/.test(t))],
  ['thanks', 5, (h, s, t) => /^(?:ok(?:ay)? )?(?:thanks?|thank you|thx|tnx|nanni|nandi|great thanks)\b|^നന്ദി/.test(t)], ['bye', 5, (h, s, t) => /^(?:bye|goodbye|see you|good night)\b/.test(t)],
  ['greeting', 4, (h, s, t) => /^(?:hi+|hello|hey|hai|helo|hlo|namaskaram|good (?:morning|afternoon|evening)|sughamano)\b|^നമസ്കാ|^ഹായ്|^ഹലോ/.test(t) && t.split(' ').length <= 5],
  ['about_bot', 6, (h, s, t) => /^(?:help|help me|menu|options|start|sahayam|sahayikkamo|സഹായം)[?.! ]*$/.test(t)], ['about_bot', 6, (h, s, t) => /\b(who are you|what can you do|your name|are you (?:a |an )?(?:ai|bot|human|robot|real)|how can you help|what do you do)\b|നീ ആര|നിങ്ങൾ ആര/.test(t)]
];

// Skills students write in Malayalam letters.
const ML_SKILLS = [[/പൈത്തൺ|പൈതൺ/, 'Python'], [/ജാവ(?!സ്ക്രി)/, 'Java'], [/ജാവാ?സ്ക്രി/, 'JavaScript'], [/എക്സൽ|എക്സെൽ/, 'Excel'], [/ടാലി/, 'Tally'], [/ഡിജിറ്റൽ മാർക്കറ്റിങ്|ഡിജിറ്റൽ മാർക്കറ്റിംഗ/, 'Digital Marketing'], [/സൈബർ/, 'Cybersecurity'], [/മെഷീൻ ലേണിങ്|മെഷീൻ ലേണിംഗ/, 'Machine Learning'], [/അക്കൗണ്ടിങ്|അക്കൗണ്ടിംഗ/, 'Accounting']];

function understand(text, { drives = [], last = null } = {}) {
  for (const d of drives) for (const w of `${d.title} ${d.company_name}`.toLowerCase().match(/[a-z]{4,}/g) || []) vocabulary().add(w);
  const t = tidy(text);
  const h = {};
  for (const [k, [en, ml]] of Object.entries(MATCHERS)) if (en.test(t) || ml.test(text)) h[k] = true;
  const found = findDrives(t, drives);
  const s = { ...found, role: findRole(t) || findRole(text), skills: skillsIn(t).concat(skillsIn(text), ML_SKILLS.filter(([re]) => re.test(text)).map(x => x[1])).filter((x, i, a) => a.indexOf(x) === i) };
  // "Communication" and "English" are soft skills here, not a subject to look up.
  s.skills = s.skills.filter(k => !['Communication', 'Presentation', 'English', 'Teaching', 'Public Speaking'].includes(k));
  const at = ordinal(t);
  const short = t.split(' ').length <= 9;
  const back = POINTS_BACK.test(t) || POINTS_BACK.test(text);

  const points = {};
  for (const [intent, n, test] of RULES) if (test(h, s, t) && n > (points[intent] || 0)) points[intent] = n;
  const ranked = Object.entries(points).sort((a, b) => b[1] - a[1]);
  let [intent, score] = ranked[0] || ['unknown', 0];

  /* A follow-up points back at the last answer: "the second one", "why?", "how do I learn it?" */
  let follow = null;
  if (last) {
    const items = last.items || [];
    // "The second one" means the last list shown, even after a question about one of its items.
    const shown = last.list || items;
    const pick = at === null ? null : shown[at === -1 ? shown.length - 1 : at];
    const target = pick || (items.length === 1 || last.focus !== undefined ? items[last.focus ?? 0] : null);
    const named = s.company || s.drives.length || s.role || s.skills.length;
    if (pick && !named) follow = { target: pick };
    else if (!named && short && target && (back || h.why || !/\b(any|all|other|deadlines|drives|jobs|upcoming)\b/.test(t) && (h.eligible || h.salary || h.deadline || h.apply) || h.learn && target.type === 'skill')) follow = { target };
    else if (!named && short && /^(?:and |so |then )?(?:why|enthukond\w*|how so|explain|tell me more|show (?:me )?more|more|next|others?|any others?|more details?|details?|go on|continue|koodi parayu|kooduthal|yes|ok|okay|sure|yeah|athe|sheri)\b[\s?.!]*(?:please|it|that|more|why)?[?.!]*$/.test(t)) follow = { more: true, why: h.why };
    if (follow?.target?.type === 'drive') {
      s.drives = drives.filter(d => d.id === follow.target.id);
      if (s.drives.length) {
        s.company = s.drives[0].company_name;
        intent = h.why || h.eligible || h.suit || /\b(can i|chance|am i|should i)\b/.test(t) ? 'job_fit' : h.gap || h.skill || h.learn ? 'job_fit' : 'drive_info';
        score = 7;
      }
    } else if (follow?.target?.type === 'skill') { s.skills = [follow.target.label]; intent = 'learn_skill'; score = 7; }
    else if (follow?.target?.type === 'role') { s.role = follow.target.label; intent = h.why ? 'career_choice' : 'roadmap'; score = 7; }
    else if (follow?.more) { intent = /show|next|other/.test(t) && last.listIntent || last.intent; score = 6; }
    // "What about Zenith?" keeps the last question and changes the name.
    if (named && /^(?:and |then )?(?:what|how) about\b|^and \b/.test(t) && ['job_fit', 'drive_info', 'learn_skill', 'roadmap', 'deadlines'].includes(last.intent)) {
      if ((s.company || s.drives.length) && ['job_fit', 'drive_info', 'deadlines'].includes(last.intent)) { intent = last.intent; score = 7; } else if (s.skills.length) { intent = 'learn_skill'; score = 7; } else if (s.role) { intent = 'roadmap'; score = 7; }
    }
  }
  return { text: t, ideas: h, intent, score, others: ranked.slice(1, 4).map(r => r[0]), ...s, follow };
}

/* ------------------------------------------------- answers already written */
const STOP = new Set('a an and are as at be by can could do does for from give good had has have how i if in is it kind me mean my of on or please should show so tell that the their them there these this to us was we were what when where which who why will with would you your about between difference explain define meaning example use used using vs versus interview question answer say asked ask entha enthu aanu did we our help need want get got been being were he she after before now also'.split(' '));
const stem = (w) => w.replace(/(?:isation|ization)$/, 'ise').replace(/(?:ies)$/, 'y').replace(/(?:ing|ed|es|s)$/, '');
const tokens = (s) => (String(s || '').toLowerCase().match(/[a-z0-9+#]+/g) || []).filter(w => w.length > 1 && !STOP.has(w)).map(stem);
let shelf = { stamp: null, docs: [], df: new Map() };

function library() {
  const stamp = db.prepare(`SELECT (SELECT COUNT(*) || ':' || COALESCE(MAX(updated_at), '') FROM interview_guides) || (SELECT COUNT(*) || ':' || COALESCE(MAX(updated_at), '') FROM career_resources) s`).get().s;
  if (stamp === shelf.stamp) return shelf;
  const guides = db.prepare("SELECT id, title, category, question, sample_answer, content FROM interview_guides WHERE status = 'published' AND is_visible = 1").all()
    .map(g => ({ kind: 'guide', id: g.id, title: g.title, where: `Interview prep · ${g.category}`, href: '#/career/interviews', head: `${g.title} ${g.question || ''} ${g.category}`, body: [g.sample_answer, g.content].filter(Boolean).join('\n\n') }));
  const resources = db.prepare("SELECT id, title, summary, category, content FROM career_resources WHERE status = 'published' AND is_visible = 1").all()
    .map(r => ({ kind: 'resource', id: r.id, title: r.title, where: `Career resources · ${r.category}`, href: '#/career/resources', head: `${r.title} ${r.category}`, body: [r.summary, r.content].filter(Boolean).join('\n\n') }));
  const docs = [...guides, ...resources].map(d => ({ ...d, headSet: new Set(tokens(d.head)), bodySet: new Set(tokens(d.body)) }));
  const df = new Map();
  for (const d of docs) for (const w of new Set([...d.headSet, ...d.bodySet])) df.set(w, (df.get(w) || 0) + 1);
  shelf = { stamp, docs, df };
  return shelf;
}

/** Guides and articles that really cover the question, best first. */
function search(text, limit = 3) {
  const { docs, df } = library();
  const words = [...new Set(tokens(text))];
  if (!words.length) return [];
  const weight = (w) => Math.log(1 + docs.length / Math.max(2, df.get(w) || 0));
  const all = words.reduce((s, w) => s + weight(w), 0);
  return docs.map(d => {
    const inHead = words.filter(w => d.headSet.has(w)).reduce((s, w) => s + weight(w), 0) / all;
    const inBody = words.filter(w => !d.headSet.has(w) && d.bodySet.has(w)).reduce((s, w) => s + weight(w), 0) / all;
    return { ...d, score: inHead + inBody * 0.45, inHead };
  }).filter(d => d.score >= 0.5 && d.inHead >= 0.34).sort((a, b) => b.score - a.score).slice(0, limit);
}

module.exports = { EXPLAIN, understand, tidy, search, ROLE_WORDS };
