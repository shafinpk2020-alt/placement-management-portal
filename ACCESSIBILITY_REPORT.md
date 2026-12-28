# Accessibility report

Checked on 27 December 2026 against WCAG 2.2, levels A and AA, on a test copy of the portal.

**This is not a conformance claim.** The checks were made by scripts in Chrome and by looking at pages. Nobody has yet used the portal with a real screen reader (NVDA, JAWS, TalkBack or VoiceOver), and there has been no independent audit.

## What was checked

- 175 page visits: sign-in and information pages, and the student, recruiter, officer and admin pages, in the light and dark themes (`qa/a11y-audit.js`).
- 3,043 stops with the Tab key: is the focus visible, and is it covered by something?
- Every page again at 320 px wide, and at seven screen sizes from 320 to 1920 px (`qa/responsive-audit.js`).
- Keyboard use of the skip link, page bar, a dialog and a timed test (`qa/keyboard.test.js`).

## Before and after

The same script on the original code and on the new code:

| Check | Before | After |
|---|---|---|
| Skipped heading level | 45 on 44 pages | 0 |
| Focused item under the top bar | 32 on 31 pages | 4 on 4 pages, see "Looked at and left" |
| Table column without a heading | 31 on 30 pages | 0 |
| Focus not visible | 30 on 5 pages | 0 |
| Page without a main heading | 21 pages | 0 |
| Chosen tab shown by colour only | 15 on 7 pages | 0 |
| No main landmark | 3 pages | 0 |
| Control without a name | 3 on 3 pages | 0 |
| Personal field without autocomplete | 3 on 2 pages | 0 |
| Page wider than a 320 px screen | 2 pages | 0 |
| Small targets close together | 3 on 1 page | 3 on 1 page, see "Looked at and left" |
| Text contrast below the limit | 0 confirmed | 0 confirmed |

## Issues fixed

| # | Issue | Severity | Affected page or module | Fix | Testing result |
|---|---|---|---|---|---|
| 1 | Choosing an answer, or moving to another question, threw the keyboard back to the top of the page (2.4.3) | High | Online assessments, academy quizzes and exams | Focus stays on the chosen answer; Next and Previous move it to the new question | Online assessment: passed with keys only, `keyboard.test.js`. Quizzes and exams have the same fix, but no keyboard test of their own |
| 2 | Question numbers did not say which were answered or marked for review (1.3.1, 4.1.2) | High | Online assessments | Each number says "answered", "not answered" or "marked for review", and which one is open | Passed, `keyboard.test.js` |
| 3 | Links such as "Back to drives" got focus while hidden under the top bar (2.4.11) | Medium | 31 pages, all roles | Pages scroll far enough for the focused item to be seen | None left under the top bar |
| 4 | Chart segments and columns showed no focus (2.4.7) | Medium | Dashboards, analytics | Visible outline | 0 of 3,043 stops without visible focus |
| 5 | Pages without a main heading, mostly "no permission" pages (1.3.1) | Medium | Officer pages | Hidden heading with the page name | 0 left |
| 6 | Heading levels skipped (1.3.1) | Low | Dashboards, lists, empty pages | Announced one level down; the look is unchanged | 0 left |
| 7 | Columns of buttons had an empty heading (1.3.1) | Low | 30 pages with tables | Hidden heading "Actions" | 0 left |
| 8 | The chosen tab was shown by colour only (1.4.1, 4.1.2) | Medium | Sign-in, coding problems, mock interview, academy | State is given to screen readers | 0 left |
| 9 | Sign-in and register had no main landmark (1.3.1) | Low | Sign-in, register, officer sign-in | Landmark added | 0 left |
| 10 | Profile strength bar without a name; an empty link (4.1.2, 2.4.4) | Medium | Student dashboard, profile, soft skills | Bar named; empty link removed | 0 left |
| 11 | Helper text not connected to its field (1.3.1, 3.3.2) | Medium | Every form built with the shared field | Read out with the field, together with any error | Passed on the register page, `keyboard.test.js` |
| 12 | Name, phone and email fields could not be filled in by the browser (1.3.5) | Low | Register, profile | `autocomplete` added | 0 left |
| 13 | A chart label could make the page wider than a small screen (1.4.10) | Low | Officer and recruiter dashboards | The label is reset when the size changes | 0 left |
| 14 | "Select all" for applicants had no name (4.1.2) | Medium | Recruiter applicants | Named, and says that it selects this page only | Selection passed, `paging_ui.test.js` |

The new parts were built to the same rules: the page bar announces the new page and keeps focus, the offline notice is announced, and their buttons are 44 px on phones.

## Looked at and left

- **Section tabs in Soft Skills (4 findings).** The script measured while the row of tabs was still scrolling. On one of these pages the tabs were tabbed through more slowly, and each was visible.
- **Dots in the department chart (3 findings, 22 px).** The dots only show a label, and "Show as table" gives the same figures.
- **Score rings.** The script compares the words with the coloured ring around them. Seen up close, the words are on the plain middle and are readable.
- **The logo.** WCAG leaves logos out of the contrast rule.

## Not covered

- Real screen readers, voice control and high-contrast mode.
- Whether link texts, picture descriptions and error messages make sense to a person.
- Uploaded files, generated PDFs and videos on other sites.
- Dialogs other than "Add account": they share its code but were not opened one by one.
- The code editor, for people who cannot use a mouse.

## Run it again

Start a test copy as described in `README.md`, then in PowerShell:

```powershell
$env:QA_BASE_URL="http://localhost:4100"; $env:QA_DB_PATH="qa/.tmp/placement.db"; node qa/a11y-audit.js
```

The script always reports the items under "Looked at and left", so it ends with an error code even when nothing new is wrong.
