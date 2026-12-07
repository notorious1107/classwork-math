export function createMistakesDao(db) {
  return {
    originalFor(studentId,assignmentId) {
      return db.prepare(`SELECT a.*,s.answers,s.submitted_at FROM assignments a JOIN submissions s ON s.assignment_id=a.id
        WHERE a.id=? AND s.student_id=? AND s.submitted_at IS NOT NULL`).get(assignmentId, studentId) ?? null;
    },
    attempts({studentId,assignmentId,questionNumber}) {
      return db.prepare(`SELECT attempt_number,answer,correct,created_at FROM correction_attempts
        WHERE student_id=? AND assignment_id=? AND question_number=? ORDER BY attempt_number`).all(studentId, assignmentId, questionNumber)
        .map(r => ({ attemptNumber: r.attempt_number, answer: r.answer, correct: !!r.correct, submittedAt: r.created_at }));
    },
    progressByStudent(studentId) {
      return db.prepare('SELECT assignment_id,question_number,attempt_number,correct FROM correction_attempts WHERE student_id=? ORDER BY attempt_number').all(studentId);
    },
    submittedBy(studentId) {
      return db.prepare(`SELECT a.*,s.answers,s.submitted_at FROM assignments a JOIN submissions s ON s.assignment_id=a.id
        WHERE s.student_id=? AND s.submitted_at IS NOT NULL ORDER BY julianday(s.submitted_at) DESC,a.id DESC`).all(studentId);
    },
    attemptByRequest(studentId, requestId) {
      return db.prepare('SELECT * FROM correction_attempts WHERE student_id=? AND request_key=?').get(studentId, requestId) ?? null;
    },
    nextAttemptNumber({studentId,assignmentId,questionNumber}) {
      return db.prepare('SELECT COUNT(*) AS n FROM correction_attempts WHERE student_id=? AND assignment_id=? AND question_number=?').get(studentId, assignmentId, questionNumber).n + 1;
    },
    insertAttempt({studentId,assignmentId,questionNumber,attemptNumber,requestId,answer,correct,createdAt}) {
      return db.prepare(`INSERT INTO correction_attempts(student_id,assignment_id,question_number,attempt_number,request_key,answer,correct,created_at)
            VALUES(?,?,?,?,?,?,?,?)`).run(studentId, assignmentId, questionNumber, attemptNumber, requestId, answer, Number(correct), createdAt);
    },
    hasCorrectAttempt({studentId,assignmentId,questionNumber}) {
      return !!db.prepare('SELECT 1 FROM correction_attempts WHERE student_id=? AND assignment_id=? AND question_number=? AND correct=1 LIMIT 1').get(studentId,assignmentId,questionNumber);
    },
    practiceByRequest(studentId,requestId) {
      return db.prepare('SELECT id,assignment_id,question_number FROM mistake_practice WHERE student_id=? AND request_key=?').get(studentId, requestId) ?? null;
    },
    priorPracticeQuestions({studentId,assignmentId,questionNumber}) {
      return db.prepare(`SELECT question FROM mistake_practice WHERE student_id=? AND assignment_id=? AND question_number=?
            GROUP BY question ORDER BY MAX(id) DESC`).all(studentId,assignmentId,questionNumber).map(row => JSON.parse(row.question));
    },
    insertPractice({studentId,assignmentId,questionNumber,requestId,question}) {
      return Number(db.prepare('INSERT INTO mistake_practice(student_id,assignment_id,question_number,request_key,question) VALUES(?,?,?,?,?)')
            .run(studentId,assignmentId,questionNumber, requestId, JSON.stringify(question)).lastInsertRowid);
    },
    practiceFor({studentId,assignmentId,questionNumber},practiceId) {
      return db.prepare(`SELECT p.question,p.answer,a.title FROM mistake_practice p JOIN assignments a ON a.id=p.assignment_id
        WHERE p.id=? AND p.student_id=? AND p.assignment_id=? AND p.question_number=?`).get(practiceId, studentId, assignmentId, questionNumber) ?? null;
    },
    writePracticeAnswer(practiceId,answer) {
      return db.prepare('UPDATE mistake_practice SET answer=? WHERE id=? AND (answer IS NULL OR answer=?)').run(answer, practiceId, answer).changes;
    }
  };
}
