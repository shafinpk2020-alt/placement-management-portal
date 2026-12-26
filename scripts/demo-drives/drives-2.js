'use strict';
/** Second set of demo drives: two more per company, with several for arts, language and science students. */
const IT = 'Computer Science,Computer Application,Data Science and Analytics';
const LANGUAGES = 'English,Hindi,Arabic,Malayalam';
const SOCIAL = 'Economics,History,Islamic History,Political Science';
const SCIENCE = 'Mathematics,Statistics,Physics,Chemistry,Botany,Zoology';
const BUSINESS = 'Commerce,Business Administration,Economics';

module.exports = {
  'Prodev Info Solutions Pvt. Ltd.': [
    { title: 'DevOps Trainee', location: 'Mannarkkad (on campus)', ctc_min: 3.8, ctc_max: 5.8, bond_months: 12, openings: 3, min_cgpa: 6.5, max_backlogs: 0,
      allowed_departments: IT, rounds: 'Aptitude Test,Technical Interview,HR Interview', apply_deadline: '2027-02-05', drive_date: '2027-02-16',
      required_skills: 'Linux,Git', preferred_skills: 'Docker,AWS,Python',
      description: 'Help the delivery team build, release and monitor client applications.', responsibilities: 'Maintain build pipelines; watch servers and logs; write small automation scripts; document releases.' },
    { title: 'Technical Content Writer', location: 'Mannarkkad (on campus)', ctc_min: 2.6, ctc_max: 3.6, openings: 3, min_cgpa: 6, max_backlogs: 1,
      allowed_departments: `${LANGUAGES},Journalism and Mass Communication,${IT}`, rounds: 'Writing Test,Personal Interview', apply_deadline: '2027-01-27', drive_date: '2027-02-04',
      required_skills: 'Content Writing,Communication', preferred_skills: 'SEO,MS Office',
      description: 'Write clear help pages, product guides and blog posts for software clients.', responsibilities: 'Interview the development team; write and edit articles; keep help pages up to date.' }
  ],
  'G-TEC Education': [
    { title: 'Spoken English Trainer', location: 'Palakkad, Kerala', ctc_min: 2.5, ctc_max: 3.4, openings: 6, min_cgpa: 6, max_backlogs: 1,
      allowed_departments: `${LANGUAGES},${SOCIAL},Journalism and Mass Communication`, rounds: 'Written Test,Teaching Demo,HR Interview', apply_deadline: '2027-01-29', drive_date: '2027-02-09',
      required_skills: 'Communication,English', preferred_skills: 'Teaching,Public Speaking',
      description: 'Run spoken English and interview-skills classes for college students and job seekers.', responsibilities: 'Take small-group classes; prepare practice activities; track how each student improves.' },
    { title: 'Academic Coordinator', location: 'Kochi, Kerala', ctc_min: 2.4, ctc_max: 3.3, openings: 5, min_cgpa: 5.5, max_backlogs: 1,
      allowed_departments: '', rounds: 'Aptitude Test,Personal Interview', apply_deadline: '2027-02-08', drive_date: '2027-02-17',
      required_skills: 'Communication,MS Office', preferred_skills: 'MS Excel',
      description: 'Keep course batches running smoothly at a training centre. Open to every department.', responsibilities: 'Plan timetables; record attendance; support trainers and students; prepare weekly reports.' }
  ],
  'Infopark Works': [
    { title: 'Mobile App Developer Trainee', location: 'Kakkanad, Kochi', ctc_min: 4, ctc_max: 6.5, openings: 4, min_cgpa: 6.5, max_backlogs: 0,
      allowed_departments: IT, rounds: 'Online Assessment,Coding Round,Technical Interview,HR Interview', apply_deadline: '2027-02-10', drive_date: '2027-02-19',
      required_skills: 'JavaScript,React', preferred_skills: 'React Native,Git,REST APIs',
      description: 'Build the mobile apps that drivers and warehouse staff use every day.', responsibilities: 'Develop app screens; connect them to APIs; test on real devices; fix reported issues.' },
    { title: 'HR and Operations Intern', role_type: 'internship', location: 'Kakkanad, Kochi', stipend: 10000, openings: 3, min_cgpa: 6, max_backlogs: 1,
      allowed_departments: `Business Administration,Commerce,Psychology,English,${SOCIAL}`, rounds: 'Group Discussion,Personal Interview', apply_deadline: '2027-02-02', drive_date: '2027-02-11',
      required_skills: 'Communication,MS Excel', preferred_skills: 'MS Office',
      description: 'A six-month internship supporting hiring, onboarding and office operations.', responsibilities: 'Schedule interviews; keep employee records; help plan team events; prepare monthly summaries.' }
  ],
  'SouthLedger Advisory': [
    { title: 'GST and Payroll Executive', location: 'Coimbatore, Tamil Nadu', ctc_min: 3.2, ctc_max: 4.4, openings: 4, min_cgpa: 6.5, max_backlogs: 0,
      allowed_departments: BUSINESS, rounds: 'Accounts Test,Technical Interview,HR Interview', apply_deadline: '2027-02-03', drive_date: '2027-02-12',
      required_skills: 'GST,Tally,MS Excel', preferred_skills: 'Payroll,Accounting',
      description: 'Handle GST filing and monthly payroll for small and medium businesses.', responsibilities: 'Prepare GST returns; process payroll; reconcile tax credits; answer client questions.' },
    { title: 'Client Relations Associate', location: 'Kozhikode, Kerala', ctc_min: 2.6, ctc_max: 3.8, openings: 5, min_cgpa: 5.5, max_backlogs: 2,
      allowed_departments: `${BUSINESS},Tourism and Hospitality Management,${LANGUAGES}`, rounds: 'Group Discussion,Personal Interview', apply_deadline: '2027-02-12', drive_date: '2027-02-23',
      required_skills: 'Communication', preferred_skills: 'MS Excel,Sales',
      description: 'Be the first contact for small businesses that need accounting help.', responsibilities: 'Meet new clients; collect documents; follow up on requests; keep client records current.' }
  ],
  'Zenith Analytics': [
    { title: 'Business Analyst Trainee', location: 'Bengaluru, Karnataka', ctc_min: 4.2, ctc_max: 6.5, openings: 4, min_cgpa: 7, max_backlogs: 0,
      allowed_departments: `${IT},Mathematics,Statistics,${BUSINESS}`, rounds: 'Aptitude Test,Case Interview,HR Interview', apply_deadline: '2027-02-09', drive_date: '2027-02-18',
      required_skills: 'MS Excel,Communication', preferred_skills: 'SQL,Power BI,Data Analysis',
      description: 'Work between clients and the data team to turn business questions into reports.', responsibilities: 'Gather requirements; analyse data in Excel; prepare presentations; check report quality.' },
    { title: 'Research and Survey Intern', role_type: 'internship', location: 'Remote / Bengaluru', stipend: 11000, openings: 6, min_cgpa: 6, max_backlogs: 1,
      allowed_departments: `${SCIENCE},${SOCIAL},Psychology`, rounds: 'Written Test,Personal Interview', apply_deadline: '2027-02-15', drive_date: '2027-02-24',
      required_skills: 'Research,MS Excel', preferred_skills: 'Statistics,Data Analysis',
      description: 'A four-month internship collecting and checking survey data for market studies.', responsibilities: 'Design short surveys; collect and clean responses; summarise findings in plain language.' }
  ],
  'Sha Ltd': [
    { title: 'Network Support Trainee', location: 'Kozhikode', ctc_min: 2.5, ctc_max: 3.8, openings: 4, min_cgpa: 6, max_backlogs: 1,
      allowed_departments: `${IT},Physics`, rounds: 'Technical Test,Technical Interview,HR Interview', apply_deadline: '2027-02-04', drive_date: '2027-02-15',
      required_skills: 'Networking', preferred_skills: 'Linux,Communication',
      description: 'Install and look after office networks for local businesses.', responsibilities: 'Set up routers and switches; trace faults; keep network diagrams; support staff on site.' },
    { title: 'Digital Forensics Intern', role_type: 'internship', location: 'Kozhikode', stipend: 12000, openings: 2, min_cgpa: 7, max_backlogs: 0,
      allowed_departments: `Forensic Science,${IT}`, rounds: 'Aptitude Test,Technical Interview', apply_deadline: '2027-02-16', drive_date: '2027-02-25',
      required_skills: 'Digital Forensics', preferred_skills: 'Linux,Networking,Python',
      description: 'A six-month internship with the security team, learning how digital evidence is examined.', responsibilities: 'Help copy and examine test devices; keep evidence records; write short case notes.' }
  ]
};
