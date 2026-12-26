'use strict';
/**
 * Practice content and AI mock interviews: the added assessments, coding
 * challenges and interview questions, and the interview flow.
 *
 * NEVER run this against your real database. Make a copy and start a server on
 * it as described in qa/devops.test.js, then run this file with QA_BASE_URL and
 * QA_DB_PATH set. Make a fresh copy for every run. QA_PART=content, coding or
 * interviews runs one part only.
 */
const { test: nodeTest } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

const BASE = (process.env.QA_BASE_URL || '').replace(/\/$/, '');
const DB_FILE = process.env.QA_DB_PATH ? path.resolve(process.env.QA_DB_PATH) : '';
if (!BASE || !DB_FILE) { nodeTest('settings', () => assert.fail('Set QA_BASE_URL and QA_DB_PATH.')); return; }
if (/:4000\b/.test(BASE) || /[\\/]data[\\/]placement\.db$/.test(DB_FILE)) {
  nodeTest('refuse the real server', () => assert.fail('This suite edits the database. Use a copy on another port.'));
  return;
}
const part = (name) => (title, fn) => nodeTest(title, { skip: process.env.QA_PART && process.env.QA_PART !== name }, fn);

process.env.DB_PATH = DB_FILE; // the seeds below open the copy, never the real database
const practice = require('../server/seed_practice_content');
const interviews = require('../server/seed_mock_interviews_2');
const db = require('../server/db');
const { evaluateAnswer, analyseDelivery } = require('../server/utils/aiInterviewer');

const tokens = {};
async function call(who, method, url, body) {
  if (!tokens[who]) {
    const r = await fetch(`${BASE}/api/auth/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: `${who}@meskc.ac.in`, password: 'meskc@2026' })
    });
    tokens[who] = (await r.json()).token;
    assert.ok(tokens[who], `sign in ${who}`);
  }
  const r = await fetch(`${BASE}/api${url}`, {
    method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokens[who]}` },
    body: body ? JSON.stringify(body) : undefined
  });
  return { status: r.status, body: await r.json().catch(() => null) };
}

/* ---------- Assessments ---------- */
const content = part('content');
content('a second seed run adds nothing', () => {
  assert.deepEqual(practice.ensurePracticeContentSeeded(), []);
  assert.equal(interviews.ensureMockInterviewSet2Seeded(), 0);
});

content('every assessment is complete: 10 questions, 4 different options, one correct', () => {
  for (const a of practice.ASSESSMENTS) {
    const row = db.prepare('SELECT * FROM assessments WHERE title = ?').get(a.title);
    assert.ok(row, a.title);
    assert.equal(row.total_marks, 20);
    const qs = db.prepare('SELECT q.* FROM assessment_questions aq JOIN questions q ON q.id = aq.question_id WHERE aq.assessment_id = ?').all(row.id);
    assert.equal(qs.length, 10, a.title);
    for (const q of qs) {
      const opts = db.prepare('SELECT * FROM question_options WHERE question_id = ?').all(q.id);
      assert.equal(new Set(opts.map(o => o.option_text)).size, 4, q.question_text);
      assert.equal(opts.filter(o => o.is_correct).length, 1, q.question_text);
      assert.ok(q.explanation, q.question_text);
    }
  }
});

content('a student can take every new assessment and score full marks', async () => {
  for (const a of practice.ASSESSMENTS) {
    const id = db.prepare('SELECT id FROM assessments WHERE title = ?').get(a.title).id;
    const start = await call('student8', 'POST', `/assessments/${id}/start`, {});
    assert.ok(start.status < 300, JSON.stringify(start.body).slice(0, 200));
    assert.ok(!/is_correct/.test(JSON.stringify(start.body)), 'answers are not sent to the student');
    const attemptId = start.body.attempt?.id || start.body.attempt_id;
    for (const { question_id: qid } of db.prepare('SELECT question_id FROM assessment_questions WHERE assessment_id = ?').all(id)) {
      const right = db.prepare('SELECT id FROM question_options WHERE question_id = ? AND is_correct = 1').get(qid).id;
      const r = await call('student8', 'POST', `/assessments/attempts/${attemptId}/answer`, { question_id: qid, option_id: right, selected_option_id: right });
      assert.ok(r.status < 300, JSON.stringify(r.body));
    }
    const end = await call('student8', 'POST', `/assessments/attempts/${attemptId}/submit`, {});
    assert.ok(end.status < 300, JSON.stringify(end.body));
    const res = db.prepare('SELECT * FROM assessment_results WHERE attempt_id = ?').get(attemptId);
    assert.equal(res.percentage, 100, a.title);
    assert.equal(res.passed, 1);
  }
});

