'use strict';
/** Third set of demo drives: written to suit student3 (Physics; Python, Machine Learning, Power BI, Java, Content Writing). */
const FIELDS = 'Physics,Mathematics,Statistics,Computer Science,Computer Application,Data Science and Analytics';

module.exports = {
  'Zenith Analytics': [
    { title: 'Associate Data Scientist', location: 'Bengaluru, Karnataka', ctc_min: 5.5, ctc_max: 8.5, openings: 3, min_cgpa: 7.5, max_backlogs: 0, min_tenth: 60, min_twelfth: 60,
      allowed_departments: FIELDS, rounds: 'Aptitude Test,Python Test,Technical Interview,HR Interview', apply_deadline: '2027-02-11', drive_date: '2027-02-22',
      required_skills: 'Python,Machine Learning', preferred_skills: 'Power BI,Statistics',
      description: 'Build and test prediction models for retail and finance clients.', responsibilities: 'Prepare data; train and compare models in Python; explain results to clients in simple reports.' }
  ],
  'Prodev Info Solutions Pvt. Ltd.': [
    { title: 'Python and Reporting Developer', location: 'Mannarkkad (on campus)', ctc_min: 4, ctc_max: 6, openings: 4, min_cgpa: 7, max_backlogs: 0,
      allowed_departments: FIELDS, rounds: 'Aptitude Test,Coding Round,Technical Interview,HR Interview', apply_deadline: '2027-02-06', drive_date: '2027-02-17',
      required_skills: 'Python,Power BI', preferred_skills: 'Java,SQL',
      description: 'Write the scripts and dashboards that clients use to follow their daily work.', responsibilities: 'Automate data collection in Python; build Power BI dashboards; fix data errors; support client teams.' }
  ],
  'G-TEC Education': [
    { title: 'Science and Technology Content Developer', location: 'Kochi, Kerala', ctc_min: 3.2, ctc_max: 4.5, openings: 4, min_cgpa: 6.5, max_backlogs: 1,
      allowed_departments: `${FIELDS},Chemistry`, rounds: 'Writing Test,Teaching Demo,HR Interview', apply_deadline: '2027-02-13', drive_date: '2027-02-24',
      required_skills: 'Content Writing', preferred_skills: 'Python,Communication',
      description: 'Create lessons and practice material for science and beginner programming courses.', responsibilities: 'Write lessons and worked examples; prepare quizzes; review material with trainers.' }
  ]
};
