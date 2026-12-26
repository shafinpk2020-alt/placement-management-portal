'use strict';
/* ==========================================================================
   MESKC Skill Academy — "Digital Marketing – Professional Training"
   (code DIGMKT01, 60 hours, 8 modules)

   For students of every department: there is no programming. Practicals are
   written worksheets (activity language "text"), saved for the record.
   Added once at start by utils/courseSeeder.js; never re-created after staff
   edit, rename or delete it.
   ========================================================================== */
const { seedCourse } = require('./utils/courseSeeder');

const CODE = 'DIGMKT01';
const L = (...lines) => lines.join('\n');
const yt = (id) => `https://www.youtube.com/watch?v=${id}`;
/** A written practical: the student completes the worksheet and submits it. */
const worksheet = (instructions, starter) => ({ check: 'submit', language: 'text', instructions, starter });

const COURSE = {
  code: CODE,
  title: 'Digital Marketing – Professional Training',
  subtitle: 'SEO, content, social media, Google and Meta ads, email and analytics — plan a campaign and prove that it works',
  category: 'Digital Marketing',
  level: 'Beginner to Intermediate',
  hours: 60,
  course_type: 'Professional Skill Development',
  delivery_mode: 'Online',
  target_audience: 'Commerce, Business Administration, Economics, Journalism, English and all other students; no programming needed',
  tech: ['seo', 'content', 'socialmedia', 'ads', 'email', 'analytics'],
  accent: 'amber',
  description: L(
    'Every shop, hospital, college and start-up now looks for customers online. This 60-hour professional programme teaches how to reach the right people, earn their trust, and measure the result. It is open to students of every department and needs no programming.',
    '',
    'You start with customers, positioning and the marketing funnel. You then learn how to build pages that convert, appear in Google search, create useful content, run social media, and spend a small advertising budget wisely. The last modules cover email and messaging, Google Analytics 4 and a complete campaign.',
    '',
    'Every module combines video lessons, written notes, downloadable PDF study notes, a practical worksheet, a module quiz and an assignment reviewed by the Academy office. A final campaign project and a final examination lead to a verifiable certificate of completion.',
    '',
    'You never need to spend money: all advertising exercises can be done as plans or drafts.'
  ),
  outcomes: [
    'Describe a target customer and a clear positioning',
    'Plan a landing page that leads to one action',
    'Research keywords and improve a page for search',
    'Write a content plan and a social media calendar',
    'Plan Google and Meta campaigns with a budget',
    'Write emails that respect consent and get opened',
    'Read Google Analytics 4 and calculate CTR, CPA and ROAS',
    'Present a complete campaign with honest results'
  ],
  prerequisites: 'Basic computer and internet skills, and clear written English or Malayalam. No programming and no advertising budget are needed. A free Google account is useful for the practice tools.'
};

