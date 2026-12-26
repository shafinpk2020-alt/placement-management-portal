'use strict';
const db = require('./db');

const CATEGORIES = [
  {
    name: 'HR Interview',
    slug: 'hr-interview',
    icon: '🤝',
    sort_order: 1,
    description: 'Behavioral, situational, self-awareness, teamwork, leadership, and career-goal readiness.',
    subtopics: [
      'Self-introduction',
      'Strengths and weaknesses',
      'Career goals',
      'Teamwork and leadership',
      'Situational questions'
    ]
  },
  {
    name: 'Technical Interview',
    slug: 'technical-interview',
    icon: '💻',
    sort_order: 2,
    description: 'Core programming, DSA, DBMS, web technologies (HTML/CSS/JS), Node.js & Express.js, and software engineering.',
    subtopics: [
      'Programming languages',
      'Data structures and algorithms',
      'Database management',
      'HTML, CSS and JavaScript',
      'Node.js and Express.js',
      'Software development concepts'
    ]
  },
  {
    name: 'Cybersecurity Interview',
    slug: 'cybersecurity-interview',
    icon: '🛡️',
    sort_order: 3,
    description: 'Networking, CIA Triad, ethical hacking, SQL Injection, OWASP Top 10, SOC/SIEM, and Linux security.',
    subtopics: [
      'Networking fundamentals',
      'CIA Triad',
      'Ethical hacking',
      'SQL Injection',
      'OWASP Top 10',
      'SOC and SIEM fundamentals',
      'Linux and security concepts'
    ]
  },
  {
    name: 'Aptitude Interview',
    slug: 'aptitude-interview',
    icon: '🧠',
    sort_order: 4,
    description: 'Logical reasoning, quantitative aptitude, analytical thinking, and structured problem-solving.',
    subtopics: [
      'Logical reasoning',
      'Quantitative aptitude',
      'Analytical thinking',
      'Problem-solving questions'
    ]
  }
];

