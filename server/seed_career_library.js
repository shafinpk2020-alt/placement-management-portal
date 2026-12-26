'use strict';
/* ==========================================================================
   Starter library for Interview preparation and Career resources

   Runs at every start and adds each set once. An activity-log entry marks
   that a set was added, so anything an officer edits, hides or deletes afterwards is
   never put back. An entry whose title already exists is skipped. Students
   are not notified. Everything is editable in Resources and guides.

   Layout in `content` (see public/js/components/career_text.js): "## " heading, "- " or
   "1. " list, "> " block with a Copy button, **bold**.
   ========================================================================== */
const db = require('./db');
const more = require('./seed_career_library_2');

const L = (...lines) => lines.join('\n');

/* title, type, category, level, question, sample answer, tips */
const GUIDES = [
  /* ---------------------------------------------------------------- HR */
  ['Why should we hire you?', 'hr', 'HR Basics', 'Beginner',
    'Why should we hire you over the other candidates?',
    'Your role asks for three things: solid basics, the ability to learn quickly and teamwork. I have used the basics in two college projects rather than only studying them. When our project needed a tool nobody knew, I learned it over a weekend and showed the team. I would bring that same attitude here from the first week.',
    L('- Pick two or three needs from the job description and give one proof for each.', '- Talk about what you offer, not about other candidates.', '- Replace the projects in the sample with your own. Never claim something you did not do.')],
  ['Strengths and weaknesses', 'hr', 'HR Basics', 'Beginner',
    'What are your strengths, and what is one weakness you are working on?',
    'My strength is following through. In our department fest I handled registrations, and I kept one shared list so nobody was missed. A weakness is that I used to stay stuck on a problem for too long before asking. Now I give myself thirty minutes, write down what I tried, and then ask. That has saved my team time.',
    L('- One strength with a real example beats a list of five.', '- Choose a true weakness that is not essential to the job, and say what you are doing about it.', '- Avoid "I am a perfectionist". Interviewers hear it every day.')],
  ['Where do you see yourself in five years?', 'hr', 'Career Goals', 'Beginner',
    'Where do you see yourself in five years?',
    'In the first two years I want to become reliable at the core work and learn how the team delivers. After that I would like to own a larger piece of work and help newer joiners settle in. I do not have a fixed job title in mind; I want to be someone the team trusts with difficult work.',
    L('- Show steady growth that is possible inside this company.', '- If you plan higher studies, be honest if asked, and explain how it fits.', '- Avoid naming a senior post you want by a certain date.')],
  ['Why do you want to join our company?', 'hr', 'Company Research', 'Intermediate',
    'Why do you want to work with us?',
    'I read about the work your team does and noticed two things. First, freshers join live projects after training, which is how I learn best. Second, the role uses skills I have already started building in college. I would like to begin my career where those two things meet.',
    L('Before the interview, spend 20 minutes finding:', '1. What the company sells and who its customers are.', '2. One recent piece of news, product or project.', '3. Two lines in the job description that match your experience.', 'Mention at least one specific fact. A general answer could be about any company.')],
  ['What are your salary expectations?', 'hr', 'Offer and Salary', 'Intermediate',
    'What salary are you expecting?',
    'I understand this role has a set package for campus hires, and I am comfortable with it. At this stage the training and the work matter most to me. If there is some flexibility, I would be happy to discuss it once you feel I am the right fit.',
    L('- Check the package on the drive page first. Campus offers are usually fixed.', '- For off-campus roles, give a range you have researched rather than one figure.', '- Do not say "anything is fine". It sounds unprepared.')],
  ['Do you have any questions for us?', 'hr', 'HR Basics', 'Beginner',
    'Do you have any questions for us?',
    'Yes, two. What would you expect a new joiner to have learned by the end of the first three months? And what do the people who do well in this role have in common?',
    L('Always ask at least one question. More ideas:', '- How is the training organised?', '- What does a normal week look like in this team?', '- What are the next steps after today?', 'Avoid asking about leave, or anything already answered on the drive page.')],
  ['How do you explain low marks or a backlog?', 'hr', 'Difficult Questions', 'Intermediate',
    'Your marks dropped in one semester. What happened?',
    'I took on too much that semester and did not plan my study time. I cleared the paper in the next attempt, and since then I have used a weekly plan. My marks in the last two semesters show the change. It taught me to ask for help early.',
    L('- State the fact in one sentence, without excuses or blaming a teacher.', '- Spend most of the answer on what changed.', '- Never hide a backlog. It appears on your mark list and is checked later.')],

  /* -------------------------------------------------------- Behavioural */
  ['A disagreement in your team', 'faq', 'Behavioral (STAR)', 'Intermediate',
    'Tell me about a time you disagreed with a teammate. What did you do?',
    L('Situation: In our mini project, a teammate and I wanted different designs.', 'Task: We had four days left and needed one decision.', 'Action: I suggested we each build a small sample in an hour and compare them on speed and effort. His was simpler, so I agreed to use it.', 'Result: We submitted on time, and I learned to test ideas instead of arguing about them.'),
    L('- Choose a disagreement about work, not a personal quarrel.', '- Show that you listened. You do not need to be the one who was right.', '- Keep the Action part the longest.')],
  ['Tell me about a failure', 'faq', 'Behavioral (STAR)', 'Intermediate',
    'Describe a time you failed. What did you learn?',
    L('Situation: I led the demo for our second-year project.', 'Task: The app had to run live in front of the panel.', 'Action: I tested only on my own laptop, and it failed on the lab system. I apologised, showed screenshots and explained the design.', 'Result: We lost marks for the demo. Now I always test on the actual machine a day early and keep a recorded backup.'),
    L('- Pick a real failure with a clear lesson, not a hidden success.', '- Own your part. Do not blame the team.', '- End with what you do differently today.')],
  ['Working under a tight deadline', 'faq', 'Behavioral (STAR)', 'Beginner',
    'Tell me about a time you had to finish something under pressure.',
    L('Situation: Our seminar was moved forward by five days.', 'Task: I still had the analysis and the slides to finish.', 'Action: I listed everything, cut two extra sections after asking our guide, and finished the analysis first because the slides depended on it.', 'Result: We presented on the new date and the guide said the shorter version was clearer.'),
    L('- Explain how you chose what to do first. That is what is being tested.', '- Mention telling someone early about a risk, if you did.')],
  ['Walk me through your main project', 'faq', 'Projects', 'Intermediate',
    'Explain your final-year project and your own contribution.',
    L('Problem: Students in our department missed notices because they were spread over several groups.', 'What we built: A small web portal where staff post once and students get reminders.', 'My part: I designed the database and wrote the login and reminder modules.', 'Challenge: Reminders were sent twice, so I recorded each one before sending it.', 'Result: About 60 students used it during the trial. Next, I would add a phone app.'),
    L('- Say "I" for your work and "we" for the team\'s work.', '- Be ready for: Why this technology? What was hardest? What would you change?', '- Only quote numbers you can explain.')],

  /* ---------------------------------------------------------- Technical */
  ['The four pillars of OOP', 'technical', 'Programming', 'Beginner',
    'What are the four main concepts of object-oriented programming?',
    L('Encapsulation: keep data and the methods that use it together, and control access to it. Example: a bank account whose balance changes only through deposit and withdraw.', 'Abstraction: show what something does and hide how. Example: calling sort() without knowing the algorithm.', 'Inheritance: a class reuses and extends another. Example: SavingsAccount extends Account.', 'Polymorphism: the same call behaves differently for different types. Example: area() on a circle and on a rectangle.'),
    L('- Give one example from your own code for each.', '- Common follow-ups: overloading and overriding, or abstract class and interface.')],
  ['Array or linked list?', 'technical', 'Data Structures', 'Beginner',
    'What is the difference between an array and a linked list? When would you use each?',
    L('An array stores elements next to each other in memory, so reading any index takes O(1). Inserting or deleting in the middle takes O(n) because elements must shift.', 'A linked list stores nodes joined by references. Reaching the nth element takes O(n), but inserting or deleting at a node you already hold takes O(1). Each node needs extra memory for its reference.', 'I would choose an array when I read by position often, and a linked list when I add and remove at the ends or at known nodes often.'),
    L('- Say the time complexity without waiting to be asked.', '- In practice arrays are often faster even for small inserts, because neighbouring memory is cached.')],
  ['SQL joins explained', 'technical', 'Databases', 'Intermediate',
    'Explain the types of SQL joins with an example.',
    L('Take a students table and an applications table.', 'INNER JOIN returns only students who have an application.', 'LEFT JOIN returns every student, with NULL for those who have not applied.', 'RIGHT JOIN returns every application, with NULL where no student matches.', 'FULL OUTER JOIN returns all rows from both sides, matched where possible.', 'To find students who never applied, use a LEFT JOIN and keep the rows where the application id IS NULL.'),
    L('- Draw two small tables on paper while you explain.', '- MySQL has no FULL OUTER JOIN. It is usually done with a UNION of a LEFT and a RIGHT join.')],
  ['Database normalisation', 'technical', 'Databases', 'Intermediate',
    'What is normalisation? Explain 1NF, 2NF and 3NF.',
    L('Normalisation organises tables so each fact is stored once, which avoids errors when adding, changing or deleting data.', '1NF: every column holds a single value, with no repeating groups.', '2NF: 1NF, and every non-key column depends on the whole primary key, not on part of it.', '3NF: 2NF, and non-key columns do not depend on other non-key columns.', 'Example: storing department name and department head in every student row breaks 3NF. Move them to a departments table.'),
    L('- 2NF only matters when the key has more than one column.', '- Mention that reports sometimes repeat data on purpose to read faster.')],
  ['What happens when you open a website?', 'technical', 'Networking', 'Intermediate',
    'What happens after you type a web address and press Enter?',
    L('1. The browser looks for the site\'s IP address in its cache, then asks DNS.', '2. It opens a connection to that address, usually TCP on port 443.', '3. A TLS handshake checks the certificate and sets up encryption.', '4. The browser sends an HTTP GET request.', '5. The server returns a status code and the HTML.', '6. The browser reads the HTML, fetches the CSS, JavaScript and images, and draws the page.'),
    L('- Start with this short version, then go deeper where the interviewer shows interest.', '- Newer sites may use HTTP/3, which runs over QUIC instead of TCP.')],
  ['GET and POST', 'technical', 'Web Development', 'Beginner',
    'What is the difference between GET and POST requests?',
    L('GET reads data. Its parameters are in the URL, so it can be bookmarked and cached, and it should not change anything on the server.', 'POST sends data in the request body, usually to create something. It is not cached by default, and sending it twice may create two records.', 'Passwords never go in a GET request, because URLs are kept in history and logs. POST alone is not secure either; HTTPS is what encrypts the data.'),
    L('- Know PUT, PATCH and DELETE as well.', '- A good follow-up word is "idempotent": repeating the request has the same effect as sending it once.')],
  ['Find the duplicates in a list', 'technical', 'Problem Solving', 'Intermediate',
    'How would you find duplicate values in an array of numbers?',
    L('First I would ask about the size, and whether order matters.', 'Simple way: compare every pair. It is O(n²) time and needs no extra memory.', 'Better: go through once and keep a set of values already seen. If a value is in the set, it is a duplicate. That is O(n) time on average and O(n) memory.', 'If memory is tight, sort first and compare neighbours: O(n log n) time.'),
    L('- Say the simple answer first, then improve it. Silence is worse than a slow solution.', '- Test your idea aloud with [3, 1, 3], an empty list and a list of one.')],
  ['What is a deadlock?', 'technical', 'Operating Systems', 'Advanced',
    'What is a deadlock, and how can it be prevented?',
    L('A deadlock is when two or more processes each hold a resource and wait for one held by another, so none can continue.', 'It needs four conditions together: mutual exclusion, hold and wait, no preemption, and circular wait.', 'Breaking any one prevents it. The most practical way is to always take locks in the same order, which removes circular wait. Timeouts and retries are also common.'),
    L('- Use two people who each hold one key the other needs as a simple picture.', '- Databases detect deadlocks and cancel one transaction, so the program should retry.')],

  /* ----------------------------------------------------------- Commerce */
  ['The golden rules of accounting', 'technical', 'Accounting and Finance', 'Beginner',
    'What are the three golden rules of accounting?',
    L('Personal account: debit the receiver, credit the giver.', 'Real account: debit what comes in, credit what goes out.', 'Nominal account: debit all expenses and losses, credit all incomes and gains.', 'Example: rent paid in cash of ₹5,000. Rent is nominal, so it is debited. Cash is real and goes out, so it is credited.'),
    L('- Prepare two more entries of your own, such as goods bought on credit and salary paid by bank.', '- You may also be asked the modern rules, based on assets, liabilities, capital, revenue and expenses.')],
  ['Trial balance and balance sheet', 'technical', 'Accounting and Finance', 'Beginner',
    'How is a trial balance different from a balance sheet?',
    L('A trial balance lists the closing balance of every ledger account to check that total debits equal total credits. It is an internal working statement.', 'A balance sheet shows assets, liabilities and capital on a given date. It is a final financial statement used by owners, banks and investors.', 'A trial balance that agrees does not prove the books are right. An entry left out completely, or posted to the wrong account of the same type, will not show.'),
    L('- Naming one error a trial balance does not reveal makes this answer stand out.')],

  /* --------------------------------------------------- Tips and mistakes */
  ['Build answers with the STAR method', 'tips', 'Answer Technique', 'Beginner',
    null, null,
    L('Use STAR for any question that starts with "Tell me about a time".', '1. Situation: one sentence of background.', '2. Task: what you had to achieve.', '3. Action: what you did, step by step. This is over half of the answer.', '4. Result: what happened, with a number if you have one, and what you learned.', '', 'Prepare five short stories: teamwork, a problem solved, a failure, a deadline and a time you took the lead. Between them they answer most behavioural questions.', '', 'Aim for 60 to 120 seconds. Time yourself in a practice session here.')],
  ['When you do not know the answer', 'tips', 'Answer Technique', 'Beginner',
    'What should you say when you do not know the answer to a technical question?',
    'I have not used that directly. From the name and from what I know about indexing, I would expect it to work like this... Could you tell me if I am on the right track? I would check the documentation to confirm.',
    L('- Take a few seconds. A short pause looks thoughtful.', '- Say what you do know that is close to the topic.', '- Say clearly when you are reasoning and not remembering.', '- Never invent a fact. Interviewers usually ask one more question about it.')],
  ['Technical round mistakes to avoid', 'common_mistakes', 'Technical Round', 'Intermediate',
    null, null,
    L('1. Starting to code before asking about inputs and limits.', '2. Working in silence. The interviewer is judging your thinking, not only the answer.', '3. Giving only the definition, with no example of your own.', '4. Forgetting empty, very large or repeated inputs.', '5. Arguing when given a hint. A hint is help, so use it.', '6. Listing a skill at the top of your resume that you last used two years ago.')]
];

