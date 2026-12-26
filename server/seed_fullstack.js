'use strict';
/* ==========================================================================
   MESKC Skill Academy — "Full Stack Web Development – Professional Training"
   (code FULLST01, 60 hours, 8 modules)

   Added once at start by utils/courseSeeder.js; never re-created after staff
   edit, rename or delete it. Practicals run as JavaScript (Node.js). Each
   `solution` is a reference answer for qa/new-courses.test.js and is not stored.
   ========================================================================== */
const { seedCourse } = require('./utils/courseSeeder');

const CODE = 'FULLST01';
const L = (...lines) => lines.join('\n');
const READ_LINES = "const lines = require('fs').readFileSync(0, 'utf8').split('\\n').map(s => s.trim()).filter(Boolean);";

const COURSE = {
  code: CODE,
  title: 'Full Stack Web Development – Professional Training',
  subtitle: 'HTML, CSS, JavaScript, React, Node.js, Express, SQL and MongoDB — from a first web page to a deployed application',
  category: 'Web Development',
  level: 'Beginner to Intermediate',
  hours: 60,
  course_type: 'Professional Skill Development',
  delivery_mode: 'Online',
  target_audience: 'BCA, BSc Computer Science, MCA and other IT students',
  tech: ['html', 'css', 'javascript', 'react', 'nodejs', 'sql', 'mongodb', 'git', 'github', 'cloud'],
  accent: 'violet',
  description: L(
    'A full stack developer can build a complete web application: the pages people see, the server behind them and the database that keeps the data. This 60-hour professional programme teaches the whole path, one layer at a time.',
    '',
    'You start with HTML and responsive CSS, become confident in modern JavaScript, and make pages interactive with the DOM and the Fetch API. You then build user interfaces with React, write REST APIs with Node.js and Express, store data in SQL and MongoDB databases, and finish by adding sign-in, tests and a live deployment.',
    '',
    'Every module combines video lessons, written notes, downloadable PDF study notes, a JavaScript practical checked by the portal, a module quiz and an assignment reviewed by the Academy office. A final full stack project and a final assessment lead to a verifiable certificate of completion.'
  ),
  outcomes: [
    'Explain how browsers, servers and HTTP work together',
    'Build accessible, responsive pages with semantic HTML, Flexbox and CSS Grid',
    'Write modern JavaScript with functions, arrays, objects, promises and async/await',
    'Create interactive pages that load data from an API',
    'Build single-page interfaces with React components, props, state and effects',
    'Design and build REST APIs with Node.js and Express, with validation and error handling',
    'Model and query data with SQL and MongoDB',
    'Add secure sign-in, test the application and deploy it to the internet'
  ],
  prerequisites: 'Basic computer skills. Some programming experience in any language helps but is not required. A laptop or lab computer with a modern browser, VS Code, Git and Node.js (all free). Designed for BCA, BSc Computer Science, MCA and other IT students.'
};