const QUESTION_BANK = [
  // ===================== HR INTERVIEW =====================
  {
    category: 'HR Interview',
    topic: 'Self-introduction',
    target_role: 'Any',
    difficulty: 'Beginner',
    question_text: 'Tell me about yourself and what motivated you to apply for this role.',
    expected_points: [
      'Clear academic background and key technical or domain focus',
      'Relevant projects, internships, or campus initiatives',
      'Core strengths aligned with the target role',
      'Clear motivation for pursuing this career path'
    ],
    follow_up_hints: [
      'Which project or coursework from your degree gave you the most confidence for this role?',
      'How do you keep improving outside your regular syllabus?'
    ],
    sample_answer: 'I am a final-year student at M.E.S Kalladi College specializing in Computer Science with a strong interest in software engineering. Over the past two years, I have built full-stack web projects using JavaScript, Node.js, and SQL, including a student utility portal. I enjoy breaking down practical problems into clean code and collaborating in team sprints, which is why I am excited about starting my career in a development-focused role.'
  },
  {
    category: 'HR Interview',
    topic: 'Strengths and weaknesses',
    target_role: 'Any',
    difficulty: 'Beginner',
    question_text: 'What are your greatest strengths, and what is one area of weakness you are actively improving?',
    expected_points: [
      'Concrete strength supported by a real example',
      'Honest, non-cliche weakness without disqualifying the role',
      'Actionable steps currently taken to improve the weakness',
      'Self-awareness and growth mindset'
    ],
    follow_up_hints: [
      'Can you share a specific moment where that strength helped your team?',
      'How do you measure whether your approach to your weakness is working?'
    ],
    sample_answer: 'One of my key strengths is structured debugging—during our capstone project, I isolated an intermittent database lock issue by writing targeted logs and test cases. A weakness I have worked on is spending too much time polishing small details before sharing progress; I now set time-boxed milestones and share early drafts with teammates for quick feedback.'
  },
  {
    category: 'HR Interview',
    topic: 'Career goals',
    target_role: 'Any',
    difficulty: 'Intermediate',
    question_text: 'Where do you see your career progressing over the next two to three years, and how does this role fit in?',
    expected_points: [
      'Short-term focus on learning fundamentals and delivering reliable work',
      'Medium-term goal of owning features or mentoring peers',
      'Alignment between personal growth and company/role expectations',
      'Realistic, structured progression'
    ],
    follow_up_hints: [
      'What specific skills do you want to master in your first 6 months on the job?'
    ],
    sample_answer: 'In my first year, my goal is to become a dependable contributor who understands the codebase, testing practices, and team workflows thoroughly. By years two and three, I want to take ownership of end-to-end modules, deepen my architecture and security skills, and help onboard newer team members.'
  },
  {
    category: 'HR Interview',
    topic: 'Teamwork and leadership',
    target_role: 'Any',
    difficulty: 'Intermediate',
    question_text: 'Describe a time when you worked in a team and faced a disagreement or missed deadline. How did you handle it?',
    expected_points: [
      'STAR structure: Situation, Task, Action, Result',
      'Respectful, objective communication without blaming teammates',
      'Concrete action taken to resolve conflict or recover schedule',
      'Measurable outcome and lesson learned'
    ],
    follow_up_hints: [
      'What would you do differently if a similar situation came up again?'
    ],
    sample_answer: 'During our semester project, two teammates disagreed on whether to use a relational schema or flat JSON files, delaying integration. I suggested a quick 20-minute comparison table covering query needs and deadline risk. Seeing the trade-offs clearly, the team agreed on SQLite, split the API tasks, and delivered the demo two days ahead of review.'
  },
  {
    category: 'HR Interview',
    topic: 'Situational questions',
    target_role: 'Any',
    difficulty: 'Advanced',
    question_text: 'Imagine you are assigned an urgent task using a tool or technology you have never used before, with a tight deadline. Walk me through how you would approach it.',
    expected_points: [
      'Clarify requirements, scope, and definition of done immediately',
      'Break task into smallest testable milestones',
      'Use official documentation and build a quick proof-of-concept',
      'Communicate blockers early and proactively to the lead'
    ],
    follow_up_hints: [
      'How would you decide when to keep researching on your own versus asking a senior colleague for help?'
    ],
    sample_answer: 'First, I would confirm the exact deliverable and priority constraints with my lead. Next, I would spend 30 to 45 minutes reading official quick-start docs to build a minimal working prototype, validate core assumptions early, and time-box blockers to 45 minutes before asking targeted questions with what I already tried.'
  },
  {
    category: 'HR Interview',
    topic: 'Teamwork and leadership',
    target_role: 'Any',
    difficulty: 'Advanced',
    question_text: 'Tell me about a time you stepped up to lead or coordinate others without having formal authority.',
    expected_points: [
      'Initiative in identifying a gap or bottleneck',
      'Inclusive coordination and delegation based on strengths',
      'Constructive handling of resistance or passive members',
      'Successful outcome and reflection on leadership style'
    ],
    follow_up_hints: [
      'How did you ensure quieter team members felt heard during that effort?'
    ],
    sample_answer: 'When our department tech fest website fell behind schedule, nobody had been assigned deployment or QA checks. I volunteered to create a shared checklist, paired each member with a single page to review, and ran brief daily 10-minute syncs. Everyone stayed aligned and we launched cleanly on time.'
  },

  // ===================== TECHNICAL INTERVIEW =====================
  {
    category: 'Technical Interview',
    topic: 'Programming languages',
    target_role: 'Software Engineer',
    difficulty: 'Beginner',
    question_text: 'What are the core principles of Object-Oriented Programming (OOP), and can you illustrate two of them with a practical example?',
    expected_points: [
      'Encapsulation: bundling data and methods while controlling access',
      'Abstraction: hiding implementation complexity behind clean interfaces',
      'Inheritance: reusing and extending behavior from base classes',
      'Polymorphism: same interface behaving differently across types'
    ],
    follow_up_hints: [
      'When might composition be a better choice than deep inheritance?'
    ],
    sample_answer: 'The four pillars are encapsulation, abstraction, inheritance, and polymorphism. For instance, in a payment system, encapsulation keeps card details private inside a PaymentAccount class with controlled methods, while polymorphism lets different classes like CardPayment and UpiPayment implement a shared process() method differently.'
  },
  {
    category: 'Technical Interview',
    topic: 'Data structures and algorithms',
    target_role: 'Software Engineer',
    difficulty: 'Beginner',
    question_text: 'Compare an Array and a Hash Table (or Object/Map) in terms of lookup, insertion, and memory trade-offs. When would you choose one over the other?',
    expected_points: [
      'Array provides O(1) index access and ordered storage, O(n) search if unsorted',
      'Hash Table offers average O(1) key-based lookup and insertion',
      'Hash collisions and extra memory overhead vs contiguous memory in arrays',
      'Clear use-case distinction (ordered sequences vs fast key lookup/deduplication)'
    ],
    follow_up_hints: [
      'What happens to hash table performance when many keys collide, and how is it mitigated?'
    ],
    sample_answer: 'An array stores elements in contiguous order so index access is O(1), while searching an unsorted array is O(n). A hash map computes a hash of each key for average O(1) lookup and insertion, at the cost of extra memory for buckets and no guaranteed sort order. I use arrays for ordered lists and hash maps for fast lookups, counting frequencies, or caching.'
  },
  {
    category: 'Technical Interview',
    topic: 'Database management',
    target_role: 'Backend Developer',
    difficulty: 'Intermediate',
    question_text: 'Explain database normalization (up to 3NF) and ACID properties. Why are indexes helpful, and do they have any downside?',
    expected_points: [
      'Normalization reduces redundancy and update anomalies (1NF atomic, 2NF full dependency, 3NF no transitive dependency)',
      'ACID: Atomicity, Consistency, Isolation, Durability',
      'Indexes speed up SELECT/WHERE/JOIN reads using B-trees or similar structures',
      'Trade-off: extra disk space and slower INSERT/UPDATE/DELETE writes'
    ],
    follow_up_hints: [
      'How would you diagnose and fix a slow SQL query in production?'
    ],
    sample_answer: 'Normalization organizes tables to prevent duplicate data and anomalies—1NF ensures atomic values, 2NF removes partial dependencies, and 3NF removes transitive dependencies. ACID guarantees reliable transactions via Atomicity, Consistency, Isolation, and Durability. Indexes dramatically accelerate read queries, though they consume storage and add slight overhead on writes.'
  },
  {
    category: 'Technical Interview',
    topic: 'HTML, CSS and JavaScript',
    target_role: 'Frontend Developer',
    difficulty: 'Intermediate',
    question_text: 'Explain the JavaScript Event Loop (call stack, microtask queue, and macrotask queue) and how async/await works under the hood.',
    expected_points: [
      'Single-threaded call stack executes synchronous frames',
      'Web/Node APIs offload async I/O or timers',
      'Microtasks (Promise callbacks/.then/await continuations) run before next macrotask (setTimeout)',
      'async/await is syntactic sugar over Promises that pauses function execution without blocking the thread'
    ],
    follow_up_hints: [
      'What is event delegation in the DOM, and why is it useful for large lists?'
    ],
    sample_answer: 'JavaScript executes synchronous code on a single call stack. Async operations like fetch or setTimeout are handled by runtime APIs; once ready, Promise callbacks enter the microtask queue while timers enter the macrotask queue. After the stack clears, the event loop drains all microtasks before picking the next macrotask. async/await wraps Promises so code reads sequentially without blocking the UI.'
  },
  {
    category: 'Technical Interview',
    topic: 'Node.js and Express.js',
    target_role: 'Full Stack Developer',
    difficulty: 'Intermediate',
    question_text: 'How does Express.js middleware work, and how would you structure authentication, input validation, and centralized error handling in a Node.js REST API?',
    expected_points: [
      'Middleware functions receive (req, res, next) and execute sequentially in the request pipeline',
      'Auth middleware verifies JWT/session and attaches req.user before protected routes',
      'Validation checks request body/params early and returns 400 on bad input',
      'Error-handling middleware (err, req, res, next) catches thrown/forwarded errors consistently'
    ],
    follow_up_hints: [
      'Why should CPU-heavy tasks be avoided inside an Express request handler?'
    ],
    sample_answer: 'Express middleware sits in a pipeline between receiving a request and sending a response, using next() to pass control. I place security headers and rate limiting globally, attach an auth middleware to verify JWT tokens and check roles, validate request payloads per route, and finish with a 4-argument error middleware (err, req, res, next) to return safe JSON errors.'
  },
  {
    category: 'Technical Interview',
    topic: 'Data structures and algorithms',
    target_role: 'Software Engineer',
    difficulty: 'Advanced',
    question_text: 'How would you detect a cycle in a directed graph vs an undirected graph, and what is the time and space complexity of your approach?',
    expected_points: [
      'Directed graph: DFS with recursion stack / 3-color states (unvisited, visiting, visited) or Kahn BFS topological sort',
      'Undirected graph: DFS tracking parent node or Union-Find (Disjoint Set Union)',
      'Time complexity O(V + E)',
      'Space complexity O(V) for visited/recursion/DSU arrays'
    ],
    follow_up_hints: [
      'Why does checking only a single visited set fail for directed graphs?'
    ],
    sample_answer: 'In an undirected graph, a cycle exists if DFS encounters an already visited neighbor that is not the immediate parent, or via Union-Find when two endpoints share the same root. In a directed graph, a visited node only indicates a cycle if it is currently in the active recursion stack (grey/visiting state). Both approaches run in O(V + E) time and O(V) space.'
  },
  {
    category: 'Technical Interview',
    topic: 'Software development concepts',
    target_role: 'Full Stack Developer',
    difficulty: 'Advanced',
    question_text: 'How do REST API idempotency, pagination, and caching strategies work together to make a backend service scalable and reliable?',
    expected_points: [
      'Idempotency ensures repeated identical requests (PUT/DELETE or POST with idempotency key) produce the same state',
      'Cursor vs offset pagination prevents large payload bottlenecks',
      'HTTP cache headers (ETag/Cache-Control) and server-side caching reduce DB load',
      'Cache invalidation and consistency trade-offs'
    ],
    follow_up_hints: [
      'When would you prefer cursor-based pagination over LIMIT/OFFSET?'
    ],
    sample_answer: 'Idempotency prevents duplicate side effects on network retries—for example using GET/PUT/DELETE semantics or an Idempotency-Key header for payments. Pagination (especially cursor-based for large changing tables) bounds memory and query cost. Combining Cache-Control/ETag headers with a short-TTL server cache reduces database reads while invalidating keys on writes.'
  },

  // ===================== CYBERSECURITY INTERVIEW =====================
  {
    category: 'Cybersecurity Interview',
    topic: 'CIA Triad',
    target_role: 'Cybersecurity Analyst',
    difficulty: 'Beginner',
    question_text: 'What is the CIA Triad in cybersecurity, and can you give a real-world control used to protect each pillar?',
    expected_points: [
      'Confidentiality: keeping data accessible only to authorized parties (encryption, RBAC, MFA)',
      'Integrity: ensuring data is accurate and untampered (hashing, digital signatures, checksums)',
      'Availability: ensuring systems/data remain accessible when needed (redundancy, backups, DDoS mitigation)'
    ],
    follow_up_hints: [
      'Can a ransomware attack violate more than one pillar of the CIA Triad?'
    ],
    sample_answer: 'The CIA Triad stands for Confidentiality, Integrity, and Availability. Confidentiality is enforced through AES/TLS encryption and access controls; Integrity is protected using cryptographic hashes (SHA-256) and digital signatures to detect tampering; Availability is maintained with redundant servers, tested backups, and rate limiting against DDoS.'
  },
  {
    category: 'Cybersecurity Interview',
    topic: 'Networking fundamentals',
    target_role: 'Cybersecurity Analyst',
    difficulty: 'Beginner',
    question_text: 'Explain the TCP 3-way handshake and the difference between TCP and UDP. How does a firewall filter traffic across ports and protocols?',
    expected_points: [
      'TCP 3-way handshake: SYN -> SYN-ACK -> ACK',
      'TCP is connection-oriented and reliable; UDP is connectionless and faster with lower overhead',
      'Firewalls inspect source/dest IP, port, protocol, and stateful connection tracking',
      'Common port examples (HTTPS 443, SSH 22, DNS 53)'
    ],
    follow_up_hints: [
      'How does a SYN flood attack exploit the TCP 3-way handshake?'
    ],
    sample_answer: 'TCP establishes a reliable connection via a 3-way handshake: the client sends SYN, the server responds with SYN-ACK, and the client confirms with ACK. Unlike TCP, UDP is connectionless without delivery guarantees, making it ideal for DNS or streaming. Stateful firewalls allow or block traffic based on IP rules, port numbers (like 443 or 22), and active connection state.'
  },
  {
    category: 'Cybersecurity Interview',
    topic: 'SQL Injection',
    target_role: 'Security Engineer',
    difficulty: 'Intermediate',
    question_text: 'How does a SQL Injection (SQLi) vulnerability occur, and what are the most effective ways to prevent it in modern web applications?',
    expected_points: [
      'Untrusted user input concatenated directly into SQL queries alters query syntax/logic',
      'Primary defense: parameterized queries / prepared statements',
      'Defense in depth: least-privilege DB accounts, input validation, avoiding raw dynamic SQL',
      'Mention why escaping alone or client-side validation is insufficient'
    ],
    follow_up_hints: [
      'What is Blind SQL Injection and how does it differ from Error-based SQLi?'
    ],
    sample_answer: 'SQL Injection happens when user input is concatenated directly into a SQL string instead of being treated strictly as data, allowing attackers to manipulate query logic or extract records. The primary fix is always using parameterized queries (prepared statements) where the database compiles the query structure separately from parameters, reinforced by least-privilege database roles and strict input validation.'
  },
  {
    category: 'Cybersecurity Interview',
    topic: 'OWASP Top 10',
    target_role: 'Application Security Analyst',
    difficulty: 'Intermediate',
    question_text: 'Pick three risks from the OWASP Top 10 (such as Broken Access Control, XSS, or SSRF) and explain how to detect and mitigate them.',
    expected_points: [
      'Accurate description of three OWASP Top 10 vulnerabilities',
      'Broken Access Control: enforce server-side authorization/IDOR checks on every request',
      'Injection/XSS: context-aware output encoding, CSP, parameterized queries',
      'SSRF or Security Misconfiguration: allowlists, disabling unused features, secure headers'
    ],
    follow_up_hints: [
      'Why is Broken Access Control ranked so high in OWASP Top 10?'
    ],
    sample_answer: 'Three critical OWASP Top 10 risks are Broken Access Control, Cross-Site Scripting (XSS), and Security Misconfiguration. Broken Access Control occurs when users access another user\'s records via ID tampering (IDOR) and is fixed by server-side ownership checks. XSS is mitigated by escaping HTML output, avoiding innerHTML on untrusted data, and enforcing a strict Content Security Policy. Security Misconfiguration is addressed by hardening defaults, hiding stack traces, and patching dependencies.'
  },
  {
    category: 'Cybersecurity Interview',
    topic: 'SOC and SIEM fundamentals',
    target_role: 'SOC Analyst',
    difficulty: 'Intermediate',
    question_text: 'What is the role of a SIEM in a Security Operations Center (SOC), and how would you triage a suspicious alert such as multiple failed logins followed by a successful login?',
    expected_points: [
      'SIEM collects, normalizes, and correlates logs from endpoints, firewalls, auth servers, and apps',
      'Triage steps: verify source IP reputation/geolocation, user account, timing, and MFA status',
      'Check post-login activity (privilege changes, anomalous downloads, lateral movement)',
      'Containment: lock/reset account, revoke sessions/tokens, escalate if true positive'
    ],
    follow_up_hints: [
      'How do you distinguish a false positive from a true brute-force compromise?'
    ],
    sample_answer: 'A SIEM centralizes and correlates logs across firewalls, endpoints, and identity providers to surface alerts. For multiple failed logins followed by a success, I would inspect the source IP and ASN, check if the IP matches known VPNs or foreign threat feeds, verify whether MFA passed, review any immediate post-login actions, and—if unauthorized—revoke active tokens, reset credentials, and block the IP.'
  },
  {
    category: 'Cybersecurity Interview',
    topic: 'Linux and security concepts',
    target_role: 'Cybersecurity Analyst',
    difficulty: 'Intermediate',
    question_text: 'Explain Linux file permissions (rwx, chmod, SUID/SGID) and how you would check a Linux server for suspicious running processes or unauthorized open ports.',
    expected_points: [
      'Owner/Group/Others permissions (read=4, write=2, execute=1) via chmod/chown',
      'SUID/SGID privilege implications and why unexpected SUID binaries are risky',
      'Commands: ps aux / top, ss -tulnp or netstat, lsof, journalctl / /var/log/auth.log',
      'Checking authorized_keys, cron jobs, and sudoers for persistence'
    ],
    follow_up_hints: [
      'Why is running application services as root discouraged?'
    ],
    sample_answer: 'Linux permissions control read (4), write (2), and execute (1) for owner, group, and others; SUID lets a binary run with its owner\'s privileges (often root), so unexpected SUID files are a privilege-escalation risk. To inspect a server, I run ss -tulnp to check listening ports, ps aux or lsof to inspect running processes and open files, and audit /var/log/auth.log and cron jobs for unauthorized persistence.'
  },
  {
    category: 'Cybersecurity Interview',
    topic: 'Ethical hacking',
    target_role: 'Penetration Tester',
    difficulty: 'Advanced',
    question_text: 'Walk through the standard phases of an authorized penetration test and explain how you handle scoping, rules of engagement, and responsible reporting.',
    expected_points: [
      'Written authorization and strict rules of engagement before any active testing',
      'Phases: Reconnaissance, Scanning/Enumeration, Vulnerability Analysis, Exploitation, Post-Exploitation/Impact proof, Reporting',
      'Avoiding destructive payloads or unauthorized data exfiltration',
      'Actionable report with severity (CVSS), reproduction steps, and remediation guidance'
    ],
    follow_up_hints: [
      'What should you do immediately if you discover an active compromise by a real attacker during an assessment?'
    ],
    sample_answer: 'An ethical engagement starts with written authorization and clear rules of engagement defining in-scope IPs, allowed hours, and restricted tests. The technical phases move from passive/active reconnaissance and enumeration (Nmap, service discovery) to vulnerability validation, minimal-impact exploitation to prove risk, and thorough reporting with CVSS severity, proof-of-concept steps, and concrete remediation.'
  },

  // ===================== APTITUDE INTERVIEW =====================
  {
    category: 'Aptitude Interview',
    topic: 'Quantitative aptitude',
    target_role: 'Any',
    difficulty: 'Beginner',
    question_text: 'A software project takes 12 days when 6 developers work at the same pace. If 2 developers leave after 4 days, how many total days will the project take?',
    expected_points: [
      'Total work = 6 developers * 12 days = 72 developer-days',
      'Work done in first 4 days = 6 * 4 = 24 developer-days',
      'Remaining work = 72 - 24 = 48 developer-days',
      'Remaining 4 developers take 48 / 4 = 12 more days; Total = 4 + 12 = 16 days'
    ],
    follow_up_hints: [
      'Explain how you verified your unit consistency in that calculation.'
    ],
    sample_answer: 'Total work is 6 developers × 12 days = 72 developer-days. In the first 4 days, 6 developers complete 6 × 4 = 24 developer-days, leaving 48 developer-days. With 4 developers remaining, they need 48 / 4 = 12 additional days, making the total duration 4 + 12 = 16 days.'
  },
  {
    category: 'Aptitude Interview',
    topic: 'Logical reasoning',
    target_role: 'Any',
    difficulty: 'Beginner',
    question_text: 'In a row of students, Arun is 11th from the left and Meera is 16th from the right. If they swap positions, Arun becomes 18th from the left. How many students are in the row?',
    expected_points: [
      'After swapping, Arun takes Meera\'s original position, which is 18th from the left',
      'Meera\'s original position was also 16th from the right',
      'Total = (position from left + position from right) - 1',
      '18 + 16 - 1 = 33 students'
    ],
    follow_up_hints: [
      'Why do we subtract 1 in the formula (Left + Right - 1)?'
    ],
    sample_answer: 'After swapping, Arun is at Meera\'s original spot—which is 18th from the left and was given as 16th from the right. Since that single spot is counted twice (once from each end), the total number of students is 18 + 16 - 1 = 33.'
  },
  {
    category: 'Aptitude Interview',
    topic: 'Analytical thinking',
    target_role: 'Data Analyst',
    difficulty: 'Intermediate',
    question_text: 'An e-commerce site sees mobile traffic increase by 40% this month, while overall conversion rate drops from 4% to 3%. How would you analyze whether total orders went up or down, and what hypotheses would you check first?',
    expected_points: [
      'Separate volume from rate: compute total orders = traffic * conversion rate (e.g., 100 -> 4 orders vs 140 -> 4.2 orders if all traffic grew)',
      'Check segment mix (Simpson\'s paradox: mobile often converts lower than desktop)',
      'Check technical/UX issues on mobile checkout, page load speed, or ad campaign targeting quality',
      'Structured hypothesis-driven breakdown'
    ],
    follow_up_hints: [
      'What data chart or metric breakdown would you pull first to isolate the cause?'
    ],
    sample_answer: 'First, a lower conversion rate does not automatically mean fewer orders: if overall traffic grew 40%, orders move from 100×4% = 4 to 140×3% = 4.2 (a 5% increase). Second, because mobile traffic typically converts lower than desktop, shifting traffic mix alone lowers the blended average (Simpson\'s paradox). I would segment conversion by device, channel, and checkout funnel step to rule out a mobile checkout bug or low-intent ad traffic.'
  },
  {
    category: 'Aptitude Interview',
    topic: 'Problem-solving questions',
    target_role: 'Software Engineer',
    difficulty: 'Intermediate',
    question_text: 'You have 8 identical-looking coins, and 1 of them is slightly heavier than the others. Using a balance scale, how can you guarantee finding the heavier coin in only 2 weighings?',
    expected_points: [
      'Split into groups of 3, 3, and 2',
      'Weighing 1: weigh 3 vs 3',
      'If equal, weigh the remaining 2 coins (1 vs 1) to find the heavier one',
      'If unequal, take the heavier group of 3 and weigh 1 vs 1 (if equal, the 3rd coin is heavier)'
    ],
    follow_up_hints: [
      'Why does splitting 4 vs 4 fail to guarantee the answer in 2 weighings?'
    ],
    sample_answer: 'Divide the 8 coins into groups of 3, 3, and 2. First, weigh the two groups of 3 against each other. If they balance, the heavier coin is in the remaining pair, which takes 1 more weighing (1 vs 1) to identify. If one group of 3 is heavier, pick any 2 coins from that group and weigh them (1 vs 1): the heavier side is the answer, or if they balance, the unweighed 3rd coin is the heavier one.'
  },
  {
    category: 'Aptitude Interview',
    topic: 'Quantitative aptitude',
    target_role: 'Data Analyst',
    difficulty: 'Advanced',
    question_text: 'A bag contains 5 red balls and 3 blue balls. Two balls are drawn randomly without replacement. What is the probability that at least one ball is blue? Show your reasoning clearly.',
    expected_points: [
      'Complement approach: P(at least 1 blue) = 1 - P(both red)',
      'Total balls = 8; P(first red) = 5/8, P(second red) = 4/7',
      'P(both red) = (5/8) * (4/7) = 20/56 = 5/14',
      'P(at least 1 blue) = 1 - 5/14 = 9/14 (approx 64.3%)'
    ],
    follow_up_hints: [
      'How would the probability change if the first ball were replaced before drawing the second?'
    ],
    sample_answer: 'Using the complement rule is cleanest: P(at least one blue) = 1 − P(both red). With 8 balls total, the probability the first is red is 5/8, and without replacement the second being red is 4/7. So P(both red) = (5/8) × (4/7) = 20/56 = 5/14. Subtracting from 1 gives 9/14 (about 64.3%).'
  },
  {
    category: 'Aptitude Interview',
    topic: 'Problem-solving questions',
    target_role: 'Any',
    difficulty: 'Advanced',
    question_text: 'Two trains 180 km apart travel toward each other at 40 km/h and 50 km/h. A drone flies back and forth between them continuously at 90 km/h until they meet. How far does the drone travel in total?',
    expected_points: [
      'Avoid summing infinite geometric trips; calculate total time until trains meet',
      'Relative speed = 40 + 50 = 90 km/h',
      'Time to meet = 180 / 90 = 2 hours',
      'Drone distance = speed * time = 90 * 2 = 180 km'
    ],
    follow_up_hints: [
      'What problem-solving lesson does this puzzle illustrate?'
    ],
    sample_answer: 'Instead of calculating each individual back-and-forth leg, focus on the total flight time. The trains close the 180 km gap at a combined relative speed of 40 + 50 = 90 km/h, so they meet in 180 / 90 = 2 hours. Since the drone flies continuously at 90 km/h for those 2 hours, it travels 90 × 2 = 180 km.'
  }
];

