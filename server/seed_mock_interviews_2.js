'use strict';
/**
 * Second set for the AI mock interviews: two new categories for non-IT and
 * analytics students, and more questions for the first four. Added once
 * (marked in officer_activity_logs), so staff edits and deletions stay.
 *
 * Question: [topic, difficulty, question, [points a good answer covers], [follow-ups], model answer]
 */
const db = require('./db');

const CATEGORIES = [
  {
    name: 'Data Analytics Interview', slug: 'data-analytics-interview', icon: '📊', sort_order: 5,
    description: 'Statistics, SQL for analysis, data cleaning, charts and explaining results to a team.',
    subtopics: ['Statistics basics', 'SQL for analysis', 'Data cleaning', 'Charts and dashboards', 'Explaining results']
  },
  {
    name: 'Business and Finance Interview', slug: 'business-finance-interview', icon: '💼', sort_order: 6,
    description: 'Accounting, tax, banking, sales, marketing and spreadsheets for commerce, management and arts students.',
    subtopics: ['Accounting basics', 'Tax and GST', 'Banking and finance', 'Sales and customers', 'Marketing', 'Spreadsheets']
  }
];

const QUESTIONS = {
  'Data Analytics Interview': [
    ['Statistics basics', 'Beginner', 'What is the difference between the mean, the median and the mode? When would you prefer the median?',
      ['Mean is the sum divided by the number of values', 'Median is the middle value when sorted', 'Mode is the most frequent value', 'Median is better with outliers or skewed data such as salaries'],
      ['A team has nine salaries near Rs. 30,000 and one of Rs. 5 lakh. Which average would you report, and why?'],
      'The mean is the total divided by the count, the median is the middle value after sorting, and the mode is the most common value. I prefer the median when there are outliers. For example, one very high salary pulls the mean up, but the median still shows what a typical person earns.'],
    ['Data cleaning', 'Beginner', 'You receive a spreadsheet with missing values and duplicate rows. What do you do before you analyse it?',
      ['Look at the data and count missing values', 'Find out why values are missing', 'Remove or fill missing values with a reason', 'Remove duplicate rows using a unique key', 'Keep the original file and note every change'],
      ['When would filling a missing value with the average be a bad idea?'],
      'First I keep a copy of the original and count the missing and duplicate rows. Then I find out why values are missing. If only a few rows are affected I may remove them; otherwise I fill them with a sensible value such as the median and note it. I remove duplicates using a unique key such as roll number, and I write down each change so that others can repeat my work.'],
    ['Charts and dashboards', 'Beginner', 'Which chart would you use to show monthly sales for a year, and which to compare sales between five shops? Why?',
      ['Line chart for a trend over time', 'Bar chart to compare categories', 'Clear title, labels and units', 'Axis starts at zero for bars so the comparison is fair'],
      ['Why is a pie chart a poor choice when there are ten categories?'],
      'I would use a line chart for monthly sales because it shows the trend over time. To compare five shops I would use a bar chart, because lengths are easy to compare. I would start the bar axis at zero, and add a clear title, labels and units.'],
    ['SQL for analysis', 'Intermediate', 'Explain the difference between WHERE and HAVING, and describe a query that finds departments with an average score above 70.',
      ['WHERE filters rows before grouping', 'HAVING filters groups after GROUP BY', 'GROUP BY department', 'Use AVG(score) > 70 in HAVING'],
      ['How would you leave out students who did not attend before the average is calculated?'],
      'WHERE filters rows before they are grouped, while HAVING filters the groups. For this question I would select the department and AVG(score), use GROUP BY department, and add HAVING AVG(score) > 70. To leave out absent students I would add a WHERE condition, because that has to happen before grouping.'],
    ['Statistics basics', 'Intermediate', 'What does it mean to say that correlation is not causation? Give an example.',
      ['Correlation means two things change together', 'Causation means one thing makes the other happen', 'A third factor can explain both', 'An experiment or controlled test is needed to show cause'],
      ['How could a company test whether a discount really caused more sales?'],
      'Correlation means that two values move together; causation means that one makes the other happen. For example, ice cream sales and drowning both rise in summer, but the hot weather explains both. To show a cause I would run a controlled test, such as giving a discount to one random group and comparing it with another group.'],
    ['Explaining results', 'Intermediate', 'How would you explain an analysis to a manager who does not know statistics?',
      ['Start with the main finding or recommendation', 'Use simple words instead of technical terms', 'Show one clear chart', 'Say how sure you are and what the limits are', 'Suggest a next step'],
      ['What would you do if the manager disagreed with your result?'],
      'I would start with the main finding and what I suggest, in one sentence. Then I would show one simple chart that supports it and explain it in plain words. I would also say how sure I am and what the data does not cover, and finish with a next step. Details can stay in an appendix.'],
    ['SQL for analysis', 'Advanced', 'A table holds every order with customer_id, order_date and amount. How would you find each customer\'s most recent order?',
      ['Window function ROW_NUMBER with PARTITION BY customer_id', 'ORDER BY order_date descending and keep row 1', 'Or join to a subquery with MAX(order_date) grouped by customer', 'Handle ties when two orders have the same date', 'An index on customer_id and order_date helps'],
      ['What goes wrong with the MAX(order_date) method when a customer has two orders on the same day?'],
      'I would use ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY order_date DESC) and keep the rows numbered 1. Another way is to join the table to a subquery that groups by customer and takes MAX(order_date), but it returns two rows when there is a tie. I would break ties using the order id, and add an index on customer_id and order_date.'],
    ['Statistics basics', 'Advanced', 'A new web page design got a 5.4% sign-up rate against 5.0% for the old one. How do you decide whether the new design is really better?',
      ['Compare using a randomised A/B test', 'Check the sample size of each group', 'Test statistical significance with a p-value or confidence interval', 'Decide whether the size of the difference matters in practice', 'Do not stop the test early'],
      ['What could go wrong if you stop the test on the first day that the new design is ahead?'],
      'The difference of 0.4 points could be chance, so I would first check that visitors were split at random and that both groups are large enough. Then I would run a significance test or look at the confidence interval of the difference. If it does not include zero, the result is unlikely to be luck. I would also ask whether the gain is worth the cost, and I would not stop the test early.'],
    ['Explaining results', 'Advanced', 'Weekly active users fell by 12% last week. How would you investigate?',
      ['Check that the data and tracking are correct', 'Compare with earlier weeks and holidays', 'Split by device, region, and new or returning users', 'Look for recent releases or outages', 'Form a hypothesis, test it and report'],
      ['Which split would you look at first, and why?'],
      'First I would check that the tracking works and that the drop is real. Then I would compare with earlier weeks to rule out a holiday effect. Next I would split the numbers by device, region, and new or returning users to see where the drop is. If it is only on Android after a release, I would test that idea with the app team, and then report the cause and a fix.']
  ],
  'Business and Finance Interview': [
    ['Accounting basics', 'Beginner', 'What are the three golden rules of accounting? Give an example of one.',
      ['Personal account: debit the receiver, credit the giver', 'Real account: debit what comes in, credit what goes out', 'Nominal account: debit expenses and losses, credit incomes and gains', 'A correct example entry such as rent paid in cash'],
      ['Which accounts are affected when goods are bought on credit?'],
      'For personal accounts we debit the receiver and credit the giver. For real accounts we debit what comes in and credit what goes out. For nominal accounts we debit expenses and losses and credit incomes and gains. For example, when rent is paid in cash, Rent is debited because it is an expense, and Cash is credited because it goes out.'],
    ['Sales and customers', 'Beginner', 'How would you deal with an angry customer who says that your company sent the wrong product?',
      ['Listen calmly without interrupting', 'Apologise and show that you understand', 'Check the order details', 'Offer a clear solution such as replacement or refund with a time', 'Follow up and record the complaint'],
      ['What would you do if the customer asked for something that company policy does not allow?'],
      'I would listen without interrupting, then apologise and repeat the problem to show that I understood. I would check the order, and if we were wrong I would offer a replacement or refund with a clear date. Afterwards I would follow up to confirm that it arrived, and record the complaint so that the team can prevent it next time.'],
    ['Spreadsheets', 'Beginner', 'Which spreadsheet functions do you use most, and how would you total the sales of one branch from a long list?',
      ['SUM, AVERAGE and COUNT for simple totals', 'SUMIF or SUMIFS to add with a condition', 'A lookup such as VLOOKUP or XLOOKUP', 'Filter or pivot table for a summary'],
      ['When would you use a pivot table instead of SUMIF?'],
      'I use SUM, AVERAGE, COUNT, IF and a lookup such as XLOOKUP most often. To total one branch I would use SUMIF with the branch column as the range, the branch name as the condition and the amount column to add. If I needed all the branches together, a pivot table would be quicker.'],
    ['Accounting basics', 'Intermediate', 'What is the difference between a profit and loss account, a balance sheet and a cash flow statement?',
      ['Profit and loss shows income and expenses over a period', 'Balance sheet shows assets, liabilities and capital on one date', 'Cash flow shows money received and paid', 'A business can make a profit and still run short of cash'],
      ['How can a profitable business fail to pay its salaries?'],
      'The profit and loss account shows income and expenses over a period, and so the profit. The balance sheet shows assets, liabilities and capital on one date. The cash flow statement shows the money that really came in and went out. A company can show a profit but still be short of cash, for example when customers have not yet paid.'],
    ['Tax and GST', 'Intermediate', 'What is GST, and what does input tax credit mean for a business?',
      ['GST is an indirect tax on the supply of goods and services', 'CGST and SGST within a state, IGST between states', 'Input tax credit sets tax paid on purchases against tax collected on sales', 'It avoids tax on tax', 'Valid tax invoices and returns are needed'],
      ['A trader collected Rs. 18,000 in GST on sales and paid Rs. 12,000 on purchases. How much is due?'],
      'GST is an indirect tax charged on the supply of goods and services in India. Within a state it is split into CGST and SGST, and between states it is IGST. Input tax credit lets a business subtract the GST it paid on purchases from the GST it collected on sales. If it collected Rs. 18,000 and paid Rs. 12,000, it pays Rs. 6,000, as long as it has valid invoices.'],
    ['Marketing', 'Intermediate', 'How would you promote a small local bakery with a very limited budget?',
      ['Decide who the target customers are', 'Use low-cost channels such as WhatsApp, Instagram and Google Maps', 'Offer such as a launch discount or loyalty card', 'Set a budget and a clear goal', 'Measure results and change the plan'],
      ['How would you know whether the campaign worked?'],
      'I would first decide who the customers are, for example students and families within three kilometres. Then I would list the shop on Google Maps, post daily photos on Instagram, and use a WhatsApp group for orders. A loyalty card would bring people back. I would set one goal, such as 50 new customers in a month, and use a coupon code to measure which channel works.'],
    ['Banking and finance', 'Intermediate', 'What does KYC mean, and why do banks insist on it?',
      ['Know Your Customer', 'Checks identity and address with documents', 'Helps to prevent money laundering and fraud', 'Required by the Reserve Bank of India', 'Updated from time to time, by risk'],
      ['What would you do if a customer refused to give the documents?'],
      'KYC means Know Your Customer. The bank checks the identity and address of a customer with documents such as Aadhaar and PAN before opening an account. It helps to prevent fraud and money laundering, and the RBI requires it. The details are updated from time to time, more often for higher-risk customers.'],
    ['Banking and finance', 'Advanced', 'A small business asks for a loan of Rs. 10 lakh. What would you check before you recommend it?',
      ['Purpose of the loan', 'Ability to repay from cash flow and income', 'Credit history or score', 'Security or collateral', 'Financial statements and existing debts', 'Risks of the business'],
      ['Which would worry you more: a low credit score or weak cash flow? Why?'],
      'I would check the purpose of the loan and whether the cash flow can cover the instalments. I would read the last three years of statements, look at existing debts and the credit score, and ask what security is offered. I would also think about risks in that line of business. If the cash flow were weak, I might suggest a smaller amount or a longer term.'],
    ['Accounting basics', 'Advanced', 'Sales rose by 20% this year but profit fell by 5%. What could explain this, and how would you find out?',
      ['Costs rose faster than sales', 'Discounts or lower prices reduced the gross margin', 'Higher overheads such as rent, salaries or interest', 'Change in the product mix', 'Compare margins and each cost line with last year'],
      ['Which figure would you ask for first?'],
      'Profit can fall while sales rise if costs grow faster. I would compare the gross margin with last year first: if it fell, the cause may be discounts, dearer materials or a move to low-margin products. If the gross margin is steady, I would look at overheads such as rent, salaries and interest. Comparing each line as a percentage of sales shows the cause quickly.']
  ],
  'HR Interview': [
    ['Self-introduction', 'Beginner', 'Why should we hire you as a fresher when others have more experience?',
      ['Skills that match the role', 'Proof from a project, course or internship', 'Willingness to learn quickly', 'What you will bring to the team'],
      ['Which part of this job would you find hardest at first?'],
      'I have the main skills that you listed, and I have used them in my final-year project, where I built a working system with three classmates. I do not have years of experience, but I learn quickly: I taught myself the framework in three weeks. I would bring energy, careful work and a habit of asking questions early.'],
    ['Situational questions', 'Intermediate', 'Tell me about a time you made a mistake. What did you do about it?',
      ['A real mistake, told honestly', 'Took responsibility without blaming others', 'Action taken to correct it', 'What was learned and changed afterwards'],
      ['What do you do differently now because of that?'],
      'In our college fest I sent the wrong date to two guests. As soon as I noticed, I called both of them, apologised and confirmed the right date, and I told our coordinator. Both guests came. Since then I ask one other person to check every invitation before it goes out.'],
    ['Career goals', 'Intermediate', 'You have an offer from another company as well. How will you decide between us?',
      ['Learning and the kind of work', 'Fit with career goals', 'Team and culture', 'Honest and respectful about the other offer'],
      ['What would make you say no to our offer?'],
      'I would compare the work itself, how much I can learn in the first two years, and how well it fits my goal of becoming a good developer. Salary matters, but it is not the first thing. I like that new joiners here work on real projects. I would also be honest with both companies and reply on time.'],
    ['Situational questions', 'Advanced', 'Tell me about a time you had to finish something important with very little time. How did you manage?',
      ['Situation and deadline', 'Prioritised the most important tasks', 'Shared work or asked for help', 'Result with a number or clear outcome', 'What was learned'],
      ['What did you decide not to do, and how did you explain it?'],
      'Two days before our project review, our database was lost. I listed what the review really needed, dropped two small features, and split the rest between us. I rebuilt the tables overnight while a teammate prepared the test data. We presented on time and scored 46 out of 50. I now take a backup every day.']
  ],
  'Technical Interview': [
    ['Software development concepts', 'Beginner', 'What is Git, and how do you use branches when you work in a team?',
      ['Version control that records history', 'Commit saves a set of changes', 'Branch keeps new work apart from main', 'Merge or pull request with review', 'Resolve merge conflicts'],
      ['What do you do when two people have changed the same line?'],
      'Git is a version control system that records the history of the code. In a team I create a branch for each feature, commit small changes, push the branch and open a pull request. After a review it is merged into main. If two people changed the same line, Git reports a conflict, and we decide together which version to keep.'],
    ['HTML, CSS and JavaScript', 'Beginner', 'How do you make a web page work well on both a phone and a computer?',
      ['Viewport meta tag', 'Flexible layout with flexbox or grid', 'Media queries for different widths', 'Images that resize', 'Test on real devices or browser tools'],
      ['Why do many developers design for the phone first?'],
      'I start with the viewport meta tag and a mobile-first layout using flexbox or grid. Then I add media queries for wider screens, use max-width: 100% on images, and avoid fixed widths. I test it with the browser device tools and on a real phone, and check that buttons are large enough to tap.'],
    ['Programming languages', 'Intermediate', 'How do you find and fix a bug that only happens sometimes?',
      ['Try to reproduce it and collect details', 'Read logs and error messages', 'Narrow it down step by step', 'Think about timing, shared data or unusual input', 'Write a test so it does not come back'],
      ['What would you add to the code to catch it the next time?'],
      'First I collect details about when it happens and try to reproduce it. I read the logs, and add more logging if they are not enough. Bugs that come and go are often caused by timing, shared data or unusual input, so I check those first. When I have found the cause, I write a test that fails, fix the bug, and see the test pass.'],
    ['Software development concepts', 'Advanced', 'A page that lists 50,000 records takes 12 seconds to load. How would you make it faster?',
      ['Measure first to find the slow part', 'Pagination or loading in parts', 'Database index and a better query', 'Select only the needed columns and avoid N+1 queries', 'Cache results that change rarely'],
      ['How would you prove that your change helped?'],
      'I would measure first, to see whether the query, the server or the browser is slow. Loading 50,000 rows at once is the likely cause, so I would use pagination and show 50 at a time. I would check the query plan, add an index on the sort and filter columns, select only the columns I need, and remove N+1 queries. Then I would measure again and compare.']
  ],
  'Cybersecurity Interview': [
    ['Linux and security concepts', 'Beginner', 'What makes a password strong, and how should a website store passwords?',
      ['Long and unique for each site', 'Password manager and multi-factor authentication', 'Store a salted hash, never plain text', 'Slow hash such as bcrypt or Argon2'],
      ['Why is a salt needed if the passwords are already hashed?'],
      'A strong password is long, hard to guess and used on one site only; a password manager and multi-factor authentication help. A website must never store the password itself. It should store a salted hash made with a slow algorithm such as bcrypt or Argon2. The salt makes equal passwords look different, so prepared tables do not work.'],
    ['Ethical hacking', 'Beginner', 'How would you recognise a phishing email, and what would you do if a colleague clicked the link?',
      ['Check the sender address and the real link', 'Urgent tone or request for passwords', 'Report it to the security team', 'Change the password and end open sessions', 'Do not blame the colleague'],
      ['Why is it important not to blame the person who clicked?'],
      'I look at the real sender address and the link target, and I am careful with urgent messages that ask for a password or money. If a colleague had clicked, I would report it to the security team at once, change the password, end open sessions and have the computer checked. I would not blame them, because people must feel safe to report quickly.'],
    ['Networking fundamentals', 'Intermediate', 'What happens during an HTTPS connection, and what does it protect you from?',
      ['TLS handshake agrees on keys', 'Certificate proves the identity of the server', 'Data is encrypted between browser and server', 'Protects against eavesdropping and changes on the way', 'Does not mean that the site itself is honest'],
      ['Can a phishing site use HTTPS?'],
      'The browser and the server perform a TLS handshake. The server sends a certificate, the browser checks that a trusted authority signed it for that name, and both sides agree on session keys. After that the data is encrypted, so nobody on the network can read or change it. It does not prove that the site is honest: a phishing site can use HTTPS as well.'],
    ['SOC and SIEM fundamentals', 'Advanced', 'A server is suspected of being infected with ransomware. What are your first steps?',
      ['Isolate the server from the network', 'Do not wipe it, keep the evidence', 'Report it and follow the incident response plan', 'Find how far it has spread', 'Restore from clean backups', 'Review the cause afterwards'],
      ['Why should you not simply switch the server off and reinstall it?'],
      'I would isolate the server from the network at once, but not wipe it, so that the evidence is kept. I would report it and follow the incident response plan. Then we would check which other systems and accounts are affected, block the way in, and reset passwords. We would restore from a clean, tested backup, and afterwards review how it happened.']
  ],
  'Aptitude Interview': [
    ['Quantitative aptitude', 'Beginner', 'A shirt is marked at Rs. 1,000. The shop gives a 20% discount and then another 10% off the reduced price. What do you pay, and is it the same as a 30% discount?',
      ['After 20% discount the price is 800', '10% of 800 is 80, so the final price is 720', 'A single 30% discount would be 700', 'It is not the same: the total discount is 28%'],
      ['Does the order of the two discounts change the final price?'],
      'After the first discount the price is Rs. 800. Ten per cent of 800 is 80, so I pay Rs. 720. A 30% discount would give Rs. 700, so it is not the same. The two discounts together are 28%, because the second one is taken from a smaller amount.'],
    ['Logical reasoning', 'Intermediate', 'You have a 3-litre jug and a 5-litre jug and plenty of water. How do you measure exactly 4 litres?',
      ['Fill the 5-litre jug and pour into the 3-litre jug, leaving 2 litres', 'Empty the 3-litre jug and pour in the 2 litres', 'Fill the 5-litre jug again', 'Pour 1 litre to fill the 3-litre jug, leaving 4 litres'],
      ['Can you find a second way that starts with the 3-litre jug?'],
      'I fill the 5-litre jug and pour from it into the 3-litre jug, which leaves 2 litres. I empty the 3-litre jug and pour in the 2 litres. Then I fill the 5-litre jug again and top up the 3-litre jug, which needs only 1 litre. Exactly 4 litres are left in the 5-litre jug.'],
    ['Analytical thinking', 'Intermediate', 'Roughly how many cups of tea are sold in your town in one day? Explain how you estimate it.',
      ['State the population you assume', 'Share of people who buy tea outside', 'Average cups for each person', 'Multiply step by step', 'Check whether the answer is sensible'],
      ['Which of your assumptions changes the answer the most?'],
      'I assume that the town has 50,000 people. Perhaps 30% buy tea outside on a given day, which is 15,000 people. If each has 1.5 cups, that is about 22,500 cups. To check, 150 tea shops selling 150 cups each gives the same figure, so the estimate looks sensible. The share who buy outside is the assumption that matters most.'],
    ['Logical reasoning', 'Advanced', 'There are three closed boxes labelled Apples, Oranges and Mixed. Every label is wrong. You may take one fruit from one box. How do you label all the boxes correctly?',
      ['Take a fruit from the box labelled Mixed', 'That box is not mixed, so the fruit tells you what it holds', 'If it is an apple, that box is Apples', 'The box labelled Oranges must be Mixed and the last box is Oranges'],
      ['Why does starting with the box labelled Apples not work?'],
      'I take one fruit from the box labelled Mixed. Because every label is wrong, that box holds only one kind. If I take an apple, it is the Apples box. The box labelled Oranges cannot be oranges, and apples are already found, so it must be Mixed. The last box, labelled Apples, holds oranges.']
  ]
};