const MODULES = [
  /* ------------------------------------------------------------------ 1 */
  {
    title: 'Web Fundamentals & HTML', hours: 6,
    summary: 'How the web works, the structure of an HTML page, semantic elements, and forms.',
    objectives: [
      'Describe what happens between typing an address and seeing a page',
      'Read HTTP methods and status codes',
      'Structure a page with semantic HTML',
      'Build accessible forms with built-in validation'
    ],
    lessons: [
      {
        title: 'How the web works', type: 'video', minutes: 30, video: 'https://www.youtube.com/watch?v=iYM2zFP3Zn0',
        summary: 'Browsers, servers, DNS and the HTTP request and response.',
        content: L(
          '## From address to page',
          '1. You type `https://meskc.ac.in`. The browser asks **DNS** for the IP address of that name.',
          '2. It opens a connection to the server and, for `https`, agrees on encryption (TLS).',
          '3. It sends an **HTTP request**; the server returns an **HTTP response** containing HTML.',
          '4. The browser reads the HTML, then requests the CSS, JavaScript and images it mentions, and draws the page.',
          '',
          '## HTTP methods',
          '- **GET** reads data, **POST** creates it, **PUT** or **PATCH** updates it, **DELETE** removes it.',
          '',
          '## Status codes',
          '- **2xx** success (200 OK, 201 Created)',
          '- **3xx** redirect (301 moved permanently)',
          '- **4xx** the request was wrong (400 bad request, 401 not signed in, 403 not allowed, 404 not found)',
          '- **5xx** the server failed (500 internal error)',
          '',
          '## Front end, back end, full stack',
          'The **front end** runs in the browser (HTML, CSS, JavaScript, React). The **back end** runs on a server (Node.js, Express) and talks to a **database**. A full stack developer works on all three.'
        )
      },
      {
        title: 'HTML structure and semantic elements', type: 'video', minutes: 60, video: 'https://www.youtube.com/watch?v=UB1O30fR-EE',
        summary: 'Tags, attributes, headings, lists, links, images and meaningful page structure.',
        content: L(
          '## Elements and attributes',
          'HTML describes the **meaning** of content. An element has an opening tag, content and a closing tag; attributes add details, for example `<a href="/courses">Courses</a>`.',
          '',
          '## Semantic elements',
          '- `<header>`, `<nav>`, `<main>`, `<section>`, `<article>` and `<footer>` tell browsers, search engines and screen readers what each part is.',
          '- Use one `<h1>` per page, and do not skip heading levels.',
          '- Use a `<button>` for an action and an `<a>` for going to another page.',
          '',
          '## Images',
          'Always write `alt` text that says what the image shows. Use `alt=""` for a purely decorative image.',
          '',
          '## Check your work',
          'Open the page in the browser, press F12 and inspect it. The W3C validator (validator.w3.org) finds mistakes such as unclosed tags.'
        ),
        code: L(
          '<!DOCTYPE html>', '<html lang="en">', '<head>', '  <meta charset="utf-8">',
          '  <meta name="viewport" content="width=device-width, initial-scale=1">', '  <title>My portfolio</title>', '</head>', '<body>',
          '  <header><h1>Asha K</h1></header>', '  <main>', '    <section>', '      <h2>Projects</h2>',
          '      <ul><li><a href="/library">Library app</a></li></ul>', '    </section>', '  </main>', '</body>', '</html>'
        ),
        codeLanguage: 'html'
      },
      {
        title: 'Forms and accessibility', type: 'reading', minutes: 35,
        summary: 'Collect input with labels, the right input types and built-in validation.',
        content: L(
          '## A good form',
          '- Every input has a `<label>` whose `for` matches the input `id`. Clicking the label focuses the input, and screen readers announce it.',
          '- Every input that is sent has a `name`; that is the key the server receives.',
          '- Choose the right `type`: `email`, `tel`, `date`, `number`, `password`. Phones then show the right keyboard.',
          '',
          '## Built-in validation',
          '`required`, `minlength`, `maxlength`, `min`, `max` and `pattern` stop simple mistakes without JavaScript.',
          '',
          '## Never trust the browser alone',
          'Anyone can bypass browser validation. The server must check every value again. You will do this in Module 6.',
          '',
          '## Accessibility checklist',
          '- The whole page works with only the keyboard (Tab, Enter, Space).',
          '- Text has enough contrast with its background (at least 4.5:1 for normal text).',
          '- Errors are written in words, not shown by colour alone.'
        ),
        code: L(
          '<form action="/register" method="post">', '  <label for="name">Full name</label>', '  <input id="name" name="name" required minlength="3">', '',
          '  <label for="email">Email</label>', '  <input id="email" name="email" type="email" required>', '', '  <button type="submit">Register</button>', '</form>'
        ),
        codeLanguage: 'html'
      },
      {
        title: 'Practical: status code reader', type: 'practical', minutes: 25,
        summary: 'Classify HTTP responses the way a developer reads the Network tab.',
        content: L(
          '## Activity',
          'Write your first JavaScript program: read status codes and say what each one means.',
          '',
          'New to JavaScript? Useful pieces: `Number("404")` turns text into a number, `if (...) {...} else {...}` makes a decision, and `console.log(...)` prints a line. The starter code already reads the input.'
        ),
        activity: {
          check: 'auto', language: 'javascript',
          instructions: L(
            'Each input line is one HTTP status code.',
            'Print "<code>: <meaning>", where the meaning is "success" for 200-299, "redirect" for 300-399, "client error" for 400-499 and "server error" for 500-599.',
            'For anything else print "<code>: unknown".'
          ),
          starter: L(READ_LINES, '', 'for (const line of lines) {', '  const code = Number(line);', '  // decide the meaning, then print it', '}', ''),
          stdin: '200\n301\n404\n500\n201\n99\n',
          expected: '200: success\n301: redirect\n404: client error\n500: server error\n201: success\n99: unknown',
          solution: L(READ_LINES,
            'for (const line of lines) {', '  const c = Number(line);', "  let m = 'unknown';",
            "  if (c >= 200 && c < 300) m = 'success';", "  else if (c >= 300 && c < 400) m = 'redirect';",
            "  else if (c >= 400 && c < 500) m = 'client error';", "  else if (c >= 500 && c < 600) m = 'server error';",
            '  console.log(`${line}: ${m}`);', '}')
        }
      }
    ],
    quiz: {
      title: 'Module 1 quiz: the web and HTML',
      questions: [
        ['What does DNS do?', ['Translates a domain name into an IP address', 'Encrypts the pages sent between server and browser', 'Stores cookies', 'Compiles HTML'], 0, 'The browser needs the IP address before it can connect.'],
        ['Which HTTP method is normally used to create a new record?', ['GET', 'DELETE', 'POST', 'HEAD'], 2, 'POST sends data to create something.'],
        ['What does status 404 mean?', ['The server crashed', 'The resource was not found', 'The request succeeded', 'You must sign in to see the resource'], 1, '4xx codes describe a problem with the request.'],
        ['Which element holds the main content of a page?', ['<div>', '<section>', '<head>', '<main>'], 3, 'A page has one visible <main>.'],
        ['How is a label connected to its input?', ['The label comes first', 'The label "for" matches the input "id"', 'The label and the input share the same class', 'The input is bold'], 1, 'This also helps screen readers.'],
        ['Why must the server validate a form again?', ['Browser validation is slower', 'HTML cannot validate', 'Browser checks can be bypassed', 'It is only needed for passwords'], 2, 'Anyone can send a request without using your page.']
      ]
    },
    assignment: {
      title: 'Assignment 1: Three-page portfolio in HTML', type: 'text_link', due_days: 7,
      instructions: L(
        'Build a portfolio with three linked pages: Home, Projects and Contact. Use HTML only; styling comes in the next module.',
        'Use semantic elements, one h1 per page, at least one image with useful alt text, and a contact form with labels and built-in validation.',
        'Check every page with the W3C validator. Push the pages to a GitHub repository and submit the link, with a note on what the validator found and how you fixed it.'
      )
    }
  },

  /* ------------------------------------------------------------------ 2 */
  {
    title: 'CSS & Responsive Design', hours: 7,
    summary: 'Selectors, the box model, Flexbox, Grid and layouts that work on every screen.',
    objectives: [
      'Style pages with selectors and predict which rule wins',
      'Explain the box model and use consistent spacing',
      'Lay out pages with Flexbox and CSS Grid',
      'Make a design responsive, starting from mobile'
    ],
    lessons: [
      {
        title: 'CSS fundamentals and the box model', type: 'video', minutes: 75, video: 'https://www.youtube.com/watch?v=yfoY53QXEnI',
        summary: 'Selectors, the cascade, specificity, units and the box model.',
        content: L(
          '## Selectors',
          '- `p` (element), `.card` (class), `#menu` (id), `nav a` (descendant), `a:hover` (state).',
          '',
          '## Which rule wins?',
          'When two rules set the same property, the more **specific** one wins: id beats class, and class beats element. If they are equal, the later rule wins. Prefer classes and avoid `!important`.',
          '',
          '## The box model',
          'Every element is a box: **content**, **padding** (inside the border), **border** and **margin** (outside). With `box-sizing: border-box`, `width` includes padding and border, which makes layouts predictable.',
          '',
          '## Units',
          '- `rem` is relative to the root font size: good for text and spacing.',
          '- `%`, `vw` and `fr` follow the available space.',
          '- `px` is fixed: good for borders.',
          '',
          '## Custom properties',
          'Keep colours in one place: `:root { --brand: #5b3fd6; }`, then use `var(--brand)`.'
        ),
        code: L('* { box-sizing: border-box; }', ':root { --brand: #5b3fd6; }', '', '.card {', '  padding: 1rem;', '  border: 1px solid #ddd;', '  border-radius: 8px;', '}', '', '.card a:hover { color: var(--brand); }'),
        codeLanguage: 'css'
      },
      {
        title: 'Flexbox', type: 'video', minutes: 30, video: 'https://www.youtube.com/watch?v=fYq5PXgSsbE',
        summary: 'Arrange items in one row or column and control the space between them.',
        content: L(
          '## One direction at a time',
          '`display: flex` puts children along the **main axis** (a row by default). The **cross axis** is at a right angle to it.',
          '',
          '## The properties you use most',
          '- `justify-content`: spacing along the main axis (`center`, `space-between`).',
          '- `align-items`: position on the cross axis (`center`, `stretch`).',
          '- `gap`: space between items.',
          '- `flex-wrap: wrap`: move items to a new line when they do not fit.',
          '- `flex: 1` on a child: take the remaining space.',
          '',
          '## Typical uses',
          'Navigation bars, a row of buttons, centring one element, a card with its button at the bottom.'
        ),
        code: L('.navbar {', '  display: flex;', '  justify-content: space-between;', '  align-items: center;', '  gap: 1rem;', '  flex-wrap: wrap;', '}'),
        codeLanguage: 'css'
      },
      {
        title: 'CSS Grid and responsive layouts', type: 'video', minutes: 45, video: 'https://www.youtube.com/watch?v=jV8B24rSN5o',
        summary: 'Two-dimensional layouts and media queries, designed for mobile first.',
        content: L(
          '## Grid',
          'Grid controls rows **and** columns. `grid-template-columns: 1fr 1fr 1fr` makes three equal columns.',
          '',
          '`repeat(auto-fit, minmax(240px, 1fr))` makes a card grid that changes its number of columns by itself.',
          '',
          '## Mobile first',
          'Write the small-screen styles first, then add rules for larger screens with `@media (min-width: 768px) { ... }`.',
          '',
          '## Do not forget',
          '- The viewport `<meta>` tag from Module 1; without it phones shrink the desktop page.',
          '- `img { max-width: 100%; height: auto; }` so images never overflow.',
          '- Test in the device toolbar of the browser developer tools and on a real phone.',
          '',
          '## Flexbox or Grid?',
          'Use Flexbox for one row or column of items and Grid for a whole page or a card gallery. They work well together.'
        ),
        code: L('.cards {', '  display: grid;', '  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));', '  gap: 1.25rem;', '}', '', '.page { display: grid; }', '', '@media (min-width: 768px) {', '  .page { grid-template-columns: 240px 1fr; }', '}'),
        codeLanguage: 'css'
      },
      {
        title: 'Practical: specificity calculator', type: 'practical', minutes: 30,
        summary: 'Work out which selector wins, the way the browser does.',
        content: L('## Activity', 'Browsers score every selector by counting ids, classes and elements. Write a small calculator for simple selectors.', '', 'Useful pieces: `text.split(/\\s+/)` splits on spaces, and `(text.match(/#/g) || []).length` counts the # characters.'),
        activity: {
          check: 'auto', language: 'javascript',
          instructions: L(
            'Each input line is a selector made of parts separated by spaces, such as "nav .menu a". A part is an optional element name followed by any number of .class and #id pieces, for example "li.active" or "#top".',
            'Print "<selector> = <ids>,<classes>,<elements>", for example "nav .menu a = 0,1,2".',
            'After all lines print "Winner: <selector>" for the most specific one. Compare ids first, then classes, then elements; if two are equal, the later line wins.'
          ),
          starter: L(READ_LINES, '', 'for (const selector of lines) {', '  let ids = 0, classes = 0, elements = 0;', '  for (const part of selector.split(/\\s+/)) {', '    // count # and . in the part; it has an element if it starts with a letter', '  }', '}', ''),
          stdin: 'p\nnav .menu a\n#top a\nli.active.big\n#top p\n',
          expected: 'p = 0,0,1\nnav .menu a = 0,1,2\n#top a = 1,0,1\nli.active.big = 0,2,1\n#top p = 1,0,1\nWinner: #top p',
          solution: L(READ_LINES,
            'let best = null;', 'for (const sel of lines) {', '  const s = [0, 0, 0];', '  for (const part of sel.split(/\\s+/)) {',
            '    s[0] += (part.match(/#/g) || []).length;', '    s[1] += (part.match(/\\./g) || []).length;', '    if (/^[a-z]/i.test(part)) s[2]++;', '  }',
            "  console.log(`${sel} = ${s.join(',')}`);", '  const diff = best ? (s[0] - best.s[0] || s[1] - best.s[1] || s[2] - best.s[2]) : 0;', '  if (diff >= 0) best = { sel, s };', '}',
            'console.log(`Winner: ${best.sel}`);')
        }
      }
    ],
    quiz: {
      title: 'Module 2 quiz: CSS and layout',
      questions: [
        ['Which selector is the most specific?', ['.menu', 'nav a', '#menu', 'a:hover'], 2, 'An id beats any number of classes and elements.'],
        ['Which part of the box model is outside the border?', ['Margin', 'Padding', 'Content', 'Outline width'], 0, 'Padding is inside the border and margin is outside.'],
        ['With box-sizing: border-box, what does width include?', ['Content only', 'Content, padding, border and margin', 'Margin only', 'Content, padding and border'], 3, 'Margin is never part of the width.'],
        ['Which property spaces flex items along the main axis?', ['align-items', 'justify-content', 'flex-wrap', 'line-height'], 1, 'align-items works on the cross axis.'],
        ['What does repeat(auto-fit, minmax(240px, 1fr)) give you?', ['Exactly 240 columns, each one fraction wide', 'One fixed column', 'As many columns of at least 240px as fit', 'Rows of equal height'], 2, 'The number of columns follows the available width.'],
        ['What does "mobile first" mean in CSS?', ['Write small-screen styles first and add min-width media queries', 'Hide the desktop site', 'Build a phone app first and turn it into a website afterwards', 'Use only px units'], 0, 'Larger screens then add to the simple base.']
      ]
    },
    assignment: {
      title: 'Assignment 2: Make the portfolio responsive', type: 'text_link', due_days: 14,
      instructions: L(
        'Style the portfolio from Assignment 1. Use one shared stylesheet with your colours as custom properties.',
        'Use Flexbox for the navigation and Grid for the project cards. The site must look right at 360px, 768px and 1280px wide, with no sideways scrolling.',
        'Publish it with GitHub Pages. Submit the live link, and describe in the text box one layout problem you met and how you solved it.'
      )
    }
  },

  /* ------------------------------------------------------------------ 3 */
  {
    title: 'JavaScript Fundamentals', hours: 9,
    summary: 'Variables, types, functions, arrays, objects and modern ES6+ syntax, plus Git for your code.',
    objectives: [
      'Use variables, types, conditions and loops correctly',
      'Write functions and arrow functions',
      'Transform data with map, filter and reduce',
      'Track a project with Git and GitHub'
    ],
    lessons: [
      {
        title: 'JavaScript basics', type: 'video', minutes: 90, video: 'https://www.youtube.com/watch?v=hdI2bqOjy3c',
        summary: 'Variables, types, operators, conditions, loops and functions.',
        content: L(
          '## Variables',
          'Use `const` by default and `let` when the value must change. Avoid `var`: it ignores block scope.',
          '',
          '## Types',
          '`string`, `number`, `boolean`, `null`, `undefined`, `bigint`, `symbol` and `object` (arrays are objects too).',
          '',
          '## Equality',
          'Use `===`, which compares value and type. `==` converts types first, so `0 == ""` is true and `0 === ""` is false.',
          '',
          '## Truthy and falsy',
          'These are falsy: `false`, `0`, `""`, `null`, `undefined` and `NaN`. Everything else is truthy, including `[]` and `"0"`.',
          '',
          '## Functions',
          'A function takes parameters and returns a value. Arrow functions are shorter: `const add = (a, b) => a + b;`',
          '',
          '## Template literals',
          'Text between backticks can contain values, for example `Hello, ${name}`.'
        ),
        code: L("const marks = [78, 91, 45];", 'let total = 0;', 'for (const m of marks) total += m;', '', "const grade = (m) => (m >= 80 ? 'A' : m >= 50 ? 'B' : 'C');", 'console.log(`Average: ${(total / marks.length).toFixed(1)}`);', 'console.log(marks.map(grade)); // [ \'B\', \'A\', \'C\' ]'),
        codeLanguage: 'javascript'
      },
      {
        title: 'Arrays, objects and modern syntax', type: 'reading', minutes: 50,
        summary: 'map, filter, reduce, destructuring, spread and optional chaining.',
        content: L(
          '## Objects',
          'An object groups related values: `{ name: "Asha", cgpa: 8.4 }`. Read with `student.name` or `student["name"]`.',
          '',
          '## Array methods you will use daily',
          '- `map` makes a new array by changing each item.',
          '- `filter` keeps the items that pass a test.',
          '- `reduce` combines all items into one value.',
          '- `find`, `some`, `every`, `includes` answer questions about an array.',
          '- `sort` changes the array itself; copy it first with `[...list].sort(...)`. For numbers, always pass a compare function: `(a, b) => a - b`.',
          '',
          '## Destructuring and spread',
          '`const { name, cgpa } = student;` takes values out. `{ ...student, cgpa: 9 }` copies an object and changes one value. React relies on this pattern.',
          '',
          '## Safe access',
          '`user?.address?.city` gives `undefined` instead of an error. `value ?? "none"` supplies a default only for `null` and `undefined`.',
          '',
          '## Modules',
          'Split code into files with `export` and `import`.'
        ),
        code: L("const students = [", "  { name: 'Asha', cgpa: 8.4 },", "  { name: 'Ravi', cgpa: 6.9 },", "  { name: 'Meera', cgpa: 9.1 }", '];', '', 'const shortlisted = students', '  .filter(s => s.cgpa >= 7)', '  .sort((a, b) => b.cgpa - a.cgpa)', '  .map(s => s.name);', "console.log(shortlisted); // [ 'Meera', 'Asha' ]"),
        codeLanguage: 'javascript'
      },
      {
        title: 'Git and GitHub for developers', type: 'video', minutes: 60, video: 'https://www.youtube.com/watch?v=RGOj5yH7evk',
        summary: 'Save versions of your work, use branches and share code.',
        content: L(
          '## The daily cycle',
          '`git status`, `git add .`, `git commit -m "Add contact form"`, `git push`.',
          '',
          '## Branches',
          'Create a branch for each feature with `git switch -c feature/login`. When it is ready, push it and open a **pull request** so that others can review it before it joins `main`.',
          '',
          '## .gitignore',
          'Never commit `node_modules/` or `.env`. The first can be installed again; the second holds passwords and keys. A secret pushed to GitHub must be replaced, because it stays in the history.',
          '',
          '## Your portfolio',
          'Recruiters read GitHub profiles. Write a README for each project: what it does, a screenshot, and how to run it.'
        ),
        code: L('git init', 'printf "node_modules/\\n.env\\n" > .gitignore', 'git add .', 'git commit -m "Start project"', 'git switch -c feature/navbar'),
        codeLanguage: 'bash'
      },
      {
        title: 'Practical: placement shortlist', type: 'practical', minutes: 40,
        summary: 'Filter, sort and summarise student data with array methods.',
        content: L('## Activity', 'A company wants students from any department with a CGPA of 7 or more. Build the shortlist with `map`, `filter`, `sort` and `reduce`.'),
        activity: {
          check: 'auto', language: 'javascript',
          instructions: L(
            'Each input line is "name,department,cgpa", for example "Asha,BCA,8.4".',
            'Keep the students whose CGPA is 7 or more. Print them from the highest CGPA to the lowest as "<position>. <name> (<department>) <cgpa with one decimal>".',
            'Then print "Shortlisted: <kept> of <all>" and "Average CGPA: <average of the shortlisted, two decimals>".'
          ),
          starter: L(READ_LINES, '', 'const students = lines.map(line => {', "  const [name, department, cgpa] = line.split(',');", '  return { name, department, cgpa: Number(cgpa) };', '});', '', '// filter, sort, then print', ''),
          stdin: 'Asha,BCA,8.4\nRavi,BSc CS,6.9\nMeera,MCA,9.1\nJohn,BCA,7\nFathima,BSc CS,8.8\n',
          expected: '1. Meera (MCA) 9.1\n2. Fathima (BSc CS) 8.8\n3. Asha (BCA) 8.4\n4. John (BCA) 7.0\nShortlisted: 4 of 5\nAverage CGPA: 8.32',
          solution: L(READ_LINES,
            'const students = lines.map(line => {', "  const [name, department, cgpa] = line.split(',');", '  return { name, department, cgpa: Number(cgpa) };', '});',
            'const kept = students.filter(s => s.cgpa >= 7).sort((a, b) => b.cgpa - a.cgpa);',
            'kept.forEach((s, i) => console.log(`${i + 1}. ${s.name} (${s.department}) ${s.cgpa.toFixed(1)}`));',
            'console.log(`Shortlisted: ${kept.length} of ${students.length}`);',
            'const avg = kept.reduce((t, s) => t + s.cgpa, 0) / kept.length;', 'console.log(`Average CGPA: ${avg.toFixed(2)}`);')
        }
      }
    ],
    quiz: {
      title: 'Module 3 quiz: JavaScript fundamentals',
      questions: [
        ['Which keyword should you use for a value that never gets reassigned?', ['var', 'let', 'const', 'static'], 2, 'const prevents reassignment.'],
        ['What is the result of 0 === "" ?', ['true', 'false', 'undefined', 'An error'], 1, '=== compares type as well as value.'],
        ['Which array method keeps only the items that pass a test?', ['filter', 'map', 'reduce', 'push'], 0, 'filter returns a new, shorter array.'],
        ['What does [10, 9, 1].sort() return?', ['[1, 9, 10]', '[10, 9, 1]', 'An error', '[1, 10, 9]'], 3, 'Without a compare function, items are sorted as text.'],
        ['What does { ...student, cgpa: 9 } do?', ['Changes cgpa to 9 in student itself', 'Makes a copy with cgpa set to 9', 'Deletes cgpa', 'Merges two arrays'], 1, 'The spread copies the other properties.'],
        ['Which files should be listed in .gitignore?', ['README.md and index.html', 'package.json', 'node_modules/ and .env', 'All .js files'], 2, 'Dependencies can be reinstalled, and .env holds secrets.']
      ]
    },
    assignment: {
      title: 'Assignment 3: Marks analyser', type: 'text_link', due_days: 21,
      instructions: L(
        'Write a JavaScript program (run it with Node.js) that holds an array of at least ten students, each with a name, a department and marks in three subjects.',
        'Print each student with a total and a grade, the topper of each department, the class average per subject, and everyone who failed a subject. Use map, filter and reduce, with at least four small functions.',
        'Push it to GitHub with a README and at least five meaningful commits. Submit the link and paste a sample run.'
      )
    }
  },

  /* ------------------------------------------------------------------ 4 */
  {
    title: 'Interactive Pages: DOM, Events & APIs', hours: 7,
    summary: 'Change the page with JavaScript, respond to users, and load data with fetch and async/await.',
    objectives: [
      'Select, create and update elements with the DOM',
      'Handle events, including event delegation',
      'Explain callbacks, promises and async/await',
      'Load and show API data, with loading and error states'
    ],
    lessons: [
      {
        title: 'The DOM and events', type: 'video', minutes: 45, video: 'https://www.youtube.com/watch?v=0ik6X4DJKCc',
        summary: 'Find elements, change them and react to clicks and typing.',
        content: L(
          '## The DOM',
          'The browser turns HTML into a tree of objects, the **Document Object Model**. JavaScript reads and changes that tree, and the page updates.',
          '',
          '## Select and change',
          '- `document.querySelector(".card")` returns the first match; `querySelectorAll` returns all.',
          '- `el.textContent = "Saved"` changes text; `el.classList.toggle("open")` changes classes.',
          '- `document.createElement("li")` followed by `list.append(item)` adds an element.',
          '',
          '## Events',
          '`button.addEventListener("click", handler)`. In a form, listen for `submit` and call `event.preventDefault()` to stop the page reloading.',
          '',
          '## Event delegation',
          'Put one listener on the parent and check `event.target.closest("button")`. It also works for items added later.',
          '',
          '## Safety',
          'Show user text with `textContent`, never with `innerHTML`. Otherwise somebody can type a `<script>` or an `onerror` attribute and run code in other people\'s browsers (an XSS attack).'
        ),
        code: L("const form = document.querySelector('#todo-form');", "const list = document.querySelector('#todos');", '', "form.addEventListener('submit', (event) => {", '  event.preventDefault();', "  const item = document.createElement('li');", '  item.textContent = form.elements.task.value;', '  list.append(item);', '  form.reset();', '});'),
        codeLanguage: 'javascript'
      },
      {
        title: 'Asynchronous JavaScript', type: 'video', minutes: 30, video: 'https://www.youtube.com/watch?v=PoRJizFvM7s',
        summary: 'Callbacks, promises and async/await.',
        content: L(
          '## Why asynchronous?',
          'JavaScript runs your code on one thread. If it waited for the network, the page would freeze. Instead it starts the work, continues, and handles the result later.',
          '',
          '## Promises',
          'A promise is **pending**, then **fulfilled** or **rejected**. Use `.then()` for the result and `.catch()` for the error.',
          '',
          '## async/await',
          '`await` pauses only the current `async` function until the promise settles. Wrap it in `try { } catch { }` to handle errors.',
          '',
          '## Do independent work together',
          '`await Promise.all([getStudents(), getDrives()])` runs both at the same time and is faster than waiting for one after the other.',
          '',
          '## Order of execution',
          'Ordinary code runs first, then promise callbacks, then timers such as `setTimeout(fn, 0)`.'
        ),
        code: L('const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));', '', 'async function run() {', "  console.log('Saving...');", '  await wait(500);', "  console.log('Saved');", '}', '', 'run();', "console.log('This line prints before Saved');"),
        codeLanguage: 'javascript'
      },
      {
        title: 'Working with APIs using fetch', type: 'video', minutes: 25, video: 'https://www.youtube.com/watch?v=cuEtnrL9-H0',
        summary: 'Request JSON, send JSON, and handle every outcome.',
        content: L(
          '## JSON',
          'APIs usually exchange **JSON** text. `JSON.stringify(object)` makes it; `JSON.parse(text)` reads it.',
          '',
          '## fetch',
          '`fetch(url)` returns a promise of a response. It rejects only for network failures: a 404 or 500 still counts as a response, so check `response.ok` yourself.',
          '',
          '## Sending data',
          'Pass `method`, a `Content-Type: application/json` header and a `body` made with `JSON.stringify`.',
          '',
          '## Every screen has four states',
          'Design all of them: **loading**, **data**, **empty** and **error**. Beginners often build only the second.',
          '',
          '## CORS',
          'A browser blocks a page from reading a response from another site unless that server allows it. The fix belongs on the server, not in the page.'
        ),
        code: L('async function loadDrives() {', "  const response = await fetch('/api/drives');", '  if (!response.ok) throw new Error(`Request failed: ${response.status}`);', '  return response.json();', '}', '', 'try {', '  const drives = await loadDrives();', "  status.textContent = drives.length ? '' : 'No drives yet.';", '} catch (error) {', "  status.textContent = 'Could not load drives. Please try again.';", '}'),
        codeLanguage: 'javascript'
      },
      {
        title: 'Practical: to-do state manager', type: 'practical', minutes: 35,
        summary: 'Write the logic behind a to-do app, separate from the page.',
        content: L('## Activity', 'Good front ends keep the data (state) apart from the drawing. Write the state logic of a to-do app; in the assignment you will connect it to a real page.'),
        activity: {
          check: 'auto', language: 'javascript',
          instructions: L(
            'Each input line is a command: "add <text>", "done <number>" or "remove <number>". Tasks are numbered 1, 2, 3... as they are added, and a number is never used again.',
            'If "done" or "remove" names a task that does not exist, print "No task <number>".',
            'After all commands, print each remaining task as "[x] <number> <text>" when done or "[ ] <number> <text>" when not, in number order. Then print "<n> left", counting the tasks not done.'
          ),
          starter: L(READ_LINES, '', 'let tasks = [];', 'let nextId = 1;', '', 'for (const line of lines) {', "  const [command, ...rest] = line.split(' ');", "  const value = rest.join(' ');", '  // handle add, done and remove', '}', ''),
          stdin: 'add Learn fetch\nadd Build a form\nadd Push to GitHub\ndone 1\nremove 2\ndone 7\nadd Write README\n',
          expected: 'No task 7\n[x] 1 Learn fetch\n[ ] 3 Push to GitHub\n[ ] 4 Write README\n2 left',
          solution: L(READ_LINES,
            'let tasks = [];', 'let nextId = 1;', 'for (const line of lines) {', "  const [command, ...rest] = line.split(' ');", "  const value = rest.join(' ');",
            "  if (command === 'add') { tasks.push({ id: nextId++, text: value, done: false }); continue; }", '  const id = Number(value);',
            '  if (!tasks.some(t => t.id === id)) { console.log(`No task ${id}`); continue; }',
            "  if (command === 'done') tasks = tasks.map(t => (t.id === id ? { ...t, done: true } : t));", "  if (command === 'remove') tasks = tasks.filter(t => t.id !== id);", '}',
            "for (const t of tasks) console.log(`[${t.done ? 'x' : ' '}] ${t.id} ${t.text}`);", 'console.log(`${tasks.filter(t => !t.done).length} left`);')
        }
      }
    ],
    quiz: {
      title: 'Module 4 quiz: DOM and APIs',
      questions: [
        ['Which property safely shows text typed by a user?', ['innerHTML', 'outerHTML', 'textContent', 'document.write'], 2, 'textContent never treats the text as HTML.'],
        ['What does event.preventDefault() do in a submit handler?', ['Stops the browser reloading the page', 'Clears the form', 'Sends the data twice', 'Disables the button after the first click'], 0, 'Your JavaScript then handles the data.'],
        ['fetch receives a 404 response. What happens to the promise?', ['It is rejected with the status code as the error', 'It never settles', 'It retries', 'It is fulfilled with response.ok set to false'], 3, 'fetch rejects only for network failures.'],
        ['What does await do?', ['Freezes the whole page until the server has answered', 'Pauses the async function until the promise settles', 'Starts a new thread', 'Repeats a request'], 1, 'Other code keeps running.'],
        ['How do you run two independent requests at the same time?', ['await one, then the other', 'Use a for loop', 'Promise.all', 'JSON.parse'], 2, 'Both start before either is awaited.'],
        ['What is event delegation?', ['One listener on a parent handles events from its children', 'Each child element gets its own copy of the same listener', 'Removing listeners', 'A type of promise'], 0, 'It works for children added later too.']
      ]
    },
    assignment: {
      title: 'Assignment 4: To-do or search app with a public API', type: 'text_link', due_days: 28,
      instructions: L(
        'Build one interactive page without a framework: either a to-do app that keeps its tasks in localStorage, or a search page that uses a free public API.',
        'It must handle form submission, use event delegation and textContent, and show clear loading, empty and error states where they apply.',
        'Publish it with GitHub Pages. Submit the link to the repository and give the live address in the text box, with a short explanation of how your code is organised.'
      )
    }
  },

  /* ------------------------------------------------------------------ 5 */
  {
    title: 'Front-End Development with React', hours: 9,
    summary: 'Components, props, state, effects, lists and forms in React.',
    objectives: [
      'Create a React project with Vite and explain JSX',
      'Split a page into components and pass props',
      'Manage state and update it without mutating it',
      'Load data in an effect and decide where state belongs'
    ],
    lessons: [
      {
        title: 'React components, JSX and props', type: 'video', minutes: 90, video: 'https://www.youtube.com/watch?v=SqcY0GlETPk',
        summary: 'Why React exists and how to build a page from components.',
        content: L(
          '## Why React?',
          'With plain DOM code you describe every **step** of an update. With React you describe **what the page should look like** for the current data, and React updates the DOM for you.',
          '',
          '## Start a project',
          '`npm create vite@latest my-app -- --template react`, then `npm install` and `npm run dev`.',
          '',
          '## Components and JSX',
          'A component is a function that returns JSX. Its name starts with a capital letter. JSX looks like HTML, with a few differences: `className` instead of `class`, `{ }` for JavaScript values, and every tag must be closed.',
          '',
          '## Props',
          'Props pass data from parent to child: `<DriveCard company="TCS" role="Developer" />`. A child must never change its props.',
          '',
          '## Lists',
          'Render lists with `map` and give each item a stable `key`, such as its database id. Do not use the array index when items can be reordered or removed.'
        ),
        code: L('function DriveCard({ company, role, open }) {', '  return (', '    <article className="card">', '      <h3>{company}</h3>', '      <p>{role}</p>', '      {open ? <button>Apply</button> : <p>Closed</p>}', '    </article>', '  );', '}', '', 'export default function App({ drives }) {', '  return drives.map(d => <DriveCard key={d.id} {...d} />);', '}'),
        codeLanguage: 'javascript'
      },
      {
        title: 'State with useState', type: 'video', minutes: 40, video: 'https://www.youtube.com/watch?v=O6P86uwfdR0',
        summary: 'Remember values between renders and update them correctly.',
        content: L(
          '## State',
          '`const [count, setCount] = useState(0);` keeps a value between renders. Calling `setCount` asks React to draw the component again.',
          '',
          '## Two important rules',
          '- **Never change state directly.** `items.push(x)` does not redraw. Use `setItems([...items, x])`.',
          '- When the new value depends on the old one, pass a function: `setCount(c => c + 1)`.',
          '',
          '## Controlled inputs',
          'Keep the input value in state: `<input value={name} onChange={e => setName(e.target.value)} />`.',
          '',
          '## Lifting state up',
          'When two components need the same data, keep it in their closest shared parent. Pass the value down as a prop, and pass a function down to change it.',
          '',
          '## Do not store what you can calculate',
          'If `total` can be worked out from `items`, calculate it while rendering instead of keeping it in state.'
        ),
        code: L("import { useState } from 'react';", '', 'export default function TodoApp() {', '  const [items, setItems] = useState([]);', "  const [text, setText] = useState('');", '', '  function add(event) {', '    event.preventDefault();', '    setItems(list => [...list, { id: crypto.randomUUID(), text }]);', "    setText('');", '  }', '', '  return (', '    <form onSubmit={add}>', '      <input value={text} onChange={e => setText(e.target.value)} />', '      <button>Add</button>', '      <ul>{items.map(i => <li key={i.id}>{i.text}</li>)}</ul>', '    </form>', '  );', '}'),
        codeLanguage: 'javascript'
      },
      {
        title: 'Effects and loading data', type: 'video', minutes: 40, video: 'https://www.youtube.com/watch?v=0ZJgIjIuY7U',
        summary: 'Use useEffect to connect a component to something outside React.',
        content: L(
          '## useEffect',
          'An effect runs after React has updated the page. Use it for things outside React: network requests, timers, subscriptions.',
          '',
          '## The dependency array',
          '- `useEffect(fn, [])` runs after the first render.',
          '- `useEffect(fn, [id])` runs again when `id` changes.',
          '- With no array it runs after **every** render, which often causes an endless loop of requests.',
          '',
          '## Clean up',
          'Return a function to stop timers or ignore an old request. In development, Strict Mode runs effects twice to help you find missing clean-up.',
          '',
          '## Rules of hooks',
          'Call hooks only at the top level of a component, never inside a condition or a loop.',
          '',
          '## Pages',
          'For several pages in one application, use a router such as React Router. Larger projects often use a framework built on React, for example Next.js.'
        ),
        code: L('function Drives() {', '  const [drives, setDrives] = useState(null);', "  const [error, setError] = useState('');", '', '  useEffect(() => {', '    let ignore = false;', "    fetch('/api/drives')", "      .then(r => (r.ok ? r.json() : Promise.reject(new Error('Request failed'))))", '      .then(data => { if (!ignore) setDrives(data); })', '      .catch(e => { if (!ignore) setError(e.message); });', '    return () => { ignore = true; };', '  }, []);', '', '  if (error) return <p role="alert">{error}</p>;', '  if (!drives) return <p>Loading...</p>;', '  return <ul>{drives.map(d => <li key={d.id}>{d.title}</li>)}</ul>;', '}'),
        codeLanguage: 'javascript'
      },
      {
        title: 'Practical: cart reducer', type: 'practical', minutes: 35,
        summary: 'Update state without changing the old one, the way React expects.',
        content: L('## Activity', 'React applications often keep their update logic in a **reducer**: a function that takes the current state and an action and returns the **new** state. Write one for a shopping cart.', '', 'The starter code freezes the state. If you try to change it directly, your change is lost, so always return a new array.'),
        activity: {
          check: 'auto', language: 'javascript',
          instructions: L(
            'Each input line is "add <item> <price>", "remove <item>" or "clear".',
            '"add" puts the item in the cart with quantity 1, or raises its quantity by 1 if it is already there. "remove" lowers the quantity by 1 and takes the item out at 0; ignore it if the item is not in the cart. "clear" empties the cart.',
            'After each command print the cart as "<item>x<quantity>" separated by ", ", or "empty". At the end print "Total: <sum of price x quantity>".'
          ),
          starter: L(READ_LINES, '', 'function cartReducer(cart, action) {', '  switch (action.type) {', '    // return a NEW array for add, remove and clear', '    default: return cart;', '  }', '}', '', 'let cart = Object.freeze([]);', 'for (const line of lines) {', "  const [type, name, price] = line.split(' ');", '  cart = Object.freeze(cartReducer(cart, { type, name, price: Number(price) }));', '  // print the cart', '}', '// print the total', ''),
          stdin: 'add pen 10\nadd book 120\nadd pen 10\nremove book\nremove bag\nadd bag 650\nremove pen\n',
          expected: 'penx1\npenx1, bookx1\npenx2, bookx1\npenx2\npenx2\npenx2, bagx1\npenx1, bagx1\nTotal: 660',
          solution: L(READ_LINES,
            'function cartReducer(cart, a) {', '  switch (a.type) {', "    case 'add':", '      return cart.some(i => i.name === a.name)', '        ? cart.map(i => (i.name === a.name ? { ...i, qty: i.qty + 1 } : i))', '        : [...cart, { name: a.name, price: a.price, qty: 1 }];',
            "    case 'remove':", '      return cart.map(i => (i.name === a.name ? { ...i, qty: i.qty - 1 } : i)).filter(i => i.qty > 0);', "    case 'clear':", '      return [];', '    default: return cart;', '  }', '}',
            'let cart = Object.freeze([]);', 'for (const line of lines) {', "  const [type, name, price] = line.split(' ');", '  cart = Object.freeze(cartReducer(cart, { type, name, price: Number(price) }));',
            "  console.log(cart.length ? cart.map(i => `${i.name}x${i.qty}`).join(', ') : 'empty');", '}', 'console.log(`Total: ${cart.reduce((t, i) => t + i.price * i.qty, 0)}`);')
        }
      }
    ],
    quiz: {
      title: 'Module 5 quiz: React',
      questions: [
        ['What is a React component?', ['A CSS class', 'A function that returns JSX', 'A database table', 'An HTML file loaded on demand'], 1, 'Components are functions that describe part of the page.'],
        ['Why does items.push(x) not update the page?', ['push returns a copy that has to be saved first', 'Arrays cannot be state', 'React needs a new array through the setter', 'The key is missing'], 2, 'Use setItems([...items, x]).'],
        ['Which value makes the best key in a list?', ['The item\'s database id', 'Math.random()', 'The array index', 'The current time'], 0, 'A key must be stable and unique.'],
        ['When does useEffect(fn, [id]) run?', ['Only once, ever', 'Before every render', 'Only on click', 'After the first render and whenever id changes'], 3, 'The array lists the values the effect depends on.'],
        ['How does a child component get data from its parent?', ['Global variables', 'Through props', 'Through CSS', 'By editing the DOM'], 1, 'Props flow from parent to child.'],
        ['Two sibling components need the same value. Where should it live?', ['In both of them, kept equal by effects', 'In the URL of an image', 'In their closest shared parent', 'In a CSS variable'], 2, 'This is called lifting state up.']
      ]
    },
    assignment: {
      title: 'Assignment 5: React application', type: 'text_link', due_days: 36,
      instructions: L(
        'Build a React application with Vite, for example an expense tracker, a book list or a placement drive browser.',
        'It must have at least five components, one form with controlled inputs, a list with add, edit and delete, a filter or search, and data loaded in an effect with loading and error states.',
        'Submit the repository link. In the text box draw your component tree as an indented list and say which component owns which state, and why.'
      )
    }
  },

  /* ------------------------------------------------------------------ 6 */
  {
    title: 'Back-End Development: Node.js & Express', hours: 8,
    summary: 'Node.js, npm, Express routing and middleware, REST design, validation and error handling.',
    objectives: [
      'Explain what Node.js is and manage packages with npm',
      'Create routes and middleware with Express',
      'Design a REST API with correct methods and status codes',
      'Validate input and handle errors in one place'
    ],
    lessons: [
      {
        title: 'Node.js and npm', type: 'video', minutes: 60, video: 'https://www.youtube.com/watch?v=TlB_eWDSMt4',
        summary: 'JavaScript outside the browser, modules and packages.',
        content: L(
          '## What is Node.js?',
          'Node.js runs JavaScript on a server, using the V8 engine from Chrome. It has no `document` or `window`; instead it can read files, open network ports and talk to databases.',
          '',
          '## Non-blocking input and output',
          'Node handles many connections on one thread, because it does not wait for files or the network. Long calculations do block it, so keep them short or move them elsewhere.',
          '',
          '## npm',
          '- `npm init -y` creates `package.json`.',
          '- `npm install express` adds a dependency; `npm install -D nodemon` adds one needed only during development.',
          '- `package-lock.json` records exact versions: commit it. `npm ci` installs exactly those.',
          '',
          '## Modules',
          'Older code uses `require` and `module.exports` (CommonJS). Newer code uses `import` and `export` (ES modules, with `"type": "module"` in package.json).',
          '',
          '## Settings',
          'Read ports, database addresses and secrets from environment variables, `process.env.PORT`, and never write them in the code.'
        ),
        code: L('mkdir placement-api && cd placement-api', 'npm init -y', 'npm install express', 'node --watch server.js'),
        codeLanguage: 'bash'
      },
      {
        title: 'Express: routes and middleware', type: 'video', minutes: 45, video: 'https://www.youtube.com/watch?v=SccSCuHhOw0',
        summary: 'Answer requests and share common steps with middleware.',
        content: L(
          '## A route',
          '`app.get("/api/drives/:id", handler)` answers GET requests. `req.params.id` comes from the path, `req.query` from the part after `?`, and `req.body` from the JSON body.',
          '',
          '## Middleware',
          'Middleware runs between the request and the route: `(req, res, next) => { ... next(); }`. It is used for parsing JSON, signing in, logging and security headers. **Order matters**: `express.json()` must come before the routes that read `req.body`.',
          '',
          '## Routers',
          'Group related routes in one file with `express.Router()` and attach them with `app.use("/api/drives", drivesRouter)`.',
          '',
          '## One error handler',
          'A middleware with **four** parameters handles errors. Put it last. Log the details on the server, and send the user a short message without internal information.'
        ),
        code: L("const express = require('express');", 'const app = express();', 'app.use(express.json());', '', "const drives = [{ id: 1, company: 'Infosys' }];", '', "app.get('/api/drives', (req, res) => res.json(drives));", '', "app.get('/api/drives/:id', (req, res) => {", '  const drive = drives.find(d => d.id === Number(req.params.id));', "  if (!drive) return res.status(404).json({ error: 'Drive not found.' });", '  res.json(drive);', '});', '', 'app.use((err, req, res, next) => {', '  console.error(err);', "  res.status(500).json({ error: 'Something went wrong.' });", '});', '', 'app.listen(process.env.PORT || 3000);'),
        codeLanguage: 'javascript'
      },
      {
        title: 'Designing a REST API', type: 'video', minutes: 30, video: 'https://www.youtube.com/watch?v=-MTSQjw5DrM',
        summary: 'Resources, methods, status codes, validation and paging.',
        content: L(
          '## Resources are nouns',
          '- `GET /api/students` list, `POST /api/students` create',
          '- `GET /api/students/7` read, `PATCH /api/students/7` update, `DELETE /api/students/7` delete',
          '- Not `/api/getStudents` or `/api/deleteStudent?id=7`',
          '',
          '## Status codes to return',
          '- **201** after creating, **204** when there is nothing to return',
          '- **400** for invalid input, with a message the user can act on',
          '- **401** not signed in, **403** signed in but not allowed',
          '- **404** no such item, **409** a conflict such as a duplicate email',
          '',
          '## Validate everything',
          'Check the type, length and range of each field, and take only the fields you expect. If you save the whole `req.body`, a user could send `"role": "admin"`.',
          '',
          '## Large lists',
          'Return pages, for example `?page=2&limit=20`, with an upper limit.',
          '',
          '## Try your API',
          'Use Postman, the REST Client extension for VS Code, or `curl`.'
        ),
        code: L('curl http://localhost:3000/api/students', '', 'curl -X POST http://localhost:3000/api/students \\', '  -H "Content-Type: application/json" \\', "  -d '{\"name\":\"Asha\",\"cgpa\":8.4}'"),
        codeLanguage: 'bash'
      },
      {
        title: 'Practical: mini REST API', type: 'practical', minutes: 45,
        summary: 'Write the logic of a CRUD API and return the right status codes.',
        content: L('## Activity', 'Simulate a small students API. You will write the same decisions as in an Express route: match the method and path, validate, change the data and choose the status code.'),
        activity: {
          check: 'auto', language: 'javascript',
          instructions: L(
            'Each input line is "<METHOD> <path> [JSON body]". Students have an id (1, 2, 3...), a name and a cgpa. Start with no students.',
            'POST /students: when the name is not empty text and cgpa is a number from 0 to 10, create the student and print "201 " followed by the student as JSON; otherwise print "400 Invalid student".',
            'GET /students: print "200 " and the list as JSON. GET /students/<id>: print "200 " and the student as JSON, or "404 Not found". DELETE /students/<id>: remove it and print "204", or "404 Not found".',
            'Print "405 Method not allowed" for any other method. JSON has no spaces and the keys in the order id, name, cgpa, which is what JSON.stringify gives.'
          ),
          starter: L(READ_LINES, '', 'let students = [];', 'let nextId = 1;', '', 'function handle(method, path, body) {', "  const id = Number(path.split('/')[2]); // NaN when there is no id", '  // return the text to print', '}', '', 'for (const line of lines) {', "  const [method, path, ...rest] = line.split(' ');", "  const body = rest.length ? JSON.parse(rest.join(' ')) : null;", '  console.log(handle(method, path, body));', '}', ''),
          stdin: 'POST /students {"name":"Asha K","cgpa":8.4}\nPOST /students {"name":"","cgpa":7}\nPOST /students {"name":"Ravi","cgpa":"9"}\nPOST /students {"name":"Meera","cgpa":9.1,"role":"admin"}\nGET /students/2\nDELETE /students/1\nGET /students/1\nGET /students\nPUT /students/2 {"name":"M"}\n',
          expected: '201 {"id":1,"name":"Asha K","cgpa":8.4}\n400 Invalid student\n400 Invalid student\n201 {"id":2,"name":"Meera","cgpa":9.1}\n200 {"id":2,"name":"Meera","cgpa":9.1}\n204\n404 Not found\n200 [{"id":2,"name":"Meera","cgpa":9.1}]\n405 Method not allowed',
          solution: L(READ_LINES,
            'let students = [];', 'let nextId = 1;', 'function handle(method, path, body) {', "  const id = Number(path.split('/')[2]);",
            "  if (method === 'POST') {", "    const ok = body && typeof body.name === 'string' && body.name.trim() && typeof body.cgpa === 'number' && body.cgpa >= 0 && body.cgpa <= 10;", "    if (!ok) return '400 Invalid student';",
            '    const s = { id: nextId++, name: body.name, cgpa: body.cgpa };', '    students.push(s);', '    return `201 ${JSON.stringify(s)}`;', '  }',
            "  if (method === 'GET' && Number.isNaN(id)) return `200 ${JSON.stringify(students)}`;", '  const found = students.find(s => s.id === id);',
            "  if (method === 'GET') return found ? `200 ${JSON.stringify(found)}` : '404 Not found';",
            "  if (method === 'DELETE') {", "    if (!found) return '404 Not found';", '    students = students.filter(s => s.id !== id);', "    return '204';", '  }', "  return '405 Method not allowed';", '}',
            'for (const line of lines) {', "  const [method, path, ...rest] = line.split(' ');", "  console.log(handle(method, path, rest.length ? JSON.parse(rest.join(' ')) : null));", '}')
        }
      }
    ],
    quiz: {
      title: 'Module 6 quiz: Node.js, Express and REST',
      questions: [
        ['What is Node.js?', ['A framework for building pages in the browser', 'A database', 'A browser', 'A runtime that runs JavaScript outside the browser'], 3, 'It uses the V8 engine.'],
        ['Why must express.json() come before your routes?', ['It starts the server, and routes need an open port', 'Middleware runs in order, and routes need req.body', 'It creates the database', 'It is only a convention'], 1, 'Otherwise req.body is undefined.'],
        ['Which is the best REST route for deleting student 7?', ['DELETE /api/students/7', 'GET /api/deleteStudent?id=7', 'POST /api/students/remove', 'GET /api/students/7/delete'], 0, 'The path names the resource and the method says what to do.'],
        ['Which status code fits a successful creation?', ['200', '204', '201', '302'], 2, '201 Created.'],
        ['How does Express recognise an error handler?', ['Its name is error', 'It has four parameters', 'It is async', 'It comes first'], 1, 'The signature is (err, req, res, next).'],
        ['A signed-in student opens an admin route. Which status is right?', ['404', '400', '403', '500'], 2, '401 means not signed in; 403 means not allowed.']
      ]
    },
    assignment: {
      title: 'Assignment 6: REST API with Express', type: 'text_link', due_days: 44,
      instructions: L(
        'Build an Express API for one resource (books, events or students) with list, read, create, update and delete routes. Keep the data in memory for now.',
        'Use a router file, validate every field, return the correct status codes, support ?page and ?limit, and add one error handler. Read the port from an environment variable.',
        'Submit the repository link. In the text box list every route with an example request and the response, including two error cases.'
      )
    }
  },

  /* ------------------------------------------------------------------ 7 */
  {
    title: 'Databases: SQL & MongoDB', hours: 6,
    summary: 'Relational design, SQL queries and joins, document databases, and using a database safely from Node.js.',
    objectives: [
      'Design related tables with primary and foreign keys',
      'Query with SELECT, JOIN and GROUP BY',
      'Store and find documents in MongoDB',
      'Prevent SQL injection with parameterised queries'
    ],
    lessons: [
      {
        title: 'Relational databases and SQL', type: 'video', minutes: 90, video: 'https://www.youtube.com/watch?v=7S_tz1z_5bA',
        summary: 'Tables, keys, queries, joins and grouping.',
        content: L(
          '## Tables and keys',
          'A table has columns and rows. A **primary key** identifies one row. A **foreign key** points to a row in another table and keeps the relationship valid.',
          '',
          '## Normalise',
          'Store each fact once. If a department name is written in 500 student rows, renaming it means 500 changes. Keep departments in their own table and store `department_id`.',
          '',
          '## The queries you need most',
          '- `SELECT ... FROM ... WHERE ... ORDER BY ... LIMIT ...`',
          '- `INSERT INTO`, `UPDATE ... WHERE`, `DELETE ... WHERE`. Without `WHERE`, every row is changed.',
          '- `INNER JOIN` returns rows that match in both tables; `LEFT JOIN` keeps every row of the left table.',
          '- `GROUP BY` with `COUNT`, `SUM` or `AVG` summarises; `HAVING` filters the groups.',
          '',
          '## Indexes and transactions',
          'An **index** makes searching on a column fast. A **transaction** makes several changes succeed or fail together.'
        ),
        code: L('CREATE TABLE departments (', '  id INTEGER PRIMARY KEY,', '  name TEXT NOT NULL UNIQUE', ');', '', 'CREATE TABLE students (', '  id INTEGER PRIMARY KEY,', '  name TEXT NOT NULL,', '  cgpa REAL CHECK (cgpa BETWEEN 0 AND 10),', '  department_id INTEGER NOT NULL REFERENCES departments(id)', ');', '', 'SELECT d.name, COUNT(s.id) AS students, ROUND(AVG(s.cgpa), 2) AS average', 'FROM departments d', 'LEFT JOIN students s ON s.department_id = d.id', 'GROUP BY d.id', 'ORDER BY students DESC;'),
        codeLanguage: 'sql'
      },
      {
        title: 'MongoDB and document databases', type: 'video', minutes: 40, video: 'https://www.youtube.com/watch?v=ofme2o29ngU',
        summary: 'Collections, documents, queries, and when to choose MongoDB.',
        content: L(
          '## Documents',
          'MongoDB stores JSON-like **documents** in **collections**. A document can contain arrays and other documents, so related data can be kept together.',
          '',
          '## Basic operations',
          '- `insertOne`, `find`, `updateOne` with `$set`, `deleteOne`',
          '- Query operators: `{ cgpa: { $gte: 7 } }`, `$in`, `$and`, `$or`',
          '',
          '## Embed or reference?',
          'Embed data that is read together and stays small, such as an address. Use a reference (store the id) for data that grows without limit or is shared, such as applications for a drive.',
          '',
          '## SQL or MongoDB?',
          'Choose SQL when the data has clear relationships and must be strictly consistent, for example marks, payments and enrolments. Choose documents when the shape varies or changes often. Many companies use both.',
          '',
          '## Mongoose',
          'Mongoose adds schemas and validation to MongoDB in Node.js.'
        ),
        code: L("await db.collection('students').insertOne({", "  name: 'Asha', cgpa: 8.4, skills: ['React', 'SQL'],", "  address: { city: 'Mannarkkad' }", '});', '', "const matches = await db.collection('students')", "  .find({ cgpa: { $gte: 7 }, skills: 'React' })", '  .sort({ cgpa: -1 })', '  .toArray();'),
        codeLanguage: 'javascript'
      },
      {
        title: 'Using a database safely from Node.js', type: 'reading', minutes: 35,
        summary: 'Parameterised queries, connection pools, migrations and backups.',
        content: L(
          '## SQL injection',
          'If you build a query by joining text, a visitor can type SQL into your form. With the input `\' OR 1=1 --` a login check could match every user.',
          '',
          '## The solution: parameters',
          'Write a placeholder (`?` or `$1`) and pass the value separately. The database then treats it as data, never as a command. Do this for **every** value, not only for passwords.',
          '',
          '## Connection pools',
          'Opening a connection is slow. A pool keeps several open and shares them between requests.',
          '',
          '## Migrations',
          'Keep each change to the table structure in a numbered script in Git, so every computer and server has the same structure.',
          '',
          '## ORMs',
          'Tools such as Prisma and Sequelize write SQL for you. They save time, but you still need SQL to understand slow queries.',
          '',
          '## Backups',
          'Back up automatically, and practise restoring. A backup you have never restored is only a hope.'
        ),
        code: L('// Unsafe: the input becomes part of the SQL', "// db.query(`SELECT * FROM users WHERE email = '${email}'`);", '', '// Safe: the value is sent separately (node-postgres)', "const { rows } = await pool.query('SELECT id, name FROM users WHERE email = $1', [email]);"),
        codeLanguage: 'javascript'
      },
      {
        title: 'Practical: join and group by hand', type: 'practical', minutes: 35,
        summary: 'Do what the database does for LEFT JOIN and GROUP BY.',
        content: L('## Activity', 'To understand a query, do its work once yourself. Your program must give the same result as:', '', '```', 'SELECT c.name, COUNT(e.id) AS learners, AVG(e.marks) AS average', 'FROM courses c LEFT JOIN enrolments e ON e.course_id = c.id', 'GROUP BY c.id ORDER BY learners DESC, c.name;', '```'),
        activity: {
          check: 'auto', language: 'javascript',
          instructions: L(
            'Input lines are either "course <id> <name>" or "enrol <course id> <marks>". Course names have one word.',
            'For every course print "<name>: <learners> learners, average <average with one decimal>". For a course with no enrolments print "<name>: 0 learners".',
            'Order by the number of learners, highest first, then by name. Ignore enrolments for a course that does not exist.'
          ),
          starter: L(READ_LINES, '', 'const courses = [];', 'const enrolments = [];', 'for (const line of lines) {', "  const [kind, a, b] = line.split(' ');", "  if (kind === 'course') courses.push({ id: a, name: b });", '  else enrolments.push({ courseId: a, marks: Number(b) });', '}', '', '// join, group, sort and print', ''),
          stdin: 'course 1 Python\ncourse 2 DevOps\ncourse 3 React\ncourse 4 Java\nenrol 1 80\nenrol 3 91\nenrol 1 65\nenrol 3 70\nenrol 2 88\nenrol 9 50\nenrol 1 74\n',
          expected: 'Python: 3 learners, average 73.0\nReact: 2 learners, average 80.5\nDevOps: 1 learners, average 88.0\nJava: 0 learners',
          solution: L(READ_LINES,
            'const courses = [];', 'const enrolments = [];', 'for (const line of lines) {', "  const [kind, a, b] = line.split(' ');", "  if (kind === 'course') courses.push({ id: a, name: b });", '  else enrolments.push({ courseId: a, marks: Number(b) });', '}',
            'const rows = courses.map(c => ({ name: c.name, marks: enrolments.filter(e => e.courseId === c.id).map(e => e.marks) }));',
            'rows.sort((x, y) => y.marks.length - x.marks.length || x.name.localeCompare(y.name));',
            'for (const r of rows) {', '  const n = r.marks.length;', "  console.log(`${r.name}: ${n} learners` + (n ? `, average ${(r.marks.reduce((t, m) => t + m, 0) / n).toFixed(1)}` : ''));", '}')
        }
      }
    ],
    quiz: {
      title: 'Module 7 quiz: databases',
      questions: [
        ['What does a foreign key do?', ['Encrypts a column', 'Links a row to a row in another table', 'Sorts the table', 'Gives each row of its own table a unique number'], 1, 'It keeps relationships valid.'],
        ['Which join keeps every row of the left table?', ['INNER JOIN', 'CROSS JOIN', 'LEFT JOIN', 'SELF JOIN'], 2, 'Missing matches appear as NULL.'],
        ['What happens with DELETE FROM students and no WHERE?', ['Nothing', 'Only the first row is deleted', 'An error', 'Every row is deleted'], 3, 'Always check the WHERE part first.'],
        ['How do you prevent SQL injection?', ['Use parameterised queries', 'Hide the form', 'Use longer table names', 'Use GET instead of POST'], 0, 'The value can never become part of the command.'],
        ['Which filter finds MongoDB documents with cgpa of 7 or more?', ['{ cgpa: { $eq: ">= 7" } }', '{ cgpa: { $gte: 7 } }', 'WHERE cgpa >= 7', '{ $cgpa: 7 }'], 1, '$gte means greater than or equal.'],
        ['Which clause filters groups after GROUP BY?', ['WHERE', 'ORDER BY', 'HAVING', 'LIMIT'], 2, 'WHERE filters rows before grouping.']
      ]
    },
    assignment: {
      title: 'Assignment 7: Add a database to your API', type: 'text_link', due_days: 50,
      instructions: L(
        'Replace the in-memory data of your Assignment 6 API with a real database: SQLite, PostgreSQL, MySQL or MongoDB.',
        'Use at least two related tables or collections, parameterised queries everywhere, a script that creates the structure and adds sample data, and one route that returns a summary (a count or an average per group).',
        'Submit the repository link. In the text box describe your tables or collections and their relationship, and paste the summary query with its result.'
      )
    }
  },

  /* ------------------------------------------------------------------ 8 */
  {
    title: 'Authentication, Testing, Deployment & Final Project', hours: 8,
    summary: 'Secure sign-in, automated tests, putting the application online, and the final project.',
    objectives: [
      'Store passwords safely and explain sessions and JSON Web Tokens',
      'Check permissions on the server for every request',
      'Write automated tests for important logic',
      'Deploy a full stack application and complete the final project'
    ],
    lessons: [
      {
        title: 'Passwords, sessions and tokens', type: 'video', minutes: 45, video: 'https://www.youtube.com/watch?v=Ud5xKCYQTjM',
        summary: 'Sign users in without putting their passwords at risk.',
        content: L(
          '## Never store a password',
          'Store a **hash** made by a slow algorithm designed for passwords, such as bcrypt or Argon2. It adds a random **salt**, so two equal passwords get different hashes. To check a sign-in, hash the typed password and compare.',
          '',
          '## Staying signed in',
          '- **Session**: the server remembers the user and the browser holds a random id in a cookie. It is easy to end.',
          '- **JWT**: the server gives the browser a signed token. The server only checks the signature, but a token is hard to cancel before it expires, so keep its life short. The content of a JWT can be read by anyone, so never put secrets in it.',
          '',
          '## Cookie settings',
          'Use `HttpOnly` (JavaScript cannot read it), `Secure` (only over HTTPS) and `SameSite` (helps against CSRF).',
          '',
          '## Authentication is not authorisation',
          'Authentication asks **who are you?** Authorisation asks **may you do this?** On every request, check that the record belongs to the user. Hiding a button protects nothing.'
        ),
        code: L("const bcrypt = require('bcryptjs');", '', '// registration', 'const hash = await bcrypt.hash(password, 12);', '', '// sign-in: the same message for a wrong email and a wrong password', 'const ok = user && await bcrypt.compare(password, user.password_hash);', "if (!ok) return res.status(401).json({ error: 'Wrong email or password.' });"),
        codeLanguage: 'javascript'
      },
      {
        title: 'Testing your application', type: 'video', minutes: 35, video: 'https://www.youtube.com/watch?v=FgnxcUQ5vho',
        summary: 'Unit, integration and end-to-end tests.',
        content: L(
          '## Why write tests?',
          'Tests let you change code without fear. They also show recruiters that you work professionally.',
          '',
          '## Three levels',
          '- **Unit**: one function, very fast. Write many of these.',
          '- **Integration**: several parts together, such as an API route with a test database.',
          '- **End to end**: a real browser goes through the application (Playwright, Cypress). Write a few, for the most important paths.',
          '',
          '## Arrange, act, assert',
          'Prepare the data, call the code, then check the result. Give each test a name that says what should happen.',
          '',
          '## What to test',
          'Test normal cases, limits (0, empty, the maximum) and errors. When you fix a bug, first write a test that fails because of it.',
          '',
          '## Tools',
          'Jest and Vitest are popular. Node.js also has a built-in runner: `node --test`.'
        ),
        code: L("const test = require('node:test');", "const assert = require('node:assert/strict');", "const { isEligible } = require('./eligibility');", '', "test('a student with exactly the minimum CGPA is eligible', () => {", '  assert.equal(isEligible({ cgpa: 7 }, { minCgpa: 7 }), true);', '});', '', "test('a student below the minimum is not eligible', () => {", '  assert.equal(isEligible({ cgpa: 6.9 }, { minCgpa: 7 }), false);', '});'),
        codeLanguage: 'javascript'
      },
      {
        title: 'Deploying a full stack application', type: 'video', minutes: 40, video: 'https://www.youtube.com/watch?v=v-gNinaxZkA',
        summary: 'Put the front end, the API and the database on the internet.',
        content: L(
          '## What goes where?',
          '- **Front end**: `npm run build` makes static files. Host them on a static host, or let Express serve them.',
          '- **API**: a host that runs Node.js. Connect it to GitHub so that each push deploys.',
          '- **Database**: a managed service, or a disk that survives restarts.',
          'Free plans and their limits change often, so read the current terms of the host before you choose.',
          '',
          '## Checklist before going live',
          '1. Secrets are environment variables on the host and are not in Git.',
          '2. The server listens on `process.env.PORT`.',
          '3. HTTPS is on, and CORS allows only your own front end.',
          '4. Security headers (`helmet`) and a rate limit on sign-in are active.',
          '5. Errors are logged, and users see a friendly message.',
          '6. The database is backed up.',
          '',
          '## CI/CD',
          'A GitHub Actions workflow can run your tests on every push and deploy only when they pass. The DevOps course of the Academy covers this in depth.'
        ),
        code: L('name: test', 'on: [push, pull_request]', 'jobs:', '  test:', '    runs-on: ubuntu-latest', '    steps:', '      - uses: actions/checkout@v4', '      - uses: actions/setup-node@v4', '        with: { node-version: 22 }', '      - run: npm ci', '      - run: npm test'),
        codeLanguage: 'yaml'
      },
      {
        title: 'Practical: permission checks', type: 'practical', minutes: 35,
        summary: 'Decide who may do what, and return 401, 403, 404 or 200.',
        content: L('## Activity', 'Broken access control is the most common serious weakness in web applications. Write the check that every protected route needs.'),
        activity: {
          check: 'auto', language: 'javascript',
          instructions: L(
            'Lines beginning with "post" define a blog post: "post <id> <owner>". The other lines are requests: "<user> <role> <action> <post id>", where the action is read, edit or delete. A visitor who is not signed in appears as "- -".',
            'Anyone may read. To edit or delete you must be signed in. Only the owner may edit. The owner or a user with the role admin may delete.',
            'For each request print the status, checking in this order: 401 when sign-in is needed and missing, 404 when the post does not exist, 403 when it is not allowed, and otherwise 200.'
          ),
          starter: L(READ_LINES, '', 'const owners = {}; // post id -> owner', '', 'function check(user, role, action, postId) {', '  // return 401, 404, 403 or 200', '}', '', 'for (const line of lines) {', "  const parts = line.split(' ');", "  if (parts[0] === 'post') owners[parts[1]] = parts[2];", '  else console.log(check(...parts));', '}', ''),
          stdin: 'post 1 asha\npost 2 ravi\n- - read 1\n- - edit 1\nasha student edit 1\nasha student edit 2\nmeera admin edit 2\nmeera admin delete 2\nravi student delete 9\n- - delete 9\n- - read 9\n',
          expected: '200\n401\n200\n403\n403\n200\n404\n401\n404',
          solution: L(READ_LINES,
            'const owners = {};', 'function check(user, role, action, postId) {', "  if (action !== 'read' && user === '-') return 401;", '  if (!owners[postId]) return 404;', "  if (action === 'read') return 200;", '  if (owners[postId] === user) return 200;', "  return action === 'delete' && role === 'admin' ? 200 : 403;", '}',
            'for (const line of lines) {', "  const parts = line.split(' ');", "  if (parts[0] === 'post') owners[parts[1]] = parts[2];", '  else console.log(check(...parts));', '}')
        }
      },
      {
        title: 'Final project and final assessment', type: 'reading', minutes: 20,
        summary: 'Plan the project, and see how your certificate is issued.',
        content: L(
          '## Your final project',
          'You will build and deploy one complete application. The brief and the requirements are on the course page under **Final practical project**; it opens once every module and quiz is complete.',
          '',
          '## Suggested plan',
          '1. Write down the users, the main tasks and the tables. Sketch the screens on paper.',
          '2. Build the database and the API first, and test the routes.',
          '3. Build the React screens, one feature at a time.',
          '4. Add sign-in and permission checks.',
          '5. Write tests, deploy, then write the README.',
          '',
          '## The final examination',
          'Twenty questions drawn at random from all eight modules, 45 minutes, a 70% pass mark and two attempts.',
          '',
          '## Your certificate',
          'The certificate of completion (60 hours) is issued **automatically**, but only when the portal confirms that every lesson is complete, all quizzes are passed, all assignments and the final project are approved, and the final examination is passed. It has a unique ID and a QR code that anyone can use to verify it.'
        )
      }
    ],
    quiz: {
      title: 'Module 8 quiz: security, testing and deployment',
      questions: [
        ['How should passwords be stored?', ['In plain text', 'As a salted bcrypt or Argon2 hash', 'Encrypted with a key kept in the code', 'As an MD5 hash'], 1, 'Password hashes must be slow and salted.'],
        ['Which cookie setting stops JavaScript from reading it?', ['Secure', 'SameSite', 'HttpOnly', 'Path'], 2, 'It protects the session if a script is injected.'],
        ['What is authorisation?', ['Checking what a user may do', 'Checking who a user is at sign-in', 'Hashing a password', 'Encrypting traffic'], 0, 'Authentication comes first, then authorisation.'],
        ['Which tests should you have the most of?', ['End-to-end tests', 'Manual tests', 'Load tests', 'Unit tests'], 3, 'They are fast and point directly to the problem.'],
        ['Where do secrets belong when an application is deployed?', ['In a private file in the Git repository', 'In the host\'s environment variables', 'In the React code', 'In the README'], 1, 'Anything in the front end can be read by every visitor.'],
        ['Is it safe to put a secret inside a JWT?', ['Yes, the signature encrypts everything in the token', 'Yes, if it is short', 'No, anyone holding the token can read its content', 'Only over HTTP'], 2, 'A normal JWT is signed, not encrypted.']
      ]
    },
    assignment: {
      title: 'Assignment 8: Sign-in, tests and deployment', type: 'text_link', due_days: 56,
      instructions: L(
        'Add registration and sign-in to your API, with hashed passwords and at least one route that only the owner of a record may use.',
        'Write at least six automated tests, including a wrong password, a request without sign-in and a request for another user\'s record. Deploy the API.',
        'Submit the repository link. In the text box give the live address, paste the test output and list the environment variables you set (names only, never the values).'
      )
    }
  }
];