/* ---------- Coding challenges ---------- */
const W = { py: "import sys\nd=sys.stdin.read().split()\n", js: "const t=require('fs').readFileSync(0,'utf8');const d=t.trim().split(/\\s+/);\n" };
const SOLUTIONS = {
  'Count the Vowels': ["print(sum(c in 'aeiou' for c in input().lower()))", `${W.js}console.log((t.split('\\n')[0].match(/[aeiou]/gi)||[]).length)`],
  'Second Largest Mark': [`${W.py}s=sorted(set(map(int,d[1:])))\nprint(s[-2] if len(s)>1 else -1)`, `${W.js}const s=[...new Set(d.slice(1).map(Number))].sort((a,b)=>b-a);console.log(s.length>1?s[1]:-1)`],
  'FizzBuzz Range': ["for i in range(1,int(input())+1):\n    print(('Fizz' if i%3==0 else '')+('Buzz' if i%5==0 else '') or i)", `${W.js}for(let i=1;i<=+d[0];i++)console.log((i%3?'':'Fizz')+(i%5?'':'Buzz')||i)`],
  'First Unique Character': ["w=input().strip()\nprint(next((c for c in w if w.count(c)==1),'NONE'))", `${W.js}const w=d[0];console.log([...w].find(c=>w.indexOf(c)===w.lastIndexOf(c))||'NONE')`],
  'Group the Anagrams': [`${W.py}print(len({''.join(sorted(w)) for w in d[1:]}))`, `${W.js}console.log(new Set(d.slice(1).map(w=>[...w].sort().join(''))).size)`],
  'Merge Meeting Times': [`${W.py}m=sorted(zip(map(int,d[1::2]),map(int,d[2::2])))\no=[]\nfor a,b in m:\n    if o and a<=o[-1][1]: o[-1][1]=max(b,o[-1][1])\n    else: o.append([a,b])\nfor a,b in o: print(a,b)`, `${W.js}const m=[];for(let i=1;i<d.length;i+=2)m.push([+d[i],+d[i+1]]);m.sort((a,b)=>a[0]-b[0]);const o=[];for(const [a,b] of m){const l=o[o.length-1];if(l&&a<=l[1])l[1]=Math.max(l[1],b);else o.push([a,b])}console.log(o.map(x=>x.join(' ')).join('\\n'))`],
  'Longest Substring Without Repeats': ["w=input().strip()\nseen={}\ns=b=0\nfor i,c in enumerate(w):\n    if seen.get(c,-1)>=s: s=seen[c]+1\n    seen[c]=i\n    b=max(b,i-s+1)\nprint(b)", `${W.js}const w=d[0],p={};let s=0,b=0;for(let i=0;i<w.length;i++){if(p[w[i]]>=s)s=p[w[i]]+1;p[w[i]]=i;b=Math.max(b,i-s+1)}console.log(b)`],
  'Fewest Coins': [`${W.py}k,a=int(d[0]),int(d[1])\nc=list(map(int,d[2:]))\nf=[0]+[10**9]*a\nfor i in range(1,a+1):\n    for x in c:\n        if x<=i and f[i-x]+1<f[i]: f[i]=f[i-x]+1\nprint(f[a] if f[a]<10**9 else -1)`, `${W.js}const a=+d[1],c=d.slice(2).map(Number),f=Array(a+1).fill(Infinity);f[0]=0;for(let i=1;i<=a;i++)for(const x of c)if(x<=i)f[i]=Math.min(f[i],f[i-x]+1);console.log(f[a]===Infinity?-1:f[a])`]
};
const coding = part('coding');
for (const [i, c] of practice.CHALLENGES.entries()) {
  coding(`challenge "${c.title}" accepts a right answer in both languages and rejects the starter code`, async () => {
    const who = `student${10 + i}`; // one student each: code runs are limited per account
    const id = db.prepare('SELECT id FROM coding_questions WHERE title = ?').get(c.title).id;
    const seen = await call(who, 'GET', `/coding/questions/${id}`);
    assert.equal((JSON.stringify(seen.body).match(/"is_hidden":1/g) || []).length, 0, 'hidden cases stay hidden');
    for (const [n, language] of ['python', 'javascript'].entries()) {
      const good = await call(who, 'POST', `/coding/questions/${id}/submit`, { language, source_code: SOLUTIONS[c.title][n] });
      const saved = db.prepare('SELECT * FROM coding_submissions WHERE question_id = ? AND language = ? ORDER BY id DESC').get(id, language);
      assert.equal(saved?.status, 'accepted', `${language}: ${JSON.stringify(good.body).slice(0, 500)}`);
      assert.equal(saved.score, c.marks);
      const empty = await call(who, 'POST', `/coding/questions/${id}/submit`, { language, source_code: c.starter[language] });
      const last = db.prepare('SELECT * FROM coding_submissions WHERE question_id = ? AND language = ? ORDER BY id DESC').get(id, language);
      assert.equal(last.status, 'wrong_answer', `${language} starter: ${JSON.stringify(empty.body).slice(0, 400)}`);
    }
  });
}

