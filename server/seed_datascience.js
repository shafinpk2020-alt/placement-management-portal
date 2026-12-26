'use strict';
/* ==========================================================================
   MESKC Skill Academy — "Data Science and Analytics – Professional Training"
   (code DATASC01, 60 hours, 8 modules)

   Added once at start by utils/courseSeeder.js; never re-created after staff
   edit, rename or delete it. Practicals run as Python 3 with the standard
   library only (the portal has no pandas). Each `solution` is a reference
   answer for qa/new-courses.test.js and is not stored.
   ========================================================================== */
const { seedCourse } = require('./utils/courseSeeder');

const CODE = 'DATASC01';
const L = (...lines) => lines.join('\n');
const READ_LINES = L('import sys', '', 'lines = [l.strip() for l in sys.stdin if l.strip()]');
const yt = (id) => `https://www.youtube.com/watch?v=${id}`;

const COURSE = {
  code: CODE,
  title: 'Data Science and Analytics – Professional Training',
  subtitle: 'Python, pandas, statistics, SQL, Power BI and forecasting — turn raw data into decisions people can trust',
  category: 'Data Science & Analytics',
  level: 'Beginner to Intermediate',
  hours: 60,
  course_type: 'Professional Skill Development',
  delivery_mode: 'Online',
  target_audience: 'Data Science, Statistics, Mathematics, Economics, Commerce and Computer Science students',
  tech: ['python', 'numpy', 'pandas', 'statistics', 'sql', 'visualization', 'powerbi', 'excel'],
  accent: 'teal',
  description: L(
    'Every organisation collects data, but few people can turn it into a clear answer. This 60-hour professional programme teaches the complete path of an analyst: ask a good question, collect and clean the data, explore it, test what you found, and explain it so that someone can act.',
    '',
    'You start with the way analysts think and with Python for data. You then clean and summarise tables with pandas, learn the statistics that keep conclusions honest, query databases with SQL, and build charts and Power BI dashboards. The last modules cover prediction with regression, simple forecasting, A/B tests, privacy and a full project.',
    '',
    'Every module combines video lessons, written notes, downloadable PDF study notes, a Python practical checked by the portal, a module quiz and an assignment reviewed by the Academy office. A final analysis project and a final examination lead to a verifiable certificate of completion.'
  ),
  outcomes: [
    'Turn a business question into one that data can answer',
    'Load, clean and reshape data with Python and pandas',
    'Summarise data with the right averages and measures of spread',
    'Tell correlation from causation and test a claim with evidence',
    'Write SQL queries with filters, joins and groups',
    'Choose the right chart and build a Power BI dashboard',
    'Fit and judge a regression model and a simple forecast',
    'Present findings clearly, honestly and with respect for privacy'
  ],
  prerequisites: 'School mathematics and basic computer skills. No programming experience is needed, though the Academy\'s Introduction to Python course is a helpful start. Use a computer that can run Python (or the free Google Colab in a browser); Power BI Desktop needs Windows.'
};

