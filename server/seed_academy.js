'use strict';
/* ==========================================================================
   MESKC Skill Academy — first course
   "Introduction to Python – Beginner to Advanced" (code PY101)

   Runs at every start and adds the course only when no course with code
   PY101 exists, so it never overwrites content an officer has edited, and a
   deleted or renamed course is not re-created over a new one with that code.
   All content stays editable in the Officer CMS (#/cms/academy).
   ========================================================================== */
const db = require('./db');

const L = (...lines) => lines.join('\n');

/* Every practical's expected output was produced by running a reference
   solution through Python 3 with the stdin shown. */
const MODULES = [
  {
    title: 'Python Fundamentals',
    summary: 'Set up Python, write your first programs, and learn how Python stores and works with numbers and text.',
    objectives: [
      'Install Python and run code in the interactive shell and from a .py file',
      'Use variables and the core data types: int, float, str and bool',
      'Read input from the keyboard and print formatted output with f-strings',
      'Apply arithmetic, comparison and logical operators correctly'
    ],
    lessons: [
      {
        title: 'Welcome to Python and setting up', type: 'video', minutes: 20,
        video: 'https://www.youtube.com/watch?v=YYXdXT2l-Gg',
        summary: 'Install Python, meet the interactive shell, and run your first script.',
        content: L(
          '## Why Python?',
          'Python is a general-purpose language that reads almost like English. It is used for web applications, data analysis, automation, machine learning and scientific computing, which makes it one of the most requested skills in campus recruitment.',
          '',
          '## Getting set up',
          '- Download Python 3 from python.org. On Windows, tick **Add python.exe to PATH** during installation.',
          '- Open a terminal and type `python --version` (or `py --version` on Windows) to check the installation.',
          '- Type `python` to open the **interactive shell** (the `>>>` prompt). It runs each line as you type it: ideal for experiments.',
          '- For real programs, write code in a file ending in `.py` and run it with `python hello.py`.',
          '',
          '## Choosing an editor',
          'Any text editor works. Visual Studio Code with the Python extension, or the IDLE editor that ships with Python, are good free choices.',
          '',
          'Watch the video, then try the example below in your own editor.'
        ),
        code: L('# hello.py', 'print("Hello, MESKC!")', 'print("Python version check complete.")')
      },
      {
        title: 'Variables and data types', type: 'reading', minutes: 25,
        summary: 'Store values in variables and understand int, float, str and bool.',
        content: L(
          '## Variables',
          'A variable is a name that refers to a value. You create one by assigning to it with `=`. Python works out the type from the value, so you never declare types.',
          '',
          '## The four core types',
          '- **int**: whole numbers such as `42` or `-7`',
          '- **float**: decimal numbers such as `3.14` or `0.5`',
          '- **str**: text inside quotes, such as `"Kalladi"`',
          '- **bool**: `True` or `False`',
          '',
          'Use `type(value)` to see a value\'s type. Convert between types with `int()`, `float()`, `str()` and `bool()`.',
          '',
          '## Naming rules',
          '- Names may contain letters, digits and underscores, and cannot start with a digit.',
          '- Names are case-sensitive: `score` and `Score` are different variables.',
          '- By convention, Python uses **snake_case**: `total_marks`, not `TotalMarks`.',
          '',
          '## Strings are sequences',
          'You can index a string (`name[0]`), slice it (`name[0:3]`), find its length with `len(name)`, and call methods such as `.upper()`, `.lower()`, `.strip()` and `.replace()`.'
        ),
        code: L(
          'college = "MES Kalladi College"',
          'year = 2026',
          'cgpa = 8.45',
          'placed = False',
          '',
          'print(type(college), type(year), type(cgpa), type(placed))',
          'print(college.upper())',
          'print(college[0:3])        # MES',
          'print(len(college))        # 19',
          'print(int("25") + 5)       # 30'
        )
      },
      {
        title: 'Input, output and operators', type: 'reading', minutes: 25,
        summary: 'Read keyboard input, format output with f-strings, and use Python\'s operators.',
        content: L(
          '## Reading input',
          '`input()` waits for the user to type a line and returns it as a **string**. Convert it when you need a number: `age = int(input())`.',
          '',
          '## Printing with f-strings',
          'An f-string starts with `f` and puts expressions inside braces: `f"Total: {total}"`. Add a format after a colon to control decimals: `f"{average:.2f}"` shows two decimal places.',
          '',
          '## Operators',
          '- Arithmetic: `+  -  *  /` (always a float), `//` (floor division), `%` (remainder), `**` (power)',
          '- Comparison: `==  !=  <  <=  >  >=` give a bool',
          '- Logical: `and`, `or`, `not`',
          '',
          '## Precedence',
          '`**` is evaluated first, then `* / // %`, then `+ -`, then comparisons, then `not`, `and`, `or`. Use brackets to make your intent clear.'
        ),
        code: L(
          'marks = [78, 85, 92]',
          'total = sum(marks)',
          'average = total / len(marks)',
          'print(f"Total: {total}, Average: {average:.2f}")',
          'print(17 // 5, 17 % 5, 2 ** 10)   # 3 2 1024',
          'print(average >= 80 and total > 200)  # True'
        )
      },
      {
        title: 'Practical: your first interactive program', type: 'practical', minutes: 20,
        summary: 'Write a program that reads two lines of input and prints a personalised message.',
        content: L(
          '## Putting it together',
          'In this activity you combine `input()`, type conversion and f-strings. Your program will be run with the input shown, and its output must match the expected output exactly.',
          '',
          '## Tips',
          '- `input()` returns text, so convert the year with `int()` before subtracting.',
          '- Check spelling, spaces and punctuation: the checker compares the output line by line.'
        ),
        activity: {
          check: 'auto',
          instructions: L(
            'Read a name on the first line and a birth year on the second line.',
            'Print exactly two lines:',
            '1. Hello, <name>!',
            '2. In 2030 you will be <age> years old.',
            'where <age> is 2030 minus the birth year.'
          ),
          starter: L('name = input()', 'year = int(input())', '', '# Print the two lines here', ''),
          stdin: 'Asha\n2004\n',
          expected: 'Hello, Asha!\nIn 2030 you will be 26 years old.'
        }
      }
    ],
    quiz: {
      title: 'Module 1 quiz: Python fundamentals',
      questions: [
        ['What does `type(3.0)` return?', ["<class 'int'>", "<class 'float'>", "<class 'str'>", "<class 'number'>"], 1, '3.0 has a decimal point, so it is a float.'],
        ['What is the value of `17 // 5`?', ['3.4', '3', '2', '4'], 1, '`//` is floor division: it discards the remainder.'],
        ['Which variable name is valid in Python?', ['2nd_place', 'total-marks', 'total_marks', 'class'], 2, 'Names cannot start with a digit, contain hyphens, or be keywords like `class`.'],
        ['What does `input()` return?', ['An int', 'A float', 'A string', 'Whatever type the user typed'], 2, '`input()` always returns a string; convert it with int() or float().'],
        ['What does `print(f"{2/3:.2f}")` show?', ['0.66', '0.67', '0.6667', '2/3'], 1, 'The `.2f` format rounds to two decimal places: 0.67.'],
        ['What is `"Python"[1:4]`?', ['Pyt', 'yth', 'ytho', 'ython'], 1, 'Slicing includes index 1 and stops before index 4: y, t, h.'],
        ['What is the result of `not (5 > 3 and 2 > 4)`?', ['True', 'False', 'None', 'An error'], 0, '5 > 3 is True, 2 > 4 is False, so the `and` is False and `not` makes it True.']
      ]
    },
    assignment: {
      title: 'Assignment 1: Fee and interest calculator',
      type: 'code', due_days: 7,
      instructions: L(
        'Write a Python program that:',
        '1. Reads a principal amount (float), an annual interest rate in percent (float) and a number of years (int) from the user, with a clear prompt for each.',
        '2. Calculates simple interest (P x R x T / 100) and the total amount.',
        '3. Prints both values with two decimal places, using f-strings.',
        '4. Also prints whether the interest is more than 10% of the principal (True or False).',
        '',
        'Paste your complete program. Use meaningful variable names and add at least two comments.'
      )
    }
  },
  {
    title: 'Control Structures and Data Collections',
    summary: 'Make decisions, repeat work with loops, and organise data with lists, tuples, sets and dictionaries.',
    objectives: [
      'Write decisions with if, elif and else',
      'Repeat work with for and while loops, using break and continue',
      'Choose between lists, tuples, sets and dictionaries for a task',
      'Use comprehensions to build collections concisely'
    ],
    lessons: [
      {
        title: 'Conditions and decisions', type: 'video', minutes: 20,
        video: 'https://www.youtube.com/watch?v=DZwmZ8Usvnk',
        summary: 'Branch your program with if, elif and else.',
        content: L(
          '## if, elif, else',
          'An `if` statement runs its indented block only when its condition is True. Add `elif` for more conditions and `else` for everything left over. Python uses **indentation** (four spaces) to group statements, so be consistent.',
          '',
          '## Truthiness',
          'Empty values count as False in a condition: `0`, `0.0`, `""`, `[]`, `{}` and `None`. Everything else counts as True. That is why `if marks:` checks that a list is not empty.',
          '',
          '## Combining conditions',
          'Chain comparisons naturally: `if 60 <= score < 75:`. Combine with `and`, `or` and `not`.'
        ),
        code: L(
          'score = 72',
          'if score >= 90:',
          '    grade = "O"',
          'elif score >= 75:',
          '    grade = "A+"',
          'elif 60 <= score < 75:',
          '    grade = "A"',
          'else:',
          '    grade = "Needs improvement"',
          'print(grade)   # A'
        )
      },
      {
        title: 'Loops: for and while', type: 'video', minutes: 25,
        video: 'https://www.youtube.com/watch?v=6iF8Xb7Z3wQ',
        summary: 'Repeat work over sequences and until a condition changes.',
        content: L(
          '## for loops',
          'A `for` loop walks through any sequence: a list, a string, or a `range()`. `range(5)` gives 0 to 4; `range(1, 11, 2)` gives 1, 3, 5, 7, 9.',
          '',
          '## while loops',
          'A `while` loop repeats as long as its condition is True. Make sure something inside the loop changes the condition, or it will never stop.',
          '',
          '## break and continue',
          '- `break` leaves the loop immediately.',
          '- `continue` skips to the next iteration.',
          '',
          '## enumerate and zip',
          '`enumerate(items)` gives you the index and the item together. `zip(a, b)` walks two sequences side by side.'
        ),
        code: L(
          'names = ["Asha", "Rahul", "Nida"]',
          'marks = [78, 64, 91]',
          'for i, (name, mark) in enumerate(zip(names, marks), start=1):',
          '    print(f"{i}. {name}: {mark}")',
          '',
          'count = 0',
          'while count < 3:',
          '    count += 1',
          'print("Loop ran", count, "times")'
        )
      },
      {
        title: 'Lists, tuples and sets', type: 'reading', minutes: 30,
        video: 'https://www.youtube.com/watch?v=W8KRzm-HUcc',
        summary: 'Ordered, unchangeable and unique collections, and when to use each.',
        content: L(
          '## Lists',
          'A list is an ordered, changeable collection: `skills = ["Python", "SQL"]`. Add with `.append()`, insert with `.insert()`, remove with `.remove()` or `.pop()`, sort with `.sort()` or `sorted()`.',
          '',
          '## Tuples',
          'A tuple is like a list that cannot change: `point = (3, 4)`. Use tuples for fixed groups of values, such as coordinates or a database row.',
          '',
          '## Sets',
          'A set holds **unique** values with no order: `{"Python", "Java"}`. Sets are ideal for removing duplicates and for membership tests. They support union `|`, intersection `&` and difference `-`.',
          '',
          '## Comprehensions',
          'A list comprehension builds a list in one line: `[s * 2 for s in scores if s >= 60]`. Read it as "s times two, for each s in scores, if s is at least 60".'
        ),
        code: L(
          'scores = [78, 92, 65, 88, 54]',
          'scores.append(70)',
          'passed = [s for s in scores if s >= 60]',
          'print(sorted(passed, reverse=True))   # [92, 88, 78, 70, 65]',
          '',
          'required = {"Python", "SQL", "Git"}',
          'mine = {"Python", "Excel", "Git"}',
          'print(required & mine)   # skills I have',
          'print(required - mine)   # skills to learn'
        )
      },
      {
        title: 'Dictionaries', type: 'reading', minutes: 25,
        video: 'https://www.youtube.com/watch?v=daefaLgNkw0',
        summary: 'Store and look up data by key.',
        content: L(
          '## Key-value pairs',
          'A dictionary maps keys to values: `student = {"name": "Asha", "cgpa": 8.4}`. Look up with `student["name"]`, or safely with `student.get("phone", "not given")`.',
          '',
          '## Updating and looping',
          '- Add or change: `student["batch"] = 2026`',
          '- Remove: `del student["batch"]` or `student.pop("batch")`',
          '- Loop over pairs: `for key, value in student.items():`',
          '',
          '## Counting with dictionaries',
          'A common pattern is counting: `counts[word] = counts.get(word, 0) + 1`.'
        ),
        code: L(
          'text = "python is fun and python is powerful"',
          'counts = {}',
          'for word in text.split():',
          '    counts[word] = counts.get(word, 0) + 1',
          'print(counts["python"])   # 2',
          'for word, n in sorted(counts.items()):',
          '    print(word, n)'
        )
      },
      {
        title: 'Practical: marks analyser', type: 'practical', minutes: 25,
        summary: 'Use a list, built-in functions and a comprehension to summarise marks.',
        content: L(
          '## Activity',
          'Read a line of space-separated marks and print a short summary. Use `split()` to break the line into parts and a list comprehension to convert them to integers.'
        ),
        activity: {
          check: 'auto',
          instructions: L(
            'Read one line of space-separated whole-number marks. Print exactly:',
            'Scores: <how many>',
            'Highest: <max>',
            'Lowest: <min>',
            'Average: <average with one decimal place>',
            'Passed: <how many marks are 60 or more>'
          ),
          starter: L('scores = [int(x) for x in input().split()]', '', '# Print the five summary lines', ''),
          stdin: '78 92 65 88 54\n',
          expected: 'Scores: 5\nHighest: 92\nLowest: 54\nAverage: 75.4\nPassed: 4'
        }
      }
    ],
    quiz: {
      title: 'Module 2 quiz: control flow and collections',
      questions: [
        ['What does `list(range(2, 10, 3))` produce?', ['[2, 5, 8]', '[2, 5, 8, 11]', '[3, 6, 9]', '[2, 4, 6, 8]'], 0, 'Start at 2, step 3, stop before 10: 2, 5, 8.'],
        ['Which collection removes duplicates automatically?', ['list', 'tuple', 'set', 'string'], 2, 'A set stores each value only once.'],
        ['What is printed?\n`d = {"a": 1}`\n`print(d.get("b", 0))`', ['None', '0', 'KeyError', '"b"'], 1, '`.get()` returns the default (0) when the key is missing.'],
        ['Which statement skips the rest of the current loop iteration?', ['break', 'pass', 'continue', 'return'], 2, '`continue` jumps to the next iteration; `break` leaves the loop.'],
        ['What does `[x * x for x in range(4) if x % 2 == 0]` give?', ['[0, 4]', '[0, 1, 4, 9]', '[4, 16]', '[1, 9]'], 0, 'Only 0 and 2 are even: 0*0 = 0, 2*2 = 4.'],
        ['Tuples are...', ['Mutable and ordered', 'Immutable and ordered', 'Mutable and unordered', 'Immutable and unordered'], 1, 'A tuple keeps its order and cannot be changed after it is created.'],
        ['Which value is treated as False in an `if` condition?', ['"0"', '[0]', '0.0', '" "'], 2, '0.0 is a zero number. "0", [0] and " " are non-empty, so they are True.']
      ]
    },
    assignment: {
      title: 'Assignment 2: Student marks report',
      type: 'code', due_days: 14,
      instructions: L(
        'Write a program that stores at least five students in a list of dictionaries, each with a name and a list of marks in three subjects.',
        'For each student, print the total, the average (one decimal) and a grade using if/elif/else (O for 90+, A+ for 75+, A for 60+, otherwise "Needs improvement").',
        'Then print the class topper, and the names of students who scored below 60 in any subject (use a set or list comprehension).',
        'Paste your complete program with comments.'
      )
    }
  },
  {
    title: 'Functions and Object-Oriented Programming',
    summary: 'Write reusable functions, then model real things with classes, objects, inheritance and special methods.',
    objectives: [
      'Define functions with parameters, default values and return values',
      'Explain scope, and use *args, **kwargs and lambda functions',
      'Create classes with attributes, methods and __init__',
      'Apply inheritance, method overriding and special methods such as __str__'
    ],
    lessons: [
      {
        title: 'Functions', type: 'video', minutes: 25,
        video: 'https://www.youtube.com/watch?v=9Os0o3wzS_I',
        summary: 'Package logic into named, reusable blocks.',
        content: L(
          '## Defining functions',
          'Use `def name(parameters):` and indent the body. `return` sends a value back; a function without `return` gives `None`.',
          '',
          '## Parameters',
          '- **Positional**: matched by position.',
          '- **Keyword**: matched by name, such as `area(width=3, height=4)`.',
          '- **Default values**: `def greet(name, greeting="Hello"):`',
          '- `*args` collects extra positional arguments into a tuple; `**kwargs` collects extra keyword arguments into a dictionary.',
          '',
          '## Scope',
          'Variables created inside a function are **local**: they disappear when the function returns. Read global values freely, but avoid changing them from inside functions; pass values in and return results instead.',
          '',
          '## Docstrings',
          'A string on the first line of a function documents what it does. `help(function)` shows it.'
        ),
        code: L(
          'def grade(score, pass_mark=60):',
          '    """Return "Pass" or "Fail" for a score."""',
          '    return "Pass" if score >= pass_mark else "Fail"',
          '',
          'def average(*marks):',
          '    return sum(marks) / len(marks) if marks else 0',
          '',
          'print(grade(72), grade(55), grade(55, pass_mark=50))',
          'print(average(80, 90, 70))   # 80.0'
        )
      },
      {
        title: 'Lambda, map, filter and sorting with keys', type: 'reading', minutes: 20,
        summary: 'Small anonymous functions and the tools that take functions as arguments.',
        content: L(
          '## Lambda functions',
          'A lambda is a one-expression function without a name: `square = lambda x: x * x`. Lambdas are most useful as short arguments to other functions.',
          '',
          '## Sorting with a key',
          '`sorted(students, key=lambda s: s["cgpa"], reverse=True)` sorts dictionaries by their CGPA, highest first.',
          '',
          '## map and filter',
          '`map(func, items)` applies a function to each item; `filter(func, items)` keeps the items for which the function returns True. In modern Python, comprehensions are often clearer, but you will meet both in real code.'
        ),
        code: L(
          'students = [',
          '    {"name": "Asha", "cgpa": 8.4},',
          '    {"name": "Rahul", "cgpa": 7.1},',
          '    {"name": "Nida", "cgpa": 9.2},',
          ']',
          'ranked = sorted(students, key=lambda s: s["cgpa"], reverse=True)',
          'print([s["name"] for s in ranked])        # [\'Nida\', \'Asha\', \'Rahul\']',
          'print(list(filter(lambda s: s["cgpa"] >= 8, students)))'
        )
      },
      {
        title: 'Classes and objects', type: 'video', minutes: 30,
        video: 'https://www.youtube.com/watch?v=ZDa-Z5JzLYM',
        summary: 'Model things with their own data and behaviour.',
        content: L(
          '## Why classes?',
          'A class is a blueprint that bundles data (**attributes**) with behaviour (**methods**). Each object made from the class is an **instance** with its own data.',
          '',
          '## __init__ and self',
          '`__init__` runs when an object is created and sets up its attributes. `self` is the object the method is working on; Python passes it automatically.',
          '',
          '## Class and instance attributes',
          'An attribute set on `self` belongs to one object. An attribute set directly in the class body is shared by all instances.',
          '',
          '## Special methods',
          '`__str__` controls what `print(obj)` shows. `__len__`, `__eq__` and others let your objects work with built-in functions and operators.'
        ),
        code: L(
          'class Student:',
          '    college = "MES Kalladi College"   # shared by all students',
          '',
          '    def __init__(self, name, cgpa):',
          '        self.name = name',
          '        self.cgpa = cgpa',
          '',
          '    def is_eligible(self, cutoff):',
          '        return self.cgpa >= cutoff',
          '',
          '    def __str__(self):',
          '        return f"{self.name} ({self.cgpa})"',
          '',
          's = Student("Asha", 8.4)',
          'print(s, s.is_eligible(7.5), s.college)'
        )
      },
      {
        title: 'Inheritance and encapsulation', type: 'reading', minutes: 25,
        summary: 'Reuse and specialise classes, and protect an object\'s data.',
        content: L(
          '## Inheritance',
          'A child class takes everything from its parent and can add or change behaviour: `class Recruiter(User):`. Call the parent\'s version of a method with `super()`.',
          '',
          '## Overriding',
          'Defining a method with the same name in the child replaces the parent\'s version for child objects. This is **polymorphism**: the same call does the right thing for each type.',
          '',
          '## Encapsulation',
          'By convention, a name starting with an underscore (`_balance`) is internal. Use methods (or `@property`) to control how data changes, for example refusing a negative deposit.'
        ),
        code: L(
          'class Account:',
          '    def __init__(self, owner, balance=0):',
          '        self.owner = owner',
          '        self._balance = balance',
          '',
          '    @property',
          '    def balance(self):',
          '        return self._balance',
          '',
          '    def deposit(self, amount):',
          '        if amount <= 0:',
          '            raise ValueError("Deposit must be positive")',
          '        self._balance += amount',
          '',
          'class SavingsAccount(Account):',
          '    def add_interest(self, rate):',
          '        self.deposit(self.balance * rate / 100)',
          '',
          'acc = SavingsAccount("Asha", 1000)',
          'acc.add_interest(5)',
          'print(acc.balance)   # 1050.0'
        )
      },
      {
        title: 'Practical: build a BankAccount class', type: 'practical', minutes: 30,
        summary: 'Complete a class so that the test code at the bottom prints the expected output.',
        content: L(
          '## Activity',
          'The starter code creates an account and calls its methods. Fill in the class so the program prints exactly the expected output. Do not change the test code at the bottom.'
        ),
        activity: {
          check: 'auto',
          instructions: L(
            'Complete the BankAccount class:',
            '- __init__(owner, balance=0) stores both values.',
            '- deposit(amount) adds to the balance.',
            '- withdraw(amount) prints "Insufficient funds" if amount is more than the balance; otherwise subtracts it.',
            '- __str__ returns "<owner>: Rs. <balance>".',
            'Keep the test code at the bottom unchanged.'
          ),
          starter: L(
            'class BankAccount:',
            '    def __init__(self, owner, balance=0):',
            '        pass',
            '',
            '    def deposit(self, amount):',
            '        pass',
            '',
            '    def withdraw(self, amount):',
            '        pass',
            '',
            '    def __str__(self):',
            '        return ""',
            '',
            '',
            '# Test code: do not change',
            'account = BankAccount("Asha", 1000)',
            'print(account)',
            'account.deposit(500)',
            'print(account)',
            'account.withdraw(2000)',
            'account.withdraw(200)',
            'print(account)',
            ''
          ),
          stdin: '',
          expected: 'Asha: Rs. 1000\nAsha: Rs. 1500\nInsufficient funds\nAsha: Rs. 1300'
        }
      }
    ],
    quiz: {
      title: 'Module 3 quiz: functions and OOP',
      questions: [
        ['What does a function return if it has no `return` statement?', ['0', 'An empty string', 'None', 'It raises an error'], 2, 'Without `return`, a function returns None.'],
        ['In `def f(*args):`, what is `args`?', ['A list', 'A tuple', 'A dictionary', 'A set'], 1, '`*args` collects extra positional arguments into a tuple.'],
        ['What is `self` in a method?', ['The class itself', 'The object the method is called on', 'A keyword that must be written `this`', 'The parent class'], 1, 'Python passes the instance as the first argument, named self by convention.'],
        ['Which method runs automatically when an object is created?', ['__new_object__', '__create__', '__init__', '__start__'], 2, '`__init__` initialises a new instance.'],
        ['What does `super().__init__(name)` do inside a child class?', ['Creates a new parent object', 'Calls the parent class\'s __init__', 'Deletes the parent attributes', 'Makes the class abstract'], 1, '`super()` gives access to the parent\'s methods.'],
        ['What does `sorted([3, 1, 2], key=lambda x: -x)` return?', ['[1, 2, 3]', '[3, 2, 1]', '[-3, -2, -1]', '[2, 1, 3]'], 1, 'Sorting by -x puts the largest value first.'],
        ['Which method controls what `print(obj)` shows?', ['__repr__ only', '__print__', '__str__', '__show__'], 2, '`print()` uses __str__ (falling back to __repr__).']
      ]
    },
    assignment: {
      title: 'Assignment 3: Library management classes',
      type: 'code', due_days: 21,
      instructions: L(
        'Design a small library system with classes:',
        '- Book (title, author, isbn, available)',
        '- Member (name, member_id, borrowed books, a borrow limit of 3)',
        '- StudentMember that inherits from Member with a borrow limit of 5',
        '- Library that holds books and members, with borrow_book() and return_book() methods that refuse invalid actions with a clear message',
        'Add __str__ methods and a short demo at the bottom that shows a successful borrow, a refused borrow and a return.',
        'Paste your complete program.'
      )
    }
  },
  {
    title: 'Advanced Python and Practical Development',
    summary: 'Handle errors gracefully, work with files and data formats, and use modules from the standard library.',
    objectives: [
      'Handle errors with try, except, else and finally, and raise your own exceptions',
      'Read and write text, CSV and JSON files safely with context managers',
      'Organise code into modules and use the standard library',
      'Use iterators, generators and virtual environments in real projects'
    ],
    lessons: [
      {
        title: 'Exceptions and error handling', type: 'video', minutes: 25,
        video: 'https://www.youtube.com/watch?v=NIWwJbo-9_8',
        summary: 'Catch the errors you expect, and let the rest surface.',
        content: L(
          '## try and except',
          'Code that might fail goes in `try`. If an exception occurs, Python jumps to the matching `except` block. Catch **specific** exceptions such as `ValueError` or `FileNotFoundError`, never a bare `except:` that hides real bugs.',
          '',
          '## else and finally',
          '- `else` runs only if no exception happened.',
          '- `finally` always runs: use it to clean up.',
          '',
          '## Raising exceptions',
          '`raise ValueError("Marks must be 0 to 100")` signals that a function was given bad input. You can also define your own exception classes by inheriting from `Exception`.'
        ),
        code: L(
          'def parse_mark(text):',
          '    mark = int(text)            # may raise ValueError',
          '    if not 0 <= mark <= 100:',
          '        raise ValueError("Mark must be between 0 and 100")',
          '    return mark',
          '',
          'for raw in ["85", "abc", "120"]:',
          '    try:',
          '        print(parse_mark(raw))',
          '    except ValueError as e:',
          '        print("Invalid:", e)'
        )
      },
      {
        title: 'Working with files, CSV and JSON', type: 'video', minutes: 30,
        video: 'https://www.youtube.com/watch?v=Uh2ebFW8OYM',
        summary: 'Persist data in files and exchange it in common formats.',
        content: L(
          '## Opening files safely',
          'Use `with open("notes.txt", "w", encoding="utf-8") as f:`. The `with` statement closes the file even if an error occurs. Modes: `"r"` read, `"w"` write (replaces), `"a"` append.',
          '',
          '## CSV',
          'The `csv` module reads and writes spreadsheets-as-text. `csv.DictReader` gives each row as a dictionary keyed by the header.',
          '',
          '## JSON',
          'The `json` module converts between Python objects and JSON text: `json.dump(data, f, indent=2)` writes, `json.load(f)` reads. JSON is the language of web APIs.'
        ),
        code: L(
          'import csv, json',
          '',
          'rows = [{"name": "Asha", "dept": "CS", "score": 78},',
          '        {"name": "Nida", "dept": "CS", "score": 85}]',
          '',
          'with open("scores.csv", "w", newline="", encoding="utf-8") as f:',
          '    writer = csv.DictWriter(f, fieldnames=["name", "dept", "score"])',
          '    writer.writeheader()',
          '    writer.writerows(rows)',
          '',
          'with open("scores.json", "w", encoding="utf-8") as f:',
          '    json.dump(rows, f, indent=2)'
        )
      },
      {
        title: 'Modules, packages and the standard library', type: 'reading', minutes: 25,
        video: 'https://www.youtube.com/watch?v=CqvZ3vGoGs0',
        summary: 'Split code across files and reuse Python\'s batteries.',
        content: L(
          '## Modules',
          'Any `.py` file is a module. `import utils` loads `utils.py`; `from utils import average` brings in one name. The block under `if __name__ == "__main__":` runs only when the file is executed directly, not when imported.',
          '',
          '## Useful standard modules',
          '- `math`, `random`, `statistics` for numbers',
          '- `datetime` for dates and times',
          '- `os` and `pathlib` for files and folders',
          '- `collections` for `Counter`, `defaultdict` and `namedtuple`',
          '',
          '## Third-party packages and virtual environments',
          'Install packages with `pip install requests`. Create a **virtual environment** per project (`python -m venv .venv`) so each project keeps its own package versions, and record them in `requirements.txt`.'
        ),
        code: L(
          'from collections import Counter',
          'from datetime import date',
          'import statistics',
          '',
          'skills = ["python", "sql", "python", "git", "python", "sql"]',
          'print(Counter(skills).most_common(2))   # [(\'python\', 3), (\'sql\', 2)]',
          'print(statistics.mean([78, 85, 92]))',
          'print(date(2026, 12, 31) - date(2026, 12, 19))'
        )
      },
      {
        title: 'Iterators and generators', type: 'reading', minutes: 20,
        summary: 'Produce values one at a time to save memory.',
        content: L(
          '## Iterators',
          'Anything you can loop over is **iterable**. Python calls `iter()` on it to get an iterator, then `next()` until `StopIteration`.',
          '',
          '## Generators',
          'A function that uses `yield` instead of `return` is a generator. It pauses at each `yield` and resumes on the next request, so it can produce millions of values without storing them all.',
          '',
          '## Generator expressions',
          'Like a list comprehension in round brackets: `sum(x * x for x in range(1_000_000))` never builds the full list.'
        ),
        code: L(
          'def countdown(n):',
          '    while n > 0:',
          '        yield n',
          '        n -= 1',
          '',
          'for value in countdown(3):',
          '    print(value)',
          '',
          'print(sum(x * x for x in range(10)))   # 285'
        )
      },
      {
        title: 'Practical: safe division with error handling', type: 'practical', minutes: 25,
        summary: 'Process several lines of input without letting one bad line stop the program.',
        content: L(
          '## Activity',
          'Each line of input holds two values. Divide the first by the second, but handle bad lines gracefully. Read every line with `for line in sys.stdin:` (remember to `import sys`).'
        ),
        activity: {
          check: 'auto',
          instructions: L(
            'Each input line has two values separated by a space: a and b. For each line print:',
            '- "<a> / <b> = <result>" when the division works (result as Python prints a float, e.g. 5.0)',
            '- "<a> / <b> -> cannot divide by zero" for a ZeroDivisionError',
            '- "<a> / <b> -> invalid number" for a ValueError',
            'Skip empty lines.'
          ),
          starter: L('import sys', '', 'for line in sys.stdin:', '    line = line.strip()', '    if not line:', '        continue', '    a, b = line.split()', '    # Your try/except here', ''),
          stdin: '10 2\n5 0\n7 x\n9 3\n',
          expected: '10 / 2 = 5.0\n5 / 0 -> cannot divide by zero\n7 / x -> invalid number\n9 / 3 = 3.0'
        }
      }
    ],
    quiz: {
      title: 'Module 4 quiz: advanced Python',
      questions: [
        ['Which block runs whether or not an exception occurred?', ['except', 'else', 'finally', 'raise'], 2, '`finally` always runs, which makes it right for clean-up.'],
        ['What does `int("abc")` raise?', ['TypeError', 'ValueError', 'NameError', 'SyntaxError'], 1, 'The type is right (a string) but its value cannot be converted: ValueError.'],
        ['Why use `with open(...) as f:`?', ['It is faster', 'It closes the file automatically', 'It opens files in binary mode', 'It is required for CSV'], 1, 'The context manager closes the file even if an error happens.'],
        ['What does `yield` make a function?', ['A lambda', 'A generator', 'A class', 'A coroutine that must be awaited'], 1, 'A function containing `yield` returns a generator.'],
        ['Which code runs only when the file is executed directly?', ['if __file__ == "main":', 'if __name__ == "__main__":', 'def main():', 'import __main__'], 1, '__name__ is "__main__" only for the script being run.'],
        ['Which module converts Python dictionaries to and from JSON text?', ['pickle', 'csv', 'json', 'marshal'], 2, 'The json module: dump/dumps and load/loads.'],
        ['Why create a virtual environment for each project?', ['To run Python faster', 'To keep each project\'s packages and versions separate', 'It is required to use pip', 'To hide the source code'], 1, 'Separate environments stop projects from breaking each other\'s dependencies.']
      ]
    },
    assignment: {
      title: 'Assignment 4: File-based expense tracker',
      type: 'code', due_days: 28,
      instructions: L(
        'Write a command-line expense tracker that stores expenses in a CSV file (date, category, amount, note).',
        'It must: add an expense, list all expenses, show the total per category, and export a JSON summary.',
        'Validate input with exceptions (bad amounts, bad dates using datetime), create the file if it does not exist, and keep the menu running after an error.',
        'Organise the code into functions, and use `if __name__ == "__main__":`. Paste your complete program.'
      )
    }
  },
  {
    title: 'Professional Python Projects',
    summary: 'Write code the way professionals do: clean structure, testing, version control, and a complete project from plan to delivery.',
    objectives: [
      'Follow PEP 8 style and write readable, documented code',
      'Test code with assert and the unittest module',
      'Use Git and GitHub to version and share a project',
      'Plan, build and present a complete Python application'
    ],
    lessons: [
      {
        title: 'Clean code and PEP 8', type: 'reading', minutes: 20,
        summary: 'Write code other people (and recruiters) can read.',
        content: L(
          '## PEP 8 in brief',
          '- Four spaces per indentation level; lines up to about 79 to 99 characters.',
          '- `snake_case` for functions and variables, `PascalCase` for classes, `UPPER_CASE` for constants.',
          '- Two blank lines between top-level functions and classes.',
          '- Imports at the top: standard library first, then third-party, then your own modules.',
          '',
          '## Habits that help',
          '- Small functions that do one thing, with clear names.',
          '- Docstrings for modules, classes and public functions.',
          '- No magic numbers: name them as constants.',
          '- Use tools such as `black` (formatter) and `flake8` or `ruff` (linters) to keep style consistent automatically.'
        ),
        code: L(
          'PASS_MARK = 60',
          '',
          '',
          'def passed_students(results):',
          '    """Return the names of students at or above the pass mark."""',
          '    return [name for name, mark in results.items() if mark >= PASS_MARK]'
        )
      },
      {
        title: 'Testing your code', type: 'reading', minutes: 25,
        summary: 'Prove your code works, and keep it working.',
        content: L(
          '## Why test?',
          'Tests catch mistakes before users do and let you change code with confidence. Interviewers often ask how you tested a project.',
          '',
          '## assert',
          '`assert average([2, 4]) == 3` raises `AssertionError` if the condition is False: quick checks while developing.',
          '',
          '## unittest',
          'Python\'s built-in `unittest` module groups tests into classes. Each method whose name starts with `test_` is one test. Run them with `python -m unittest`.',
          '',
          '## What to test',
          'Normal cases, edge cases (empty lists, zero, very large values) and error cases (does the function raise the right exception?).'
        ),
        code: L(
          'import unittest',
          '',
          'def average(values):',
          '    if not values:',
          '        raise ValueError("No values")',
          '    return sum(values) / len(values)',
          '',
          'class AverageTests(unittest.TestCase):',
          '    def test_normal(self):',
          '        self.assertEqual(average([2, 4, 6]), 4)',
          '',
          '    def test_empty(self):',
          '        with self.assertRaises(ValueError):',
          '            average([])',
          '',
          'if __name__ == "__main__":',
          '    unittest.main()'
        )
      },
      {
        title: 'Git, GitHub and project structure', type: 'reading', minutes: 25,
        summary: 'Version your work and present it professionally.',
        content: L(
          '## Git essentials',
          '- `git init` starts a repository; `git add` stages changes; `git commit -m "message"` records them.',
          '- `git log` shows history; `git branch` and `git switch` work on features separately.',
          '- `git push` sends commits to GitHub so others (and recruiters) can see them.',
          '',
          '## A professional project layout',
          '- `README.md`: what the project does, how to install and run it, screenshots or sample output',
          '- `requirements.txt`: the packages it needs',
          '- `src/` or a package folder for the code, `tests/` for the tests',
          '- `.gitignore` so that `.venv`, `__pycache__` and secrets never reach GitHub',
          '',
          '## Never commit secrets',
          'Keep passwords and API keys in environment variables or a `.env` file listed in `.gitignore`.'
        ),
        code: L('git init', 'git add .', 'git commit -m "Add student records manager with tests"', 'git branch -M main', 'git remote add origin https://github.com/<you>/student-records.git', 'git push -u origin main'),
        codeLanguage: 'bash'
      },
      {
        title: 'Building a complete application', type: 'video', minutes: 40,
        video: 'https://www.youtube.com/watch?v=_uQrJ0TkZlc',
        summary: 'Plan, build and refine a full program: a review of the whole course in one project.',
        content: L(
          '## From idea to delivery',
          '1. **Plan**: write the features as a short list and sketch the data (which classes, which files).',
          '2. **Build in slices**: get one feature working end to end before starting the next.',
          '3. **Handle errors**: validate input and keep the program running after mistakes.',
          '4. **Test**: add unit tests for the core logic.',
          '5. **Document**: a clear README with run instructions and sample output.',
          '',
          'The video is a long, complete beginner course. Use it to revise any topic you found difficult, then start your final project.'
        )
      },
      {
        title: 'Practical: department report from records', type: 'practical', minutes: 30,
        summary: 'Aggregate records into a sorted report: the core of most data projects.',
        content: L(
          '## Activity',
          'Each input line is a record: name, department and score, separated by commas. Produce a report of the average score for each department.'
        ),
        activity: {
          check: 'auto',
          instructions: L(
            'Read every input line in the form name,department,score.',
            'For each department, in sorted order (Python\'s sorted() on the names), print:',
            '"<department>: <average with one decimal> (<count> students)"',
            'Use "student" instead of "students" when the count is 1. Skip empty lines.'
          ),
          starter: L('import sys', '', 'totals = {}', 'for line in sys.stdin:', '    line = line.strip()', '    if not line:', '        continue', '    name, dept, score = line.split(",")', '    # Collect the total and count per department', '', '# Print the report', ''),
          stdin: 'Asha,CS,78\nRahul,Commerce,66\nNida,CS,85\nArjun,Maths,91\nFathima,Commerce,74\n',
          expected: 'CS: 81.5 (2 students)\nCommerce: 70.0 (2 students)\nMaths: 91.0 (1 student)'
        }
      }
    ],
    quiz: {
      title: 'Module 5 quiz: professional practice',
      questions: [
        ['Which name follows PEP 8 for a class?', ['student_record', 'StudentRecord', 'STUDENT_RECORD', 'studentRecord'], 1, 'Classes use PascalCase.'],
        ['In unittest, which methods are run as tests?', ['Every method', 'Methods starting with test_', 'Methods ending with _test', 'Methods decorated with @run'], 1, 'unittest discovers methods whose names start with `test`.'],
        ['What does `git commit` do?', ['Uploads code to GitHub', 'Records staged changes in the repository history', 'Creates a new branch', 'Deletes untracked files'], 1, 'A commit is a snapshot in your local history; `git push` uploads.'],
        ['Where should an API key for your project live?', ['In the README', 'Hard-coded in the source', 'In an environment variable or a git-ignored .env file', 'In a comment'], 2, 'Secrets must never be committed to version control.'],
        ['Which file lists the packages a project needs?', ['setup.cfg only', 'requirements.txt', 'packages.json', 'pip.ini'], 1, '`pip install -r requirements.txt` installs them.'],
        ['Which assertion checks that a function raises ValueError?', ['self.assertTrue(ValueError)', 'with self.assertRaises(ValueError):', 'assert ValueError', 'self.assertEqual(ValueError)'], 1, 'assertRaises as a context manager checks the exception.']
      ]
    },
    assignment: {
      title: 'Assignment 5: Tested utility module on GitHub',
      type: 'text_link', due_days: 35,
      instructions: L(
        'Create a small Python module of utility functions (for example: validating email addresses and phone numbers, calculating CGPA from grades, formatting Indian currency).',
        'Write at least six unittest test cases, including edge and error cases. Add a README and a .gitignore, and push the project to a public GitHub repository.',
        'Submit the repository link, and in the text box explain your functions and how you tested them (at least a short paragraph).'
      )
    }
  }
];

