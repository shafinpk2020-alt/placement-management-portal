'use strict';
/**
 * Practice sets for Online Assessments and Coding Challenges.
 * Each set is added once (marked in officer_activity_logs), so later edits or
 * deletions by staff are never undone. To add more, append a new set; do not
 * edit an old one expecting it to reach a database that already has it.
 *
 * Question: [subject, difficulty, text, [correct, wrong, wrong, wrong], explanation]
 * Options are shuffled for every attempt, so the correct one is written first here.
 */
const db = require('./db');

const ASSESSMENTS = [
  {
    category: 'Quantitative Aptitude', title: 'Quantitative Aptitude: Practice Test', minutes: 20, negative: 0,
    description: 'Percentages, profit and loss, averages, time and work, speed, interest and probability.',
    questions: [
      ['Percentages', 'Easy', 'What is 35% of 240?', ['84', '72', '80', '96'], '35% of 240 = 0.35 × 240 = 84.'],
      ['Profit and loss', 'Easy', 'A shopkeeper buys a bag for Rs. 800 and sells it for Rs. 920. What is the profit percentage?', ['15%', '12%', '13%', '20%'], 'Profit = 920 − 800 = 120. Profit % = 120 / 800 × 100 = 15%.'],
      ['Averages', 'Easy', 'The average of five numbers is 18. If one number is removed, the average of the remaining four is 16. Which number was removed?', ['26', '24', '20', '18'], 'Total of five = 90. Total of four = 64. Removed number = 90 − 64 = 26.'],
      ['Ratio', 'Easy', 'Rs. 1,800 is divided between A and B in the ratio 4 : 5. How much does B get?', ['Rs. 1,000', 'Rs. 800', 'Rs. 900', 'Rs. 1,200'], 'There are 9 parts of Rs. 200 each. B gets 5 × 200 = Rs. 1,000.'],
      ['Time and work', 'Medium', 'A pipe fills a tank in 6 hours and another fills it in 3 hours. If both are opened together, how long does the tank take to fill?', ['2 hours', '4.5 hours', '3 hours', '1.5 hours'], 'Rate together = 1/6 + 1/3 = 1/2 tank an hour, so 2 hours.'],
      ['Speed and distance', 'Medium', 'A 150 m long train passes a pole in 10 seconds. What is its speed in km/h?', ['54 km/h', '45 km/h', '60 km/h', '15 km/h'], 'Speed = 150 / 10 = 15 m/s. 15 × 18/5 = 54 km/h.'],
      ['Simple interest', 'Medium', 'What is the simple interest on Rs. 5,000 at 8% a year for 3 years?', ['Rs. 1,200', 'Rs. 1,000', 'Rs. 1,298', 'Rs. 400'], 'SI = 5,000 × 8 × 3 / 100 = Rs. 1,200.'],
      ['Compound interest', 'Medium', 'What is the compound interest on Rs. 10,000 at 10% a year for 2 years, compounded yearly?', ['Rs. 2,100', 'Rs. 2,000', 'Rs. 2,200', 'Rs. 1,100'], 'Amount = 10,000 × 1.1 × 1.1 = 12,100. Interest = Rs. 2,100.'],
      ['Probability', 'Medium', 'Two fair dice are rolled. What is the probability that the total is 7?', ['1/6', '1/12', '7/36', '5/36'], 'Six of the 36 outcomes give 7: (1,6), (2,5), (3,4), (4,3), (5,2), (6,1). 6/36 = 1/6.'],
      ['Permutations', 'Hard', 'In how many different ways can the letters of the word LEVEL be arranged?', ['30', '120', '60', '20'], 'There are 5 letters with L twice and E twice: 5! / (2! × 2!) = 120 / 4 = 30.']
    ]
  },
  {
    category: 'Logical Reasoning', title: 'Logical Reasoning: Practice Test', minutes: 20, negative: 0,
    description: 'Number series, coding and decoding, directions, blood relations, syllogisms and arrangements.',
    questions: [
      ['Number series', 'Easy', 'Find the next number: 3, 6, 12, 24, ?', ['48', '36', '30', '42'], 'Each number is twice the one before it: 24 × 2 = 48.'],
      ['Number series', 'Medium', 'Find the next number: 2, 5, 10, 17, 26, ?', ['37', '35', '36', '39'], 'The differences are 3, 5, 7, 9 and then 11: 26 + 11 = 37.'],
      ['Coding and decoding', 'Easy', 'If CAT is written as DBU, how is DOG written in the same code?', ['EPH', 'EPG', 'CNF', 'FQI'], 'Every letter moves one place forward: D→E, O→P, G→H.'],
      ['Directions', 'Easy', 'Meera walks 4 km north, then turns right and walks 3 km. How far is she from her starting point in a straight line?', ['5 km', '7 km', '1 km', '6 km'], 'The two paths form a right angle: √(4² + 3²) = 5 km.'],
      ['Blood relations', 'Medium', 'Pointing to a photograph, Rahul says, "She is the daughter of my grandfather\'s only son." How is the girl related to Rahul?', ['Sister', 'Cousin', 'Mother', 'Niece'], 'His grandfather\'s only son is Rahul\'s father, so the girl is his sister.'],
      ['Syllogisms', 'Medium', 'Statements: All pens are tools. All tools are useful things. Which conclusion must be true?', ['All pens are useful things', 'All useful things are pens', 'No tool is a pen', 'All tools are pens'], 'Pens are inside tools, and tools are inside useful things, so all pens are useful things.'],
      ['Odd one out', 'Easy', 'Which one does not belong with the others?', ['27', '16', '25', '36'], '16, 25 and 36 are perfect squares. 27 is a perfect cube, not a square.'],
      ['Seating', 'Medium', 'Five friends sit in a row. B is exactly in the middle. A is immediately to the left of B, and C is at the right end. D is immediately to the right of B. Where is E?', ['At the left end', 'At the right end', 'Next to C', 'Between A and B'], 'The seats are E, A, B, D, C, so E is at the left end.'],
      ['Calendar', 'Medium', 'If 1 March is a Monday, what day is 31 March in the same year?', ['Wednesday', 'Tuesday', 'Thursday', 'Monday'], '30 days later is 4 weeks and 2 days, so Monday + 2 days = Wednesday.'],
      ['Clocks', 'Hard', 'What is the smaller angle between the hands of a clock at 3:30?', ['75°', '90°', '105°', '60°'], 'The minute hand is at 180°. The hour hand is at 3.5 × 30 = 105°. The difference is 75°.']
    ]
  },
  {
    category: 'Verbal Ability', title: 'Verbal Ability: Practice Test', minutes: 15, negative: 0,
    description: 'Grammar, vocabulary, sentence correction and clear workplace English.',
    questions: [
      ['Grammar', 'Easy', 'Choose the correct sentence.', ['Each of the students has submitted the form.', 'Each of the students have submitted the form.', 'Each of the student has submitted the form.', 'Each of the students are submitted the form.'], '"Each" is singular, so it takes "has". "Of the" is followed by the plural "students".'],
      ['Prepositions', 'Easy', 'Fill in the blank: She has been working here ____ 2022.', ['since', 'for', 'from', 'by'], 'Use "since" with a starting point in time and "for" with a length of time.'],
      ['Synonyms', 'Easy', 'Which word is closest in meaning to "diligent"?', ['Hard-working', 'Careless', 'Intelligent', 'Quiet'], '"Diligent" means showing steady, careful effort.'],
      ['Antonyms', 'Easy', 'Which word is opposite in meaning to "reluctant"?', ['Willing', 'Hesitant', 'Doubtful', 'Slow'], '"Reluctant" means unwilling, so the opposite is "willing".'],
      ['Grammar', 'Medium', 'Choose the correct sentence.', ['If I had known, I would have called you.', 'If I would have known, I would have called you.', 'If I had known, I will have called you.', 'If I know, I would have called you.'], 'An unreal past condition uses "had" + past participle, then "would have" + past participle.'],
      ['Commonly confused words', 'Medium', 'Fill in the blank: The new policy will ____ all final-year students.', ['affect', 'effect', 'affection', 'effective'], '"Affect" is the verb meaning to influence. "Effect" is usually the noun.'],
      ['Active and passive', 'Medium', 'Change to the passive voice: "The team completed the project."', ['The project was completed by the team.', 'The project is completed by the team.', 'The project has completed the team.', 'The project had been completing by the team.'], 'Simple past becomes "was" + past participle.'],
      ['Workplace English', 'Medium', 'Which is the most suitable line for a formal email to a recruiter?', ['I am writing to ask about the status of my application.', 'Hey, any update on my application?', 'Tell me my application status.', 'Reply ASAP about my application!!'], 'It is polite, complete and says clearly what is needed.'],
      ['Idioms', 'Medium', 'What does "to be on the same page" mean?', ['To agree or share the same understanding', 'To read the same book', 'To work in the same office', 'To repeat a mistake'], 'People who are "on the same page" understand a matter in the same way.'],
      ['Sentence correction', 'Hard', 'Which sentence is correct and clear?', ['Walking to the station, I saw the train leave.', 'Walking to the station, the train left.', 'Walking to the station, the train was seen leaving.', 'Walking to the station, it was the train that left.'], 'The person who is walking must be the subject. In the other sentences the train or "it" seems to be walking.']
    ]
  },
  {
    category: 'Python', title: 'Python Fundamentals Test', minutes: 20, negative: 0.25,
    description: 'Data types, collections, functions, loops, exceptions and reading short programs.',
    questions: [
      ['Data types', 'Easy', 'What is the output of print(type(5 / 2))?', ["<class 'float'>", "<class 'int'>", "<class 'str'>", "<class 'double'>"], 'In Python 3 the / operator always gives a float: 2.5.'],
      ['Collections', 'Easy', 'Which of these cannot be changed after it is created?', ['tuple', 'list', 'dict', 'set'], 'A tuple is immutable. Lists, dictionaries and sets can be changed.'],
      ['Slicing', 'Easy', "What does 'placement'[0:5] return?", ["'place'", "'placem'", "'plac'", "'lacem'"], 'A slice includes the start index and stops before the end index, so it takes indexes 0 to 4.'],
      ['Loops', 'Easy', 'How many times does this loop run?  for i in range(2, 10, 2):', ['4', '5', '8', '10'], 'i takes the values 2, 4, 6 and 8. The end value 10 is not included.'],
      ['Dictionaries', 'Medium', "For d = {'a': 1}, what does d.get('b', 0) return?", ['0', 'None', 'A KeyError', "'b'"], 'get() returns the second argument when the key is missing, instead of raising an error.'],
      ['Functions', 'Medium', 'What does a Python function return when it has no return statement?', ['None', '0', 'An empty string', 'It causes an error'], 'A function that ends without return gives back None.'],
      ['List comprehension', 'Medium', 'What is the value of [x * x for x in range(4) if x % 2 == 1]?', ['[1, 9]', '[0, 4]', '[1, 4, 9]', '[1, 3]'], 'The odd values in 0 to 3 are 1 and 3. Their squares are 1 and 9.'],
      ['Exceptions', 'Medium', 'Which block runs whether or not an exception happens?', ['finally', 'else', 'except', 'try-end'], 'finally always runs, so it is used to close files and connections.'],
      ['Mutable defaults', 'Hard', 'A function is written as: def add(x, items=[]): items.append(x); return items. You call add(1) and then add(2). What does the second call return?', ['[1, 2]', '[2]', '[1]', 'An error'], 'The default list is created once and shared between calls, so the second call still has the 1.'],
      ['References', 'Hard', 'a = [1, 2]; b = a; b.append(3). What is a now?', ['[1, 2, 3]', '[1, 2]', '[3]', '[1, 2, [3]]'], 'b = a makes both names point to the same list, so a change through b is seen through a.']
    ]
  },
  {
    category: 'SQL', title: 'SQL and Databases Test', minutes: 20, negative: 0.25,
    description: 'Queries, joins, grouping, keys, normalisation and transactions.',
    questions: [
      ['Filtering', 'Easy', 'Which clause filters rows before they are grouped?', ['WHERE', 'HAVING', 'ORDER BY', 'GROUP BY'], 'WHERE filters rows. HAVING filters the groups made by GROUP BY.'],
      ['Joins', 'Easy', 'Which join returns every row of the left table, even when the right table has no match?', ['LEFT JOIN', 'INNER JOIN', 'CROSS JOIN', 'SELF JOIN'], 'A LEFT JOIN keeps all left rows and fills the missing right columns with NULL.'],
      ['Keys', 'Easy', 'Which statement about a primary key is correct?', ['It is unique and cannot be NULL', 'It can be repeated', 'It can be NULL once', 'A table must have two of them'], 'A primary key identifies each row, so it is unique and never NULL.'],
      ['Aggregates', 'Medium', 'A table has 10 rows and the phone column is NULL in 3 of them. What does COUNT(phone) return?', ['7', '10', '3', 'NULL'], 'COUNT(column) ignores NULL values. COUNT(*) would return 10.'],
      ['NULL', 'Medium', 'Which condition finds rows where email has no value?', ['email IS NULL', 'email = NULL', "email = ''", 'email == NULL'], 'NULL is not equal to anything, so it must be tested with IS NULL.'],
      ['Grouping', 'Medium', 'Which query lists departments that have more than 5 students?', ['SELECT dept FROM students GROUP BY dept HAVING COUNT(*) > 5', 'SELECT dept FROM students WHERE COUNT(*) > 5 GROUP BY dept', 'SELECT dept FROM students HAVING dept > 5', 'SELECT dept FROM students ORDER BY COUNT(*) > 5'], 'A condition on a group total belongs in HAVING, after GROUP BY.'],
      ['Normalisation', 'Medium', 'A table is in second normal form (2NF) when it is in 1NF and:', ['no non-key column depends on only part of the primary key', 'it has no foreign keys', 'every column is unique', 'it has fewer than ten columns'], '2NF removes partial dependency on a key made of several columns.'],
      ['Transactions', 'Medium', 'In ACID, what does the A stand for?', ['Atomicity', 'Accuracy', 'Availability', 'Authorisation'], 'Atomicity means that a transaction happens completely or not at all.'],
      ['Indexes', 'Medium', 'What is the usual cost of adding an index to a table?', ['Inserts and updates become slower', 'All SELECT queries become slower', 'Rows are deleted', 'The table can no longer be joined'], 'The index must be updated whenever the data changes. In return, lookups on that column are faster.'],
      ['Security', 'Hard', 'What is the best protection against SQL injection?', ['Parameterised queries', 'Hiding error messages', 'Longer table names', 'Checking input only in the browser'], 'Parameters keep the data apart from the SQL command, so input can never change the query.']
    ]
  },
  {
    category: 'Web Development', title: 'Web Development Basics Test', minutes: 20, negative: 0.25,
    description: 'HTML, CSS, JavaScript, HTTP and safe web practices.',
    questions: [
      ['HTML', 'Easy', 'Which element should hold the main navigation links of a page?', ['<nav>', '<div class="links">', '<section>', '<menuitem>'], '<nav> tells browsers and screen readers that the links are for navigation.'],
      ['HTML', 'Easy', 'Why does an image need an alt attribute?', ['It describes the image for people who cannot see it', 'It makes the image load faster', 'It sets the image size', 'It links to a larger image'], 'Screen readers read the alt text, and it is shown when the image cannot load.'],
      ['CSS', 'Easy', 'Which CSS property adds space inside an element, between its content and its border?', ['padding', 'margin', 'gap', 'outline'], 'Padding is inside the border. Margin is outside it.'],
      ['CSS', 'Medium', 'In a flex container with the default direction, which property lines items up horizontally?', ['justify-content', 'align-items', 'vertical-align', 'float'], 'justify-content works along the main axis, which is horizontal by default.'],
      ['CSS', 'Medium', 'Which selector has the highest specificity?', ['#header', '.header', 'header', '*'], 'An id selector is stronger than a class, which is stronger than an element.'],
      ['JavaScript', 'Medium', 'What is the result of "5" + 3 in JavaScript?', ['"53"', '8', 'NaN', 'An error'], 'With a string on one side, + joins the values as text.'],
      ['JavaScript', 'Medium', 'Which statement about const is correct?', ['The name cannot be reassigned, but an object it holds can still change', 'The object it holds can never change', 'It can be declared without a value', 'It works only inside functions'], 'const fixes the binding, not the contents of the object.'],
      ['HTTP', 'Easy', 'Which HTTP status code means that the page was not found?', ['404', '200', '301', '500'], '404 is Not Found. 200 is OK, 301 is a permanent move and 500 is a server error.'],
      ['HTTP', 'Medium', 'Which HTTP method is normally used to create a new record through a REST API?', ['POST', 'GET', 'DELETE', 'HEAD'], 'POST sends data to create something. GET should only read.'],
      ['Security', 'Hard', 'A page shows user comments. Which step best prevents cross-site scripting (XSS)?', ['Escape the comment when it is written into the page', 'Store comments in lower case', 'Use a longer session time', 'Hide the page source'], 'Escaping makes the browser show the comment as text, so a script inside it never runs.']
    ]
  }
];