const EXAM_QUESTIONS = [
  ['What does the browser do first when you open a new web address?', ['Runs the JavaScript', 'Finds the IP address through DNS', 'Draws the images', 'Downloads the CSS and the images of the page'], 1, 'It needs the address of the server before connecting.'],
  ['Which group of status codes means the server failed?', ['2xx', '3xx', '4xx', '5xx'], 3, '4xx means the request was wrong.'],
  ['Which element is right for an action such as "Save"?', ['<button>', '<a>', '<div>', '<span>'], 0, 'A button works with the keyboard and is announced correctly.'],
  ['What is alt text for?', ['Showing a caption below the image for all visitors', 'Adding a border', 'Describing an image to people who cannot see it', 'Linking an image'], 2, 'Screen readers read it, and it appears if the image fails to load.'],
  ['Which selector wins when both match: .btn or button?', ['button', '.btn', 'The one written first', 'Neither'], 1, 'A class is more specific than an element.'],
  ['Which layout tool handles rows and columns together?', ['float', 'Flexbox', 'CSS Grid', 'position'], 2, 'Flexbox handles one direction at a time.'],
  ['Which media query adds styles for tablets and larger in a mobile-first design?', ['@media (min-width: 768px)', '@media (max-width: 320px)', '@media print', '@media (color)'], 0, 'min-width adds rules as the screen grows.'],
  ['What does const mean?', ['The object and its properties can never change', 'The variable is global', 'The value is a number', 'The variable cannot be reassigned'], 3, 'The contents of a const object can still change.'],
  ['Which value is falsy?', ['"0"', '[]', '0', '{}'], 2, 'Empty arrays and objects are truthy.'],
  ['What does [1, 2, 3].map(n => n * 2) return?', ['6', '[2, 4, 6]', '[1, 2, 3, 2]', 'undefined'], 1, 'map returns a new array of the same length.'],
  ['Which method combines an array into one value?', ['filter', 'map', 'find', 'reduce'], 3, 'For example, a sum.'],
  ['What is user?.address?.city when user is null?', ['undefined', 'null', 'An error', '""'], 0, 'Optional chaining stops and returns undefined.'],
  ['Why is innerHTML with user input dangerous?', ['It sends the text to the server without encryption', 'It can run code that somebody typed (XSS)', 'It deletes styles', 'It only works in Chrome'], 1, 'Use textContent for user text.'],
  ['What prints first: console.log("A") written after setTimeout(() => console.log("B"), 0)?', ['B', 'Both together', 'A', 'Nothing'], 2, 'Timers wait until the current code has finished.'],
  ['Why should you check response.ok after fetch?', ['A 404 or 500 does not reject the promise', 'It makes the request faster', 'It parses the JSON', 'The body can only be read when ok was checked'], 0, 'fetch rejects only for network failures.'],
  ['How do you add an item to array state in React?', ['items.push(x)', 'items[items.length] = x', 'setItems([...items, x])', 'this.items = x'], 2, 'State needs a new array.'],
  ['What usually happens when an effect that sets state has no dependency array?', ['It never runs', 'It may cause an endless loop of renders', 'It runs once, because the state is then already set', 'It runs on the server only'], 1, 'It runs after every render and causes the next one.'],
  ['May a child component change its props?', ['Yes, always', 'Only strings', 'Only inside useEffect', 'No, props are read-only'], 3, 'The parent owns them.'],
  ['What does package-lock.json do?', ['Locks the computer', 'Records the exact versions of dependencies', 'Stores passwords', 'Prevents other people from changing the dependencies'], 1, 'Every installation then gets the same versions.'],
  ['In Express, where do you find the 7 in /students/7 for the route /students/:id?', ['req.params.id', 'req.query.id', 'req.body.id', 'res.id'], 0, 'Path parameters are in req.params.'],
  ['Which status code fits an email address that is already registered?', ['200', '301', '409', '500'], 2, '409 means conflict.'],
  ['Why should an API not save the whole req.body?', ['The body is always sent as text, not as an object', 'A user could set fields such as role', 'JSON is unsafe', 'Express does not allow it'], 1, 'Take only the fields you expect.'],
  ['What does a primary key do?', ['Encrypts a table', 'Links two databases', 'Speeds up the network', 'Identifies one row uniquely'], 3, 'No two rows share it.'],
  ['Which query counts students per department?', ['SELECT department_id, COUNT(*) FROM students GROUP BY department_id', 'SELECT COUNT(department) FROM students ORDER BY 1', 'COUNT students BY department', 'SELECT * FROM students LIMIT department'], 0, 'GROUP BY makes one row per department.'],
  ['What is a database transaction?', ['A payment', 'A copy of the changes that is saved every night', 'Several changes that succeed or fail together', 'A type of index'], 2, 'It prevents half-finished changes.'],
  ['When is embedding data in a MongoDB document a good choice?', ['When it grows without limit', 'When it is small and always read together', 'When many documents share it and it changes often', 'Never'], 1, 'Otherwise store a reference.'],
  ['Why does bcrypt add a salt?', ['To make hashes shorter', 'So that the password can be decrypted later', 'To speed up sign-in', 'So that equal passwords get different hashes'], 3, 'It defeats precomputed tables.'],
  ['A user changes /orders/12 to /orders/13 and sees another person\'s order. What is missing?', ['An authorisation check on the server', 'A check in the React page that hides the link', 'A CSS rule', 'A database index'], 0, 'The server must check who owns the record.'],
  ['Which command makes a production build of a Vite application?', ['npm start', 'npm run dev', 'npm run build', 'npm test'], 2, 'It writes optimised static files.'],
  ['What is the main benefit of running tests in CI?', ['Tests are no longer needed', 'Broken changes are found before they are deployed', 'The tests no longer have to be written by developers', 'It replaces Git'], 1, 'The pipeline stops when a test fails.']
];