const MODULES = [
  /* ------------------------------------------------------------------ 1 */
  {
    title: 'Introduction to Data Science', hours: 5,
    summary: 'What analysts do, the types of data, good questions and data quality.',
    objectives: [
      'Describe the steps of a data project',
      'Tell apart the main types of data and analytics',
      'Write a question that data can answer',
      'Find common quality problems in a data set'
    ],
    lessons: [
      {
        title: 'What is data science?', type: 'video', minutes: 20, video: yt('X3paOmcrTjQ'),
        summary: 'The work, the roles and the path of a project.',
        content: L(
          '## In one sentence',
          'Data science uses **data, statistics and programming** to answer questions and support decisions.',
          '',
          '## The steps of a project',
          '1. **Ask**: what decision will this support?',
          '2. **Collect**: files, databases, surveys, sensors.',
          '3. **Clean**: correct errors, gaps and duplicates. This often takes the most time.',
          '4. **Explore**: summaries and charts.',
          '5. **Model or test**: predict, or check a claim.',
          '6. **Communicate**: a report, a dashboard, a recommendation.',
          'You often go back a step. That is normal.',
          '',
          '## Common roles',
          '- **Data analyst**: reports, dashboards and answers to business questions.',
          '- **Data scientist**: models, experiments and predictions.',
          '- **Data engineer**: the pipelines and databases that deliver the data.',
          '',
          'A good first job is data analyst or MIS executive. Employers look for Excel, SQL, one dashboard tool, clear writing and a small portfolio.'
        )
      },
      {
        title: 'Types of data and analytics', type: 'reading', minutes: 30,
        summary: 'The words you need before you open a file.',
        content: L(
          '## Types of data',
          '- **Categorical, nominal**: names without order (department, city).',
          '- **Categorical, ordinal**: names with an order (poor, fair, good).',
          '- **Numerical, discrete**: counts (number of students).',
          '- **Numerical, continuous**: measurements (height, time, price).',
          'A phone number or a PIN code is made of digits, but it is a **label**: its average means nothing.',
          '',
          '## Structure',
          '- **Structured**: rows and columns, as in a spreadsheet.',
          '- **Semi-structured**: JSON and XML.',
          '- **Unstructured**: text, pictures, sound.',
          '',
          '## Four kinds of analytics',
          '- **Descriptive**: what happened? Sales fell 8% in June.',
          '- **Diagnostic**: why? Two shops were closed.',
          '- **Predictive**: what may happen next?',
          '- **Prescriptive**: what should we do?',
          '',
          '## Tidy tables',
          'One row for each observation, one column for each variable, one value in each cell. Most tools expect this shape.'
        )
      },
      {
        title: 'Good questions and good data', type: 'reading', minutes: 35,
        summary: 'A clear question, a fair sample and data you can trust.',
        content: L(
          '## From vague to clear',
          'Vague: *"How are our students doing?"*',
          'Clear: *"Did the pass rate in first-semester Statistics change between 2024 and 2025, and in which departments?"*',
          'A clear question names the **measure**, the **group** and the **time**.',
          '',
          '## Population and sample',
          'The **population** is everyone you want to know about. The **sample** is the part you measured. A sample is useful only when it represents the population.',
          '',
          '## Common kinds of bias',
          '- **Selection bias**: asking only the students in the library how much people read.',
          '- **Non-response bias**: only the very happy and the very angry answer.',
          '- **Survivorship bias**: studying only the businesses that did not close.',
          '- **Leading questions**: "How much did you enjoy our excellent service?"',
          '',
          '## Six checks of data quality',
          'Is it **complete**, **correct**, **consistent**, **up to date**, **unique** (no duplicates) and **valid** (in the allowed range)?',
          '',
          '## Keep a data dictionary',
          'For each column write the meaning, unit, type, allowed values and source. Future you will be grateful.'
        )
      },
      {
        title: 'Practical: first look at a data set', type: 'practical', minutes: 30,
        summary: 'Count records, gaps and groups.',
        content: L('## Activity', 'The first thing an analyst does with a new file is count: how many rows, how many gaps, how many groups. Do it here in plain Python.', '', 'New to Python? `line.split(",")` splits text at commas, `float("71.5")` makes a number, and `set(...)` keeps each value only once. The starter code already reads the input.'),
        activity: {
          check: 'auto', language: 'python',
          instructions: L(
            'Each input line is "<name>,<department>,<marks>". The marks may be empty.',
            'Print four lines: "Records: <n>", "Missing marks: <n>", "Average: <average of the marks that exist, 2 decimals>" and "Departments: <number of different departments>".'
          ),
          starter: L(READ_LINES, '', 'marks = []', 'departments = set()', 'missing = 0', 'for line in lines:', '    name, department, mark = line.split(",")', '    # collect the marks, count the gaps and remember the department', '', 'print("Records:", len(lines))', ''),
          stdin: 'Anu,Statistics,78\nBasil,Commerce,\nChitra,Economics,64\nDanish,Commerce,71\nElsa,Statistics,72\nFaris,Economics,\n',
          expected: 'Records: 6\nMissing marks: 2\nAverage: 71.25\nDepartments: 3',
          solution: L(READ_LINES, 'marks = []', 'departments = set()', 'missing = 0', 'for line in lines:', '    name, department, mark = line.split(",")', '    departments.add(department)', '    if mark:', '        marks.append(float(mark))', '    else:', '        missing += 1',
            'print("Records:", len(lines))', 'print("Missing marks:", missing)', 'print("Average: {:.2f}".format(sum(marks) / len(marks)))', 'print("Departments:", len(departments))')
        }
      }
    ],
    quiz: {
      title: 'Module 1 quiz: data foundations',
      questions: [
        ['Which question can data answer most directly?', ['Is our college good?', 'Did attendance in semester 1 fall between 2024 and 2025?', 'What do people think about everything?', 'Why do some students find college life more difficult than others?'], 1, 'It names a measure, a group and a time.'],
        ['A PIN code is stored as 678583. What kind of data is it really?', ['Continuous', 'Ordinal', 'Discrete', 'Nominal'], 3, 'It is a label for a place; arithmetic on it has no meaning.'],
        ['"Sales will probably rise in December" is an example of which analytics?', ['Predictive', 'Descriptive', 'Diagnostic', 'Prescriptive'], 0, 'It is about what may happen next.'],
        ['You survey only people who are leaving a gym about how often they exercise. What is the main problem?', ['Too many columns', 'Duplicate rows', 'Selection bias', 'Rounding errors'], 2, 'Gym visitors do not represent everyone.'],
        ['In a tidy table, what is one row?', ['One variable', 'One observation', 'One chart', 'One department'], 1, 'Each column is a variable and each row an observation.'],
        ['Which step usually takes the most time in a real project?', ['Choosing colours for the final charts', 'Choosing colours', 'Naming the file', 'Cleaning and preparing the data'], 3, 'Real data has gaps, errors and duplicates.']
      ]
    },
    assignment: {
      title: 'Assignment 1: Plan a small data project', type: 'text', due_days: 7,
      instructions: L(
        'Choose a decision at your college, at home or in a local business that data could support. Do not collect personal data for this task.',
        'Write: one clear question; the population and how you would take a fair sample; a data dictionary for at least six columns (meaning, type, unit, allowed values); three quality problems you expect and how you would check for each; and one possible bias.',
        'At least 400 words.'
      )
    }
  },

  /* ------------------------------------------------------------------ 2 */
  {
    title: 'Python and NumPy for Data', hours: 8,
    summary: 'Notebooks, Python essentials for analysts, arrays and fast calculations.',
    objectives: [
      'Work in a notebook such as Jupyter or Google Colab',
      'Use lists, dictionaries, loops and functions on data',
      'Create NumPy arrays and calculate without loops',
      'Filter an array with a condition'
    ],
    lessons: [
      {
        title: 'Your workspace: notebooks', type: 'reading', minutes: 30,
        summary: 'Jupyter and Google Colab, and habits that keep work repeatable.',
        content: L(
          '## Why notebooks',
          'A notebook mixes code, results, charts and notes in one page. Use **Google Colab** in a browser with nothing to install, or **Jupyter** on your own computer.',
          '',
          '## Good habits',
          '- Put the question and the data source in the first cell.',
          '- Keep one idea in each cell, with a short note above it.',
          '- Never change the original data file. Read it, and save results under a new name.',
          '- Before you share, choose **Restart and run all**. If it fails, a cell depended on something you deleted.',
          '',
          '## Install the tools locally',
          'If you use your own computer, create a virtual environment so that projects do not disturb each other.'
        ),
        code: L('python -m venv .venv', '.venv\\Scripts\\activate          # Linux and macOS: source .venv/bin/activate', 'pip install jupyter numpy pandas matplotlib', 'jupyter notebook'),
        codeLanguage: 'bash'
      },
      {
        title: 'Python essentials for analysts', type: 'video', minutes: 60, video: yt('r-uOLxNrNk8'),
        summary: 'Lists, dictionaries, loops and functions. Watch the opening sections now and return to the rest in modules 3 and 6.',
        content: L(
          '## The parts you will use every day',
          '- A **list** keeps values in order: `[72, 64, 90]`.',
          '- A **dictionary** links a key with a value: `{"Anu": 72}`.',
          '- A **loop** repeats, an **if** decides, and a **function** gives a name to steps you use again.',
          '',
          '## List comprehensions',
          '`[m for m in marks if m >= 40]` reads as "every m in marks where m is at least 40".',
          '',
          '## Grouping by hand',
          'To total by group, keep a dictionary: look up the current total, add the new value, and store it again. pandas does this for you later, but the idea is the same.'
        ),
        code: L('sales = [("Tea", 120), ("Coffee", 200), ("Tea", 80)]', '', 'totals = {}', 'for item, amount in sales:', '    totals[item] = totals.get(item, 0) + amount', '', 'print(totals)          # {\'Tea\': 200, \'Coffee\': 200}')
      },
      {
        title: 'NumPy arrays', type: 'video', minutes: 60, video: yt('QUT1VHiLmmI'),
        summary: 'Fast calculation on whole columns of numbers.',
        content: L(
          '## Why NumPy',
          'A NumPy **array** keeps numbers of one type together in memory, so calculations on a whole array are short to write and much faster than a Python loop.',
          '',
          '## Three ideas',
          '- **Vectorised arithmetic**: `prices * 1.18` changes every value.',
          '- **Boolean filtering**: `marks[marks >= 40]` keeps the values where the condition is true.',
          '- **Axis**: in a table, `axis=0` works down the columns and `axis=1` across the rows.',
          '',
          '## Missing numbers',
          'A missing number is `np.nan`. Any normal sum with NaN gives NaN; use `np.nanmean` to skip the gaps.'
        ),
        code: L('import numpy as np', '', 'marks = np.array([35, 72, 88, 40])', 'print(marks.mean())            # 58.75', 'print(marks[marks >= 40])      # [72 88 40]', 'print((marks >= 40).mean())    # 0.75, the pass rate', '', 'table = np.array([[1, 2], [3, 4]])', 'print(table.sum(axis=0))       # [4 6]')
      },
      {
        title: 'Practical: scale values to 0–1', type: 'practical', minutes: 40,
        summary: 'Min-max scaling, step by step.',
        content: L('## Activity', 'Columns with different units (rupees, years, marks) are often scaled to the range 0 to 1 before they are compared or used in a model.', '', 'The formula is **(value - smallest) / (largest - smallest)**.', '', 'In NumPy this is one line: `(x - x.min()) / (x.max() - x.min())`. Here you write it in plain Python to see each step.'),
        activity: {
          check: 'auto', language: 'python',
          instructions: L('Each input line is one number.', 'Scale every number with min-max scaling and print "<number> -> <scaled, 2 decimals>" in the original order. The numbers are whole numbers.'),
          starter: L(READ_LINES, '', 'values = [int(l) for l in lines]', '# find the smallest and the largest value, then print each scaled value', ''),
          stdin: '20\n50\n10\n42\n30\n',
          expected: '20 -> 0.25\n50 -> 1.00\n10 -> 0.00\n42 -> 0.80\n30 -> 0.50',
          solution: L(READ_LINES, 'values = [int(l) for l in lines]', 'low, high = min(values), max(values)', 'for v in values:', '    print("{} -> {:.2f}".format(v, (v - low) / (high - low)))')
        }
      }
    ],
    quiz: {
      title: 'Module 2 quiz: Python and NumPy',
      questions: [
        ['What does [m for m in marks if m >= 40] give?', ['The number of marks that are 40 or more', 'The highest mark', 'A list of the marks that are 40 or more', 'True or False'], 2, 'A comprehension with a condition keeps the matching values.'],
        ['prices is a NumPy array. What does prices * 2 do?', ['Doubles every value', 'Repeats the array twice', 'Raises an error', 'Doubles only the first value'], 0, 'Arithmetic is applied to every element.'],
        ['What does (marks >= 40).mean() calculate?', ['The average mark', 'The average of all the marks from 40 upwards', 'The number 40', 'The share of marks that are 40 or more'], 3, 'True counts as 1 and False as 0.'],
        ['Why run "Restart and run all" before sharing a notebook?', ['It makes the file smaller and faster to open', 'It proves the notebook works from top to bottom', 'It hides the code', 'It removes missing values'], 1, 'Hidden leftovers from deleted cells are a common cause of errors.'],
        ['In a NumPy table, what does sum(axis=0) return?', ['One total for each column', 'One total for each row', 'The first value', 'The number of rows'], 0, 'axis=0 goes down the rows, giving a result per column.'],
        ['Which structure links a name with a value?', ['A list', 'A comment', 'A dictionary', 'A loop'], 2, 'A dictionary stores key and value pairs.']
      ]
    },
    assignment: {
      title: 'Assignment 2: Marks analysis notebook', type: 'text_link', due_days: 7,
      instructions: L(
        'In Colab or Jupyter, create an array of at least 30 invented marks in 3 subjects (a table of 30 rows and 3 columns).',
        'Calculate the mean, highest and lowest mark of each subject, the pass rate of each subject, the total of each student, and the students above the class average. Use NumPy without loops where you can.',
        'Submit the link to the notebook (viewable by anyone with the link) or its GitHub address, and describe your three main results in the text box.'
      )
    }
  },

  /* ------------------------------------------------------------------ 3 */
  {
    title: 'Data Cleaning and Analysis with pandas', hours: 8,
    summary: 'DataFrames, filters, missing values, duplicates, grouping and joining.',
    objectives: [
      'Load a CSV file and inspect it',
      'Select rows and columns with conditions',
      'Correct types, gaps, duplicates and inconsistent text',
      'Summarise with groupby and combine tables with merge'
    ],
    lessons: [
      {
        title: 'DataFrames: load and inspect', type: 'video', minutes: 40, video: yt('ZyhVh-qRZPA'),
        summary: 'Open a file and learn its shape.',
        content: L(
          '## Series and DataFrame',
          'A **DataFrame** is a table; each of its columns is a **Series**.',
          '',
          '## Five commands for every new file',
          '- `df.head()` the first rows',
          '- `df.shape` the number of rows and columns',
          '- `df.info()` the types and the non-missing counts',
          '- `df.describe()` a summary of the numbers',
          '- `df["city"].value_counts()` how often each value appears',
          '',
          '## Select and filter',
          'Use `loc` with labels and conditions, and `iloc` with positions. Put each condition in brackets and join them with `&` (and) or `|` (or).'
        ),
        code: L('import pandas as pd', '', 'df = pd.read_csv("orders.csv", parse_dates=["order_date"])', 'print(df.shape)', '', 'big = df.loc[(df["amount"] > 1000) & (df["city"] == "Palakkad"), ["order_id", "amount"]]', 'print(big.sort_values("amount", ascending=False).head())')
      },
      {
        title: 'Cleaning: types, gaps and duplicates', type: 'video', minutes: 45, video: yt('KdmPHEnPJPs'),
        summary: 'Repair the data without hiding the problem.',
        content: L(
          '## Text',
          '`" palakkad "`, `"PALAKKAD"` and `"Palakkad"` are three different values to a computer. Remove spaces with `str.strip()` and make the case equal with `str.title()`.',
          '',
          '## Types',
          '`pd.to_numeric(df["amount"], errors="coerce")` turns text into numbers and makes impossible values missing. Count how many became missing, and look at them.',
          '',
          '## Missing values: three choices',
          '- **Remove** the rows, when they are few and missing by chance.',
          '- **Fill** them, for example with the median, and say so in the report.',
          '- **Keep** them as their own group, when the gap itself has a meaning.',
          'Do not fill gaps with 0 unless 0 is the true value: it pulls the average down.',
          '',
          '## Duplicates',
          'Check `df.duplicated().sum()` first. Two equal rows may be an error, or two real purchases. An order number settles it.',
          '',
          '## Keep a cleaning log',
          'Write down every change and how many rows it touched, so that another person can repeat your work.'
        ),
        code: L('df["city"] = df["city"].str.strip().str.title()', 'df["amount"] = pd.to_numeric(df["amount"], errors="coerce")', 'print(df.isna().sum())', '', 'df = df.drop_duplicates(subset="order_id")', 'df = df.dropna(subset=["amount"])')
      },
      {
        title: 'Group, aggregate and join', type: 'video', minutes: 50, video: yt('txMdrV1Ut64'),
        summary: 'Split, apply, combine: the core of analysis.',
        content: L(
          '## Split, apply, combine',
          '`groupby` **splits** the rows into groups, **applies** a calculation to each, and **combines** the results into a new table.',
          '',
          '## Always show the count',
          'An average from 2 orders and an average from 2,000 orders do not deserve the same trust. Show the group size next to the average.',
          '',
          '## Joining tables',
          '- `how="inner"` keeps only the keys found in both tables.',
          '- `how="left"` keeps every row of the left table, with gaps where there is no match.',
          'Compare the number of rows before and after a merge. If it grew when you did not expect it, a key is repeated in the other table.',
          '',
          '## Pivot tables',
          '`df.pivot_table(index="city", columns="month", values="amount", aggfunc="sum")` gives the same result as a pivot table in Excel.'
        ),
        code: L('summary = (df.groupby("city")', '             .agg(orders=("amount", "size"), average=("amount", "mean"))', '             .sort_values("average", ascending=False))', '', 'full = orders.merge(customers, on="customer_id", how="left")', 'print(len(orders), len(full))     # should be equal')
      },
      {
        title: 'Practical: clean and summarise orders', type: 'practical', minutes: 45,
        summary: 'Repair messy text and group by city.',
        content: L('## Activity', 'A shop sends you a list of orders typed by three different people. Clean it and give the average order in each city.', '', 'Useful: `text.strip().title()` repairs a city name, and `text.isdigit()` is True when the text contains only digits.'),
        activity: {
          check: 'auto', language: 'python',
          instructions: L(
            'Each input line is "<city>,<amount>". City names have extra spaces and mixed capitals. Skip a row when the amount is empty or is not a whole number.',
            'For each city in alphabetical order print "<City>: <n> orders, average <average, 2 decimals>".',
            'Then print "Skipped rows: <n>".'
          ),
          starter: L(READ_LINES, '', 'groups = {}', 'skipped = 0', 'for line in lines:', '    city, amount = line.split(",")', '    # clean the city, check the amount and add it to its group', '', 'print("Skipped rows:", skipped)', ''),
          stdin: ' palakkad ,1200\nPALAKKAD,800\nThrissur,abc\nThrissur,500\nmalappuram,\nMalappuram,700\nthrissur , 900\nMalappuram,650\n',
          expected: 'Malappuram: 2 orders, average 675.00\nPalakkad: 2 orders, average 1000.00\nThrissur: 2 orders, average 700.00\nSkipped rows: 2',
          solution: L(READ_LINES, 'groups = {}', 'skipped = 0', 'for line in lines:', '    city, amount = line.split(",")', '    city, amount = city.strip().title(), amount.strip()', '    if not amount.isdigit():', '        skipped += 1', '        continue', '    groups.setdefault(city, []).append(int(amount))',
            'for city in sorted(groups):', '    g = groups[city]', '    print("{}: {} orders, average {:.2f}".format(city, len(g), sum(g) / len(g)))', 'print("Skipped rows:", skipped)')
        }
      }
    ],
    quiz: {
      title: 'Module 3 quiz: pandas',
      questions: [
        ['Which command shows the column types and how many values are not missing?', ['df.head()', 'df.info()', 'df.shape', 'df.plot()'], 1, 'info() lists the types and the non-null counts.'],
        ['What does errors="coerce" do in pd.to_numeric?', ['Stops with an error', 'Changes every bad value it finds to 0', 'Deletes the column', 'Makes values it cannot convert missing'], 3, 'They become NaN, so count and inspect them.'],
        ['Why is filling missing incomes with 0 usually wrong?', ['It lowers the average falsely', 'pandas does not allow it', 'It deletes rows', 'It changes the column name'], 0, 'A missing income is unknown, not zero.'],
        ['You want every order, even when the customer details are missing. Which merge fits, with orders on the left?', ['inner', 'right', 'left', 'cross'], 2, 'A left join keeps every row of the left table.'],
        ['After a merge the table has more rows than before. What is the likely reason?', ['The file was closed', 'The key is repeated in the other table', 'The dates are wrong', 'The numbers were rounded during the merge'], 1, 'Each repeated key creates another matching row.'],
        ['Which number should stand next to a group average?', ['The file size', 'The column width', 'The row index', 'The group size'], 3, 'An average from very few rows is unreliable.']
      ]
    },
    assignment: {
      title: 'Assignment 3: Clean a real public data set', type: 'text_link', due_days: 7,
      instructions: L(
        'Download a public data set without personal data, for example from data.gov.in or Kaggle. Check its licence and name the source.',
        'In a notebook: inspect it, repair types and text, deal with missing values and duplicates, and give at least three grouped summaries.',
        'Include a cleaning log: each change, the reason and the number of rows touched. Submit the notebook link and a summary of at least 150 words.'
      )
    }
  },

  /* ------------------------------------------------------------------ 4 */
  {
    title: 'Statistics for Decisions', hours: 8,
    summary: 'Averages, spread, distributions, outliers and correlation.',
    objectives: [
      'Choose between mean, median and mode',
      'Describe spread with the range, IQR and standard deviation',
      'Use the normal distribution and z-scores',
      'Interpret a correlation without claiming a cause'
    ],
    lessons: [
      {
        title: 'Centre and spread', type: 'video', minutes: 40, video: yt('SzZ6GpcfoQY'),
        summary: 'Mean, median, variance and standard deviation.',
        content: L(
          '## Centre',
          '- **Mean**: the sum divided by the count. One extreme value can move it a lot.',
          '- **Median**: the middle value after sorting. It resists extremes.',
          '- **Mode**: the most frequent value. It also works for categories.',
          '',
          '## Example',
          'Five monthly incomes in rupees: 18,000, 20,000, 21,000, 22,000 and 3,00,000. The mean is 76,200, which describes nobody. The median, 21,000, is a fair summary.',
          '',
          '## Spread',
          '- **Range**: largest minus smallest.',
          '- **Interquartile range (IQR)**: the width of the middle half, Q3 - Q1.',
          '- **Standard deviation (SD)**: the typical distance from the mean, in the same unit as the data.',
          '',
          '## Sample or population?',
          'For a sample, divide by **n - 1**; for a whole population, by **n**. In pandas `std()` uses n - 1, while NumPy `std()` uses n unless you write `ddof=1`.'
        ),
        code: L('import statistics as st', '', 'income = [18000, 20000, 21000, 22000, 300000]', 'print(st.mean(income))       # 76200', 'print(st.median(income))     # 21000', 'print(st.stdev(income))      # sample SD, divides by n - 1')
      },
      {
        title: 'The normal distribution and outliers', type: 'video', minutes: 35, video: yt('rzFX5NWojp0'),
        summary: 'The bell curve, z-scores and unusual values.',
        content: L(
          '## The bell curve',
          'Many measurements collect around the middle. In a normal distribution about **68%** of the values lie within 1 SD of the mean, **95%** within 2, and **99.7%** within 3.',
          '',
          '## z-score',
          '**z = (value - mean) / SD**. It says how many standard deviations a value is from the mean. A mark of 80 with mean 60 and SD 10 has z = 2.',
          '',
          '## Finding outliers',
          '- **z-score rule**: look at values beyond 2 or 3 SD. It suits bell-shaped data.',
          '- **IQR rule**: look below Q1 - 1.5 x IQR or above Q3 + 1.5 x IQR. It suits skewed data.',
          '',
          '## What to do with an outlier',
          'Investigate first. It may be a typing error (an age of 210), a different unit, or the most interesting record in the file. Remove it only with a reason you can write down.',
          '',
          '## Skew',
          'Income, house prices and waiting times have a long right tail. There the mean is larger than the median.'
        )
      },
      {
        title: 'Correlation and causation', type: 'video', minutes: 40, video: yt('xZ_z8KWkhXE'),
        summary: 'Measure a relationship and describe it honestly.',
        content: L(
          '## Pearson correlation, r',
          'r lies between -1 and 1. Near 1: both rise together. Near -1: one rises while the other falls. Near 0: no **straight-line** relationship, though a curve is still possible. So always draw the scatter plot.',
          '',
          '## Correlation is not causation',
          'Ice cream sales and drowning rise together. Ice cream does not cause drowning: hot weather increases both. Weather is the **confounder**.',
          '',
          'When A and B are correlated, there are four explanations: A causes B, B causes A, something else causes both, or it is chance.',
          '',
          '## How to show a cause',
          'The strongest evidence is a **randomised experiment** (module 8). Without one, write "is associated with", not "leads to".',
          '',
          "## Simpson's paradox",
          'A pattern in the total can turn around inside every group. Look at the important groups separately before you conclude.'
        )
      },
      {
        title: 'Practical: summary and outliers', type: 'practical', minutes: 45,
        summary: 'Describe a column and flag unusual values.',
        content: L('## Activity', 'A clinic recorded the waiting time of seven patients in minutes. Describe the data and flag the unusual value.', '', 'The `statistics` module has `mean`, `median` and `stdev` (the sample standard deviation).'),
        activity: {
          check: 'auto', language: 'python',
          instructions: L(
            'Each input line is a waiting time in whole minutes.',
            'Print "Mean: ", "Median: " and "SD: " (sample standard deviation), each with 2 decimals.',
            'Then print "Outliers: " and every value more than 2 standard deviations from the mean, separated by commas, or "none".'
          ),
          starter: L('import statistics', READ_LINES, '', 'values = [int(l) for l in lines]', 'mean = statistics.mean(values)', '# print the mean, the median and the SD, then find the outliers', ''),
          stdin: '12\n15\n14\n10\n13\n14\n40\n',
          expected: 'Mean: 16.86\nMedian: 14.00\nSD: 10.33\nOutliers: 40',
          solution: L('import statistics', READ_LINES, 'values = [int(l) for l in lines]', 'mean = statistics.mean(values)', 'sd = statistics.stdev(values)', 'print("Mean: {:.2f}".format(mean))', 'print("Median: {:.2f}".format(statistics.median(values)))', 'print("SD: {:.2f}".format(sd))',
            'out = [str(v) for v in values if abs(v - mean) > 2 * sd]', 'print("Outliers:", ", ".join(out) or "none")')
        }
      }
    ],
    quiz: {
      title: 'Module 4 quiz: statistics',
      questions: [
        ['Which average best describes incomes when a few people earn very much?', ['Mean', 'Range', 'Median', 'Maximum'], 2, 'The median is not pulled up by extreme values.'],
        ['The mean is 60 and the SD is 10. What is the z-score of 45?', ['-1.5', '1.5', '-15', '0.75'], 0, '(45 - 60) / 10 = -1.5.'],
        ['About what share of a normal distribution lies within 2 SD of the mean?', ['50%', '68%', '99.7%', '95%'], 3, 'The rule is 68, 95, 99.7.'],
        ['r is close to 0. What can you conclude?', ['The variables are unrelated in every way', 'There is no strong straight-line relationship', 'One causes the other', 'The data is wrong'], 1, 'A curved relationship can still exist.'],
        ['Hot weather raises both ice cream sales and drowning. What is the weather here?', ['An outlier', 'A sample', 'A median', 'A confounder'], 3, 'It influences both variables.'],
        ['You find an age of 210 in a file. What is the right first step?', ['Investigate the record', 'Delete the whole file', 'Replace it with 0', 'Ignore it'], 0, 'It may be a typing error for 21; check before you change it.']
      ]
    },
    assignment: {
      title: 'Assignment 4: Describe and compare two groups', type: 'text_link', due_days: 7,
      instructions: L(
        'Use a public data set with a numerical column and at least two groups.',
        'Give the count, mean, median, SD and IQR of each group, a histogram or box plot, and the outliers with your decision about each. Then choose two numerical columns, draw a scatter plot and give r.',
        'Explain in at least 200 words what the numbers show and what they do not prove. Name one possible confounder.'
      )
    }
  },

  /* ------------------------------------------------------------------ 5 */
  {
    title: 'SQL for Analysts', hours: 7,
    summary: 'Get answers from databases with filters, groups, joins and window functions.',
    objectives: [
      'Select, filter and sort rows',
      'Summarise with GROUP BY and HAVING',
      'Combine tables with INNER and LEFT JOIN',
      'Use CASE, subqueries and window functions'
    ],
    lessons: [
      {
        title: 'Select, filter and sort', type: 'video', minutes: 50, video: yt('HXV3zeQKqGY'),
        summary: 'The first queries. Watch the sections on queries; creating databases is optional here.',
        content: L(
          '## The basic query',
          '`SELECT` the columns, `FROM` a table, `WHERE` a condition is true, `ORDER BY` a column, `LIMIT` the number of rows.',
          '',
          '## Conditions',
          '- `amount BETWEEN 500 AND 1000` includes both ends',
          "- `city IN ('Palakkad', 'Thrissur')`",
          "- `name LIKE 'An%'` starts with An",
          '- `email IS NULL` is missing. `= NULL` never works, because NULL means unknown.',
          '',
          '## Practise for free',
          'Install **DB Browser for SQLite**, or use a SQL practice site. Work on a copy, never on a live business database.',
          '',
          '## Be kind to the database',
          'Name the columns you need instead of `SELECT *`, and add a `LIMIT` while you explore.'
        ),
        code: L('SELECT order_id, city, amount', 'FROM orders', "WHERE city = 'Palakkad'", '  AND amount >= 1000', 'ORDER BY amount DESC', 'LIMIT 10;'),
        codeLanguage: 'sql'
      },
      {
        title: 'Group and summarise', type: 'reading', minutes: 40,
        summary: 'COUNT, SUM, AVG, GROUP BY, HAVING and CASE.',
        content: L(
          '## Aggregate functions',
          '`COUNT(*)` counts rows, while `COUNT(email)` counts only the rows where email is not NULL. `SUM`, `AVG`, `MIN` and `MAX` also skip NULL.',
          '',
          '## WHERE or HAVING?',
          '`WHERE` filters **rows before** grouping. `HAVING` filters **groups after** grouping.',
          '',
          '## The order in which SQL works',
          'FROM, WHERE, GROUP BY, HAVING, SELECT, ORDER BY, LIMIT. This explains why WHERE cannot use an aggregate such as `SUM(amount)`.',
          '',
          '## CASE makes categories',
          '`CASE WHEN amount >= 1000 THEN \'Large\' ELSE \'Small\' END` creates a new column from a rule.'
        ),
        code: L('SELECT city,', '       COUNT(*)              AS orders,', '       ROUND(AVG(amount), 2) AS average,', "       SUM(CASE WHEN amount >= 1000 THEN 1 ELSE 0 END) AS large_orders", 'FROM orders', "WHERE order_date >= '2026-01-01'", 'GROUP BY city', 'HAVING COUNT(*) >= 5', 'ORDER BY average DESC;'),
        codeLanguage: 'sql'
      },
      {
        title: 'Joins, subqueries and windows', type: 'reading', minutes: 50,
        summary: 'Combine tables and calculate inside groups.',
        content: L(
          '## Joins',
          '- **INNER JOIN**: only rows with a match in both tables.',
          '- **LEFT JOIN**: every row of the left table; the right columns are NULL without a match.',
          '',
          'To find customers who never ordered, use a LEFT JOIN and keep the rows where the order is NULL.',
          '',
          '## A trap',
          'A condition on the right table in `WHERE` turns a LEFT JOIN into an INNER JOIN, because NULL fails the test. Put that condition in `ON`.',
          '',
          '## WITH makes long queries readable',
          'A common table expression gives a name to a step: `WITH totals AS (SELECT ...) SELECT ... FROM totals`.',
          '',
          '## Window functions',
          'GROUP BY reduces each group to one row. A window function keeps every row and adds a value: a rank, a running total or the previous row (`LAG`).'
        ),
        code: L('-- customers and their total, including those without orders', 'SELECT c.name, COALESCE(SUM(o.amount), 0) AS total', 'FROM customers c', 'LEFT JOIN orders o ON o.customer_id = c.id', 'GROUP BY c.id, c.name;', '', '-- rank the orders inside each city', 'SELECT city, order_id, amount,', '       RANK() OVER (PARTITION BY city ORDER BY amount DESC) AS place', 'FROM orders;'),
        codeLanguage: 'sql'
      },
      {
        title: 'Practical: a LEFT JOIN by hand', type: 'practical', minutes: 45,
        summary: 'Rebuild a join and a GROUP BY in Python.',
        content: L('## Activity', 'You understand a join when you can build one. Repeat this query in Python:', '', '```', 'SELECT c.name, COALESCE(SUM(o.amount), 0) AS total', 'FROM customers c LEFT JOIN orders o ON o.customer_id = c.id', 'GROUP BY c.id, c.name', 'ORDER BY total DESC, c.name;', '```', 'Customers without orders must appear with 0. An order from an unknown customer must not appear.'),
        activity: {
          check: 'auto', language: 'python',
          instructions: L(
            'A line "C,<id>,<name>" is a customer. A line "O,<customer id>,<amount>" is an order.',
            'Print "<name>: <total>" for every customer, from the highest total to the lowest. For equal totals use alphabetical order. Ignore orders of unknown customers.'
          ),
          starter: L(READ_LINES, '', 'names = {}', 'totals = {}', 'for line in lines:', '    kind, key, value = line.split(",")', '    # a customer starts with total 0; an order adds its amount', '', '# sort and print', ''),
          stdin: 'C,1,Asha\nC,2,Biju\nC,3,Celin\nC,4,Dev\nO,2,500\nO,1,300\nO,2,250\nO,9,999\nO,1,450\n',
          expected: 'Asha: 750\nBiju: 750\nCelin: 0\nDev: 0',
          solution: L(READ_LINES, 'names = {}', 'totals = {}', 'for line in lines:', '    kind, key, value = line.split(",")', '    if kind == "C":', '        names[key] = value', '        totals[key] = 0', '    elif key in totals:', '        totals[key] += int(value)',
            'for key in sorted(totals, key=lambda k: (-totals[k], names[k])):', '    print("{}: {}".format(names[key], totals[key]))')
        }
      }
    ],
    quiz: {
      title: 'Module 5 quiz: SQL',
      questions: [
        ['Which condition finds rows without an email?', ['email = NULL', "email = 'NULL'", 'email IS NULL', 'email LIKE NULL'], 2, 'A comparison with = NULL is never true.'],
        ['You want only cities with at least 5 orders. Where does the condition go?', ['HAVING', 'WHERE', 'ORDER BY', 'LIMIT'], 0, 'It is a condition on groups, after GROUP BY.'],
        ['What does COUNT(email) count?', ['All rows', 'Different emails', 'Rows with an empty table', 'Rows where email is not NULL'], 3, 'COUNT(*) counts all rows.'],
        ['Which join lists every customer, also those without orders (customers on the left)?', ['INNER JOIN', 'LEFT JOIN', 'No join is needed', 'A join with LIMIT'], 1, 'Unmatched rows stay, with NULL on the right.'],
        ['How does a window function differ from GROUP BY?', ['It deletes rows', 'It works only on text', 'It keeps every row and adds a value', 'It needs two databases to be connected'], 2, 'GROUP BY returns one row per group.'],
        ['Which part of a query runs before GROUP BY?', ['WHERE', 'HAVING', 'ORDER BY', 'LIMIT'], 0, 'Rows are filtered first and grouped afterwards.']
      ]
    },
    assignment: {
      title: 'Assignment 5: Ten business questions in SQL', type: 'text_link', due_days: 7,
      instructions: L(
        'In SQLite, create a small shop database with invented data: customers (10 or more), products (8 or more) and orders (40 or more).',
        'Write ten business questions and answer each with one query. Include GROUP BY with HAVING, a LEFT JOIN that finds missing matches, a CASE, a WITH query and a window function.',
        'Submit a link to the .sql file with the question above each query, and explain the two most useful results.'
      )
    }
  },

  /* ------------------------------------------------------------------ 6 */
  {
    title: 'Visualisation and Dashboards', hours: 8,
    summary: 'The right chart, Matplotlib, Power BI and a clear story.',
    objectives: [
      'Choose a chart that fits the question',
      'Draw a clear, labelled chart in Python',
      'Build an interactive Power BI report',
      'Recognise and avoid misleading charts'
    ],
    lessons: [
      {
        title: 'Charts with Matplotlib', type: 'video', minutes: 45, video: yt('UO98lJQ3QGI'),
        summary: 'Choose the chart, then draw it.',
        content: L(
          '## Which chart?',
          '- **Compare categories**: bar chart, sorted by value.',
          '- **Change over time**: line chart.',
          '- **Distribution of one number**: histogram or box plot.',
          '- **Relationship of two numbers**: scatter plot.',
          '- **Parts of a whole**: a bar chart is usually clearer; use a pie only for two or three parts.',
          '',
          '## Make it readable',
          'Write the message in the title ("Thrissur sells twice as much as Palakkad"), label the axes with units, remove decoration, and use one strong colour for the important part.',
          '',
          '## Colour',
          'About 1 in 12 men sees colours differently. Do not use red and green as the only difference; add labels or shapes.'
        ),
        code: L('import matplotlib.pyplot as plt', '', 'cities = ["Thrissur", "Palakkad", "Malappuram"]', 'sales = [84, 42, 37]', '', 'fig, ax = plt.subplots(figsize=(6, 3))', 'ax.barh(cities, sales, color="#0f766e")', 'ax.invert_yaxis()', 'ax.set_xlabel("Sales, Rs thousand")', 'ax.set_title("Thrissur sells twice as much as Palakkad")', 'fig.tight_layout()', 'fig.savefig("sales.png", dpi=150)')
      },
      {
        title: 'Power BI from data to report', type: 'video', minutes: 60, video: yt('TmhQCQr_DCA'),
        summary: 'Load, transform, model, measure and share.',
        content: L(
          '## The steps',
          '1. **Get data** from Excel, CSV or a database.',
          '2. **Transform** it in Power Query: types, split columns, remove rows. Every step is recorded and repeated at refresh.',
          '3. **Model**: connect the tables. A **star schema** has one fact table (sales) in the middle and dimension tables (date, product, shop) around it.',
          '4. **Measure** with DAX.',
          '5. **Report**: visuals, slicers and pages.',
          '',
          '## Measure or calculated column?',
          'A **calculated column** is worked out for each row and stored. A **measure** is worked out when you look at it, and follows the filters. Use measures for totals and ratios.',
          '',
          '## No Windows computer?',
          'Power BI Desktop needs Windows. Excel pivot tables or the free Looker Studio in a browser teach the same ideas.'
        ),
        code: L('Total Sales = SUM ( Sales[Amount] )', 'Orders = DISTINCTCOUNT ( Sales[OrderID] )', 'Average Order = DIVIDE ( [Total Sales], [Orders] )', 'Sales Last Year = CALCULATE ( [Total Sales], SAMEPERIODLASTYEAR ( \'Date\'[Date] ) )'),
        codeLanguage: 'text'
      },
      {
        title: 'Tell a story with data', type: 'video', minutes: 40, video: yt('OYbPOhK0wPo'),
        summary: 'Dashboards that lead to a decision, and charts that do not mislead.',
        content: L(
          '## Start with the reader',
          'Who will read it, what will they decide, and how often? A manager wants the answer first and the details later.',
          '',
          '## A simple layout',
          'Key numbers at the top, the main trend in the middle, the details below. Keep one page to one topic, and place filters together.',
          '',
          '## Situation, finding, action',
          '- **Situation**: orders fell in June.',
          '- **Finding**: the whole fall comes from two shops that were closed for repairs.',
          '- **Action**: plan repairs for the quiet month of February.',
          '',
          '## Do not mislead',
          '- Start the axis of a **bar** chart at zero.',
          '- Do not choose only the months that support your point.',
          '- Show the number of answers with a percentage: "50%" of 4 people is 2 people.',
          '- Avoid two different vertical axes; they can make any two lines look related.'
        )
      },
      {
        title: 'Practical: a bar chart in text', type: 'practical', minutes: 40,
        summary: 'Scale the data and draw it.',
        content: L('## Activity', 'Every chart turns numbers into lengths. Do the scaling yourself: the largest value gets 20 characters and the others are in proportion, starting from zero.', '', 'Useful: `"#" * 5` gives five characters, `round(x)` rounds, and `name.ljust(12)` adds spaces up to 12 characters.'),
        activity: {
          check: 'auto', language: 'python',
          instructions: L(
            'Each input line is "<name>,<value>".',
            'Sort from the largest to the smallest value. For each, print the name padded to 12 characters, then one "#" for each unit of length, a space and the value.',
            'The length is round(value / largest * 20).'
          ),
          starter: L(READ_LINES, '', 'rows = []', 'for line in lines:', '    name, value = line.split(",")', '    rows.append((name, int(value)))', '# sort the rows, then print one bar for each', ''),
          stdin: 'Palakkad,40\nThrissur,80\nMalappuram,60\nWayanad,12\n',
          expected: 'Thrissur    #################### 80\nMalappuram  ############### 60\nPalakkad    ########## 40\nWayanad     ### 12',
          solution: L(READ_LINES, 'rows = []', 'for line in lines:', '    name, value = line.split(",")', '    rows.append((name, int(value)))', 'rows.sort(key=lambda r: -r[1])', 'top = rows[0][1]', 'for name, value in rows:', '    print(name.ljust(12) + "#" * round(value / top * 20), value)')
        }
      }
    ],
    quiz: {
      title: 'Module 6 quiz: visualisation',
      questions: [
        ['Which chart shows a change over 24 months best?', ['Pie chart', 'Line chart', 'Histogram', 'Table of colours'], 1, 'A line shows the direction over time.'],
        ['Why should the axis of a bar chart start at zero?', ['It saves space', 'It looks modern', 'The software cannot draw it in another way', 'Readers compare the lengths of the bars'], 3, 'A cut axis makes small differences look large.'],
        ['In a star schema, what is in the middle?', ['The fact table', 'The colour theme', 'The date table', 'The report page'], 0, 'Dimension tables surround it.'],
        ['What is true of a Power BI measure?', ['It is typed by hand in each cell of the table', 'It never changes', 'It is recalculated for the current filters', 'It works only with text'], 2, 'That is why it suits totals and ratios.'],
        ['Which chart shows the relationship between height and weight?', ['Bar chart', 'Scatter plot', 'Pie chart', 'Gauge'], 1, 'Each point is one person with two measurements.'],
        ['What makes the best title for a finding?', ['Chart 1', 'Data', 'Sales analysis visualisation by category overview', 'The message, such as "Orders doubled after May"'], 3, 'The reader gets the point at once.']
      ]
    },
    assignment: {
      title: 'Assignment 6: One-page dashboard', type: 'text_link', due_days: 10,
      instructions: L(
        'Build a one-page interactive dashboard in Power BI, Excel or Looker Studio from a public or invented data set with at least 200 rows.',
        'Include three key numbers, a trend, a comparison of categories and at least one filter. Write the reader and the decision it supports.',
        'Submit a link to the file or to screenshots, and explain in 150 words the situation, the finding and the action.'
      )
    }
  },

  /* ------------------------------------------------------------------ 7 */
  {
    title: 'Prediction and Forecasting', hours: 8,
    summary: 'Linear regression, measures of error, and simple time series forecasts.',
    objectives: [
      'Fit a straight line and explain its slope',
      'Judge a model on data it has not seen',
      'Separate trend, season and noise',
      'Compare a forecast with a simple baseline'
    ],
    lessons: [
      {
        title: 'Linear regression', type: 'video', minutes: 45, video: yt('nk2CQITm_eo'),
        summary: 'The line of best fit and what R-squared means.',
        content: L(
          '## The model',
          '**y = a + b * x**, where a is the intercept and b is the slope. The method of least squares chooses the line with the smallest sum of squared errors.',
          '',
          '## Reading it',
          'If marks = 47.7 + 4.1 x hours, then one more hour of study is **associated with** 4.1 more marks on average. It does not prove that the hour caused them.',
          '',
          '## R-squared',
          'The share of the variation in y that the model explains, from 0 to 1 on the data used to fit it. A high value does not prove that the model is right; look at the plot too.',
          '',
          '## Two warnings',
          '- **Extrapolation**: the line was fitted to 1 to 5 hours. It says nothing reliable about 20 hours.',
          '- **Residuals**: plot the errors. A clear pattern means that a straight line is the wrong shape.'
        ),
        code: L('from sklearn.linear_model import LinearRegression', '', 'X = [[1], [2], [3], [4], [5]]', 'y = [52, 55, 61, 64, 68]', 'model = LinearRegression().fit(X, y)', 'print(model.coef_[0], model.intercept_)   # about 4.1 and 47.7', 'print(model.predict([[4.5]]))')
      },
      {
        title: 'Is the model any good?', type: 'reading', minutes: 40,
        summary: 'Training and test data, errors and overfitting.',
        content: L(
          '## Never test on the training data',
          'A student who has seen the exam paper will score well without understanding. In the same way, keep about 20% of the data aside, fit on the rest, and measure the error on the part the model has never seen.',
          '',
          '## Measures of error',
          '- **MAE**: the average size of the errors, in the unit of y. Easy to explain.',
          '- **RMSE**: squares the errors first, so large mistakes count more.',
          '- **MAPE**: the error as a percentage. It fails when true values are 0 or close to it.',
          '',
          '## Overfitting and underfitting',
          '- **Overfitting**: very good on the training data, poor on new data. The model learned the noise.',
          '- **Underfitting**: poor on both. The model is too simple.',
          '',
          '## Always compare with a baseline',
          'If you always predict the average, how large is the error? A complicated model that does not beat this has no value.',
          '',
          '## Data leakage',
          'Do not use information that you would not have at the moment of the prediction, such as "date of refund" to predict whether an order will be returned.'
        )
      },
      {
        title: 'Time series and simple forecasts', type: 'video', minutes: 40, video: yt('wGUV_XqchbE'),
        summary: 'Trend, season, moving averages and honest forecasts.',
        content: L(
          '## Three parts of a series',
          '- **Trend**: the long direction.',
          '- **Seasonality**: a pattern that repeats, such as Onam sales every year.',
          '- **Noise**: what remains.',
          '',
          '## Moving average',
          'The average of the last n values makes a noisy line smooth. A larger n is smoother but reacts later.',
          '',
          '## Baselines that are hard to beat',
          '- **Naive**: tomorrow equals today.',
          '- **Seasonal naive**: this December equals last December.',
          '',
          '## Test in time order',
          'Do not mix the rows. Train on the past and test on the most recent months, as in real life.',
          '',
          '## Give a range',
          '"Between 420 and 500 orders" is more honest and more useful than "463 orders". The further ahead you look, the wider the range must be.'
        ),
        code: L('import pandas as pd', '', 'sales = pd.Series([100, 120, 90, 130, 150, 110])', 'print(sales.rolling(3).mean())       # 3-month moving average', '', 'naive = sales.shift(1)               # forecast = previous month', 'print((sales - naive).abs().mean())  # MAE of the naive forecast')
      },
      {
        title: 'Practical: fit a line yourself', type: 'practical', minutes: 50,
        summary: 'Least squares without a library.',
        content: L('## Activity', 'Calculate the line of best fit with the two formulas behind every regression tool:', '', '- slope = sum of (x - mean x)(y - mean y), divided by the sum of (x - mean x) squared', '- intercept = mean y - slope x mean x', '', 'Then use the line to predict.'),
        activity: {
          check: 'auto', language: 'python',
          instructions: L(
            'Each input line is "<x>,<y>", except the last, which is "predict,<x>".',
            'Print "Slope: ", "Intercept: " and "Prediction: ", each with 2 decimals.'
          ),
          starter: L(READ_LINES, '', 'points = [tuple(map(float, l.split(","))) for l in lines[:-1]]', 'target = float(lines[-1].split(",")[1])', 'mean_x = sum(x for x, y in points) / len(points)', '# calculate mean_y, the slope and the intercept, then predict', ''),
          stdin: '1,52\n2,55\n3,61\n4,64\n5,68\npredict,4.5\n',
          expected: 'Slope: 4.10\nIntercept: 47.70\nPrediction: 66.15',
          solution: L(READ_LINES, 'points = [tuple(map(float, l.split(","))) for l in lines[:-1]]', 'target = float(lines[-1].split(",")[1])', 'mean_x = sum(x for x, y in points) / len(points)', 'mean_y = sum(y for x, y in points) / len(points)',
            'slope = sum((x - mean_x) * (y - mean_y) for x, y in points) / sum((x - mean_x) ** 2 for x, y in points)', 'intercept = mean_y - slope * mean_x', 'print("Slope: {:.2f}".format(slope))', 'print("Intercept: {:.2f}".format(intercept))', 'print("Prediction: {:.2f}".format(intercept + slope * target + 1e-9))')
        }
      }
    ],
    quiz: {
      title: 'Module 7 quiz: prediction',
      questions: [
        ['marks = 47.7 + 4.1 x hours. What does 4.1 mean?', ['The lowest mark', 'The average number of extra marks for one more hour', 'The average mark of a student who does not study at all', 'The error of the model'], 1, 'The slope is the change in y for one unit of x.'],
        ['Why keep test data aside?', ['To give the model more examples to learn from', 'To save disk space', 'To measure performance on unseen data', 'To remove outliers'], 2, 'Performance on the training data is too optimistic.'],
        ['A model is excellent on training data and poor on test data. What is this called?', ['Overfitting', 'Underfitting', 'Seasonality', 'Sampling'], 0, 'It learned the noise of the training data.'],
        ['Which measure punishes large errors most?', ['Median', 'MAE', 'Count', 'RMSE'], 3, 'The errors are squared before averaging.'],
        ['What does a naive forecast say?', ['The next value is the average of all years', 'The next value equals the last one', 'Sales always rise', 'Nothing can be known'], 1, 'It is a simple baseline for comparison.'],
        ['How should you split a time series for testing?', ['At random', 'Choose the test rows at random from all years', 'Alphabetically', 'Train on the past, test on the latest period'], 3, 'Using the future to predict the past would be leakage.']
      ]
    },
    assignment: {
      title: 'Assignment 7: Build and judge a prediction', type: 'text_link', due_days: 10,
      instructions: L(
        'Choose a public data set with a number to predict (house price, bike rentals, temperature or similar).',
        'Split the data, fit a linear regression, and report MAE and RMSE on the test part. Compare the result with a baseline that always predicts the average (or the naive forecast for a time series).',
        'Submit the notebook link and explain in at least 200 words how good the model is, where it fails, and one risk of using it.'
      )
    }
  },

  /* ------------------------------------------------------------------ 8 */
  {
    title: 'Experiments, Ethics and Final Project', hours: 8,
    summary: 'Hypothesis tests, A/B tests, privacy, and a complete analysis.',
    objectives: [
      'Explain a null hypothesis and a p-value correctly',
      'Plan and read an A/B test',
      'Protect personal data and check for unfairness',
      'Carry out and present a complete analysis'
    ],
    lessons: [
      {
        title: 'Hypothesis tests and p-values', type: 'video', minutes: 40, video: yt('vemZtEM63GY'),
        summary: 'Could the difference be chance?',
        content: L(
          '## The idea',
          'The **null hypothesis** says there is no difference. We ask: if that were true, how surprising would our data be?',
          '',
          '## The p-value',
          'The probability of a result **at least as extreme** as ours, if the null hypothesis is true. A small p-value (often below 0.05) means that chance alone explains the data badly.',
          '',
          '## What it is not',
          '- It is not the probability that the null hypothesis is true.',
          '- p above 0.05 does not prove that there is no difference. The sample may be too small.',
          '- "Significant" does not mean important. With a million visitors, a tiny difference is significant and useless.',
          '',
          '## Two errors',
          '- **Type I**: a false alarm. We see a difference that is not there.',
          '- **Type II**: a miss. We overlook a real difference.',
          '',
          '## Do not hunt for p-values',
          'Test 20 ideas at the 0.05 level and about one will look significant by chance. Decide the question before you look at the data.'
        )
      },
      {
        title: 'A/B tests', type: 'reading', minutes: 40,
        summary: 'A fair comparison that can show a cause.',
        content: L(
          '## How it works',
          'Visitors are placed **at random** in group A (the current page) or group B (the new page). Because chance decides, the groups are alike in everything else, so a difference can be credited to the change.',
          '',
          '## Plan before you start',
          '1. One main measure, such as the share of visitors who register.',
          '2. The smallest improvement that would matter.',
          '3. The sample size that is needed (use an online calculator).',
          '4. The duration: whole weeks, since weekends are different.',
          '',
          '## Common mistakes',
          '- Stopping as soon as the result looks good.',
          '- Changing five things at once.',
          '- Ignoring harm elsewhere: more registrations, but more cancellations.',
          '',
          '## The test for two proportions',
          'With p as the pooled rate of both groups: z = (rate B - rate A) / square root of [ p x (1 - p) x (1/nA + 1/nB) ]. Beyond 1.96 in either direction, the difference is significant at the 5% level.'
        )
      },
      {
        title: 'Privacy, fairness and the final project', type: 'video', minutes: 50, video: yt('xi0vhXFPegw'),
        summary: 'Responsible work, and an exploratory analysis from start to end in the video.',
        content: L(
          '## Personal data',
          "India's **Digital Personal Data Protection Act, 2023** sets duties for those who handle digital personal data. Rules change, so check the current text; this is a study summary, not legal advice.",
          '',
          '## Good practice',
          '- Collect only what the question needs, and say why.',
          '- Remove names, phone numbers and ID numbers before analysis.',
          '- Removing names is not enough: a birth date, PIN code and gender together can identify a person. Do not publish very small groups.',
          '- Store files with a password and delete them when the work ends.',
          '',
          '## Fairness',
          'Data describes the past, including its unfairness. Check whether your result or model works equally well for different groups of people.',
          '',
          '## Your report',
          '1. The question and the answer in three sentences.',
          '2. The data: source, size, cleaning log, limits.',
          '3. Findings, each with one chart.',
          '4. A recommendation and what you are not sure about.',
          '5. The appendix: notebook and queries, so that others can repeat the work.'
        )
      },
      {
        title: 'Practical: read an A/B test', type: 'practical', minutes: 50,
        summary: 'Calculate the rates and the z-score.',
        content: L('## Activity', 'The placement cell tested two versions of a workshop invitation. Did version B really bring more registrations, or could it be chance?', '', 'Use the formula from the A/B lesson: p is all registrations divided by all invitations. `math.sqrt` gives the square root.'),
        activity: {
          check: 'auto', language: 'python',
          instructions: L(
            'Two input lines: "A,<invited>,<registered>" and "B,<invited>,<registered>".',
            'Print "A: <rate>%" and "B: <rate>%" with 1 decimal, then "z = <z>" with 2 decimals (B minus A).',
            'Finally print "Significant at 5%: yes" if z is beyond 1.96 in either direction, otherwise "Significant at 5%: no".'
          ),
          starter: L('import math', READ_LINES, '', 'na, ra = map(int, lines[0].split(",")[1:])', 'nb, rb = map(int, lines[1].split(",")[1:])', '# calculate the two rates, the pooled rate and z', ''),
          stdin: 'A,1000,52\nB,1000,76\n',
          expected: 'A: 5.2%\nB: 7.6%\nz = 2.19\nSignificant at 5%: yes',
          solution: L('import math', READ_LINES, 'na, ra = map(int, lines[0].split(",")[1:])', 'nb, rb = map(int, lines[1].split(",")[1:])', 'a, b = ra / na, rb / nb', 'p = (ra + rb) / (na + nb)', 'z = (b - a) / math.sqrt(p * (1 - p) * (1 / na + 1 / nb))',
            'print("A: {:.1f}%".format(a * 100))', 'print("B: {:.1f}%".format(b * 100))', 'print("z = {:.2f}".format(z))', 'print("Significant at 5%:", "yes" if abs(z) > 1.96 else "no")')
        }
      }
    ],
    quiz: {
      title: 'Module 8 quiz: experiments and ethics',
      questions: [
        ['What does the null hypothesis usually say?', ['The new version is better', 'The data is wrong', 'There is no difference', 'The sample is large'], 2, 'The test asks how surprising the data is if this were true.'],
        ['p = 0.30 in a small study. What is the fair conclusion?', ['There is no difference at all', 'The evidence is not strong enough to claim a difference', 'There is a 30% probability that both versions are the same', 'Version B is 30% better'], 1, 'A small sample can miss a real difference.'],
        ['Why are visitors placed at random in an A/B test?', ['So the groups are alike apart from the change', 'So that each group gets a different kind of visitor', 'To hide the results', 'To use fewer visitors'], 0, 'This lets us credit the change with the difference.'],
        ['Which is a Type I error?', ['Missing a difference that really exists', 'Using the wrong chart', 'Losing the file', 'Claiming a difference that is not there'], 3, 'It is a false alarm.'],
        ['Why is removing names not always enough to protect people?', ['Names are public', 'Files become too large', 'Other columns together may identify a person', 'Names can always be restored by the computer'], 2, 'Birth date, PIN code and gender can be enough.'],
        ['You test 20 unrelated ideas at the 5% level. What should you expect?', ['About one false alarm by chance', 'No false alarms', 'Twenty real effects', 'Twenty real effects, one for each idea'], 0, '20 x 0.05 = 1, if none of the ideas has an effect.']
      ]
    },
    assignment: {
      title: 'Assignment 8: Project plan and first findings', type: 'text_link', due_days: 10,
      instructions: L(
        'Prepare your final project. Write the question, the reader and the decision, the data source with its licence, and a privacy check.',
        'Add the cleaned data summary, two early charts, and the method you will use (a test, a model or a forecast) with the reason.',
        'Submit the notebook or repository link and a plan of at least 250 words. Use the feedback in your final project.'
      )
    }
  }
];

