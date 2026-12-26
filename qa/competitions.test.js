'use strict';
/**
 * Coding competitions: the added contests and problems, and the rule that keeps
 * contest problems secret until the contest is live.
 *
 * NEVER run this against your real database. Make a copy and start a server on
 * it as described in qa/devops.test.js, then run this file with QA_BASE_URL and
 * QA_DB_PATH set. Make a fresh copy for every run.
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

const BASE = (process.env.QA_BASE_URL || '').replace(/\/$/, '');
const DB_FILE = process.env.QA_DB_PATH ? path.resolve(process.env.QA_DB_PATH) : '';
if (!BASE || !DB_FILE) { test('settings', () => assert.fail('Set QA_BASE_URL and QA_DB_PATH.')); return; }
if (/:4000\b/.test(BASE) || /[\\/]data[\\/]placement\.db$/.test(DB_FILE)) {
  test('refuse the real server', () => assert.fail('This suite edits the database. Use a copy on another port.'));
  return;
}
process.env.DB_PATH = DB_FILE; // the seed below opens the copy, never the real database
const { ensureCompetitionsSeeded, PROBLEMS, COMPETITIONS } = require('../server/seed_competitions');
const db = require('../server/db');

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
const comp = (title) => db.prepare('SELECT * FROM coding_competitions WHERE title = ?').get(title);
const problem = (title) => db.prepare('SELECT * FROM coding_questions WHERE title = ?').get(title);

test('a second seed run adds nothing, and every contest has its four problems', () => {
  assert.deepEqual(ensureCompetitionsSeeded(), []);
  for (const c of COMPETITIONS) {
    const n = db.prepare('SELECT COUNT(*) n FROM competition_questions WHERE competition_id = ?').get(comp(c.title).id).n;
    assert.equal(n, 4, c.title);
  }
});

test('contest problems are secret before the start: not listed, not readable, not runnable', async () => {
  const list = (await call('student20', 'GET', '/coding/questions')).body.questions.map(q => q.title);
  for (const p of PROBLEMS) {
    assert.ok(!list.includes(p.title), p.title);
    const id = problem(p.title).id;
    assert.equal((await call('student20', 'GET', `/coding/questions/${id}`)).status, 403);
  }
  const id = problem('Edit Distance').id;
  for (const action of ['run', 'submit']) {
    assert.equal((await call('student20', 'POST', `/coding/questions/${id}/${action}`, { language: 'python', source_code: 'print(1)' })).status, 403);
  }
  const seen = await call('student20', 'GET', `/coding/competitions/${comp('Algorithm Championship 2027').id}`);
  assert.deepEqual(seen.body.questions, []);
});

test('a student can register for an upcoming contest and join a live one', async () => {
  for (const c of COMPETITIONS) assert.equal((await call('student21', 'POST', `/coding/competitions/${comp(c.title).id}/join`, {})).status, 200, c.title);
});

test('the officer makes the upcoming contests live from the normal form', async () => {
  for (const c of COMPETITIONS.filter(x => x.status === 'upcoming')) {
    const id = comp(c.title).id;
    const d = (await call('cao', 'GET', `/coding/competitions/${id}`)).body;
    const r = await call('cao', 'PUT', `/coding/competitions/${id}`, {
      title: d.competition.title, status: 'live', duration_minutes: d.competition.duration_minutes, start_at: d.competition.start_at,
      end_at: d.competition.end_at, description: d.competition.description, rules: d.competition.rules, question_ids: d.questions.map(q => q.id)
    });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal((await call('student21', 'GET', `/coding/competitions/${id}`)).body.questions.length, 4);
  }
});

const P = 'import sys\nd=sys.stdin.read().split()\n';
const J = "const s=require('fs').readFileSync(0,'utf8'),d=s.trim().split(/\\s+/),L=s.split(/\\r?\\n/);";
const SOLUTIONS = {
  'Reverse the Words': [`${P}print(*d[::-1])`, `${J}console.log(d.reverse().join(' '))`],
  'Shift Cipher': ["k=int(input());s=input()\nf=lambda c,b:chr((ord(c)-b+k)%26+b)\nprint(''.join(f(c,65) if 'A'<=c<='Z' else f(c,97) if 'a'<=c<='z' else c for c in s))",
    `${J}const k=+L[0];console.log(L[1].replace(/[a-z]/gi,c=>{const b=c<'a'?65:97;return String.fromCharCode((c.charCodeAt(0)-b+k)%26+b)}))`],
  'Run-Length Encoding': ["from itertools import groupby\nprint(''.join(c+str(len(list(g))) for c,g in groupby(input().strip())))", `${J}console.log(d[0].replace(/(.)\\1*/g,m=>m[0]+m.length))`],
  'Roman Numeral to Number': ["v=dict(zip('IVXLCDM',[1,5,10,50,100,500,1000]))\nn=[v[c] for c in input().strip()]+[0]\nprint(sum(-a if a<b else a for a,b in zip(n,n[1:])))",
    `${J}const v={I:1,V:5,X:10,L:50,C:100,D:500,M:1000};const n=[...d[0]].map(c=>v[c]);console.log(n.reduce((t,a,i)=>t+(a<(n[i+1]||0)?-a:a),0))`],
  'Missing Roll Number': [`${P}n=int(d[0])\nprint(n*(n+1)//2-sum(map(int,d[1:])))`, `${J}const n=+d[0];console.log(n*(n+1)/2-d.slice(1).reduce((a,b)=>a+ +b,0))`],
  'Rotate the List': [`${P}n,k=int(d[0]),int(d[1])\na=d[2:]\nk%=n\nprint(*(a[n-k:]+a[:n-k]))`, `${J}const n=+d[0],k=d[1]%n,a=d.slice(2);console.log([...a.slice(n-k),...a.slice(0,n-k)].join(' '))`],
  'Top K Frequent Numbers': [`${P}from collections import Counter\nc=Counter(map(int,d[2:]))\nprint(*sorted(c,key=lambda x:(-c[x],x))[:int(d[1])])`,
    `${J}const m=new Map();d.slice(2).forEach(x=>m.set(+x,(m.get(+x)||0)+1));console.log([...m].sort((a,b)=>b[1]-a[1]||a[0]-b[0]).slice(0,+d[1]).map(x=>x[0]).join(' '))`],
  'Count Subarrays With Sum K': [`${P}k=int(d[1]);seen={0:1};t=r=0\nfor x in map(int,d[2:]):\n    t+=x;r+=seen.get(t-k,0);seen[t]=seen.get(t,0)+1\nprint(r)`,
    `${J}const k=+d[1],a=d.slice(2).map(Number);let r=0;for(let i=0;i<a.length;i++){let t=0;for(let j=i;j<a.length;j++){t+=a[j];if(t===k)r++}}console.log(r)`],
  'Shortest Path in a Grid': [`${P}from collections import deque\nR,C=int(d[0]),int(d[1]);g=d[2:]\nw={}\nq=deque()\nif g[0][0]=='.': w[0,0]=0;q.append((0,0))\nwhile q:\n    r,c=q.popleft()\n    for p in ((r+1,c),(r-1,c),(r,c+1),(r,c-1)):\n        if 0<=p[0]<R and 0<=p[1]<C and g[p[0]][p[1]]=='.' and p not in w: w[p]=w[r,c]+1;q.append(p)\nprint(w.get((R-1,C-1),-1))`,
    `${J}const R=+d[0],C=+d[1],g=d.slice(2),w=Array(R*C).fill(-1),q=[];if(g[0][0]==='.'){w[0]=0;q.push(0)}for(const p of q){const r=Math.floor(p/C),c=p%C;for(const [a,b] of [[r+1,c],[r-1,c],[r,c+1],[r,c-1]])if(a>=0&&a<R&&b>=0&&b<C&&g[a][b]==='.'&&w[a*C+b]<0){w[a*C+b]=w[p]+1;q.push(a*C+b)}}console.log(w[R*C-1])`],
  'Longest Increasing Subsequence': [`${P}from bisect import bisect_left\nt=[]\nfor x in map(int,d[1:]):\n    i=bisect_left(t,x)\n    t[i:i+1]=[x]\nprint(len(t))`,
    `${J}const a=d.slice(1).map(Number),f=[];let m=0;a.forEach((x,i)=>{f[i]=1;for(let j=0;j<i;j++)if(a[j]<x&&f[j]>=f[i])f[i]=f[j]+1;m=Math.max(m,f[i])});console.log(m)`],
  'Course Order': [`${P}import heapq\nn,m=int(d[0]),int(d[1]);e=[[] for _ in range(n+1)];g=[0]*(n+1)\nfor i in range(m):\n    a,b=int(d[2+2*i]),int(d[3+2*i]);e[a].append(b);g[b]+=1\nh=[i for i in range(1,n+1) if not g[i]];o=[]\nwhile h:\n    a=heapq.heappop(h);o.append(a)\n    for b in e[a]:\n        g[b]-=1\n        if not g[b]: heapq.heappush(h,b)\nprint(*o) if len(o)==n else print('IMPOSSIBLE')`,
    `${J}const n=+d[0],m=+d[1],g=Array(n+1).fill(0),e=g.map(()=>[]);for(let i=0;i<m;i++){const a=+d[2+2*i],b=+d[3+2*i];e[a].push(b);g[b]++}const o=[];g[0]=-1;for(;;){const a=g.indexOf(0);if(a<0)break;g[a]=-1;o.push(a);e[a].forEach(b=>g[b]--)}console.log(o.length===n?o.join(' '):'IMPOSSIBLE')`],
  'Edit Distance': [`${P}a,b=d\np=list(range(len(b)+1))\nfor i,x in enumerate(a,1):\n    q=[i]\n    for j,y in enumerate(b,1): q.append(min(p[j]+1,q[-1]+1,p[j-1]+(x!=y)))\n    p=q\nprint(p[-1])`,
    `${J}const [a,b]=d;let p=[...Array(b.length+1).keys()];for(let i=1;i<=a.length;i++){const q=[i];for(let j=1;j<=b.length;j++)q[j]=Math.min(p[j]+1,q[j-1]+1,p[j-1]+(a[i-1]!==b[j-1]?1:0));p=q}console.log(p[b.length])`]
};