function ensureMockInterviewSeeded() {
  db.transaction(() => {
    db.prepare('INSERT OR IGNORE INTO mock_interview_settings (id) VALUES (1)').run();

    const insertCat = db.prepare(`
      INSERT OR IGNORE INTO interview_categories (name, slug, description, icon, subtopics_json, is_active, sort_order)
      VALUES (?, ?, ?, ?, ?, 1, ?)
    `);

    for (const c of CATEGORIES) {
      insertCat.run(c.name, c.slug, c.description, c.icon, JSON.stringify(c.subtopics), c.sort_order);
    }

    const catMap = Object.fromEntries(
      db.prepare('SELECT id, name FROM interview_categories').all().map(r => [r.name, r.id])
    );

    const existingCount = db.prepare('SELECT COUNT(*) c FROM interview_question_bank').get().c;
    if (existingCount === 0) {
      const insertQ = db.prepare(`
        INSERT INTO interview_question_bank (
          category_id, topic, target_role, difficulty, question_text,
          expected_points_json, follow_up_hints_json, sample_answer, is_active
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
      `);

      for (const q of QUESTION_BANK) {
        const catId = catMap[q.category];
        if (!catId) continue;
        insertQ.run(
          catId,
          q.topic,
          q.target_role,
          q.difficulty,
          q.question_text,
          JSON.stringify(q.expected_points),
          JSON.stringify(q.follow_up_hints),
          q.sample_answer
        );
      }
    }
  })();
}

if (require.main === module) {
  ensureMockInterviewSeeded();
  console.log('AI Mock Interview categories & fallback question bank seeded.');
}

module.exports = { ensureMockInterviewSeeded, CATEGORIES };
