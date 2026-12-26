'use strict';
/**
 * Coding competitions, added once (marked in officer_activity_logs), so later
 * edits or deletions by staff are never undone. To add more, append a new set.
 *
 * Problems written for an upcoming contest are saved as drafts. Drafts stay out
 * of the practice list, and students can open them only once a competition that
 * uses them is live (see studentCanOpen in routes/coding.js).
 */
const db = require('./db');

const readPy = 'import sys\ndata = sys.stdin.read().split()\n';
const readJs = "const data = require('fs').readFileSync(0, 'utf8').trim().split(/\\s+/);\n";
const linesPy = 'import sys\nlines = sys.stdin.read().splitlines()\n';
const linesJs = "const lines = require('fs').readFileSync(0, 'utf8').split(/\\r?\\n/);\n";
const starter = (py, js) => ({
  python: `${py}\n# Write your solution here, then print the answer\n`,
  javascript: `${js}\n// Write your solution here, then use console.log to print the answer\n`
});
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));

/* case: [input, expected output, shown to students as an example?] */
const PROBLEMS = [
  {
    title: 'Reverse the Words', difficulty: 'Easy', marks: 10, tags: 'Strings',
    desc: 'Given one line of text, print its words in the opposite order. The letters inside each word do not change. Print exactly one space between words, even if the input has more.',
    input: 'One line of text.', output: 'The words in reverse order, separated by single spaces.', limits: '1 to 1000 words',
    starter: starter(`${linesPy}text = lines[0]\n`, `${linesJs}const text = lines[0];\n`),
    cases: [['campus placement drive', 'drive placement campus', true], ['hello', 'hello', true], ['one  two   three', 'three two one', false], ['a b c d e', 'e d c b a', false]]
  },
  {
    title: 'Shift Cipher', difficulty: 'Easy', marks: 15, tags: 'Strings, Characters',
    desc: 'Encode a message by moving every letter K places forward in the alphabet. After Z the alphabet starts again at A. Capital letters stay capital, small letters stay small, and spaces, digits and punctuation do not change.',
    input: 'First line: K.\nSecond line: the message.', output: 'The encoded message.', limits: '0 <= K <= 1000, message up to 1000 characters',
    starter: starter(`${linesPy}k = int(lines[0])\nmessage = lines[1]\n`, `${linesJs}const k = Number(lines[0]);\nconst message = lines[1];\n`),
    cases: [['3\nHello, World!', 'Khoor, Zruog!', true], ['1\nxyz XYZ', 'yza YZA', true], ['26\nSame text 123', 'Same text 123', false], ['1000\nabc', 'mno', false], ['0\nZero', 'Zero', false]]
  },
  {
    title: 'Run-Length Encoding', difficulty: 'Medium', marks: 20, tags: 'Strings, Loops',
    desc: 'Compress a word by replacing every run of the same letter with that letter followed by the length of the run. For example, aaabcc has runs of 3, 1 and 2, so it becomes a3b1c2.',
    input: 'One word of small letters.', output: 'The compressed word.', limits: '1 <= length <= 10^4',
    starter: starter(`${linesPy}word = lines[0].strip()\n`, `${linesJs}const word = lines[0].trim();\n`),
    cases: [['aaabcc', 'a3b1c2', true], ['abc', 'a1b1c1', true], ['z', 'z1', false], ['aabbaa', 'a2b2a2', false], ['k'.repeat(1200), 'k1200', false]]
  },
  {
    title: 'Roman Numeral to Number', difficulty: 'Medium', marks: 25, tags: 'Strings, Maths',
    desc: 'Convert a Roman numeral to a normal number. I = 1, V = 5, X = 10, L = 50, C = 100, D = 500 and M = 1000. When a smaller symbol stands before a larger one it is subtracted, so IV is 4 and XC is 90.',
    input: 'One valid Roman numeral in capital letters.', output: 'The number.', limits: 'The number is from 1 to 3999',
    starter: starter(`${linesPy}roman = lines[0].strip()\n`, `${linesJs}const roman = lines[0].trim();\n`),
    cases: [['XIV', '14', true], ['MMXXVII', '2027', true], ['MCMXCIV', '1994', false], ['III', '3', false], ['MMMCMXCIX', '3999', false], ['CDXLIV', '444', false]]
  },
  {
    title: 'Missing Roll Number', difficulty: 'Easy', marks: 10, tags: 'Arrays, Maths',
    desc: 'A class has roll numbers 1 to N. On exam day exactly one student was absent. Given the roll numbers of everyone present, in any order, print the missing one.',
    input: 'First line: N.\nSecond line: N - 1 different roll numbers.', output: 'The missing roll number.', limits: '2 <= N <= 5000',
    starter: starter(`${readPy}n = int(data[0])\npresent = list(map(int, data[1:]))\n`, `${readJs}const n = Number(data[0]);\nconst present = data.slice(1).map(Number);\n`),
    cases: [['5\n1 2 4 5', '3', true], ['3\n3 2', '1', true], ['2\n1', '2', false], ['8\n8 7 6 5 4 2 1', '3', false], [`5000\n${range(5000, i => 5000 - i).filter(x => x !== 4321).join(' ')}`, '4321', false]]
  },
  {
    title: 'Rotate the List', difficulty: 'Easy', marks: 15, tags: 'Arrays',
    desc: 'Rotate a list of N numbers to the right K times. In one rotation the last number moves to the front. K can be far larger than N, so avoid rotating one step at a time.',
    input: 'First line: N and K.\nSecond line: N space-separated integers.', output: 'The rotated list, separated by spaces.', limits: '1 <= N <= 1000, 0 <= K <= 10^9',
    starter: starter(`${readPy}n, k = int(data[0]), int(data[1])\nnums = data[2:2 + n]\n`, `${readJs}const n = Number(data[0]), k = Number(data[1]);\nconst nums = data.slice(2, 2 + n);\n`),
    cases: [['5 2\n1 2 3 4 5', '4 5 1 2 3', true], ['3 0\n7 8 9', '7 8 9', true], ['4 4\n1 2 3 4', '1 2 3 4', false], ['3 1000000000\n10 20 30', '30 10 20', false], ['1 5\n-6', '-6', false]]
  },
  {
    title: 'Top K Frequent Numbers', difficulty: 'Medium', marks: 25, tags: 'Hash Map, Sorting',
    desc: 'Print the K numbers that appear most often in a list, starting with the most frequent. If two numbers appear equally often, print the smaller one first.',
    input: 'First line: N and K.\nSecond line: N space-separated integers.', output: 'K numbers separated by spaces.', limits: '1 <= N <= 5000, K is at most the number of different values',
    starter: starter(`${readPy}n, k = int(data[0]), int(data[1])\nnums = list(map(int, data[2:2 + n]))\n`, `${readJs}const n = Number(data[0]), k = Number(data[1]);\nconst nums = data.slice(2, 2 + n).map(Number);\n`),
    cases: [['6 2\n1 1 1 2 2 3', '1 2', true], ['4 2\n9 4 9 4', '4 9', true], ['5 3\n10 9 -2 10 9', '9 10 -2', false], ['1 1\n0', '0', false], ['7 2\n100 20 3 20 100 3 3', '3 20', false]]
  },
  {
    title: 'Count Subarrays With Sum K', difficulty: 'Medium', marks: 30, tags: 'Prefix Sum, Hash Map',
    desc: 'A subarray is one or more neighbouring numbers in a list. Count the subarrays whose sum is exactly K. The numbers can be negative, so a sliding window does not work here.',
    input: 'First line: N and K.\nSecond line: N space-separated integers.', output: 'The number of subarrays with sum K.', limits: '1 <= N <= 8000, -1000 <= each number <= 1000',
    starter: starter(`${readPy}n, k = int(data[0]), int(data[1])\nnums = list(map(int, data[2:2 + n]))\n`, `${readJs}const n = Number(data[0]), k = Number(data[1]);\nconst nums = data.slice(2, 2 + n).map(Number);\n`),
    cases: [['5 5\n1 4 2 3 5', '3', true], ['3 0\n1 -1 0', '3', true], ['3 7\n1 2 3', '0', false], ['4 0\n0 0 0 0', '10', false], [`8000 1\n${range(8000, () => 1).join(' ')}`, '8000', false]]
  },
  {
    title: 'Shortest Path in a Grid', difficulty: 'Medium', marks: 30, tags: 'Graphs, BFS',
    desc: 'A grid has open cells (.) and walls (#). Start in the top-left cell and reach the bottom-right cell, moving up, down, left or right through open cells. Print the smallest number of moves, or -1 if there is no way. The start or the end can also be a wall; then the answer is -1.',
    input: 'First line: R and C.\nNext R lines: C characters each.', output: 'The smallest number of moves, or -1.', limits: '1 <= R, C <= 100',
    starter: starter(`${readPy}rows, cols = int(data[0]), int(data[1])\ngrid = data[2:2 + rows]\n`, `${readJs}const rows = Number(data[0]), cols = Number(data[1]);\nconst grid = data.slice(2, 2 + rows);\n`),
    cases: [['3 3\n..#\n#..\n...', '4', true], ['2 2\n.#\n#.', '-1', true], ['1 1\n.', '0', false], ['5 5\n.....\n####.\n.....\n.####\n.....', '16', false], ['1 3\n#..', '-1', false], [`100 100\n${range(100, () => '.'.repeat(100)).join('\n')}`, '198', false]]
  },
  {
    title: 'Longest Increasing Subsequence', difficulty: 'Hard', marks: 40, tags: 'Dynamic Programming, Binary Search',
    desc: 'Remove any numbers you like from a list, without changing the order of the rest. Print the length of the longest list you can leave in which every number is larger than the one before it.',
    input: 'First line: N.\nSecond line: N space-separated integers.', output: 'The length of the longest increasing subsequence.', limits: '1 <= N <= 8000. Comparing every pair of numbers may be too slow.',
    starter: starter(`${readPy}n = int(data[0])\nnums = list(map(int, data[1:1 + n]))\n`, `${readJs}const n = Number(data[0]);\nconst nums = data.slice(1, 1 + n).map(Number);\n`),
    cases: [['8\n10 9 2 5 3 7 101 18', '4', true], ['4\n7 7 7 7', '1', true], ['5\n5 4 3 2 1', '1', false], ['6\n0 1 0 3 2 3', '4', false], [`8000\n${range(8000, i => i + 1).join(' ')}`, '8000', false]]
  },
  {
    title: 'Course Order', difficulty: 'Hard', marks: 40, tags: 'Graphs, Topological Sort',
    desc: 'There are N courses numbered 1 to N, and M rules. A rule "A B" means course A must be finished before course B. Print an order in which all courses can be taken. Whenever several courses are possible next, take the one with the smallest number. If no order works, print IMPOSSIBLE.',
    input: 'First line: N and M.\nNext M lines: A and B.', output: 'The course numbers in order, separated by spaces, or IMPOSSIBLE.', limits: '1 <= N <= 1000, 0 <= M <= 2000',
    starter: starter(`${readPy}n, m = int(data[0]), int(data[1])\nrules = [(int(data[2 + 2 * i]), int(data[3 + 2 * i])) for i in range(m)]\n`, `${readJs}const n = Number(data[0]), m = Number(data[1]);\nconst rules = Array.from({ length: m }, (_, i) => [Number(data[2 + 2 * i]), Number(data[3 + 2 * i])]);\n`),
    cases: [['4 3\n1 2\n1 3\n3 4', '1 2 3 4', true], ['2 2\n1 2\n2 1', 'IMPOSSIBLE', true], ['3 0', '1 2 3', false], ['5 4\n5 1\n4 1\n1 2\n3 2', '3 4 5 1 2', false], ['4 3\n2 3\n3 4\n4 2', 'IMPOSSIBLE', false], [`1000 999\n${range(999, i => `${i + 2} ${i + 1}`).join('\n')}`, range(1000, i => 1000 - i).join(' '), false]]
  },
  {
    title: 'Edit Distance', difficulty: 'Hard', marks: 40, tags: 'Dynamic Programming, Strings',
    desc: 'In one step you can insert a letter, delete a letter or replace one letter with another. Print the smallest number of steps needed to turn the first word into the second.',
    input: 'Two lines with one word on each.', output: 'The smallest number of steps.', limits: '1 <= length of each word <= 500',
    starter: starter(`${readPy}first, second = data[0], data[1]\n`, `${readJs}const [first, second] = data;\n`),
    cases: [['kitten\nsitting', '3', true], ['horse\nros', '3', true], ['same\nsame', '0', false], ['intention\nexecution', '5', false], [`${'a'.repeat(500)}\n${'b'.repeat(400)}`, '500', false]]
  }
];

