'use strict';
/* ==========================================================================
   MESKC Skill Academy — "DevOps Engineering – Professional Training"
   (code DEVOPS01, 60 hours, 8 modules)

   Runs at every start and adds the course once. It is skipped when a course
   with code DEVOPS01 exists, or when it was seeded before (an audit-log
   entry), so content an officer edits, renames or deletes is never
   re-created. Everything stays editable in Skill Academy → Courses.

   Each module gets PDF study notes, generated here from its own lessons and
   stored as a module material (uploads/academy_materials).

   Every practical's expected output was produced by running its reference
   solution (the `solution` field, never stored) through Python 3 with the
   input shown; qa/devops.test.js runs them again through the portal.
   ========================================================================== */
const db = require('./db');
const { PdfBuilder } = require('./utils/export');
const { storeBuffer } = require('./utils/academyMaterials');

const CODE = 'DEVOPS01';
const L = (...lines) => lines.join('\n');

const COURSE = {
  code: CODE,
  title: 'DevOps Engineering – Professional Training',
  subtitle: 'Linux, Git, Docker, Jenkins CI/CD, AWS and Kubernetes — from first command to a monitored production deployment',
  category: 'Cloud Computing & Software Engineering',
  level: 'Beginner to Intermediate',
  hours: 60,
  course_type: 'Professional Skill Development',
  delivery_mode: 'Online',
  target_audience: 'BCA, BSc Computer Science, MCA and other IT students',
  tech: ['devops', 'linux', 'bash', 'git', 'github', 'docker', 'jenkins', 'aws', 'kubernetes', 'monitoring'],
  accent: 'teal',
  description: L(
    'DevOps engineers build the pipelines that take code from a developer\'s laptop to a reliable, monitored production system. This 60-hour professional programme teaches that path step by step, with the same tools used by product companies and cloud teams.',
    '',
    'You start with DevOps culture and the Agile way of working, become confident on the Linux command line and in Bash scripting, and version your work with Git and GitHub. You then package applications as Docker containers, automate build, test and deployment with Jenkins pipelines, run workloads on AWS (EC2 and S3), orchestrate containers with Kubernetes, and finish by monitoring a live deployment.',
    '',
    'Every module combines video lessons, written notes, downloadable PDF study notes, hands-on practicals checked by the portal, a module quiz and a practical assignment reviewed by the Academy office. A final deployment project and a final assessment lead to a verifiable certificate of completion.'
  ),
  outcomes: [
    'Explain the DevOps lifecycle, its culture and how it fits with Agile teams',
    'Work productively on the Linux command line, manage permissions and automate tasks with Bash',
    'Version, branch, merge and collaborate on code with Git and GitHub',
    'Containerise applications with Docker and run multi-service stacks with Docker Compose',
    'Build Jenkins CI/CD pipelines that test, package and deploy automatically',
    'Deploy and store applications on AWS using EC2 and S3',
    'Run and scale containerised applications on Kubernetes with Deployments and Services',
    'Monitor a deployment with metrics, logs and alerts, and deliver a complete DevOps project'
  ],
  prerequisites: 'Basic computer skills and familiarity with any one programming language. A laptop or lab computer with internet access; Linux, Git and Docker are installed during the course. Designed for BCA, BSc Computer Science, MCA and other IT students.'
};

