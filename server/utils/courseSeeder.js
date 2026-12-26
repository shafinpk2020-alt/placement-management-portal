'use strict';
/* ==========================================================================
   MESKC Skill Academy: adds a complete course (modules, lessons, quizzes,
   assignments, PDF study notes, final exam and project) from a plain object.

   Used by seed_fullstack.js and seed_cybersecurity.js. A course is added once:
   it is skipped when its code exists, or when the audit log says it was seeded
   before, so content staff edit, rename or delete is never re-created.
   ========================================================================== */
const db = require('../db');
const { PdfBuilder } = require('./export');
const { storeBuffer } = require('./academyMaterials');

/** PDF study notes for one module, built from its own lessons. */
function studyNotesPdf(COURSE, module, index) {
  const pdf = new PdfBuilder();
  // The PDF fonts are plain Latin; spell out the few symbols the notes use.
  const t = (s) => String(s || '').replace(/→/g, '->').replace(/×/g, 'x').replace(/÷/g, '/').replace(/≥/g, '>=').replace(/≤/g, '<=');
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

/**
 * Adds a course once. Returns false when the code exists or was seeded before.
 */
function seedCourse({ COURSE, MODULES, EXAM_QUESTIONS, PROJECT, examTitle }) {
  const CODE = COURSE.code;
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
                @check, @instructions, @starter, @runLang, @stdin, @expected, @sort)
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
            runLang: l.activity?.language || 'python', check: l.activity ? l.activity.check : 'none', instructions: l.activity?.instructions || '', starter: l.activity?.starter || '',
            stdin: l.activity?.stdin || '', expected: l.activity?.expected || '', sort: li + 1
          });
        });
        const quizId = addQuiz.run(courseId, moduleId, m.quiz.title,
          'Answer every question. You need 60% to pass and you have three attempts. The quiz opens once you finish the module\'s lessons.').lastInsertRowid;
        m.quiz.questions.forEach(([text, options, correct, why], qi) => {
          addQuestion.run(quizId, null, text, JSON.stringify(options), correct, 1, why, qi < 3 ? 'Easy' : 'Medium', qi + 1);
        });
        addAssignment.run(courseId, moduleId, m.assignment.title, m.assignment.instructions, m.assignment.type, m.assignment.due_days, mi + 1);

        const pdf = studyNotesPdf(COURSE, m, mi + 1);
        const file = storeBuffer(courseId, '.pdf', pdf);
        written.push(file);
        addMaterial.run(courseId, moduleId, `Module ${mi + 1} study notes – ${m.title}`,
          'Every lesson of this module in one printable PDF, with the code examples, the practical and the assignment.',
          file, `${CODE}-module-${mi + 1}-notes.pdf`, pdf.length, author);
      });

      const examId = db.prepare(`
        INSERT INTO course_final_exams (course_id, title, instructions, pass_pct, max_attempts, time_limit_minutes, questions_per_attempt, shuffle_questions)
        VALUES (?, ?, ?, 70, 2, 45, 20, 1)
      `).run(courseId, examTitle,
        'Twenty questions drawn from all the modules, 45 minutes, one attempt at a time. You need 70% to pass and you have two attempts. Your answers are saved as you go; the assessment is submitted automatically when time runs out.').lastInsertRowid;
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
    const { removeFile } = require('./academyMaterials');
    written.forEach(removeFile);
    throw e;
  }
  return true;
}

module.exports = { seedCourse };
