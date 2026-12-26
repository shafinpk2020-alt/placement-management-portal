'use strict';
/* ==========================================================================
   MESKC Skill Academy — "Cyber Security – Professional Training"
   (code CYBER01, 60 hours, 8 modules)

   A defensive course: every hands-on task uses the student's own machine, a
   practice lab or sample data. Added once at start by utils/courseSeeder.js;
   never re-created after staff edit, rename or delete it. Practicals run as
   Python 3. Each `solution` is a reference answer for qa/new-courses.test.js
   and is not stored.
   ========================================================================== */
const { seedCourse } = require('./utils/courseSeeder');

const CODE = 'CYBER01';
const L = (...lines) => lines.join('\n');
const READ_LINES = L('import sys', '', 'lines = [l.strip() for l in sys.stdin if l.strip()]');

const COURSE = {
  code: CODE,
  title: 'Cyber Security – Professional Training',
  subtitle: 'Networks, Linux, cryptography, web security, ethical hacking and incident response — learn to protect real systems',
  category: 'Cyber Security',
  level: 'Beginner to Intermediate',
  hours: 60,
  course_type: 'Professional Skill Development',
  delivery_mode: 'Online',
  target_audience: 'BCA, BSc Computer Science, MCA and other IT students',
  tech: ['security', 'network', 'linux', 'cryptography', 'python', 'bash', 'sql', 'monitoring', 'cloud'],
  accent: 'rose',
  description: L(
    'Every organisation that uses computers needs people who can protect them. This 60-hour professional programme teaches how attacks work, how to stop them, and how to respond when something goes wrong.',
    '',
    'You start with the principles of security, risk and Indian cyber law. You then learn how networks, Linux and Windows systems are attacked and hardened, how cryptography protects data and passwords, and how to find and fix the common weaknesses of web applications. The last modules cover malware and phishing, ethical hacking with permission, and the daily work of a security operations centre.',
    '',
    'Every module combines video lessons, written notes, downloadable PDF study notes, a Python practical checked by the portal, a module quiz and an assignment reviewed by the Academy office. A final security assessment project and a final examination lead to a verifiable certificate of completion.',
    '',
    'All hands-on work is done on your own computer, in a practice lab or with sample data. Testing a system without written permission is a crime.'
  ),
  outcomes: [
    'Explain confidentiality, integrity and availability, and rate risks',
    'Read network traffic and design simple firewall rules',
    'Harden Linux and Windows computers and read their security logs',
    'Choose encryption, hashing and password protection correctly',
    'Find and fix common web weaknesses from the OWASP Top 10',
    'Recognise malware, phishing and social engineering, and reduce their impact',
    'Carry out an authorised vulnerability assessment and write a clear report',
    'Investigate alerts and follow an incident response process'
  ],
  prerequisites: 'Basic computer skills. Some knowledge of networks and of Python helps but is not required. A laptop or lab computer with 8 GB of memory is recommended for the virtual practice lab. Designed for BCA, BSc Computer Science, MCA and other IT students.'
};

