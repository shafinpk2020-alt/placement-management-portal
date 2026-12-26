'use strict';
const db = require('./db');
const { recomputeLeaderboard } = require('./routes/coding');

function ensureCodingAndProjectsSeeded() {
  const officer = db.prepare("SELECT id FROM users WHERE role = 'officer' ORDER BY id ASC LIMIT 1").get();
  const admin = db.prepare("SELECT id FROM users WHERE role = 'admin' ORDER BY id ASC LIMIT 1").get();
  const actorId = officer?.id || admin?.id || null;

  const students = db.prepare(`
    SELECT u.id, u.name, s.department
    FROM users u
    JOIN students s ON s.user_id = u.id
    WHERE u.role = 'student' AND u.status = 'active'
    ORDER BY u.id ASC
    LIMIT 10
  `).all();

  db.transaction(() => {
    // Ensure visibility rows exist for all students
    db.exec('INSERT OR IGNORE INTO student_profile_visibility (student_id) SELECT user_id FROM students;');

    /* 1. Seed Coding Questions */
    if (db.prepare('SELECT COUNT(*) c FROM coding_questions').get().c === 0) {
      const insQ = db.prepare(`
        INSERT INTO coding_questions (
          title, slug, description, difficulty, marks, time_limit_ms, memory_limit_mb,
          input_format, output_format, constraints_text, sample_input, sample_output,
          supported_languages, starter_code_json, tags, status, is_active, created_by, updated_by
        ) VALUES (?, ?, ?, ?, ?, ?, 256, ?, ?, ?, ?, ?, ?, ?, ?, 'published', 1, ?, ?)
      `);
      const insTc = db.prepare(`
        INSERT INTO coding_test_cases (question_id, input_data, expected_output, is_sample, is_hidden, weight, sort_order)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);

      const questions = [
        {
          title: 'Sum of Two Numbers',
          slug: 'sum-of-two-numbers',
          difficulty: 'Easy',
          marks: 10,
          time: 2000,
          tags: 'Basics, Math, Input/Output',
          desc: 'Given two integers A and B separated by whitespace, print their sum A + B.',
          inFmt: 'A single line containing two space-separated integers A and B.',
          outFmt: 'Print a single integer representing A + B.',
          cons: '-10^9 <= A, B <= 10^9',
          sIn: '12 30',
          sOut: '42',
          starter: {
            python: "a, b = map(int, input().split())\nprint(a + b)\n",
            javascript: "const fs = require('fs');\nconst [a, b] = fs.readFileSync(0, 'utf8').trim().split(/\\s+/).map(Number);\nconsole.log(a + b);\n",
            java: "import java.util.*;\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        System.out.println(sc.nextLong() + sc.nextLong());\n    }\n}\n",
            c: "#include <stdio.h>\nint main() {\n    long long a, b;\n    if (scanf(\"%lld %lld\", &a, &b) == 2) printf(\"%lld\\n\", a + b);\n    return 0;\n}\n",
            cpp: "#include <iostream>\nusing namespace std;\nint main() {\n    long long a, b;\n    if (cin >> a >> b) cout << (a + b) << '\\n';\n    return 0;\n}\n"
          },
          cases: [
            ['12 30', '42', true],
            ['-5 19', '14', true],
            ['1000000 2500000', '3500000', false],
            ['0 0', '0', false]
          ]
        },
        {
          title: 'Palindrome String Check',
          slug: 'palindrome-string-check',
          difficulty: 'Easy',
          marks: 15,
          time: 2000,
          tags: 'Strings, Two Pointers',
          desc: 'Given a string S (case-insensitive, ignoring non-alphanumeric characters), determine if it reads the same forwards and backwards. Print YES or NO.',
          inFmt: 'A single line string S.',
          outFmt: 'Print YES if S is a palindrome, otherwise NO.',
          cons: '1 <= length(S) <= 10^5',
          sIn: 'A man a plan a canal Panama',
          sOut: 'YES',
          starter: {
            python: "import sys\ns = ''.join(c.lower() for c in sys.stdin.read().strip() if c.isalnum())\nprint('YES' if s == s[::-1] else 'NO')\n",
            javascript: "const fs = require('fs');\nconst s = fs.readFileSync(0, 'utf8').trim().toLowerCase().replace(/[^a-z0-9]/g, '');\nconsole.log(s === s.split('').reverse().join('') ? 'YES' : 'NO');\n",
            java: "import java.util.*;\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        String raw = sc.hasNextLine() ? sc.nextLine() : \"\";\n        String s = raw.toLowerCase().replaceAll(\"[^a-z0-9]\", \"\");\n        String rev = new StringBuilder(s).reverse().toString();\n        System.out.println(s.equals(rev) ? \"YES\" : \"NO\");\n    }\n}\n",
            c: "#include <stdio.h>\n#include <ctype.h>\n#include <string.h>\nint main() {\n    char buf[100005];\n    if (!fgets(buf, sizeof(buf), stdin)) return 0;\n    char clean[100005]; int n = 0;\n    for (int i = 0; buf[i]; i++) if (isalnum((unsigned char)buf[i])) clean[n++] = tolower((unsigned char)buf[i]);\n    int ok = 1;\n    for (int i = 0; i < n / 2; i++) if (clean[i] != clean[n - 1 - i]) { ok = 0; break; }\n    printf(\"%s\\n\", ok ? \"YES\" : \"NO\");\n    return 0;\n}\n",
            cpp: "#include <iostream>\n#include <cctype>\nusing namespace std;\nint main() {\n    string raw, s; getline(cin, raw);\n    for (char c : raw) if (isalnum((unsigned char)c)) s += tolower((unsigned char)c);\n    string r(s.rbegin(), s.rend());\n    cout << (s == r ? \"YES\" : \"NO\") << '\\n';\n    return 0;\n}\n"
          },
          cases: [
            ['A man a plan a canal Panama', 'YES', true],
            ['Placement Portal', 'NO', true],
            ['RaceCar', 'YES', false],
            ['ab_a', 'YES', false]
          ]
        },
        {
          title: 'Two Sum Pair Indices',
          slug: 'two-sum-pair-indices',
          difficulty: 'Medium',
          marks: 25,
          time: 2000,
          tags: 'Arrays, Hash Map',
          desc: 'Given N integers and a target T, find the 0-based indices i < j such that nums[i] + nums[j] == T. Print the two indices space-separated, or -1 if no pair exists.',
          inFmt: 'First line: N and T.\nSecond line: N space-separated integers.',
          outFmt: 'Two space-separated indices i j (with i < j), or -1.',
          cons: '2 <= N <= 10^5',
          sIn: '4 9\n2 7 11 15',
          sOut: '0 1',
          starter: {
            python: "import sys\ndata = list(map(int, sys.stdin.read().split()))\nn, t = data[0], data[1]\narr = data[2:2+n]\nseen = {}\nfor i, x in enumerate(arr):\n    if t - x in seen:\n        print(seen[t - x], i)\n        break\n    seen[x] = i\nelse:\n    print(-1)\n",
            javascript: "const fs = require('fs');\nconst nums = fs.readFileSync(0, 'utf8').trim().split(/\\s+/).map(Number);\nconst n = nums[0], t = nums[1], arr = nums.slice(2, 2 + n);\nconst seen = new Map();\nlet ans = '-1';\nfor (let i = 0; i < arr.length; i++) {\n  if (seen.has(t - arr[i])) { ans = `${seen.get(t - arr[i])} ${i}`; break; }\n  seen.set(arr[i], i);\n}\nconsole.log(ans);\n",
            java: "import java.util.*;\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        int n = sc.nextInt(); long t = sc.nextLong();\n        Map<Long, Integer> seen = new HashMap<>();\n        for (int i = 0; i < n; i++) {\n            long x = sc.nextLong();\n            if (seen.containsKey(t - x)) { System.out.println(seen.get(t - x) + \" \" + i); return; }\n            seen.put(x, i);\n        }\n        System.out.println(-1);\n    }\n}\n",
            c: "#include <stdio.h>\nint main() { /* Add C solution */\n    return 0;\n}\n",
            cpp: "#include <bits/stdc++.h>\nusing namespace std;\nint main() {\n    int n; long long t; cin >> n >> t;\n    unordered_map<long long, int> seen;\n    for (int i = 0; i < n; i++) {\n        long long x; cin >> x;\n        if (seen.count(t - x)) { cout << seen[t - x] << ' ' << i << '\\n'; return 0; }\n        seen[x] = i;\n    }\n    cout << -1 << '\\n';\n    return 0;\n}\n"
          },
          cases: [
            ['4 9\n2 7 11 15', '0 1', true],
            ['3 6\n3 2 4', '1 2', true],
            ['5 10\n1 2 3 4 5', '-1', false],
            ['4 0\n-3 4 3 90', '0 2', false]
          ]
        },
        {
          title: 'Maximum Subarray Sum',
          slug: 'maximum-subarray-sum',
          difficulty: 'Medium',
          marks: 30,
          time: 2000,
          tags: 'Dynamic Programming, Kadane',
          desc: 'Given an integer array of length N, find the contiguous subarray (containing at least one number) which has the largest sum and print its sum.',
          inFmt: 'First line: N.\nSecond line: N space-separated integers.',
          outFmt: 'Single integer representing the maximum subarray sum.',
          cons: '1 <= N <= 10^5, -10^4 <= A[i] <= 10^4',
          sIn: '9\n-2 1 -3 4 -1 2 1 -5 4',
          sOut: '6',
          starter: {
            python: "import sys\ndata = list(map(int, sys.stdin.read().split()))\narr = data[1:1+data[0]]\nbest = cur = arr[0]\nfor x in arr[1:]:\n    cur = max(x, cur + x)\n    best = max(best, cur)\nprint(best)\n",
            javascript: "const fs = require('fs');\nconst nums = fs.readFileSync(0, 'utf8').trim().split(/\\s+/).map(Number);\nconst arr = nums.slice(1, 1 + nums[0]);\nlet best = arr[0], cur = arr[0];\nfor (let i = 1; i < arr.length; i++) { cur = Math.max(arr[i], cur + arr[i]); best = Math.max(best, cur); }\nconsole.log(best);\n"
          },
          cases: [
            ['9\n-2 1 -3 4 -1 2 1 -5 4', '6', true],
            ['1\n5', '5', true],
            ['4\n-5 -2 -9 -3', '-2', false],
            ['5\n5 4 -1 7 8', '23', false]
          ]
        },
        {
          title: 'Balanced Brackets Validator',
          slug: 'balanced-brackets-validator',
          difficulty: 'Hard',
          marks: 40,
          time: 2000,
          tags: 'Stack, Parsing',
          desc: 'Given an expression string containing brackets (), [], {} and other characters, verify whether all brackets are properly balanced and nested. Print VALID or INVALID.',
          inFmt: 'A single line string.',
          outFmt: 'VALID or INVALID',
          cons: '1 <= length <= 10^5',
          sIn: '{[a + (b * c)] - d}',
          sOut: 'VALID',
          starter: {
            python: "import sys\ns = sys.stdin.read().strip()\npairs = {')': '(', ']': '[', '}': '{'}\nst = []\nok = True\nfor ch in s:\n    if ch in '([{': st.append(ch)\n    elif ch in pairs:\n        if not st or st.pop() != pairs[ch]: ok = False; break\nprint('VALID' if ok and not st else 'INVALID')\n",
            javascript: "const fs = require('fs');\nconst s = fs.readFileSync(0, 'utf8').trim();\nconst pairs = { ')': '(', ']': '[', '}': '{' };\nconst st = [];\nlet ok = true;\nfor (const ch of s) {\n  if ('([{'.includes(ch)) st.push(ch);\n  else if (pairs[ch]) { if (!st.length || st.pop() !== pairs[ch]) { ok = false; break; } }\n}\nconsole.log(ok && !st.length ? 'VALID' : 'INVALID');\n"
          },
          cases: [
            ['{[a + (b * c)] - d}', 'VALID', true],
            ['([)]', 'INVALID', true],
            ['(((())))', 'VALID', false],
            ['{[(])}', 'INVALID', false]
          ]
        }
      ];

      const qIds = [];
      for (const q of questions) {
        const qid = insQ.run(
          q.title, q.slug, q.desc, q.difficulty, q.marks, q.time,
          q.inFmt, q.outFmt, q.cons, q.sIn, q.sOut,
          JSON.stringify(['python', 'javascript', 'java', 'c', 'cpp']),
          JSON.stringify(q.starter || {}),
          q.tags, actorId, actorId
        ).lastInsertRowid;
        q.cases.forEach(([inD, outD, isSample], idx) => {
          insTc.run(qid, inD, outD, isSample ? 1 : 0, isSample ? 0 : 1, 1, idx);
        });
        qIds.push({ id: qid, marks: q.marks, starter: q.starter });
      }

      /* 2. Seed Coding Competition */
      const compId = db.prepare(`
        INSERT INTO coding_competitions (
          title, description, rules, start_at, end_at, duration_minutes,
          status, results_published, is_active, created_by, updated_by
        ) VALUES (?, ?, ?, datetime('now', '-2 days'), datetime('now', '+14 days'), 90, 'live', 0, 1, ?, ?)
      `).run(
        'MESKC Campus CodeSprint 2026',
        'Campus-wide technical coding challenge for final-year placement readiness across CS, BCA, and Data Science.',
        'Solve problems using Python, JavaScript, Java, C, or C++. Submissions are auto-evaluated against hidden test cases.',
        actorId, actorId
      ).lastInsertRowid;

      const addCq = db.prepare('INSERT INTO competition_questions (competition_id, question_id, marks, sort_order) VALUES (?,?,?,?)');
      qIds.slice(0, 4).forEach((q, idx) => addCq.run(compId, q.id, q.marks, idx));

      /* 3. Seed realistic submissions & leaderboard for a few active students */
      if (students.length >= 3) {
        const insSub = db.prepare(`
          INSERT INTO coding_submissions (
            question_id, competition_id, student_id, language, source_code, status,
            passed_cases, total_cases, score, max_score, execution_time_ms, is_run_only
          ) VALUES (?, ?, ?, ?, ?, 'accepted', 4, 4, ?, ?, ?, 0)
        `);
        const insPart = db.prepare(`
          INSERT OR IGNORE INTO coding_participants (competition_id, student_id, status)
          VALUES (?, ?, 'active')
        `);

        // Student 1 solves 3 problems (Python + JS)
        insPart.run(compId, students[0].id);
        insSub.run(qIds[0].id, compId, students[0].id, 'python', qIds[0].starter.python, 10, 10, 82);
        insSub.run(qIds[1].id, compId, students[0].id, 'python', qIds[1].starter.python, 15, 15, 95);
        insSub.run(qIds[2].id, compId, students[0].id, 'javascript', qIds[2].starter.javascript, 25, 25, 76);

        // Student 2 solves 2 problems (JS)
        insPart.run(compId, students[1].id);
        insSub.run(qIds[0].id, compId, students[1].id, 'javascript', qIds[0].starter.javascript, 10, 10, 74);
        insSub.run(qIds[3].id, compId, students[1].id, 'javascript', qIds[3].starter.javascript, 30, 30, 88);

        // Student 3 solves 1 problem (Python)
        insPart.run(compId, students[2].id);
        insSub.run(qIds[0].id, null, students[2].id, 'python', qIds[0].starter.python, 10, 10, 91);
      }
    }

    /* 4. Seed Student Projects across verification statuses */
    if (db.prepare('SELECT COUNT(*) c FROM student_projects').get().c === 0 && students.length >= 4) {
      const insProj = db.prepare(`
        INSERT INTO student_projects (
          student_id, title, description, category, github_url, live_demo_url,
          completion_date, project_type, team_size, team_members, contribution,
          verification_status, github_verified, verified_by, verified_at, officer_feedback, is_featured
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const insTech = db.prepare('INSERT OR IGNORE INTO project_technologies (project_id, name, kind) VALUES (?, ?, ?)');
      const insRev = db.prepare('INSERT INTO project_reviews (project_id, reviewer_id, from_status, to_status, github_verified, feedback) VALUES (?,?,?,?,?,?)');

      const projSpecs = [
        {
          sid: students[0].id,
          title: 'Campus Bus & Attendance Smart Tracker',
          desc: 'Real-time campus commute and attendance tracker with QR check-in, route status updates, and automated daily analytics for college transport.',
          cat: 'Web Application',
          gh: 'https://github.com/student1/campus-bus-tracker',
          demo: 'https://campus-tracker.demo.meskc.ac.in',
          date: '2026-09-18',
          type: 'team',
          size: 3,
          members: 'Student 1, Student 4, Student 7',
          contrib: 'Designed the Express REST API, SQLite schema, and live route dashboard UI.',
          status: 'Approved',
          ghVerified: 1,
          feedback: 'Clean repository structure, working demo, and clear individual contribution.',
          featured: 1,
          langs: ['JavaScript', 'Python', 'SQL'],
          techs: ['Node.js', 'Express', 'SQLite', 'Bootstrap']
        },
        {
          sid: students[1].id,
          title: 'Malayalam Optical Character Recognition Helper',
          desc: 'Lightweight document digitizer extracting printed Malayalam and English academic notices into searchable text.',
          cat: 'AI & Machine Learning',
          gh: 'https://github.com/student2/ml-ocr-helper',
          demo: '',
          date: '2026-10-05',
          type: 'individual',
          size: 1,
          members: '',
          contrib: 'Built image preprocessing pipeline, OCR model evaluation, and export interface.',
          status: 'Approved',
          ghVerified: 1,
          feedback: 'Well-documented README and reproducible Python training scripts.',
          featured: 1,
          langs: ['Python'],
          techs: ['OpenCV', 'Tesseract', 'Flask', 'NumPy']
        },
        {
          sid: students[2].id,
          title: 'Placement Readiness Analytics Dashboard',
          desc: 'Interactive visualization portal summarizing department-wise mock test scores, CGPA distributions, and skill gaps.',
          cat: 'Data Science & Analytics',
          gh: 'https://github.com/student3/placement-analytics',
          demo: 'https://analytics.demo.meskc.ac.in',
          date: '2026-11-02',
          type: 'individual',
          size: 1,
          members: '',
          contrib: 'Created data cleaning scripts and interactive charts.',
          status: 'Pending Review',
          ghVerified: 0,
          feedback: '',
          featured: 0,
          langs: ['Python', 'JavaScript'],
          techs: ['Pandas', 'Chart.js', 'HTML5', 'CSS3']
        },
        {
          sid: students[3].id,
          title: 'Vulnerability Header & TLS Auditor',
          desc: 'CLI and web audit utility checking HTTP security headers, CSP policies, and TLS expiry for campus portals.',
          cat: 'Cybersecurity',
          gh: 'https://github.com/student4/tls-header-auditor',
          demo: '',
          date: '2026-11-12',
          type: 'individual',
          size: 1,
          members: '',
          contrib: 'Implemented header scoring engine and JSON report exporter.',
          status: 'Under Review',
          ghVerified: 0,
          feedback: 'Checking sample test reports and GitHub commit history.',
          featured: 0,
          langs: ['Python', 'JavaScript'],
          techs: ['Node.js', 'Helmet', 'OpenSSL']
        }
      ];

      for (const p of projSpecs) {
        const pid = insProj.run(
          p.sid, p.title, p.desc, p.cat, p.gh, p.demo, p.date, p.type, p.size, p.members, p.contrib,
          p.status, p.ghVerified,
          p.status === 'Approved' ? actorId : null,
          p.status === 'Approved' ? new Date().toISOString().slice(0, 19).replace('T', ' ') : null,
          p.feedback, p.featured
        ).lastInsertRowid;

        p.langs.forEach(l => insTech.run(pid, l, 'language'));
        p.techs.forEach(t => insTech.run(pid, t, 'technology'));
        insRev.run(pid, p.status === 'Approved' ? actorId : p.sid, null, p.status, p.ghVerified, p.feedback || 'Submitted for verification');
      }

      // Add sample certifications for top seeded students so certification filter works out of the box
      db.prepare("UPDATE students SET certifications = 'AWS Cloud Practitioner, Python for Everybody' WHERE user_id = ?").run(students[0].id);
      db.prepare("UPDATE students SET certifications = 'Google Data Analytics, TensorFlow Developer' WHERE user_id = ?").run(students[1].id);
    }
  })();

  recomputeLeaderboard('global', null);
  const comps = db.prepare('SELECT id FROM coding_competitions').all();
  for (const c of comps) {
    recomputeLeaderboard(`comp_${c.id}`, c.id);
  }
}

if (require.main === module) {
  ensureCodingAndProjectsSeeded();
  console.log('Coding Challenge & Student Project Showcase seed check complete.');
}

module.exports = { ensureCodingAndProjectsSeeded };
