import { fail, requireRole, classFilter } from '../domain/validation.mjs';
import { submissionWindow } from '../domain/work.mjs';
import { gradeWorkbook } from '../adapters/grade-workbook.mjs';

export function createReportsService({ reports, classes, access, clock, auth }) {
  function reportForPaper(a, classId = null) {
    if (classId !== null && !a.classIds.includes(classId)) fail('missing', '这份作业未发布给该班级');
    const now = clock();
    const students = reports.listReportStudents(a.id, classId).map(s => ({ ...s, ...submissionWindow(a, s.startedAt, now) }));
    const submitted = students.filter(s => s.submittedAt);
    return { ...a, reportClassId: classId, isClosed: a.dueAt !== null && now >= Date.parse(a.dueAt),
      ...(a.timeLimitMinutes || a.dueAt ? { serverNow: new Date(now).toISOString() } : {}),
      students, total: students.length, submitted: submitted.length,
      pending: students.length - submitted.length,
      average: submitted.length ? Math.round(submitted.reduce((sum, s) => sum + s.score, 0) / submitted.length * 10) / 10 : null };
  }

  function getReport(session, id, query = {}) {
    const paper = access.load(id);
    requireRole(session.user, 'teacher');
    return reportForPaper(paper, classFilter(classes, query));
  }
  async function exportGrades(session, id, query = {}) {
    requireRole(session.user, 'teacher');
    const classId = classFilter(classes, query);
    if (classId === null) fail('invalid', '请选择要导出的班级');
    const file = await gradeWorkbook(reportForPaper(access.load(id), classId));
    auth.recheck(session);
    return file;
  }
  return { reportForPaper, getReport, exportGrades };
}