const MODULES = [
  /* ------------------------------------------------------------------ 1 */
  {
    title: 'Introduction to Cyber Security', hours: 5,
    summary: 'Why security matters, the CIA triad, threats and risk, the law, ethics and careers.',
    objectives: [
      'Explain the CIA triad with everyday examples',
      'Tell apart threat, vulnerability, risk and control',
      'Rate and prioritise risks',
      'State the main Indian cyber laws and the rules of ethical work'
    ],
    lessons: [
      {
        title: 'What is cyber security?', type: 'video', minutes: 25, video: 'https://www.youtube.com/watch?v=inWWhr5tnEA',
        summary: 'What we protect, who attacks, and the jobs in the field.',
        content: L(
          '## What we protect',
          'Cyber security protects **people, data, devices and services** from misuse. It is about people and processes as much as technology.',
          '',
          '## Who attacks, and why',
          '- **Criminals**: money, through fraud, ransomware and stolen data.',
          '- **Insiders**: anger, profit, or simply a mistake.',
          '- **State-supported groups**: spying and disruption.',
          '- **Hacktivists**: a political message.',
          '- **Beginners using ready-made tools**: curiosity or fame.',
          '',
          '## Defence in depth',
          'No single protection is perfect, so use several layers: training, updates, multi-factor authentication, firewalls, monitoring and backups. When one layer fails, the next one helps.',
          '',
          '## Careers',
          'Common first jobs are SOC analyst, IT support with security duties, junior penetration tester, and governance, risk and compliance (GRC) analyst. Employers value networking, Linux, clear writing and practice in labs.'
        )
      },
      {
        title: 'The CIA triad and access control', type: 'video', minutes: 25, video: 'https://www.youtube.com/watch?v=SBcDGb9l6yo',
        summary: 'Confidentiality, integrity and availability, and the AAA model.',
        content: L(
          '## The CIA triad',
          '- **Confidentiality**: only the right people can see the data. Controls: encryption, permissions.',
          '- **Integrity**: the data is correct and has not been changed secretly. Controls: hashes, digital signatures, audit logs.',
          '- **Availability**: the service works when it is needed. Controls: backups, spare servers, protection against overload.',
          '',
          '## Example: an examination results system',
          'A student reading another student\'s marks breaks confidentiality. Changing a mark breaks integrity. A crash on results day breaks availability.',
          '',
          '## AAA',
          '- **Authentication**: prove who you are.',
          '- **Authorisation**: what you may do.',
          '- **Accounting**: a record of what you did.',
          '',
          '## Authentication factors',
          'Something you **know** (password), **have** (phone, security key) or **are** (fingerprint). Multi-factor authentication (MFA) needs two **different** kinds; a password plus a PIN is still one kind.',
          '',
          '## Least privilege',
          'Give each person and program only the access the work needs, and remove it when the work ends.'
        )
      },
      {
        title: 'Risk, law and ethics', type: 'reading', minutes: 40,
        summary: 'The words professionals use, Indian cyber law, and working with permission.',
        content: L(
          '## Four words to keep apart',
          '- A **vulnerability** is a weakness (an old web server).',
          '- A **threat** is something that could use it (a criminal group).',
          '- A **risk** is the chance and the damage together: likelihood x impact.',
          '- A **control** reduces the risk (installing the update).',
          '',
          '## Four ways to treat a risk',
          '**Reduce** it with controls, **avoid** it by stopping the activity, **transfer** it (insurance, a contract), or **accept** it in writing.',
          '',
          '## Law in India',
          '- The **Information Technology Act, 2000** covers unauthorised access and damage (section 43), computer-related offences (section 66), identity theft (66C) and cheating by personation online (66D).',
          '- The **CERT-In directions of 2022** require organisations to report listed cyber incidents within **6 hours** of noticing them.',
          '- The **Digital Personal Data Protection Act, 2023** sets duties for those who handle personal data.',
          '- Victims of online financial fraud can call **1930** or report at `cybercrime.gov.in`. Report quickly: it improves the chance of stopping the money.',
          'This is a summary for study, not legal advice. Laws and rules change, so check the current text.',
          '',
          '## Ethics',
          'Before any security test you need **written permission** that names the systems, the dates and the methods. Without it, even a harmless scan can be an offence. Report weaknesses privately, and give the owner time to fix them.'
        )
      },
      {
        title: 'Practical: risk register', type: 'practical', minutes: 30,
        summary: 'Score risks and put them in order.',
        content: L('## Activity', 'Security teams have more problems than time, so they rank them. Write a program that turns a list of risks into a sorted risk register.', '', 'New to Python? `line.split(",")` splits text at commas, `int("4")` makes a number, and `print(...)` writes a line. The starter code already reads the input.'),
        activity: {
          check: 'auto', language: 'python',
          instructions: L(
            'Each input line is "<risk>,<likelihood 1-5>,<impact 1-5>".',
            'The score is likelihood x impact. The rating is High for 15 or more, Medium for 8 to 14, and Low below 8.',
            'Print "<score> <rating>: <risk>" from the highest score to the lowest. For equal scores, use alphabetical order.'
          ),
          starter: L(READ_LINES, '', 'risks = []', 'for line in lines:', '    name, likelihood, impact = line.split(",")', '    # work out the score and add it to the list', '', '# sort the list, then print each risk', ''),
          stdin: 'Phishing email,5,4\nLaptop theft,3,3\nFlood in server room,1,5\nWeak passwords,4,4\nBackup not tested,3,3\n',
          expected: '20 High: Phishing email\n16 High: Weak passwords\n9 Medium: Backup not tested\n9 Medium: Laptop theft\n5 Low: Flood in server room',
          solution: L(READ_LINES, 'risks = []', 'for line in lines:', '    name, likelihood, impact = line.split(",")', '    risks.append((int(likelihood) * int(impact), name))',
            'for score, name in sorted(risks, key=lambda r: (-r[0], r[1])):', '    rating = "High" if score >= 15 else "Medium" if score >= 8 else "Low"', '    print("{} {}: {}".format(score, rating, name))')
        }
      }
    ],
    quiz: {
      title: 'Module 1 quiz: security foundations',
      questions: [
        ['Somebody secretly changes a mark in the results database. Which part of the CIA triad is broken?', ['Confidentiality', 'Availability', 'Integrity', 'Authentication'], 2, 'Integrity means the data is correct and unchanged.'],
        ['Which pair is real multi-factor authentication?', ['Password and the answer to a secret question', 'Password and a code from a phone app', 'Two passwords', 'Fingerprint and face'], 1, 'The factors must be of different kinds.'],
        ['What is a vulnerability?', ['A weakness that could be used', 'A person who attacks', 'The damage that an attack has caused', 'A security tool'], 0, 'A threat uses a vulnerability.'],
        ['Buying cyber insurance is an example of...', ['Avoiding the risk', 'Accepting the risk', 'Ignoring the risk', 'Transferring the risk'], 3, 'Part of the financial loss moves to the insurer.'],
        ['What must you have before testing a system you do not own?', ['A fast computer', 'Written permission that states the scope', 'A certificate', 'A certificate in ethical hacking and a lawyer'], 1, 'Without it the test may be an offence.'],
        ['What does least privilege mean?', ['Everyone is an administrator', 'Each new account starts with administrator access', 'Each account has only the access it needs', 'Passwords are short'], 2, 'It limits the damage when an account is stolen.']
      ]
    },
    assignment: {
      title: 'Assignment 1: Risk assessment of a small organisation', type: 'text', due_days: 7,
      instructions: L(
        'Choose a small organisation you know, such as a shop, a clinic or a college department. Do not scan or test its systems; use only what you can observe or ask about, and do not name it.',
        'List five things worth protecting and at least eight risks. For each risk give the likelihood and the impact (1-5) with a reason, the part of the CIA triad affected, and one control.',
        'Finish with the three actions you would take first and why. At least 400 words.'
      )
    }
  },

  /* ------------------------------------------------------------------ 2 */
  {
    title: 'Networking for Security', hours: 8,
    summary: 'The OSI and TCP/IP models, ports and protocols, packet capture, firewalls and network attacks.',
    objectives: [
      'Describe the OSI layers, IP addresses, ports and the TCP handshake',
      'Read a packet capture in Wireshark',
      'Write firewall rules that deny by default',
      'Recognise common network attacks and their defences'
    ],
    lessons: [
      {
        title: 'Network models, addresses and ports', type: 'video', minutes: 40, video: 'https://www.youtube.com/watch?v=vv4y_uOneC0',
        summary: 'How data travels, and the vocabulary every analyst needs.',
        content: L(
          '## The OSI model',
          '7 Application, 6 Presentation, 5 Session, 4 Transport, 3 Network, 2 Data link, 1 Physical. Security work names the layer: a MAC address belongs to layer 2, an IP address to layer 3, a port to layer 4 and HTTP to layer 7.',
          '',
          '## IP addresses',
          'Private ranges are 10.0.0.0/8, 172.16.0.0/12 and 192.168.0.0/16; they are not routed on the internet. The number after the slash counts the network bits: a /24 has 256 addresses, of which 254 can be used by devices.',
          '',
          '## TCP and UDP',
          'TCP opens a connection with a three-step handshake (**SYN, SYN-ACK, ACK**) and checks delivery. UDP sends without a connection: it is quick, and is used for DNS and calls.',
          '',
          '## Ports to remember',
          '- 22 SSH, 25 SMTP, 53 DNS, 80 HTTP, 443 HTTPS',
          '- 445 SMB (Windows file sharing), 3306 MySQL, 3389 Remote Desktop',
          '- 21 FTP and 23 Telnet send passwords unprotected; replace them with SFTP and SSH.'
        ),
        code: L('ip addr                      # my addresses (Windows: ipconfig /all)', 'ss -tulpn                    # which programs are listening (Windows: netstat -ano)', 'nslookup meskc.ac.in         # ask DNS for an address', 'traceroute meskc.ac.in       # the path to a server (Windows: tracert)'),
        codeLanguage: 'bash'
      },
      {
        title: 'Seeing traffic with Wireshark', type: 'video', minutes: 35, video: 'https://www.youtube.com/watch?v=lb1Dw0elw0Q',
        summary: 'Capture packets on your own machine and find what matters.',
        content: L(
          '## What Wireshark shows',
          'Wireshark records packets and explains every layer of them. It shows why plain HTTP is unsafe: the content can be read. With HTTPS you see only the addresses, sizes and times, and often the name of the site.',
          '',
          '## Useful display filters',
          '- `ip.addr == 192.168.1.10` traffic of one device',
          '- `tcp.port == 443`, `dns`, `http`',
          '- `tcp.flags.syn == 1 && tcp.flags.ack == 0` new connection attempts',
          'Right-click a packet and choose **Follow > TCP Stream** to read a whole conversation.',
          '',
          '## What looks suspicious?',
          '- One device trying many ports or many addresses in a short time (scanning).',
          '- A regular small connection to an unknown server, for example every 60 seconds (beaconing).',
          '- Very long or very many DNS names (data hidden in DNS).',
          '',
          '## Permission',
          'Capture only on your own device or on a network whose owner agreed. Captures contain private information, so store them safely and delete them after use.'
        )
      },
      {
        title: 'Firewalls and network defences', type: 'video', minutes: 30, video: 'https://www.youtube.com/watch?v=kDEX1HXybrU',
        summary: 'Rules, network zones, VPN, IDS and IPS.',
        content: L(
          '## Firewall rules',
          'A firewall compares traffic with a list of rules **from top to bottom**, and the first match decides. End with **deny everything else**. A broad rule placed too high makes the rules below it useless.',
          '',
          '## Zones',
          'Separate the network into zones. Public servers go into a **DMZ**, and office computers, servers, cameras and guest Wi-Fi are kept apart. An attacker who enters one zone should not reach the others.',
          '',
          '## Other tools',
          '- **IDS** detects and warns; **IPS** also blocks.',
          '- **VPN** encrypts traffic between a device and the organisation.',
          '- **WAF** protects web applications at layer 7.',
          '- **Zero trust** checks every request, even one from inside the network.',
          '',
          '## Common attacks and defences',
          '- **ARP spoofing** (pretending to be the router): switch protection, HTTPS.',
          '- **DNS spoofing**: DNSSEC, encrypted DNS.',
          '- **Denial of service**: a content delivery network, rate limits, help from the provider.',
          '- **False Wi-Fi access point**: certificate-based Wi-Fi sign-in, a VPN.'
        ),
        code: L('# Linux host firewall with ufw (try this in your own virtual machine)', 'sudo ufw default deny incoming', 'sudo ufw default allow outgoing', 'sudo ufw allow from 192.168.10.0/24 to any port 22 proto tcp', 'sudo ufw allow 443/tcp', 'sudo ufw enable', 'sudo ufw status numbered'),
        codeLanguage: 'bash'
      },
      {
        title: 'Practical: firewall simulator', type: 'practical', minutes: 45,
        summary: 'Apply rules in order, exactly as a firewall does.',
        content: L('## Activity', 'Write a program that reads firewall rules and packets and decides what happens to each packet.', '', 'The `ipaddress` module does the difficult part: `ipaddress.ip_address("10.0.0.5") in ipaddress.ip_network("10.0.0.0/24")` is `True`.'),
        activity: {
          check: 'auto', language: 'python',
          instructions: L(
            'Rule lines are "rule <allow|deny> <network or any> <port or any>". Packet lines are "packet <source IP> <port>" and come after the rules.',
            'Rules are numbered from 1. For each packet the first rule whose network and port both match decides.',
            'Print "<IP>:<port> ALLOW (rule <n>)" or "<IP>:<port> DENY (rule <n>)". If no rule matches print "<IP>:<port> DENY (default)".'
          ),
          starter: L('import ipaddress', READ_LINES, '', 'rules = []', 'for line in lines:', '    parts = line.split()', '    if parts[0] == "rule":', '        rules.append(parts[1:])', '    else:', '        ip, port = parts[1], parts[2]', '        # find the first matching rule', ''),
          stdin: 'rule allow 192.168.10.0/24 22\nrule deny 192.168.0.0/16 any\nrule allow any 443\nrule allow any 80\npacket 192.168.10.5 22\npacket 192.168.20.5 22\npacket 192.168.10.5 443\npacket 203.0.113.9 443\npacket 203.0.113.9 22\npacket 198.51.100.7 80\n',
          expected: '192.168.10.5:22 ALLOW (rule 1)\n192.168.20.5:22 DENY (rule 2)\n192.168.10.5:443 DENY (rule 2)\n203.0.113.9:443 ALLOW (rule 3)\n203.0.113.9:22 DENY (default)\n198.51.100.7:80 ALLOW (rule 4)',
          solution: L('import ipaddress', READ_LINES, 'rules = []', 'for line in lines:', '    parts = line.split()', '    if parts[0] == "rule":', '        rules.append(parts[1:])', '        continue', '    ip, port = parts[1], parts[2]', '    result = "DENY (default)"',
            '    for n, (action, net, rule_port) in enumerate(rules, 1):', '        net_ok = net == "any" or ipaddress.ip_address(ip) in ipaddress.ip_network(net)', '        if net_ok and rule_port in ("any", port):', '            result = "{} (rule {})".format(action.upper(), n)', '            break', '    print("{}:{} {}".format(ip, port, result))')
        }
      }
    ],
    quiz: {
      title: 'Module 2 quiz: network security',
      questions: [
        ['At which OSI layer do IP addresses work?', ['Layer 2', 'Layer 3', 'Layer 4', 'Layer 7'], 1, 'Layer 3 is the network layer.'],
        ['What is the correct order of the TCP handshake?', ['ACK, SYN, SYN-ACK', 'SYN, ACK, SYN-ACK', 'SYN, SYN-ACK, ACK', 'SYN-ACK, SYN, ACK'], 2, 'The client starts with SYN.'],
        ['Which port does HTTPS normally use?', ['443', '80', '22', '3389'], 0, '80 is HTTP, 22 is SSH and 3389 is Remote Desktop.'],
        ['How does a firewall usually process its rules?', ['All rules vote', 'From top to bottom; the last match decides', 'At random', 'From top to bottom; the first match decides'], 3, 'So the order of rules matters.'],
        ['What is the difference between IDS and IPS?', ['None', 'An IPS can also block traffic', 'An IDS encrypts traffic', 'An IDS can also block traffic on its own'], 1, 'An IDS only detects and warns.'],
        ['Which address is private?', ['8.8.8.8', '203.0.113.9', '172.20.5.1', '172.32.0.1'], 2, 'The range 172.16.0.0/12 runs from 172.16.0.0 to 172.31.255.255.']
      ]
    },
    assignment: {
      title: 'Assignment 2: Capture and explain your own traffic', type: 'text_link', due_days: 14,
      instructions: L(
        'On your own computer, use Wireshark to capture one minute of traffic while you open a website.',
        'Find and explain, with screenshots: a DNS query and its answer, the three packets of a TCP handshake, and the start of a TLS connection. State which information an observer on the same network could still see.',
        'Then design a firewall rule table (at least six rules) for a small office with a public web server. Submit a link to your document, and remove private details from the screenshots.'
      )
    }
  },

  /* ------------------------------------------------------------------ 3 */
  {
    title: 'Linux, Windows & System Hardening', hours: 7,
    summary: 'The command line for security work, permissions, updates, hardening and reading logs.',
    objectives: [
      'Set up a safe practice lab with virtual machines',
      'Use Linux commands to inspect users, processes and files',
      'Harden a Linux or Windows computer with a checklist',
      'Find attacks in sign-in logs'
    ],
    lessons: [
      {
        title: 'Linux for security work', type: 'video', minutes: 40, video: 'https://www.youtube.com/watch?v=VbEx7B_PTOE',
        summary: 'Your practice lab and the commands analysts use.',
        content: L(
          '## Build a safe lab',
          'Install VirtualBox, then create one Ubuntu or Kali Linux machine and one practice target. Use a **host-only** or internal network for the target, so that it cannot be reached from outside. Take a **snapshot** before each experiment and return to it afterwards.',
          '',
          '## Look around a system',
          '- `whoami`, `id`: who am I, and in which groups?',
          '- `ps aux`, `top`: running programs',
          '- `ss -tulpn`: programs waiting for connections',
          '- `last`, `who`: recent and current sign-ins',
          '- `find / -perm -4000 -type f 2>/dev/null`: programs that run with the rights of their owner (SUID); an unexpected one is a warning sign',
          '',
          '## Work with text',
          '`grep`, `sort`, `uniq -c`, `cut`, `awk` and `less` answer most questions about logs. Join them with `|`.',
          '',
          '## Permissions',
          '`chmod 600 secret.txt` lets only the owner read and write. Never use `chmod 777` to make a problem go away.'
        ),
        code: L('# Ten addresses with the most failed SSH sign-ins', 'sudo grep "Failed password" /var/log/auth.log \\', '  | grep -oE "from [0-9.]+" | sort | uniq -c | sort -rn | head -10'),
        codeLanguage: 'bash'
      },
      {
        title: 'Hardening checklist', type: 'reading', minutes: 45,
        summary: 'Reduce the ways into a computer, step by step.',
        content: L(
          '## The idea',
          'The **attack surface** is everything an attacker could try. Hardening makes it smaller: remove, close, update, limit and record.',
          '',
          '## Every computer',
          '1. Install updates automatically, for the system **and** the applications.',
          '2. Remove programs and services you do not use.',
          '3. Use a normal account for daily work, and an administrator account only when needed.',
          '4. Turn on MFA, disk encryption (BitLocker, LUKS) and the host firewall.',
          '5. Lock the screen automatically.',
          '',
          '## Linux servers',
          '- SSH: keys instead of passwords, `PermitRootLogin no`, access only from known networks.',
          '- `fail2ban` blocks an address after repeated failures.',
          '',
          '## Windows computers',
          '- Keep Microsoft Defender and its tamper protection on.',
          '- Block Office macros from the internet; turn off SMB version 1.',
          '- Do not put Remote Desktop directly on the internet; use a VPN.',
          '',
          '## Use a standard',
          'The **CIS Benchmarks** give tested settings for most systems. Try each change in the lab first: a careless setting can lock you out.',
          '',
          '## Backups: 3-2-1',
          'Three copies, on two kinds of storage, with one away from the site, and at least one copy that malware cannot change. Test the restore.'
        ),
        code: L('# /etc/ssh/sshd_config (keep a second session open while you change it)', 'PermitRootLogin no', 'PasswordAuthentication no', 'MaxAuthTries 3', 'AllowUsers asha', '', '# check the file, then reload', 'sudo sshd -t && sudo systemctl reload ssh'),
        codeLanguage: 'bash'
      },
      {
        title: 'Logs: what happened on this computer?', type: 'reading', minutes: 35,
        summary: 'Where logs are kept and which events matter.',
        content: L(
          '## Linux',
          '- `/var/log/auth.log` (Debian, Ubuntu) or `/var/log/secure` (Red Hat): sign-ins and sudo',
          '- `journalctl -u ssh --since "1 hour ago"`: messages of one service',
          '',
          '## Windows Event Viewer, Security log',
          '- **4624** successful sign-in, **4625** failed sign-in',
          '- **4720** a user account was created',
          '- **4732** a member was added to a local security group, such as Administrators',
          '- **1102** the audit log was cleared: always investigate',
          '',
          '## Patterns to know',
          '- **Brute force**: many failures for one account.',
          '- **Password spraying**: one or two attempts on many accounts, which avoids lockouts.',
          '- **Failures followed by a success** from the same address: treat the account as stolen until you know better.',
          '',
          '## Good logging',
          'Set all clocks with NTP so that times agree. Send logs to a separate server, because an attacker deletes local logs first. Never write passwords or full card numbers into a log.'
        )
      },
      {
        title: 'Practical: sign-in log detective', type: 'practical', minutes: 40,
        summary: 'Find brute-force attacks and accounts that were probably stolen.',
        content: L('## Activity', 'Read a sign-in log, find the addresses that attack, and decide which account needs help first.'),
        activity: {
          check: 'auto', language: 'python',
          instructions: L(
            'Each input line is "<time> <FAILED|OK> <user> <IP>", in time order.',
            'For every IP with 3 or more failures print "ATTACK <IP>: <failures> failures", with the most failures first and equal counts in the order of the IP as text.',
            'Then, for each OK sign-in from an IP that already had 3 or more failures before it, print "COMPROMISED <user> from <IP> at <time>" in log order. If there are none, print "No compromised accounts".'
          ),
          starter: L(READ_LINES, '', 'failures = {}', 'compromised = []', 'for line in lines:', '    time, result, user, ip = line.split()', '    # count failures and look for a success after them', ''),
          stdin: '08:58 OK meera 10.0.4.9\n09:01 FAILED root 203.0.113.9\n09:01 FAILED admin 203.0.113.9\n09:02 FAILED asha 198.51.100.7\n09:02 FAILED asha 203.0.113.9\n09:03 FAILED asha 203.0.113.9\n09:04 OK asha 203.0.113.9\n09:05 FAILED ravi 10.0.4.7\n09:06 OK ravi 10.0.4.7\n09:07 FAILED root 198.51.100.7\n09:08 FAILED test 198.51.100.7\n',
          expected: 'ATTACK 203.0.113.9: 4 failures\nATTACK 198.51.100.7: 3 failures\nCOMPROMISED asha from 203.0.113.9 at 09:04',
          solution: L(READ_LINES, 'failures = {}', 'compromised = []', 'for line in lines:', '    time, result, user, ip = line.split()', '    if result == "FAILED":', '        failures[ip] = failures.get(ip, 0) + 1', '    elif failures.get(ip, 0) >= 3:', '        compromised.append("COMPROMISED {} from {} at {}".format(user, ip, time))',
            'for ip, n in sorted(failures.items(), key=lambda x: (-x[1], x[0])):', '    if n >= 3:', '        print("ATTACK {}: {} failures".format(ip, n))', 'print("\\n".join(compromised) or "No compromised accounts")')
        }
      }
    ],
    quiz: {
      title: 'Module 3 quiz: systems and hardening',
      questions: [
        ['Why take a snapshot of a virtual machine before an experiment?', ['It runs faster', 'You can return to a clean state', 'It protects the real computer from malware', 'It installs updates'], 1, 'This makes mistakes harmless.'],
        ['What does "attack surface" mean?', ['The size of the server room', 'The number of attacks that were seen in one year', 'All the points an attacker could try', 'The firewall log'], 2, 'Hardening makes it smaller.'],
        ['Which SSH setup is the safest?', ['Keys only, with no root sign-in', 'Root with a long password', 'Telnet instead of SSH', 'Any user with a password'], 0, 'Keys cannot be guessed like passwords.'],
        ['Which Windows event ID means a failed sign-in?', ['4624', '1102', '4720', '4625'], 3, '4624 is a successful sign-in.'],
        ['One password is tried on 300 accounts. What is this called?', ['Phishing', 'Password spraying', 'ARP spoofing', 'Privilege escalation'], 1, 'It avoids locking any single account.'],
        ['What does the 3-2-1 backup rule say?', ['3 backups a day, 2 a week and 1 a month', '3 passwords, 2 keys, 1 user', '3 copies, 2 kinds of storage, 1 off site', '3 servers, 2 firewalls, 1 VPN'], 2, 'Also test that you can restore.']
      ]
    },
    assignment: {
      title: 'Assignment 3: Harden a virtual machine', type: 'text_link', due_days: 21,
      instructions: L(
        'Install a Linux virtual machine in your own lab. Record its state before you start: open ports, users, services and pending updates.',
        'Apply at least eight hardening steps, including SSH keys, a firewall that denies by default, automatic updates and fail2ban. Test each one.',
        'Submit a link to a report with a before-and-after table, the commands you used, and screenshots that prove three of the changes work.'
      )
    }
  },

  /* ------------------------------------------------------------------ 4 */
  {
    title: 'Cryptography & Password Security', hours: 8,
    summary: 'Symmetric and asymmetric encryption, hashing, signatures, TLS and protecting passwords.',
    objectives: [
      'Choose between encryption, hashing and signing',
      'Explain how symmetric and asymmetric encryption work together in TLS',
      'Check the integrity of a file with SHA-256',
      'Explain how passwords are attacked and how to store them safely'
    ],
    lessons: [
      {
        title: 'Foundations of cryptography', type: 'video', minutes: 30, video: 'https://www.youtube.com/watch?v=jhXCTbFnK8o',
        summary: 'From the Caesar cipher to AES.',
        content: L(
          '## The words',
          'Encryption turns **plaintext** into **ciphertext** using a **key**. Security must depend on the key, not on a secret method (Kerckhoffs\'s principle).',
          '',
          '## A weak start',
          'The Caesar cipher moves each letter by a fixed number. There are only 25 useful keys, so trying them all takes seconds.',
          '',
          '## Symmetric encryption',
          'The **same key** encrypts and decrypts. The standard is **AES**, with a 128-bit or 256-bit key. It is fast and suits files, disks and network traffic. Its difficulty: how do both sides get the key safely?',
          '',
          '## Use a good mode',
          'Prefer **AES-GCM**, which also detects changes. Avoid ECB mode: equal blocks give equal ciphertext, so patterns stay visible. Never use the same nonce twice with the same key.',
          '',
          '## The golden rule',
          'Do not invent your own cryptography. Use well-known libraries with their recommended settings. DES, 3DES, RC4, MD5 and SHA-1 are out of date for security.'
        )
      },
      {
        title: 'Public keys, signatures and TLS', type: 'video', minutes: 35, video: 'https://www.youtube.com/watch?v=AQDCe585Lnc',
        summary: 'Two keys, certificates, and what the padlock really means.',
        content: L(
          '## Asymmetric encryption',
          'Each person has a **public** key to share and a **private** key to keep. Data encrypted with the public key can be opened only with the private key. RSA and elliptic curves are common.',
          '',
          '## Digital signatures',
          'You sign with your **private** key; anyone can check with your **public** key. A signature shows who signed and that nothing changed.',
          '',
          '## Certificates',
          'How do you know a public key really belongs to a website? A **certificate authority** checks the owner of the domain and signs a certificate.',
          '',
          '## TLS in short',
          '1. The browser and the server agree on methods and exchange key material (Diffie-Hellman).',
          '2. The server proves its identity with its certificate.',
          '3. Both sides calculate the same symmetric key, and AES or ChaCha20 protects the rest.',
          'So asymmetric methods solve the key problem, and symmetric methods do the heavy work.',
          '',
          '## What the padlock does not say',
          'HTTPS means the connection is private. It does **not** mean that the website is honest: phishing sites use HTTPS too.'
        ),
        code: L('# Look at the certificate of a website', 'openssl s_client -connect meskc.ac.in:443 -servername meskc.ac.in </dev/null 2>/dev/null \\', '  | openssl x509 -noout -issuer -subject -dates'),
        codeLanguage: 'bash'
      },
      {
        title: 'Hashing and passwords', type: 'video', minutes: 40, video: 'https://www.youtube.com/watch?v=7U-RbOKanYs',
        summary: 'How stolen passwords are attacked, and the correct defences.',
        content: L(
          '## Hash functions',
          'A hash turns any data into a fixed-length value. It cannot be turned back, and one changed letter gives a completely different result. **SHA-256** is used to check files and in signatures.',
          '',
          '## Why SHA-256 is wrong for passwords',
          'It is too **fast**. Graphics cards test billions of guesses each second. Password hashes must be **slow** and **salted**: use **Argon2id**, scrypt or bcrypt.',
          '',
          '## Salt',
          'A salt is a random value stored with each hash. Two people with the same password get different hashes, and prepared tables become useless.',
          '',
          '## How attackers guess',
          '- **Dictionary**: lists of common and leaked passwords, with rules such as `a` to `@`.',
          '- **Brute force**: every combination, which is practical only for short passwords.',
          '- **Credential stuffing**: leaked passwords tried on other sites. It works because people reuse them.',
          '',
          '## Advice for users',
          'Use a password manager, a different password everywhere, and MFA. **Length** matters more than strange symbols: four random words are strong and easy to remember. Change a password when there is a reason, not every month.'
        ),
        code: L('import hashlib, hmac, os', '', 'def hash_password(password):', '    salt = os.urandom(16)', '    key = hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1)', '    return salt, key', '', 'def check_password(password, salt, key):', '    new = hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1)', '    return hmac.compare_digest(new, key)'),
        codeLanguage: 'python'
      },
      {
        title: 'Practical: file integrity checker', type: 'practical', minutes: 35,
        summary: 'Detect changed files by comparing SHA-256 hashes.',
        content: L('## Activity', 'Security tools remember the hash of important files and raise an alarm when it changes. Build a small version.', '', '`hashlib.sha256(text.encode()).hexdigest()` gives the hash as text.'),
        activity: {
          check: 'auto', language: 'python',
          instructions: L(
            'Each input line is "<file name>|<current content>|<expected SHA-256>".',
            'Print "<file name>: OK" when the hash of the content equals the expected hash; the comparison must ignore upper and lower case. Otherwise print "<file name>: CHANGED".',
            'If the expected value is not exactly 64 characters long, print "<file name>: BAD HASH". Finally print "<n> of <total> files are safe".'
          ),
          starter: L('import hashlib', READ_LINES, '', 'safe = 0', 'for line in lines:', '    name, content, expected = line.split("|")', '    # compare the hashes', ''),
          stdin: 'greeting.txt|hello|2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824\nrole.cfg|admin2|8c6976e5b5410415bde908bd4dee15dfb167a9c873fc4bb8a81f6f2ab448a918\npin.txt|123456|8D969EEF6ECAD3C29A3A629280E686CF0C3F5D5A86AFF3CA12020C923ADC6C92\nold.log|hello|5d41402abc4b2a76b9719d911017c592\n',
          expected: 'greeting.txt: OK\nrole.cfg: CHANGED\npin.txt: OK\nold.log: BAD HASH\n2 of 4 files are safe',
          solution: L('import hashlib', READ_LINES, 'safe = 0', 'for line in lines:', '    name, content, expected = line.split("|")', '    if len(expected) != 64:', '        status = "BAD HASH"', '    elif hashlib.sha256(content.encode()).hexdigest() == expected.lower():', '        status = "OK"', '        safe += 1', '    else:', '        status = "CHANGED"', '    print("{}: {}".format(name, status))', 'print("{} of {} files are safe".format(safe, len(lines)))')
        }
      }
    ],
    quiz: {
      title: 'Module 4 quiz: cryptography',
      questions: [
        ['What is true of symmetric encryption?', ['It uses the same key to encrypt and decrypt', 'It uses no key', 'It cannot be reversed', 'It uses a public key to encrypt and a private key to decrypt'], 0, 'AES is the usual choice.'],
        ['Which key do you use to sign a document?', ['The public key of the reader', 'Your public key', 'A shared password', 'Your private key'], 3, 'Others check it with your public key.'],
        ['Why is SHA-256 alone a poor choice for storing passwords?', ['It can be reversed with the right key', 'It is too fast, so guessing is cheap', 'It is too long', 'It needs the internet'], 1, 'Use Argon2id, scrypt or bcrypt.'],
        ['What does a salt achieve?', ['It encrypts the password', 'It shortens the hash', 'Equal passwords get different hashes', 'It replaces MFA'], 2, 'Prepared tables become useless.'],
        ['What does the padlock in the browser show?', ['The site is honest', 'The connection is encrypted', 'The site has no malware', 'The government approved the site'], 1, 'Phishing sites can have it too.'],
        ['What is credential stuffing?', ['Trying leaked passwords on other sites', 'Trying every possible password on one account', 'Making longer passwords', 'Encrypting a database'], 0, 'Reused passwords make it work.']
      ]
    },
    assignment: {
      title: 'Assignment 4: Protect and verify files', type: 'text_link', due_days: 28,
      instructions: L(
        'Write a Python tool with two commands: one records the SHA-256 hash of every file in a folder, and the other reports files that are new, changed or missing.',
        'Then encrypt one file with a trusted tool or library (GnuPG, 7-Zip with AES-256, or the Python cryptography package) and decrypt it again.',
        'Submit the repository link with a README. In the text box explain why your tool uses a hash and not encryption, and how an attacker could trick it if the list of hashes is not protected.'
      )
    }
  },

  /* ------------------------------------------------------------------ 5 */
  {
    title: 'Web Application Security', hours: 9,
    summary: 'The OWASP Top 10, injection, cross-site scripting, access control and secure coding.',
    objectives: [
      'Describe the main risks of the OWASP Top 10',
      'Explain and fix SQL injection and cross-site scripting',
      'Find missing access checks',
      'Validate input, encode output and set security headers'
    ],
    lessons: [
      {
        title: 'The OWASP Top 10', type: 'video', minutes: 40, video: 'https://www.youtube.com/watch?v=zNC2gUJHy-M',
        summary: 'The list of web risks that every developer and tester should know.',
        content: L(
          '## What is OWASP?',
          'OWASP is a non-profit community that publishes free security guides. Its Top 10 lists the most serious web application risks and is updated every few years. The video may show an earlier edition; the ideas are the same, and only the order and the names changed.',
          '',
          '## The 2025 list',
          '1. **Broken access control**: users reach data or actions that are not theirs.',
          '2. **Security misconfiguration**: default passwords, open storage, detailed errors.',
          '3. **Software supply chain failures**: unsafe libraries and build systems.',
          '4. **Cryptographic failures**: missing or weak encryption.',
          '5. **Injection**: input is run as a command, including SQL injection and XSS.',
          '6. **Insecure design**: the plan itself is unsafe.',
          '7. **Authentication failures**: weak sign-in and session handling.',
          '8. **Software or data integrity failures**: updates and data accepted without checking.',
          '9. **Security logging and alerting failures**: nobody notices the attack.',
          '10. **Mishandling of exceptional conditions**: errors leave the system in an unsafe state.',
          '',
          '## How to use it',
          'Use it to start conversations and code reviews. It is not a complete test plan; for that, see the OWASP ASVS and the Web Security Testing Guide.'
        )
      },
      {
        title: 'SQL injection', type: 'video', minutes: 35, video: 'https://www.youtube.com/watch?v=ciNHn38EyRc',
        summary: 'How input becomes a command, and the fix that works.',
        content: L(
          '## The cause',
          'The program joins user input into the text of a query. The database cannot tell which part is data and which part is a command.',
          '',
          'With the input `\' OR \'1\'=\'1` the condition of a sign-in query can become true for every row.',
          '',
          '## The damage',
          'An attacker may read, change or delete data, or sign in as somebody else.',
          '',
          '## The fix',
          '1. **Parameterised queries** for every value. This is the real fix.',
          '2. An **allow-list** for things that cannot be parameters, such as the name of a sort column.',
          '3. A database account with **least privilege**, to limit the damage.',
          'Removing quotes or blocking words such as SELECT is not a fix: it can be bypassed, and it breaks names such as O\'Brien.',
          '',
          '## Practise legally',
          'Use the free **PortSwigger Web Security Academy**, **OWASP Juice Shop** or **DVWA** on your own machine. Never try it on a real website.'
        ),
        code: L('import sqlite3', '', 'db = sqlite3.connect("college.db")', '', '# Unsafe: the input becomes part of the command', '# db.execute("SELECT * FROM users WHERE email = \'" + email + "\'")', '', '# Safe: the value travels separately', 'row = db.execute("SELECT id, name FROM users WHERE email = ?", (email,)).fetchone()'),
        codeLanguage: 'python'
      },
      {
        title: 'Cross-site scripting, CSRF and access control', type: 'video', minutes: 40, video: 'https://www.youtube.com/watch?v=L5l9lSnNMxg',
        summary: 'Attacks that use the browser of the victim, and checks that developers forget.',
        content: L(
          '## Cross-site scripting (XSS)',
          'The page shows user input as HTML, so a script typed by an attacker runs in other people\'s browsers.',
          '- **Stored**: saved in the database, such as a comment.',
          '- **Reflected**: comes back from a link.',
          '- **DOM-based**: created by JavaScript in the page.',
          '**Fix**: encode output for the place where it appears (`<` becomes `&lt;`), use the automatic escaping of your framework, and add a **Content Security Policy**.',
          '',
          '## CSRF',
          'Another site makes the browser of a signed-in user send a request. **Fix**: `SameSite` cookies and an anti-CSRF token.',
          '',
          '## Broken access control',
          'A student changes `/results/101` to `/results/102` and sees another student\'s marks. This is called an insecure direct object reference (IDOR). **Fix**: on the server, for every request, check that this user may use this record. Test with two accounts.',
          '',
          '## Useful headers',
          '- `Content-Security-Policy`: which scripts may run',
          '- `Strict-Transport-Security`: always use HTTPS',
          '- `X-Content-Type-Options: nosniff`',
          '- `frame-ancestors` in the CSP: prevents clickjacking'
        ),
        code: L('<!-- A comment typed by a visitor: <img src=x onerror=...> -->', '', '<!-- Unsafe: inserted as HTML, so the code could run -->', '<!-- Safe: encoded, so it is only shown as text -->', '<p>&lt;img src=x onerror=...&gt;</p>'),
        codeLanguage: 'html'
      },
      {
        title: 'Practical: validate input, encode output', type: 'practical', minutes: 40,
        summary: 'Write the two checks that stop most injection problems.',
        content: L('## Activity', 'Accept only what you expect (an **allow-list**), and encode text before showing it on a page.', '', 'Useful pieces: `re.fullmatch(pattern, text)` matches the whole text, and `html.escape(text)` encodes special characters.'),
        activity: {
          check: 'auto', language: 'python',
          instructions: L(
            'Each input line is "<field> <value>"; the value may contain spaces.',
            'username: 3 to 15 characters, only lower-case letters, digits and underscore, starting with a letter. age: a whole number from 16 to 100, digits only. For these print "<field>: valid" or "<field>: rejected".',
            'comment: always accepted; print "comment: " followed by the value encoded with html.escape. For any other field print "<field>: unknown field".'
          ),
          starter: L('import html', 'import re', READ_LINES, '', 'for line in lines:', '    field, value = line.split(" ", 1)', '    # check each field', ''),
          stdin: "username asha_01\nusername admin'--\nusername 1asha\nage 21\nage 210\nage 2 1\ncomment <b>Hi</b> & welcome\nrole admin\n",
          expected: 'username: valid\nusername: rejected\nusername: rejected\nage: valid\nage: rejected\nage: rejected\ncomment: &lt;b&gt;Hi&lt;/b&gt; &amp; welcome\nrole: unknown field',
          solution: L('import html', 'import re', READ_LINES, 'for line in lines:', '    field, value = line.split(" ", 1)', '    if field == "comment":', '        print("comment: " + html.escape(value))', '        continue', '    if field == "username":', '        ok = re.fullmatch(r"[a-z][a-z0-9_]{2,14}", value)', '    elif field == "age":', '        ok = re.fullmatch(r"[0-9]{1,3}", value) and 16 <= int(value) <= 100', '    else:', '        print(field + ": unknown field")', '        continue', '    print(field + (": valid" if ok else ": rejected"))')
        }
      }
    ],
    quiz: {
      title: 'Module 5 quiz: web application security',
      questions: [
        ['Which risk is first in the OWASP Top 10 of 2025?', ['Injection', 'Broken access control', 'Cryptographic failures', 'Insecure design'], 1, 'It was first in 2021 as well.'],
        ['What is the real fix for SQL injection?', ['Removing quotes', 'Blocking the word SELECT', 'Hiding error messages', 'Parameterised queries'], 3, 'The value can then never become a command.'],
        ['A comment runs a script for everyone who reads it. Which attack is this?', ['Stored XSS', 'CSRF', 'SQL injection', 'Brute force'], 0, 'It is saved on the server and shown to others.'],
        ['What does an allow-list do?', ['Blocks every input that is known to be dangerous', 'Accepts any input', 'Accepts only input that matches what you expect', 'Lists administrators'], 2, 'A block-list always misses something.'],
        ['Changing /results/101 to /results/102 shows another student\'s marks. What is missing?', ['HTTPS', 'A check on the server that this user may see the record', 'A page that hides the links to the results of other students', 'A CAPTCHA'], 1, 'This is an insecure direct object reference.'],
        ['Which header limits the scripts a page may run?', ['Strict-Transport-Security', 'Cache-Control', 'Content-Security-Policy', 'Accept-Language'], 2, 'A CSP reduces the damage of XSS.']
      ]
    },
    assignment: {
      title: 'Assignment 5: Find and fix web weaknesses in a lab', type: 'text_link', due_days: 36,
      instructions: L(
        'Install OWASP Juice Shop or DVWA on your own machine, or use the free labs of the PortSwigger Web Security Academy. Do not test any other website.',
        'Complete at least four exercises that cover SQL injection, XSS and access control. For each one describe the cause, the steps in general terms, the effect and the fix, with a screenshot.',
        'For two of them write a short code example that shows the unsafe and the safe version. Submit a link to your report.'
      )
    }
  },

  /* ------------------------------------------------------------------ 6 */
  {
    title: 'Malware, Phishing & Social Engineering', hours: 6,
    summary: 'How malicious software spreads, how people are tricked, and how to reduce both.',
    objectives: [
      'Tell apart the main types of malware',
      'Describe the stages of a ransomware attack and the defences at each stage',
      'Recognise phishing in email, SMS, calls and QR codes',
      'Explain SPF, DKIM and DMARC'
    ],
    lessons: [
      {
        title: 'Types of malware', type: 'video', minutes: 25, video: 'https://www.youtube.com/watch?v=v8Zb2Y4AoE4',
        summary: 'Viruses, worms, trojans, ransomware, spyware and more.',
        content: L(
          '## The main types',
          '- **Virus**: attaches to a file and needs somebody to open it.',
          '- **Worm**: spreads by itself through the network.',
          '- **Trojan**: looks useful but hides something harmful.',
          '- **Ransomware**: encrypts files, often steals them too, and demands money.',
          '- **Spyware and keyloggers**: record what you do.',
          '- **Rootkit**: hides deep in the system.',
          '- **Botnet**: many infected devices controlled by one attacker.',
          '- **Fileless malware**: uses tools that are already on the computer, such as PowerShell.',
          '',
          '## How it gets in',
          'Email attachments, false updates, pirated software, infected USB sticks, unpatched services and stolen passwords.',
          '',
          '## How it is detected',
          '- **Signature**: matches a known sample. Exact, but blind to new malware.',
          '- **Behaviour**: notices actions, for example a program that encrypts hundreds of files. EDR tools work this way.',
          '',
          '## Never experiment with real malware',
          'You do not need it in this course. To test an antivirus, use the harmless **EICAR** test file.'
        )
      },
      {
        title: 'Phishing and social engineering', type: 'video', minutes: 25, video: 'https://www.youtube.com/watch?v=XBkzBrXlle0',
        summary: 'Attacks on people, their warning signs and technical defences.',
        content: L(
          '## Why it works',
          'Attackers use feelings: **urgency** ("your account closes today"), **authority** ("this is the Principal"), **fear**, **greed** and **helpfulness**.',
          '',
          '## Types',
          '- **Phishing** email to many people; **spear phishing** to one chosen person',
          '- **Smishing** by SMS, **vishing** by phone, and QR-code phishing',
          '- **Business email compromise**: a false request to pay or to change bank details',
          '',
          '## Common in India',
          'KYC update messages, "digital arrest" video calls (no such procedure exists), job offers that ask for a fee, and UPI collect requests. You never need to enter your UPI PIN to **receive** money.',
          '',
          '## How to check',
          '1. Read the domain from the right: `sbi.co.in.verify-kyc.example` belongs to `verify-kyc.example`.',
          '2. Do not use the link or number in the message. Open the official site or app yourself.',
          '3. For payments and new bank details, confirm on a known number.',
          '4. With AI, spelling mistakes are rare and voices can be copied, so check the **request**, not the style.',
          '',
          '## Technical defences',
          '- **SPF** lists the servers that may send mail for a domain, **DKIM** signs the mail, and **DMARC** tells receivers what to do when these checks fail.',
          '- MFA helps. **Passkeys** and security keys are the best choice, because they do not work on a false site.'
        )
      },
      {
        title: 'Ransomware: from first click to recovery', type: 'reading', minutes: 35,
        summary: 'The stages of an attack, and what stops each of them.',
        content: L(
          '## The usual stages',
          '1. **Entry**: phishing, a stolen password or an unpatched service. Defence: MFA, updates, training.',
          '2. **Foothold**: the attacker installs a tool. Defence: EDR, application control.',
          '3. **More rights**: the attacker becomes an administrator. Defence: least privilege, separate administrator accounts.',
          '4. **Spread**: moves to other computers. Defence: network zones, different local passwords.',
          '5. **Theft**: copies data out. Defence: monitoring of large transfers.',
          '6. **Encryption**: destroys backups, then encrypts. Defence: offline or unchangeable backups.',
          'Attackers often stay for days before stage 6, so early detection can save the organisation.',
          '',
          '## If it happens',
          '- **Disconnect** the affected computers from the network. If possible do not switch them off, because the memory may hold evidence.',
          '- Call the incident response team, and tell management and CERT-In.',
          '- Do not delete anything, and photograph the message.',
          '- Restore from clean backups only after the way in is closed.',
          '',
          '## Should you pay?',
          'Paying does not guarantee that the files return or that stolen data is deleted, and it can break the law in some cases. Decide with legal advice and the authorities. For some families there are free decryption tools at `nomoreransom.org`.',
          '',
          '## MITRE ATT&CK',
          'This public knowledge base lists the methods of real attackers. Security teams use it to check which stages they can detect.'
        )
      },
      {
        title: 'Practical: suspicious link checker', type: 'practical', minutes: 40,
        summary: 'Score links with the signs an analyst looks for.',
        content: L('## Activity', 'Write a simple link checker. It reads the text of the link only; it never opens it.', '', 'A link has the form `scheme://host/path`. `url.split("://")` separates the scheme, and everything up to the next `/` is the host. If that part contains `@`, the real host is what comes **after** the last `@`; attackers use this to show a trusted name first.'),
        activity: {
          check: 'auto', language: 'python',
          instructions: L(
            'Each input line is one URL. Start with score 0 and add: 2 if it does not use https; 3 if the URL contains @; 3 if the host is an IPv4 address (only digits and dots); 1 if the host contains more than 3 dots and is not an IPv4 address.',
            'Add 2 if the host contains "sbi" but is not sbi.co.in and does not end with .sbi.co.in.',
            'Print "<score> SUSPICIOUS <host>" when the score is 3 or more, otherwise "<score> no obvious signs <host>".'
          ),
          starter: L(READ_LINES, '', 'for url in lines:', '    scheme, rest = url.split("://", 1)', '    host = rest.split("/")[0].split("@")[-1]', '    score = 0', '    # add points for each sign', ''),
          stdin: 'https://www.sbi.co.in/login\nhttp://sbi-kyc-update.example/login\nhttp://203.0.113.5/pay\nhttps://www.sbi.co.in@evil.example/\nhttp://college.example/notice\nhttps://secure.login.sbi.account.verify.example/\n',
          expected: '0 no obvious signs www.sbi.co.in\n4 SUSPICIOUS sbi-kyc-update.example\n5 SUSPICIOUS 203.0.113.5\n3 SUSPICIOUS evil.example\n2 no obvious signs college.example\n3 SUSPICIOUS secure.login.sbi.account.verify.example',
          solution: L(READ_LINES, 'for url in lines:', '    scheme, rest = url.split("://", 1)', '    host = rest.split("/")[0].split("@")[-1]', '    is_ip = all(c in "0123456789." for c in host)', '    score = 0', '    if scheme != "https":', '        score += 2', '    if "@" in url:', '        score += 3', '    if is_ip:', '        score += 3', '    elif host.count(".") > 3:', '        score += 1',
            '    if "sbi" in host and host != "sbi.co.in" and not host.endswith(".sbi.co.in"):', '        score += 2', '    print("{} {} {}".format(score, "SUSPICIOUS" if score >= 3 else "no obvious signs", host))')
        }
      }
    ],
    quiz: {
      title: 'Module 6 quiz: malware and phishing',
      questions: [
        ['Which malware spreads through a network without help from a user?', ['Trojan', 'Virus', 'Worm', 'Keylogger'], 2, 'A virus needs a file to be opened.'],
        ['Who controls the address sbi.co.in.verify-kyc.example?', ['The owner of verify-kyc.example', 'State Bank of India, because it begins with sbi', 'The owner of co.in', 'Nobody'], 0, 'Read the domain from the right.'],
        ['What protects best against losing files to ransomware?', ['A new monitor', 'Tested offline or unchangeable backups', 'Hidden files', 'A second copy on the same shared drive'], 1, 'Attackers try to destroy connected backups.'],
        ['When do you need your UPI PIN?', ['To receive money', 'To get a refund', 'To prove your identity on a call', 'To send money'], 3, 'A request for the PIN to receive money is fraud.'],
        ['What does DMARC do?', ['Encrypts disks', 'Tells receivers what to do when SPF and DKIM checks fail', 'Encrypts each email between the sender and the receiver', 'Creates passwords'], 1, 'It reduces mail sent in your name.'],
        ['What should you do first with a computer infected by ransomware?', ['Restart it and run a virus scan', 'Delete the files', 'Disconnect it from the network', 'Post it on social media'], 2, 'This stops the spread and keeps the evidence.']
      ]
    },
    assignment: {
      title: 'Assignment 6: Awareness campaign', type: 'text_link', due_days: 42,
      instructions: L(
        'Create a short awareness kit for first-year students: a one-page poster, a five-slide presentation, and a quiz with five questions and answers.',
        'Cover phishing, UPI and job-offer fraud, passwords with MFA, and where to report (1930 and cybercrime.gov.in). Use examples you made yourself; do not send test phishing messages to anyone.',
        'Submit a link to the kit. In the text box explain the choices you made for this audience and how you would measure whether the campaign worked.'
      )
    }
  },

  /* ------------------------------------------------------------------ 7 */
  {
    title: 'Ethical Hacking & Vulnerability Assessment', hours: 8,
    summary: 'The stages of an authorised test, scanning in a lab, CVSS scoring and professional reporting.',
    objectives: [
      'Describe the stages and the paperwork of a penetration test',
      'Scan your own lab with Nmap and read the result',
      'Prioritise vulnerabilities with CVSS and context',
      'Write a report that helps the owner fix the problem'
    ],
    lessons: [
      {
        title: 'How a penetration test works', type: 'reading', minutes: 40,
        summary: 'Permission, scope, stages and types of test.',
        content: L(
          '## Permission first',
          'A test begins with a signed agreement: the **scope** (which systems), the dates, the methods allowed, the emergency contacts and how data is handled. These are the **rules of engagement**. Stay inside them, even if you see something interesting outside.',
          '',
          '## Stages',
          '1. **Planning**: goals, scope and permission.',
          '2. **Reconnaissance**: collect information. Passive (public sources) or active (contacting the target).',
          '3. **Scanning**: find hosts, open ports, services and weaknesses.',
          '4. **Exploitation**: prove that a weakness is real, with the least possible effect.',
          '5. **After access**: show what an attacker could reach, without touching private data.',
          '6. **Reporting and clean-up**: explain the findings, remove every tool and account you added, and test again after the fix.',
          '',
          '## Knowledge given to the tester',
          'Black box (none), grey box (some, such as a user account) and white box (everything, including source code).',
          '',
          '## Assessment, test or red team?',
          '- A **vulnerability assessment** looks for as many weaknesses as possible.',
          '- A **penetration test** shows how far an attacker could go.',
          '- A **red team** exercise tests whether the defenders notice. The **blue team** defends.',
          '',
          '## Bug bounty',
          'Some companies invite testing on platforms such as HackerOne and Bugcrowd. Read the rules of each programme: only the listed systems and methods are allowed.'
        )
      },
      {
        title: 'Scanning with Nmap in your own lab', type: 'video', minutes: 45, video: 'https://www.youtube.com/watch?v=4t4kBkMsDbQ',
        summary: 'Find hosts, ports and services, and think like a defender.',
        content: L(
          '## Only in your lab',
          'Scan only machines you own, or `scanme.nmap.org`, which the Nmap project provides for light practice. Scanning other systems, including the college network, needs written permission.',
          '',
          '## Port states',
          '- **open**: a program answers',
          '- **closed**: reachable, but no program answers',
          '- **filtered**: a firewall probably blocks the test',
          '',
          '## Read the result',
          'For each open port ask: is this service needed? Is the version up to date? Should it be reachable from here? Closing an unnecessary port is the best repair.',
          '',
          '## Vulnerability scanners',
          'Tools such as Greenbone (OpenVAS) and Nessus compare versions and settings with a database of known problems. They produce **false positives**, so check important results by hand. They also miss logical errors, such as a missing access check.',
          '',
          '## How defenders see it',
          'A scan leaves traces: many connections from one address in a short time. Scan your lab while Wireshark runs, and compare both views.'
        ),
        code: L('# Your own lab network (host-only), for example 192.168.56.0/24', 'nmap -sn 192.168.56.0/24          # which machines are there?', 'nmap -sV -p 1-1000 192.168.56.10  # which services and versions?', 'nmap -oN lab-scan.txt -sV 192.168.56.10   # keep the result for the report'),
        codeLanguage: 'bash'
      },
      {
        title: 'CVE, CVSS and writing the report', type: 'reading', minutes: 40,
        summary: 'Rate weaknesses and explain them to people who must act.',
        content: L(
          '## CVE and CVSS',
          'A **CVE** is the public number of one known vulnerability, such as CVE-2021-44228 (Log4Shell). **CVSS** gives a severity from 0 to 10: Low 0.1-3.9, Medium 4.0-6.9, High 7.0-8.9 and Critical 9.0-10.0.',
          '',
          '## The score is not the whole story',
          'Add the context:',
          '- Can the system be reached from the internet?',
          '- Is the weakness already used in real attacks? The **CISA KEV** list shows this.',
          '- How important is the system, and is there another protection?',
          'A Medium weakness that criminals use today can be more urgent than a Critical one on an isolated computer.',
          '',
          '## The report',
          '1. **Summary for management**: one page, no technical words, the most important risks.',
          '2. **Scope and method**: what was tested, when and how.',
          '3. **Findings**: title, severity, affected system, evidence, effect, steps to repeat, and **how to fix it**.',
          '4. **What was good**, and the next steps.',
          '',
          '## Good style',
          'Write facts, not blame. Hide passwords and personal data in screenshots. Send the report encrypted: it is a map for an attacker.',
          '',
          '## Patch management',
          'Know what you have (an inventory), check for updates, test, install, and confirm. Most attacks use weaknesses for which an update already existed.'
        )
      },
      {
        title: 'Practical: vulnerability priority list', type: 'practical', minutes: 40,
        summary: 'Turn scan results into a repair plan.',
        content: L('## Activity', 'A scan found more problems than the team can fix today. Decide the order and the deadline, using the score **and** the context.'),
        activity: {
          check: 'auto', language: 'python',
          instructions: L(
            'Each input line is "<id>,<host>,<CVSS>,<internet facing yes/no>,<known exploited yes/no>".',
            'Severity: Critical from 9.0, High from 7.0, Medium from 4.0, otherwise Low. Deadline: 2 days if it is known to be exploited, or if it is Critical and internet facing; otherwise 7 days for Critical and High, 30 days for Medium and 90 days for Low.',
            'Print "<id> <host> <severity> <CVSS>: fix in <days> days", shortest deadline first, then highest CVSS first.'
          ),
          starter: L(READ_LINES, '', 'plan = []', 'for line in lines:', '    vid, host, cvss, facing, exploited = line.split(",")', '    cvss = float(cvss)', '    # severity, deadline, then add to the plan', ''),
          stdin: 'VULN-1,web01,9.8,yes,no\nVULN-2,db01,7.5,no,no\nVULN-3,pc14,5.3,no,yes\nVULN-4,web01,3.1,yes,no\nVULN-5,file01,9.1,no,no\nVULN-6,pc02,6.5,yes,no\n',
          expected: 'VULN-1 web01 Critical 9.8: fix in 2 days\nVULN-3 pc14 Medium 5.3: fix in 2 days\nVULN-5 file01 Critical 9.1: fix in 7 days\nVULN-2 db01 High 7.5: fix in 7 days\nVULN-6 pc02 Medium 6.5: fix in 30 days\nVULN-4 web01 Low 3.1: fix in 90 days',
          solution: L(READ_LINES, 'plan = []', 'for line in lines:', '    vid, host, cvss, facing, exploited = line.split(",")', '    cvss = float(cvss)', '    sev = "Critical" if cvss >= 9 else "High" if cvss >= 7 else "Medium" if cvss >= 4 else "Low"', '    if exploited == "yes" or (sev == "Critical" and facing == "yes"):', '        days = 2', '    else:', '        days = {"Critical": 7, "High": 7, "Medium": 30, "Low": 90}[sev]', '    plan.append((days, -cvss, vid, host, sev))',
            'for days, neg, vid, host, sev in sorted(plan):', '    print("{} {} {} {}: fix in {} days".format(vid, host, sev, -neg, days))')
        }
      }
    ],
    quiz: {
      title: 'Module 7 quiz: ethical hacking',
      questions: [
        ['What comes first in a penetration test?', ['Exploitation', 'Written permission and scope', 'Scanning all ports of the client', 'The report'], 1, 'Without permission it is not a test but an attack.'],
        ['Nmap shows a port as "filtered". What does this usually mean?', ['The service crashed', 'The port is open but no program is using it', 'The host is switched off', 'A firewall probably blocks the test'], 3, 'Nmap received no clear answer.'],
        ['A CVSS score of 7.5 is...', ['High', 'Low', 'Medium', 'Critical'], 0, 'High is 7.0 to 8.9.'],
        ['What is a CVE?', ['A score from 0 to 10 for the severity of a weakness', 'A type of firewall', 'The public number of a known vulnerability', 'A certificate for testers'], 2, 'For example CVE-2021-44228.'],
        ['Which weakness should be fixed first?', ['A Low one on a test machine', 'A Medium one that criminals are using now', 'A High one on a computer that is switched off', 'Any, the order does not matter'], 1, 'Real use in attacks raises the urgency.'],
        ['During a test you find a system outside the scope with an open door. What do you do?', ['Enter and look', 'Tell a friend', 'Do not touch it, and inform the client', 'Test it briefly and add it to the final report'], 2, 'You have no permission for it.']
      ]
    },
    assignment: {
      title: 'Assignment 7: Vulnerability assessment of a lab machine', type: 'text_link', due_days: 50,
      instructions: L(
        'In your own virtual lab, on an isolated host-only network, set up a deliberately vulnerable machine such as Metasploitable 2 or a VulnHub image. Do not connect it to the internet or to the college network.',
        'Scan it with Nmap, and if you can with Greenbone. Choose the five most important findings.',
        'Submit a link to a professional report with a management summary, scope, method, and for each finding the severity, the evidence and the fix. Include the statement that you own the lab.'
      )
    }
  },

  /* ------------------------------------------------------------------ 8 */
  {
    title: 'Security Operations, Incident Response & Final Project', hours: 9,
    summary: 'The work of a SOC, SIEM, incident response, digital evidence, and the final project.',
    objectives: [
      'Explain what a SOC and a SIEM do',
      'Sort alerts into true and false positives and set priorities',
      'Follow the stages of incident response and protect evidence',
      'Complete a security assessment project and pass the final examination'
    ],
    lessons: [
      {
        title: 'The SOC and the SIEM', type: 'video', minutes: 30, video: 'https://www.youtube.com/watch?v=nA_jAHdYk7k',
        summary: 'How security teams watch thousands of events and find the important ones.',
        content: L(
          '## The security operations centre',
          'A SOC watches the systems of an organisation, often day and night.',
          '- **Level 1** checks new alerts and closes or passes them on.',
          '- **Level 2** investigates in depth.',
          '- **Level 3** searches for hidden attackers (threat hunting) and improves detection.',
          '',
          '## SIEM',
          'A SIEM (security information and event management) collects logs from many systems, brings them into one format, **correlates** them and raises alerts. Examples are Splunk, Microsoft Sentinel, IBM QRadar, Elastic Security and the free Wazuh.',
          '',
          '## Correlation',
          'One failed sign-in means nothing. Ten failures, then a success from a new country, then MFA turned off: together they tell a story.',
          '',
          '## Four possible results',
          '- **True positive**: a real attack was reported.',
          '- **False positive**: an alarm without an attack. Too many cause alert fatigue.',
          '- **True negative**: no attack and no alarm.',
          '- **False negative**: an attack without an alarm. This is the most dangerous.',
          '',
          '## Other terms',
          '**EDR** watches single computers, **SOAR** automates reactions, and an **IOC** (indicator of compromise) is a trace such as a bad IP address or file hash.'
        )
      },
      {
        title: 'Incident response', type: 'video', minutes: 35, video: 'https://www.youtube.com/watch?v=X2UiMLxRdhE',
        summary: 'A calm, prepared process for a bad day.',
        content: L(
          '## The stages',
          '1. **Preparation**: plan, contacts, tools, backups and practice.',
          '2. **Detection and analysis**: is it real? What is affected? How serious is it?',
          '3. **Containment**: stop the spread. Separate the computer, block the account.',
          '4. **Eradication**: remove the malware and close the way in.',
          '5. **Recovery**: restore, and watch closely.',
          '6. **Lessons learned**: a meeting without blame, soon afterwards, with a list of improvements.',
          '',
          '## Example: a stolen email account',
          'End all sessions, reset the password, and check the MFA devices. Look for forwarding rules the attacker created. Find out what was read or sent, warn the people who received mail, and search for the same sender in other mailboxes.',
          '',
          '## Communicate',
          'Use a channel the attacker cannot read, not the mail system that was attacked. Decide who speaks to staff, customers and the press. In India, remember the 6-hour reporting rule of CERT-In for the listed incidents.',
          '',
          '## Playbooks',
          'A **playbook** lists the steps for one type of incident. Under stress people forget; a list does not.'
        )
      },
      {
        title: 'Evidence and basic digital forensics', type: 'reading', minutes: 35,
        summary: 'Collect facts that stay reliable.',
        content: L(
          '## Order of volatility',
          'Collect first what disappears first: memory and network connections, then running programs, then the disk, then logs and backups.',
          '',
          '## Keep the evidence unchanged',
          '- Work on a **copy**. Make an exact image of the disk, with a write blocker if possible.',
          '- Record the **SHA-256** hash of the original and of the copy. Equal hashes show that nothing changed.',
          '- Keep a **chain of custody**: who had the evidence, when, and why.',
          '',
          '## Build a timeline',
          'Put events from all sources into one list, in one time zone. The timeline answers the main questions: how did they get in, what did they do, and are they still there?',
          '',
          '## Free tools to explore',
          'Autopsy (disk images), Volatility (memory), Wireshark (network) and CyberChef (decoding). Use the practice images published for training.',
          '',
          '## Privacy',
          'An investigation can reveal private things about people. Look only at what the case needs, and only with permission.'
        ),
        code: L('# Hash the original and the copy; the two values must be equal', 'sha256sum evidence.img evidence-copy.img', '', '# Record what is running before you disconnect a lab machine', 'date -u; ps aux; ss -tunap; who'),
        codeLanguage: 'bash'
      },
      {
        title: 'Practical: alert triage and timeline', type: 'practical', minutes: 45,
        summary: 'Correlate events per user and write the timeline of the worst case.',
        content: L('## Activity', 'Work like a level 1 analyst. Add up the events of each user, decide who needs attention first, and prepare the timeline for level 2.'),
        activity: {
          check: 'auto', language: 'python',
          instructions: L(
            'Each input line is "<HH:MM> <user> <event> <IP>", in no particular order. Points: login_fail 1, login_ok 2 only when the IP does not start with "10.", mfa_disabled 4, mass_download 5, anything else 0.',
            'Print one line per user, "<level> <user> <points>", with the highest points first and equal points in order of name. The level is HIGH from 8 points, MEDIUM from 4 and LOW below 4.',
            'Then print "Timeline for <user>:" for the first user in the list, followed by the events of that user in time order as "<HH:MM> <event> <IP>".'
          ),
          starter: L(READ_LINES, '', 'POINTS = {"login_fail": 1, "mfa_disabled": 4, "mass_download": 5}', 'events = [line.split() for line in lines]', 'scores = {}', 'for time, user, event, ip in events:', '    # add the points for this event', '    pass', ''),
          stdin: '09:10 asha login_ok 203.0.113.9\n09:02 asha login_fail 203.0.113.9\n09:03 asha login_fail 203.0.113.9\n09:14 asha mfa_disabled 203.0.113.9\n09:20 ravi login_ok 10.0.4.7\n09:31 asha mass_download 203.0.113.9\n09:05 ravi login_fail 10.0.4.7\n10:02 meera mass_download 10.0.4.9\n09:58 meera login_ok 10.0.4.9\n',
          expected: 'HIGH asha 13\nMEDIUM meera 5\nLOW ravi 1\nTimeline for asha:\n09:02 login_fail 203.0.113.9\n09:03 login_fail 203.0.113.9\n09:10 login_ok 203.0.113.9\n09:14 mfa_disabled 203.0.113.9\n09:31 mass_download 203.0.113.9',
          solution: L(READ_LINES, 'POINTS = {"login_fail": 1, "mfa_disabled": 4, "mass_download": 5}', 'events = [line.split() for line in lines]', 'scores = {}', 'for time, user, event, ip in events:', '    p = POINTS.get(event, 0)', '    if event == "login_ok" and not ip.startswith("10."):', '        p = 2', '    scores[user] = scores.get(user, 0) + p',
            'ranked = sorted(scores, key=lambda u: (-scores[u], u))', 'for u in ranked:', '    level = "HIGH" if scores[u] >= 8 else "MEDIUM" if scores[u] >= 4 else "LOW"', '    print(level, u, scores[u])', 'print("Timeline for {}:".format(ranked[0]))', 'for time, user, event, ip in sorted(events):', '    if user == ranked[0]:', '        print(time, event, ip)')
        }
      },
      {
        title: 'Final project and final assessment', type: 'reading', minutes: 20,
        summary: 'Plan the project, and see how your certificate is issued.',
        content: L(
          '## Your final project',
          'You will assess, harden and monitor a small system in your own lab. The brief and the requirements are on the course page under **Final practical project**; it opens once every module and quiz is complete.',
          '',
          '## Suggested plan',
          '1. Draw the lab network and write the scope.',
          '2. Assess it: scan, review the settings, list the risks.',
          '3. Harden it, and repeat the scan.',
          '4. Collect logs, and write two detection rules.',
          '5. Simulate one harmless incident, such as repeated wrong passwords, and respond to it.',
          '6. Write the report.',
          '',
          '## The final examination',
          'Twenty questions drawn at random from all eight modules, 45 minutes, a 70% pass mark and two attempts.',
          '',
          '## Your certificate',
          'The certificate of completion (60 hours) is issued **automatically**, but only when the portal confirms that every lesson is complete, all quizzes are passed, all assignments and the final project are approved, and the final examination is passed. It has a unique ID and a QR code that anyone can use to verify it.',
          '',
          '## Next steps',
          'Known entry-level certifications are CompTIA Security+ and ISC2 Certified in Cybersecurity (CC). Keep practising on TryHackMe, Hack The Box or PortSwigger, and publish your lab reports.'
        )
      }
    ],
    quiz: {
      title: 'Module 8 quiz: operations and incident response',
      questions: [
        ['What does a SIEM do?', ['Encrypts hard disks', 'Writes web pages', 'Collects and correlates logs and raises alerts', 'Blocks all suspicious traffic in place of the firewall'], 2, 'It connects events from many systems.'],
        ['An attack happens and no alert appears. What is this called?', ['False negative', 'False positive', 'True positive', 'True negative'], 0, 'It is the most dangerous result.'],
        ['Which step comes directly after detection and analysis?', ['Lessons learned', 'Containment', 'Recovery', 'Preparation'], 1, 'First stop the spread.'],
        ['Which evidence should be collected first?', ['Backups', 'The hard disk', 'Printed documents', 'The contents of memory'], 3, 'It disappears when the power goes off.'],
        ['What is a chain of custody?', ['A network cable', 'A record of who handled the evidence and when', 'The order in which the attacker entered the systems', 'A type of encryption'], 1, 'It keeps the evidence trustworthy.'],
        ['What is the purpose of the lessons-learned meeting?', ['To find somebody to blame', 'To delete the logs', 'To improve before the next incident', 'To write a press release'], 2, 'It works best without blame.']
      ]
    },
    assignment: {
      title: 'Assignment 8: Incident response playbook', type: 'text_link', due_days: 56,
      instructions: L(
        'Write a playbook for one incident type: ransomware on an office computer, a stolen email account, or a defaced college website.',
        'Include the signs, how to judge the severity, the steps for each stage with the responsible role, the evidence to keep, who must be informed and by when, and a message for staff.',
        'Test it: go through the playbook with a classmate for 20 minutes, using a story you invent. Submit a link to the playbook, and describe in the text box what you changed after the exercise.'
      )
    }
  }
];

