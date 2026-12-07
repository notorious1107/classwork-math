import { createServer } from 'node:http';

import { openStore, publishAssignment, solution, formatExpression, inferCategory, questionCategoriesFor } from './store.mjs';




import { calendarMonth, beijingDateKey } from './domain/calendar.mjs';
import { assignmentStudents } from './reporting.mjs';
import { createServices } from './services.mjs';
import { createDispatcher } from './http/router.mjs';
import { writeReply, errorReply } from './http/transport.mjs';
import { decodeAssignment as readAssignment } from './dao/assignments.mjs';
import { submissionWindow } from './domain/work.mjs';

import { createRemedialPreview, publishRemedialPreview } from './remediation.mjs';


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


  const withClasses = row => services.access.withClasses(readAssignment(row));

  const assignment = services.access.load;
  const studentView = services.access.studentView;
  const report = services.reports.reportForPaper;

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
