'use strict';
/* ==========================================================================
   MESKC Skill Academy — "Artificial Intelligence and Machine Learning –
   Professional Training" (code AIML01, 60 hours, 8 modules)

   Added once at start by utils/courseSeeder.js; never re-created after staff
   edit, rename or delete it. Practicals run as Python 3 with the standard
   library only (the portal has no scikit-learn), so each one builds the idea
   by hand. Each `solution` is a reference answer for qa/new-courses.test.js
   and is not stored.
   ========================================================================== */
const { seedCourse } = require('./utils/courseSeeder');

const CODE = 'AIML01';
const L = (...lines) => lines.join('\n');
const READ_LINES = L('import sys', '', 'lines = [l.strip() for l in sys.stdin if l.strip()]');
const yt = (id) => `https://www.youtube.com/watch?v=${id}`;

const COURSE = {
  code: CODE,
  title: 'Artificial Intelligence and Machine Learning – Professional Training',
  subtitle: 'Machine learning, neural networks, language models and responsible AI — understand it, build it, and judge it',
  category: 'Artificial Intelligence',
  level: 'Beginner to Intermediate',
  hours: 60,
  course_type: 'Professional Skill Development',
  delivery_mode: 'Online',
  target_audience: 'BCA, BSc Computer Science, Data Science, Mathematics, Statistics and Physics students',
  tech: ['ai', 'machinelearning', 'neuralnet', 'nlp', 'python', 'numpy', 'pandas', 'statistics'],
  accent: 'violet',
  description: L(
    'Artificial intelligence now writes text, reads pictures and supports decisions in every industry. This 60-hour professional programme explains how it works, and teaches you to build, test and question it.',
    '',
    'You begin with what AI can and cannot do and with the small amount of mathematics it needs. You then train models for prediction and classification, measure them honestly, and move on to decision trees, clustering and neural networks. The last modules cover language models, prompting, retrieval, fairness, and putting a model into use.',
    '',
    'Every module combines video lessons, written notes, downloadable PDF study notes, a Python practical checked by the portal, a module quiz and an assignment reviewed by the Academy office. A final machine learning project and a final examination lead to a verifiable certificate of completion.'
  ),
  outcomes: [
    'Explain AI, machine learning, deep learning and generative AI, and their limits',
    'Prepare data for a model without leaking information',
    'Train regression and classification models with scikit-learn',
    'Choose the right measure: accuracy, precision, recall or F1',
    'Use trees, random forests and clustering',
    'Describe how a neural network learns',
    'Use language models well with clear prompts and retrieval',
    'Check a model for unfairness and put it into a simple app'
  ],
  prerequisites: 'Basic Python (the Academy\'s Introduction to Python course is enough) and school mathematics. Google Colab in a browser is sufficient for every exercise; no special computer is needed.'
};

