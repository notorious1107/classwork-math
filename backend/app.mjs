import { createServer } from 'node:http';

import { openStore, publishAssignment, solution, formatExpression, inferCategory, questionCategoriesFor } from './store.mjs';




import { calendarMonth, beijingDateKey } from './domain/calendar.mjs';
import { assignmentStudents } from './reporting.mjs';
import { createServices } from './services.mjs';
import { createDispatcher } from './http/router.mjs';
import { writeReply, errorReply } from './http/transport.mjs';
import { decodeAssignment as readAssignment } from './dao/assignments.mjs';
import { submissionWindow } from './domain/work.mjs';

import { createRemedialPreview, pendingRemedialPreview, publishRemedialPreview } from './remediation.mjs';
import { analyticsFilters, analyticsSelection, aggregatePractice } from './analytics.mjs';
import { historyFilters, matchesTopic, submissionStatus } from './records.mjs';
import { mistakeBook, mistakeSource, correctionQuestion, correctionHistory, submitCorrection, startPractice, practiceQuestion } from './corrections.mjs';

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const fail = (status, message) => { throw new HttpError(status, message); };
import { safeUser } from './domain/validation.mjs';
import { readCookie } from './http/transport.mjs';


async function body(req, maxBytes = 16_384) {
  if (!req.headers['content-type']?.startsWith('application/json')) fail(415, '请使用 JSON 请求');
  let data = '';
  for await (const chunk of req) {
    data += chunk;
    if (Buffer.byteLength(data) > maxBytes) fail(413, '请求内容过大');
  }
  try {
    const parsed = JSON.parse(data);
    if (!parsed || Array.isArray(parsed) || typeof parsed !== 'object') throw new Error();
    return parsed;
  } catch { fail(400, '请求内容不是有效 JSON'); }
}
function textField(value, label, min, max) {
  if (typeof value !== 'string' || value.trim().length < min || value.trim().length > max) {
    fail(400, `${label}需为 ${min}–${max} 个字符`);
  }
  return value.trim();
}






