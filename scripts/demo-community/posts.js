'use strict';
/**
 * Demo posts for every MESKC CONNECT channel. People are student numbers:
 * 1 is student1@meskc.ac.in. "@{9}" in a text names that student.
 *   day, t    days ago and the time in India
 *   likes     how many like it; saves: how many save it, saved: who surely does
 *   comments  [student, minutes later, text, { re: index it answers, helpful, likes }]
 */
module.exports = [
  /* ---------------------------------------------------------- general */
  { k: 'hello', by: 22, ch: 'general', day: 10, t: '10:05', title: 'Say hello and tell us what you are learning', tags: ['introductions'], likes: 14, saves: 1,
    body: 'We come from many departments and most of us have never talked. Write your name, your department and one thing you are learning this month.\n\nI will start: Athira, Business Administration, learning to make simple app screens in Figma.',
    comments: [
      [1, 18, 'Fathima from Statistics. I am learning how to turn survey data into charts that people understand at first look.', { likes: 5 }],
      [18, 41, 'Sahal, also Statistics. Working through pandas, slowly.', { likes: 3 }],
      [41, 95, 'Anagha from Forensic Science. I am learning Excel properly, because half of our lab work ends in a table.', { likes: 6 }],
      [14, 130, 'Sneha, Journalism. Trying to write shorter sentences. This is one of them.', { likes: 9 }],
      [27, 210, 'Rashid, Data Science. Learning React by breaking it every day.', { likes: 4 }]
    ] },
  { k: 'library', by: 6, ch: 'general', day: 7, t: '13:20', title: 'Where do you study best on campus?', tags: ['campuslife'], likes: 9, saved: [],
    body: 'Exams are close and the usual places are full after lunch. Where do you go when you need two quiet hours?',
    poll: { options: ['Library reading room', 'Department lab', 'An empty classroom', 'Outside, under the trees', 'I study at home'], days: 20, votes: { 0: 9, 1: 4, 2: 5, 3: 3, 4: 4 } },
    comments: [
      [25, 25, 'Library before 10 in the morning. After that you need luck to find a chair.', { likes: 4 }],
      [5, 60, 'The lab is quiet, but you end up fixing other people\'s laptops.', { likes: 7 }]
    ] },
  { k: 'lost', by: 28, ch: 'general', day: 2, t: '15:40', title: 'Found: blue water bottle in the seminar hall', likes: 5,
    body: 'It was on the second row after the afternoon session. I gave it to the office. If it is yours, tell them what is written on the bottom.',
    comments: [[20, 35, 'That is mine, thank you! I was looking everywhere.', { likes: 3 }]] },

  /* ---------------------------------------------------------- careers */
  { k: 'intro', by: 5, ch: 'careers', day: 9, t: '11:30', title: 'How do you answer "Tell me about yourself"?', tags: ['interview', 'placement'], likes: 13, saves: 6, saved: [1, 2],
    body: 'I practised this in the mock interview section and my answer ran for four minutes. How long should it be, and what do you leave out?',
    comments: [
      [21, 22, 'Keep it to about 90 seconds. What you study, one thing you built or did, and why this job. Everything else is for the questions after that.', { helpful: true, likes: 9 }],
      [1, 47, 'Record yourself once on your phone. I found out that I said "basically" eleven times.', { likes: 8 }],
      [3, 80, 'Leave out school marks unless they ask. They already have your resume.', { likes: 4 }],
      [5, 96, '@{21} that structure helped. My second try was 80 seconds.', { re: 0, likes: 2 }]
    ] },
  { k: 'resume', by: 33, ch: 'careers', day: 6, t: '19:10', title: 'One page or two pages for a resume?', tags: ['resume'], likes: 8, saves: 2, saved: [1],
    body: 'I have two small projects, one internship and a few certificates. It becomes a page and a half. Do I cut it or let it run over?',
    poll: { options: ['One page, always', 'Two pages if the content is good', 'Depends on the job'], days: 15, votes: { 0: 11, 1: 3, 2: 6 } },
    comments: [
      [23, 30, 'Cut the certificates to the three that match the job. That alone usually brings it to one page.', { helpful: true, likes: 6 }],
      [4, 75, 'The resume check on the portal tells you which lines are weak. Remove those first.', { likes: 5 }],
      [25, 140, 'I went for one page. It was painful, but it reads better now.', { likes: 2 }]
    ] },
  { k: 'offcampus', by: 15, ch: 'careers', day: 3, t: '12:15', title: 'Commerce students: which skills did you add beside the degree?', tags: ['commerce', 'skills'], likes: 7, saves: 2,
    body: 'I am in Commerce and most job posts ask for Excel, Tally and "good communication". What else made a difference for you?',
    comments: [
      [2, 40, 'Power BI. A small sales dashboard is easy to show in an interview, and people remember it.', { likes: 5 }],
      [10, 85, 'Advanced Excel first: pivot tables, lookups and conditional formatting. Learn those three well.', { helpful: true, likes: 6 }],
      [28, 120, 'Basic SQL. It took me two weeks and it is in many analyst job posts.', { likes: 3 }]
    ] },

  /* ---------------------------------------------------------- projects */
  { k: 'gitteam', by: 27, ch: 'projects', day: 8, t: '16:00', title: 'Three Git rules that saved our team project', tags: ['git', 'teamwork'], likes: 15, saves: 8, saved: [1, 2], link: 'https://git-scm.com/book/en/v2',
    body: 'We lost a day of work to a bad merge, so we agreed on this:\n\n1. Nobody works on main. One branch for one task.\n2. Pull before you start and before you push.\n3. Small commits with a message that says why.\n\nThe free Pro Git book explains the rest. Chapters 2 and 3 are enough to begin.',
    comments: [
      [9, 20, 'Rule 2 would have saved us last week.', { likes: 4 }],
      [47, 55, 'I would add: ask one person to read your change before it goes in. It catches silly mistakes.', { likes: 7 }],
      [1, 70, 'We follow this for the bus tracker now. Thank you!', { likes: 3 }]
    ] },
  { k: 'mapquestion', by: 1, ch: 'projects', day: 6, t: '10:20', title: 'Showing a moving bus on a map without a paid service?', tags: ['javascript', 'maps'], likes: 9, saves: 3, saved: [9],
    body: 'For our bus tracker we need a map that works in the browser and a marker that moves every few seconds. We have no budget. What would you use?',
    comments: [
      [27, 33, 'Leaflet with OpenStreetMap tiles. Free, light, and moving a marker is one line: marker.setLatLng([lat, lng]). Read the tile usage policy before you publish it.', { helpful: true, likes: 8 }],
      [47, 64, 'Send only the new position over a socket, not the whole page. It feels much smoother.', { likes: 5 }],
      [1, 90, 'Leaflet works. The marker moved across Mannarkkad on the first evening!', { re: 0, likes: 6 }]
    ] },

  /* ----------------------------------------------------- cybersecurity */
  { k: 'passwords', by: 23, ch: 'cybersecurity', day: 9, t: '18:45', title: 'Check these five things on your accounts tonight', tags: ['security', 'passwords'], likes: 12, saves: 7, saved: [1], link: 'https://owasp.org/www-project-top-ten/',
    body: '1. A different password for your email than for everything else.\n2. Two-step verification on email and banking.\n3. A recovery phone number that is still yours.\n4. Old apps with access to your account: remove them.\n5. Your screen locks by itself.\n\nIf you build websites, read the OWASP Top 10 as well. It lists the mistakes that attackers look for first.',
    comments: [
      [41, 38, 'Number 4 surprised me. I had nineteen apps in that list.', { likes: 8 }],
      [42, 72, 'A password manager makes number 1 easy. You only remember one long sentence.', { likes: 5 }],
      [7, 160, 'My recovery number was from class 10. Fixed now, thanks.', { likes: 3 }]
    ] },
  { k: 'labs', by: 42, ch: 'cybersecurity', day: 4, t: '20:10', title: 'Legal places to practise web security', tags: ['security', 'practice'], likes: 10, saves: 6, saved: [2], link: 'https://portswigger.net/web-security',
    body: 'Never test on a site that did not give you permission, not even the college website. These labs are made for practice: PortSwigger Web Security Academy is free and starts from zero. Do the SQL injection labs first, then cross-site scripting.',
    comments: [
      [23, 26, 'Good that you wrote the first line. Permission first, always.', { likes: 7 }],
      [5, 58, 'Is it fine for someone who knows only basic HTML?', {}],
      [42, 71, 'Yes. Learn how a form sends data first, then the labs make sense.', { re: 1, likes: 3 }]
    ] },

  /* ------------------------------------------------------------- ai-ml */
  { k: 'dataset', by: 2, ch: 'ai-ml', day: 8, t: '09:40', title: 'Which dataset should a beginner start with?', tags: ['machinelearning', 'python'], likes: 11, saves: 5, saved: [1],
    body: 'I finished the Python basics and want to train my first model this month. The Iris set feels too small. What did you start with, and why?',
    comments: [
      [18, 24, 'Titanic. It is small, a little messy, and there are many explanations online. You learn cleaning, not only training.', { helpful: true, likes: 9 }],
      [3, 50, 'House prices, if you like regression. Start with only five columns.', { likes: 4 }],
      [6, 88, 'Use something you know. I used my own electricity bills and learned more than from any famous dataset.', { likes: 6 }],
      [2, 115, 'Starting with Titanic tonight. Thank you all.', { re: 0, likes: 1 }]
    ] },
  { k: 'sklearn', by: 3, ch: 'ai-ml', day: 5, t: '17:30', title: 'Split your data before you scale it', tags: ['machinelearning', 'tips'], likes: 12, saves: 7, saved: [1, 2], link: 'https://scikit-learn.org/stable/common_pitfalls.html',
    body: 'My model scored 98% and I was very proud for one evening. Then I saw that I had scaled the whole dataset before splitting it, so the test set had leaked into training.\n\nSplit first. Fit the scaler on the training part only. This page from scikit-learn shows the right order, and a Pipeline does it for you.',
    comments: [
      [18, 31, 'This should be the first page of every course.', { likes: 5 }],
      [8, 66, 'What was the score after the fix?', { likes: 1 }],
      [3, 74, '84%. Less proud, more honest.', { re: 1, likes: 11 }],
      [6, 150, 'I checked my notebook and had the same mistake. Thank you for writing this.', { likes: 4 }]
    ] },
  { k: 'aiuse', by: 32, ch: 'ai-ml', day: 1, t: '18:20', title: 'How do you use AI tools for study?', tags: ['ai', 'study'], likes: 8,
    body: 'Choose everything that applies. I am curious what is normal here.',
    poll: { options: ['To explain a topic', 'To find mistakes in my code', 'To summarise notes', 'To practise questions', 'I do not use them'], days: 14, multiple: true, votes: { 0: 10, 1: 8, 2: 5, 3: 6, 4: 2 } },
    comments: [
      [14, 44, 'To ask me questions, not to give me answers. It works better before an exam.', { likes: 6 }],
      [33, 90, 'I check every number it gives me. Two of five were wrong last time.', { likes: 7 }]
    ] },

  /* ----------------------------------------------------- academic help */
  { k: 'joins', by: 20, ch: 'academic-help', day: 7, t: '20:30', title: 'SQL joins on one page', tags: ['sql', 'notes'], likes: 16, saves: 11, saved: [1, 2], files: ['sql-joins-one-page.pdf'],
    body: 'I made this for our lab exam. It shows the same two small tables with INNER, LEFT, RIGHT and FULL join, so you can see which rows stay. Tell me if you find a mistake.',
    comments: [
      [28, 19, 'The LEFT JOIN example finally made it clear for me.', { likes: 5 }],
      [21, 54, 'Good sheet. Note for the lab: MySQL has no FULL JOIN, you combine a LEFT and a RIGHT join with UNION.', { helpful: true, likes: 8 }],
      [1, 102, 'Printed it and put it on the wall.', { likes: 4 }]
    ] },
  { k: 'ztest', by: 1, ch: 'academic-help', day: 4, t: '09:15', title: 'When do I use a t-test instead of a z-test?', tags: ['statistics', 'exam'], likes: 7, saves: 3,
    body: 'My notes give two different rules. One says "small sample", the other says "unknown standard deviation". Which one do I write in the exam?',
    comments: [
      [18, 28, 'The unknown population standard deviation is the real reason. You estimate it from the sample, so you use t. With a large sample the two give nearly the same result, which is where the "small sample" rule comes from.', { helpful: true, likes: 9 }],
      [8, 61, 'Write both sentences in that order. The first gets the marks, the second shows that you understood it.', { likes: 5 }],
      [1, 80, 'That is the clearest explanation I have read. Thank you @{18}!', { re: 0, likes: 3 }]
    ] },
  { k: 'physics', by: 23, ch: 'academic-help', day: 1, t: '11:05', title: 'Study group for semester exams, any department', tags: ['studygroup'], likes: 6, saves: 1, saved: [],
    body: 'I plan to sit in the library every weekday from 3 to 5 until the exams. No teaching, just quiet work and a tea break at 4. Join when you can.',
    comments: [
      [3, 27, 'I am in, from tomorrow.', { likes: 2 }], [11, 49, 'Tea break is the important part. Count me in on Tuesdays and Thursdays.', { likes: 5 }],
      [25, 77, 'Coming on Wednesday with two people from Commerce.', { likes: 2 }]
    ] },

  /* ------------------------------------------------------- internships */
  { k: 'firstinternship', by: 21, ch: 'internships', day: 8, t: '12:45', title: 'What I wish I knew before my first internship', tags: ['internship'], likes: 14, saves: 7, saved: [1, 2],
    body: 'Ask questions in the first week, when everybody expects it. By the third week it feels harder.\n\nKeep a small diary: what you did, what you learned, who helped. It becomes your report and half of your resume.\n\nAsk for one task that you finish alone. You need something to talk about later.',
    comments: [
      [4, 36, 'The diary idea is great. I could not remember my first month when I wrote my report.', { likes: 6 }],
      [22, 82, 'How did you find the internship?', {}],
      [21, 99, 'I wrote to eight small companies nearby with a short message and one project link. Two answered.', { re: 1, likes: 8 }],
      [42, 170, 'Small companies let you do more. I agree with that.', { likes: 2 }]
    ] },
  { k: 'aptitude', by: 4, ch: 'internships', day: 5, t: '08:50', title: '20 minutes of aptitude practice each morning: who joins?', tags: ['aptitude', 'placement'], likes: 11, saves: 3, saved: [1],
    body: 'I take one short test in Online Assessment every morning before class and note only the questions I got wrong. After two weeks, percentages stopped scaring me.\n\nLet us post our wrong questions here and solve them together.',
    comments: [
      [10, 25, 'Joining. Time and work is my weak topic.', { likes: 2 }],
      [1, 40, 'Me too. Here is mine from today: a shirt is sold at a 20% loss for 480. What was the cost price?', { likes: 3 }],
      [4, 52, '600. The 480 is 80% of the cost price.', { re: 1, helpful: false, likes: 5 }],
      [8, 130, 'I like this. Same time tomorrow?', { likes: 1 }]
    ] },
  { k: 'briefing', by: 25, ch: 'internships', day: 0, t: '09:30', title: 'Questions for the Placement Season Briefing on 5 January?', tags: ['placement'], likes: 6,
    body: 'The briefing is in the Events section. I would like to collect our questions so that we do not all ask the same thing. Mine: does a pending backlog stop me from applying to every drive, or only to some?',
    comments: [
      [15, 40, 'How many drives can we apply to at the same time?', { likes: 3 }],
      [3, 95, 'Each drive shows its own backlog rule on its page, so look there first. I would still ask how strictly it is applied.', { likes: 4 }]
    ] },

  /* -------------------------------------------------------- innovation */
  { k: 'waste', by: 8, ch: 'innovation', day: 6, t: '15:15', title: 'Idea: swap used textbooks inside the college', tags: ['startup', 'sustainability'], likes: 13, saves: 2,
    body: 'Every June we buy books that somebody else no longer needs. What if each department had one shelf and a simple list online: who has it, who needs it, no money involved?\n\nIs this a project, or only a shelf with a register? I honestly do not know.',
    comments: [
      [22, 29, 'Start with the shelf. If people use it for a month, then build the list.', { helpful: true, likes: 10 }],
      [20, 55, 'We built a notes exchange last month. You can reuse the list and the search from it.', { likes: 6 }],
      [33, 80, 'I have eleven books to give away right now.', { likes: 4 }]
    ] },
  { k: 'hackathon', by: 11, ch: 'innovation', day: 3, t: '17:45', title: 'Campus Hackathon: what problem in our town would you solve?', tags: ['hackathon', 'ideas'], likes: 12, saves: 3, saved: [1],
    body: '"Build for Your Town" is on 22 January. Before we form teams, let us collect problems, not solutions. What annoys you every week in Mannarkkad?',
    comments: [
      [1, 21, 'Nobody knows when the bus comes. That is why we started the tracker.', { likes: 7 }],
      [27, 48, 'Finding a blood donor. People forward the same message in twenty groups and it is a week old.', { likes: 9 }],
      [14, 83, 'Shops that are closed when the map says that they are open.', { likes: 5 }],
      [33, 125, 'Farmers sell without knowing the price in the next market.', { likes: 8 }]
    ] },

  /* ---------------------------------------------------------- showcase */
  { k: 'firstdash', by: 28, ch: 'showcase', day: 5, t: '14:00', title: 'My first Power BI dashboard is finished', tags: ['powerbi', 'achievement'], likes: 17, saves: 2, files: ['department-library-dashboard.png'],
    body: 'I used made-up numbers for a department library: loans by month, the most borrowed subjects and late returns. It took three weekends, and one of them was only for choosing colours.\n\nNext I want to try it with real data.',
    comments: [
      [2, 30, 'Clean work. The late returns chart tells the story at once.', { likes: 4 }],
      [1, 62, 'I like that you kept it to three charts.', { likes: 3 }],
      [10, 110, 'Which visual did you use for the subjects?', {}],
      [28, 128, 'A plain bar chart, sorted. I tried a pie first and nobody could read it.', { re: 2, likes: 6 }]
    ] },
  { k: 'speech', by: 14, ch: 'showcase', day: 2, t: '19:30', title: 'I spoke in front of 60 people and did not run away', tags: ['achievement', 'publicspeaking'], likes: 19,
    body: 'Two months ago I could not finish a sentence in front of my class. I used the soft skills practice every other evening and today I presented our department magazine.\n\nMy hands were shaking. Nobody noticed. If you are afraid of this, start with two minutes in front of a friend.',
    comments: [
      [32, 15, 'Congratulations! It was a good talk, and we really did not notice.', { likes: 5 }],
      [1, 38, 'This makes me want to try. Well done, Sneha!', { likes: 4 }],
      [7, 70, 'Two minutes in front of a friend. I am writing that down.', { likes: 3 }]
    ] },
  { k: 'login', by: 9, ch: 'showcase', day: 0, t: '12:10', title: 'The login page of our bus tracker works', tags: ['achievement', 'fullstack'], likes: 11,
    body: 'It took me three tries. If you are building one too: the part about sessions gets clear when you draw it on paper, who sends what and who keeps what.',
    comments: [
      [47, 22, 'Congratulations! Now help me with the map page.', { likes: 4 }],
      [1, 45, 'Well deserved. I tried to break it for ten minutes and could not.', { likes: 5 }],
      [11, 130, 'Great. Did you store the passwords with bcrypt?', {}],
      [9, 141, 'Yes, never as plain text.', { re: 2, likes: 3 }]
    ] },

  /* ----------------------------------------- student1's own discussions */
  { k: 'questions', by: 1, ch: 'careers', day: 2, t: '10:40', title: 'My list of 25 interview questions, free to use', tags: ['interview', 'resources'], likes: 15, saves: 9, saved: [2], files: ['25-interview-questions.txt'],
    body: 'I wrote down every question from my mock interviews and sorted them: about you, about your project, about teamwork, and what you can ask at the end. Answer them aloud, not in your head.\n\nWhich question is missing?',
    comments: [
      [5, 23, '"Tell me about a time you failed." I get that one every time.', { likes: 6 }],
      [25, 51, 'Thank you. The questions to ask at the end are the most useful part for me.', { helpful: true, likes: 4 }],
      [23, 115, 'Maybe "Explain your project to someone who is not from your department".', { likes: 7 }]
    ] },
  { k: 'evening', by: 1, ch: 'general', day: 0, t: '17:20', title: 'Which evening suits you for a weekly project demo?', tags: ['demo', 'projects'], likes: 7,
    body: 'Fifteen minutes, one team shows what works and what does not. No slides needed. Vote and I will book a room for January.',
    poll: { options: ['Tuesday', 'Wednesday', 'Thursday', 'Friday'], days: 10, votes: { 0: 3, 1: 6, 2: 4, 3: 2 } },
    comments: [
      [47, 18, 'Wednesday. Friday evening everyone is on the bus home.', { likes: 4 }],
      [20, 44, 'We can go first and show the notes exchange.', { likes: 3 }]
    ] },

  /* ------------------------------------------------- shares of a post */
  { k: 'share1', by: 42, share: 'joins', ch: 'academic-help', day: 5, t: '21:00', body: 'For everyone in our lab batch: read this before Monday.', likes: 5 },
  { k: 'share2', by: 1, share: 'firstinternship', ch: 'careers', day: 7, t: '18:10', body: 'Read this if you start an internship in summer. The diary part is worth it.', likes: 6 }
];