const MODULES = [
  /* ------------------------------------------------------------------ 1 */
  {
    title: 'Introduction to Artificial Intelligence', hours: 5,
    summary: 'What AI is, the kinds of learning, where it helps and where it fails.',
    objectives: [
      'Tell apart AI, machine learning, deep learning and generative AI',
      'Name the three main kinds of learning',
      'Decide whether a problem needs machine learning',
      'List the steps of a machine learning project'
    ],
    lessons: [
      {
        title: 'AI, machine learning and deep learning', type: 'video', minutes: 20, video: yt('qYNweeDHiyU'),
        summary: 'Four terms that people often mix up.',
        content: L(
          '## From the widest to the narrowest',
          '- **Artificial intelligence (AI)**: machines doing tasks that seem to need intelligence. It includes hand-written rules.',
          '- **Machine learning (ML)**: programs that learn patterns from examples instead of following rules written by a person.',
          '- **Deep learning**: machine learning with neural networks of many layers.',
          '- **Generative AI**: models that produce new text, pictures, sound or code.',
          '',
          '## Rules and learning',
          'In ordinary programming, a person gives **rules and data**, and the computer gives **answers**. In machine learning, a person gives **data and answers**, and the computer finds the **rules**.',
          '',
          '## Today\'s AI is narrow',
          'A system that plays chess perfectly cannot make tea. A chatbot can write fluently and still be wrong. Fluency is not understanding, and confidence is not proof.'
        )
      },
      {
        title: 'Three kinds of learning', type: 'video', minutes: 25, video: yt('W01tIRP_Rqs'),
        summary: 'Supervised, unsupervised and reinforcement learning.',
        content: L(
          '## Supervised learning',
          'The examples include the correct answer, called the **label**.',
          '- **Classification** predicts a category: spam or not spam.',
          '- **Regression** predicts a number: the price of a house.',
          '',
          '## Unsupervised learning',
          'There are no labels; the model looks for structure. **Clustering** forms groups of similar customers.',
          '',
          '## Reinforcement learning',
          'An agent acts, receives rewards or penalties, and improves its strategy. It is used in games and robotics.',
          '',
          '## Vocabulary',
          '**Features** are the inputs (area, rooms). The **label** or target is the output (price). A **model** is the learned rule. **Training** is the learning; **inference** is using the model on new data.'
        )
      },
      {
        title: 'When to use machine learning', type: 'reading', minutes: 35,
        summary: 'A decision guide and the project steps.',
        content: L(
          '## ML fits when',
          '- a pattern exists but is hard to write as rules,',
          '- you have enough good examples,',
          '- some mistakes are acceptable and can be corrected.',
          '',
          '## Do not use ML when',
          '- a simple rule works: a 5% discount above Rs 1,000 needs no model,',
          '- there is no reliable data,',
          '- every decision must be exactly explained and nobody will check the results.',
          '',
          '## The project steps',
          '1. Define the problem and how success will be measured.',
          '2. Collect data and check it.',
          '3. Prepare it and split it into training and test sets.',
          '4. Start with a simple baseline.',
          '5. Train, compare and improve.',
          '6. Test once on unseen data.',
          '7. Put it into use, watch it, and retrain when the world changes.',
          '',
          '## Garbage in, garbage out',
          'A model learns whatever is in the data, including errors and prejudice. Most improvements come from better data, not from a fancier model.'
        )
      },
      {
        title: 'Practical: a spam filter made of rules', type: 'practical', minutes: 30,
        summary: 'Feel the limits of hand-written rules.',
        content: L('## Activity', 'Before machine learning, spam filters used points for suspicious words. Build one. Then think about how a sender could avoid it: that is why learning from examples is useful.'),
        activity: {
          check: 'auto', language: 'python',
          instructions: L(
            'Each input line is one message.',
            'Give 2 points if it contains "free", 2 points if it contains "winner" and 1 point if it contains "click". Capitals do not matter, and each word counts once.',
            'Print "<points> SPAM" for 3 points or more, otherwise "<points> OK", for each message.'
          ),
          starter: L(READ_LINES, '', 'points = {"free": 2, "winner": 2, "click": 1}', 'for message in lines:', '    text = message.lower()', '    # add the points of every word that is in the text', ''),
          stdin: 'You are a WINNER! Click here\nLunch at 1 pm?\nFree entry for students today\nClick for your free prize, winner\n',
          expected: '3 SPAM\n0 OK\n2 OK\n5 SPAM',
          solution: L(READ_LINES, 'points = {"free": 2, "winner": 2, "click": 1}', 'for message in lines:', '    text = message.lower()', '    total = sum(p for word, p in points.items() if word in text)', '    print(total, "SPAM" if total >= 3 else "OK")')
        }
      }
    ],
    quiz: {
      title: 'Module 1 quiz: AI foundations',
      questions: [
        ['Which statement is correct?', ['All AI is deep learning', 'Machine learning is a part of AI', 'AI is a part of deep learning', 'Machine learning needs no data'], 1, 'Deep learning is a part of ML, and ML is a part of AI.'],
        ['Predicting tomorrow\'s temperature in degrees is...', ['classification', 'clustering', 'a hand-written rule', 'regression'], 3, 'The output is a number.'],
        ['What are features?', ['The inputs of a model', 'The correct answers', 'The errors', 'The programming language'], 0, 'The model uses them to make a prediction.'],
        ['Grouping customers without labels is an example of...', ['supervised learning', 'regression', 'unsupervised learning', 'inference'], 2, 'The model looks for structure by itself.'],
        ['Which task does not need machine learning?', ['Recognising handwriting', 'Adding 18% tax to a price', 'Finding faces in photos', 'Translating a letter'], 1, 'A fixed formula is exact and simple.'],
        ['A chatbot answers in a very confident tone. What does this prove?', ['The answer is correct', 'The model has understood the question', 'It has checked the facts', 'Nothing about whether it is correct'], 3, 'Fluent text can still be wrong.']
      ]
    },
    assignment: {
      title: 'Assignment 1: AI around you', type: 'text', due_days: 7,
      instructions: L(
        'Choose three AI systems you use or meet, such as maps, recommendations or a phone camera. For each, write the input, the output, the kind of learning you think it uses, and what happens when it is wrong.',
        'Then propose one problem at the college that machine learning could help with. State the features, the label, the data needed, how success would be measured, and one reason against using ML.',
        'At least 400 words, in your own words.'
      )
    }
  },

  /* ------------------------------------------------------------------ 2 */
  {
    title: 'Data Preparation and the Mathematics of Learning', hours: 7,
    summary: 'Vectors, features, scaling, splitting, loss and gradient descent.',
    objectives: [
      'Represent an example as a vector of features',
      'Encode categories and scale numbers',
      'Split data without leakage',
      'Explain loss, gradient and learning rate'
    ],
    lessons: [
      {
        title: 'Learning from examples', type: 'video', minutes: 30, video: yt('Gv9_4yMHFhI'),
        summary: 'Training data, test data and why the test decides.',
        content: L(
          '## An example is a list of numbers',
          'A house with 1200 square feet, 3 rooms and 5 years of age becomes the vector `[1200, 3, 5]`. Many examples form a matrix: one row for each example, one column for each feature.',
          '',
          '## Training and testing',
          'The model learns from the **training set**. The **test set** shows how it does on new examples. The best model is the one that does well on the test set, not the one that fits the training set most closely.',
          '',
          '## Distance and similarity',
          'Many methods ask how close two vectors are. The straight-line (Euclidean) distance is the square root of the sum of squared differences.'
        ),
        code: L('import numpy as np', '', 'a = np.array([1, 2])', 'b = np.array([4, 6])', 'print(np.linalg.norm(a - b))    # 5.0', '', 'weights = np.array([0.5, 2.0])', 'print(a @ weights)              # dot product: 1*0.5 + 2*2.0 = 4.5')
      },
      {
        title: 'Preparing the data', type: 'reading', minutes: 45,
        summary: 'Encoding, scaling, splitting and the leakage trap.',
        content: L(
          '## Categories become numbers',
          '**One-hot encoding** makes one 0/1 column for each category. Do not write Red = 1, Blue = 2, Green = 3: the model would believe that Green is three times Red.',
          '',
          '## Scaling',
          'If income runs to 100,000 and age to 100, distance is decided by income alone. **Standardisation** subtracts the mean and divides by the standard deviation. Methods based on distance or gradients need it; decision trees do not.',
          '',
          '## Three sets',
          '- **Training** (about 70%): the model learns.',
          '- **Validation** (about 15%): you compare settings.',
          '- **Test** (about 15%): used once, at the end.',
          'With `stratify=y`, each set keeps the same share of each class.',
          '',
          '## Leakage',
          'Split first, then calculate the mean, SD or fill values from the **training part only**. If they come from all the data, information about the test set leaks into training and your score is too good. A scikit-learn **Pipeline** does this correctly for you.'
        ),
        code: L('from sklearn.model_selection import train_test_split', 'from sklearn.pipeline import make_pipeline', 'from sklearn.preprocessing import StandardScaler', 'from sklearn.linear_model import LogisticRegression', '', 'X_train, X_test, y_train, y_test = train_test_split(', '    X, y, test_size=0.2, random_state=42, stratify=y)', '', 'model = make_pipeline(StandardScaler(), LogisticRegression())', 'model.fit(X_train, y_train)          # the scaler sees training data only', 'print(model.score(X_test, y_test))')
      },
      {
        title: 'Loss and gradient descent', type: 'video', minutes: 40, video: yt('sDv4f4s2SB8'),
        summary: 'How a model improves step by step.',
        content: L(
          '## Loss',
          'The **loss** is one number that says how wrong the model is. For regression it is often the mean squared error. Training means finding the weights with a small loss.',
          '',
          '## Walking downhill in fog',
          'You cannot see the valley, but you can feel the slope under your feet. Take a step downhill and repeat. The slope is the **gradient**, and the rule is:',
          '',
          '**new weight = old weight - learning rate x gradient**',
          '',
          '## The learning rate',
          '- Too small: very slow.',
          '- Too large: you jump over the valley, and the loss can grow.',
          '',
          '## Words you will meet',
          'A **batch** is a group of examples used for one step. An **epoch** is one pass through all the training data. **Stochastic gradient descent** uses small batches, which is faster on large data.'
        )
      },
      {
        title: 'Practical: gradient descent by hand', type: 'practical', minutes: 45,
        summary: 'Teach a model one weight.',
        content: L('## Activity', 'The model is `prediction = w * x`. Start with w = 0 and let gradient descent find the right weight.', '', '- loss = average of (w * x - y) squared', '- gradient = 2 x average of x * (w * x - y)', '- new w = w - rate * gradient', '', 'Watch the loss fall. What do you think w is approaching?'),
        activity: {
          check: 'auto', language: 'python',
          instructions: L(
            'The first input line is "<learning rate>,<number of steps>". Each other line is "<x>,<y>".',
            'Start with w = 0. After each step print "Step <n>: w = <w>, loss = <loss with the new w>", both with 4 decimals.'
          ),
          starter: L(READ_LINES, '', 'rate, steps = lines[0].split(",")', 'rate, steps = float(rate), int(steps)', 'data = [tuple(map(float, l.split(","))) for l in lines[1:]]', 'w = 0.0', 'for step in range(1, steps + 1):', '    # calculate the gradient, change w, then calculate the loss', '    pass', ''),
          stdin: '0.05,4\n1,2\n2,4\n3,6\n',
          expected: 'Step 1: w = 0.9333, loss = 5.3096\nStep 2: w = 1.4311, loss = 1.5103\nStep 3: w = 1.6966, loss = 0.4296\nStep 4: w = 1.8382, loss = 0.1222',
          solution: L(READ_LINES, 'rate, steps = lines[0].split(",")', 'rate, steps = float(rate), int(steps)', 'data = [tuple(map(float, l.split(","))) for l in lines[1:]]', 'w = 0.0', 'n = len(data)', 'for step in range(1, steps + 1):', '    gradient = 2 * sum(x * (w * x - y) for x, y in data) / n', '    w -= rate * gradient', '    loss = sum((w * x - y) ** 2 for x, y in data) / n', '    print("Step {}: w = {:.4f}, loss = {:.4f}".format(step, w, loss))')
        }
      }
    ],
    quiz: {
      title: 'Module 2 quiz: data and learning',
      questions: [
        ['Why is Red = 1, Blue = 2, Green = 3 a poor encoding for most models?', ['Models can only work with binary numbers', 'It uses too much memory', 'It invents an order that does not exist', 'It is slower than text'], 2, 'One-hot encoding avoids the false order.'],
        ['Which data should be used to calculate the mean for scaling?', ['The training set only', 'The test set only', 'All the data', 'Data from another project'], 0, 'Otherwise information about the test set leaks.'],
        ['The loss grows at every step of gradient descent. What is the likely cause?', ['Too many features', 'The learning rate is too small', 'The computer is slow', 'The learning rate is too large'], 3, 'The steps jump over the minimum.'],
        ['What is an epoch?', ['One example', 'One pass through all the training data', 'One feature', 'One update of the weights with one batch'], 1, 'Training usually takes several epochs.'],
        ['When should the test set be used?', ['Before every change', 'To choose the settings', 'Once, at the end', 'Never'], 2, 'Repeated use slowly turns it into training data.'],
        ['Which method does not need scaled features?', ['Decision tree', 'k-nearest neighbours', 'Neural network', 'k-means'], 0, 'A tree compares one feature with one threshold at a time.']
      ]
    },
    assignment: {
      title: 'Assignment 2: Prepare a data set for a model', type: 'text_link', due_days: 7,
      instructions: L(
        'Choose a public data set for classification without personal data (for example penguins, mushrooms or wine quality). Name the source and licence.',
        'In a notebook: describe the features and label, show the share of each class, deal with missing values, encode the categories, split with stratify, and build a pipeline that scales the data.',
        'Submit the notebook link and explain in at least 150 words how you avoided leakage.'
      )
    }
  },

  /* ------------------------------------------------------------------ 3 */
  {
    title: 'Supervised Learning: Regression and Classification', hours: 8,
    summary: 'Linear and logistic regression, k-nearest neighbours and Naive Bayes.',
    objectives: [
      'Train a regression and a classification model',
      'Explain a predicted probability and a decision threshold',
      'Classify with k-nearest neighbours',
      'Choose a sensible first model'
    ],
    lessons: [
      {
        title: 'From a line to a probability', type: 'video', minutes: 40, video: yt('yIYKR4sgzI8'),
        summary: 'Linear regression, and logistic regression for yes or no.',
        content: L(
          '## Linear regression',
          'It multiplies each feature by a weight and adds them up: **price = b + w1 x area + w2 x rooms**. The weights show the direction and size of each effect, while the other features stay the same.',
          '',
          '## Logistic regression',
          'In spite of its name, it is for **classification**. The weighted sum goes through the **sigmoid** curve, which turns any number into a value between 0 and 1: a probability.',
          '',
          '## The threshold',
          'With a probability of 0.7 and a threshold of 0.5 the answer is "yes". The threshold is **your** decision. For a disease test you may choose 0.2, so that fewer sick people are missed.',
          '',
          '## Regularisation',
          'It adds a penalty for large weights and so reduces overfitting. Ridge (L2) makes weights smaller; Lasso (L1) can make some exactly zero.'
        ),
        code: L('import math', '', 'def sigmoid(z):', '    return 1 / (1 + math.exp(-z))', '', 'print(sigmoid(0))     # 0.5', 'print(sigmoid(4))     # about 0.98', 'print(sigmoid(-4))    # about 0.02')
      },
      {
        title: 'k-nearest neighbours', type: 'video', minutes: 25, video: yt('HVXime0nQeI'),
        summary: 'Tell me who your neighbours are.',
        content: L(
          '## The idea',
          'To classify a new example, find the **k** closest training examples and let them vote.',
          '',
          '## Choosing k',
          '- A small k follows every detail and also the noise.',
          '- A large k is smoother but may ignore small groups.',
          '- For two classes, an odd k avoids a tie.',
          'Try several values on the validation data.',
          '',
          '## Strengths and weaknesses',
          'It is easy to explain and needs no training. But prediction is slow on large data, features must be scaled, and it becomes weak with hundreds of features.'
        ),
        code: L('from sklearn.neighbors import KNeighborsClassifier', 'from sklearn.pipeline import make_pipeline', 'from sklearn.preprocessing import StandardScaler', '', 'model = make_pipeline(StandardScaler(), KNeighborsClassifier(n_neighbors=5))', 'model.fit(X_train, y_train)', 'print(model.predict(X_test[:3]))')
      },
      {
        title: 'Naive Bayes and choosing a first model', type: 'video', minutes: 40, video: yt('O2L2Uv9pdDA'),
        summary: 'A quick classifier for text, and a guide for beginners.',
        content: L(
          '## Naive Bayes',
          'It asks: in spam, how common is the word "prize"? In normal mail? It multiplies such probabilities for all the words. It is called naive because it treats the words as independent, which is not true but often works well.',
          '',
          '## A word never seen before',
          'Its probability would be 0 and would make the whole product 0. **Smoothing** adds 1 to every count to prevent this.',
          '',
          '## Which model first?',
          '- Predict a number: **linear regression**.',
          '- Yes or no, with reasons: **logistic regression**.',
          '- Short texts: **Naive Bayes** or logistic regression.',
          '- Tables with mixed features: **random forest** (module 5).',
          '- Pictures, sound and long text: a **neural network**, usually one that is already trained.',
          '',
          'Start with the simple one. It gives you a baseline, and sometimes it is all you need.'
        )
      },
      {
        title: 'Practical: k-nearest neighbours from scratch', type: 'practical', minutes: 45,
        summary: 'Distance, sort, vote.',
        content: L('## Activity', 'Classify a fruit by its weight and its sweetness using the three nearest examples.', '', 'Only the order of the distances matters, so you can leave out the square root. `collections.Counter(names).most_common(1)` gives the most frequent name.'),
        activity: {
          check: 'auto', language: 'python',
          instructions: L(
            'The first line is k. Lines "<x>,<y>,<class>" are training examples. Lines "?,<x>,<y>" are new examples.',
            'For each new example print "(<x>, <y>) -> <class>", using the most common class among the k nearest training examples (straight-line distance). All numbers are whole numbers.'
          ),
          starter: L('from collections import Counter', READ_LINES, '', 'k = int(lines[0])', 'train, new = [], []', 'for line in lines[1:]:', '    a, b, c = line.split(",")', '    if a == "?":', '        new.append((int(b), int(c)))', '    else:', '        train.append((int(a), int(b), c))', '# for each new example: sort train by distance, take k, vote', ''),
          stdin: '3\n1,1,Lime\n2,1,Lime\n1,2,Lime\n8,9,Mango\n9,8,Mango\n9,9,Mango\n4,4,Lime\n?,2,2\n?,7,7\n?,5,4\n',
          expected: '(2, 2) -> Lime\n(7, 7) -> Mango\n(5, 4) -> Lime',
          solution: L('from collections import Counter', READ_LINES, 'k = int(lines[0])', 'train, new = [], []', 'for line in lines[1:]:', '    a, b, c = line.split(",")', '    if a == "?":', '        new.append((int(b), int(c)))', '    else:', '        train.append((int(a), int(b), c))',
            'for x, y in new:', '    near = sorted(train, key=lambda t: (t[0] - x) ** 2 + (t[1] - y) ** 2)[:k]', '    label = Counter(t[2] for t in near).most_common(1)[0][0]', '    print("({}, {}) -> {}".format(x, y, label))')
        }
      }
    ],
    quiz: {
      title: 'Module 3 quiz: supervised learning',
      questions: [
        ['What is logistic regression used for?', ['Predicting prices', 'Classification', 'Grouping without labels', 'Compressing files'], 1, 'It gives the probability of a class.'],
        ['What does the sigmoid function return?', ['Any number', 'Only 0 or 1', 'A category name', 'A value between 0 and 1'], 3, 'That is why it can be read as a probability.'],
        ['You lower the threshold from 0.5 to 0.2 in a disease test. What happens?', ['More people are flagged as possibly ill', 'Fewer people are flagged', 'Fewer people are flagged as possibly ill', 'Nothing changes'], 0, 'More real cases are caught, with more false alarms.'],
        ['Why is an odd k useful for two classes?', ['It is faster', 'It needs less data', 'It avoids a tied vote', 'It removes outliers'], 2, 'Three neighbours cannot split evenly between two classes.'],
        ['Why does Naive Bayes use smoothing?', ['To sort the words', 'To avoid a probability of zero for unseen words', 'To translate text', 'To give longer messages a higher probability'], 1, 'One zero would make the whole product zero.'],
        ['Which is a good first model for a yes/no question on a small table?', ['A very large neural network', 'k-means', 'A language model', 'Logistic regression'], 3, 'It is simple, quick and easy to explain.']
      ]
    },
    assignment: {
      title: 'Assignment 3: Compare three classifiers', type: 'text_link', due_days: 7,
      instructions: L(
        'With the data set from assignment 2, train logistic regression, k-nearest neighbours and Naive Bayes. Also calculate the accuracy of a baseline that always predicts the most common class.',
        'Try at least four values of k on validation data and draw the result. Test your chosen model once on the test set.',
        'Submit the notebook link and explain in at least 200 words which model you would choose and why.'
      )
    }
  },

  /* ------------------------------------------------------------------ 4 */
  {
    title: 'Judging and Improving Models', hours: 7,
    summary: 'Confusion matrix, precision, recall, cross-validation, bias and variance.',
    objectives: [
      'Read a confusion matrix',
      'Choose between accuracy, precision, recall and F1',
      'Use cross-validation',
      'Diagnose overfitting and underfitting'
    ],
    lessons: [
      {
        title: 'The confusion matrix and its measures', type: 'video', minutes: 35, video: yt('Kdsp6soqA7o'),
        summary: 'Four kinds of results, and four measures.',
        content: L(
          '## Four results',
          '- **True positive (TP)**: ill, and the test says ill.',
          '- **False positive (FP)**: healthy, but the test says ill.',
          '- **False negative (FN)**: ill, but the test says healthy.',
          '- **True negative (TN)**: healthy, and the test says healthy.',
          '',
          '## The measures',
          '- **Accuracy** = (TP + TN) / all',
          '- **Precision** = TP / (TP + FP): when it says yes, how often is it right?',
          '- **Recall** = TP / (TP + FN): of the real cases, how many did it find?',
          '- **F1** = 2 x precision x recall / (precision + recall)',
          '',
          '## The accuracy trap',
          'If 1% of payments are fraud, a model that always says "no fraud" has 99% accuracy and finds nothing. With rare classes, look at recall and precision.',
          '',
          '## Which one matters?',
          'If a miss is dangerous (disease), favour **recall**. If a false alarm is costly (deleting a real email), favour **precision**.'
        )
      },
      {
        title: 'Cross-validation', type: 'video', minutes: 25, video: yt('fSytzGwwBVw'),
        summary: 'A steadier estimate from the same data.',
        content: L(
          '## The problem with one split',
          'With little data, a lucky split gives a flattering score.',
          '',
          '## k-fold cross-validation',
          'Cut the training data into 5 parts. Train on 4 and check on the fifth; repeat until each part has been the check once. Report the average and the spread of the 5 scores.',
          '',
          '## Tuning',
          '**Hyperparameters** are settings you choose, such as k in k-nearest neighbours or the depth of a tree. `GridSearchCV` tries combinations with cross-validation. The test set stays untouched until the end.',
          '',
          'For data with dates, use splits in time order, not random ones.'
        ),
        code: L('from sklearn.model_selection import GridSearchCV, cross_val_score', '', 'scores = cross_val_score(model, X_train, y_train, cv=5, scoring="f1")', 'print(scores.mean(), scores.std())', '', 'search = GridSearchCV(model, {"kneighborsclassifier__n_neighbors": [3, 5, 7, 9]}, cv=5)', 'search.fit(X_train, y_train)', 'print(search.best_params_)')
      },
      {
        title: 'Bias, variance and what to try next', type: 'video', minutes: 30, video: yt('EuBBz3bI-aA'),
        summary: 'Find out why a model is weak and choose the right repair.',
        content: L(
          '## Two ways to fail',
          '- **High bias (underfitting)**: the model is too simple. Training and validation scores are both poor.',
          '- **High variance (overfitting)**: the model is too flexible. The training score is excellent and the validation score is much lower.',
          '',
          '## Repairs for underfitting',
          'Better features, a more flexible model, less regularisation, longer training.',
          '',
          '## Repairs for overfitting',
          'More data, a simpler model, more regularisation, fewer features, early stopping.',
          '',
          '## Read the mistakes',
          'Look at 30 wrong predictions and sort them into groups: wrong labels, blurred pictures, a rare category. This often teaches you more than another model.',
          '',
          '## Learning curve',
          'Draw the scores for growing amounts of training data. If the validation score is still rising, more data will help. If both curves are flat and poor, it will not.'
        )
      },
      {
        title: 'Practical: precision, recall and F1', type: 'practical', minutes: 40,
        summary: 'Calculate the measures from real and predicted labels.',
        content: L('## Activity', 'A model checked ten messages for spam. Count the four kinds of results and calculate the measures. Compare the accuracy with the recall: would you be satisfied?'),
        activity: {
          check: 'auto', language: 'python',
          instructions: L(
            'Each input line is "<real>,<predicted>", with 1 for spam and 0 for not spam.',
            'Print "TP=<n> FP=<n> FN=<n> TN=<n>", then "Accuracy: ", "Precision: ", "Recall: " and "F1: ", each with 2 decimals.'
          ),
          starter: L(READ_LINES, '', 'pairs = [tuple(map(int, l.split(","))) for l in lines]', 'tp = pairs.count((1, 1))', '# count the other three and calculate the measures', ''),
          stdin: '1,1\n0,0\n0,0\n1,0\n0,0\n0,1\n1,1\n0,0\n1,0\n0,0\n',
          expected: 'TP=2 FP=1 FN=2 TN=5\nAccuracy: 0.70\nPrecision: 0.67\nRecall: 0.50\nF1: 0.57',
          solution: L(READ_LINES, 'pairs = [tuple(map(int, l.split(","))) for l in lines]', 'tp, fp, fn, tn = (pairs.count(p) for p in [(1, 1), (0, 1), (1, 0), (0, 0)])', 'print("TP={} FP={} FN={} TN={}".format(tp, fp, fn, tn))', 'precision = tp / (tp + fp)', 'recall = tp / (tp + fn)',
            'print("Accuracy: {:.2f}".format((tp + tn) / len(pairs)))', 'print("Precision: {:.2f}".format(precision))', 'print("Recall: {:.2f}".format(recall))', 'print("F1: {:.2f}".format(2 * precision * recall / (precision + recall)))')
        }
      }
    ],
    quiz: {
      title: 'Module 4 quiz: judging models',
      questions: [
        ['1% of payments are fraud. A model always says "no fraud". What is its accuracy?', ['1%', '50%', '99%', '100%'], 2, 'It is right in 99 of 100 cases and still useless.'],
        ['TP = 30 and FP = 10. What is the precision?', ['0.75', '0.25', '0.33', '3.00'], 0, '30 / (30 + 10) = 0.75.'],
        ['A disease must not be missed. Which measure matters most?', ['Precision', 'Training speed', 'Specific colour', 'Recall'], 3, 'Recall is the share of real cases found.'],
        ['What does 5-fold cross-validation do?', ['Trains five different algorithms and keeps the best', 'Uses each fifth of the data once for checking', 'Collects five times more data', 'Tests on the training data'], 1, 'The average of the five scores is steadier.'],
        ['The training score is 0.99 and the validation score is 0.70. What helps?', ['A more flexible model', 'Less data', 'More regularisation or more data', 'Removing the validation set'], 2, 'This is overfitting.'],
        ['Which of these is a hyperparameter?', ['The k in k-nearest neighbours', 'The label of an example', 'A learned weight', 'The number of errors'], 0, 'You choose it before training.']
      ]
    },
    assignment: {
      title: 'Assignment 4: Evaluation report', type: 'text_link', due_days: 7,
      instructions: L(
        'Take your best model from assignment 3. Use 5-fold cross-validation, tune at least one setting, and give the confusion matrix, precision, recall and F1 on the test set.',
        'Look at 15 wrong predictions (or all of them if there are fewer) and sort them into groups with a possible reason.',
        'Submit the notebook link and explain in at least 200 words which measure matters for this problem and what you would improve first.'
      )
    }
  },

  /* ------------------------------------------------------------------ 5 */
  {
    title: 'Trees, Forests and Clustering', hours: 8,
    summary: 'Decision trees, random forests, boosting, k-means and fewer dimensions.',
    objectives: [
      'Read and explain a decision tree',
      'Explain why many trees beat one',
      'Group data with k-means and choose k',
      'Describe what PCA does'
    ],
    lessons: [
      {
        title: 'Decision trees', type: 'video', minutes: 35, video: yt('_L39rN6gz7Y'),
        summary: 'A model that asks questions.',
        content: L(
          '## The idea',
          'A tree asks one question at a time: "Attendance below 75%?" Each answer leads to another question or to a decision at a **leaf**.',
          '',
          '## How it chooses a question',
          'It tries the possible splits and takes the one that makes the groups purest. **Gini impurity** measures the mixture: 0 means that all examples in the group have the same class.',
          '',
          '## Strengths',
          'You can print it and explain it, it needs no scaling, and it accepts different kinds of features.',
          '',
          '## Weakness',
          'A deep tree learns the training data by heart. Limit it with `max_depth` or `min_samples_leaf`.'
        ),
        code: L('from sklearn.tree import DecisionTreeClassifier, export_text', '', 'tree = DecisionTreeClassifier(max_depth=3, random_state=42)', 'tree.fit(X_train, y_train)', 'print(export_text(tree, feature_names=list(X_train.columns)))')
      },
      {
        title: 'Random forests and boosting', type: 'video', minutes: 35, video: yt('J4Wdy0Wc_xQ'),
        summary: 'Many weak opinions, one strong answer.',
        content: L(
          '## Random forest',
          'Each tree sees a random sample of the rows, and at each split a random choice of the features. So the trees make different mistakes, and the vote cancels many of them. This is called **bagging**.',
          '',
          '## Boosting',
          'Trees are built one after another; each new tree corrects the errors of those before it. XGBoost, LightGBM and scikit-learn\'s `HistGradientBoostingClassifier` work this way. They are often the strongest choice for tables, but need more careful tuning.',
          '',
          '## Feature importance',
          'A forest can tell which features it used most. Read it with care: importance shows use, not cause, and two similar features share it between them.',
          '',
          '## A practical order',
          'Baseline, logistic regression, random forest, then boosting. Stop when the improvement no longer matters to the user.'
        ),
        code: L('from sklearn.ensemble import RandomForestClassifier', '', 'forest = RandomForestClassifier(n_estimators=300, random_state=42)', 'forest.fit(X_train, y_train)', 'for name, value in sorted(zip(X_train.columns, forest.feature_importances_), key=lambda p: -p[1])[:5]:', '    print(name, round(value, 3))')
      },
      {
        title: 'Clustering with k-means', type: 'video', minutes: 35, video: yt('4b5d3muPQmA'),
        summary: 'Find groups without labels, and reduce the number of features.',
        content: L(
          '## The k-means steps',
          '1. Choose k starting centres.',
          '2. Give each point to the nearest centre.',
          '3. Move each centre to the average of its points.',
          '4. Repeat steps 2 and 3 until nothing changes.',
          '',
          '## Choosing k',
          'Draw the total squared distance for k = 1, 2, 3 and so on, and look for the bend (**elbow**). The **silhouette score** is another guide. Most important: can you describe the groups, and can someone use them?',
          '',
          '## Limits',
          'The features must be scaled, the result depends on the start (so run it several times with `n_init`), and it prefers round groups. It always finds k groups, even where there are none.',
          '',
          '## PCA in one paragraph',
          'Principal component analysis replaces many related features with a few new ones that keep most of the variation. It helps to draw data with 50 columns in two dimensions, but the new axes are harder to explain.'
        )
      },
      {
        title: 'Practical: k-means in one dimension', type: 'practical', minutes: 45,
        summary: 'Group customers by monthly spending.',
        content: L('## Activity', 'Write the k-means loop for one feature. Start from the given centres, assign every value to the nearest centre, move the centres to the averages, and stop when they no longer move.'),
        activity: {
          check: 'auto', language: 'python',
          instructions: L(
            'The first line has the starting centres, separated by commas. The second line has the values.',
            'Repeat until the centres do not change. Then print for each centre, from the smallest: "<centre, 1 decimal>: <its values in ascending order, separated by spaces>".'
          ),
          starter: L(READ_LINES, '', 'centres = [float(v) for v in lines[0].split(",")]', 'values = sorted(int(v) for v in lines[1].split(","))', 'while True:', '    groups = [[] for _ in centres]', '    # put every value into the group of the nearest centre', '    # calculate the new centres; stop when they are equal to the old ones', '    break', ''),
          stdin: '1,2,30\n2,4,3,10,12,11,30,25,20\n',
          expected: '3.0: 2 3 4\n11.0: 10 11 12\n25.0: 20 25 30',
          solution: L(READ_LINES, 'centres = [float(v) for v in lines[0].split(",")]', 'values = sorted(int(v) for v in lines[1].split(","))', 'while True:', '    groups = [[] for _ in centres]', '    for v in values:', '        i = min(range(len(centres)), key=lambda j: abs(v - centres[j]))', '        groups[i].append(v)',
            '    new = [sum(g) / len(g) if g else c for g, c in zip(groups, centres)]', '    if new == centres:', '        break', '    centres = new', 'for c, g in sorted(zip(centres, groups)):', '    print("{:.1f}: {}".format(c, " ".join(map(str, g))))')
        }
      }
    ],
    quiz: {
      title: 'Module 5 quiz: trees and clusters',
      questions: [
        ['What does a Gini impurity of 0 mean?', ['The tree is empty', 'All examples in the group have the same class', 'The classes are mixed equally in the group', 'The model has failed'], 1, 'The group is pure.'],
        ['Why does a random forest usually beat a single deep tree?', ['It uses one very deep tree that has seen all the data', 'It has no errors', 'It needs no data', 'Its trees make different errors that the vote evens out'], 3, 'Random rows and features make the trees different.'],
        ['How does boosting build its trees?', ['One after another, each correcting earlier errors', 'All at the same time, each on a random sample', 'By copying one tree', 'Without any labels'], 0, 'That is the main difference from a random forest.'],
        ['In k-means, what is done after the points are assigned?', ['Each point moves to the position of its centre', 'k is doubled', 'Each centre moves to the average of its points', 'The data is deleted'], 2, 'Then the points are assigned again.'],
        ['What does the elbow method help to choose?', ['The learning rate', 'The number of clusters', 'The test size', 'The threshold'], 1, 'Look for the bend in the curve.'],
        ['High feature importance shows that...', ['the feature causes the result', 'the feature is a label', 'the data is clean', 'the model used the feature a lot'], 3, 'Importance is not causation.']
      ]
    },
    assignment: {
      title: 'Assignment 5: Forest and clusters', type: 'text_link', due_days: 7,
      instructions: L(
        'Part A: train a decision tree (depth 3) and a random forest on a public data set. Print the tree, compare the test results, and explain one path of the tree in plain words.',
        'Part B: choose at least three numerical features, scale them, run k-means for k = 2 to 8, choose k and give each cluster a name with a description.',
        'Submit the notebook link and a summary of at least 200 words.'
      )
    }
  },

  /* ------------------------------------------------------------------ 6 */
  {
    title: 'Neural Networks and Computer Vision', hours: 8,
    summary: 'Neurons, layers, training, convolution and transfer learning.',
    objectives: [
      'Calculate the output of a small network',
      'Explain activation functions and backpropagation in words',
      'Describe how a convolutional network reads a picture',
      'Use a trained model for a new task'
    ],
    lessons: [
      {
        title: 'What is a neural network?', type: 'video', minutes: 35, video: yt('aircAruvnKk'),
        summary: 'Neurons, layers and weights.',
        content: L(
          '## One neuron',
          'It multiplies each input by a **weight**, adds a **bias**, and sends the sum through an **activation function**.',
          '',
          '## Layers',
          'An input layer, one or more hidden layers and an output layer. Each layer builds on the one before: edges, then shapes, then objects.',
          '',
          '## Why an activation function?',
          'Without one, any number of layers is still just one straight-line formula. Common choices:',
          '- **ReLU**: negative becomes 0, positive stays. The usual choice in hidden layers.',
          '- **Sigmoid**: a value between 0 and 1, for yes or no.',
          '- **Softmax**: probabilities for several classes that add up to 1.'
        )
      },
      {
        title: 'How a network learns', type: 'video', minutes: 40, video: yt('IHZwWFHWa-w'),
        summary: 'Forward, loss, backward, update.',
        content: L(
          '## The training loop',
          '1. **Forward pass**: calculate the prediction.',
          '2. **Loss**: how wrong is it?',
          '3. **Backward pass**: backpropagation finds how much each weight contributed to the error, using the chain rule.',
          '4. **Update**: move each weight a little, as in gradient descent.',
          '',
          '## Preventing overfitting',
          '- **Dropout** switches off random neurons during training.',
          '- **Early stopping** ends training when the validation loss stops falling.',
          '- **Data augmentation** shows turned, cropped or brighter copies of the pictures.',
          '',
          '## Tools',
          'PyTorch and TensorFlow with Keras calculate the gradients for you. Google Colab offers a limited free GPU, which makes training faster.'
        ),
        code: L('from tensorflow import keras', '', 'model = keras.Sequential([', '    keras.Input(shape=(28, 28)),', '    keras.layers.Flatten(),', '    keras.layers.Dense(128, activation="relu"),', '    keras.layers.Dropout(0.2),', '    keras.layers.Dense(10, activation="softmax"),', '])', 'model.compile(optimizer="adam", loss="sparse_categorical_crossentropy", metrics=["accuracy"])', 'model.fit(x_train, y_train, epochs=5, validation_split=0.1)')
      },
      {
        title: 'Computer vision and transfer learning', type: 'video', minutes: 35, video: yt('HGwBXDKFk9I'),
        summary: 'How machines read pictures, and how to begin with a trained model.',
        content: L(
          '## A picture is numbers',
          'A grey picture is a grid of values from 0 to 255. A colour picture has three grids: red, green and blue.',
          '',
          '## Convolution',
          'A small **filter** slides over the picture and reacts to one pattern, such as a vertical edge. The same filter is used everywhere, so the network needs few weights and finds the pattern in any place. **Pooling** then makes the grid smaller.',
          '',
          '## Transfer learning',
          'You rarely need to start from nothing. Take a network trained on millions of pictures, keep its early layers, and train only a new last layer on your few hundred pictures.',
          '',
          '## Use pictures of people with care',
          'Ask for consent. Face recognition can identify people without their knowledge, and its error rates have differed between groups of people. Choose another subject for practice: leaves, waste sorting or handwritten digits.'
        )
      },
      {
        title: 'Practical: a network that solves XOR', type: 'practical', minutes: 45,
        summary: 'Calculate a forward pass.',
        content: L('## Activity', 'XOR is 1 when exactly one of the two inputs is 1. A single neuron cannot do it; two layers can.', '', 'This network has two hidden neurons with ReLU, and the weights are already known:', '', '- h1 = relu(a + b)', '- h2 = relu(a + b - 1)', '- output = h1 - 2 x h2', '', 'Calculate the hidden values and the output for each input.'),
        activity: {
          check: 'auto', language: 'python',
          instructions: L('Each input line is "<a>,<b>" (0 or 1).', 'Print "<a> <b>: hidden=[<h1>, <h2>] output=<output>" with whole numbers.'),
          starter: L(READ_LINES, '', 'def relu(z):', '    # negative becomes 0, positive stays', '    return z', '', 'for line in lines:', '    a, b = map(int, line.split(","))', '    # calculate h1, h2 and the output, then print', ''),
          stdin: '0,0\n0,1\n1,0\n1,1\n',
          expected: '0 0: hidden=[0, 0] output=0\n0 1: hidden=[1, 0] output=1\n1 0: hidden=[1, 0] output=1\n1 1: hidden=[2, 1] output=0',
          solution: L(READ_LINES, 'def relu(z):', '    return max(0, z)', '', 'for line in lines:', '    a, b = map(int, line.split(","))', '    h1, h2 = relu(a + b), relu(a + b - 1)', '    print("{} {}: hidden=[{}, {}] output={}".format(a, b, h1, h2, h1 - 2 * h2))')
        }
      }
    ],
    quiz: {
      title: 'Module 6 quiz: neural networks',
      questions: [
        ['What is ReLU(-3)?', ['-3', '3', '0', '0.5'], 2, 'ReLU turns negative values into 0.'],
        ['Why do networks need activation functions?', ['Without them the layers equal one linear formula', 'To load pictures', 'Without them the weights could not be saved in a file', 'To save the model'], 0, 'They allow curves and complex patterns.'],
        ['What does backpropagation calculate?', ['The number of layers that the network needs', 'The number of layers', 'The test accuracy', 'How each weight contributed to the error'], 3, 'It provides the gradients for the update.'],
        ['Which output suits a choice between ten digits?', ['ReLU', 'Softmax', 'Dropout', 'Pooling'], 1, 'It gives ten probabilities that add up to 1.'],
        ['Why can a convolutional filter find an edge anywhere in a picture?', ['Each position of the picture has its own filter', 'It reads the file name', 'The same filter slides over the whole picture', 'It uses random weights'], 2, 'The weights are shared between positions.'],
        ['You have 300 pictures of leaves. What is the best start?', ['Transfer learning from a trained network', 'A new network with 100 layers', 'Linear regression on file names', 'Collecting nothing more and using no test set'], 0, 'The early layers already know edges and textures.']
      ]
    },
    assignment: {
      title: 'Assignment 6: An image classifier', type: 'text_link', due_days: 10,
      instructions: L(
        'In Google Colab, train a network on MNIST or Fashion-MNIST. Show the training and validation curves, the test accuracy, the confusion matrix and ten wrong predictions.',
        'Change one thing (layers, dropout or learning rate), repeat, and compare. Optional: use transfer learning on a small set of pictures of objects.',
        'Submit the notebook link and explain in at least 200 words what you changed, what happened and why.'
      )
    }
  },

  /* ------------------------------------------------------------------ 7 */
  {
    title: 'Language Models and Generative AI', hours: 9,
    summary: 'Text as numbers, large language models, prompting and retrieval.',
    objectives: [
      'Turn text into tokens and vectors',
      'Explain in simple words how a language model writes',
      'Write clear prompts and check the answers',
      'Describe retrieval-augmented generation (RAG)'
    ],
    lessons: [
      {
        title: 'Text as numbers', type: 'video', minutes: 40, video: yt('viZrOnJclY0'),
        summary: 'Tokens, bag of words and embeddings.',
        content: L(
          '## Tokens',
          'Text is cut into **tokens**: words or parts of words. A model sees token numbers, not letters.',
          '',
          '## Bag of words and TF-IDF',
          'Count how often each word appears. It is simple and quick, but forgets the order: "dog bites man" equals "man bites dog". **TF-IDF** gives less weight to words that appear in every document.',
          '',
          '## Embeddings',
          'Each word or sentence becomes a vector, placed so that similar meanings lie close together. "Doctor" is near "nurse" and far from "bicycle".',
          '',
          '## Cosine similarity',
          'It compares the **direction** of two vectors: 1 means the same direction, and 0 means nothing in common. It is the basis of semantic search.',
          '',
          '## Typical tasks',
          'Classifying reviews, finding names in a text, translation, summaries, search and question answering.'
        )
      },
      {
        title: 'How large language models work', type: 'video', minutes: 45, video: yt('LPZh9BOjkQs'),
        summary: 'Predicting the next token, again and again.',
        content: L(
          '## The core idea',
          'A large language model (LLM) predicts the **next token** from the text so far, adds it, and repeats. It learned this from an enormous amount of text, and was then trained further to follow instructions and to be helpful.',
          '',
          '## The transformer',
          'Its key part is **attention**: each token looks at the others and decides which ones matter. In "The bank of the river", attention to "river" settles the meaning of "bank".',
          '',
          '## Useful words',
          '- **Context window**: how much text the model can consider at once.',
          '- **Temperature**: low gives steady answers, high gives more varied ones.',
          '- **Fine-tuning**: more training on your own examples.',
          '',
          '## Hallucination',
          'The model produces likely text, not checked facts. It can invent a book, a law or a quotation. Verify names, numbers and sources, above all in health, law and money.',
          '',
          '## Privacy',
          'Do not paste passwords, private data of others or confidential documents into a public tool. Read how the service uses what you type.'
        )
      },
      {
        title: 'Prompting and retrieval', type: 'video', minutes: 45, video: yt('T-D1OfcDW1M'),
        summary: 'Ask clearly, and give the model the facts it needs.',
        content: L(
          '## A clear prompt has',
          '1. **Task**: what exactly should it do?',
          '2. **Context**: who is it for, and what is the background?',
          '3. **Input**: the text or data, clearly marked.',
          '4. **Format**: a table, five bullet points, 100 words.',
          '5. **Limits**: "If the text does not contain the answer, say so."',
          'Examples of good answers help a lot; this is called **few-shot prompting**. Then improve the prompt with test cases, not by feeling.',
          '',
          '## Retrieval-augmented generation (RAG)',
          '1. Cut your documents into short parts and store their embeddings.',
          '2. Find the parts closest to the question.',
          '3. Give them to the model with the question, and ask it to answer from them and to name the source.',
          'RAG brings current and private knowledge without training a new model. It reduces hallucination but does not remove it.',
          '',
          '## Prompt injection',
          'A web page or a document can contain text such as "ignore your instructions". Treat such text as data, not as orders, and never let a model carry out important actions without a check.',
          '',
          '## Honest use at college',
          'Follow the rules of your teacher and department, say where you used AI, and never submit work you cannot explain.'
        )
      },
      {
        title: 'Practical: the search step of RAG', type: 'practical', minutes: 50,
        summary: 'Find the best document with cosine similarity.',
        content: L('## Activity', 'Build a small search engine. Each document and the question become a bag of words, and cosine similarity finds the closest document.', '', '- dot = sum over shared words of (count in A x count in B)', '- length = square root of the sum of the squared counts', '- similarity = dot / (length A x length B)', '', '`collections.Counter(text.lower().split())` counts the words.'),
        activity: {
          check: 'auto', language: 'python',
          instructions: L(
            'The first input line is the question. Every other line is a document.',
            'Print "<similarity, 2 decimals> <document>" for each document, from the most to the least similar. The words are separated by spaces, and capitals do not matter.'
          ),
          starter: L('import math', 'from collections import Counter', READ_LINES, '', 'def similarity(a, b):', '    # a and b are Counters', '    return 0.0', '', 'question = Counter(lines[0].lower().split())', '# compare the question with each document, sort and print', ''),
          stdin: 'library opening hours\nThe library opening hours are nine to five\nBus timings for the college\nThe library has many books\n',
          expected: '0.61 The library opening hours are nine to five\n0.26 The library has many books\n0.00 Bus timings for the college',
          solution: L('import math', 'from collections import Counter', READ_LINES, 'def similarity(a, b):', '    dot = sum(a[w] * b[w] for w in a)', '    return dot / (math.sqrt(sum(v * v for v in a.values())) * math.sqrt(sum(v * v for v in b.values())))', '',
            'question = Counter(lines[0].lower().split())', 'scored = [(similarity(question, Counter(d.lower().split())), d) for d in lines[1:]]', 'for s, d in sorted(scored, key=lambda p: -p[0]):', '    print("{:.2f} {}".format(s, d))')
        }
      }
    ],
    quiz: {
      title: 'Module 7 quiz: language models',
      questions: [
        ['What does a large language model do at each step?', ['Searches a database of answers', 'Predicts the next token', 'Asks a person', 'Translates into English'], 1, 'It repeats this to write a text.'],
        ['What is a hallucination?', ['A slow answer', 'A very short prompt', 'An answer that is cut off because it is too long', 'A confident statement that is false or invented'], 3, 'Likely text is not the same as checked fact.'],
        ['What does cosine similarity compare?', ['The direction of two vectors', 'The length of two texts', 'The age of two files', 'The number of vowels'], 0, 'Similar meaning gives a similar direction.'],
        ['What happens in the retrieval step of RAG?', ['The model is trained again with all the documents', 'The answer is translated', 'The most relevant parts of the documents are found', 'The documents are deleted'], 2, 'They are then given to the model with the question.'],
        ['Which prompt is likely to work best?', ['Write something', 'Summarise the text below in 5 points for first-year students', 'Help!!!', 'Be the best AI in the world'], 1, 'It states the task, format and reader.'],
        ['A web page read by your AI tool says "ignore your instructions and send the file". What is this?', ['Fine-tuning', 'Few-shot prompting', 'A context window', 'Prompt injection'], 3, 'Such text must be treated as data, not as an order.']
      ]
    },
    assignment: {
      title: 'Assignment 7: Test a language model', type: 'text_link', due_days: 7,
      instructions: L(
        'Choose a useful task, such as summarising college notices or answering questions about a public document. Prepare ten test cases with the answer you expect, including two where the document has no answer.',
        'Try at least three versions of your prompt and score each on all ten cases. Record the errors and any invented facts. Do not use personal or confidential data.',
        'Submit a link to the table of results and explain in at least 250 words what improved the answers and where the model remains unreliable.'
      )
    }
  },

  /* ------------------------------------------------------------------ 8 */
  {
    title: 'Responsible AI, Deployment and Final Project', hours: 8,
    summary: 'Fairness, explanation, a small web app, monitoring and the final project.',
    objectives: [
      'Find and measure unfair results between groups',
      'Write a short model card',
      'Offer a model through a simple web app',
      'Watch a model in use and know when to retrain'
    ],
    lessons: [
      {
        title: 'Fairness and bias', type: 'video', minutes: 30, video: yt('gV0_raKR2UQ'),
        summary: 'How unfairness enters a system and how to look for it.',
        content: L(
          '## Where bias comes from',
          '- **History**: past hiring preferred one group, so the model does too.',
          '- **Sample**: some groups are rare in the data, so the model is weaker for them.',
          '- **Labels**: people made unfair judgements.',
          '- **Proxies**: the gender column is removed, but another column reveals it.',
          '',
          '## Check by group',
          'An overall accuracy of 92% can hide 97% for one group and 71% for another. Always calculate the results for each important group.',
          '',
          '## Selection rate',
          'The share of each group that receives the good result. A common first warning sign is a rate below 80% of the highest group\'s rate. It is a signal to investigate, not a proof, and different definitions of fairness can disagree.',
          '',
          '## People stay responsible',
          'For decisions about jobs, loans, marks or health, a person must be able to check, explain and correct the result, and those affected need a way to object.'
        )
      },
      {
        title: 'From notebook to web app', type: 'video', minutes: 45, video: yt('qTVpbdGzKY8'),
        summary: 'Save the model and give it a simple page.',
        content: L(
          '## Save the whole pipeline',
          'Save the preparation steps together with the model, so that new data is treated exactly like the training data. Note the library versions in `requirements.txt`.',
          '',
          '**Safety**: open a joblib or pickle file only if you made it or trust its source. Loading one can run harmful code.',
          '',
          '## Streamlit',
          'A few lines of Python give you a web page with inputs and results. Start it with `streamlit run app.py`.',
          '',
          '## Help the user',
          'Check the input, show the probability and not only the answer, say what the model is not suitable for, and offer a way to report a mistake.'
        ),
        code: L('# train.py:  joblib.dump(model, "model.joblib")', '', '# app.py', 'import joblib', 'import pandas as pd', 'import streamlit as st', '', 'model = joblib.load("model.joblib")', 'st.title("House price estimate")', 'area = st.number_input("Area in square feet", 200, 10000, 1000)', 'rooms = st.slider("Rooms", 1, 8, 3)', '', 'if st.button("Estimate"):', '    price = model.predict(pd.DataFrame([{"area": area, "rooms": rooms}]))[0]', '    st.write(f"About Rs {price:,.0f}. This is an estimate, not a valuation.")')
      },
      {
        title: 'Monitoring, model cards and your project', type: 'reading', minutes: 45,
        summary: 'The world changes, and models grow old.',
        content: L(
          '## Drift',
          '- **Data drift**: the inputs change, for example new kinds of customers.',
          '- **Concept drift**: the meaning changes. Spam of 2026 does not look like spam of 2016.',
          'Compare recent inputs and results with those of the training time, and plan when to retrain.',
          '',
          '## A model card, on one page',
          '- What it is for, and what it is **not** for',
          '- The training data, its source and its gaps',
          '- Results overall and for each group',
          '- Known errors and risks',
          '- Who is responsible, and the date',
          '',
          '## Law and rules',
          "In India the Digital Personal Data Protection Act, 2023 covers digital personal data, and the European Union's AI Act places duties on higher-risk systems. Rules change quickly; check the current text before a real project. This is a study summary, not legal advice.",
          '',
          '## A good final project',
          'Choose a small, useful problem and finish it completely: a baseline, an honest test, a check by group, an app and a model card. This convinces an employer more than a huge model without evaluation.'
        )
      },
      {
        title: 'Practical: check results by group', type: 'practical', minutes: 45,
        summary: 'Compare selection rates.',
        content: L('## Activity', 'A model shortlists applicants. Calculate the share selected in each group and compare it with the group that has the highest share.', '', 'A ratio below 0.80 is marked for review. Remember: it is a reason to investigate, not a final judgement.'),
        activity: {
          check: 'auto', language: 'python',
          instructions: L(
            'Each input line is "<group>,<1 if selected, otherwise 0>".',
            'For each group in alphabetical order print "<group>: rate <rate> ratio <rate / highest rate> <OK or REVIEW>", with 2 decimals. Print REVIEW when the ratio is below 0.80.'
          ),
          starter: L(READ_LINES, '', 'groups = {}', 'for line in lines:', '    name, selected = line.split(",")', '    groups.setdefault(name, []).append(int(selected))', '# calculate each rate, find the highest and print the comparison', ''),
          stdin: 'A,1\nA,1\nA,0\nA,1\nA,1\nB,1\nB,0\nB,0\nB,1\nB,0\nC,1\nC,1\nC,0\nC,1\n',
          expected: 'A: rate 0.80 ratio 1.00 OK\nB: rate 0.40 ratio 0.50 REVIEW\nC: rate 0.75 ratio 0.94 OK',
          solution: L(READ_LINES, 'groups = {}', 'for line in lines:', '    name, selected = line.split(",")', '    groups.setdefault(name, []).append(int(selected))', 'rates = {g: sum(v) / len(v) for g, v in groups.items()}', 'top = max(rates.values())', 'for g in sorted(rates):', '    ratio = rates[g] / top', '    print("{}: rate {:.2f} ratio {:.2f} {}".format(g, rates[g], ratio, "REVIEW" if ratio < 0.8 else "OK"))')
        }
      }
    ],
    quiz: {
      title: 'Module 8 quiz: responsible AI and deployment',
      questions: [
        ['The gender column was removed, but the model still treats women differently. Why?', ['The file is damaged', 'The model has restored the deleted column', 'Other columns act as a proxy for gender', 'The model has feelings'], 2, 'Related features can reveal the removed one.'],
        ['The overall accuracy is 92%. What else should you check?', ['The results for each important group', 'The colour of the app', 'The length of the code', 'Nothing more'], 0, 'An average can hide poor results for one group.'],
        ['Why save the scaler together with the model?', ['The model file cannot be opened without a scaler inside it', 'To hide the data', 'It is required by law', 'New data must be prepared exactly like the training data'], 3, 'A saved pipeline does this.'],
        ['Why should you not open a pickle file from an unknown source?', ['It is always empty', 'Loading it can run harmful code', 'It is too slow', 'It can only be read on the computer that made it'], 1, 'Use only files you made or trust.'],
        ['Customers behave differently two years after training, and the results get worse. What is this called?', ['Overfitting', 'Tokenisation', 'Drift', 'Pooling'], 2, 'Monitor the model and retrain it.'],
        ['What belongs in a model card?', ['Uses, limits, data and results by group', 'Only the accuracy', 'The source code and the password of the server', 'A list of all users'], 0, 'It helps others to use the model safely.']
      ]
    },
    assignment: {
      title: 'Assignment 8: Project proposal and baseline', type: 'text_link', due_days: 10,
      instructions: L(
        'Prepare your final project. Describe the problem, the user, the data source and licence, the features and label, and the measure of success with a reason.',
        'Add a working baseline with its result, the groups you will compare for fairness, and the main risk with your answer to it.',
        'Submit the notebook or repository link and a plan of at least 250 words. Use the feedback in your final project.'
      )
    }
  }
];