const MODULES = [
  /* ------------------------------------------------------------------ 1 */
  {
    title: 'Foundations of Digital Marketing', hours: 5,
    summary: 'Channels, customers, positioning, the funnel and clear goals.',
    objectives: [
      'Name the main digital channels and what each does well',
      'Describe a customer with a persona based on evidence',
      'Write a positioning statement',
      'Set goals that can be measured'
    ],
    lessons: [
      {
        title: 'What is digital marketing?', type: 'video', minutes: 20, video: yt('bixR-KIJKYM'),
        summary: 'The channels and how they work together.',
        content: L(
          '## In one sentence',
          'Digital marketing helps the right people find, trust and choose an offer by using online channels.',
          '',
          '## The main channels',
          '- **Search engine optimisation (SEO)**: free visits from search. Slow to build, lasts long.',
          '- **Paid search**: ads for people who are searching now. Quick, but stops with the money.',
          '- **Social media**: attention and community.',
          '- **Content**: articles, videos and guides that answer questions.',
          '- **Email and messaging**: a direct line to people who agreed to hear from you.',
          '',
          '## Owned, earned and paid',
          '- **Owned**: your website and email list.',
          '- **Earned**: reviews, shares and press.',
          '- **Paid**: advertisements.',
          'Do not build everything on rented land: a social network can change its rules, but your website and email list stay yours.',
          '',
          '## Jobs',
          'Common first jobs are digital marketing executive, SEO executive, social media executive, content writer and performance marketing trainee. A portfolio with real numbers helps more than a list of tools.'
        )
      },
      {
        title: 'Know your customer', type: 'video', minutes: 25, video: yt('aYl_X9ap5us'),
        summary: 'Segments, personas and positioning.',
        content: L(
          '## Segment, target, position',
          '1. **Segment** the market into groups with similar needs.',
          '2. **Target** the group you can serve best.',
          '3. **Position** the offer: why should this group choose you?',
          '',
          '## A useful persona',
          'It describes the goal, the problem, the doubts, and where the person looks for information. "Anjali likes coffee" does not help you. "Anjali compares fees on her phone at night and is afraid of hidden costs" does.',
          '',
          '## Use evidence',
          'Talk to five customers, read reviews, and ask the sales staff which questions they hear every day. Write down the exact words people use; they become your best headlines.',
          '',
          '## Positioning statement',
          '*For* (target group) *who* (need), *our* (offer) *is a* (category) *that* (main benefit). *Unlike* (alternative), *it* (difference you can prove).'
        )
      },
      {
        title: 'The funnel, goals and honest marketing', type: 'reading', minutes: 40,
        summary: 'From stranger to loyal customer, with numbers and with respect.',
        content: L(
          '## The funnel',
          '- **Awareness**: "I have heard of it." Measure: reach, new visitors.',
          '- **Consideration**: "It could suit me." Measure: time, sign-ups, questions.',
          '- **Conversion**: "I choose it." Measure: orders, registrations.',
          '- **Loyalty**: "I come back and tell others." Measure: repeat orders, referrals.',
          'Real people jump back and forth, but the funnel shows where you lose them.',
          '',
          '## SMART goals',
          'Specific, measurable, achievable, relevant and time-bound. Weak: "more followers". Better: "60 workshop registrations from Palakkad district by 31 March, at a cost below Rs 80 each".',
          '',
          '## Numbers that look good and mean little',
          'Likes and impressions are **vanity metrics** when they do not lead to the goal. Ask: "If this number doubles, what do we do differently?"',
          '',
          '## Honest marketing in India',
          '- The **Consumer Protection Act, 2019** forbids misleading advertisements.',
          '- The **ASCI** code asks influencers to label paid posts clearly, for example "Ad" or "Paid partnership".',
          '- The **Digital Personal Data Protection Act, 2023** sets duties for those who handle personal data.',
          'Rules change, so check the current text. This is a study summary, not legal advice.'
        )
      },
      {
        title: 'Practical: persona and positioning', type: 'practical', minutes: 35,
        summary: 'Describe one customer and one clear promise.',
        content: L('## Activity', 'Choose a real or invented small business: a bakery, a tuition centre, a homestay or a college club. Complete the worksheet below and submit it.', '', 'Keep it specific. If your answers would also fit any other business, they are too general.'),
        activity: worksheet(
          L('Complete every line of the worksheet, then submit your work.', 'Write the persona from evidence where you can (a conversation, reviews or your own observation), and mark guesses with "(guess)". Do not use the name or details of a real private person.'),
          L('BUSINESS AND OFFER:', '', 'PERSONA', '- Name (invented) and situation:', '- Goal:', '- Problem:', '- Two doubts before buying:', '- Where they look for information:', '- Evidence I used:', '', 'POSITIONING', 'For ... who ..., our ... is a ... that ...', 'Unlike ..., it ...', '', 'ONE SMART GOAL:', '')
        )
      }
    ],
    quiz: {
      title: 'Module 1 quiz: marketing foundations',
      questions: [
        ['Which channel stops bringing visitors as soon as you stop paying?', ['SEO', 'An email list', 'Paid search ads', 'Customer reviews'], 2, 'Paid visits end with the budget.'],
        ['Which is owned media?', ['Your website', 'A newspaper review', 'A paid banner', 'A customer\'s post'], 0, 'You control it yourself.'],
        ['Which persona detail helps marketing most?', ['The name of the school the person attended', 'Star sign', 'Height', 'The doubt that stops the person from buying'], 3, 'You can answer that doubt on the page.'],
        ['Which goal is SMART?', ['Become famous', '60 registrations by 31 March, below Rs 80 each', 'Get many more likes', 'Improve our online presence on all channels during this year'], 1, 'It has a number, a date and a limit.'],
        ['A visitor compares your course with two others. Which stage is this?', ['Awareness', 'Loyalty', 'Consideration', 'Referral'], 2, 'The person knows you and is weighing the options.'],
        ['An influencer is paid to praise a product. What must the post do?', ['Say clearly that it is paid', 'Hide the payment', 'Use at least ten hashtags', 'Delete all comments'], 0, 'Paid posts must be labelled so that people are not misled.']
      ]
    },
    assignment: {
      title: 'Assignment 1: Market and competitor study', type: 'text', due_days: 7,
      instructions: L(
        'Use the business from your practical. Study three competitors through their public websites and social pages only.',
        'Compare the offer, price (if public), main message, channels and reviews. Name two gaps you could fill. Then map the journey of your persona through the four stages of the funnel, with one question the person has at each stage and one piece of content that answers it.',
        'At least 450 words.'
      )
    }
  },

  /* ------------------------------------------------------------------ 2 */
  {
    title: 'Websites, Landing Pages and Copywriting', hours: 7,
    summary: 'Pages that lead to one action, words that persuade honestly, and testing.',
    objectives: [
      'Explain the difference between a website and a landing page',
      'Plan a page with one clear action',
      'Write headlines and calls to action',
      'Plan a simple A/B test'
    ],
    lessons: [
      {
        title: 'Anatomy of a landing page', type: 'video', minutes: 25, video: yt('31cfA8D32MQ'),
        summary: 'What a visitor must see, and in which order.',
        content: L(
          '## Website or landing page?',
          'A website answers many questions. A **landing page** has **one** purpose, such as registering for a workshop, and removes everything else.',
          '',
          '## From top to bottom',
          '1. **Headline**: the main benefit, in plain words.',
          '2. **Subheading**: for whom, and how it works.',
          '3. **Call to action (CTA)**: one button with a verb.',
          '4. **Picture** of the real thing.',
          '5. **Benefits**, then details.',
          '6. **Proof**: genuine reviews, numbers, certificates.',
          '7. **Questions and answers** that remove doubts: price, place, refund.',
          '8. The **CTA again**.',
          '',
          '## Message match',
          'The page must repeat the promise of the ad or link. If the ad says "Free resume check", these words must be in the headline.',
          '',
          '## Mobile first',
          'Most visitors in India use a phone. Check your page on a small screen: large buttons, short forms and pictures of small file size.'
        )
      },
      {
        title: 'Conversion rate optimisation', type: 'video', minutes: 20, video: yt('uJTb_qVzKQw'),
        summary: 'More results from the visitors you already have.',
        content: L(
          '## Conversion rate',
          '**Conversions / visitors x 100.** With 24 registrations from 800 visitors, the rate is 3%. Raising it to 4.5% brings half as many registrations again without more advertising.',
          '',
          '## Remove friction first',
          '- A slow page: test it with PageSpeed Insights.',
          '- A long form: ask only for what you need now.',
          '- Hidden costs: show the full price early.',
          '- Too many choices: keep one main button.',
          '',
          '## A/B testing',
          'Show version A to half of the visitors, chosen at random, and version B to the other half. Change **one** thing, choose the measure before you start, and run the test for full weeks.',
          'A small page may need months to reach a reliable result. With few visitors, talk to five users instead: watch them use the page and note where they hesitate.',
          '',
          '## No dark patterns',
          'False countdowns, hidden charges and a hard-to-find "cancel" button bring complaints, and India has issued guidelines against such dark patterns.'
        )
      },
      {
        title: 'Copywriting that is clear', type: 'reading', minutes: 40,
        summary: 'Benefits, headlines, structure and proof.',
        content: L(
          '## Feature or benefit?',
          '- Feature: "40 hours of practical training".',
          '- Benefit: "Prepare company accounts on your own after eight weeks".',
          'Add "so that..." to a feature and you find the benefit.',
          '',
          '## Two simple structures',
          '- **AIDA**: attention, interest, desire, action.',
          '- **PAS**: problem, agitation, solution. Describe the problem honestly; do not frighten people.',
          '',
          '## Headlines',
          'Say who it is for and what they get. "Tally and GST for B.Com students: 8 weeks, weekends only" beats "Unlock your potential".',
          '',
          '## Calls to action',
          '"Book my free seat" is better than "Submit". Say what happens next: "We will call you within one day."',
          '',
          '## Proof',
          'Use only real reviews, with permission. Invented reviews are dishonest and can be unlawful. If you are new, show your work, your method or a guarantee you can keep.',
          '',
          '## Edit',
          'Read the text aloud. Cut "very", "best in class" and "world-class". Count "you" and "we": the page should speak about the reader.'
        )
      },
      {
        title: 'Practical: write a landing page', type: 'practical', minutes: 45,
        summary: 'Complete copy for one page and one action.',
        content: L('## Activity', 'Write the words of a landing page for the business or event you chose in module 1. You do not need to build it yet; Google Sites, Canva or WordPress can turn it into a page later.', '', 'Read it aloud before you submit.'),
        activity: worksheet(
          L('Complete the worksheet for one page with one action.', 'Every claim must be true or marked "(to be proved)". Do not invent reviews.'),
          L('ACTION WANTED FROM THE VISITOR:', '', 'HEADLINE (up to 12 words):', 'SUBHEADING:', 'BUTTON TEXT:', '', 'THREE BENEFITS ("so that ...")', '1.', '2.', '3.', '', 'PROOF I CAN REALLY SHOW:', '', 'TWO QUESTIONS WITH ANSWERS', 'Q:', 'A:', 'Q:', 'A:', '', 'FORM FIELDS, AND WHY I NEED EACH:', '', 'SECOND HEADLINE FOR AN A/B TEST:', '')
        )
      }
    ],
    quiz: {
      title: 'Module 2 quiz: pages and copy',
      questions: [
        ['How many main purposes should a landing page have?', ['One', 'Three', 'Five', 'As many as possible'], 0, 'Each extra choice draws attention away.'],
        ['24 of 800 visitors register. What is the conversion rate?', ['24%', '0.3%', '33%', '3%'], 3, '24 / 800 x 100 = 3%.'],
        ['Which text states a benefit?', ['12 GB of storage', 'Made in 2026', 'Find any bill in ten seconds', 'Version 4.2'], 2, 'It tells what the user gains.'],
        ['What does message match mean?', ['All pages of the site use the same colours', 'The page repeats the promise of the ad', 'Two people write the text', 'The logo is large'], 1, 'Visitors must see at once that they are in the right place.'],
        ['In an A/B test, how many things should you change at once?', ['One', 'Two or three', 'Everything', 'None'], 0, 'Otherwise you do not know what made the difference.'],
        ['"Only 2 seats left!" is shown to everyone, although 50 seats are free. What is this?', ['A call to action that is clear and honest', 'Message match', 'An A/B test', 'A dark pattern that misleads people'], 3, 'False urgency deceives the visitor.']
      ]
    },
    assignment: {
      title: 'Assignment 2: Build and test a landing page', type: 'text_link', due_days: 10,
      instructions: L(
        'Build your page with a free tool such as Google Sites, Canva or WordPress.com. Use your own pictures or pictures with a free licence. Do not collect real personal data; the form may be a picture or a test form.',
        'Ask three people to use the page on a phone while you watch in silence. Note where they hesitate, and improve the page.',
        'Submit the link, and describe in at least 200 words what you saw and what you changed.'
      )
    }
  },

  /* ------------------------------------------------------------------ 3 */
  {
    title: 'Search Engine Optimisation (SEO)', hours: 9,
    summary: 'How search works, keywords, useful pages, technical basics, links and local search.',
    objectives: [
      'Explain crawling, indexing and ranking',
      'Find keywords and recognise the intent behind them',
      'Improve the title, headings and content of a page',
      'Set up the basics of local search'
    ],
    lessons: [
      {
        title: 'How search engines work', type: 'video', minutes: 30, video: yt('DvwS7cV9GmQ'),
        summary: 'Crawl, index, rank, and what Google rewards.',
        content: L(
          '## Three steps',
          '1. **Crawl**: a program follows links and discovers pages.',
          '2. **Index**: the content is analysed and stored.',
          '3. **Rank**: for each search, the most helpful results are chosen.',
          'A page that is not in the index cannot appear. Check with **Google Search Console**, which is free.',
          '',
          '## What helps',
          '- Content that answers the search better than others do',
          '- Links from other trustworthy sites',
          '- A page that is fast, safe (HTTPS) and easy to use on a phone',
          '- Signs of experience and trust: author, sources, contact details',
          '',
          '## AI answers in search',
          'Search pages now often show an answer written by AI above the links. Clear facts, original experience and good structure give your page a better chance to be used and named, and simple questions may bring fewer clicks than before.',
          '',
          '## What to avoid',
          'Copied text, hidden words, bought links and hundreds of thin pages. They can lead to a penalty. Nobody can promise the first place on Google.'
        )
      },
      {
        title: 'Keyword research', type: 'video', minutes: 35, video: yt('OMJQPqG2Uas'),
        summary: 'What people type, and what they want.',
        content: L(
          '## Search intent',
          '- **Informational**: "how to file GST return".',
          '- **Navigational**: "kerala psc login".',
          '- **Commercial**: "best laptop for students under 40000".',
          '- **Transactional**: "book homestay in Attappadi".',
          'Search the word yourself and look at the first results. If they are all guides, a sales page will not rank.',
          '',
          '## Long-tail keywords',
          '"Shoes" is searched very often and almost impossible to win. "Waterproof trekking shoes size 7" is searched less, but is easier to win, and the visitor knows what they want.',
          '',
          '## Free sources',
          'Google\'s suggestions, "People also ask", Google Trends, Keyword Planner, Search Console, and the questions your customers ask.',
          '',
          '## Choosing',
          'Compare **how useful** the topic is for the business, **how many** people search, and **how strong** the pages on the first page are. Give each page one main topic, so that your own pages do not compete with each other.'
        )
      },
      {
        title: 'On-page, technical and local SEO', type: 'reading', minutes: 50,
        summary: 'A checklist you can use on any page.',
        content: L(
          '## On the page',
          '- **Title tag**: the topic first, about 50 to 60 characters, different on each page.',
          '- **Meta description**: about 150 characters that invite the click. It is not a ranking factor, and Google may replace it.',
          '- **One H1**, then H2 and H3 in a logical order.',
          '- A **short address**: `/tally-course-palakkad`.',
          '- **Alt text** describes pictures for people who cannot see them, and for search engines.',
          '- **Internal links** with clear words, not "click here".',
          '',
          '## Technical basics',
          '- HTTPS, fast loading, no broken links',
          '- An XML sitemap sent in Search Console',
          '- Nothing important blocked in `robots.txt`',
          '',
          '## Links from others',
          'Earn them with something worth linking to: a local survey, a free guide, a partnership or news from the college.',
          '',
          '## Local search',
          'Create a **Google Business Profile** with the correct name, address, phone, hours, category and real photos. Use the same details everywhere. Ask every customer for an honest review, never pay for one, and answer all reviews politely.',
          '',
          '## Time',
          'SEO usually takes months. Note the date of each change, and compare impressions, clicks and average position in Search Console.'
        ),
        code: L('<title>Tally and GST Course in Palakkad | Weekend Classes</title>', '<meta name="description" content="Learn Tally Prime and GST returns in 8 weekends. Small groups, real invoices. See dates and fees.">', '', '<h1>Tally and GST course in Palakkad</h1>', '<img src="class.jpg" alt="Students entering invoices in Tally in the computer lab">'),
        codeLanguage: 'html'
      },
      {
        title: 'Practical: keyword plan', type: 'practical', minutes: 50,
        summary: 'Ten keywords, their intent, and one improved page.',
        content: L('## Activity', 'Find ten keywords for your business with Google\'s suggestions, "People also ask" and Google Trends. Look at the first page of results for each before you decide on the intent.', '', 'Then write the title, description and headings of one page.'),
        activity: worksheet(
          L('List ten keywords with the intent, the type of page that ranks now, and a priority from 1 (high) to 3 (low).', 'Then plan one page for your best keyword. Keep the title within 60 characters and the description within 155.'),
          L('KEYWORDS: keyword | intent | what ranks now | priority', '1.', '2.', '3.', '4.', '5.', '6.', '7.', '8.', '9.', '10.', '', 'PAGE FOR KEYWORD:', 'Title tag (up to 60 characters):', 'Meta description (up to 155 characters):', 'Address:', 'H1:', 'H2 headings (at least 4):', '', 'WHY THIS PAGE WILL BE MORE HELPFUL THAN THE CURRENT RESULTS:', '')
        )
      }
    ],
    quiz: {
      title: 'Module 3 quiz: SEO',
      questions: [
        ['What must happen before a page can appear in Google?', ['It must be paid for', 'It must be crawled and indexed', 'It must have a video', 'It must be shared on social media'], 1, 'A page outside the index cannot be shown.'],
        ['"best phone under 20000" shows which intent?', ['Navigational', 'Purely informational', 'Commercial', 'None'], 2, 'The person is comparing before buying.'],
        ['Why are long-tail keywords useful for a small business?', ['They are always free ads', 'They have no visitors', 'They are searched more often than short ones', 'They are easier to win and more specific'], 3, 'Less competition and clearer needs.'],
        ['What is the purpose of alt text?', ['It describes a picture in words', 'It changes the picture size', 'It hides keywords', 'It protects the copyright'], 0, 'It serves people using screen readers, and search engines.'],
        ['Which free tool shows the searches that bring visitors to your site?', ['Canva', 'Google Search Console', 'Google Docs', 'PageSpeed Insights'], 1, 'It lists queries, impressions, clicks and position.'],
        ['An agency promises the first place on Google in one week. What should you think?', ['It is normal', 'It is required by Google', 'It is only possible in India', 'Nobody can guarantee a ranking'], 3, 'Such promises often mean risky methods.']
      ]
    },
    assignment: {
      title: 'Assignment 3: SEO audit of a real page', type: 'text', due_days: 7,
      instructions: L(
        'Choose a public page of a small business or club (or your own page). Look at it as a visitor; do not use tools that attack or overload the site.',
        'Check the title, description, headings, content against the search intent, pictures and alt text, internal links, mobile use and speed (PageSpeed Insights). Give a finding, its importance and a repair for at least ten points.',
        'Rewrite the title, the description and the first paragraph. End with the three actions you would take first. At least 450 words.'
      )
    }
  },

  /* ------------------------------------------------------------------ 4 */
  {
    title: 'Content Marketing', hours: 7,
    summary: 'Useful content, a plan, simple production, and distribution.',
    objectives: [
      'Choose topics that help the customer and the business',
      'Plan content for each stage of the funnel',
      'Use one idea in several formats',
      'Use AI tools with care and honesty'
    ],
    lessons: [
      {
        title: 'Content that earns attention', type: 'video', minutes: 30, video: yt('0R_3iarc8IA'),
        summary: 'Why useful content sells, and how to choose topics.',
        content: L(
          '## The idea',
          'Give people something useful before you ask for something. A dairy shop that explains how to keep paneer fresh is remembered when people need paneer.',
          '',
          '## Topic = customer question + your knowledge',
          'Collect the 20 questions customers ask most. Each one is an article, a video or a post.',
          '',
          '## Content for each stage',
          '- **Awareness**: "5 mistakes in a first resume".',
          '- **Consideration**: "Classroom or online: which course suits you?"',
          '- **Conversion**: fees, timetable, a sample lesson, honest reviews.',
          '- **Loyalty**: tips for customers, a community, news.',
          '',
          '## Pillars',
          'Choose three to five themes and stay with them. People follow you for a reason; do not make them guess it.'
        )
      },
      {
        title: 'Plan, produce and reuse', type: 'reading', minutes: 45,
        summary: 'A calendar, a brief and one idea in many formats.',
        content: L(
          '## The brief: six lines before you write',
          'Reader, question, main message, format, call to action, and how success will be measured.',
          '',
          '## The calendar',
          'Date, topic, stage, format, channel, owner, status. A steady rhythm of one good piece a week is better than ten in one week and then silence. Add local dates such as Onam, admissions and exam results.',
          '',
          '## One idea, many formats',
          'A 1,200-word guide becomes a two-minute video, a carousel with six pictures, an email, and five short answers. Adapt it to each channel; do not simply copy.',
          '',
          '## Quality check',
          '- Is it correct, with sources?',
          '- Does the first sentence give a reason to go on?',
          '- Can it be skimmed: headings, short paragraphs, lists?',
          '- Are pictures and music yours or licensed? "Found on Google" is not a licence.',
          '',
          '## AI tools',
          'They help with ideas, outlines, translation and first drafts. They also invent facts. Check every fact, add your own experience and examples, keep customers\' private data out, and do not publish text you have not read.'
        )
      },
      {
        title: 'Bring it to people', type: 'video', minutes: 25, video: yt('PoVYweKH4ck'),
        summary: 'Distribution, updates and results.',
        content: L(
          '## Publishing is only half of the work',
          'Plan the distribution before you create: email, social posts, WhatsApp groups where such posts are welcome, partners, and communities where the question is asked.',
          '',
          '## Do not spam',
          'Read the rules of a group, answer the question first, and add a link only if it helps.',
          '',
          '## Update old content',
          'A guide from last year with new prices and dates can bring more than a new article. Review your best ten pages every six months.',
          '',
          '## Measure',
          '- **Reach**: views, impressions, visitors',
          '- **Interest**: reading time, saves, comments',
          '- **Result**: registrations, orders, calls',
          'Decide with the results, and learn from the interest.'
        )
      },
      {
        title: 'Practical: four-week content calendar', type: 'practical', minutes: 45,
        summary: 'Eight pieces of content with a purpose.',
        content: L('## Activity', 'Plan eight pieces of content for four weeks, covering all four stages of the funnel. Then write the opening of one of them.'),
        activity: worksheet(
          L('Plan eight pieces, two for each week. Each needs a topic, a stage, a format, a channel and a call to action.', 'Then write the first 80 to 120 words of one piece, and list its distribution steps.'),
          L('CONTENT PILLARS (3 to 5):', '', 'CALENDAR: week | topic | stage | format | channel | call to action', '1a.', '1b.', '2a.', '2b.', '3a.', '3b.', '4a.', '4b.', '', 'OPENING OF ONE PIECE (80-120 words):', '', 'THREE WAYS I WILL REUSE IT:', '', 'HOW I WILL DISTRIBUTE IT:', '', 'HOW I WILL MEASURE SUCCESS:', '')
        )
      }
    ],
    quiz: {
      title: 'Module 4 quiz: content',
      questions: [
        ['What is the best source of content topics?', ['Random trends', 'The questions customers ask', 'The founder\'s holidays', 'Competitors\' texts, copied'], 1, 'They show real needs.'],
        ['Which piece fits the conversion stage?', ['5 mistakes in a first resume', 'What is accounting?', 'Fees, timetable and a sample lesson', 'A funny festival greeting'], 2, 'It removes the last doubts before the decision.'],
        ['You found a photo with an image search. May you use it?', ['Yes, if you name the website where you found it', 'Yes, if you make it smaller', 'Yes, after one year', 'Only if the licence or the owner allows it'], 3, 'Pictures are protected by copyright.'],
        ['What must you do with a draft written by an AI tool?', ['Check the facts and add your own knowledge', 'Publish it at once', 'Add more adjectives', 'Publish it at once, before the topic gets old'], 0, 'AI tools can invent facts.'],
        ['What does repurposing content mean?', ['Deleting it', 'Buying it from others', 'Adapting one idea to several formats', 'Posting the same text every day'], 2, 'One guide can become a video, a carousel and an email.'],
        ['Which measure shows a business result?', ['Impressions', 'Registrations', 'Likes', 'Page colour'], 1, 'The others show reach or interest.']
      ]
    },
    assignment: {
      title: 'Assignment 4: Create and publish two pieces', type: 'text_link', due_days: 10,
      instructions: L(
        'Create a helpful article of at least 600 words from your calendar, with a title tag, headings, a source for each important fact and one suitable picture. Then turn it into a second format: a short video, a carousel or an email.',
        'Submit a link that opens without a request for access (a page, a document or a folder).',
        'In the text box, write the brief (six lines), say where you used AI tools if you did, and explain how you adapted the idea to the second format.'
      )
    }
  },

  /* ------------------------------------------------------------------ 5 */
  {
    title: 'Social Media Marketing', hours: 8,
    summary: 'Choosing platforms, posts that work, community, influencers and difficult days.',
    objectives: [
      'Choose platforms that fit the audience and the goal',
      'Plan posts with a hook, value and an action',
      'Answer comments and complaints professionally',
      'Calculate and explain the engagement rate'
    ],
    lessons: [
      {
        title: 'A social media strategy', type: 'video', minutes: 30, video: yt('VS0Sao1oHlw'),
        summary: 'Goal, audience, platform, content and rhythm.',
        content: L(
          '## Start with the goal',
          'Awareness, enquiries, support or community? The goal decides the platform and the content.',
          '',
          '## Platforms in short',
          '- **Instagram**: pictures and short videos; strong for food, fashion, travel and events.',
          '- **YouTube**: search and long life; explanations and reviews.',
          '- **LinkedIn**: careers, colleges and business customers.',
          '- **Facebook**: local groups, events and an older audience.',
          '- **WhatsApp**: service and news for people who agreed to it.',
          'Do two platforms well instead of six badly.',
          '',
          '## A strategy on one page',
          'Goal, audience, two platforms, three to five pillars, tone of voice, rhythm, who answers messages, and three numbers to watch.',
          '',
          '## The profile',
          'Say in one line whom you help and how, use a clear picture, and give one link that works.'
        )
      },
      {
        title: 'Posts, short videos and scheduling', type: 'video', minutes: 25, video: yt('CU_dWCB7k0s'),
        summary: 'What makes people stop, watch and act.',
        content: L(
          '## Hook, value, action',
          '- **Hook**: the first line or the first two seconds. "Three things your resume does not need."',
          '- **Value**: one idea, shown clearly.',
          '- **Action**: save, comment, visit, register. Ask for one thing.',
          '',
          '## Short vertical video',
          'Film upright, in good light and with clear sound. Add subtitles: many people watch without sound, and some cannot hear. Show a person or a process, not only a logo.',
          '',
          '## Accessible posts',
          'Write alt text, use strong contrast, and write hashtags with capitals (#SkillAcademy) so that screen readers can read the words.',
          '',
          '## Mix',
          'A common guide: most posts help or entertain, some share the work of others, and only a few sell.',
          '',
          '## Schedule, but stay awake',
          'Tools such as Meta Business Suite publish at a planned time. Stop scheduled posts when there is a serious event; a cheerful advertisement on a day of mourning does harm.'
        )
      },
      {
        title: 'Community, influencers and crises', type: 'reading', minutes: 45,
        summary: 'Talk with people, choose partners well, and stay calm.',
        content: L(
          '## Answering',
          'Reply to questions quickly, thank people, and use their name. Show your office hours if you cannot answer at night.',
          '',
          '## A complaint in public',
          '1. Thank the person and take the problem seriously.',
          '2. Say sorry for the experience, without excuses.',
          '3. Move personal details to a private message.',
          '4. Solve it, then say in public that it is solved.',
          'Do not delete honest criticism. Do remove hate, threats and private data.',
          '',
          '## Influencers',
          'A local creator with 4,000 interested followers can bring more than a star with a million. Look at real comments, not only the number of followers. Agree in writing on the content, the date, the payment and the rights, and label the post as an advertisement.',
          '',
          '## Crisis',
          'Stop scheduled posts, find out the facts, answer from one responsible person, say what you know and when you will say more. Silence and arguments make it worse.',
          '',
          '## Engagement rate',
          '(Likes + comments + shares + saves) / reach x 100. Always say which formula you use; some people divide by followers instead of reach.',
          '',
          '## Safety',
          'Use two-step verification, give each person their own access instead of a shared password, and remove access when someone leaves. Ask before you show recognisable people, and get the consent of a parent for children.'
        )
      },
      {
        title: 'Practical: posts and a reply', type: 'practical', minutes: 45,
        summary: 'Write three posts and answer a complaint.',
        content: L('## Activity', 'Write three posts for one platform, and answer this public comment:', '', '*"Ordered a cake for my daughter\'s birthday. It came two hours late and the name was wrong. Never again!"*', '', 'Then calculate the engagement rate of a post with a reach of 2,500 that received 90 likes, 14 comments, 11 shares and 10 saves.'),
        activity: worksheet(
          L('Complete the worksheet. Each post needs a hook, one idea and one action.', 'Show your calculation of the engagement rate (interactions divided by reach).'),
          L('PLATFORM AND WHY:', '', 'POST 1', 'Hook:', 'Text:', 'Picture or video idea:', 'Action:', '', 'POST 2', 'Hook:', 'Text:', 'Picture or video idea:', 'Action:', '', 'POST 3 (short video)', 'First two seconds:', 'Scenes:', 'Action:', '', 'PUBLIC REPLY TO THE COMPLAINT:', '', 'ENGAGEMENT RATE (with calculation):', '')
        )
      }
    ],
    quiz: {
      title: 'Module 5 quiz: social media',
      questions: [
        ['What should you decide first?', ['The goal', 'The hashtags', 'The filter', 'The number of platforms'], 0, 'The goal decides the platform and the content.'],
        ['A college wants to reach recruiters and alumni. Which platform fits best?', ['Snapchat', 'A gaming forum', 'Pinterest', 'LinkedIn'], 3, 'It is built around careers and professional contacts.'],
        ['Reach 2,500 and 125 interactions. What is the engagement rate by reach?', ['0.5%', '20%', '5%', '12.5%'], 2, '125 / 2,500 x 100 = 5%.'],
        ['Why add subtitles to short videos?', ['Videos with subtitles are never skipped by viewers', 'Many people watch without sound or cannot hear', 'They make the file smaller', 'They replace the hook'], 1, 'They help everyone to follow.'],
        ['A customer writes an honest complaint in public. What is the best reaction?', ['Reply politely and offer a solution', 'Delete it', 'Explain in detail why the customer is wrong', 'Block the customer'], 0, 'Others watch how you treat people.'],
        ['What is the safest way to let a colleague manage the page?', ['Tell them your password', 'Send them your password in a private message', 'Use one account for everyone', 'Give them their own access with the right role'], 3, 'You can remove it when the person leaves.']
      ]
    },
    assignment: {
      title: 'Assignment 5: Social media plan', type: 'text_link', due_days: 7,
      instructions: L(
        'Write a one-page strategy and a two-week calendar for two platforms, with at least eight posts. Design at least three of them, with alt text, in a tool such as Canva.',
        'Compare the public pages of two similar organisations: what works, and what would you do differently?',
        'Submit a link that opens without a request for access, and explain in at least 200 words why your platforms and pillars fit the audience.'
      )
    }
  },

  /* ------------------------------------------------------------------ 6 */
  {
    title: 'Paid Advertising: Google and Meta', hours: 9,
    summary: 'Search ads, social ads, budgets, bidding and the numbers that matter.',
    objectives: [
      'Explain how an ad auction works',
      'Structure a search campaign with keywords and negatives',
      'Plan a Meta campaign with an audience and a creative',
      'Calculate CTR, CPC, CPA and ROAS and act on them'
    ],
    lessons: [
      {
        title: 'Google Search ads', type: 'video', minutes: 30, video: yt('QwViseiP6Eg'),
        summary: 'Appear when someone is looking for you.',
        content: L(
          '## The auction',
          'For each search Google compares the advertisers. The position depends on the **bid** and also on the **quality**: expected clicks, how well the ad fits the search, and the landing page. A better ad can win with a lower bid.',
          '',
          '## Structure',
          '**Campaign** (goal, budget, area) > **ad group** (one topic) > **keywords and ads**. Keep an ad group narrow, so that the ad matches the search.',
          '',
          '## Match types',
          '- `tally course`: **broad** match, for related searches too',
          '- `"tally course"`: **phrase** match, for searches that include the meaning',
          '- `[tally course]`: **exact** match, for the same meaning',
          '',
          '## Negative keywords',
          'They prevent wasted money. A paid course excludes "free", "jobs" and "pdf". Read the **search terms report** every week.',
          '',
          '## Before you start a real campaign',
          'Set a daily budget, limit the area to where you can serve customers, install conversion tracking, and check the account settings: automatic suggestions may widen your campaign. A practice plan costs nothing.'
        )
      },
      {
        title: 'Meta ads: Facebook and Instagram', type: 'video', minutes: 45, video: yt('HzC7dyhwVzQ'),
        summary: 'Reach people before they search.',
        content: L(
          '## Search or social?',
          'Search ads answer a **demand** that exists. Social ads **create** interest while people do something else. So the picture and the first line must stop the scrolling thumb.',
          '',
          '## Structure',
          '**Campaign** (objective) > **ad set** (audience, placement, budget, dates) > **ad** (picture or video, text, button).',
          '',
          '## Audiences',
          '- **By place, age and interest**: a start',
          '- **Custom audience**: people who visited your site or gave you their contact with consent',
          '- **Lookalike**: people similar to your customers',
          'A very small audience becomes expensive. Broad targeting with a strong creative often works well.',
          '',
          '## Creative testing',
          'Test different **ideas** (a review, a demonstration, a question), not different shades of blue.',
          '',
          '## Rules',
          'Housing, jobs, credit and political topics have special rules. Before-and-after claims and personal remarks ("Are you overweight?") are often rejected. Read the current advertising policies.'
        )
      },
      {
        title: 'Budget, numbers and decisions', type: 'reading', minutes: 50,
        summary: 'Six formulas and a calm way to decide.',
        content: L(
          '## The formulas',
          '- **CTR** = clicks / impressions x 100',
          '- **CPC** = cost / clicks',
          '- **CPM** = cost / impressions x 1,000',
          '- **Conversion rate** = conversions / clicks x 100',
          '- **CPA** = cost / conversions',
          '- **ROAS** = revenue / cost',
          '',
          '## Example',
          'You spend Rs 6,000. The ad is shown 80,000 times and gets 1,200 clicks and 48 orders worth Rs 24,000.',
          'CTR 1.5%, CPC Rs 5, conversion rate 4%, CPA Rs 125, ROAS 4.',
          '',
          '## Is that good?',
          'It depends on the **margin**. If 20% of the revenue is left after costs, the Rs 24,000 brings Rs 4,800, which is less than the Rs 6,000 spent. A ROAS of 4 is then a loss. The break-even ROAS is 1 / margin, here 1 / 0.20 = 5.',
          '',
          '## Find the weak point',
          '- Few impressions: the bid, the budget or the audience is too small.',
          '- Low CTR: the ad does not interest people or is shown to the wrong ones.',
          '- Many clicks, few conversions: look at the page, the price or the promise.',
          '',
          '## Patience',
          'Do not change everything each day. Give the system time to collect results, change one thing, and note the date. A few conversions are not yet proof.'
        )
      },
      {
        title: 'Practical: campaign plan and numbers', type: 'practical', minutes: 50,
        summary: 'Write a search ad and judge a campaign.',
        content: L('## Activity', 'Part A: plan a small search campaign and write the ad. Do not start it.', '', 'Part B: judge this campaign. Cost Rs 9,000; impressions 1,20,000; clicks 1,800; orders 45; revenue Rs 40,500; margin 30%.'),
        activity: worksheet(
          L('Complete both parts. Google allows up to 30 characters in a headline and up to 90 in a description.', 'Show the calculation for each number in part B, compare the ROAS with the break-even ROAS, and recommend one change.'),
          L('PART A: SEARCH CAMPAIGN', 'Goal, area and daily budget:', 'Ad group topic:', 'Five keywords with match type:', 'Five negative keywords:', 'Headline 1 (30):', 'Headline 2 (30):', 'Headline 3 (30):', 'Description 1 (90):', 'Description 2 (90):', 'Landing page and why it matches:', '', 'PART B: NUMBERS', 'CTR =', 'CPC =', 'Conversion rate =', 'CPA =', 'ROAS =', 'Break-even ROAS =', 'Profit or loss, and why:', 'One change I recommend:', '')
        )
      }
    ],
    quiz: {
      title: 'Module 6 quiz: paid advertising',
      questions: [
        ['What besides the bid decides the position of a Google ad?', ['The age of the company', 'The quality and relevance of the ad and page', 'The number of employees', 'The number of followers the company has'], 1, 'A relevant ad can win with a lower bid.'],
        ['A paid course appears for "free tally course pdf". What should you add?', ['More keywords in broad match, such as course', 'A new logo', 'Broad match', 'Negative keywords such as free and pdf'], 3, 'They exclude searches that do not fit.'],
        ['Cost Rs 6,000 and 48 orders. What is the CPA?', ['Rs 125', 'Rs 48', 'Rs 288', 'Rs 12.50'], 0, '6,000 / 48 = 125.'],
        ['The margin is 25%. What is the break-even ROAS?', ['0.25', '2.5', '4', '25'], 2, '1 / 0.25 = 4.'],
        ['An ad has many clicks but almost no orders. Where do you look first?', ['The landing page and the promise', 'The daily weather', 'The number of times the ad was shown', 'The account password'], 0, 'People were interested, but the page did not convince them.'],
        ['How do social ads differ from search ads?', ['They are shown only to people who already follow you', 'They are always free', 'They only show text', 'They reach people who are not searching at the moment'], 3, 'So the creative must catch attention.']
      ]
    },
    assignment: {
      title: 'Assignment 6: Advertising plan for Rs 10,000', type: 'text', due_days: 10,
      instructions: L(
        'Plan how you would spend Rs 10,000 in 30 days for your business. Do not spend real money.',
        'Divide the budget between Google and Meta with reasons. For Google give two ad groups with keywords, negatives and ads. For Meta give the objective, two audiences and three creative ideas.',
        'Estimate clicks, conversions, CPA and ROAS from stated assumptions, and calculate a good and a bad case. Write what you would check on days 3, 7, 14 and 30, and when you would stop. At least 500 words.'
      )
    }
  },

  /* ------------------------------------------------------------------ 7 */
  {
    title: 'Email and Messaging', hours: 6,
    summary: 'Permission, useful emails, automation, WhatsApp and the right measures.',
    objectives: [
      'Build a list with clear consent',
      'Write subject lines and emails with one purpose',
      'Plan a welcome sequence',
      'Read delivery, click and unsubscribe numbers'
    ],
    lessons: [
      {
        title: 'Getting started with email', type: 'video', minutes: 30, video: yt('VEbxXPHs7DM'),
        summary: 'Why email still works, and how to begin.',
        content: L(
          '## Why email?',
          'You own the list, no algorithm stands between you and the reader, and the cost is small.',
          '',
          '## Permission first',
          'Send only to people who agreed. Say what they will receive and how often. **Never buy a list**: the people did not agree, many addresses are dead, and your messages will end in the spam folder.',
          '**Double opt-in** (a confirmation link) keeps the list clean and proves the consent.',
          '',
          '## A reason to join',
          'A checklist, a sample lesson, a discount or early information. It must fit what you offer later.',
          '',
          '## Tools',
          'Services such as Mailchimp, Brevo or Zoho Campaigns manage lists, templates and unsubscribing. Free plans have limits that change, so compare them. Never put hundreds of addresses in the "To" or "Cc" field: everyone would see them.'
        )
      },
      {
        title: 'Write emails people open', type: 'reading', minutes: 40,
        summary: 'Subject line, one message, one action.',
        content: L(
          '## Before opening',
          '- **Sender**: a name people recognise.',
          '- **Subject**: specific and true. "Your seat for Saturday, 10 am" beats "IMPORTANT!!!".',
          '- **Preview text**: the line after the subject. Use it; do not repeat the subject.',
          '',
          '## Inside',
          'Start with the reader, keep one topic, use short paragraphs and one clear button. Write the important information as text, since pictures may be blocked.',
          '',
          '## Segments',
          'New subscribers, customers and inactive readers need different emails. A name in the greeting is not yet personal; a relevant topic is.',
          '',
          '## At the end',
          'An unsubscribe link that works at once, and who you are with contact details. An easy goodbye is better than a spam complaint.',
          '',
          '## Delivery',
          'Your domain should have SPF, DKIM and DMARC records, which prove that the email really comes from you. Large mail services require this from bulk senders. Remove addresses that bounce.'
        )
      },
      {
        title: 'Automation, WhatsApp and results', type: 'reading', minutes: 40,
        summary: 'The right message at the right moment.',
        content: L(
          '## Automations that work',
          '- **Welcome**: at once, then two or three more in the following days',
          '- **Reminder**: one day before the event',
          '- **Abandoned form or basket**: "Do you have a question?"',
          '- **After the purchase**: how to use it, then ask for an honest review',
          '',
          '## WhatsApp and SMS',
          'They feel personal, so be careful. Use the WhatsApp Business app or platform, write only to people who agreed, keep to useful messages (a booking, a reminder, an answer), and offer a way to stop. Commercial SMS in India must follow the TRAI rules, which include registering the sender and the templates.',
          '',
          '## The measures',
          '- **Delivery rate** = delivered / sent',
          '- **Open rate**: a rough guide only, because some mail apps load pictures automatically and create false opens',
          '- **Click rate** = clicks / delivered',
          '- **Unsubscribe rate**: rising means too often or not relevant',
          '- **Conversions**: the real result',
          '',
          '## Test',
          'Compare two subject lines on a part of the list and send the better one to the rest. Judge by clicks or conversions, not only by opens.'
        )
      },
      {
        title: 'Practical: a welcome sequence', type: 'practical', minutes: 45,
        summary: 'Three emails that help a new subscriber.',
        content: L('## Activity', 'Someone has just joined your list. Write three emails: a welcome, a helpful tip and an invitation. Each has one purpose and one button.'),
        activity: worksheet(
          L('Write the consent text of the sign-up form and three emails of 60 to 120 words each.', 'Give the subject, the preview text, the body, the button and the day of sending.'),
          L('SIGN-UP TEXT (what they get, how often, how to stop):', '', 'EMAIL 1: WELCOME (day 0)', 'Subject:', 'Preview text:', 'Body:', 'Button:', '', 'EMAIL 2: HELPFUL TIP (day   )', 'Subject:', 'Preview text:', 'Body:', 'Button:', '', 'EMAIL 3: INVITATION (day   )', 'Subject:', 'Preview text:', 'Body:', 'Button:', '', 'SECOND SUBJECT LINE FOR A TEST, AND THE MEASURE I WILL USE:', '')
        )
      }
    ],
    quiz: {
      title: 'Module 7 quiz: email and messaging',
      questions: [
        ['Someone offers you 50,000 email addresses for sale. What should you do?', ['Send one polite email and remove those who complain', 'Buy half of them', 'Decline, because these people gave no consent', 'Send only one email to all'], 2, 'It harms trust, delivery and possibly the law.'],
        ['What is double opt-in?', ['The person confirms through a link', 'Two emails a day', 'The person receives every email two times', 'Two buttons in the email'], 0, 'It proves consent and removes wrong addresses.'],
        ['Why is the open rate only a rough guide?', ['It counts only the people who bought something', 'It counts sales', 'It is kept secret', 'Some mail apps load pictures automatically'], 3, 'They report an opening that did not happen.'],
        ['Which subject line is best?', ['HELLO!!!', 'Your seat for Saturday, 10 am', 'Newsletter 14', 'Open now or regret it forever, dear valued customer'], 1, 'It is specific, true and useful.'],
        ['1,000 emails sent, 960 delivered, 48 clicks. What is the click rate on delivered emails?', ['4.8%', '48%', '5%', '9.6%'], 2, '48 / 960 x 100 = 5%.'],
        ['What do SPF, DKIM and DMARC help to prove?', ['That the email really comes from your domain', 'That the reader has agreed to receive the email', 'That the reader opened it', 'That the price is correct'], 0, 'They protect against forged senders and help delivery.']
      ]
    },
    assignment: {
      title: 'Assignment 7: Design an email campaign', type: 'text_link', due_days: 7,
      instructions: L(
        'Design one campaign email in a free tool or in Canva, for one segment and with one goal. Send a test only to yourself and check it on a phone. Do not send it to other people without their consent.',
        'Draw the automation around it: the trigger, the waiting times, the conditions and the end.',
        'Submit a link to screenshots of the email and the plan. Explain in at least 200 words the segment, the subject line, the measures and how you would obtain consent.'
      )
    }
  },

  /* ------------------------------------------------------------------ 8 */
  {
    title: 'Analytics, Reporting and Final Campaign', hours: 9,
    summary: 'Google Analytics 4, campaign links, honest reports and a complete campaign.',
    objectives: [
      'Explain users, sessions, events and key events in GA4',
      'Mark campaign links with UTM parameters',
      'Write a short report that leads to a decision',
      'Put all channels together in one campaign'
    ],
    lessons: [
      {
        title: 'Google Analytics 4 basics', type: 'video', minutes: 40, video: yt('pRKpaZJJRxk'),
        summary: 'What is measured, and how it is set up.',
        content: L(
          '## GA4 counts events',
          'A page view, a scroll, a click and a purchase are all **events**. The events that matter for the business are marked as **key events**, which were earlier called conversions.',
          '',
          '## The basic words',
          '- **User**: a person, or more exactly a browser or device',
          '- **Session**: a visit',
          '- **Engaged session**: longer than 10 seconds, or with a key event, or with at least two page views',
          '- **Source / medium**: where the visit came from, such as google / organic',
          '',
          '## Practise without a website',
          'Google offers a public **demo account** with data from a real shop. You can explore every report without breaking anything.',
          '',
          '## Privacy',
          'Tell visitors what you measure, ask for consent where it is required, and never send names, email addresses or phone numbers to Analytics.'
        )
      },
      {
        title: 'Reports and campaign links', type: 'video', minutes: 40, video: yt('XEwUtEe_ogY'),
        summary: 'Find out which channel brings results.',
        content: L(
          '## Three reports to begin with',
          '- **Traffic acquisition**: which channels bring visits and key events',
          '- **Landing page**: where people enter',
          '- **Pages and screens**: what they read',
          '',
          '## UTM parameters',
          'Add labels to the links you share, so that Analytics can tell the campaigns apart:',
          '- `utm_source`: where (instagram, newsletter)',
          '- `utm_medium`: the kind (social, email, cpc)',
          '- `utm_campaign`: the name (workshop_march)',
          'Use small letters and one agreed spelling. "Instagram" and "instagram" are counted separately. Do not use UTM labels on links inside your own site, and never put personal data in a link.',
          '',
          '## Attribution',
          'A person sees a video, reads an article a week later, and buys after an email. Who gets the credit? Each attribution model answers differently, so numbers from Google, Meta and your shop will not agree exactly. Choose one source for your report and stay with it.'
        ),
        code: L('https://example.com/workshop?utm_source=instagram&utm_medium=social&utm_campaign=workshop_march', 'https://example.com/workshop?utm_source=newsletter&utm_medium=email&utm_campaign=workshop_march'),
        codeLanguage: 'text'
      },
      {
        title: 'The report and the final campaign', type: 'reading', minutes: 50,
        summary: 'From numbers to a decision, and all parts together.',
        content: L(
          '## A report on one page',
          '1. **Goal and result**: "Goal 60 registrations, result 52."',
          '2. **What worked and what did not**, with the reason',
          '3. **Cost**: the total and the CPA for each channel',
          '4. **What we do next**: two or three decisions',
          'Compare with the goal, the last period or last year; a number alone says nothing.',
          '',
          '## Honest reporting',
          '- Show the bad results too. They are how you learn.',
          '- Do not claim a cause without evidence: registrations also rise when the exams end.',
          '- With small numbers, write "5 of 40" instead of "12.5%".',
          '',
          '## The campaign from start to end',
          '1. Goal, audience and offer',
          '2. Message and landing page',
          '3. Channels and budget',
          '4. Calendar and content',
          '5. Tracking: key events and UTM links, tested before the start',
          '6. Launch, then check on the first day',
          '7. Improve every week',
          '8. Final report and lessons',
          '',
          '## Your portfolio',
          'Show the problem, your part, your work and the result for each project. Say clearly when a campaign was a study exercise.'
        )
      },
      {
        title: 'Practical: read the numbers', type: 'practical', minutes: 50,
        summary: 'Compare channels and decide.',
        content: L('## Activity', 'A workshop campaign ended with these results:', '', '- Google Ads: cost Rs 4,000, 400 visits, 20 registrations', '- Instagram ads: cost Rs 3,000, 900 visits, 9 registrations', '- Email: cost Rs 500, 150 visits, 15 registrations', '- Organic search: no direct cost, 300 visits, 12 registrations', '', 'The goal was 60 registrations with a CPA below Rs 150. Calculate, compare and decide.'),
        activity: worksheet(
          L('Calculate the conversion rate and the CPA for each channel, and the totals.', 'Then write the short report. Mention at least one thing that these numbers cannot tell you. Finish with three correct campaign links.'),
          L('CHANNEL | CONVERSION RATE | CPA', 'Google Ads:', 'Instagram ads:', 'Email:', 'Organic search:', 'Total registrations, cost and CPA:', '', 'GOAL AND RESULT:', '', 'WHAT WORKED, AND WHY I THINK SO:', '', 'WHAT DID NOT WORK:', '', 'WHAT THESE NUMBERS CANNOT TELL ME:', '', 'TWO DECISIONS FOR THE NEXT CAMPAIGN:', '', 'THREE LINKS WITH UTM LABELS:', '')
        )
      }
    ],
    quiz: {
      title: 'Module 8 quiz: analytics',
      questions: [
        ['What is a key event in GA4?', ['The first event that is recorded in each visit', 'An event marked as important for the business', 'A holiday', 'An error'], 1, 'Examples are a purchase or a registration.'],
        ['Which part of a link names the campaign?', ['utm_source', 'utm_medium', 'https', 'utm_campaign'], 3, 'Source is where, medium is the kind.'],
        ['Links use both "Email" and "email" as the medium. What happens?', ['They are counted as two different mediums', 'GA4 joins them automatically into one medium', 'GA4 corrects them', 'The visits are deleted'], 0, 'UTM values distinguish capital and small letters.'],
        ['Meta reports 30 orders and your shop reports 22. What is the most likely reason?', ['Eight customers asked for their money back', 'The shop is closed', 'They give credit for orders in different ways', 'GA4 is not installed'], 2, 'Attribution differs between tools.'],
        ['Email: cost Rs 500 and 15 registrations. What is the CPA, rounded?', ['Rs 7,500', 'Rs 33', 'Rs 3', 'Rs 150'], 1, '500 / 15 = 33.33.'],
        ['What should a good report end with?', ['A list of all pages', 'The colours of the brand', 'More adjectives', 'Decisions about what to do next'], 3, 'A report exists to support a decision.']
      ]
    },
    assignment: {
      title: 'Assignment 8: Final campaign plan', type: 'text_link', due_days: 10,
      instructions: L(
        'Prepare your final project. Choose the organisation (real with permission, or invented), the goal, the audience, the offer and at least three channels.',
        'Add the message, the budget (it may be zero), the calendar, the key events, a table of UTM links and the risks. In the GA4 demo account, find one insight and add a screenshot.',
        'Submit a link that opens without a request for access, and a summary of at least 250 words. Use the feedback in your final project.'
      )
    }
  }
];

