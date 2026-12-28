'use strict';
/**
 * Demo conversations. `lines`: [student, day, time, text, { re: index of the line answered, react: { emoji: [students] }, files }]
 * `unread`: students who have not opened the last lines yet. A project chat is named by its project.
 */
module.exports = [
  { people: [1, 9], unread: [1], lines: [
    [9, 4, '21:20', 'The server saves the position now. Can you check whether the map gets it?', {}],
    [1, 4, '21:32', 'Yes! The marker jumps, but it is in the right street.', { react: { '🎉': [9] } }],
    [9, 4, '21:34', 'Jumping is fine for today 😄', {}],
    [1, 2, '20:25', 'We tested it on a scooter this evening. It lost the signal near the bridge for a minute.', {}],
    [9, 2, '20:31', 'I will keep the last position and show how old it is. Better than an empty map.', { re: 3, react: { '👍': [1] } }],
    [9, 0, '11:55', 'Login is finished. Please try to break it.', {}],
    [1, 0, '12:20', 'Tried for ten minutes. It wins.', { react: { '😂': [9] } }],
    [9, 0, '18:05', 'Can you send me the list of bus stops when you have it?', {}]] },
  { people: [1, 18], unread: [], lines: [
    [1, 4, '10:40', 'Thank you for the t-test answer. Could I ask you one more thing about it?', {}],
    [18, 4, '10:46', 'Of course.', {}],
    [1, 4, '10:47', 'If I have 200 answers from a survey, does it still matter which test I use?', {}],
    [18, 4, '10:55', 'Hardly. With 200 values the t and the normal curve are almost the same. Use t anyway, it is never wrong.', { re: 2, react: { '🙏': [1] } }],
    [1, 4, '10:57', 'That is easy to remember. Thanks!', {}]] },
  { people: [1, 25], unread: [1], lines: [
    [25, 2, '12:05', 'Hi Fathima, your question list is great. Did you also practise with someone, or alone?', {}],
    [1, 2, '13:10', 'Both. Alone for the words, with Arjun for the nerves.', { react: { '😂': [25] } }],
    [25, 0, '16:35', 'Would you do a practice interview with me this week?', {}],
    [25, 0, '16:36', 'I am free on Wednesday after 3.', {}]] },
  { people: [2, 4], unread: [2], lines: [
    [2, 3, '09:15', 'How do you solve the train questions so fast?', {}],
    [4, 3, '09:21', 'Always change km/h to m/s first: multiply by 5/18. Then it is only distance and time.', { react: { '👍': [2] } }],
    [2, 3, '09:24', 'So 72 km/h is 20 m/s?', {}],
    [4, 3, '09:25', 'Exactly.', { react: { '🎉': [2] } }],
    [4, 0, '08:55', 'Ten new questions are waiting for you this morning.', {}]] },
  { people: [2, 18], unread: [], lines: [
    [2, 7, '22:05', 'I started with the Titanic data. A lot of ages are missing. Delete the rows?', {}],
    [18, 7, '22:12', 'Then you lose about a fifth of the data. Fill in the median and keep one more column that says "age was missing".', { react: { '❤️': [2] } }],
    [2, 6, '20:40', 'It works, 79% on the test part.', { react: { '🎉': [18] } }],
    [18, 6, '20:44', 'Good, and honest because you split first. Now try to explain it to someone who has never coded.', {}]] },
  { people: [5, 32], unread: [32], lines: [
    [32, 3, '11:40', 'Our seat counter is finished! Will you put the chart on the library door?', {}],
    [5, 3, '12:02', 'Done. Two people already took a picture of it.', { react: { '🎉': [32] } }],
    [5, 0, '15:10', 'The librarian asked whether we can count again in the exam weeks.', {}]] },

  { group: 'Placement Prep 2026', by: 1, day: 8, t: '18:00', people: [3, 5, 21, 23, 25], unread: [1, 3], lines: [
    [1, 8, '18:03', 'Welcome! Plan: two mock interviews a week, and we tell each other honestly what was weak.', { react: { '👍': [3, 5, 21, 23, 25] } }],
    [5, 8, '18:20', 'I go first, before I get nervous.', { react: { '😂': [1, 21] } }],
    [21, 6, '20:10', 'Arjun, your answer about the project was good. The one about salary was too fast.', {}],
    [5, 6, '20:15', 'True. I will wait two seconds before I answer.', { re: 2 }],
    [23, 3, '19:00', 'Tip from today: have a small paper with three numbers from your project. I forgot mine.', { react: { '👍': [1, 5] } }],
    [3, 1, '20:30', 'Who is going to the Placement Season Briefing on 5 January?', {}],
    [1, 1, '20:36', 'Me. I will write down the answers for everybody.', { react: { '❤️': [3, 25] } }],
    [25, 0, '10:15', 'I collect questions in the Internship & Placement channel. Add yours please.', {}],
    [21, 0, '18:25', 'Next mock interview: Thursday at 4, room next to the library?', {}]] },
  { group: 'Python Study Circle', by: 18, day: 9, t: '17:00', people: [1, 2, 3, 6, 8], unread: [2], lines: [
    [18, 9, '17:05', 'One topic a week, one small exercise, no lectures longer than ten minutes.', { react: { '👍': [1, 2, 3, 6, 8] } }],
    [6, 7, '19:15', 'Exercise: read a CSV file and print the three largest values of one column.', {}],
    [2, 7, '20:50', 'df.nlargest(3, "price") feels like cheating.', { re: 1, react: { '😂': [18, 3] } }],
    [18, 7, '20:52', 'It is allowed. Now do it once without pandas, so that you know what it does.', {}],
    [8, 4, '18:40', 'I need help with groupby. I get the right numbers in the wrong order.', {}],
    [1, 4, '18:47', 'Add .sort_values(ascending=False) at the end. I had the same with my survey.', { re: 4, react: { '🙏': [8] } }],
    [3, 1, '21:00', 'This week: dates. Bring a file with a date column.', {}],
    [6, 0, '17:40', 'Mine is my electricity bill again.', { react: { '😂': [1, 3] } }]] },
  { group: 'Hackathon: Team Blue', by: 27, day: 3, t: '18:30', people: [1, 11, 47], unread: [], lines: [
    [27, 3, '18:32', 'We have four people, so we are a team. Topic: finding a blood donor or the bus?', {}],
    [11, 3, '18:41', 'Donor. The bus already exists.', { react: { '👍': [1, 47] } }],
    [1, 3, '18:50', 'We must be careful with phone numbers. Nobody\'s number should be public.', { react: { '❤️': [27] } }],
    [47, 2, '19:10', 'First idea for the start page: one big button, "I need a donor".', {}],
    [27, 1, '20:05', 'Good. I write the plan until Wednesday and then we register for 22 January.', { react: { '👍': [1, 11, 47] } }]] },

  { project: 'bus', unread: [1], lines: [
    [1, 8, '21:45', 'Welcome both! I put the plan on the project page.', { react: { '👍': [9, 47] } }],
    [47, 7, '18:45', 'Screens are ready. I made the text large, because people read it while walking.', {}],
    [9, 7, '19:02', 'Looks great. Can the map be full width on a phone?', { re: 1 }],
    [47, 7, '19:05', 'Yes, I will change it tonight.', {}],
    [1, 2, '20:22', 'First real test done. Accuracy is about 20 metres, good enough for a bus.', { react: { '🎉': [9, 47] } }],
    [47, 0, '12:40', 'Vishnu asked to join and has three phones for testing. I would say yes.', {}],
    [9, 0, '12:44', 'Same here.', {}]] },
  { project: 'leaf', unread: [], lines: [
    [18, 4, '19:25', 'Do not be sad about the lower score. The old one was wrong.', { react: { '😂': [3, 8] } }],
    [3, 4, '19:33', 'I am sad for five minutes. Then we continue.', {}],
    [8, 1, '21:20', '81% on new pictures! Mostly it mixes up two diseases that also look alike to me.', { react: { '🎉': [3, 18] } }]] },
  { project: 'notes', unread: [], lines: [
    [27, 8, '20:50', 'Please try the search with subjects from your own department.', {}],
    [1, 5, '19:05', 'Eleven people tested it. Everyone searched for "stats" and found nothing, so we need short names.', { react: { '👍': [20, 27] } }],
    [20, 5, '19:20', 'Added. Good catch.', { re: 1 }],
    [20, 2, '16:50', 'Finished! Thank you both. Tea is on me tomorrow.', { react: { '🎉': [1, 27], '❤️': [1] } }]] },
  { project: 'spend', unread: [33], lines: [
    [6, 2, '18:20', 'One answer says 0 rupees for food and 4,000 for tea. I keep it, I believe it.', { react: { '😂': [28, 33] } }],
    [28, 0, '14:35', 'Three charts are ready. The last one needs a better title.', {}]] },

  { lounge: true, people: [1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 14, 18, 20, 21, 22, 23, 25, 27, 28, 32, 33, 41, 42, 47], unread: [1, 2], lines: [
    [22, 10, '10:30', 'Good morning everyone! Is this the place for things that are too small for a post?', { react: { '👍': [14, 18, 27] } }],
    [27, 10, '10:34', 'Exactly for that.', {}],
    [11, 8, '13:05', 'The canteen has parotta again today. This is important information.', { react: { '😂': [5, 9, 20, 25], '❤️': [22, 47] } }],
    [5, 8, '13:07', 'Running.', { re: 2, react: { '😂': [11] } }],
    [28, 6, '09:50', 'Is the computer lab open this Saturday?', {}],
    [20, 6, '10:02', 'Until 1, I was told. Ask at the office to be sure.', { re: 4, react: { '🙏': [28] } }],
    [14, 4, '17:15', 'We are looking for photos of the campus in the rain for the department magazine. Your own pictures only please.', {}],
    [41, 4, '17:40', 'I have some from July. I will bring them tomorrow.', { re: 6, react: { '🎉': [14] } }],
    [4, 2, '08:45', 'Question of the day: 15% of a number is 45. What is the number?', {}],
    [2, 2, '08:47', '300', { re: 8, react: { '🎉': [4], '👍': [10] } }],
    [33, 1, '19:00', 'To the 164 people who answered our survey: thank you! The report comes in January.', { react: { '❤️': [1, 6, 28, 21] } }],
    [42, 0, '16:10', 'Reminder: if a message says that you won a phone, you did not win a phone.', { react: { '😂': [1, 5, 23, 27, 32] } }],
    [23, 0, '16:14', 'But it had my name in it!', { re: 11, react: { '😂': [42, 11] } }],
    [47, 0, '18:40', 'Who stays for the project demo vote? It is in General Community.', {}]] }
];