const readPy = 'import sys\ndata = sys.stdin.read().split()\n';
const readJs = "const data = require('fs').readFileSync(0, 'utf8').trim().split(/\\s+/);\n";
/** Starter code reads the input and leaves the solving to the student. */
const starter = (py, js) => ({
  python: `${py}\n# Write your solution here, then print the answer\n`,
  javascript: `${js}\n// Write your solution here, then use console.log to print the answer\n`
});
const listStarter = starter(
  `${readPy}n = int(data[0])\nnums = list(map(int, data[1:1 + n]))\n`,
  `${readJs}const n = Number(data[0]);\nconst nums = data.slice(1, 1 + n).map(Number);\n`
);

/* case: [input, expected output, shown to students as an example?] */
const CHALLENGES = [
  {
    title: 'Count the Vowels', difficulty: 'Easy', marks: 10, tags: 'Strings, Loops',
    desc: 'Given one line of text, count how many vowels it contains. The vowels are a, e, i, o and u, in capital or small letters.',
    input: 'A single line of text.', output: 'One integer: the number of vowels.', limits: '1 <= length <= 10^5',
    starter: starter('import sys\ntext = sys.stdin.readline()\n', "const text = require('fs').readFileSync(0, 'utf8').split('\\n')[0];\n"),
    cases: [['Placement Cell', '4', true], ['RHYTHM', '0', true], ['AEIOU aeiou', '10', false], ['b', '0', false], ['Education is the key', '8', false]]
  },
  {
    title: 'Second Largest Mark', difficulty: 'Easy', marks: 10, tags: 'Arrays, Sorting',
    desc: 'Given the marks of N students, print the second largest different mark. If every student has the same mark, print -1.',
    input: 'First line: N.\nSecond line: N space-separated integers.', output: 'The second largest different mark, or -1.', limits: '1 <= N <= 10^5, 0 <= mark <= 100',
    starter: listStarter,
    cases: [['5\n78 92 85 92 60', '85', true], ['3\n50 50 50', '-1', true], ['1\n40', '-1', false], ['2\n0 1', '0', false], ['6\n10 9 8 7 6 5', '9', false]]
  },
  {
    title: 'FizzBuzz Range', difficulty: 'Easy', marks: 10, tags: 'Basics, Conditions',
    desc: 'For every number from 1 to N, print one line. Print Fizz if the number divides by 3, Buzz if it divides by 5, FizzBuzz if it divides by both, and otherwise the number itself.',
    input: 'One integer N.', output: 'N lines, as described.', limits: '1 <= N <= 1000',
    starter: starter('n = int(input())\n', "const n = Number(require('fs').readFileSync(0, 'utf8').trim());\n"),
    cases: [['5', '1\n2\nFizz\n4\nBuzz', true], ['15', '1\n2\nFizz\n4\nBuzz\nFizz\n7\n8\nFizz\nBuzz\n11\nFizz\n13\n14\nFizzBuzz', true], ['1', '1', false], ['3', '1\n2\nFizz', false]]
  },
  {
    title: 'First Unique Character', difficulty: 'Medium', marks: 20, tags: 'Strings, Hash Map',
    desc: 'Given a word made of small letters, print the first letter that appears exactly once. If there is no such letter, print NONE.',
    input: 'A single word of small letters.', output: 'One letter, or NONE.', limits: '1 <= length <= 10^5',
    starter: starter('word = input().strip()\n', "const word = require('fs').readFileSync(0, 'utf8').trim();\n"),
    cases: [['swiss', 'w', true], ['aabb', 'NONE', true], ['z', 'z', false], ['interview', 'n', false], ['abcabcd', 'd', false]]
  },
  {
    title: 'Group the Anagrams', difficulty: 'Medium', marks: 25, tags: 'Strings, Hash Map, Sorting',
    desc: 'Two words are anagrams when they use exactly the same letters, such as "listen" and "silent". Given N words, print how many groups of anagrams there are. A word with no partner counts as a group of its own.',
    input: 'First line: N.\nSecond line: N space-separated words of small letters.', output: 'One integer: the number of groups.', limits: '1 <= N <= 10^4, 1 <= word length <= 20',
    starter: starter(`${readPy}n = int(data[0])\nwords = data[1:1 + n]\n`, `${readJs}const n = Number(data[0]);\nconst words = data.slice(1, 1 + n);\n`),
    cases: [['6\neat tea tan ate nat bat', '3', true], ['3\nlisten silent enlist', '1', true], ['1\nhello', '1', false], ['4\nab ba abb bab', '2', false], ['3\nrat car dog', '3', false]]
  },
  {
    title: 'Merge Meeting Times', difficulty: 'Medium', marks: 30, tags: 'Intervals, Sorting',
    desc: 'You are given N meetings, each with a start and an end time. Join the meetings that overlap or touch, and print the joined times in order of start time. Meetings 1-3 and 3-5 touch, so they become 1-5.',
    input: 'First line: N.\nNext N lines: start and end, separated by a space.', output: 'One line for each joined meeting: start and end, separated by a space.', limits: '1 <= N <= 10^4, 0 <= start < end <= 10^6',
    starter: starter(`${readPy}n = int(data[0])\nmeetings = [(int(data[1 + 2 * i]), int(data[2 + 2 * i])) for i in range(n)]\n`, `${readJs}const n = Number(data[0]);\nconst meetings = Array.from({ length: n }, (_, i) => [Number(data[1 + 2 * i]), Number(data[2 + 2 * i])]);\n`),
    cases: [['4\n1 3\n2 6\n8 10\n15 18', '1 6\n8 10\n15 18', true], ['2\n1 3\n3 5', '1 5', true], ['1\n4 9', '4 9', false], ['3\n10 20\n1 100\n30 40', '1 100', false], ['3\n7 8\n1 2\n4 5', '1 2\n4 5\n7 8', false]]
  },
  {
    title: 'Longest Substring Without Repeats', difficulty: 'Hard', marks: 40, tags: 'Strings, Sliding Window',
    desc: 'Given a word, find the length of its longest part in which no letter appears twice. The part must be continuous.',
    input: 'A single word of small letters.', output: 'One integer: the length of the longest part.', limits: '1 <= length <= 10^5. A solution that checks every part will be too slow.',
    starter: starter('word = input().strip()\n', "const word = require('fs').readFileSync(0, 'utf8').trim();\n"),
    cases: [['abcabcbb', '3', true], ['bbbbb', '1', true], ['pwwkew', '3', false], ['abba', '2', false], ['abcdefghijklmnopqrstuvwxyz'.repeat(1500), '26', false]]
  },
  {
    title: 'Fewest Coins', difficulty: 'Hard', marks: 40, tags: 'Dynamic Programming',
    desc: 'You have K kinds of coins and as many of each as you need. Print the smallest number of coins that adds up to exactly the amount A, or -1 if it cannot be done. Taking the largest coin first does not always give the right answer.',
    input: 'First line: K and A.\nSecond line: K space-separated coin values.', output: 'The smallest number of coins, or -1.', limits: '1 <= K <= 12, 0 <= A <= 10^4, 1 <= coin <= 10^4',
    starter: starter(`${readPy}k, amount = int(data[0]), int(data[1])\ncoins = list(map(int, data[2:2 + k]))\n`, `${readJs}const k = Number(data[0]), amount = Number(data[1]);\nconst coins = data.slice(2, 2 + k).map(Number);\n`),
    cases: [['3 11\n1 2 5', '3', true], ['1 3\n2', '-1', true], ['3 6\n1 3 4', '2', false], ['2 0\n5 7', '0', false], ['4 9999\n1 5 10 25', '405', false]]
  }
];

