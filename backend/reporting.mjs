import { createReportsDao } from './dao/reports.mjs';

// All teacher reports use the same per-paper roster, independent of subsequent transfers.
export function assignmentStudents(db, assignment, classId = null, includeAnswers = false) {
  if (classId !== null && !assignment.classIds.includes(classId)) throw Object.assign(new Error('这份作业未发布给该班级'), { status: 404 });
  return createReportsDao(db).listReportStudents(assignment.id, classId, includeAnswers);
}