/* title, type, category, level, recommended, summary, content */
const RESOURCES = [
  ['Resume bullet points: before and after', 'job_application', 'Resume & Applications', 'Beginner', 1,
    'Turn plain duty lines into short, specific points a recruiter remembers.',
    L('Recruiters spend very little time on a first look, so every line has to earn its place. A strong bullet has three parts: **an action, what you worked on, and the result**.',
      '', '## The pattern', 'Action verb + what you did + tool or method + result.',
      '', '## Before and after',
      '- Before: Worked on college website. **After:** Rebuilt the department notice page in HTML and CSS so it loads properly on phones.',
      '- Before: Responsible for event. **After:** Coordinated 12 volunteers for a two-day fest and closed the accounts within a week.',
      '- Before: Good knowledge of Excel. **After:** Built an Excel sheet with lookups and charts to track lab stock for one semester.',
      '', '## Useful action verbs', 'Built, designed, analysed, organised, tested, reduced, automated, presented, trained, documented.',
      '', '## Check every line',
      '1. Does it start with a verb?', '2. Could someone else on the team have written the same line? If yes, be more specific.', '3. Can you talk about it for two minutes?', '4. Is every number true?')],
  ['Email templates for every stage of hiring', 'communication', 'Communication', 'Beginner', 1,
    'Copy, fill in and send: application, follow-up, accepting an offer, and politely declining.',
    L('Replace everything in [square brackets] and read the email aloud once before you send it.',
      '', '## Applying for a role',
      '> Subject: Application for [Role] – [Your name], [Programme]', '> ', '> Dear [Name / Hiring Team],', '> ', '> I am a final-year [Programme] student at M.E.S Kalladi College, and I am applying for the [Role] position. In my project on [topic], I [one result that fits the role].', '> ', '> My resume is attached. I would be glad to share more details at a time that suits you.', '> ', '> Regards,', '> [Your name]', '> [Phone number]',
      '', '## Thank you after an interview', 'Send it the same day.',
      '> Subject: Thank you – [Role] interview', '> ', '> Dear [Name],', '> ', '> Thank you for your time today. I enjoyed learning about [something specific you discussed], and I am even more interested in the role. Please let me know if you need anything else from me.', '> ', '> Regards,', '> [Your name]',
      '', '## Asking about a result', 'Wait until the date they gave you has passed, or about a week if they gave none.',
      '> Subject: [Role] interview on [date] – request for an update', '> ', '> Dear [Name],', '> ', '> I hope you are well. I attended the [Role] interview on [date] and wanted to ask whether there is any update on the next steps. I remain very interested in the position.', '> ', '> Regards,', '> [Your name]',
      '', '## Accepting an offer',
      '> Subject: Acceptance of offer – [Role]', '> ', '> Dear [Name],', '> ', '> Thank you for the offer. I am happy to accept the position of [Role] and will join on [date]. Please let me know which documents to bring.', '> ', '> Regards,', '> [Your name]',
      '', '## Declining politely',
      '> Subject: Offer for [Role]', '> ', '> Dear [Name],', '> ', '> Thank you for the offer and for the time your team gave me. After careful thought, I have decided not to take it up. I wish you and the team well.', '> ', '> Regards,', '> [Your name]',
      '', 'For campus drives, speak to the placement cell before you decline an offer, and answer the offer in the portal as well.')],
  ['Build a LinkedIn profile recruiters can find', 'professional_dev', 'Online Presence', 'Beginner', 0,
    'What to fill in, in what order, and how to use it for 10 minutes a week.',
    L('## Set it up in this order',
      '1. **Photo:** a clear, recent head-and-shoulders picture with a plain background.', '2. **Headline:** what you study and what you want. For example: "BCA student | Python and SQL | Looking for data analyst roles".', '3. **About:** four or five lines on what you are learning, one project and what you are looking for.', '4. **Projects:** a title, two lines and a link for each.', '5. **Skills:** list only those you can discuss in an interview.', '6. **Web address:** shorten it in the public profile settings, then add it to your resume.',
      '', '## Ten minutes a week', '- Connect with classmates, seniors and people you meet at drives. Add a short note.', '- Post one thing you built or learned. Two or three sentences are enough.', '- Follow the companies that visit our campus.',
      '', '## A note to a senior',
      '> Hi [Name], I am a final-year [Programme] student at M.E.S Kalladi College. I saw that you work as a [Role]. Could I ask you two quick questions about how you prepared? Thank you.',
      '', '## Stay safe', 'A real employer does not ask for money, an OTP or bank details to give you a job. If a message does, stop and tell the placement cell.')],
  ['Aptitude: percentages, averages and ratio', 'aptitude', 'Aptitude', 'Beginner', 1,
    'The three topics behind most quantitative questions, each with a worked example.',
    L('## Percentages', 'Learn the common fractions: 1/8 = 12.5%, 1/6 = 16.67%, 1/3 = 33.33%, 3/8 = 37.5%.',
      '**Example:** A price rises by 20% and then falls by 20%. What is the change overall?', 'Take 100. After the rise it is 120. A 20% fall on 120 is 24, so it becomes 96. **Overall it falls by 4%.**',
      'Shortcut: an equal rise and fall of x% always gives a loss of x²/100 per cent.',
      '', '## Averages', 'Work with the total: total = average × number of items.',
      '**Example:** The average of 10 marks is 45. One mark of 81 is removed. What is the new average?', 'Total = 450. Without 81 it is 369, shared by 9. **The new average is 41.**',
      '', '## Ratio', 'Turn the ratio into parts.',
      '**Example:** ₹7,200 is shared between A, B and C in the ratio 2 : 3 : 4. What does B get?', 'There are 9 parts, so one part is ₹800. **B gets 3 × 800 = ₹2,400.**',
      '', '## Try these', '1. 15% of a number is 48. What is the number?', '2. A shirt marked ₹800 is sold at a 25% discount. What is the selling price?', '3. Two numbers are in the ratio 5 : 7 and add up to 96. What is the larger number?',
      '', '**Answers:** 320, ₹600 and 56.')],
  ['Aptitude: time and work, speed and distance', 'aptitude', 'Aptitude', 'Intermediate', 0,
    'Two methods that solve most questions quickly, with worked examples and practice.',
    L('## Time and work: use total units', 'Choose the LCM of the days as the total work.',
      '**Example:** A finishes a job in 12 days and B in 18 days. How long do they take together?', 'LCM = 36 units. A does 3 units a day and B does 2, so together they do 5. **36 ÷ 5 = 7.2 days.**',
      '', '## Speed, time and distance', '- Distance = speed × time.', '- km/h to m/s: multiply by 5/18. m/s to km/h: multiply by 18/5.', '- Moving towards each other: add the speeds. Same direction: subtract them.',
      '**Example:** A 150 m train runs at 54 km/h. How long does it take to pass a pole?', '54 km/h = 15 m/s. **150 ÷ 15 = 10 seconds.** To cross a platform, add its length to the train\'s length.',
      '', '## Average speed', 'For equal distances, average speed = 2ab / (a + b), not the simple average.',
      '**Example:** You go at 40 km/h and return at 60 km/h. The average is 4800 / 100 = **48 km/h**.',
      '', '## Try these', '1. A does a job in 10 days and B in 15. How long together?', '2. A 200 m train crosses a 100 m platform at 72 km/h. How long does it take?',
      '', '**Answers:** 6 days and 15 seconds.')],
  ['Group discussion: useful phrases and a two-week plan', 'gd_tips', 'Communication', 'Beginner', 0,
    'What to say when you want to enter, agree, disagree or sum up, and how to practise.',
    L('## Entering the discussion', '- "I would like to add a point to what was just said."', '- "Could we look at this from the customer\'s side?"',
      '', '## Agreeing and disagreeing', '- "I agree, and one more example is..."', '- "I see it differently, because..."', '- "That is true in cities. In smaller towns the picture may change."',
      '', '## Helping the group', '- "We have not heard from everyone yet. What do you think?"', '- "We have two minutes left. Shall we agree on the main points?"',
      '', '## Summing up', 'Give both sides fairly, then the point most people agreed on. Do not add a new argument.',
      '', '## What assessors usually notice', '- Clear points with an example', '- Listening, and building on what others say', '- Calm behaviour when someone disagrees',
      '', '## Two-week plan', '1. Days 1 to 4: read one news topic a day and write three points for and three against.', '2. Days 5 to 9: speak for one minute on each topic and record yourself.', '3. Days 10 to 14: hold a 10-minute discussion with five or six friends, and ask one person to observe and give feedback.')],
  ['SQL quick revision for interviews', 'technical', 'Computer Science', 'Intermediate', 1,
    'The queries that come up most often, on one page.',
    L('Examples use students(id, name, dept, cgpa) and applications(id, student_id, status).',
      '', '## Order in which a query runs', 'FROM and JOIN, WHERE, GROUP BY, HAVING, SELECT, ORDER BY, then LIMIT. That is why WHERE cannot use COUNT(*) but HAVING can.',
      '', '## Count per group', '> SELECT dept, COUNT(*) AS total', '> FROM students', '> GROUP BY dept', '> HAVING COUNT(*) > 10;',
      '', '## Students who have not applied', '> SELECT s.name', '> FROM students s', '> LEFT JOIN applications a ON a.student_id = s.id', '> WHERE a.id IS NULL;',
      '', '## Second-highest value', '> SELECT MAX(cgpa) FROM students', '> WHERE cgpa < (SELECT MAX(cgpa) FROM students);',
      '', '## Find duplicates', '> SELECT name, COUNT(*)', '> FROM students', '> GROUP BY name', '> HAVING COUNT(*) > 1;',
      '', '## Differences to know', '- **DELETE** removes chosen rows, **TRUNCATE** empties the table, **DROP** removes the table itself.', '- **UNION** removes duplicate rows, **UNION ALL** keeps them and is faster.', '- **WHERE** filters rows, **HAVING** filters groups.', '- NULL is not equal to anything, so use IS NULL and not = NULL.')],
  ['Excel skills employers ask freshers for', 'technical', 'Office Skills', 'Beginner', 0,
    'For commerce, management and office roles: the functions and habits worth practising.',
    L('## Formulas to know', '- **SUMIF and COUNTIF:** add or count rows that match a condition.', '- **IF:** show one result or another.', '- **XLOOKUP or VLOOKUP:** bring a value from another table. XLOOKUP needs a recent version of Excel.', '- **TRIM:** remove extra spaces from pasted text.',
      '', '## Examples to type', '> =SUMIF(B2:B50, "Paid", C2:C50)', '> =IF(D2>=40, "Pass", "Fail")', '> =VLOOKUP(A2, Prices!A:C, 3, FALSE)',
      'In VLOOKUP, FALSE asks for an exact match. Leaving it out is a common cause of wrong results.',
      '', '## Beyond formulas', '1. Turn data into a table with Ctrl + T, so filters and totals follow it.', '2. Make a PivotTable to summarise sales by month or person.', '3. Use $ to fix a cell when you copy a formula, as in $B$1.', '4. Freeze the top row in long sheets.',
      '', '## Practise with a small project', 'Record one month of your own expenses. Add categories, a PivotTable by category and one chart. You can then describe real work in an interview.')],
  ['Understand your offer letter', 'article', 'Offers and Joining', 'Beginner', 0,
    'CTC and take-home pay, bond, notice period and probation, explained before you sign.',
    L('## CTC is not your monthly salary', 'CTC (cost to company) is everything the employer spends on you in a year. It can include provident fund, gratuity, insurance and bonuses. What reaches your bank account is lower.', 'Ask for a **salary breakup** and look for: fixed pay, variable pay, employer contributions and one-time payments.',
      '', '## Terms to check', '- **Variable pay:** paid only if targets are met.', '- **Probation:** a trial period, often with a shorter notice period.', '- **Notice period:** how long you must work after resigning.', '- **Service agreement or bond:** the length, and any amount payable if you leave early.', '- **Joining date and location:** and whether either may change.',
      '', '## Questions you may ask', '1. What will my approximate monthly take-home pay be?', '2. When is variable pay given, and on what basis?', '3. Is there a service agreement, and may I read it before joining?',
      '', '## Before you accept', '- Read every page, including the annexures.', '- Check the spelling of your name, the role and the package.', '- Do not pay anyone to receive or confirm an offer.', '- Ask the placement cell about anything unclear. Terms differ between companies, so go by your own letter and not by a friend\'s.')],
  ['Better spoken English in 15 minutes a day', 'communication', 'Communication', 'Beginner', 0,
    'A simple daily routine for students who understand English but hesitate to speak.',
    L('Fluency comes from speaking often, not from learning more grammar rules. You do not need a special accent; you need to be clear.',
      '', '## The daily routine', '1. **5 minutes:** read a short news item aloud, slowly.', '2. **5 minutes:** close it and explain it in your own words. Record yourself.', '3. **5 minutes:** listen once. Note one thing to improve and say that part again.',
      '', '## Phrases that give you time', '- "That is a good question. Let me think for a moment."', '- "Do you mean...?"', '- "Could you please repeat the last part?"',
      '', '## Common fixes', '- Say "I have completed my degree", not "I have been completed my degree".', '- Say "I have a doubt about this" less often. "I have a question about this" is clearer outside India.', '- Use short sentences. Two short ones are better than one long one that gets lost.',
      '', '## Each week', 'Practise with one friend for 20 minutes. One asks interview questions and the other answers, then swap.')],
  ['Your first 30 days at work', 'professional_dev', 'Offers and Joining', 'Beginner', 0,
    'Small habits that help new joiners earn trust early.',
    L('## Before you join', '- Collect your documents: mark lists, ID proof, photographs and the signed offer letter.', '- Know your route, reporting time and contact person.',
      '', '## Week 1: listen', '- Write down names, tools and who to ask for what.', '- Ask your lead: "What would a good first month look like?"',
      '', '## Weeks 2 and 3: take small tasks', '1. Repeat the task back in your own words before you start.', '2. Ask for the deadline if none is given.', '3. When stuck, try for 30 minutes, then ask and show what you tried.', '4. Report delays early. A problem shared on Tuesday is easier than one found on Friday.',
      '', '## Week 4: ask for feedback', '> I have finished my first month. What is one thing I am doing well, and one thing I should change?',
      '', '## Habits to keep', '- Reply to messages, even if only to say when you will answer properly.', '- Do not share company files or screens outside work.', '- Keep a simple list of what you finish. It helps at review time.')]
];