const ACTION = 'mock_interview_set_2_seeded';

/** Adds the set once. Returns how many questions were added (0 when already done). */
function ensureMockInterviewSet2Seeded() {
  if (db.prepare('SELECT 1 FROM officer_activity_logs WHERE action = ?').get(ACTION)) return 0;
  return db.transaction(() => {
    const addCat = db.prepare(`
      INSERT OR IGNORE INTO interview_categories (name, slug, description, icon, subtopics_json, is_active, sort_order)
      VALUES (?, ?, ?, ?, ?, 1, ?)`);
    for (const c of CATEGORIES) addCat.run(c.name, c.slug, c.description, c.icon, JSON.stringify(c.subtopics), c.sort_order);
    const cat = db.prepare('SELECT id FROM interview_categories WHERE name = ?');
    const exists = db.prepare('SELECT 1 FROM interview_question_bank WHERE question_text = ?');
    const add = db.prepare(`
      INSERT INTO interview_question_bank (category_id, topic, target_role, difficulty, question_text,
        expected_points_json, follow_up_hints_json, sample_answer, is_active)
      VALUES (?, ?, 'Any', ?, ?, ?, ?, ?, 1)`);
    let added = 0;
    for (const [name, list] of Object.entries(QUESTIONS)) {
      const id = cat.get(name)?.id;
      if (!id) continue; // staff removed or renamed the category
      for (const [topic, level, text, points, followUps, sample] of list) {
        if (exists.get(text)) continue;
        add.run(id, topic, level, text, JSON.stringify(points), JSON.stringify(followUps), sample);
        added += 1;
      }
    }
    db.prepare(`INSERT INTO officer_activity_logs (actor_id, actor_role, action, entity_type, entity_id, summary)
                VALUES (NULL, 'system', ?, 'interview_question_bank', NULL, ?)`)
      .run(ACTION, `Added ${added} mock interview questions and ${CATEGORIES.length} categories`);
    return added;
  })();
}

module.exports = { ensureMockInterviewSet2Seeded, CATEGORIES, QUESTIONS };