const RULES = 'Join before you submit. Solve the problems in any order, in Python or JavaScript.\nEvery submission is checked against hidden test cases, and you earn part of the marks for each case that passes.\nYou can submit again; your best score for each problem counts. If total scores are equal, more problems solved ranks higher, then the earlier finish.\nWork on your own and do not share answers.';

/* Times are the college's local time, as the staff form saves them. */
const COMPETITIONS = [
  {
    title: 'Beginner Code Sprint', status: 'live', start: '2026-12-25T09:00', end: '2027-01-10T18:00', minutes: 60,
    description: 'A friendly first contest for all departments: short problems on text, lists and conditions.',
    problems: ['Count the Vowels', 'FizzBuzz Range', 'Second Largest Mark', 'First Unique Character']
  },
  {
    title: 'Placement Interview Challenge', status: 'live', start: '2026-12-25T09:00', end: '2027-01-17T18:00', minutes: 90,
    description: 'The kind of problems asked in technical interview rounds: hash maps, intervals, sliding window and dynamic programming.',
    problems: ['Group the Anagrams', 'Merge Meeting Times', 'Longest Substring Without Repeats', 'Fewest Coins']
  },
  {
    title: 'Strings and Logic Cup', status: 'upcoming', start: '2027-01-09T10:00', end: '2027-01-09T11:00', minutes: 60,
    description: 'Four new problems on words, ciphers and number systems. Good for first-time and second-time participants.',
    problems: ['Reverse the Words', 'Shift Cipher', 'Run-Length Encoding', 'Roman Numeral to Number']
  },
  {
    title: 'Data Handling Challenge', status: 'upcoming', start: '2027-01-23T10:00', end: '2027-01-23T11:30', minutes: 90,
    description: 'Four new problems on lists, counting and running totals, for students aiming at developer and data roles.',
    problems: ['Missing Roll Number', 'Rotate the List', 'Top K Frequent Numbers', 'Count Subarrays With Sum K']
  },
  {
    title: 'Algorithm Championship 2027', status: 'upcoming', start: '2027-02-06T10:00', end: '2027-02-06T12:00', minutes: 120,
    description: 'The toughest contest of the season: graphs, dynamic programming and efficient searching.',
    problems: ['Shortest Path in a Grid', 'Longest Increasing Subsequence', 'Course Order', 'Edit Distance']
  }
];