const EXAM_QUESTIONS = [
  ['A server is overloaded and nobody can use it. Which security goal is affected?', ['Confidentiality', 'Integrity', 'Availability', 'Accounting'], 2, 'The service cannot be used when it is needed.'],
  ['How is risk usually rated?', ['Likelihood x impact', 'Threat + password', 'Cost of the server', 'Number of users'], 0, 'Both parts matter.'],
  ['What does defence in depth mean?', ['One very strong firewall', 'Several layers of protection', 'A deep server room', 'Long and different passwords on all accounts'], 1, 'When one layer fails, the next one helps.'],
  ['Within how many hours do the CERT-In directions of 2022 require listed incidents to be reported?', ['72', '48', '24', '6'], 3, 'The time starts when the incident is noticed.'],
  ['Which protocol should replace Telnet?', ['FTP', 'SSH', 'HTTP', 'SMTP'], 1, 'Telnet sends everything unencrypted.'],
  ['How many addresses does a /24 network contain?', ['24', '128', '256', '1024'], 2, '254 of them can be used by devices.'],
  ['Where do public web servers belong?', ['In a DMZ, apart from the internal network', 'In the internal network, close to the users', 'On the computer of the director', 'Next to the database without a firewall'], 0, 'A successful attack then does not reach the internal network directly.'],
  ['What should the last rule of a firewall be?', ['Allow everything', 'Allow port 23', 'Log nothing', 'Deny everything else'], 3, 'Only traffic you allowed on purpose may pass.'],
  ['One address contacts 1,000 ports in a few seconds. What is this?', ['A backup', 'A port scan', 'A software update', 'A video call'], 1, 'Many attempts in a short time are typical.'],
  ['Which command shows listening ports on Linux?', ['chmod 600', 'ls -la', 'ss -tulpn', 'whoami'], 2, 'It also shows the programs behind them.'],
  ['Why send logs to a separate server?', ['An attacker who enters the computer cannot simply delete them', 'It saves electricity', 'The logs are then encrypted and nobody at all can read them', 'It is required by HTML'], 0, 'Local logs are often deleted first.'],
  ['The Windows event 1102 appears. What happened?', ['A user failed to sign in many times', 'A file was printed', 'An update was installed', 'The audit log was cleared'], 3, 'Always investigate this.'],
  ['Which is the right choice for encrypting a large file?', ['MD5', 'AES', 'SHA-256', 'Base64'], 1, 'MD5 and SHA-256 are hashes, and Base64 is only an encoding.'],
  ['You want to send Meera a message that only Meera can read. Which key do you use?', ['Your private key', 'Your public key', 'Meera\'s public key', 'Meera\'s private key'], 2, 'Only the matching private key can open it.'],
  ['What does a certificate authority do?', ['Confirms that a public key belongs to a domain', 'Stores your passwords', 'Checks that a website contains no harmful content', 'Sells computers'], 0, 'It signs the certificate of the website.'],
  ['Which algorithm suits password storage?', ['SHA-1', 'MD5', 'AES-ECB', 'Argon2id'], 3, 'It is slow, uses memory and includes a salt.'],
  ['Which password is the strongest?', ['P@ssw0rd', 'four random words, 24 characters long', 'asha2005', 'Qwerty123!'], 1, 'Length and randomness count most.'],
  ['What makes SQL injection possible?', ['A database password that is too short or was reused', 'Too many tables', 'User input joined into the text of a query', 'A missing index'], 2, 'Use parameterised queries.'],
  ['What prevents XSS when a page shows user input?', ['Encoding the output', 'A longer password', 'A database index', 'A bigger server'], 0, 'The browser then shows the text instead of running it.'],
  ['Which cookie attribute helps against CSRF?', ['Expires', 'Domain', 'Path', 'SameSite'], 3, 'The cookie is then not sent with many requests from other sites.'],
  ['A web application uses an old library with a known weakness. Which OWASP 2025 category fits?', ['Security logging and alerting failures', 'Software supply chain failures', 'Injection', 'Authentication failures'], 1, 'It covers unsafe and out-of-date components.'],
  ['A program that promises a free game also steals passwords. What is it?', ['A worm', 'A botnet', 'A trojan', 'A firewall'], 2, 'It hides its harmful part behind something useful.'],
  ['An email from "the Principal" asks for gift cards at once. What should you do?', ['Check with the Principal through a known channel', 'Reply to the email and ask whether it is genuine', 'Reply with your password', 'Forward it to everyone'], 0, 'Urgency and authority are typical signs.'],
  ['Why are passkeys resistant to phishing?', ['They are longer than any normal password', 'They are sent by SMS', 'They change every minute', 'They work only on the real site'], 3, 'A false site cannot use them.'],
  ['What is the scope of a penetration test?', ['The number of weaknesses that must be found', 'The systems and methods that are allowed', 'The name of the tester', 'The colour of the report'], 1, 'Stay inside it.'],
  ['What is a false positive from a scanner?', ['A real weakness that the scanner has missed', 'A fixed weakness', 'A reported weakness that does not exist', 'A critical weakness'], 2, 'Check important findings by hand.'],
  ['What does the CISA KEV list show?', ['Vulnerabilities known to be used in real attacks', 'All vulnerabilities that were published in the last year', 'Approved passwords', 'Companies without firewalls'], 0, 'It helps to set priorities.'],
  ['What is the main task of a level 1 SOC analyst?', ['Building servers', 'Searching the network for attackers nobody has noticed yet', 'Selling software', 'Checking new alerts and passing on the real ones'], 3, 'This is called triage.'],
  ['Which action belongs to containment?', ['Writing the final report', 'Separating an infected computer from the network', 'Buying insurance', 'Training new staff'], 1, 'It stops the spread.'],
  ['Why record the SHA-256 hash of a disk image?', ['To make it smaller', 'To be able to restore it if it is damaged', 'To show later that it has not changed', 'To delete it safely'], 2, 'Equal hashes mean equal content.']
];