export async function createApp({ dbPath = 'data/classwork.sqlite', teacherPassword, logger = console, clock = Date.now } = {}) {
  const db = await openStore(dbPath, teacherPassword);
  const services = createServices({db, clock}), dispatch = createDispatcher(services);


  function requireRole(user, role) {
    if (user.role !== role) fail(403, '当前账号无权执行此操作');
  }
  function validClassId(value) {
    if (!Number.isInteger(value) || !db.prepare('SELECT id FROM classes WHERE id=?').get(value)) fail(400, '请选择有效班级');
    return value;
  }
  function classFilter(url) {
    return url.searchParams.has('classId') ? validClassId(Number(url.searchParams.get('classId'))) : null;
  }

  const withClasses = row => services.access.withClasses(readAssignment(row));

  const assignment = services.access.load;
  const studentView = services.access.studentView;
  const report = services.reports.reportForPaper;
  function student(id) {
    const row = db.prepare("SELECT * FROM users WHERE id=? AND role='student'").get(id);
    if (!row) fail(404, '学生不存在');
    return row;
  }
  function rosterEntry(assignmentId, studentId) {
    return db.prepare('SELECT class_id FROM assignment_roster WHERE assignment_id=? AND student_id=?').get(assignmentId, studentId);
  }
  function review(a, pupil, classId) {
    const s = db.prepare('SELECT * FROM submissions WHERE assignment_id=? AND student_id=?').get(a.id, pupil.id);
    const answers = s ? JSON.parse(s.answers) : Array(a.questionCount).fill(null);
    return { ...a, reviewClassId: classId, student: safeUser(pupil), status: submissionStatus(s),
      savedAt: s?.saved_at ?? null, submittedAt: s?.submitted_at ?? null, score: s?.submitted_at ? s.score : null,
      answers, results: a.questions.map((q, i) => {
        const correctAnswer = solution(q);
        return { correctAnswer, correct: s?.submitted_at ? answers[i] === correctAnswer : null, missing: s?.submitted_at ? answers[i] == null || answers[i] === '' : null };
      }) };
  }
  const server = createServer(async (req, res) => {
    const send = (status, value, headers = {}) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers });
      res.end(JSON.stringify(value));
    };
    try {
      const url = new URL(req.url, 'http://localhost');
      const path = url.pathname;
      if (!['GET', 'POST', 'PUT'].includes(req.method)) fail(405, '不支持此请求方法');
      if (req.method !== 'GET' && req.headers.origin) {
        let origin;
        try { origin = new URL(req.headers.origin); } catch { fail(403, '请求来源无效'); }
        if (origin.host !== req.headers.host || !['http:', 'https:'].includes(origin.protocol)) fail(403, '请求来源不受信任');
      }
      if (path === '/api/health' && req.method === 'GET') return send(200, { ok: true });
      if (path === '/api/login' && req.method === 'POST') return writeReply(res,await dispatch({req,url,session:null}));
      const session = services.auth.resolveSession(readCookie(req),req.headers['x-classwork-user']);
      const user = { ...session.user, class_id:session.user.classId };
      const recheckSession = () => services.auth.recheck(session);
      const query = Object.fromEntries([...new Set(url.searchParams.keys())].map(key => [key, url.searchParams.get(key)]));
      const reply = await dispatch({ req, url, query, session });
      if (reply) return writeReply(res, reply);


      if (path === '/api/mistakes' && req.method === 'GET') {
        requireRole(user, 'student'); return send(200, mistakeBook(db, user.id));
      }
      const mistakeMatch = path.match(/^\/api\/mistakes\/([1-9]\d*)\/([1-9]\d*)(?:\/(attempts|original|practice(?:\/([1-9]\d*))?))?$/);
      if (mistakeMatch) {
        requireRole(user, 'student');
        const assignmentId = Number(mistakeMatch[1]), questionNumber = Number(mistakeMatch[2]), action = mistakeMatch[3];
        mistakeSource(db, user.id, assignmentId, questionNumber);
        if (!action && req.method === 'GET') return send(200, correctionQuestion(db, user.id, assignmentId, questionNumber));
        if (action === 'original' && req.method === 'GET') return send(200, studentView(assignment(assignmentId), user.id));
        if (action === 'attempts' && req.method === 'GET') return send(200, correctionHistory(db, user.id, assignmentId, questionNumber));
        if (action === 'attempts' && req.method === 'POST') {
          const input = await body(req);
          recheckSession();
          const result = submitCorrection(db, user.id, assignmentId, questionNumber, input, clock());
          return send(result.created ? 201 : 200, result.result);
        }
        if (action === 'practice' && req.method === 'POST') {
          const input = await body(req);
          recheckSession();
          const result = startPractice(db, user.id, assignmentId, questionNumber, input.requestId);
          return send(result.created ? 201 : 200, { practiceId: result.practiceId });
        }
        if (mistakeMatch[4] && ['GET', 'POST'].includes(req.method)) {
          const input = req.method === 'POST' ? await body(req) : undefined;
          recheckSession();
          return send(200, practiceQuestion(db, user.id, assignmentId, questionNumber, Number(mistakeMatch[4]), input));
        }
      }

      const historyMatch = path.match(/^\/api\/students\/([1-9]\d*)\/history(?:\/([1-9]\d*))?$/);
      if (historyMatch && req.method === 'GET') {
        requireRole(user, 'teacher');
        const classId = classFilter(url);
        if (classId === null) fail(400, '请先选择班级');
        const pupil = student(Number(historyMatch[1]));
        if ((pupil.class_id ?? 1) !== classId) fail(404, '该学生不在当前班级');
        if (historyMatch[2]) {
          const a = assignment(Number(historyMatch[2])), entry = rosterEntry(a.id, pupil.id);
          if (!entry) fail(404, '该学生没有这份作业的练习记录');
          return send(200, review(a, pupil, entry.class_id));
        }
        const filters = historyFilters(url);
        const rows = db.prepare(`SELECT a.*,r.class_id AS reviewClassId,c.name AS reviewClassName,s.saved_at,s.submitted_at,s.score
          FROM assignment_roster r JOIN assignments a ON a.id=r.assignment_id
          LEFT JOIN classes c ON c.id=r.class_id LEFT JOIN submissions s USING(assignment_id,student_id)
          WHERE r.student_id=? AND (?='' OR julianday(a.created_at)>=julianday(?)) AND (?='' OR julianday(a.created_at)<julianday(?)+1)
          ORDER BY julianday(a.created_at) DESC,a.id DESC`).all(pupil.id, filters.from, `${filters.from}T00:00:00+08:00`, filters.to, `${filters.to}T00:00:00+08:00`);
        const assignments = [];
        for (const row of rows) {
          const a = readAssignment(row);
          if (!matchesTopic(a, filters.topic)) continue;
          assignments.push({ id: a.id, title: a.title, createdAt: a.createdAt, dueAt: a.dueAt, category: a.category,
            questionCount: a.questionCount, knowledgePoints: a.knowledgePoints, knowledgePointNames: a.knowledgePointNames, components: a.components,
            savedAt: row.saved_at ?? null, submittedAt: row.submitted_at ?? null, score: row.submitted_at ? row.score : null,
            status: submissionStatus(row), reviewClassId: row.reviewClassId, reviewClassName: row.reviewClassName });
        }
        return send(200, { classId, student: safeUser(pupil), filters, timeZone: 'Asia/Shanghai', assignments });
      }
      const reviewMatch = path.match(/^\/api\/assignments\/([1-9]\d*)\/students\/([1-9]\d*)$/);
      if (reviewMatch && req.method === 'GET') {
        requireRole(user, 'teacher');
        const classId = classFilter(url);
        if (classId === null) fail(400, '请先选择班级');
        const a = assignment(Number(reviewMatch[1])), pupil = student(Number(reviewMatch[2]));
        if (rosterEntry(a.id, pupil.id)?.class_id !== classId) fail(404, '该学生不在本班这份作业的成绩名单中');
        return send(200, review(a, pupil, classId));
      }
      if (path === '/api/analytics' && req.method === 'GET') {
        requireRole(user, 'teacher');
        const classId = classFilter(url);
        if (classId === null) fail(400, '请先选择班级');
        const filters = analyticsFilters(url, clock()), selection = analyticsSelection(url);
        const rows = db.prepare(`SELECT a.* FROM assignments a JOIN assignment_classes ac ON ac.assignment_id=a.id
          WHERE ac.class_id=? AND (?='' OR julianday(a.created_at)>=julianday(?))
          AND (?='' OR julianday(a.created_at)<julianday(?)+1)
          ORDER BY julianday(a.created_at) DESC,a.id DESC`).all(classId, filters.from, `${filters.from}T00:00:00+08:00`, filters.to, `${filters.to}T00:00:00+08:00`);
        const papers = rows.map(row => { const a = withClasses(row); return { assignment: a, students: assignmentStudents(db, a, classId, true) }; });
        const data = aggregatePractice(papers, selection);
        if (selection) data.selectedQuestion.remedialPreview = pendingRemedialPreview(db, user.id, classId, selection.assignmentId, selection.questionNumber);
        return send(200, { classId, className: db.prepare('SELECT name FROM classes WHERE id=?').get(classId).name,
          filters, timeZone: 'Asia/Shanghai', ...data });
      }
      if (path === '/api/analytics/remedial-previews' && req.method === 'POST') {
        requireRole(user, 'teacher');
        const input = await body(req); recheckSession();
        if (!Number.isSafeInteger(input.assignmentId) || input.assignmentId < 1) fail(400, '请选择来源作业');
        return send(201, createRemedialPreview(db, user.id, assignment(input.assignmentId), input));
      }
      const remedialMatch = path.match(/^\/api\/analytics\/remedial-previews\/([a-zA-Z0-9-]+)\/publish$/);
      if (remedialMatch && req.method === 'POST') {
        requireRole(user, 'teacher'); await body(req); recheckSession();
        const result = publishRemedialPreview(db, user.id, remedialMatch[1], assignment, clock());
        return send(result.created ? 201 : 200, { id: result.id });
      }
      if (path === '/api/calendar' && req.method === 'GET') {
        requireRole(user, 'teacher');
        const classId = classFilter(url);
        if (classId === null) fail(400, '请先选择班级');
        const today = beijingDateKey(new Date(clock()).toISOString());
        const month = url.searchParams.has('month') ? url.searchParams.get('month') : today.slice(0, 7);
        const { start, days } = calendarMonth(month);
        const grouped = new Map(days.map(date => [date, { date, assignments: [] }]));
        const rows = db.prepare(`SELECT a.* FROM assignments a JOIN assignment_classes ac ON ac.assignment_id=a.id
          WHERE ac.class_id=? AND julianday(a.created_at)>=julianday(?) AND julianday(a.created_at)<julianday(?)+?
          ORDER BY julianday(a.created_at) DESC,a.id DESC`).all(classId, start, start, days.length);
        for (const row of rows) {
          const a = withClasses(row), summary = report(a, classId);
          grouped.get(beijingDateKey(a.createdAt)).assignments.push({
            id: a.id, title: a.title, createdAt: a.createdAt, dueAt: a.dueAt,
            category: a.category, questionCount: a.questionCount, components: a.components, difficulty: a.difficulty,
            submitted: summary.submitted, pending: summary.pending, total: summary.total, average: summary.average
          });
        }
        return send(200, { classId, className: db.prepare('SELECT name FROM classes WHERE id=?').get(classId).name,
          month, today, timeZone: 'Asia/Shanghai', total: rows.length, days: [...grouped.values()] });
      }
      if (path === '/api/classes' || path === '/api/students') requireRole(user,'teacher');


      const match = path.match(/^\/api\/assignments\/([1-9]\d*)(?:\/(draft|submit|report|start))?$/);
      if (match) {
        const a = assignment(Number(match[1]));



        if (user.role === 'student' && !services.access.canWork(session.user,a)) fail(404,'作业不存在');

      }
      fail(404, '接口不存在');
    } catch (e) {
      writeReply(res, errorReply(e, logger));
    }
  });
  return { server, db };
}