const EXAM_QUESTIONS = [
  ['What is the output of `print(type(7 / 7))`?', ["<class 'int'>", "<class 'float'>", "<class 'bool'>", "<class 'str'>"], 1, '`/` always produces a float, even when the division is exact.'],
  ['What is `10 % 4 + 2 ** 3`?', ['10', '6', '14', '12'], 0, '10 % 4 is 2 and 2 ** 3 is 8, so the total is 10.'],
  ['Which of these is immutable?', ['list', 'dict', 'set', 'tuple'], 3, 'Tuples cannot be changed after creation.'],
  ['What does `"a,b,,c".split(",")` return?', ["['a', 'b', 'c']", "['a', 'b', '', 'c']", "['a,b,,c']", "['a', 'b', None, 'c']"], 1, 'Splitting keeps the empty string between the two commas.'],
  ['What is printed?\n`x = [1, 2, 3]`\n`y = x`\n`y.append(4)`\n`print(len(x))`', ['3', '4', 'An error', '7'], 1, 'y refers to the same list as x, so x also has four items.'],
  ['Which loop prints 1 to 5 inclusive?', ['for i in range(5): print(i)', 'for i in range(1, 5): print(i)', 'for i in range(1, 6): print(i)', 'for i in range(0, 6): print(i)'], 2, 'range(1, 6) stops before 6.'],
  ['What does `{"a": 1, "b": 2}.items()` give you when looped over?', ['Keys only', 'Values only', 'Key-value pairs', 'Indexes'], 2, '.items() yields (key, value) pairs.'],
  ['What is `[n for n in range(10) if n % 3 == 0]`?', ['[3, 6, 9]', '[0, 3, 6, 9]', '[0, 3, 6]', '[1, 4, 7]'], 1, '0, 3, 6 and 9 are divisible by 3.'],
  ['Which keyword leaves a loop immediately?', ['exit', 'continue', 'break', 'stop'], 2, '`break` ends the loop.'],
  ['What is the value of `bool("False")`?', ['False', 'True', 'None', 'An error'], 1, 'Any non-empty string is True, including the text "False".'],
  ['What does this return?\n`def f(a, b=2): return a * b`\n`f(3)`', ['3', '5', '6', 'An error'], 2, 'b takes its default of 2, so 3 * 2 = 6.'],
  ['What is `**kwargs` inside a function?', ['A tuple', 'A list', 'A dictionary', 'A set'], 2, 'Extra keyword arguments are collected into a dictionary.'],
  ['Which statement about `__init__` is true?', ['It must return the new object', 'It runs when an object is created', 'It is called when an object is deleted', 'It is only for child classes'], 1, '__init__ initialises each new instance.'],
  ['A class `Dog(Animal)` means...', ['Animal inherits from Dog', 'Dog inherits from Animal', 'Dog contains an Animal', 'They are unrelated'], 1, 'The class in brackets is the parent.'],
  ['What does method overriding mean?', ['Calling a method twice', 'A child class defining a method with the same name as its parent\'s', 'Deleting a method', 'Making a method private'], 1, 'The child\'s version replaces the parent\'s for child objects.'],
  ['What will `print(len({1, 2, 2, 3, 3, 3}))` show?', ['6', '3', '1', '4'], 1, 'A set keeps unique values: 1, 2, 3.'],
  ['Which exception does `[1, 2, 3][5]` raise?', ['KeyError', 'ValueError', 'IndexError', 'TypeError'], 2, 'Accessing a list position that does not exist raises IndexError.'],
  ['Which is the correct way to catch a specific error?', ['except:', 'catch ValueError:', 'except ValueError as e:', 'try ValueError:'], 2, 'Python uses `except <ExceptionType> as name:`.'],
  ['File mode "a" means...', ['Read only', 'Write, replacing the file', 'Append to the end', 'Binary'], 2, '"a" adds to the end of the file.'],
  ['What does `json.loads(\'{"x": 1}\')` return?', ['A string', 'A dictionary', 'A list', 'A JSON object type'], 1, 'loads turns JSON text into Python objects; a JSON object becomes a dict.'],
  ['What is a generator?', ['A function that uses yield to produce values lazily', 'A class that creates objects', 'A tool that writes code', 'A list built with a comprehension'], 0, 'Generators produce values one at a time with yield.'],
  ['What does `from math import sqrt` allow?', ['Calling math.sqrt only', 'Calling sqrt directly', 'Importing all of math', 'Installing math'], 1, 'The name sqrt is brought into your module.'],
  ['Which command creates a virtual environment?', ['pip venv .venv', 'python -m venv .venv', 'python --venv', 'venv create'], 1, '`python -m venv <folder>` creates one.'],
  ['What does `sorted(["b", "A", "a"])` return?', ["['A', 'a', 'b']", "['a', 'A', 'b']", "['A', 'b', 'a']", "['b', 'a', 'A']"], 0, 'Uppercase letters sort before lowercase in Python\'s default ordering.'],
  ['What does `git push` do?', ['Saves changes locally', 'Uploads local commits to a remote repository', 'Stages files', 'Merges branches'], 1, 'push sends commits to the remote, such as GitHub.']
];