/* --------------------------------------------------------------- modules */
const MODULES = [
  /* ------------------------------------------------------------------ 1 */
  {
    title: 'Introduction to DevOps', hours: 4,
    summary: 'What DevOps is, why companies adopt it, the DevOps lifecycle and how Agile teams plan and deliver work.',
    objectives: [
      'Explain DevOps as a culture, a set of practices and a toolchain',
      'Describe each stage of the DevOps lifecycle (plan, code, build, test, release, deploy, operate, monitor)',
      'Explain Agile values, Scrum roles, sprints and the Kanban board',
      'Map common DevOps tools to the lifecycle stage they support'
    ],
    lessons: [
      {
        title: 'What is DevOps?', type: 'video', minutes: 30, video: 'https://www.youtube.com/watch?v=0yWAtQ6wYNM',
        summary: 'DevOps fundamentals: the problem it solves and the culture behind it.',
        content: L(
          '## The problem DevOps solves',
          'In a traditional company, developers write code and hand it over to a separate operations team who deploy and run it. Releases are rare, large and risky; when something breaks, each team blames the other. Customers wait months for features.',
          '',
          '## DevOps in one sentence',
          '**DevOps** is a culture and a set of practices that bring development (Dev) and operations (Ops) together, so that software is built, tested and released quickly, frequently and reliably.',
          '',
          '## The three pillars',
          '- **Culture**: shared ownership of the product from idea to production; no "throw it over the wall".',
          '- **Automation**: every repeatable step (build, test, deploy, infrastructure) is scripted.',
          '- **Measurement**: decisions are based on metrics such as deployment frequency, lead time, change failure rate and time to restore service (the four DORA metrics).',
          '',
          '## Who is a DevOps engineer?',
          'A DevOps engineer builds and maintains the delivery pipeline and the platform the application runs on: CI/CD pipelines, containers, cloud infrastructure and monitoring. Recruiters look for Linux, Git, Docker, a CI tool such as Jenkins, a cloud provider such as AWS, and Kubernetes — exactly the path of this course.'
        )
      },
      {
        title: 'The DevOps lifecycle', type: 'reading', minutes: 25,
        summary: 'The continuous loop from planning to monitoring, and the tools used at each stage.',
        content: L(
          '## An infinite loop',
          'The DevOps lifecycle is drawn as an infinity symbol because it never ends: feedback from production feeds the next plan.',
          '',
          '1. **Plan**: decide what to build next (Jira, GitHub Issues, Trello).',
          '2. **Code**: write code and keep it in version control (Git, GitHub).',
          '3. **Build**: compile and package the application (Maven, npm, Docker).',
          '4. **Test**: run automated tests on every change (JUnit, pytest, Selenium).',
          '5. **Release**: version and approve a build for production.',
          '6. **Deploy**: put the release on servers automatically (Jenkins, GitHub Actions, Kubernetes).',
          '7. **Operate**: run and scale the system (AWS, Kubernetes, Terraform).',
          '8. **Monitor**: watch metrics, logs and alerts (Prometheus, Grafana, CloudWatch).',
          '',
          '## Continuous everything',
          '- **Continuous Integration (CI)**: developers merge small changes often; each merge is built and tested automatically.',
          '- **Continuous Delivery**: every change that passes the pipeline is ready to release with one click.',
          '- **Continuous Deployment**: every change that passes the pipeline goes to production automatically.',
          '',
          '## Infrastructure as Code',
          'Servers, networks and permissions are described in files (for example Terraform or Kubernetes YAML) and stored in Git, so environments can be recreated exactly and reviewed like code.'
        )
      },
      {
        title: 'Agile methodology, Scrum and Kanban', type: 'video', minutes: 25, video: 'https://www.youtube.com/watch?v=Z9QbYZh1YXY',
        summary: 'How Agile teams plan and deliver work in short cycles — the planning half of DevOps.',
        content: L(
          '## The Agile Manifesto values',
          '- Individuals and interactions over processes and tools',
          '- Working software over comprehensive documentation',
          '- Customer collaboration over contract negotiation',
          '- Responding to change over following a plan',
          '',
          '## Scrum',
          '- Work is done in **sprints** of one to four weeks.',
          '- **Roles**: the Product Owner orders the product backlog; the Scrum Master removes obstacles; the Developers build the increment.',
          '- **Events**: sprint planning, a 15-minute daily stand-up, the sprint review (demo) and the retrospective (improve the process).',
          '- **Artifacts**: product backlog, sprint backlog and the working increment.',
          '',
          '## Kanban',
          'A Kanban board shows work as cards moving through columns such as **To do → In progress → Review → Done**. Limiting work in progress keeps the flow smooth. Many DevOps teams combine Scrum planning with a Kanban board.',
          '',
          '## Why Agile needs DevOps',
          'Agile produces working software every sprint; DevOps makes sure that software can actually reach users every sprint, safely.'
        )
      },
      {
        title: 'The DevOps toolchain and career roadmap', type: 'video', minutes: 20, video: 'https://www.youtube.com/watch?v=9pZ2xmsSDdo',
        summary: 'The tools you will learn in this course and how they connect.',
        content: L(
          '## Your toolchain in this course',
          '- **Linux and Bash**: the operating system almost every server runs, and the language to automate it.',
          '- **Git and GitHub**: version control and collaboration.',
          '- **Docker**: package an application with everything it needs into a container image.',
          '- **Jenkins**: automate build, test and deploy as a pipeline.',
          '- **AWS**: rent servers (EC2) and storage (S3) on demand.',
          '- **Kubernetes**: run and scale many containers across many machines.',
          '- **Monitoring**: Prometheus metrics, Grafana dashboards, logs and alerts.',
          '',
          '## How to study this course',
          'Watch the video, read the notes, download the module PDF for revision, do the practical, then take the quiz. Keep every script and file you write in one GitHub repository: it becomes your DevOps portfolio for placements.'
        )
      }
    ],
    quiz: {
      title: 'Module 1 quiz: DevOps fundamentals',
      questions: [
        ['What best describes DevOps?', ['A programming language', 'A culture and set of practices that unite development and operations', 'A cloud provider', 'A separate team that takes over the software after development'], 1, 'DevOps is a culture plus practices and tools, not a single product.'],
        ['Which stage comes immediately after "Build" in the DevOps lifecycle?', ['Plan', 'Test', 'Monitor', 'Operate'], 1, 'Plan, code, build, test, release, deploy, operate, monitor.'],
        ['In Continuous Deployment, a change that passes every pipeline stage is...', ['Released to production automatically', 'Stored for a quarterly release', 'Kept until a manager approves the release', 'Deleted'], 0, 'Continuous Delivery needs a manual approval; Continuous Deployment does not.'],
        ['Who orders the product backlog in Scrum?', ['The Scrum Master', 'The Product Owner', 'The DevOps engineer', 'The customer support team'], 1, 'The Product Owner is responsible for the backlog order.'],
        ['What is a Kanban board used for?', ['Visualising work as it moves through stages', 'Recording how many hours each person worked', 'Encrypting passwords', 'Hosting containers'], 0, 'Cards move across columns such as To do, In progress and Done.'],
        ['Which of these is one of the four DORA metrics?', ['Lines of code per day', 'Deployment frequency', 'Number of meetings', 'Office attendance'], 1, 'The DORA metrics are deployment frequency, lead time, change failure rate and time to restore.']
      ]
    },
    assignment: {
      title: 'Assignment 1: Map a DevOps lifecycle for a college app', type: 'text', due_days: 7,
      instructions: L(
        'Choose an application you know (for example this placement portal or a college attendance app).',
        'For each of the eight lifecycle stages (plan, code, build, test, release, deploy, operate, monitor) write two or three sentences: what the team does at that stage and which tool they would use.',
        'Finish with a short paragraph on how an Agile sprint would deliver one new feature through this lifecycle. At least 300 words in total.'
      )
    }
  },

  /* ------------------------------------------------------------------ 2 */
  {
    title: 'Linux & Shell Scripting', hours: 8,
    summary: 'The Linux command line, the file system, users and permissions, and automating tasks with Bash scripts.',
    objectives: [
      'Navigate the Linux file system and manage files from the terminal',
      'Read and change file permissions and ownership with chmod and chown',
      'Use pipes, redirection, grep and process commands to inspect a server',
      'Write Bash scripts with variables, conditions, loops and functions'
    ],
    lessons: [
      {
        title: 'Linux and the command line', type: 'video', minutes: 30, video: 'https://www.youtube.com/watch?v=rrB13utjYV4',
        summary: 'Why servers run Linux, and the commands you will use every day.',
        content: L(
          '## Why Linux?',
          'More than 90% of cloud servers run Linux. It is free, stable, secure and fully scriptable, so every DevOps tool is built for it first.',
          '',
          '## The file system',
          '- `/` is the root of everything. `/home/<user>` holds user files, `/etc` holds configuration, `/var/log` holds logs, `/usr/bin` holds programs.',
          '- **Absolute paths** start at `/`; **relative paths** start where you are. `.` is the current folder and `..` its parent.',
          '',
          '## Everyday commands',
          '- `pwd` (where am I), `ls -la` (list, with hidden files and details), `cd` (change folder)',
          '- `mkdir -p`, `touch`, `cp -r`, `mv`, `rm -r` (create, copy, move, delete)',
          '- `cat`, `less`, `head -n 20`, `tail -f` (read files; `tail -f` follows a growing log)',
          '- `grep -i "error" app.log` (search), `find /var/log -name "*.log"` (find files)',
          '- `ps aux`, `top`, `kill <pid>` (processes); `df -h`, `du -sh`, `free -h` (disk and memory)',
          '',
          '## Pipes and redirection',
          '`|` sends one command\'s output into the next; `>` writes output to a file and `>>` appends. For example `grep "500" access.log | wc -l` counts server errors.'
        ),
        code: L('pwd', 'ls -la /var/log', 'mkdir -p ~/devops/scripts && cd ~/devops', 'grep -i "error" /var/log/syslog | tail -n 5', 'df -h && free -h'),
        codeLanguage: 'bash'
      },
      {
        title: 'Users, groups and file permissions', type: 'reading', minutes: 30,
        summary: 'Read rwx permissions, convert them to octal and change them safely.',
        content: L(
          '## Reading `ls -l`',
          'A line such as `-rwxr-xr-- 1 asha devops 512 deploy.sh` starts with the type (`-` file, `d` directory) and nine permission characters in three groups: **owner**, **group** and **others**.',
          '',
          '## r, w and x',
          '- **r** (read) = 4, **w** (write) = 2, **x** (execute) = 1, **-** = 0.',
          '- Add them per group: `rwx` = 7, `r-x` = 5, `r--` = 4. So `rwxr-xr--` is **754**.',
          '',
          '## Changing permissions and owners',
          '- `chmod 755 deploy.sh` or `chmod u+x deploy.sh` (add execute for the owner)',
          '- `chown asha:devops deploy.sh` changes owner and group',
          '- `sudo` runs one command as the administrator (root). Use it only when needed.',
          '',
          '## Good practice',
          'Never use `chmod 777` on a server: it lets every user change the file. Private keys must be `600` (owner read and write only), or SSH refuses to use them.'
        ),
        code: L('ls -l deploy.sh', 'chmod 754 deploy.sh', 'chmod u+x,g-w backup.sh', 'sudo chown www-data:www-data /var/www/html -R', 'chmod 600 ~/.ssh/id_rsa'),
        codeLanguage: 'bash'
      },
      {
        title: 'Bash scripting fundamentals', type: 'video', minutes: 45, video: 'https://www.youtube.com/watch?v=tK9Oc6AEnR4',
        summary: 'Variables, arguments, conditions, loops and functions in Bash.',
        content: L(
          '## Your first script',
          'A script is a text file of commands. The first line, `#!/bin/bash` (the shebang), says which interpreter runs it. Make it executable with `chmod +x script.sh` and run it with `./script.sh`.',
          '',
          '## Building blocks',
          '- Variables: `NAME="devops"` (no spaces around `=`), used as `$NAME` or `"${NAME}"`.',
          '- Arguments: `$1`, `$2`, all of them as `$@`, how many as `$#`.',
          '- Command output: `TODAY=$(date +%F)`.',
          '- Conditions: `if [ -f "$FILE" ]; then ... elif ...; else ...; fi`. Tests include `-f` (file exists), `-d` (directory), `-z` (empty string), `-eq`/`-gt` (numbers).',
          '- Loops: `for f in *.log; do ...; done` and `while read line; do ...; done < file`.',
          '- Functions: `backup() { ... }` then call `backup`.',
          '- Exit codes: `0` means success. `set -e` stops the script at the first failing command.',
          '',
          '## Automating with cron',
          '`crontab -e` schedules scripts. `0 2 * * * /home/asha/backup.sh` runs the backup every day at 02:00.'
        ),
        code: L(
          '#!/bin/bash',
          'set -e',
          'SOURCE=${1:-/var/www/html}',
          'DEST=/backups',
          'STAMP=$(date +%F-%H%M)',
          '',
          'if [ ! -d "$SOURCE" ]; then',
          '  echo "Source $SOURCE does not exist" >&2',
          '  exit 1',
          'fi',
          '',
          'mkdir -p "$DEST"',
          'tar -czf "$DEST/site-$STAMP.tar.gz" "$SOURCE"',
          'echo "Backup written to $DEST/site-$STAMP.tar.gz"',
          '',
          '# keep only the seven newest backups',
          'ls -1t "$DEST"/site-*.tar.gz | tail -n +8 | xargs -r rm --'
        ),
        codeLanguage: 'bash'
      },
      {
        title: 'Practical: permission calculator', type: 'practical', minutes: 25,
        summary: 'Turn symbolic permissions into the octal numbers chmod uses.',
        content: L('## Activity', 'DevOps engineers read permissions every day. Write a program that converts symbolic permissions such as `rwxr-xr--` into octal (754), exactly as you would before running `chmod`.'),
        activity: {
          check: 'auto',
          instructions: L(
            'Each input line is a nine-character permission string such as rwxr-xr--.',
            'Print "<permissions> = <octal>" for each line, for example "rwxr-xr-- = 754".',
            'If a line is not exactly nine characters made only of r, w, x and -, print "<line> = invalid". Skip empty lines.'
          ),
          starter: L('import sys', '', 'for line in sys.stdin:', '    p = line.strip()', '    if not p:', '        continue', '    # r = 4, w = 2, x = 1 for each group of three', ''),
          stdin: 'rwxr-xr--\nrw-r-----\nrwxrwxrwx\nr--------\nrwxr-xr-x\nrwz------\n',
          expected: 'rwxr-xr-- = 754\nrw-r----- = 640\nrwxrwxrwx = 777\nr-------- = 400\nrwxr-xr-x = 755\nrwz------ = invalid',
          solution: L(
            'import sys',
            'for line in sys.stdin:',
            '    p = line.strip()',
            '    if not p:',
            '        continue',
            '    if len(p) != 9 or any(c not in "rwx-" for c in p):',
            '        print(p + " = invalid")',
            '        continue',
            '    digits = ""',
            '    for i in range(0, 9, 3):',
            '        part = p[i:i + 3]',
            '        n = (4 if part[0] == "r" else 0) + (2 if part[1] == "w" else 0) + (1 if part[2] == "x" else 0)',
            '        digits += str(n)',
            '    print(p + " = " + digits)'
          )
        }
      }
    ],
    quiz: {
      title: 'Module 2 quiz: Linux and Bash',
      questions: [
        ['Which folder holds most system configuration files?', ['/home', '/etc', '/bin', '/tmp'], 1, '/etc holds configuration; /var/log holds logs.'],
        ['What is `rwxr-x---` in octal?', ['750', '755', '640', '770'], 0, 'rwx = 7, r-x = 5, --- = 0.'],
        ['Which command follows a log file as new lines are written?', ['cat -f app.log', 'tail -f app.log', 'head -f app.log', 'less -n app.log'], 1, '`tail -f` keeps printing new lines.'],
        ['What does `>>` do in `echo "done" >> run.log`?', ['Overwrites run.log', 'Appends to run.log', 'Reads run.log', 'Deletes run.log'], 1, '`>` overwrites, `>>` appends.'],
        ['In a Bash script, what is `$1`?', ['The script name', 'The first argument', 'The exit code', 'The number of arguments'], 1, '`$0` is the script name; `$#` is the count.'],
        ['Which permission should a private SSH key have?', ['777', '644', '600', '755'], 2, 'Only the owner may read and write it, or SSH refuses the key.']
      ]
    },
    assignment: {
      title: 'Assignment 2: Server health-check script', type: 'text_link', due_days: 14,
      instructions: L(
        'Write a Bash script `healthcheck.sh` that prints: the hostname and date, disk usage of / (warn when above 80%), free memory, the five processes using the most memory, and whether a service given as the first argument (for example nginx or ssh) is running.',
        'Use variables, at least one if condition, one loop and one function. Make it exit with code 1 when any check fails.',
        'Push it to a GitHub repository with a README. Submit the link, and paste the script and a sample run in the text box.'
      )
    }
  },

  /* ------------------------------------------------------------------ 3 */
  {
    title: 'Git & GitHub', hours: 6,
    summary: 'Version control with Git, collaboration on GitHub, branching, merging and pull requests.',
    objectives: [
      'Explain version control and the Git working directory, staging area and repository',
      'Use the everyday Git commands: init, clone, status, add, commit, log, diff, push and pull',
      'Create and publish GitHub repositories with a README and .gitignore',
      'Work on feature branches, merge them, resolve conflicts and open pull requests'
    ],
    lessons: [
      {
        title: 'Version control and Git basics', type: 'video', minutes: 20, video: 'https://www.youtube.com/watch?v=hwP7WQkmECE',
        summary: 'Why version control matters and how Git records history.',
        content: L(
          '## Why version control?',
          'Version control records every change to your files: who changed what, when and why. You can go back to any earlier version, work on features in parallel and collaborate without emailing zip files.',
          '',
          '## How Git thinks',
          '- **Working directory**: the files you edit.',
          '- **Staging area**: the changes you have chosen for the next snapshot (`git add`).',
          '- **Repository**: the history of snapshots (**commits**), stored in the hidden `.git` folder.',
          '',
          'Git is **distributed**: every clone has the full history, so you can commit offline and push later.',
          '',
          '## First-time setup',
          '`git config --global user.name "Your Name"` and `git config --global user.email "you@example.com"` label your commits.'
        ),
        code: L('git config --global user.name "Asha K"', 'git config --global user.email "asha@example.com"', 'git init healthcheck && cd healthcheck', 'git status'),
        codeLanguage: 'bash'
      },
      {
        title: 'Git commands and GitHub repositories', type: 'video', minutes: 45, video: 'https://www.youtube.com/watch?v=RGOj5yH7evk',
        summary: 'The everyday commands, remotes and publishing to GitHub.',
        content: L(
          '## The daily loop',
          '1. `git status` — what changed?',
          '2. `git add file` or `git add .` — stage changes.',
          '3. `git commit -m "Add disk usage check"` — record a snapshot with a clear message.',
          '4. `git push` — send commits to GitHub; `git pull` — bring down others\' commits.',
          '',
          '## Looking at history',
          '`git log --oneline --graph`, `git diff` (unstaged changes), `git show <commit>`.',
          '',
          '## GitHub',
          'GitHub hosts Git repositories online and adds collaboration: issues, pull requests, reviews and GitHub Actions. Create a repository, then connect it with `git remote add origin <url>` and `git push -u origin main`.',
          '',
          '## Good commit messages',
          'Many teams use **Conventional Commits**: `feat: add login page`, `fix: correct password check`, `docs: update README`, `chore: bump version`. Tools read these prefixes to build changelogs automatically.',
          '',
          '## .gitignore',
          'List files Git must never track: build output, `node_modules/`, `.env` files and secrets.'
        ),
        code: L('git add .', 'git commit -m "feat: add disk usage check"', 'git branch -M main', 'git remote add origin https://github.com/<you>/healthcheck.git', 'git push -u origin main', 'git log --oneline --graph'),
        codeLanguage: 'bash'
      },
      {
        title: 'Branching, merging and pull requests', type: 'reading', minutes: 35,
        summary: 'Work on features in isolation and bring them back safely.',
        content: L(
          '## Branches',
          'A branch is a movable pointer to a line of commits. Keep `main` deployable and build each feature on its own branch: `git switch -c feature/login`.',
          '',
          '## Merging',
          '- `git switch main` then `git merge feature/login` brings the feature in.',
          '- A **fast-forward** merge simply moves the pointer; otherwise Git creates a **merge commit**.',
          '- **Conflicts** happen when both branches change the same lines. Git marks them with `<<<<<<<`, `=======` and `>>>>>>>`; edit the file to the correct result, then `git add` and `git commit`.',
          '',
          '## Pull requests',
          'On GitHub you push the branch and open a **pull request (PR)**. Teammates review the change, CI runs the tests, and when everything is green the PR is merged. This review-plus-automation loop is the heart of DevOps collaboration.',
          '',
          '## Branching strategies',
          '- **GitHub Flow**: short-lived feature branches merged into `main` through PRs.',
          '- **Git Flow**: long-lived `develop` and `release` branches, used for scheduled releases.',
          '- **Trunk-based development**: very small, frequent merges into `main` behind feature flags.'
        ),
        code: L('git switch -c feature/memory-check', '# ...edit healthcheck.sh...', 'git commit -am "feat: add memory check"', 'git push -u origin feature/memory-check', '# open a pull request on GitHub, then after review:', 'git switch main && git pull', 'git branch -d feature/memory-check'),
        codeLanguage: 'bash'
      },
      {
        title: 'Practical: commit history report', type: 'practical', minutes: 25,
        summary: 'Summarise a `git log --oneline` by Conventional Commit type.',
        content: L('## Activity', 'Release tools read commit prefixes such as `feat:` and `fix:` to write changelogs. Write a program that summarises a `git log --oneline` the same way.'),
        activity: {
          check: 'auto',
          instructions: L(
            'Each input line is "<hash> <message>", as printed by git log --oneline.',
            'The type is the text before the first ":" in the message, without any "(scope)"; for example "feat(api): add health endpoint" is "feat". A message with no ":" has type "other".',
            'Print "Total commits: <n>", then one line "<type>: <count>" for each type in sorted order. Skip empty lines.'
          ),
          starter: L('import sys', '', 'counts = {}', 'total = 0', 'for line in sys.stdin:', '    line = line.strip()', '    if not line:', '        continue', '    # split off the hash, then find the type', ''),
          stdin: 'a1b2c3d feat: add login page\n9f8e7d6 fix: correct password check\n1234abc docs: update README\nbeefcaf feat(api): add health endpoint\n0ddba11 chore: bump version\nc0ffee1 fix(ui): align buttons\nfacade0 Merge branch main\n',
          expected: 'Total commits: 7\nchore: 1\ndocs: 1\nfeat: 2\nfix: 2\nother: 1',
          solution: L(
            'import sys',
            'counts = {}',
            'total = 0',
            'for line in sys.stdin:',
            '    line = line.strip()',
            '    if not line:',
            '        continue',
            '    total += 1',
            '    parts = line.split(" ", 1)',
            '    msg = parts[1] if len(parts) > 1 else ""',
            '    kind = msg.split(":", 1)[0].strip() if ":" in msg else "other"',
            '    if "(" in kind:',
            '        kind = kind.split("(", 1)[0]',
            '    counts[kind] = counts.get(kind, 0) + 1',
            'print("Total commits: " + str(total))',
            'for kind in sorted(counts):',
            '    print(kind + ": " + str(counts[kind]))'
          )
        }
      }
    ],
    quiz: {
      title: 'Module 3 quiz: Git and GitHub',
      questions: [
        ['Which command stages a file for the next commit?', ['git commit file', 'git add file', 'git push file', 'git stage --all'], 1, '`git add` moves changes into the staging area.'],
        ['What does `git push` do?', ['Downloads new commits from the remote repository', 'Uploads local commits to the remote repository', 'Creates a branch', 'Deletes history'], 1, '`git pull` downloads; `git push` uploads.'],
        ['Which command creates and switches to a new branch?', ['git branch -d new', 'git switch -c new', 'git merge new', 'git log new'], 1, '`git switch -c` (or `git checkout -b`) creates and switches.'],
        ['What causes a merge conflict?', ['Two branches changing the same lines differently', 'A missing README', 'Two branches changing different files at the same time', 'A slow network'], 0, 'Git cannot decide which version of the lines to keep.'],
        ['What should be listed in .gitignore?', ['Source code files that change often, such as app.py and index.html', 'The README', 'Secrets and build output such as .env and node_modules', 'Unit tests'], 2, 'Never commit secrets or generated files.'],
        ['What is a pull request?', ['A request to download the newest commits from the server', 'A proposal to merge a branch, reviewed by teammates', 'A Git command', 'A server error'], 1, 'PRs combine code review with automated checks before merging.']
      ]
    },
    assignment: {
      title: 'Assignment 3: Feature branch and pull request', type: 'text_link', due_days: 18,
      instructions: L(
        'In your healthcheck repository, create a branch `feature/<something>`, add one improvement to the script in at least two commits with Conventional Commit messages, push it, and open a pull request against main with a clear description.',
        'Merge it after reviewing your own diff. Then deliberately create and resolve one merge conflict on another branch.',
        'Submit the pull request link and, in the text box, the output of `git log --oneline --graph -15` and two or three sentences on how you resolved the conflict.'
      )
    }
  },

  /* ------------------------------------------------------------------ 4 */
  {
    title: 'Docker & Containerization', hours: 8,
    summary: 'Package applications as container images, run containers, and define multi-container stacks with Docker Compose.',
    objectives: [
      'Explain containers versus virtual machines, images versus containers',
      'Run, inspect and manage containers with the Docker CLI',
      'Write a Dockerfile following good practice and build a small, secure image',
      'Run a multi-service application (web app and database) with Docker Compose'
    ],
    lessons: [
      {
        title: 'Docker fundamentals', type: 'video', minutes: 20, video: 'https://www.youtube.com/watch?v=Gjnup-PuquQ',
        summary: 'What containers are and why "it works on my machine" stops being a problem.',
        content: L(
          '## Containers',
          'A **container** runs an application together with everything it needs (runtime, libraries, configuration) isolated from the rest of the system. It starts in seconds and runs the same on a laptop, a test server and the cloud.',
          '',
          '## Containers versus virtual machines',
          '- A **virtual machine** includes a whole guest operating system: gigabytes, minutes to boot.',
          '- A **container** shares the host\'s Linux kernel: megabytes, starts in seconds, so one server runs many.',
          '',
          '## Images, containers and registries',
          '- An **image** is a read-only template built in layers (for example `python:3.12-slim`).',
          '- A **container** is a running instance of an image.',
          '- A **registry** stores images: Docker Hub, Amazon ECR or GitHub Container Registry.'
        )
      },
      {
        title: 'Docker images and containers', type: 'video', minutes: 50, video: 'https://www.youtube.com/watch?v=pg19Z8LL06w',
        summary: 'The Docker CLI and writing your own Dockerfile.',
        content: L(
          '## Everyday commands',
          '- `docker pull nginx:1.27` and `docker images`',
          '- `docker run -d --name web -p 8080:80 nginx:1.27` (detached, named, host port 8080 to container port 80)',
          '- `docker ps`, `docker ps -a`, `docker logs -f web`, `docker exec -it web sh`',
          '- `docker stop web`, `docker rm web`, `docker rmi nginx:1.27`',
          '',
          '## Writing a Dockerfile',
          '- `FROM` the base image — **pin a version tag**, never rely on `latest`.',
          '- `WORKDIR`, `COPY` the dependency list first, then `RUN` the install (better layer caching), then `COPY` the code.',
          '- Combine related `RUN` steps with `&&` to keep layers few and small.',
          '- `EXPOSE` the port and set `CMD`. Run as a non-root `USER`.',
          '',
          '## Volumes and networks',
          'Containers are disposable, so data that must survive goes into a **volume** (`-v pgdata:/var/lib/postgresql/data`). Containers on the same user-defined **network** reach each other by name.'
        ),
        code: L(
          'FROM python:3.12-slim',
          'WORKDIR /app',
          'COPY requirements.txt .',
          'RUN pip install --no-cache-dir -r requirements.txt',
          'COPY . .',
          'RUN useradd --create-home appuser',
          'USER appuser',
          'EXPOSE 5000',
          'CMD ["python", "app.py"]'
        ),
        codeLanguage: 'dockerfile'
      },
      {
        title: 'Docker Compose', type: 'video', minutes: 35, video: 'https://www.youtube.com/watch?v=HG6yIjZapSA',
        summary: 'Describe and run a whole multi-container application from one YAML file.',
        content: L(
          '## Why Compose?',
          'Real applications have several parts: a web app, a database, a cache. Docker Compose describes all of them in `compose.yaml` and starts them together with one command.',
          '',
          '## Commands',
          '- `docker compose up -d --build` — build and start everything',
          '- `docker compose ps` and `docker compose logs -f web`',
          '- `docker compose down` (add `-v` to also delete volumes)',
          '',
          '## YAML in two minutes',
          'YAML uses indentation (spaces, never tabs) for structure, `key: value` pairs and `-` for list items. Kubernetes and most CI tools use YAML too.'
        ),
        code: L(
          'services:',
          '  web:',
          '    build: .',
          '    ports:',
          '      - "5000:5000"',
          '    environment:',
          '      DATABASE_URL: postgresql://app:secret@db:5432/placements',
          '    depends_on:',
          '      - db',
          '  db:',
          '    image: postgres:16',
          '    environment:',
          '      POSTGRES_USER: app',
          '      POSTGRES_PASSWORD: secret',
          '      POSTGRES_DB: placements',
          '    volumes:',
          '      - pgdata:/var/lib/postgresql/data',
          'volumes:',
          '  pgdata:'
        ),
        codeLanguage: 'yaml'
      },
      {
        title: 'Practical: Dockerfile reviewer', type: 'practical', minutes: 30,
        summary: 'Read a Dockerfile and flag common mistakes, like a CI linting step.',
        content: L('## Activity', 'Pipelines often lint Dockerfiles before building them. Write a small reviewer that reports the base image, counts RUN instructions, lists exposed ports and warns about common mistakes.'),
        activity: {
          check: 'auto',
          instructions: L(
            'The input is a Dockerfile. Ignore empty lines and lines starting with #. The instruction is the first word (case-insensitive).',
            'Print "Base image: <FROM value or none>", "RUN instructions: <count>" and "Exposed ports: <ports joined by \', \' or none>".',
            'Then collect warnings in this order: "pin the base image to a version tag" when the base has no ":" or ends with ":latest"; "combine RUN instructions to reduce layers" when there are more than 3 RUN lines; "no port is exposed" when no port was exposed.',
            'Print "Warnings: <count>" and then each warning as "- <warning>".'
          ),
          starter: L('import sys', '', 'base = None', 'runs = 0', 'ports = []', 'for raw in sys.stdin:', '    line = raw.strip()', '    if not line or line.startswith("#"):', '        continue', '    # look at the first word of the line', ''),
          stdin: '# Flask app image\nFROM python:latest\nWORKDIR /app\nCOPY requirements.txt .\nRUN pip install -r requirements.txt\nRUN apt-get update\nRUN apt-get install -y curl\nRUN useradd appuser\nCOPY . .\nEXPOSE 5000 8080\nCMD ["python", "app.py"]\n',
          expected: 'Base image: python:latest\nRUN instructions: 4\nExposed ports: 5000, 8080\nWarnings: 2\n- pin the base image to a version tag\n- combine RUN instructions to reduce layers',
          solution: L(
            'import sys',
            'base = None',
            'runs = 0',
            'ports = []',
            'warnings = []',
            'for raw in sys.stdin:',
            '    line = raw.strip()',
            '    if not line or line.startswith("#"):',
            '        continue',
            '    parts = line.split(None, 1)',
            '    instr = parts[0].upper()',
            '    arg = parts[1].strip() if len(parts) > 1 else ""',
            '    if instr == "FROM":',
            '        base = arg',
            '    elif instr == "RUN":',
            '        runs += 1',
            '    elif instr == "EXPOSE":',
            '        ports.extend(arg.split())',
            'print("Base image: " + (base or "none"))',
            'print("RUN instructions: " + str(runs))',
            'print("Exposed ports: " + (", ".join(ports) if ports else "none"))',
            'if base and (":" not in base or base.endswith(":latest")):',
            '    warnings.append("pin the base image to a version tag")',
            'if runs > 3:',
            '    warnings.append("combine RUN instructions to reduce layers")',
            'if not ports:',
            '    warnings.append("no port is exposed")',
            'print("Warnings: " + str(len(warnings)))',
            'for w in warnings:',
            '    print("- " + w)'
          )
        }
      }
    ],
    quiz: {
      title: 'Module 4 quiz: Docker',
      questions: [
        ['What is the difference between an image and a container?', ['An image is a running process; a container is the file it was started from', 'An image is a read-only template; a container is a running instance of it', 'A container is stored in a registry; an image runs', 'Images only run on Windows'], 1, 'You build images and run containers from them.'],
        ['Why do containers start faster than virtual machines?', ['They share the host kernel instead of booting a full guest OS', 'They have no files', 'They keep a full guest OS running in the background at all times', 'They run only in the cloud'], 0, 'No guest operating system has to boot.'],
        ['What does `-p 8080:80` mean in `docker run`?', ['Container port 8080 to host port 80', 'Host port 8080 to container port 80', 'Use 8080 MB of memory', 'Run 80 copies'], 1, 'The format is host:container.'],
        ['Why copy requirements.txt and install dependencies before copying the code?', ['Docker requires that order', 'So the dependency layer is cached when only the code changes', 'To make the image bigger', 'So the application code is not included in the final image'], 1, 'Unchanged layers are reused from the cache.'],
        ['Where should data that must survive a container restart be kept?', ['Inside the container\'s writable layer', 'In a volume', 'In the image', 'In an environment variable'], 1, 'Volumes persist independently of containers.'],
        ['Which command starts every service in compose.yaml in the background?', ['docker run compose', 'docker compose up -d', 'docker compose build --all', 'docker build -d'], 1, '`docker compose up -d` (add --build to rebuild).']
      ]
    },
    assignment: {
      title: 'Assignment 4: Containerise a web application', type: 'text_link', due_days: 25,
      instructions: L(
        'Containerise a small web application (Python Flask, Node.js Express or any you know) that reads from a database.',
        'Write a Dockerfile that pins its base image, installs dependencies before copying the code, and runs as a non-root user. Add a compose.yaml that starts the app and a database with a named volume.',
        'Push everything to GitHub with a README showing `docker compose up` and a screenshot or the output of `docker compose ps`. Submit the link and paste your Dockerfile in the text box.'
      )
    }
  },

  /* ------------------------------------------------------------------ 5 */
  {
    title: 'CI/CD with Jenkins', hours: 8,
    summary: 'Continuous Integration and Continuous Deployment, Jenkins installation and declarative pipelines as code.',
    objectives: [
      'Explain Continuous Integration, Continuous Delivery and Continuous Deployment',
      'Install Jenkins in Docker and create jobs triggered by Git changes',
      'Write a declarative Jenkinsfile with build, test, package and deploy stages',
      'Use credentials, artifacts and post actions safely in a pipeline'
    ],
    lessons: [
      {
        title: 'Continuous Integration and Continuous Deployment', type: 'video', minutes: 15, video: 'https://www.youtube.com/watch?v=scEDHsr3APg',
        summary: 'What a pipeline is and why every commit should be built and tested.',
        content: L(
          '## Continuous Integration (CI)',
          'Developers merge small changes into the shared branch several times a day. Every push triggers an automated **build and test**, so a broken change is found within minutes, while it is still easy to fix.',
          '',
          '## Continuous Delivery and Deployment (CD)',
          '- **Continuous Delivery**: every green build is packaged and ready to release; a person approves production.',
          '- **Continuous Deployment**: every green build goes to production automatically.',
          '',
          '## A typical pipeline',
          '`checkout → build → unit tests → code quality / security scan → build Docker image → push to registry → deploy to staging → smoke test → deploy to production`',
          '',
          'If any stage fails, the pipeline **stops**: later stages are skipped and the team is notified. Fast feedback is the whole point.'
        )
      },
      {
        title: 'Jenkins setup and jobs', type: 'video', minutes: 30, video: 'https://www.youtube.com/watch?v=pMO26j2OUME',
        summary: 'Run Jenkins in a Docker container and connect it to a GitHub repository.',
        content: L(
          '## Jenkins',
          'Jenkins is the most widely used open-source automation server. It runs **jobs**; the modern way to define them is a **pipeline** written in a `Jenkinsfile` stored in the repository.',
          '',
          '## Running Jenkins with Docker',
          '`docker run -d -p 8080:8080 -p 50000:50000 -v jenkins_home:/var/jenkins_home jenkins/jenkins:lts` then open http://localhost:8080 and unlock it with the initial admin password from `docker logs`.',
          '',
          '## Connecting to GitHub',
          '- Install the suggested plugins (Git, Pipeline, Credentials).',
          '- Create a **Pipeline** or **Multibranch Pipeline** job pointing at your repository.',
          '- Trigger builds with a GitHub **webhook** (push events) or by polling the repository.',
          '',
          '## Agents',
          'The Jenkins controller schedules work; **agents** (other machines or containers) run the steps, so heavy builds do not slow the controller.'
        ),
        code: L('docker run -d --name jenkins -p 8080:8080 -p 50000:50000 \\', '  -v jenkins_home:/var/jenkins_home jenkins/jenkins:lts', 'docker logs jenkins | grep -A2 "initial admin password"'),
        codeLanguage: 'bash'
      },
      {
        title: 'Jenkins pipelines as code', type: 'video', minutes: 45, video: 'https://www.youtube.com/watch?v=7KCS70sCoK0',
        summary: 'Write a declarative Jenkinsfile with stages, environment, credentials and post actions.',
        content: L(
          '## Declarative pipeline structure',
          '- `pipeline { agent any; stages { stage("Build") { steps { ... } } } }`',
          '- `environment {}` sets variables; `credentials("id")` reads a stored secret without printing it.',
          '- `when { branch "main" }` runs a stage only on certain branches.',
          '- `post { success {...} failure {...} always {...} }` reports and cleans up.',
          '',
          '## Good practice',
          '- Keep the Jenkinsfile in the repository so the pipeline is reviewed like code.',
          '- Never print secrets; use the credentials store.',
          '- Archive test reports and build artifacts so failures can be investigated.',
          '- Deploy to production only from `main`, and only after tests pass.'
        ),
        code: L(
          'pipeline {',
          '  agent any',
          '  environment {',
          '    IMAGE = "meskc/placement-app:${BUILD_NUMBER}"',
          '  }',
          '  stages {',
          '    stage("Checkout") { steps { checkout scm } }',
          '    stage("Test")     { steps { sh "pip install -r requirements.txt && pytest --junitxml=report.xml" } }',
          '    stage("Build image") { steps { sh "docker build -t $IMAGE ." } }',
          '    stage("Push") {',
          '      steps {',
          '        withCredentials([usernamePassword(credentialsId: "dockerhub", usernameVariable: "U", passwordVariable: "P")]) {',
          '          sh \'echo "$P" | docker login -u "$U" --password-stdin && docker push $IMAGE\'',
          '        }',
          '      }',
          '    }',
          '    stage("Deploy") {',
          '      when { branch "main" }',
          '      steps { sh "docker compose up -d" }',
          '    }',
          '  }',
          '  post {',
          '    always  { junit "report.xml" }',
          '    failure { echo "Build failed - check the stage logs" }',
          '  }',
          '}'
        ),
        codeLanguage: 'groovy'
      },
      {
        title: 'Practical: pipeline simulator', type: 'practical', minutes: 25,
        summary: 'Model how a CI/CD pipeline stops at the first failing stage.',
        content: L('## Activity', 'A pipeline runs its stages in order and stops at the first failure. Write a simulator that prints each stage\'s result exactly as a CI server would.'),
        activity: {
          check: 'auto',
          instructions: L(
            'Each input line is "<stage>:<result>" where result is pass or fail.',
            'Print "[PASS] <stage>" for each passing stage until a stage fails; print "[FAIL] <stage>" for the failing stage and "[SKIP] <stage>" for every stage after it.',
            'Finish with "Pipeline FAILED at stage: <stage>", or "Pipeline SUCCEEDED: <n> stages passed" when nothing failed. Skip empty lines.'
          ),
          starter: L('import sys', '', 'stages = []', 'for line in sys.stdin:', '    line = line.strip()', '    if not line:', '        continue', '    name, result = line.split(":")', '    stages.append((name.strip(), result.strip().lower()))', '', '# run the stages in order', ''),
          stdin: 'checkout:pass\nbuild:pass\nunit-test:pass\nsecurity-scan:fail\ndocker-push:pass\ndeploy:pass\n',
          expected: '[PASS] checkout\n[PASS] build\n[PASS] unit-test\n[FAIL] security-scan\n[SKIP] docker-push\n[SKIP] deploy\nPipeline FAILED at stage: security-scan',
          solution: L(
            'import sys',
            'stages = []',
            'for line in sys.stdin:',
            '    line = line.strip()',
            '    if not line:',
            '        continue',
            '    name, result = line.split(":")',
            '    stages.append((name.strip(), result.strip().lower()))',
            'failed = None',
            'for name, result in stages:',
            '    if failed:',
            '        print("[SKIP] " + name)',
            '    elif result == "pass":',
            '        print("[PASS] " + name)',
            '    else:',
            '        print("[FAIL] " + name)',
            '        failed = name',
            'if failed:',
            '    print("Pipeline FAILED at stage: " + failed)',
            'else:',
            '    print("Pipeline SUCCEEDED: " + str(len(stages)) + " stages passed")'
          )
        }
      }
    ],
    quiz: {
      title: 'Module 5 quiz: CI/CD and Jenkins',
      questions: [
        ['What is the main goal of Continuous Integration?', ['Deploy once a year', 'Build and test every change automatically so problems are found early', 'Replace developers', 'Release every change to the customers without any testing or review'], 1, 'CI gives fast feedback on every merge.'],
        ['Continuous Delivery differs from Continuous Deployment because Delivery...', ['Has no tests', 'Needs a manual approval before production', 'Uses no pipeline', 'Releases every change without any approval'], 1, 'Deployment releases automatically; Delivery keeps a human approval.'],
        ['Where should a Jenkins pipeline definition live?', ['Only in the Jenkins UI', 'In a Jenkinsfile stored in the repository', 'In an email', 'In /etc/passwd'], 1, 'Pipeline as code is versioned and reviewed with the application.'],
        ['What happens to later stages when a pipeline stage fails?', ['They run anyway', 'They are skipped and the pipeline is marked failed', 'They run anyway and only a warning is written to the log', 'Jenkins restarts'], 1, 'The pipeline stops at the first failure.'],
        ['How should a pipeline use a Docker Hub password?', ['Hard-code it in the Jenkinsfile', 'Read it from the Jenkins credentials store', 'Print it in the logs', 'Keep it in an encrypted comment in the Jenkinsfile'], 1, 'Use `withCredentials` so it is masked and never committed.'],
        ['In a declarative pipeline, which block runs after the stages whatever the result?', ['post { always { } }', 'stage("End")', 'environment { }', 'agent none'], 0, '`post` handles success, failure and always.']
      ]
    },
    assignment: {
      title: 'Assignment 5: Jenkins pipeline for your app', type: 'text_link', due_days: 32,
      instructions: L(
        'Add a declarative Jenkinsfile to your Module 4 repository with at least these stages: Checkout, Test, Build image and Deploy (Deploy only on main).',
        'Run it in Jenkins (Jenkins in Docker is fine). Make one build fail on purpose (for example a failing test), then fix it.',
        'Submit the repository link and paste your Jenkinsfile plus the console output (or screenshots described in text) of one failed and one successful build.'
      )
    }
  },

  /* ------------------------------------------------------------------ 6 */
  {
    title: 'Cloud Computing & AWS', hours: 8,
    summary: 'Cloud fundamentals, AWS EC2 virtual servers, S3 object storage and deploying an application to the cloud.',
    objectives: [
      'Explain IaaS, PaaS, SaaS, regions, availability zones and the shared responsibility model',
      'Launch, connect to and secure an EC2 instance',
      'Store and serve files with S3 buckets, keeping them private by default',
      'Deploy a containerised application on EC2 and control cost'
    ],
    lessons: [
      {
        title: 'Cloud fundamentals', type: 'reading', minutes: 30,
        summary: 'Why companies rent infrastructure and the vocabulary every cloud uses.',
        content: L(
          '## What is cloud computing?',
          'Renting computing resources — servers, storage, databases, networking — over the internet, paying only for what you use, and creating or removing them in minutes.',
          '',
          '## Service models',
          '- **IaaS** (Infrastructure): virtual machines and networks you manage, such as AWS EC2.',
          '- **PaaS** (Platform): you deploy code, the provider runs it, such as AWS Elastic Beanstalk.',
          '- **SaaS** (Software): finished applications, such as Gmail.',
          '',
          '## AWS global infrastructure',
          '- A **region** is a geographic area (for example ap-south-1, Mumbai).',
          '- Each region has several **availability zones (AZs)**: separate data centres. Running in two AZs survives one failing.',
          '',
          '## Shared responsibility',
          'AWS secures the cloud itself (hardware, data centres); **you** secure what you put in it: operating system updates, firewall rules, access keys and data.',
          '',
          '## IAM',
          'Identity and Access Management controls who can do what. Never use the root account for daily work; create IAM users or roles with the least privilege they need, and enable MFA.'
        )
      },
      {
        title: 'AWS EC2 and S3 in practice', type: 'video', minutes: 60, video: 'https://www.youtube.com/watch?v=NhDYbskXRgc',
        summary: 'The core AWS services for compute and storage (watch the EC2 and S3 chapters).',
        content: L(
          '## EC2: virtual servers',
          '- Choose an **AMI** (for example Ubuntu), an **instance type** (t2.micro or t3.micro are in the free tier) and a **key pair** for SSH.',
          '- A **security group** is the instance firewall: allow SSH (22) only from your IP, and HTTP (80) or HTTPS (443) from everyone.',
          '- Connect with `ssh -i key.pem ubuntu@<public-ip>`. Stop instances you are not using: you pay while they run.',
          '- An **Elastic IP** keeps the same public address across restarts.',
          '',
          '## S3: object storage',
          '- Files (objects) live in **buckets** with globally unique names; they can hold anything from backups to static websites.',
          '- Buckets are **private by default** — keep "Block Public Access" on unless you really serve public files.',
          '- Use versioning for backups and lifecycle rules to move old objects to cheaper storage.',
          '',
          '## The AWS CLI',
          'Configure it with `aws configure`, then script the cloud: `aws s3 cp`, `aws s3 ls`, `aws ec2 describe-instances`.'
        ),
        code: L('aws configure', 'aws s3 mb s3://meskc-devops-artifacts --region ap-south-1', 'aws s3 cp build.zip s3://meskc-devops-artifacts/releases/', 'aws s3 ls s3://meskc-devops-artifacts/releases/', 'aws ec2 describe-instances --query "Reservations[].Instances[].[InstanceId,State.Name,PublicIpAddress]" --output table'),
        codeLanguage: 'bash'
      },
      {
        title: 'Cloud deployment basics', type: 'reading', minutes: 35,
        summary: 'Take your Docker Compose application to an EC2 instance.',
        content: L(
          '## Steps',
          '1. Launch an Ubuntu EC2 instance with a security group allowing 22 (your IP) and 80.',
          '2. SSH in and install Docker: `sudo apt update && sudo apt install -y docker.io docker-compose-v2`, then `sudo usermod -aG docker ubuntu` and log in again.',
          '3. `git clone` your repository on the server (or pull the image from a registry).',
          '4. Put secrets in an `.env` file on the server, never in Git.',
          '5. `docker compose up -d` and open `http://<public-ip>`.',
          '6. Let your Jenkins pipeline deploy by SSHing to the server and running `git pull && docker compose up -d --build`.',
          '',
          '## Cost control',
          '- Set a **billing alarm** in CloudWatch on day one.',
          '- Stop or terminate instances after practice; delete unused EBS volumes, Elastic IPs and load balancers.',
          '',
          '## Beyond a single server',
          'Production systems add a load balancer, an Auto Scaling group across two AZs, a managed database (RDS) and infrastructure as code (Terraform or CloudFormation) — and, for containers at scale, Kubernetes (next module).'
        ),
        code: L('ssh -i meskc-key.pem ubuntu@13.233.10.25', 'sudo apt update && sudo apt install -y docker.io docker-compose-v2', 'git clone https://github.com/<you>/placement-app.git && cd placement-app', 'nano .env   # secrets live only on the server', 'docker compose up -d --build', 'curl -I http://localhost'),
        codeLanguage: 'bash'
      },
      {
        title: 'Practical: S3 bucket name validator', type: 'practical', minutes: 25,
        summary: 'Apply the S3 bucket naming rules before a script tries to create a bucket.',
        content: L('## Activity', 'Scripts that create buckets fail when a name breaks AWS rules. Write a validator that checks names before calling AWS.'),
        activity: {
          check: 'auto',
          instructions: L(
            'Each input line is a proposed bucket name. Check the rules in this order and report the first one broken:',
            '1. length must be 3 to 63',
            '2. only lowercase letters, digits, dots and hyphens',
            '3. must start and end with a letter or digit',
            '4. no two dots in a row',
            '5. must not look like an IP address (four dot-separated parts that are all digits)',
            'Print "<name>: valid" or "<name>: invalid (<rule text>)" using exactly the rule texts above. Skip empty lines.'
          ),
          starter: L('import sys', '', 'def check(name):', '    """Return None when valid, otherwise the text of the first rule broken."""', '    return None', '', 'for line in sys.stdin:', '    name = line.strip()', '    if not name:', '        continue', '    problem = check(name)', ''),
          stdin: 'meskc-devops-artifacts\nMy_Bucket\nab\n-logs-2026\nstudent..reports\n192.168.10.4\nplacement.portal.backups\n',
          expected: 'meskc-devops-artifacts: valid\nMy_Bucket: invalid (only lowercase letters, digits, dots and hyphens)\nab: invalid (length must be 3 to 63)\n-logs-2026: invalid (must start and end with a letter or digit)\nstudent..reports: invalid (no two dots in a row)\n192.168.10.4: invalid (must not look like an IP address)\nplacement.portal.backups: valid',
          solution: L(
            'import sys',
            'def check(name):',
            '    if not 3 <= len(name) <= 63:',
            '        return "length must be 3 to 63"',
            '    allowed = "abcdefghijklmnopqrstuvwxyz0123456789.-"',
            '    if any(c not in allowed for c in name):',
            '        return "only lowercase letters, digits, dots and hyphens"',
            '    if not (name[0].isalnum() and name[-1].isalnum()):',
            '        return "must start and end with a letter or digit"',
            '    if ".." in name:',
            '        return "no two dots in a row"',
            '    parts = name.split(".")',
            '    if len(parts) == 4 and all(p.isdigit() for p in parts):',
            '        return "must not look like an IP address"',
            '    return None',
            'for line in sys.stdin:',
            '    name = line.strip()',
            '    if not name:',
            '        continue',
            '    problem = check(name)',
            '    print(name + ": " + ("valid" if problem is None else "invalid (" + problem + ")"))'
          )
        }
      }
    ],
    quiz: {
      title: 'Module 6 quiz: cloud and AWS',
      questions: [
        ['Which AWS service provides virtual servers?', ['S3', 'EC2', 'IAM', 'CloudWatch'], 1, 'EC2 is Elastic Compute Cloud.'],
        ['What is an availability zone?', ['A pricing plan', 'One or more separate data centres within a region', 'A group of regions that share the same price', 'A Linux distribution'], 1, 'Spreading across AZs survives a data-centre failure.'],
        ['Under the shared responsibility model, who patches the EC2 instance\'s operating system?', ['AWS', 'The customer', 'Nobody', 'The internet provider'], 1, 'AWS secures the cloud; you secure what runs in it.'],
        ['What is the safe default for a new S3 bucket?', ['Public read for everyone', 'Private, with Block Public Access on', 'Writable by everyone', 'Public read, with writing limited to the owner'], 1, 'Buckets are private by default; keep them that way unless needed.'],
        ['Which security group rule is safest for SSH (port 22)?', ['0.0.0.0/0', 'Only your own IP address', 'All ports open', 'Port 22 closed and port 80 open'], 1, 'Limit administrative access to known addresses.'],
        ['Which model describes EC2?', ['SaaS', 'PaaS', 'IaaS', 'FaaS'], 2, 'You manage the operating system and everything above it.']
      ]
    },
    assignment: {
      title: 'Assignment 6: Deploy your app on AWS', type: 'text_link', due_days: 40,
      instructions: L(
        'Deploy your containerised application from Module 4 on an EC2 instance (free tier). Restrict SSH to your IP. Upload a backup or build artifact to a private S3 bucket with the AWS CLI.',
        'Set a billing alarm. When you have recorded your evidence, stop or terminate the instance.',
        'Submit a link to your repository (with a DEPLOY.md describing every step) and, in the text box, the commands you ran, the security group rules and the output of `aws s3 ls` for your bucket. Do not include keys or passwords.'
      )
    }
  },

  /* ------------------------------------------------------------------ 7 */
  {
    title: 'Kubernetes', hours: 8,
    summary: 'Container orchestration with Kubernetes: architecture, Pods, Deployments, Services, configuration and scaling.',
    objectives: [
      'Explain why container orchestration is needed and the Kubernetes architecture',
      'Create Pods, Deployments and Services from YAML manifests with kubectl',
      'Pass configuration and secrets with ConfigMaps and Secrets',
      'Scale, update and roll back a Deployment, and explain autoscaling'
    ],
    lessons: [
      {
        title: 'Kubernetes fundamentals', type: 'video', minutes: 15, video: 'https://www.youtube.com/watch?v=PziYflu8cB8',
        summary: 'Why one server running Docker is not enough, and what Kubernetes adds.',
        content: L(
          '## Container orchestration',
          'With many containers across many servers you need something to place them, restart failed ones, scale them with load, route traffic and roll out new versions without downtime. That is **orchestration**, and Kubernetes (K8s) is the standard.',
          '',
          '## Architecture',
          '- The **control plane** decides: the API server (everything talks to it), etcd (the cluster database), the scheduler (places Pods) and controllers (keep the actual state equal to the desired state).',
          '- **Worker nodes** run the work: the kubelet starts containers, kube-proxy handles networking.',
          '',
          '## Desired state',
          'You declare what you want in YAML ("three copies of version 2"), apply it, and Kubernetes keeps making reality match — this declarative model is the key idea.',
          '',
          '## Practising locally',
          'Use **minikube**, **kind** or Docker Desktop\'s Kubernetes to run a one-node cluster on your laptop, and `kubectl` to talk to it.'
        )
      },
      {
        title: 'Pods, Deployments and Services', type: 'video', minutes: 60, video: 'https://www.youtube.com/watch?v=s_o8dwzRlu4',
        summary: 'The three objects you will use every day, written as YAML.',
        content: L(
          '## Pods',
          'A **Pod** is the smallest unit: one or more containers sharing a network address. Pods are disposable — you rarely create them directly.',
          '',
          '## Deployments',
          'A **Deployment** keeps a number of identical Pods (replicas) running, replaces failed ones and performs **rolling updates**: new Pods start before old ones stop. `kubectl rollout undo` goes back.',
          '',
          '## Services',
          'Pods come and go with new addresses. A **Service** gives them one stable name and load-balances across them. Types: `ClusterIP` (inside the cluster), `NodePort` and `LoadBalancer` (from outside). An **Ingress** routes HTTP hosts and paths to Services.',
          '',
          '## kubectl essentials',
          '`kubectl apply -f app.yaml`, `kubectl get pods,deploy,svc`, `kubectl describe pod <name>`, `kubectl logs -f <pod>`, `kubectl exec -it <pod> -- sh`, `kubectl scale deploy web --replicas=5`, `kubectl rollout status deploy/web`.'
        ),
        code: L(
          'apiVersion: apps/v1',
          'kind: Deployment',
          'metadata:',
          '  name: placement-web',
          'spec:',
          '  replicas: 3',
          '  selector:',
          '    matchLabels: { app: placement-web }',
          '  template:',
          '    metadata:',
          '      labels: { app: placement-web }',
          '    spec:',
          '      containers:',
          '        - name: web',
          '          image: meskc/placement-app:1.4.0',
          '          ports: [{ containerPort: 5000 }]',
          '          resources:',
          '            requests: { cpu: 100m, memory: 128Mi }',
          '            limits: { cpu: 500m, memory: 256Mi }',
          '---',
          'apiVersion: v1',
          'kind: Service',
          'metadata:',
          '  name: placement-web',
          'spec:',
          '  type: NodePort',
          '  selector: { app: placement-web }',
          '  ports: [{ port: 80, targetPort: 5000 }]'
        ),
        codeLanguage: 'yaml'
      },
      {
        title: 'Configuration, health checks and scaling', type: 'reading', minutes: 35,
        summary: 'ConfigMaps, Secrets, probes and the Horizontal Pod Autoscaler.',
        content: L(
          '## Configuration',
          '- A **ConfigMap** holds non-secret settings; a **Secret** holds passwords and keys (base64-encoded, and access-controlled). Both are passed to containers as environment variables or files, so one image runs in every environment.',
          '',
          '## Health checks',
          '- A **readiness probe** says when a Pod may receive traffic.',
          '- A **liveness probe** restarts a container that has hung.',
          '',
          '## Scaling',
          '- Manually: `kubectl scale deploy placement-web --replicas=5`.',
          '- Automatically: the **Horizontal Pod Autoscaler (HPA)** changes the replica count to keep average CPU near a target. Its rule is:',
          '`desired = ceil(current replicas × current CPU ÷ target CPU)`, kept between the minimum and maximum replicas.',
          '- Example: 3 Pods at 90% CPU with a 60% target → ceil(3 × 90 ÷ 60) = 5 Pods.',
          '',
          '## Namespaces',
          'Namespaces separate teams or environments (dev, staging, prod) inside one cluster.'
        ),
        code: L('kubectl create configmap app-config --from-literal=APP_ENV=production', 'kubectl create secret generic db-pass --from-literal=PASSWORD=change-me', 'kubectl autoscale deploy placement-web --cpu-percent=60 --min=2 --max=10', 'kubectl get hpa', 'kubectl set image deploy/placement-web web=meskc/placement-app:1.5.0', 'kubectl rollout undo deploy/placement-web'),
        codeLanguage: 'bash'
      },
      {
        title: 'Practical: autoscaler decisions', type: 'practical', minutes: 25,
        summary: 'Compute what the Horizontal Pod Autoscaler will do.',
        content: L('## Activity', 'Implement the Horizontal Pod Autoscaler rule from the previous lesson and print the decision for each situation.'),
        activity: {
          check: 'auto',
          instructions: L(
            'Each input line has five key=value pairs: current (replicas), cpu (current average %), target (target %), min and max.',
            'desired = ceil(current × cpu ÷ target), then limited to the range min..max.',
            'Print "<current> -> <desired> (scale up)", "(scale down)" or "(no change)". Skip empty lines.'
          ),
          starter: L('import sys', 'import math', '', 'for line in sys.stdin:', '    line = line.strip()', '    if not line:', '        continue', '    v = {}', '    for pair in line.split():', '        k, val = pair.split("=")', '        v[k] = int(val)', '    # compute the desired replicas', ''),
          stdin: 'current=3 cpu=90 target=60 min=2 max=10\ncurrent=4 cpu=30 target=60 min=2 max=10\ncurrent=2 cpu=60 target=60 min=2 max=10\ncurrent=8 cpu=95 target=50 min=2 max=10\ncurrent=3 cpu=10 target=70 min=2 max=10\n',
          expected: '3 -> 5 (scale up)\n4 -> 2 (scale down)\n2 -> 2 (no change)\n8 -> 10 (scale up)\n3 -> 2 (scale down)',
          solution: L(
            'import sys',
            'import math',
            'for line in sys.stdin:',
            '    line = line.strip()',
            '    if not line:',
            '        continue',
            '    v = {}',
            '    for pair in line.split():',
            '        k, val = pair.split("=")',
            '        v[k] = int(val)',
            '    desired = math.ceil(v["current"] * v["cpu"] / v["target"])',
            '    desired = max(v["min"], min(v["max"], desired))',
            '    if desired > v["current"]:',
            '        action = "scale up"',
            '    elif desired < v["current"]:',
            '        action = "scale down"',
            '    else:',
            '        action = "no change"',
            '    print("{} -> {} ({})".format(v["current"], desired, action))'
          )
        }
      }
    ],
    quiz: {
      title: 'Module 7 quiz: Kubernetes',
      questions: [
        ['What is the smallest deployable unit in Kubernetes?', ['A node', 'A Pod', 'A Service', 'A cluster'], 1, 'A Pod wraps one or more containers.'],
        ['What does a Deployment do?', ['Stores images', 'Keeps a set number of identical Pods running and rolls out updates', 'Opens firewall ports', 'Gives a group of Pods one stable name and shares the traffic between them'], 1, 'Deployments manage replicas and rolling updates.'],
        ['Why do Pods need a Service?', ['Pods have no CPU', 'Pod addresses change; a Service gives a stable name and load-balancing', 'Pods cannot start until a Service has given them a CPU and memory limit', 'To run cron jobs'], 1, 'Services select Pods by label and route traffic to them.'],
        ['Where should a database password for a Pod be stored?', ['In the image', 'In a Kubernetes Secret', 'In a public ConfigMap', 'In the Pod name'], 1, 'Secrets are access-controlled and kept out of images.'],
        ['3 replicas run at 90% CPU with a 60% target. How many does the HPA want (min 2, max 10)?', ['3', '4', '5', '6'], 2, 'ceil(3 × 90 / 60) = ceil(4.5) = 5.'],
        ['Which command returns a Deployment to its previous version?', ['kubectl delete deploy', 'kubectl rollout undo deploy/<name>', 'kubectl apply --previous deploy/<name>', 'kubectl logs'], 1, 'Rollouts keep history so they can be undone.']
      ]
    },
    assignment: {
      title: 'Assignment 7: Run your app on Kubernetes', type: 'text_link', due_days: 48,
      instructions: L(
        'Using minikube, kind or Docker Desktop, deploy your application to Kubernetes with a Deployment (at least 2 replicas, resource requests and limits, a readiness probe), a Service and a ConfigMap or Secret for its settings.',
        'Scale it to 4 replicas, perform a rolling update to a new image tag, then roll back.',
        'Commit the manifests to a k8s/ folder in your repository. Submit the link and paste the output of `kubectl get deploy,pods,svc` and `kubectl rollout history` in the text box.'
      )
    }
  },

  /* ------------------------------------------------------------------ 8 */
  {
    title: 'Monitoring & Final Project', hours: 10,
    summary: 'Monitoring fundamentals and tools, then a complete practical deployment project and the final assessment.',
    objectives: [
      'Explain metrics, logs, traces and alerts, and the golden signals',
      'Describe how Prometheus collects metrics and Grafana visualises them',
      'Analyse logs to measure error rate and latency and decide when to alert',
      'Deliver an end-to-end DevOps project and pass the final assessment'
    ],
    lessons: [
      {
        title: 'Monitoring fundamentals', type: 'reading', minutes: 30,
        summary: 'What to watch in production and when to wake someone up.',
        content: L(
          '## Why monitor?',
          'Deploying is half the job; you must know whether the system is healthy and find problems before users do.',
          '',
          '## The three pillars of observability',
          '- **Metrics**: numbers over time (requests per second, CPU, error rate).',
          '- **Logs**: timestamped event records from applications and servers.',
          '- **Traces**: the path of one request through several services.',
          '',
          '## The four golden signals',
          '1. **Latency**: how long requests take.',
          '2. **Traffic**: how many requests arrive.',
          '3. **Errors**: the share of requests that fail (HTTP 5xx).',
          '4. **Saturation**: how full the system is (CPU, memory, disk).',
          '',
          '## Good alerts',
          'Alert on symptoms users feel (error rate above 5% for 5 minutes), not on every small spike. Every alert should be actionable and link to a runbook. Agree targets as **SLOs** (for example 99.9% of requests succeed each month).'
        )
      },
      {
        title: 'Basic DevOps monitoring tools: Prometheus and Grafana', type: 'video', minutes: 25, video: 'https://www.youtube.com/watch?v=h4Sl21AKiDg',
        summary: 'How Prometheus scrapes metrics, and how Grafana and Alertmanager use them.',
        content: L(
          '## Prometheus',
          '- Prometheus **pulls** (scrapes) metrics over HTTP from targets every few seconds and stores them as time series.',
          '- Applications expose `/metrics`; **exporters** do it for systems (node_exporter for Linux servers, cAdvisor for containers).',
          '- **PromQL** queries the data, for example `rate(http_requests_total{status=~"5.."}[5m])`.',
          '',
          '## Alertmanager',
          'Prometheus evaluates alert rules and sends firing alerts to **Alertmanager**, which groups them and notifies email, Slack or on-call tools.',
          '',
          '## Grafana',
          'Grafana builds dashboards from Prometheus (and CloudWatch, Loki for logs, and others). A typical service dashboard shows the four golden signals.',
          '',
          '## Other tools you will meet',
          'AWS CloudWatch (metrics, logs and alarms for AWS), the ELK/EFK stack and Loki for logs, and uptime checkers for external probes.'
        ),
        code: L(
          'groups:',
          '  - name: placement-web',
          '    rules:',
          '      - alert: HighErrorRate',
          '        expr: sum(rate(http_requests_total{status=~"5.."}[5m])) / sum(rate(http_requests_total[5m])) > 0.05',
          '        for: 5m',
          '        labels: { severity: page }',
          '        annotations:',
          '          summary: "More than 5% of requests are failing"'
        ),
        codeLanguage: 'yaml'
      },
      {
        title: 'Practical: log-based health monitor', type: 'practical', minutes: 30,
        summary: 'Turn raw access logs into golden-signal numbers and an alert decision.',
        content: L('## Activity', 'Write a monitor that reads access-log lines and reports traffic, error rate, latency and the slowest endpoint, then decides whether to alert.'),
        activity: {
          check: 'auto',
          instructions: L(
            'Each input line is "<METHOD> <path> <status> <latency>ms", for example "GET /api/drives 200 80ms".',
            'Print "Requests: <n>", "Error rate: <x.x>%" (5xx statuses only), "Average latency: <x.x> ms" and "Slowest endpoint: <path> (<x.x> ms)" using the highest average latency per path (if two tie, the alphabetically first path).',
            'Finally print "ALERT" when the error rate is above 5%, otherwise "OK". Skip empty lines.'
          ),
          starter: L('import sys', '', 'total = 0', 'errors = 0', 'latency_sum = 0', 'by_path = {}', 'for line in sys.stdin:', '    line = line.strip()', '    if not line:', '        continue', '    method, path, status, ms = line.split()', '    ms = int(ms.rstrip("ms"))', '    # update the counters', ''),
          stdin: 'GET /api/students 200 120ms\nGET /api/drives 200 80ms\nPOST /api/login 200 210ms\nGET /api/students 500 900ms\nGET /api/drives 200 95ms\nGET /api/reports 200 640ms\nPOST /api/login 401 60ms\nGET /api/students 200 150ms\nGET /api/reports 503 1200ms\nGET /api/drives 200 70ms\n',
          expected: 'Requests: 10\nError rate: 20.0%\nAverage latency: 352.5 ms\nSlowest endpoint: /api/reports (920.0 ms)\nALERT',
          solution: L(
            'import sys',
            'total = 0',
            'errors = 0',
            'latency_sum = 0',
            'by_path = {}',
            'for line in sys.stdin:',
            '    line = line.strip()',
            '    if not line:',
            '        continue',
            '    method, path, status, ms = line.split()',
            '    ms = int(ms.rstrip("ms"))',
            '    total += 1',
            '    latency_sum += ms',
            '    if int(status) >= 500:',
            '        errors += 1',
            '    by_path.setdefault(path, []).append(ms)',
            'print("Requests: " + str(total))',
            'print("Error rate: {:.1f}%".format(errors * 100 / total))',
            'print("Average latency: {:.1f} ms".format(latency_sum / total))',
            'slowest = max(sorted(by_path), key=lambda p: sum(by_path[p]) / len(by_path[p]))',
            'print("Slowest endpoint: {} ({:.1f} ms)".format(slowest, sum(by_path[slowest]) / len(by_path[slowest])))',
            'print("ALERT" if errors * 100 / total > 5 else "OK")'
          )
        }
      },
      {
        title: 'Practical deployment project: brief and walkthrough', type: 'video', minutes: 45, video: 'https://www.youtube.com/watch?v=j5Zsa_eOXeY',
        summary: 'Plan the final project that ties every module together.',
        content: L(
          '## Your final project',
          'You will take one application from code to a monitored deployment, using every tool from this course. The full brief and the requirements are on the course page under **Final practical project**; it opens once every module and quiz is complete.',
          '',
          '## Suggested plan (about 6 hours)',
          '1. Repository: app code, README, .gitignore, Conventional Commits, a feature branch merged through a pull request.',
          '2. Docker: Dockerfile and compose.yaml.',
          '3. CI/CD: Jenkinsfile with test, build, push and deploy stages.',
          '4. Cloud: run it on AWS EC2 (or Kubernetes on EC2/minikube) with artifacts in S3.',
          '5. Kubernetes: manifests with replicas, probes and a Service.',
          '6. Monitoring: Prometheus scraping the app or node_exporter, one Grafana dashboard and one alert rule.',
          '7. Documentation: an architecture diagram and a short demo video.',
          '',
          'The video is a long, complete DevOps course: use it to revise any part you found difficult.'
        )
      },
      {
        title: 'Final assessment: how it works', type: 'reading', minutes: 15,
        summary: 'What the final examination covers and how your certificate is issued.',
        content: L(
          '## The final examination',
          '- Twenty questions drawn at random from all eight modules, 45 minutes, a 70% pass mark and two attempts.',
          '- Answers are saved as you go and the examination is submitted automatically when time runs out.',
          '',
          '## Your certificate',
          'The certificate of completion (60 hours) is issued **automatically** — but only when the portal confirms that you have:',
          '- completed every lesson of all eight modules,',
          '- passed all eight module quizzes,',
          '- had all eight practical assignments approved by the Academy office,',
          '- had the final project approved, and',
          '- passed the final examination.',
          '',
          'It carries your name, the course title, the duration, the completion date, a unique certificate ID and a QR code that anyone can use to verify it. You can download it as a PDF from **My certificates** and it appears on your profile.'
        )
      }
    ],
    quiz: {
      title: 'Module 8 quiz: monitoring',
      questions: [
        ['Which of these is NOT one of the four golden signals?', ['Latency', 'Traffic', 'Number of developers', 'Saturation'], 2, 'The golden signals are latency, traffic, errors and saturation.'],
        ['How does Prometheus usually collect metrics?', ['Each application writes them into its SQL database', 'It scrapes /metrics endpoints over HTTP', 'It reads Git history', 'It uses FTP'], 1, 'Prometheus pulls metrics from its targets.'],
        ['What is Grafana mainly used for?', ['Building dashboards from metrics and logs', 'Collecting and storing metrics from servers', 'Storing Docker images', 'Managing DNS'], 0, 'Grafana visualises data from Prometheus and other sources.'],
        ['10 requests include 2 with status 500 and 1 with status 404. What is the error rate counting only 5xx?', ['10%', '20%', '30%', '2%'], 1, 'Only server errors (5xx) count: 2 of 10.'],
        ['Which alert is the most useful?', ['CPU touched 61% once', 'Error rate above 5% for 5 minutes', 'A user logged in', 'Disk has 900 GB free'], 1, 'Alert on sustained symptoms users feel.'],
        ['Which exporter exposes Linux server metrics to Prometheus?', ['node_exporter', 'kubectl', 'docker compose', 'jenkins-cli'], 0, 'node_exporter reports CPU, memory, disk and network.']
      ]
    },
    assignment: {
      title: 'Assignment 8: Monitoring dashboard and alert', type: 'text_link', due_days: 55,
      instructions: L(
        'Run Prometheus and Grafana (Docker Compose is fine) and monitor your application or a node_exporter on your server.',
        'Build a Grafana dashboard with at least three panels covering the golden signals, and write one Prometheus alert rule. Trigger the alert once on purpose.',
        'Submit a link to the configuration in your repository and, in the text box, describe the panels, paste the alert rule and explain how you triggered it.'
      )
    }
  }
];