/* ---------- AI mock interviews ---------- */
const talk = part('interviews');
const start = (who, body) => call(who, 'POST', '/mock-interviews/start', { difficulty: 'Beginner', question_count: 6, duration_minutes: 20, target_role: 'Software Engineer', ...body });
const catId = (name) => db.prepare('SELECT id FROM interview_categories WHERE name = ?').get(name).id;
const model = (q) => {
  const row = q.bank_question_id && db.prepare('SELECT sample_answer FROM interview_question_bank WHERE id = ?').get(q.bank_question_id);
  return row ? row.sample_answer : 'I would do it this way because it is safer. For example, in my project the same step prevented a real problem, so I keep using it.';
};

talk('every bank question: the model answer scores well, off-topic and empty answers do not', async () => {
  const low = [];
  for (const q of db.prepare('SELECT q.*, c.name AS cat FROM interview_question_bank q JOIN interview_categories c ON c.id = q.category_id').all()) {
    const question = { ...q, bank_question_id: q.id };
    const interview = { category_name: q.cat, target_role: 'Trainee', difficulty: q.difficulty };
    const good = await evaluateAnswer({ interview, question, answerText: q.sample_answer, answerMode: 'text' });
    const bad = await evaluateAnswer({ interview, question, answerText: 'I do not know this one', answerMode: 'text' });
    const off = await evaluateAnswer({ interview, question, answerText: 'I like watching cricket on Sundays and we usually eat biryani after that. The weather is nice in December and my cousin plays football near the beach every evening.', answerMode: 'text' });
    assert.ok(off.overall_score < 60 && off.overall_score < good.overall_score, `off-topic scored ${off.overall_score}: ${q.question_text}`);
    if (good.overall_score < 60) low.push(`${q.id} ${good.overall_score} ${q.question_text.slice(0, 50)}`);
    assert.ok(bad.overall_score < 42, `non-answer scored ${bad.overall_score}: ${q.question_text}`);
  }
  assert.deepEqual(low, []);
});

talk('all six categories run to the end without repeating a question', async () => {
  const names = db.prepare('SELECT name FROM interview_categories WHERE is_active = 1').all().map(c => c.name);
  assert.equal(names.length, 6);
  for (const name of names) {
    let { status, body } = await start('student20', { category_id: catId(name) });
    assert.equal(status, 201);
    const id = body.interview.id;
    const asked = [];
    for (let q = body.current_question; q;) {
      asked.push(q.question_text);
      assert.deepEqual(q.expected_points, []);
      const r = await call('student20', 'POST', `/mock-interviews/${id}/answer`, { question_id: q.id, answer_text: model(q) });
      assert.equal(r.status, 200, JSON.stringify(r.body));
      assert.ok(r.body.evaluation);
      q = r.body.next_question;
    }
    assert.equal(asked.length, 6);
    assert.equal(new Set(asked).size, 6, `${name}: ${asked.join(' | ')}`);
    const rep = await call('student20', 'GET', `/mock-interviews/${id}/report`);
    assert.equal(rep.status, 200);
    assert.ok(rep.body.report.overall_score >= 60, `${name} ${rep.body.report.overall_score}`);
    assert.equal(Object.keys(rep.body.delivery_by_question).length, 6);
  }
});

talk('chosen topics come first, unknown topics are ignored', async () => {
  const r = await start('student21', { category_id: catId('Data Analytics Interview'), focus_topics: ['Data cleaning', 'Nonsense', 5] });
  assert.deepEqual(r.body.interview.focus_topics, ['Data cleaning']);
  assert.equal(r.body.current_question.topic, 'Data cleaning');
});

talk('level goes up after strong answers and down after a weak one', async () => {
  const run = async (answer) => {
    const levels = [];
    let q = (await start('student22', { category_id: catId('HR Interview'), difficulty: 'Intermediate', question_count: 8 })).body.current_question;
    const id = q.interview_id;
    while (q) {
      if (q.bank_question_id) levels.push(db.prepare('SELECT difficulty FROM interview_question_bank WHERE id = ?').get(q.bank_question_id).difficulty);
      q = (await call('student22', 'POST', `/mock-interviews/${id}/answer`, { question_id: q.id, ...answer(q) })).body.next_question;
    }
    return levels;
  };
  const strong = await run(q => ({ answer_text: model(q) }));
  const weak = await run(() => ({ skip: true }));
  assert.equal(strong[0], 'Intermediate');
  assert.ok(strong.includes('Advanced'), strong.join());
  assert.equal(weak[1], 'Beginner', weak.join());
});