const EXAM_QUESTIONS = [
  ['A shop asks why sales fell last month. Which kind of analytics is this?', ['Prescriptive', 'Diagnostic', 'Predictive', 'Descriptive'], 1, 'Diagnostic analytics looks for the reason.'],
  ['Which variable is ordinal?', ['City', 'Weight in kg', 'Satisfaction: low, medium, high', 'Number of children'], 2, 'The categories have an order.'],
  ['Studying only companies that still exist to learn what makes companies succeed is an example of...', ['survivorship bias', 'a normal distribution', 'a left join', 'random sampling'], 0, 'The failed companies are missing.'],
  ['What is a data dictionary?', ['A list of all the values that are missing in each column', 'A Python type', 'A backup of the data', 'A description of each column, its unit and allowed values'], 3, 'It explains the data to others.'],
  ['totals.get(item, 0) returns 0 when...', ['the total of the item is negative', 'item is not in the dictionary', 'the list is sorted', 'the file is closed'], 1, 'The second argument is the default.'],
  ['x is a NumPy array [2, 4, 6]. What is x[x > 3]?', ['[True, True]', '2', '[4, 6]', '[2]'], 2, 'The condition keeps the matching values.'],
  ['How does np.nanmean treat missing values?', ['It skips them', 'It counts them as 0', 'It returns NaN', 'It stops the program'], 0, 'The ordinary mean would give NaN.'],
  ['Which pandas command counts how often each city appears?', ['df["city"].mean()', 'df["city"].shape', 'df.dropna()', 'df["city"].value_counts()'], 3, 'It returns each value with its frequency.'],
  ['Which cleaning step makes " THRISSUR" and "Thrissur" equal?', ['drop_duplicates()', 'str.strip().str.title()', 'to_numeric()', 'describe()'], 1, 'It removes spaces and makes the capitals consistent.'],
  ['What does groupby do first?', ['Sorts all the rows by date', 'Draws a chart', 'Splits the rows into groups', 'Deletes gaps'], 2, 'Split, apply, combine.'],
  ['An inner merge returns fewer rows than the left table. Why?', ['Some keys have no match', 'The file is too large', 'Numbers were rounded', 'The columns were renamed'], 0, 'An inner join keeps only the matching keys.'],
  ['The values are 3, 5, 7, 9 and 100. What is the median?', ['24.8', '9', '5', '7'], 3, 'It is the middle of the sorted values.'],
  ['Data has a long right tail. Which statement is usually true?', ['The mean is smaller than the median', 'The mean is larger than the median', 'There are no outliers', 'The SD is zero'], 1, 'Large values pull the mean up.'],
  ['Marks have mean 50 and SD 8. Which mark has z = 2?', ['58', '52', '66', '100'], 2, '50 + 2 x 8 = 66.'],
  ['With the IQR rule and Q1 = 20, Q3 = 30, which value is an outlier?', ['50', '44', '10', '32'], 0, 'The upper limit is 30 + 1.5 x 10 = 45.'],
  ['r = -0.9 between price and demand means that...', ['a higher price causes the demand to fall', 'there is no relationship', 'the data has errors', 'higher prices go together with lower demand'], 3, 'It is a strong negative association, not proof of a cause.'],
  ['Which SQL clause limits the rows before they are grouped?', ['HAVING', 'WHERE', 'ORDER BY', 'SELECT'], 1, 'HAVING works on the groups.'],
  ['How do you find customers without orders in SQL?', ['INNER JOIN and count the orders of each customer', 'ORDER BY the customer', 'LEFT JOIN and keep rows where the order is NULL', 'SELECT * FROM orders'], 2, 'Unmatched customers have NULL in the order columns.'],
  ['What does COALESCE(total, 0) do?', ['Replaces NULL with 0', 'Rounds the total', 'Deletes zero rows', 'Counts the zeros'], 0, 'It returns the first value that is not NULL.'],
  ['Which SQL feature gives the previous month\'s value in each row?', ['GROUP BY', 'LIMIT', 'DISTINCT', 'LAG() OVER (...)'], 3, 'LAG is a window function.'],
  ['Which chart shows how marks are distributed?', ['Line chart', 'Histogram', 'Map', 'Gauge'], 1, 'It counts the values in each interval.'],
  ['What does Power Query do in Power BI?', ['Sends emails', 'Publishes the finished report for other people', 'Loads and transforms the data in recorded steps', 'Chooses the colours'], 2, 'The steps are repeated at every refresh.'],
  ['"50% of users prefer our app", from 4 answers. What is missing?', ['The number of answers', 'A pie chart', 'More decimals', 'A better colour'], 0, 'A percentage without the sample size misleads.'],
  ['A regression was fitted for 1 to 5 hours of study. You predict for 20 hours. This is...', ['interpolation', 'a baseline', 'cross-tabulation', 'extrapolation'], 3, 'The line may not hold outside the observed range.'],
  ['The errors of a forecast are 2, -4 and 6. What is the MAE?', ['1.33', '4', '12', '6'], 1, '(2 + 4 + 6) / 3 = 4.'],
  ['What is data leakage?', ['A lost USB drive', 'Losing some rows while two tables are being joined', 'Using information that is not available when predicting', 'A slow query'], 2, 'It makes a model look better than it will be in use.'],
  ['A pattern that returns every year at Onam is called...', ['seasonality', 'noise', 'an outlier', 'the intercept'], 0, 'Seasonal patterns repeat at fixed times.'],
  ['What is the correct meaning of a p-value of 0.03?', ['There is a 3% probability that the null hypothesis is true', 'The effect is 3% large', '97% of the data is correct', 'Such an extreme result is rare (3%) if there is no real difference'], 3, 'It is a probability of the data under the null hypothesis.'],
  ['Which habit weakens an A/B test?', ['Placing the visitors in the two groups at random', 'Stopping as soon as the result looks good', 'Running for whole weeks', 'Choosing one main measure'], 1, 'Early stopping increases false alarms.'],
  ['Which practice respects privacy best?', ['Collecting everything in case it is useful', 'Sharing the raw file with the class', 'Collecting only the data the question needs', 'Publishing groups of one person'], 2, 'Data that was never collected cannot leak.']
];