const PROJECT = {
  title: 'Full Stack Web Application',
  brief: L(
    'Design, build and deploy one complete web application that solves a real problem, for example a library system, an event registration site, a complaint tracker or a small online shop.',
    'The project must use every layer taught in this course: a responsive React front end, a REST API built with Node.js and Express, a database with related data, sign-in with permission checks, automated tests and a live deployment.',
    'Publish the code in a public GitHub repository with a README. Add a 3 to 5 minute demo video link. Never commit passwords or keys, and use sample data only, not the personal details of real people.'
  ),
  requirements: [
    'GitHub repository with a README (features, screenshots, setup steps), .gitignore and a clear commit history',
    'Responsive, accessible React interface with at least four screens, and loading, empty and error states',
    'REST API with validation, correct status codes, paging on at least one list and one central error handler',
    'SQL or MongoDB database with at least three related tables or collections, and parameterised queries',
    'Registration and sign-in with hashed passwords, two roles, and ownership checks on the server',
    'At least ten automated tests, including failed sign-in and forbidden access',
    'Live deployment over HTTPS with secrets in environment variables',
    'A diagram of the architecture and the data model, and a demo video link'
  ]
};

const ensureFullstackSeeded = () => seedCourse({ COURSE, MODULES, EXAM_QUESTIONS, PROJECT, examTitle: 'Full Stack Web Development final assessment' });

if (require.main === module) {
  console.log(ensureFullstackSeeded() ? `Skill Academy course ${CODE} created.` : `Course ${CODE} already exists (or was seeded before); nothing changed.`);
}

module.exports = { ensureFullstackSeeded, CODE, COURSE, MODULES, EXAM_QUESTIONS, PROJECT };