talk('feedback at the end: nothing about the marks leaks before the interview is over', async () => {
  let { body } = await start('student23', { category_id: catId('Business and Finance Interview'), feedback_mode: 'end', question_count: 4 });
  const id = body.interview.id;
  let q = body.current_question;
  let n = 0;
  while (q) {
    n += 1;
    const r = await call('student23', 'POST', `/mock-interviews/${id}/answer`, { question_id: q.id, answer_text: model(q) });
    q = r.body.next_question;
    if (!q) break;
    assert.equal(r.body.evaluation, null);
    const s = (await call('student23', 'GET', `/mock-interviews/${id}`)).body;
    assert.deepEqual(s.evaluations_by_question, {});
    assert.deepEqual(s.delivery_by_question, {});
    assert.ok(s.questions.every(x => x.expected_points.length === 0));
    assert.ok(!/strong answer|good point|great/i.test(q.interviewer_prompt), q.interviewer_prompt);
  }
  assert.equal(n, 4);
  const rep = (await call('student23', 'GET', `/mock-interviews/${id}/report`)).body;
  assert.equal(Object.keys(rep.evaluations_by_question).length, 4);

  // Try again: marked, not saved, owner only
  const first = rep.questions[0];
  const count = () => db.prepare('SELECT COUNT(*) c FROM interview_answers').get().c + db.prepare('SELECT COUNT(*) c FROM interview_evaluations').get().c;
  const before = [count(), rep.report.overall_score];
  const url = `/mock-interviews/${id}/questions/${first.id}/retry`;
  const again = await call('student23', 'POST', url, { answer_text: 'Short answer only' });
  assert.equal(again.status, 200);
  assert.ok(again.body.evaluation.overall_score < again.body.previous_score);
  assert.deepEqual([count(), (await call('student23', 'GET', `/mock-interviews/${id}/report`)).body.report.overall_score], before);
  assert.equal((await call('student24', 'POST', url, { answer_text: 'Short answer only' })).status, 403);
  assert.equal((await call('student23', 'POST', url, { answer_text: { a: 1 } })).status, 400);
  assert.equal((await call('placement', 'POST', url, { answer_text: 'Short answer only' })).status, 403);

  // Staff see the report without the answer text or advice based on it
  const staff = await call('placement', 'GET', `/mock-interviews/${id}/report`);
  assert.equal(staff.status, 200);
  assert.equal(staff.body.answers_private, true);
  assert.deepEqual(staff.body.delivery_by_question, {});
});

talk('try again is refused while the interview is running', async () => {
  const { body } = await start('student24', { category_id: catId('HR Interview') });
  const r = await call('student24', 'POST', `/mock-interviews/${body.interview.id}/questions/${body.current_question.id}/retry`, { answer_text: 'Some answer here' });
  assert.equal(r.status, 409);
});

talk('a company interview runs, and voice answers get a speaking pace', async () => {
  const drive = db.prepare("SELECT id FROM drives WHERE status = 'open' ORDER BY id LIMIT 1").get();
  const { status, body } = await call('student25', 'POST', '/mock-interviews/start', { mode: 'company', drive_id: drive.id, question_count: 4, duration_minutes: 15 });
  assert.equal(status, 201);
  const words = Array.from({ length: 100 }, () => 'word').join(' ');
  await call('student25', 'POST', `/mock-interviews/${body.interview.id}/answer`, { question_id: body.current_question.id, answer_mode: 'voice', answer_text: words, speaking_seconds: 30 });
  const s = (await call('student25', 'GET', `/mock-interviews/${body.interview.id}`)).body;
  assert.equal(s.delivery_by_question[body.current_question.id].pace, 200);
});

talk('delivery advice finds filler words and the parts of a story', () => {
  const d = analyseDelivery({
    question: { question_text: 'Tell me about a time you missed a deadline.' },
    answer: { answer_text: 'During our college project I basically had to finish the report. You know, I actually split the work with my team and basically we completed it on time.', answer_mode: 'text' }
  });
  assert.equal(d.filler_total, 4);
  assert.ok(d.parts.every(p => p.found), JSON.stringify(d.parts));
  assert.equal(d.pace, null);
  const plain = analyseDelivery({ question: { question_text: 'What is Git?' }, answer: { answer_text: 'A version control system.', answer_mode: 'text' } });
  assert.ok(plain.tips.includes('Try adding a reason and an example.'), plain.tips.join());
});