/* -------------------------------------------------------- final exam */
const EXAM_QUESTIONS = [
  ['Which practice merges and tests every developer change automatically?', ['Continuous Integration', 'Waterfall', 'Manual QA', 'Code freeze'], 0, 'CI builds and tests each change.'],
  ['In the DevOps lifecycle, which stage watches production health?', ['Plan', 'Build', 'Monitor', 'Release'], 2, 'Monitoring feeds back into planning.'],
  ['Which Scrum event inspects and improves the team\'s process?', ['Sprint review', 'Retrospective', 'Daily stand-up', 'Backlog grooming'], 1, 'The retrospective improves how the team works.'],
  ['What does `chmod 640 report.txt` give the group?', ['Read and write', 'Read only', 'No access', 'Execute'], 1, '6 = rw- for the owner, 4 = r-- for the group, 0 for others.'],
  ['Which command counts lines containing "ERROR" in app.log?', ['grep "ERROR" app.log | wc -l', 'cat app.log > ERROR', 'grep "ERROR" app.log | sort | head -1', 'tail ERROR | head'], 0, 'grep filters, wc -l counts lines.'],
  ['In Bash, what does `set -e` do?', ['Enables echo', 'Stops the script when a command fails', 'Sets an environment variable', 'Prints every command before it is run'], 1, 'The script exits on the first failing command.'],
  ['Which cron entry runs a script every day at 02:00?', ['0 2 * * *', '2 0 * * *', '* * 2 * *', '0 0 2 * *'], 0, 'Minute 0, hour 2, every day.'],
  ['What does `git commit` record?', ['All changed files, staged or not', 'A snapshot of the staged changes', 'The remote URL', 'A new branch'], 1, 'Only staged changes go into the commit.'],
  ['Which command shows a compact branch graph of history?', ['git log --oneline --graph', 'git status -g', 'git diff --tree', 'git show-all'], 0, 'This is the quickest way to see history.'],
  ['What is the recommended way to get a feature into main on a team?', ['Merge it locally and push directly to main', 'Open a pull request for review and CI checks', 'Email the files', 'Rewrite main\'s history'], 1, 'PRs combine review and automated checks.'],
  ['Which Dockerfile instruction sets the base image?', ['RUN', 'FROM', 'CMD', 'EXPOSE'], 1, 'Every Dockerfile starts FROM a base image.'],
  ['Why should a Dockerfile pin `python:3.12-slim` instead of `python:latest`?', ['The latest tag can only be used with a paid account', 'Builds stay reproducible when a new version is released', 'Pinned tags are free', 'Docker requires it'], 1, '`latest` changes silently and can break builds.'],
  ['Which command shows the logs of a running container named web?', ['docker logs web', 'docker ps web', 'docker exec logs', 'docker compose web'], 0, 'Add -f to follow them.'],
  ['In Docker Compose, how does the web service reach the db service?', ['By its container IP only', 'By the service name "db" on the shared network', 'Through the public IP address of the host computer', 'It cannot'], 1, 'Compose creates a network where services resolve by name.'],
  ['What is a Jenkinsfile?', ['A Jenkins plugin', 'Pipeline as code stored in the repository', 'The log file of the last pipeline run', 'A Docker image'], 1, 'It defines the pipeline\'s stages and steps.'],
  ['In a pipeline the Test stage fails. What happens to the Deploy stage?', ['It deploys anyway', 'It is skipped', 'It runs twice', 'It deploys the previous commit'], 1, 'A failing stage stops the pipeline.'],
  ['How should Jenkins use registry credentials?', ['From the credentials store via withCredentials', 'Typed in the Jenkinsfile', 'From a text file in the Git repository', 'Saved in README.md'], 0, 'Secrets stay masked and out of Git.'],
  ['What does a webhook from GitHub to Jenkins do?', ['Deletes old builds', 'Triggers a build when code is pushed', 'Copies the build results back to GitHub', 'Creates users'], 1, 'Push events start the pipeline immediately.'],
  ['Which AWS service stores objects such as backups and build artifacts?', ['EC2', 'S3', 'VPC', 'Route 53'], 1, 'S3 is object storage.'],
  ['What controls which network traffic can reach an EC2 instance?', ['An IAM policy', 'A security group', 'An S3 bucket policy', 'An AMI'], 1, 'Security groups are instance-level firewalls.'],
  ['Why deploy across two availability zones?', ['It is cheaper', 'The application survives the failure of one data centre', 'Each user request is processed twice for better accuracy', 'To use more IP addresses'], 1, 'AZs are isolated from each other.'],
  ['Which is a valid S3 bucket name?', ['My_Bucket', 'meskc-devops-artifacts', '192.168.1.1', '-logs'], 1, 'Lowercase letters, digits, dots and hyphens; starts and ends with a letter or digit.'],
  ['Which Kubernetes object keeps a set number of Pod replicas running?', ['Service', 'Deployment', 'ConfigMap', 'Namespace'], 1, 'Deployments manage replicas and updates.'],
  ['Which Kubernetes component stores the cluster state?', ['kubelet', 'etcd', 'kube-proxy', 'Docker Hub'], 1, 'etcd is the cluster database.'],
  ['4 replicas run at 30% CPU with a 60% target (min 2). What does the HPA choose?', ['1', '2', '4', '8'], 1, 'ceil(4 × 30 / 60) = 2, which is within the limits.'],
  ['Which probe tells Kubernetes a Pod is ready to receive traffic?', ['Liveness probe', 'Readiness probe', 'Startup script', 'Init container'], 1, 'Readiness controls whether the Service sends traffic.'],
  ['Which of these is a monitoring "golden signal"?', ['Error rate', 'Number of commits', 'Office temperature', 'Image size'], 0, 'Latency, traffic, errors and saturation.'],
  ['What does Prometheus Alertmanager do?', ['Scrapes metrics', 'Groups firing alerts and sends notifications', 'Collects metrics from all the running services', 'Builds images'], 1, 'Prometheus evaluates rules; Alertmanager notifies.'],
  ['Which tool is used to build monitoring dashboards?', ['Grafana', 'Git', 'Bash', 'Maven'], 0, 'Grafana visualises metrics and logs.'],
  ['What is the main benefit of Infrastructure as Code?', ['Servers repair themselves without monitoring or backups', 'Environments can be recreated exactly and reviewed like code', 'It removes the need for testing', 'It only works on Windows'], 1, 'Infrastructure becomes versioned, reviewable files.']
];