const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

function addAssessments(author) {
  const category = db.prepare('SELECT id FROM assessment_categories WHERE name = ?');
  const exists = db.prepare('SELECT 1 FROM assessments WHERE title = ? COLLATE NOCASE');
  const addQ = db.prepare(`
    INSERT INTO questions (category_id, subject, difficulty, question_text, marks, explanation, is_active, created_by, updated_by)
    VALUES (?, ?, ?, ?, 2, ?, 1, ?, ?)`);
  const addOpt = db.prepare('INSERT INTO question_options (question_id, option_text, is_correct, sort_order) VALUES (?, ?, ?, ?)');
  const addA = db.prepare(`
    INSERT INTO assessments (category_id, title, description, instructions, duration_minutes, total_marks, passing_marks,
      negative_marking, randomize_questions, randomize_options, show_answers_after, max_attempts, status, is_available, created_by, updated_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1, 1, 3, 'published', 1, ?, ?)`);
  const link = db.prepare('INSERT INTO assessment_questions (assessment_id, question_id, marks, sort_order) VALUES (?, ?, 2, ?)');
  let added = 0;
  for (const a of ASSESSMENTS) {
    const cat = category.get(a.category);
    if (!cat || exists.get(a.title)) continue;
    const total = a.questions.length * 2;
    const rule = a.negative ? `Each wrong answer loses ${a.negative} marks, and a blank answer loses nothing.` : 'There is no negative marking.';
    const id = addA.run(cat.id, a.title, a.description,
      `There are ${a.questions.length} questions of 2 marks each. ${rule} You can move between questions and mark them for review before you submit. Explanations are shown after you finish.`,
      a.minutes, total, total / 2, a.negative, author, author).lastInsertRowid;
    a.questions.forEach(([subject, difficulty, text, options, why], i) => {
      const qid = addQ.run(cat.id, subject, difficulty, text, why, author, author).lastInsertRowid;
      options.forEach((o, n) => addOpt.run(qid, o, n === 0 ? 1 : 0, n));
      link.run(id, qid, i);
    });
    added += 1;
  }
  return `${added} assessments`;
}