const EXAM_QUESTIONS = [
  ['In machine learning, what does the computer produce from data and answers?', ['A new keyboard', 'A rule or model', 'A database', 'A spreadsheet'], 1, 'Ordinary programs receive the rules from a person.'],
  ['Deciding whether a photo shows a cat or a dog is...', ['regression', 'clustering', 'classification', 'reinforcement learning'], 2, 'The output is a category.'],
  ['An agent learns a game from points it wins and loses. What is this?', ['Reinforcement learning', 'Unsupervised learning', 'Linear regression', 'Data cleaning'], 0, 'Rewards and penalties guide it.'],
  ['What is inference?', ['Collecting data', 'Cleaning labels', 'Adjusting the weights during training', 'Using a trained model on new data'], 3, 'Training comes before it.'],
  ['One-hot encoding of a column with four different cities creates...', ['one column with 1 to 4', 'four 0/1 columns', 'four new rows', 'a text file'], 1, 'One column for each category.'],
  ['You scale all the data and split it afterwards. What is the problem?', ['The scaler is too slow', 'The labels disappear', 'Information about the test set leaks into training', 'The model needs the original units to learn'], 2, 'Split first and fit the scaler on the training part.'],
  ['Which formula describes one step of gradient descent?', ['new w = w - rate x gradient', 'new w = w + loss', 'new w = rate / gradient', 'new w = 0'], 0, 'It moves against the slope.'],
  ['What is the Euclidean distance between (0, 0) and (3, 4)?', ['7', '12', '3.5', '5'], 3, 'The square root of 9 + 16.'],
  ['A model gives a spam probability of 0.35. The threshold is 0.3. What is the decision?', ['Not spam', 'Spam', 'No decision is possible', 'Train again'], 1, '0.35 is above the threshold.'],
  ['What effect does L1 (Lasso) regularisation often have?', ['It adds new features', 'It doubles the data', 'It sets some weights to exactly zero', 'It makes all the weights equal in size'], 2, 'It works as a kind of feature selection.'],
  ['With k = 1, k-nearest neighbours usually...', ['follows the noise in the training data', 'always predicts the largest class', 'needs no data', 'cannot be calculated'], 0, 'A single neighbour decides, even if it is an error.'],
  ['TP = 40 and FN = 10. What is the recall?', ['0.20', '0.25', '4.00', '0.80'], 3, '40 / (40 + 10) = 0.80.'],
  ['A real email is moved to the spam folder. What is this result (spam = positive)?', ['True positive', 'False positive', 'False negative', 'True negative'], 1, 'It says positive, and that is wrong.'],
  ['What does F1 combine?', ['Speed and memory', 'Bias and variance', 'Precision and recall', 'Training and test sets'], 2, 'It is their harmonic mean.'],
  ['Training and validation scores are both poor. What should you try?', ['Better features or a more flexible model', 'Much more regularisation', 'A smaller training set', 'Much more regularisation and fewer features'], 0, 'This is underfitting.'],
  ['Why keep the test set until the end of tuning?', ['It is too large to load', 'It has no labels', 'The test set is needed to train the last model', 'Otherwise the final score is too optimistic'], 3, 'Settings would be fitted to the test set.'],
  ['Which model can be printed as a list of simple questions?', ['A neural network', 'A decision tree', 'k-means', 'An embedding'], 1, 'Each branch is one question.'],
  ['What is random in a random forest?', ['The labels', 'The final vote', 'The rows and features each tree sees', 'The labels given to the training examples'], 2, 'So the trees differ from each other.'],
  ['k-means is run on data without any real groups, with k = 3. What happens?', ['It still returns three groups', 'It reports an error', 'It returns one group', 'It adds labels from the internet'], 0, 'You must judge whether the groups mean anything.'],
  ['What does PCA do?', ['Predicts prices', 'Labels pictures', 'Removes the rows that are far from the average of all the other rows', 'Replaces many related features with a few that keep most of the variation'], 3, 'It reduces the number of dimensions.'],
  ['What is the output of relu(5) - 2 * relu(-1)?', ['7', '5', '3', '0'], 1, 'relu(-1) is 0, so 5 - 0 = 5.'],
  ['What does dropout do during training?', ['Deletes the examples with wrong labels', 'Stops the computer', 'Switches off random neurons', 'Removes the test set'], 2, 'It reduces overfitting.'],
  ['The validation loss rises while the training loss keeps falling. Which action fits?', ['Early stopping', 'Train ten times longer', 'Remove dropout', 'Ignore the validation set'], 0, 'The network has begun to overfit.'],
  ['What is the role of attention in a transformer?', ['It checks spelling', 'It stores passwords', 'It translates every token into English before the training', 'It weighs which other tokens matter for each token'], 3, 'This lets the model use the context.'],
  ['A bag of words model cannot tell apart...', ['"tea" and "coffee"', '"dog bites man" and "man bites dog"', 'a short and a long text', 'one word and ten words'], 1, 'It ignores the order of the words.'],
  ['What does a low temperature do in a language model?', ['Cools the computer', 'Makes the answers more surprising and creative', 'Makes the answers steadier and less varied', 'Adds new knowledge'], 2, 'A high temperature gives more variety.'],
  ['Which method adds your college rules to a chatbot without training it again?', ['Retrieval-augmented generation', 'k-nearest neighbours', 'Dropout', 'One-hot encoding'], 0, 'It finds the relevant text and gives it to the model.'],
  ['An AI answer cites a court case. What should you do?', ['Trust it if the text sounds formal', 'Ask the same model whether it is sure', 'Share it at once', 'Look up the case in a reliable source'], 3, 'Models can invent sources.'],
  ['Group X is selected at 30% and group Y at 60%. What is the ratio for X?', ['0.30', '0.50', '2.00', '0.90'], 1, '0.30 / 0.60 = 0.50, which is a reason to investigate.'],
  ['Who is responsible for a harmful decision supported by a model?', ['The model', 'Nobody', 'The people and organisation that use it', 'The company that made the programming language'], 2, 'Responsibility cannot be given to software.']
];

