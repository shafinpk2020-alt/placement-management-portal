'use strict';
/** Who joins, what stands under their name, who knows whom. Numbers are student numbers. */
module.exports = {
  headlines: {
    1: 'Turning survey data into charts people understand', 2: 'Learning machine learning, one small dataset at a time', 3: 'Physics student who fell for data',
    4: 'Aptitude every morning, code every evening', 5: 'Databases and mock interviews', 6: 'Dashboards, data cleaning and long walks', 7: 'Writing, marketing and a bit of C++',
    8: 'Maths student with too many ideas', 9: 'I build the back end', 10: 'Excel by day, React by night', 11: 'Maths, Git and tea breaks', 14: 'Journalism student who writes code',
    15: 'Commerce with Python', 18: 'Statistics explained without fear', 20: 'SQL, web apps and tidy notes', 21: 'Business student, data analyst in the making', 22: 'Learning Figma and saying hello to everyone',
    23: 'Physics, C++ and security labs', 25: 'React beginner from Commerce', 27: 'Full stack, currently breaking React', 28: 'Power BI and clean charts', 32: 'Computer Science, machine learning and good questions',
    33: 'Economics student working with survey data', 41: 'Forensic Science and careful records', 42: 'Java, data and safe websites', 47: 'Designing screens that need no manual'
  },
  /** Channels followed beside General Community, which everyone here follows. */
  follows: {
    2: ['ai-ml', 'careers', 'internships', 'academic-help'], 3: ['ai-ml', 'academic-help', 'projects'], 4: ['internships', 'careers', 'projects'], 5: ['careers', 'cybersecurity'], 6: ['ai-ml', 'careers'],
    7: ['careers', 'innovation'], 8: ['ai-ml', 'innovation'], 9: ['projects', 'showcase'], 10: ['internships', 'projects'], 11: ['innovation', 'projects'], 14: ['showcase', 'innovation', 'ai-ml'],
    15: ['careers', 'internships'], 18: ['ai-ml', 'academic-help'], 20: ['academic-help', 'projects', 'innovation'], 21: ['internships', 'careers', 'academic-help'], 22: ['innovation', 'internships', 'showcase'],
    23: ['cybersecurity', 'academic-help', 'projects'], 25: ['careers', 'internships'], 27: ['projects', 'innovation', 'showcase'], 28: ['academic-help', 'showcase', 'careers'], 32: ['ai-ml', 'showcase'],
    33: ['careers', 'ai-ml', 'innovation'], 41: ['cybersecurity', 'projects'], 42: ['cybersecurity', 'internships'], 47: ['projects', 'showcase']
  },
  /** [who asks, who answers] */
  connected: [[1, 9], [1, 47], [20, 1], [1, 3], [18, 1], [1, 5], [23, 1], [27, 1], [1, 25], [2, 4], [2, 10], [18, 2], [6, 2], [28, 2], [3, 18], [3, 8], [8, 6], [5, 32], [5, 21], [9, 47], [9, 27], [27, 47], [27, 11],
    [23, 42], [42, 41], [20, 27], [20, 28], [22, 14], [14, 32], [15, 25], [15, 10], [33, 28], [33, 6], [21, 4], [21, 22], [7, 14], [11, 23]],
  /** Still waiting for an answer. */
  waiting: [[28, 1], [14, 1], [1, 41], [33, 2], [10, 27], [22, 9]]
};