/* ------------------------------------------------------ final project */
const PROJECT = {
  title: 'End-to-End DevOps Deployment of a Web Application',
  brief: L(
    'Take one web application (your own or a small open-source app) from source code to a monitored, automatically deployed service, using every part of this course.',
    'The project must show the full DevOps loop: version control with reviewed changes, a container image, an automated CI/CD pipeline, deployment to the cloud (AWS) or a Kubernetes cluster, and monitoring with at least one working alert.',
    'Publish everything in one public GitHub repository with a README that explains the architecture, how to run it and how the pipeline works. Add a 3 to 5 minute demo video link showing a commit flowing through the pipeline to the running application. Never commit keys or passwords.'
  ),
  requirements: [
    'GitHub repository with README, .gitignore, Conventional Commit messages and at least one merged pull request',
    'Dockerfile following good practice (pinned base image, cached dependency layer, non-root user) and a compose.yaml',
    'Jenkinsfile with checkout, test, build image, push and deploy stages; deploy only from main; secrets from the credentials store',
    'Deployment on AWS EC2 (with a restricted security group) and artifacts or backups in a private S3 bucket — or Kubernetes manifests (Deployment with 2+ replicas and probes, Service, ConfigMap/Secret)',
    'Monitoring with Prometheus and a Grafana dashboard showing the golden signals, plus at least one alert rule',
    'An architecture diagram and a short write-up of problems faced and how you solved them',
    'A demo video link showing a code change going through the pipeline to the live application'
  ]
};