const PROJECT = {
  title: 'Security Assessment and Hardening of a Small Network',
  brief: L(
    'Build a small lab on your own computer with at least two virtual machines, one of them running a web application. Assess its security, improve it, monitor it, and respond to a simulated incident.',
    'Work as a professional would: write the scope first, collect evidence, rate the risks, and explain your results to a manager and to a technician.',
    'Everything must stay in your own isolated lab. Do not scan or test the college network, a neighbour\'s Wi-Fi or any website. Publish the report and your scripts in a GitHub repository, without passwords, keys or personal data, and add a 3 to 5 minute demo video link.'
  ),
  requirements: [
    'Scope statement, a network diagram, and confirmation that all systems belong to you',
    'Risk register with at least eight risks, scored and in order',
    'Vulnerability assessment with evidence, CVSS severity and a recommended fix for at least five findings',
    'At least ten hardening steps (accounts, SSH, updates, firewall, web application), with a scan before and after',
    'Log collection with at least two detection rules (your own script, or a tool such as Wazuh)',
    'A simulated harmless incident with a timeline, the response steps and the lessons learned',
    'A report with a one-page management summary and a technical part',
    'GitHub repository with the scripts and a README, and a demo video link'
  ]
};

const ensureCybersecuritySeeded = () => seedCourse({ COURSE, MODULES, EXAM_QUESTIONS, PROJECT, examTitle: 'Cyber Security final assessment' });

if (require.main === module) {
  console.log(ensureCybersecuritySeeded() ? `Skill Academy course ${CODE} created.` : `Course ${CODE} already exists (or was seeded before); nothing changed.`);
}

module.exports = { ensureCybersecuritySeeded, CODE, COURSE, MODULES, EXAM_QUESTIONS, PROJECT };