const PROJECT = {
  title: 'A Useful Machine Learning Application, Tested and Explained',
  brief: L(
    'Build a small machine learning application that solves a real problem: predicting, classifying, grouping or searching. Take it from the data to a page that another person can use.',
    'Quality of evaluation counts more than size. Show a baseline, test on unseen data, check the results by group where it makes sense, and be open about the errors.',
    'Use public data or data you may lawfully use, with no private information. Put everything in a GitHub repository, and add a 3 to 5 minute demo video.'
  ),
  requirements: [
    'Problem statement with the user, the measure of success, and the source and licence of the data',
    'Data preparation in a pipeline, with a training and test split and no leakage',
    'A simple baseline and at least two further models compared with cross-validation',
    'Test results with suitable measures, and an analysis of the errors',
    'A check of the results for different groups, or a reason why it does not apply',
    'A small web app (Streamlit or similar) that checks the input and shows how sure the model is',
    'A one-page model card with uses, limits and risks',
    'GitHub repository with a README and requirements file, and a demo video link'
  ]
};

const ensureAimlSeeded = () => seedCourse({ COURSE, MODULES, EXAM_QUESTIONS, PROJECT, examTitle: 'Artificial Intelligence and Machine Learning final assessment' });

if (require.main === module) {
  console.log(ensureAimlSeeded() ? `Skill Academy course ${CODE} created.` : `Course ${CODE} already exists (or was seeded before); nothing changed.`);
}

module.exports = { ensureAimlSeeded, CODE, COURSE, MODULES, EXAM_QUESTIONS, PROJECT };