/* --------------------------------------------------------- study notes */
/** PDF study notes for one module, built from its own lessons. */
function studyNotesPdf(module, index) {
  const pdf = new PdfBuilder();
  // The PDF fonts are plain Latin; spell out the few symbols the notes use.
  const t = (s) => String(s || '').replace(/→/g, '->').replace(/×/g, 'x').replace(/÷/g, '/');
  const navy = [0.071, 0.204, 0.353];
  const teal = [0.051, 0.471, 0.443];
  pdf.fillRect(0, pdf.height - 110, pdf.width, 110, navy);
  pdf.drawText('MESKC SKILL ACADEMY  |  STUDY NOTES', pdf.margin, pdf.height - 38, { font: 'F2', size: 9, rgb: [0.72, 0.86, 1] });
  pdf.drawText(COURSE.title, pdf.margin, pdf.height - 58, { font: 'F1', size: 10.5, rgb: [0.9, 0.95, 1] });
  pdf.drawText(`Module ${index}: ${module.title}`, pdf.margin, pdf.height - 84, { font: 'F2', size: 18, rgb: [1, 1, 1] });
  pdf.drawText(`${module.hours} hours  |  ${module.lessons.length} lessons  |  M.E.S Kalladi College (Autonomous), Mannarkkad`, pdf.margin, pdf.height - 100, { font: 'F1', size: 8.5, rgb: [0.78, 0.86, 0.95] });
  pdf.y = pdf.height - 136;

  pdf.addSectionTitle('About this module', teal);
  pdf.addParagraph(t(module.summary), { size: 10, leading: 14 });
  pdf.y -= 4;
  pdf.addSectionTitle('Learning objectives', teal);
  module.objectives.forEach(o => pdf.addParagraph(`-  ${t(o)}`, { size: 9.8, leading: 13.5 }));

  const codeLines = (code) => {
    pdf.y -= 2;
    for (const raw of String(code).split('\n')) {
      const chunks = raw.length ? raw.match(/.{1,92}/g) : [''];
      for (const c of chunks) {
        pdf.ensureSpace(12);
        pdf.drawText(c, pdf.margin + 8, pdf.y, { font: 'F4', size: 8.2, rgb: [0.15, 0.2, 0.3] });
        pdf.y -= 11;
      }
    }
    pdf.y -= 4;
  };

  module.lessons.forEach((l, li) => {
    pdf.y -= 6;
    pdf.addSectionTitle(`Lesson ${index}.${li + 1}  ${l.title}`, navy);
    if (l.video) pdf.addParagraph(`Video lesson: ${l.video}`, { font: 'F3', size: 8.8, leading: 12, rgb: [0.3, 0.36, 0.45] });
    const lines = t(l.content).split('\n');
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (/^```/.test(line)) {
        const body = [];
        i++;
        while (i < lines.length && !/^```/.test(lines[i])) body.push(lines[i++]);
        codeLines(body.join('\n'));
        continue;
      }
      const plain = line.replace(/\*\*/g, '').replace(/`/g, '');
      const h = plain.match(/^#{2,4}\s+(.*)$/);
      if (h) { pdf.y -= 3; pdf.addParagraph(h[1], { font: 'F2', size: 10.5, leading: 15, rgb: navy }); continue; }
      if (/^\s*-\s+/.test(plain)) { pdf.addParagraph(`-  ${plain.replace(/^\s*-\s+/, '')}`, { size: 9.6, leading: 13.2, x: pdf.margin + 6, maxWidth: 495 }); continue; }
      if (!plain.trim()) { pdf.y -= 4; continue; }
      pdf.addParagraph(plain, { size: 9.8, leading: 13.6 });
    }
    if (l.code) { pdf.addParagraph('Example', { font: 'F2', size: 9, leading: 13, rgb: teal }); codeLines(l.code); }
    if (l.activity) {
      pdf.addParagraph('Practical activity (do it in the portal)', { font: 'F2', size: 9.5, leading: 14, rgb: teal });
      pdf.addParagraph(t(l.activity.instructions), { size: 9.4, leading: 13 });
    }
  });

  pdf.y -= 8;
  pdf.addSectionTitle('Assignment', teal);
  pdf.addParagraph(module.assignment.title, { font: 'F2', size: 10, leading: 14 });
  pdf.addParagraph(t(module.assignment.instructions), { size: 9.6, leading: 13.4 });
  return pdf.build();
}

/* ------------------------------------------------------------- seeding */
function ensureDevopsSeeded() {
  if (db.prepare('SELECT 1 FROM courses WHERE code = ?').get(CODE)) return false;
  // Seeded once already (and since renamed or deleted by staff): never re-create.
  if (db.prepare("SELECT 1 FROM course_activity_logs WHERE action = 'academy_course_seeded' AND details_json LIKE ?").get(`%"${CODE}"%`)) return false;
  const author = db.prepare("SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1").get()?.id || null;
  const written = [];

  try {
    db.transaction(() => {
      const courseId = db.prepare(`
        INSERT INTO courses (code, title, subtitle, description, level, category, duration_hours, outcomes_json, prerequisites, accent,
                             status, open_enrollment, sequential_modules, project_title, project_brief, project_requirements_json,
                             project_max_marks, project_pass_marks, signatory_name, signatory_title, coordinator_title,
                             certificate_template, auto_issue_certificate, course_type, delivery_mode, target_audience, tech_stack_json,
                             created_by, updated_by)
        VALUES (@code, @title, @subtitle, @description, @level, @category, @hours, @outcomes, @prereq, @accent,
                'published', 1, 1, @ptitle, @pbrief, @preqs, 100, 60, 'Principal', 'M.E.S Kalladi College (Autonomous), Mannarkkad',
                'Coordinator, MESKC Skill Academy', 'academic', 1, @ctype, @delivery, @audience, @tech, @author, @author)
      `).run({
        code: COURSE.code, title: COURSE.title, subtitle: COURSE.subtitle, description: COURSE.description, level: COURSE.level,
        category: COURSE.category, hours: COURSE.hours, outcomes: JSON.stringify(COURSE.outcomes), prereq: COURSE.prerequisites,
        accent: COURSE.accent, ptitle: PROJECT.title, pbrief: PROJECT.brief, preqs: JSON.stringify(PROJECT.requirements),
        ctype: COURSE.course_type, delivery: COURSE.delivery_mode, audience: COURSE.target_audience, tech: JSON.stringify(COURSE.tech), author
      }).lastInsertRowid;

      const addModule = db.prepare('INSERT INTO course_modules (course_id, title, summary, objectives_json, duration_hours, sort_order) VALUES (?, ?, ?, ?, ?, ?)');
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
      const addMaterial = db.prepare(`
        INSERT INTO course_materials (course_id, module_id, title, description, kind, file_name, original_name, mime_type, size_bytes, sort_order, uploaded_by)
        VALUES (?, ?, ?, ?, 'pdf', ?, ?, 'application/pdf', ?, 1, ?)
      `);

      MODULES.forEach((m, mi) => {
        const moduleId = addModule.run(courseId, m.title, m.summary, JSON.stringify(m.objectives), m.hours, mi + 1).lastInsertRowid;
        m.lessons.forEach((l, li) => {
          addLesson.run({
            module_id: moduleId, course_id: courseId, title: l.title, type: l.type, summary: l.summary, content: l.content,
            code: l.code || '', lang: l.codeLanguage || 'python', video: l.video || '', minutes: l.minutes,
            check: l.activity ? l.activity.check : 'none', instructions: l.activity?.instructions || '', starter: l.activity?.starter || '',
            stdin: l.activity?.stdin || '', expected: l.activity?.expected || '', sort: li + 1
          });
        });
        const quizId = addQuiz.run(courseId, moduleId, m.quiz.title,
          'Answer every question. You need 60% to pass and you have three attempts. The quiz opens once you finish the module\'s lessons.').lastInsertRowid;
        m.quiz.questions.forEach(([text, options, correct, why], qi) => {
          addQuestion.run(quizId, null, text, JSON.stringify(options), correct, 1, why, qi < 3 ? 'Easy' : 'Medium', qi + 1);
        });
        addAssignment.run(courseId, moduleId, m.assignment.title, m.assignment.instructions, m.assignment.type, m.assignment.due_days, mi + 1);

        const pdf = studyNotesPdf(m, mi + 1);
        const file = storeBuffer(courseId, '.pdf', pdf);
        written.push(file);
        addMaterial.run(courseId, moduleId, `Module ${mi + 1} study notes – ${m.title}`,
          'Every lesson of this module in one printable PDF, with the code examples, the practical and the assignment.',
          file, `DEVOPS01-module-${mi + 1}-notes.pdf`, pdf.length, author);
      });

      const examId = db.prepare(`
        INSERT INTO course_final_exams (course_id, title, instructions, pass_pct, max_attempts, time_limit_minutes, questions_per_attempt, shuffle_questions)
        VALUES (?, ?, ?, 70, 2, 45, 20, 1)
      `).run(courseId, 'DevOps Engineering final assessment',
        'Twenty questions drawn from all eight modules, 45 minutes, one attempt at a time. You need 70% to pass and you have two attempts. Your answers are saved as you go; the assessment is submitted automatically when time runs out.').lastInsertRowid;
      EXAM_QUESTIONS.forEach(([text, options, correct, why], qi) => {
        addQuestion.run(null, examId, text, JSON.stringify(options), correct, 1, why, qi % 3 === 0 ? 'Easy' : qi % 3 === 1 ? 'Medium' : 'Hard', qi + 1);
      });

      db.prepare(`
        INSERT INTO course_activity_logs (course_id, actor_id, actor_role, action, entity_type, entity_id, summary, details_json)
        VALUES (?, NULL, 'system', 'academy_course_seeded', 'course', ?, ?, ?)
      `).run(courseId, courseId, `Created the Skill Academy course: ${COURSE.title}`, JSON.stringify({ code: CODE }));
    })();
  } catch (e) {
    // Nothing was saved, so remove the study-notes files written so far.
    const { removeFile } = require('./utils/academyMaterials');
    written.forEach(removeFile);
    throw e;
  }
  return true;
}

if (require.main === module) {
  console.log(ensureDevopsSeeded() ? `Skill Academy course ${CODE} created.` : `Course ${CODE} already exists (or was seeded before); nothing changed.`);
}

module.exports = { ensureDevopsSeeded, CODE, COURSE, MODULES, EXAM_QUESTIONS, PROJECT };
