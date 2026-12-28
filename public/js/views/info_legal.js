/* ==========================================================================
   The four legal documents, as data. info_pages.js draws them.

   Every statement here describes something the portal really does. When a
   feature starts or stops collecting, showing or keeping something, change the
   matching lines and the `updated` date of that document.

   Section content: a string is a paragraph, { list } bullets, { table } a
   table, { note } a highlighted box. Text may be an array that mixes strings
   and links made with go('#/route', 'words') or web('https://…', 'words').
   ========================================================================== */

export const LEGAL = {
  /* ================================================================ terms */
  '/terms': ({ go, college }) => ({
    updated: '2026-12-28',
    lede: `The rules for using the placement portal of ${college.name}.`,
    summary: ['Give correct information and keep your sign-in to yourself.', 'One accepted offer closes your other applications.', 'Do your own work in tests, coding and assignments.', 'The portal helps you apply. It does not promise a job.'],
    sections: [
      { id: 'about', title: 'About these terms', body: [
        'These terms cover the use of this portal by students, recruiters, officers and the placement cell. By creating an account or signing in, you agree to follow them.',
        'They describe how the portal works. They do not replace the regulations of the college, or anything you sign with a company.'
      ] },
      { id: 'accounts', title: 'Accounts', body: [
        { list: [
          'Student accounts are for students of the college. They work as soon as they are created.',
          'Recruiter accounts are for people hiring for a company. The placement cell approves each one before it can be used.',
          'Officer and placement cell accounts are created by the placement cell.',
          'Use your own name, and an email address that belongs to you. Each email address can have one account.',
          'Keep your password private. If you think someone knows it, change it: this signs out your other devices.'
        ] },
        'The placement cell can suspend an account. A suspended account is signed out and cannot be used until it is restored.'
      ] },
      { id: 'information', title: 'Correct information', body: [
        'Your profile, marks, backlogs, resume and projects must be true and up to date. Eligibility for a drive is worked out from them.',
        'Once the placement cell has verified your academic details, you can no longer change them yourself. Ask the placement cell if something needs correcting.'
      ] },
      { id: 'applications', title: 'Drives, applications and offers', body: [
        { list: [
          'A drive opens for applications only after the placement cell approves it.',
          'You can apply only if you meet the conditions of the drive, and only before its deadline.',
          'You can apply to each drive once. If you withdraw, you cannot apply to the same drive again.',
          'The company decides who is shortlisted, interviewed and offered a job.',
          'The portal follows a one-offer policy. When you accept an offer, or a company marks you as hired, your other open applications are withdrawn automatically.',
          'Match scores, practice scores and suggestions are guidance only. They are not a decision about you.'
        ] },
        'The college does not guarantee an interview, an offer or a job through the portal. Pay, joining dates and working conditions are between you and the company.'
      ] },
      { id: 'recruiters', title: 'Recruiters', body: [
        { list: [
          'Describe the job, the pay and the conditions truthfully.',
          'Use student information only for hiring through this portal. Do not pass it on or use it for anything else.',
          'Respect what each student has chosen to share.',
          'Offer letters and interview times you send through the portal come from your company, not from the college.'
        ] }
      ] },
      { id: 'tests', title: 'Tests, courses and certificates', body: [
        'Do your own work in assessments, coding contests, quizzes and assignments. Do not share questions or answers.',
        'Timed tests close when the time is over.',
        'Certificates are issued under the rules of each course or event. The college can revoke a certificate, and its public check then says so.'
      ] },
      { id: 'conduct', title: 'What is not allowed', body: [
        { list: [
          'Using someone else\'s account, or pretending to be someone else.',
          'Uploading harmful files, or anything you have no right to share.',
          'Trying to see information that is not meant for you, or to get around limits and checks.',
          'Overloading the portal, or collecting information from it with automated tools.',
          'Abusive, discriminatory or misleading messages, projects or job posts.'
        ] }
      ] },
      { id: 'community', title: 'MESKC CONNECT, the student community', body: [
        { list: [
          'Joining is your choice. It is open to students, and you can leave at any time.',
          'Follow the community guidelines shown when you join. You are responsible for what you post and send.',
          'Moderators chosen by the placement cell can remove posts, comments and projects. The placement cell and officers with permission can also warn a student, or suspend access to the community. You are told the reason.',
          'Reports, removals and suspensions are recorded. A suspension from the community does not change your applications, tests or courses.'
        ] }
      ] },
      { id: 'content', title: 'Your work and ours', body: [
        ['What you write and upload stays yours. You allow the portal to store it and show it to the people described in the ', go('#/privacy', 'Privacy Policy'), '.'],
        'Course material, questions and designs on the portal are for your learning. Do not republish them without permission from the college.'
      ] },
      { id: 'links', title: 'Other websites', body: [
        'The portal links to company, learning and event websites run by others. The college does not control them, and their own terms apply.'
      ] },
      { id: 'availability', title: 'Availability', body: [
        'The portal can be unavailable during maintenance or because of a fault. Do not leave an application or a test to the last minute.',
        'If a fault affected your application or test, report it as soon as you can so that staff can look into it.'
      ] },
      { id: 'changes', title: 'Changes to these terms', body: [
        'When these terms change, the date at the top changes too. Using the portal after that means you accept the new version.'
      ] },
      { id: 'questions', title: 'Questions', body: [
        ['Ask the college through the ', go('#/contact', 'Contact Us'), ' page.']
      ] }
    ]
  }),

  /* ============================================================== privacy */
  '/privacy': ({ go, college }) => ({
    updated: '2026-12-28',
    lede: `What the placement portal of ${college.name} collects, who can see it, and what you can do about it.`,
    summary: ['New student profiles are private from recruiters until you share them.', 'Applying to a drive shares your profile with that company.', 'No advertising, no visitor tracking and no cookies set by the portal.', 'Your information is kept until you or the college removes it.'],
    sections: [
      { id: 'scope', title: 'What this policy covers', body: [
        `This policy covers this portal, which is run for the training and placement work of ${college.name}. The main website of the college and the websites of companies have their own policies.`,
        'It describes how the software works today. It is not a certificate of compliance with any particular law or standard.'
      ] },
      { id: 'collect', title: 'Information we collect', body: [
        { table: { head: ['What', 'Details', 'Where it comes from'], rows: [
          ['Account', 'Name, email, password, phone number if you give one, type of account and, for recruiters, the company name', 'You, when you register, or the placement cell'],
          ['Student profile', 'Roll number, department, programme, batch, date of birth, gender, CGPA, 10th and 12th marks, backlogs, skills, about text, GitHub and LinkedIn links, certifications, career interests and photo', 'You. The placement cell can verify academic details'],
          ['Resume and projects', 'Resume files, details typed into the resume builder, project descriptions, links and screenshots', 'You'],
          ['Placement activity', 'Applications, cover notes, stage history, interviews and booked times, offers, offer letters and placement result', 'You, recruiters and the placement cell'],
          ['Learning and tests', 'Course progress, assignments, quiz, exam and assessment answers, submitted code, scores and certificates', 'Your work on the portal'],
          ['Practice', 'Mock interview answers and feedback, soft skills exercises, conversations with CareerBot', 'You'],
          ['Events', 'Registrations, attendance, feedback and certificates', 'You and event staff'],
          ['MESKC CONNECT', 'Only if you join: posts, comments, likes, votes, saved posts, projects, connections, messages, files, points, settings, reports and when you were last connected', 'You and other members'],
          ['Support', 'Help desk requests, messages, attached files and ratings', 'You and staff'],
          ['Company', 'Company profile, contact person, drives and student shortlists', 'Recruiters'],
          ['Staff activity', 'Officer details, last sign-in time, and a record of staff actions on the portal', 'The portal']
        ] } },
        'Most profile fields are optional, but a drive that needs a detail you left out will show you as not eligible.'
      ] },
      { id: 'automatic', title: 'Information handled automatically', body: [
        'Your network (IP) address is used for a short time, in memory, to limit repeated sign-in attempts and too many requests. The portal does not save it in its database.',
        'The portal has no advertising, no analytics service and no visitor tracking.',
        ['What is kept in your own browser is listed in the ', go('#/cookies', 'Cookie Policy'), '.']
      ] },
      { id: 'use', title: 'How we use it', body: [
        { list: [
          'To run your account and keep it secure.',
          'To work out which drives you can apply to, and to suggest suitable jobs, courses and events.',
          'To pass applications, interviews and offers between students and companies.',
          'To mark tests, record learning and issue certificates.',
          'To answer help desk requests and send notifications inside the portal.',
          'To give the college placement, training and event reports.'
        ] },
        'The portal does not send email or SMS, and it does not sell personal information.'
      ] },
      { id: 'recruiters', title: 'What recruiters can see', body: [
        { table: { head: ['Situation', 'What the company sees'], rows: [
          ['You have not shared your profile', 'Nothing in the talent explorer. This is how every new student account starts'],
          ['You shared your profile and the placement cell approved it', 'Your profile. Coding scores, projects, certifications, resume download and contact details each have their own switch'],
          ['You applied to a drive of the company', 'Your student profile, email, phone number, marks, cover note, links and resume, whatever your sharing switches say. This includes your date of birth and gender if you filled them in'],
          ['You joined an event the company runs', 'Your name, department, programme and batch, only if you agreed when you registered. Otherwise you appear as a numbered participant']
        ] } },
        ['Students choose this under Recruiter privacy and consent in ', go('#/profile', 'My profile'), '.']
      ] },
      { id: 'staff', title: 'What college staff and other students can see', body: [
        { list: [
          'The placement cell can see student, recruiter and officer records to do its work.',
          'Officers can open only the areas the placement cell has given them.',
          'Your written mock interview answers are hidden from staff unless the placement cell turns on answer review. Scores and feedback are visible to staff who manage mock interviews.',
          'Authorised staff can download reports, which can contain names, roll numbers and results.',
          'Other students can see your name, department and coding results on the coding leaderboard. Your marks and roll number are not shown there.'
        ] }
      ] },
      { id: 'community', title: 'MESKC CONNECT', body: [
        'Nothing here applies until you join the community. Then:',
        { list: [
          'Other members and authorised staff can see your name, photo, department, programme and batch, and the headline, skills, interests, about text and target role you wrote. They also see your verified projects, valid certificates, certifications you listed, posts, comments and community projects.',
          'Members can see your GitHub and LinkedIn links, whether you are online, and your points, unless you turn these off in the community settings.',
          'Members never see your marks, roll number, email, phone number, resume or applications. Recruiters cannot open the community.',
          'Messages can be read by the people in the conversation. Everyone who joins the community chat can read that chat. No page shows staff a private conversation. When someone in it reports a message, the words of that message are copied to the placement cell. Messages are stored on the college server without end-to-end encryption, so a person who runs the server could technically reach them.',
          'Votes in a poll are counted, not shown by name. Staff cannot see who saved a post. Students who report something are named to the placement cell, not to the reported person.',
          'A blocked student cannot see your posts, comments or profile, or write to you.',
          'Location and camera details are removed from pictures before they are uploaded, when your browser can do it.',
          'Suggestions of people, posts and projects follow fixed rules, such as shared skills. No AI service is used for them.'
        ] }
      ] },
      { id: 'public', title: 'What anyone can see', body: [
        ['Each certificate has an ID that anyone can check on the ', go('#/verify', 'certificate check'), ' page. It shows what is printed on the certificate: your name, the course or event, the dates, who signed it and whether it is still valid. It never shows your email, roll number or marks.'],
        'The portal keeps a record of how many checks were made and when, but not of who an outside visitor was.'
      ] },
      { id: 'others', title: 'Outside services', body: [
        { table: { head: ['Service', 'When it is used', 'What it receives'], rows: [
          ['Google Fonts', 'On every page', 'Your browser asks Google for the fonts, so Google receives your IP address and browser details'],
          ['YouTube and Vimeo', 'When a lesson has a video', 'Your browser connects to the video service, which has its own policy'],
          ['Voice typing', 'Only when you press a microphone button', 'Your browser turns speech into text. Some browsers send the sound to their maker for this. The portal receives only the text'],
          ['GitHub', 'When staff check a project link', 'The portal opens the link you gave. Nothing else about you is sent'],
          ['Images on other websites', 'When a page shows an image stored elsewhere', 'Your browser connects to that website'],
          ['AI service (Google Gemini, OpenAI or Anthropic Claude)', 'Only if the college has connected one and you agreed to it', 'See the next section'],
          ['Cloudinary and Brave Search', 'Only if the college has connected them, for company images', 'Company images and company names. No student information']
        ] } }
      ] },
      { id: 'ai', title: 'AI features', body: [
        'CareerBot, resume analysis, job match advice, mock interviews and soft skills practice work without an outside AI service. The college can connect one for more personal replies. Even then, nothing about you is sent to it unless you agree and confirm that you are 18 or older. This is what is sent, only when you use the tool:',
        { list: [
          'CareerBot: your question and the last few messages, your department, programme, batch, CGPA, number of active backlogs, skills, interests, target role and project titles, and the facts from your portal records that answer the question, such as matching jobs and the stage of your applications.',
          'Resume analysis: the words of the resume you chose and the job you compared it with, only when you ask for AI advice.',
          'Job match advice: the job, your match result and skills, and the titles and descriptions of your projects.',
          'Mock interviews: your department, skills, the chosen role, any job description you added, and your questions and answers.',
          'Soft skills: the exercise and what you wrote or said in it, or your practice scores for a written summary.'
        ] },
        'Before anything is sent, software removes your name, roll number, email addresses, phone numbers, links and lines such as date of birth or address. It can miss something, so read what you type.',
        ['The AI service handles what it receives under its own terms. The portal keeps a count of requests, their size and estimated cost, not their content. You can turn the service off at any time in ', go('#/profile', 'My profile'), '. What was already sent cannot be called back by the portal.'],
        'Do not type passwords or other people\'s private details into these tools. Their scores are for practice and never decide an application.'
      ] },
      { id: 'keep', title: 'How long we keep it', body: [
        'The portal does not delete personal information on a schedule. It stays until you or college staff remove it, and the college has not set a fixed period in the portal.',
        { list: [
          'A new resume replaces the old profile resume, and the old file is deleted. A new profile photo does the same.',
          'A file uploaded for a resume check, in CareerBot or Resume analysis, is deleted right after it is read. Older files uploaded to CareerBot may still be on the server.',
          'Your last 10 resume analyses are kept, with short lines quoted from the resume, until you delete them. Staff have no page that shows them.',
          'Finished practice sessions, test results, applications and certificates stay on record.',
          'In MESKC CONNECT, a post you delete is erased with its comments and files. The words and files of a deleted message are erased, and a line says that it was deleted. If you leave, what you wrote stays until you delete it. Reports keep a copy of the reported words.',
          'When a session is ended by signing out, a record of it is kept until that session would have expired.'
        ] }
      ] },
      { id: 'choices', title: 'Your choices', body: [
        { list: [
          ['See and correct your details in ', go('#/profile', 'My profile'), '.'],
          'Change what recruiters can see at any time. A company you already applied to keeps access to that application.',
          'Delete your photo, your projects, CareerBot conversations, resume analyses and unfinished soft skills practice.',
          'Turn the AI service on or off for yourself, if the college has connected one.',
          'Join or leave MESKC CONNECT, choose who may write to you, hide your online state, links and points, and block a student.',
          'Withdraw an application before an offer is made, or cancel an event registration before the event starts.',
          'Ask the college for a copy of your information, for a correction to verified details, or to close your account. There is no button in the portal to delete a whole account.'
        ] }
      ] },
      { id: 'security', title: 'How we protect it', body: [
        { list: [
          'Passwords are stored only as one-way hashes. Nobody can read them, including staff.',
          'The server checks who you are and what you may see on every request for private information.',
          'Resumes, project screenshots, help desk files and photos, and files in MESKC CONNECT, open only for signed-in people who are allowed to see them.',
          'Uploads are checked for type and size, and repeated sign-in attempts are limited.'
        ] },
        'No system is completely safe. If something looks wrong, tell the college straight away.'
      ] },
      { id: 'changes', title: 'Changes to this policy', body: [
        'When this policy changes, the date at the top changes too.'
      ] },
      { id: 'questions', title: 'Questions about privacy', body: [
        ['Write to the college using the details on the ', go('#/contact', 'Contact Us'), ' page', go('#/helpdesk', 'open a help desk request', { only: 'student', before: ', or ' }), '.']
      ] }
    ]
  }),

  /* ============================================================== cookies */
  '/cookies': ({ go }) => ({
    updated: '2026-12-27',
    lede: 'The portal sets no cookies. It keeps a few small items in your browser, listed here.',
    summary: ['No cookies are set by the portal.', 'No advertising or tracking storage.', 'Clearing your browser data removes everything below and signs you out.'],
    sections: [
      { id: 'cookies', title: 'Cookies', body: [
        'A cookie is a small file a website asks your browser to send back on every visit. This portal does not set any, so there is no cookie choice for you to make.'
      ] },
      { id: 'storage', title: 'What is kept in your browser', body: [
        'The portal uses browser storage instead. It stays on your device, and none of it is used for advertising or to follow you on other websites.',
        { table: { head: ['Item', 'What it is for', 'How long'], rows: [
          ['Sign-in key', 'Keeps you signed in. It is sent to the portal with each request', 'Until you sign out. It stops working after a set time, normally 7 days'],
          ['Theme', 'Remembers light or dark', 'Until you clear it'],
          ['Menu width', 'Remembers a full or narrow side menu', 'Until you clear it'],
          ['Rows per page', 'Remembers how many rows you like to see in lists', 'Until you clear it'],
          ['Open sections', 'Remembers which dashboard sections you left open', 'Until you clear it'],
          ['Unsaved form drafts', 'Brings back a form you had not saved, such as your profile', 'Until you save or discard the form, or clear it'],
          ['Offer and festival messages', 'Stops the same greeting from showing again', 'Until you clear it. A festival message removes its own item after the day'],
          ['Read-aloud choice', 'Remembers whether questions are read aloud in practice', 'Until you clear it'],
          ['Practice in progress', 'Keeps soft skills answers and questions you are working on', 'Until you close the tab']
        ] } },
        { note: 'On a shared computer, sign out when you finish. Unsaved drafts can stay in that browser until its data is cleared.' }
      ] },
      { id: 'others', title: 'Other services', body: [
        'Fonts come from Google Fonts. Lesson videos play in YouTube\'s privacy-enhanced player or in Vimeo. These services can use their own storage or cookies under their own policies, mostly when you play a video.',
        ['The full list of outside services is in the ', go('#/privacy?s=others', 'Privacy Policy'), '.']
      ] },
      { id: 'control', title: 'Your control', body: [
        'You can clear this storage in your browser settings, under site data. You will be signed out, and unsaved drafts will be lost.',
        'If your browser blocks storage completely, you cannot stay signed in.'
      ] },
      { id: 'questions', title: 'Questions', body: [
        ['Ask through the ', go('#/contact', 'Contact Us'), ' page.']
      ] }
    ]
  }),

  /* ======================================================== accessibility */
  '/accessibility': ({ go }) => ({
    updated: '2026-12-27',
    lede: 'We want every student, recruiter and member of staff to be able to use the portal.',
    summary: ['Works with a keyboard, on phones, and in light or dark.', 'Respects your reduced-motion setting.', 'Not yet checked by an independent accessibility expert.'],
    sections: [
      { id: 'status', title: 'Where we stand', body: [
        'The portal has been built and tested with accessibility in mind, but it has not had a formal or independent accessibility audit. We therefore do not claim that it meets a particular standard, such as a WCAG level.'
      ] },
      { id: 'features', title: 'What helps', body: [
        { list: [
          'A "Skip to content" link at the start of each page for keyboard users.',
          'Menus, forms, dialogs and tabs that work from the keyboard, with a visible outline on the item in use.',
          'Names for buttons and form fields that screen readers can read out.',
          'Most charts can also be shown as a table.',
          'Light and dark themes. Status is written in words, not shown by colour alone.',
          'Pages that adjust to phones, tablets and larger text, with larger buttons on touch screens.',
          'Animations that switch off when your device asks for reduced motion.',
          'Read-aloud and voice typing in practice activities, in browsers that support them.'
        ] }
      ] },
      { id: 'limits', title: 'Known limits', body: [
        { list: [
          'In the coding editor, the Tab key adds an indent instead of moving to the next item.',
          'Timed tests have no built-in setting for extra time. Speak to the placement cell before the test if you need an arrangement.',
          'Files uploaded by staff, students and companies, and PDFs made by the portal, may not work well with screen readers.',
          'Lesson videos come from YouTube or Vimeo, and not all of them have good captions.',
          'Voice typing does not work in every browser. You can always type instead.'
        ] }
      ] },
      { id: 'report', title: 'Tell us about a problem', body: [
        ['If something is hard to use, contact the college from the ', go('#/contact', 'Contact Us'), ' page', go('#/helpdesk', 'open a help desk request', { only: 'student', before: ', or ' }), '. Say which page it was, what you were trying to do, and which device, browser or assistive tool you use.']
      ] }
    ]
  })
};
