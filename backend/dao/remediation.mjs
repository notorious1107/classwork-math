import { formatExpression } from '../domain/expressions.mjs';

function previewView(row) {
  return { previewId: row.token, studentIds: JSON.parse(row.student_ids), expressions: JSON.parse(row.questions).map(q => formatExpression(q)) };
}

export function createRemediationDao(db) {
  function pending( teacherId, classId, assignmentId, questionNumber) {
    const row = db.prepare(`SELECT * FROM remedial_previews WHERE teacher_id=? AND class_id=? AND source_assignment_id=?
      AND question_number=? AND published_id IS NULL`).get(teacherId, classId, assignmentId, questionNumber);
    return row ? previewView(row) : null;
  }
  return { pending };
}