const EXAM_QUESTIONS = [
  ['A customer recommends your shop in their own post. What kind of media is this?', ['Owned', 'Earned', 'Paid', 'Rented'], 1, 'You did not pay for it and do not control it.'],
  ['What is the purpose of a positioning statement?', ['To describe the position of the shop on the city map', 'To list all products', 'To say for whom the offer is and why it is different', 'To describe the logo'], 2, 'It guides every message.'],
  ['Which number is a vanity metric when the goal is registrations?', ['Likes on a post', 'Cost per registration', 'Completed forms', 'Conversion rate of the page'], 0, 'Likes alone do not show progress to the goal.'],
  ['Where should information for a buyer persona come from?', ['Imagination only', 'A horoscope', 'The personal opinion of the marketing manager', 'Interviews, reviews and customer questions'], 3, 'A persona without evidence is a guess.'],
  ['Which button text is clearest?', ['Submit', 'Book my free seat', 'Click', 'OK'], 1, 'It says what the visitor gets.'],
  ['A page has 1,500 visitors and a conversion rate of 4%. How many conversions are there?', ['4', '375', '60', '600'], 2, '1,500 x 0.04 = 60.'],
  ['What is the main advantage of testing versions A and B at the same time with random visitors?', ['Other influences affect both versions equally', 'The better version is always found within one day', 'It needs no visitors', 'It makes the page faster'], 0, 'So the difference comes from the change.'],
  ['Which form asks for too much on a first newsletter sign-up?', ['Email address', 'First name and email', 'Email, first name and the topics of interest to the reader', 'Email, birth date, address and Aadhaar number'], 3, 'Collect only what you need; never ask for ID numbers here.'],
  ['What does "indexing" mean in search?', ['Paying for an ad', 'Storing and analysing a page so it can appear in results', 'Writing a title', 'Finding new pages by following links from other websites'], 1, 'It comes after crawling.'],
  ['All results for a keyword are step-by-step guides. What should you publish to rank?', ['A page with only prices', 'A login page', 'A better guide', 'A picture without text'], 2, 'It matches the search intent.'],
  ['What is a good length for a title tag?', ['About 50 to 60 characters', 'Exactly 5 characters', 'About 300 characters', 'At least 1,000 characters'], 0, 'Longer titles are cut in the results.'],
  ['Which step helps a bakery most in "bakery near me" searches?', ['Buying followers', 'Hiding the address', 'Writing the page in capital letters', 'A complete Google Business Profile'], 3, 'Local results rely on it.'],
  ['Why are bought links risky?', ['They are too slow', 'They break search engine rules and can lead to a penalty', 'They work only for a few days and must then be bought again', 'They cost nothing'], 1, 'Links should be earned.'],
  ['What is a content pillar?', ['A long table', 'A paid advertisement', 'A main theme you return to again and again', 'The longest article on a website or blog'], 2, 'Three to five are enough.'],
  ['Which is the best way to share your guide in an online group?', ['Answer the question first and link if it helps', 'Post the link in every thread', 'Send it privately to every member of the group', 'Ignore the group rules'], 0, 'Help first; spam harms your name.'],
  ['An AI tool wrote a statistic in your article without a source. What do you do?', ['Keep it, because AI tools use real data', 'Round it up', 'Move it to the title', 'Find a reliable source or remove it'], 3, 'AI tools can invent numbers.'],
  ['What is the hook of a short video?', ['The last scene, where the brand name is shown', 'The opening that makes people stop and watch', 'The last scene', 'The file name'], 1, 'The first seconds decide.'],
  ['During a local disaster your scheduled posts are cheerful ads. What should you do first?', ['Add more hashtags', 'Double the budget', 'Pause the scheduled posts', 'Delete the account'], 2, 'Then decide what is appropriate to say.'],
  ['Which influencer is probably the best partner for a local gym?', ['A local trainer with 4,000 engaged followers', 'A foreign film star', 'An account with 200,000 bought followers', 'A page about stamps'], 0, 'The audience fits and is really interested.'],
  ['10,000 impressions and 250 clicks. What is the CTR?', ['25%', '0.25%', '40%', '2.5%'], 3, '250 / 10,000 x 100 = 2.5%.'],
  ['What does the search terms report show?', ['The salaries of the team', 'What people really typed before your ad appeared', 'The passwords of users', 'The keywords that you have chosen for your campaign'], 1, 'Use it to find new and negative keywords.'],
  ['Cost Rs 5,000 and revenue Rs 20,000. What is the ROAS?', ['0.25', '15,000', '4', '25'], 2, '20,000 / 5,000 = 4.'],
  ['The ROAS is 3 and the margin is 20%. What is the result, looking only at these numbers?', ['A loss, because the break-even ROAS is 5', 'A large profit', 'Exactly zero', 'A profit, because the revenue is above the cost'], 0, '1 / 0.20 = 5, and 3 is below it.'],
  ['What is a lookalike audience?', ['People who have already bought from your shop', 'Your own employees', 'Two copies of the same ad', 'People similar to your existing customers'], 3, 'The platform finds similar people.'],
  ['Why should 300 addresses never be placed in the "Cc" field?', ['The email becomes too short', 'Everyone sees the addresses of the others', 'The email can then be read only by the first person', 'It removes the subject'], 1, 'It exposes personal data.'],
  ['When should the first welcome email arrive?', ['After three months', 'Only on Mondays', 'Immediately after signing up', 'After the first purchase'], 2, 'Interest is highest at that moment.'],
  ['The unsubscribe rate rises after you begin to send daily. What is the likely reason?', ['Too many or not relevant emails', 'The logo is blue', 'The list is too small', 'The emails are sent from your own domain'], 0, 'Reduce the number or improve the relevance.'],
  ['What does "google / organic" mean in Analytics?', ['A paid Google ad', 'A visit from a paid advertisement on Google', 'A food website', 'A visit from an unpaid Google search result'], 3, 'Source is google and medium is organic.'],
  ['What must never be sent to Google Analytics?', ['Page addresses', 'Names, emails or phone numbers of visitors', 'The pages that visitors read and the time they spend', 'The type of device'], 1, 'Personal data does not belong there.'],
  ['Registrations rose in the week of your campaign, and the exams ended in the same week. What is the honest conclusion?', ['The campaign caused the increase, because it came at the same time', 'The campaign did nothing', 'The campaign may have helped, but the exams may also explain it', 'The numbers are false'], 2, 'Two things changed at the same time.']
];