const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

function addCompetitions(author) {
  const bySlug = db.prepare('SELECT id FROM coding_questions WHERE slug = ? AND is_active = 1');
  const addQ = db.prepare(`
    INSERT INTO coding_questions (title, slug, description, difficulty, marks, time_limit_ms, memory_limit_mb, input_format, output_format,
      constraints_text, sample_input, sample_output, supported_languages, starter_code_json, tags, status, is_active, created_by, updated_by)
    VALUES (?, ?, ?, ?, ?, 2000, 256, ?, ?, ?, ?, ?, '["python","javascript"]', ?, ?, 'draft', 1, ?, ?)`);
  const addCase = db.prepare(`
    INSERT INTO coding_test_cases (question_id, input_data, expected_output, is_sample, is_hidden, weight, sort_order)
    VALUES (?, ?, ?, ?, ?, 1, ?)`);
  for (const p of PROBLEMS) {
    if (db.prepare('SELECT 1 FROM coding_questions WHERE slug = ?').get(slugify(p.title))) continue;
    const id = addQ.run(p.title, slugify(p.title), p.desc, p.difficulty, p.marks, p.input, p.output, p.limits,
      p.cases[0][0], p.cases[0][1], JSON.stringify(p.starter), p.tags, author, author).lastInsertRowid;
    p.cases.forEach(([i, o, sample], n) => addCase.run(id, i, o, sample ? 1 : 0, sample ? 0 : 1, n));
  }

  const addC = db.prepare(`
    INSERT INTO coding_competitions (title, description, rules, start_at, end_at, duration_minutes, status, results_published, is_active, created_by, updated_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, 0, 1, ?, ?)`);
  const link = db.prepare('INSERT INTO competition_questions (competition_id, question_id, sort_order) VALUES (?, ?, ?)');
  let added = 0;
  for (const c of COMPETITIONS) {
    if (db.prepare('SELECT 1 FROM coding_competitions WHERE title = ? COLLATE NOCASE').get(c.title)) continue;
    const ids = c.problems.map(t => bySlug.get(slugify(t))?.id).filter(Boolean); // staff may have deleted a practice problem
    if (!ids.length) continue;
    const id = addC.run(c.title, c.description, RULES, c.start, c.end, c.minutes, c.status, author, author).lastInsertRowid;
    ids.forEach((q, n) => link.run(id, q, n));
    added += 1;
  }
  return `${added} coding competitions`;
}

const SETS = [{ action: 'coding_competitions_seeded', add: addCompetitions }];

/** Adds each set once. Returns what was added; an empty list when there was nothing to do. */
function ensureCompetitionsSeeded() {
  const due = SETS.filter(s => !db.prepare('SELECT 1 FROM officer_activity_logs WHERE action = ?').get(s.action));
  const author = db.prepare("SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1").get()?.id;
  if (!due.length || !author) return []; // a brand-new database gets its accounts from `npm run seed`
  return db.transaction(() => due.map(s => {
    const what = s.add(author);
    db.prepare(`INSERT INTO officer_activity_logs (actor_id, actor_role, action, entity_type, entity_id, summary)
                VALUES (NULL, 'system', ?, 'coding_competition', NULL, ?)`).run(s.action, `Added a set: ${what}`);
    return what;
  }))();
}

if (require.main === module) console.log(ensureCompetitionsSeeded());

module.exports = { ensureCompetitionsSeeded, PROBLEMS, COMPETITIONS };