const PROJECT = {
  title: 'Complete Data Analysis for a Real Decision',
  brief: L(
    'Choose a question that matters to someone: a business, a college department, a panchayat or a sports club. Use a public data set, or data you may lawfully use, and take it from raw file to recommendation.',
    'Work as an analyst would: agree on the question first, keep a cleaning log, test your findings, and write for a reader who is not technical.',
    'Do not publish personal data. Put the notebook, the SQL and the report in a GitHub repository, and add a 3 to 5 minute video in which you present the result.'
  ),
  requirements: [
    'A clear question, the reader, the decision, and the source and licence of the data',
    'A data dictionary and a cleaning log with the number of rows touched by each step',
    'Exploratory analysis with suitable summary statistics and at least four labelled charts',
    'At least five SQL queries that answer parts of the question',
    'One statistical test, regression or forecast, compared with a baseline or explained with its limits',
    'A one-page dashboard in Power BI, Excel or Looker Studio',
    'A report of 2 to 4 pages that starts with the answer and ends with a recommendation and its limits',
    'GitHub repository with a README and a presentation video link'
  ]
};

const ensureDataScienceSeeded = () => seedCourse({ COURSE, MODULES, EXAM_QUESTIONS, PROJECT, examTitle: 'Data Science and Analytics final assessment' });

if (require.main === module) {
  console.log(ensureDataScienceSeeded() ? `Skill Academy course ${CODE} created.` : `Course ${CODE} already exists (or was seeded before); nothing changed.`);
}

module.exports = { ensureDataScienceSeeded, CODE, COURSE, MODULES, EXAM_QUESTIONS, PROJECT };