const PROJECT = {
  title: 'Student Records Manager',
  brief: L(
    'Build a complete command-line (or simple web) Python application that manages student records for a college department.',
    'It should load and save data to files, offer a menu of operations, validate everything the user types, and produce useful reports.',
    'Publish the source on GitHub with a README that explains how to run it and shows sample output. You may also add it to your Project Showcase in the portal and link it here.'
  ),
  requirements: [
    'Model students with at least one class (for example Student with name, roll number, department and marks)',
    'Add, edit, search and delete students from a menu that keeps running after errors',
    'Store data in CSV or JSON and load it again on start',
    'Validate input with exceptions (marks 0 to 100, unique roll numbers, valid department)',
    'Generate a report: class average, toppers, students below the pass mark, department-wise summary',
    'Include at least five unittest test cases for the core logic',
    'A README with setup instructions, features and sample output'
  ]
};

function ensureAcademySeeded() {
  if (db.prepare("SELECT 1 FROM courses WHERE code = 'PY101'").get()) return false;
  const author = db.prepare("SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1").get()?.id || null;

  db.transaction(() => {
    const courseId = db.prepare(`
      INSERT INTO courses (code, title, subtitle, description, level, category, duration_hours, outcomes_json, prerequisites, accent,
                           status, open_enrollment, sequential_modules, project_title, project_brief, project_requirements_json,
                           project_max_marks, project_pass_marks, signatory_name, signatory_title, created_by, updated_by)
      VALUES (@code, @title, @subtitle, @description, @level, @category, @hours, @outcomes, @prereq, 'blue',
              'published', 1, 1, @ptitle, @pbrief, @preqs, 100, 50, 'Principal', 'M.E.S Kalladi College (Autonomous), Mannarkkad', @author, @author)
    `).run({
      code: 'PY101',
      title: 'Introduction to Python – Beginner to Advanced',
      subtitle: 'From your first line of code to professional, tested Python projects',
      description: L(
        'A complete, hands-on Python programme designed for MESKC students of every department. You start with the fundamentals, move through control flow, data collections, functions and object-oriented programming, then learn the professional skills recruiters look for: error handling, files and data formats, testing, Git and project delivery.',
        'Every module combines notes, worked code examples, video lessons, auto-checked practical activities, a quiz and an assignment reviewed by the Academy office. You finish with a final practical project and a final examination, and earn an institutional certificate with online verification.'
      ),
      level: 'Beginner to Advanced',
      category: 'Programming',
      hours: 48,
      outcomes: JSON.stringify([
        'Write correct, readable Python programs using the core language features',
        'Choose the right data structure for a problem and process data with loops and comprehensions',
        'Design programs with functions, classes and inheritance',
        'Handle errors, work with files, CSV and JSON, and use the standard library',
        'Test code with unittest, version it with Git and present it on GitHub',
        'Plan and deliver a complete Python application'
      ]),
      prereq: 'No programming experience needed. Basic computer skills and a laptop or lab computer with Python 3 installed.',
      ptitle: PROJECT.title,
      pbrief: PROJECT.brief,
      preqs: JSON.stringify(PROJECT.requirements),
      author
    }).lastInsertRowid;

    const addModule = db.prepare('INSERT INTO course_modules (course_id, title, summary, objectives_json, sort_order) VALUES (?, ?, ?, ?, ?)');
    const addLesson = db.prepare(`
      INSERT INTO course_lessons (module_id, course_id, title, lesson_type, summary, content, code_example, code_language, video_url, duration_minutes,
                                  activity_check, activity_instructions, activity_starter_code, activity_language, activity_stdin, activity_expected_output, sort_order)
      VALUES (@module_id, @course_id, @title, @type, @summary, @content, @code, @lang, @video, @minutes,
              @check, @instructions, @starter, 'python', @stdin, @expected, @sort)
    `);
    const addQuiz = db.prepare(`
      INSERT INTO course_quizzes (course_id, module_id, title, instructions, pass_pct, max_attempts, time_limit_minutes, shuffle_questions)
      VALUES (?, ?, ?, ?, 60, 3, 15, 1)
    `);
    const addQuestion = db.prepare(`
      INSERT INTO course_quiz_questions (quiz_id, exam_id, question_text, options_json, correct_index, marks, explanation, difficulty, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const addAssignment = db.prepare(`
      INSERT INTO course_assignments (course_id, module_id, title, instructions, submission_type, max_marks, pass_marks, due_days, allow_late, max_submissions, sort_order)
      VALUES (?, ?, ?, ?, ?, 10, 5, ?, 1, 3, ?)
    `);

    MODULES.forEach((m, mi) => {
      const moduleId = addModule.run(courseId, m.title, m.summary, JSON.stringify(m.objectives), mi + 1).lastInsertRowid;
      m.lessons.forEach((l, li) => {
        addLesson.run({
          module_id: moduleId, course_id: courseId, title: l.title, type: l.type, summary: l.summary, content: l.content,
          code: l.code || '', lang: l.codeLanguage || 'python', video: l.video || '', minutes: l.minutes,
          check: l.activity ? l.activity.check : 'none', instructions: l.activity?.instructions || '', starter: l.activity?.starter || '',
          stdin: l.activity?.stdin || '', expected: l.activity?.expected || '', sort: li + 1
        });
      });
      const quizId = addQuiz.run(courseId, moduleId, m.quiz.title,
        'Answer every question. You need 60% to pass, and you have three attempts. The quiz opens once you finish the module\'s lessons.').lastInsertRowid;
      m.quiz.questions.forEach(([text, options, correct, why], qi) => {
        addQuestion.run(quizId, null, text, JSON.stringify(options), correct, 1, why, qi < 3 ? 'Easy' : 'Medium', qi + 1);
      });
      addAssignment.run(courseId, moduleId, m.assignment.title, m.assignment.instructions, m.assignment.type, m.assignment.due_days, 1);
    });

    const examId = db.prepare(`
      INSERT INTO course_final_exams (course_id, title, instructions, pass_pct, max_attempts, time_limit_minutes, questions_per_attempt, shuffle_questions)
      VALUES (?, ?, ?, 70, 2, 45, 20, 1)
    `).run(courseId, 'PY101 final examination',
      'Twenty questions drawn from the whole course, 45 minutes, one attempt at a time. You need 70% to pass and you have two attempts. Your answers are saved as you go; the examination is submitted automatically when time runs out.').lastInsertRowid;
    EXAM_QUESTIONS.forEach(([text, options, correct, why], qi) => {
      addQuestion.run(null, examId, text, JSON.stringify(options), correct, 1, why, qi % 3 === 0 ? 'Easy' : qi % 3 === 1 ? 'Medium' : 'Hard', qi + 1);
    });

    db.prepare(`
      INSERT INTO course_activity_logs (course_id, actor_id, actor_role, action, entity_type, entity_id, summary)
      VALUES (?, NULL, 'system', 'academy_course_seeded', 'course', ?, 'Created the first Skill Academy course: Introduction to Python - Beginner to Advanced')
    `).run(courseId, courseId);
  })();
  return true;
}

if (require.main === module) {
  console.log(ensureAcademySeeded() ? 'Skill Academy course PY101 created.' : 'Course PY101 already exists; nothing changed.');
}

module.exports = { ensureAcademySeeded, MODULES, EXAM_QUESTIONS };