/* One marker per set, so a new set can be added later without repeating the old ones. */
const SETS = [
  { action: 'career_library_seeded', guides: GUIDES, resources: RESOURCES },
  { action: 'career_library_2_seeded', guides: more.GUIDES, resources: more.RESOURCES }
];

function addSet({ action, guides, resources }, author) {
  const added = { guides: 0, resources: 0 };
  const guideExists = db.prepare('SELECT 1 FROM interview_guides WHERE title = ? COLLATE NOCASE');
  const addGuide = db.prepare(`
    INSERT INTO interview_guides (title, guide_type, category, difficulty, question, sample_answer, content,
                                  status, is_visible, publish_at, created_by, updated_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'published', 1, datetime('now'), ?, ?)`);
  for (const g of guides) {
    if (guideExists.get(g[0])) continue;
    addGuide.run(...g, author, author);
    added.guides += 1;
  }

  const resourceExists = db.prepare('SELECT 1 FROM career_resources WHERE title = ? COLLATE NOCASE');
  const addResource = db.prepare(`
    INSERT INTO career_resources (title, content_type, category, skill_level, is_recommended, summary, content,
                                  resource_format, status, is_visible, publish_at, created_by, updated_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'Article', 'published', 1, datetime('now'), ?, ?)`);
  for (const r of resources) {
    if (resourceExists.get(r[0])) continue;
    addResource.run(...r, author, author);
    added.resources += 1;
  }

  db.prepare(`INSERT INTO officer_activity_logs (actor_id, actor_role, action, entity_type, entity_id, summary)
              VALUES (NULL, 'system', ?, 'career_library', NULL, ?)`)
    .run(action, `Added a career library set: ${added.guides} interview guides and ${added.resources} career resources`);
  return added;
}

/** Returns what was added for each new set; an empty list when there was nothing to do. */
function ensureCareerLibrarySeeded() {
  const seen = db.prepare('SELECT 1 FROM officer_activity_logs WHERE action = ?');
  const due = SETS.filter(s => !seen.get(s.action));
  if (!due.length) return [];
  const author = db.prepare("SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1").get()?.id || null;
  return db.transaction(() => due.map(s => addSet(s, author)))();
}

module.exports = { ensureCareerLibrarySeeded, SETS };