for (const [i, p] of PROBLEMS.entries()) {
  test(`"${p.title}" accepts right answers in both languages and rejects the starter code`, async () => {
    const who = `student${10 + (i % 8)}`;
    const id = problem(p.title).id;
    const cid = db.prepare('SELECT competition_id c FROM competition_questions WHERE question_id = ?').get(id).c;
    const seen = await call(who, 'GET', `/coding/questions/${id}`);
    assert.equal(seen.status, 200);
    assert.equal(seen.body.test_cases.length, p.cases.filter(c => c[2]).length, 'hidden cases stay hidden');
    for (const [n, language] of ['python', 'javascript'].entries()) {
      const starter = await call(who, 'POST', `/coding/questions/${id}/submit`, { language, source_code: p.starter[language], competition_id: cid });
      assert.equal(starter.body.status, 'wrong_answer', `${language} starter: ${JSON.stringify(starter.body).slice(0, 400)}`);
      const good = await call(who, 'POST', `/coding/questions/${id}/submit`, { language, source_code: SOLUTIONS[p.title][n], competition_id: cid });
      assert.equal(good.body.status, 'accepted', `${language}: ${JSON.stringify(good.body).slice(0, 700)}`);
      assert.equal(good.body.score, p.marks);
    }
    const d = (await call(who, 'GET', `/coding/competitions/${cid}`)).body;
    assert.ok(d.my_participation.total_score >= p.marks && d.leaderboard.some(r => r.total_score >= p.marks), 'standings updated');
  });
}

test('drafts still stay out of the practice list, and close again if the contest goes back to upcoming', async () => {
  const c = comp('Strings and Logic Cup');
  const id = problem('Shift Cipher').id;
  assert.ok(!(await call('student20', 'GET', '/coding/questions')).body.questions.some(q => q.id === id));
  assert.equal((await call('student20', 'GET', `/coding/questions/${id}`)).status, 200);
  assert.equal((await call('cao', 'PUT', `/coding/competitions/${c.id}`, { ...c, status: 'upcoming' })).status, 200);
  assert.equal((await call('student20', 'GET', `/coding/questions/${id}`)).status, 403);
});