function addChallenges(author) {
  const exists = db.prepare('SELECT 1 FROM coding_questions WHERE slug = ?');
  // Python and JavaScript are the languages the portal can run safely by default.
  const addQ = db.prepare(`
    INSERT INTO coding_questions (title, slug, description, difficulty, marks, time_limit_ms, memory_limit_mb, input_format, output_format,
      constraints_text, sample_input, sample_output, supported_languages, starter_code_json, tags, status, is_active, created_by, updated_by)
    VALUES (?, ?, ?, ?, ?, 2000, 256, ?, ?, ?, ?, ?, '["python","javascript"]', ?, ?, 'published', 1, ?, ?)`);
  const addCase = db.prepare(`
    INSERT INTO coding_test_cases (question_id, input_data, expected_output, is_sample, is_hidden, weight, sort_order)
    VALUES (?, ?, ?, ?, ?, 1, ?)`);
  let added = 0;
  for (const c of CHALLENGES) {
    if (exists.get(slugify(c.title))) continue;
    const id = addQ.run(c.title, slugify(c.title), c.desc, c.difficulty, c.marks, c.input, c.output, c.limits,
      c.cases[0][0], c.cases[0][1], JSON.stringify(c.starter), c.tags, author, author).lastInsertRowid;
    c.cases.forEach(([i, o, sample], n) => addCase.run(id, i, o, sample ? 1 : 0, sample ? 0 : 1, n));
    added += 1;
  }
  return `${added} coding challenges`;
}

const SETS = [
  { action: 'practice_assessments_seeded', add: addAssessments },
  { action: 'practice_challenges_seeded', add: addChallenges }
];

/** Adds each set once. Returns what was added; an empty list when there was nothing to do. */
function ensurePracticeContentSeeded() {
  const seen = db.prepare('SELECT 1 FROM officer_activity_logs WHERE action = ?');
  const due = SETS.filter(s => !seen.get(s.action));
  // The sets need the starter categories. On a brand-new database those come from `npm run seed`.
  if (!due.length || !db.prepare('SELECT 1 FROM assessment_categories LIMIT 1').get()) return [];
  const author = db.prepare("SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1").get()?.id || null;
  return db.transaction(() => due.map(s => {
    const what = s.add(author);
    db.prepare(`INSERT INTO officer_activity_logs (actor_id, actor_role, action, entity_type, entity_id, summary)
                VALUES (NULL, 'system', ?, 'practice_content', NULL, ?)`).run(s.action, `Added a practice set: ${what}`);
    return what;
  }))();
}

if (require.main === module) console.log(ensurePracticeContentSeeded());

module.exports = { ensurePracticeContentSeeded, ASSESSMENTS, CHALLENGES };