const PROJECT = {
  title: 'A Complete Digital Marketing Campaign',
  brief: L(
    'Plan, build and present a campaign for one organisation: a local business, a college event, a club or a social cause. For a real organisation you need its permission; an invented one is equally acceptable.',
    'You may run the campaign for real with free channels, or prepare it as a complete plan with drafts. Spending money is not required and does not improve the mark.',
    'Be honest: mark estimates as estimates, use no invented reviews or numbers, and do not publish personal data. Collect everything in one shared folder or website, and add a 3 to 5 minute presentation video.'
  ),
  requirements: [
    'Goal (SMART), audience with a persona based on evidence, and a positioning statement',
    'A published or designed landing page with one action, tested with at least three people',
    'Keyword research with at least ten keywords, and one page improved for search',
    'A four-week calendar with at least eight finished pieces of content for two or more channels',
    'An advertising plan for Google or Meta with audience or keywords, ads, budget and break-even calculation',
    'A welcome sequence of three emails with consent text and an unsubscribe option',
    'A measurement plan with key events and UTM links, and a one-page report with real results or clearly marked estimates',
    'A link to the folder or website with all the work, and a presentation video link'
  ]
};

const ensureDigitalMarketingSeeded = () => seedCourse({ COURSE, MODULES, EXAM_QUESTIONS, PROJECT, examTitle: 'Digital Marketing final assessment' });

if (require.main === module) {
  console.log(ensureDigitalMarketingSeeded() ? `Skill Academy course ${CODE} created.` : `Course ${CODE} already exists (or was seeded before); nothing changed.`);
}

module.exports = { ensureDigitalMarketingSeeded, CODE, COURSE, MODULES, EXAM_QUESTIONS, PROJECT };
