import { createMistakesController } from '../controllers/mistakes.mjs';
import { createWorkController } from '../controllers/work.mjs';
import { createAssignmentsController } from '../controllers/assignments.mjs';
import { createRosterController } from '../controllers/roster.mjs';
import { createAuthController } from '../controllers/auth.mjs';
import { createReportsController } from '../controllers/reports.mjs';
function compile(template) {
  const pattern = template.split('/').map(part => {
    if (part === ':token') return '(?<token>[^/]+)';
    if (part.startsWith(':')) return '(?<' + part.slice(1) + '>[1-9]\\d*)';
    return part.replaceAll('.', '\\.');
  }).join('/');
  return new RegExp('^/api' + pattern + '$');
}

export function createDispatcher(services) {
  const reports = createReportsController(services.reports);
  const auth = createAuthController(services.auth);
  const roster = createRosterController(services.roster);
  const assignments = createAssignmentsController(services.assignments);
  const work = createWorkController(services.work);
  const mistakes = createMistakesController(services.mistakes);
  const routes = [
    ['GET', '/mistakes', mistakes.list],
    ['GET', '/mistakes/:id/:n', mistakes.question],
    ['GET', '/mistakes/:id/:n/original', mistakes.original],
    ['GET', '/mistakes/:id/:n/attempts', mistakes.attempts],
    ['POST', '/mistakes/:id/:n/attempts', mistakes.submitCorrection],
    ['POST', '/mistakes/:id/:n/practice', mistakes.startPractice],
    ['GET', '/mistakes/:id/:n/practice/:pid', mistakes.getPractice],
    ['POST', '/mistakes/:id/:n/practice/:pid', mistakes.answerPractice],
    ['GET', '/assignments/:id/students/:sid', reports.review] ,
    ['GET', '/students/:sid/history', reports.history] ,
    ['GET', '/students/:sid/history/:id', reports.historyReview] ,
    ['GET', '/calendar', reports.calendar] ,
    ['GET', '/analytics', reports.analytics] ,
    ['POST', '/assignments/:id/start', work.start],
    ['PUT', '/assignments/:id/draft', work.saveDraft],
    ['POST', '/assignments/:id/submit', work.submit],
    ['GET', '/practice-options', assignments.options],
    ['GET', '/assignment-previews/current', assignments.currentPreview],
    ['POST', '/assignment-previews', assignments.createPreview],
    ['POST', '/assignment-previews/:token/publish', assignments.publishPreview],
    ['POST', '/assignments', assignments.publishDirect],
    ['GET', '/assignments', assignments.list],
    ['GET', '/assignments/:id', assignments.get],
    ['GET', '/classes', roster.listClasses],
    ['POST', '/classes', roster.createClass],
    ['PUT', '/classes/:cid', roster.renameClass],
    ['GET', '/students', roster.listStudents],
    ['POST', '/students', roster.createStudent],
    ['PUT', '/students/:sid', roster.transferStudent],
    ['POST', '/students/import', roster.importStudents],
    ['POST', '/login', auth.login],
    ['GET', '/me', auth.me],
    ['POST', '/logout', auth.logout],
    ['PUT', '/me/password', auth.changePassword],
    ['PUT', '/students/:sid/password', auth.resetPassword],
    ['GET', '/assignments/:id/report', reports.getReport],
    ['GET', '/assignments/:id/report.xlsx', reports.exportGrades],
  ].map(([method, path, handler]) => ({method, pattern:compile(path), handler}));
  return async function dispatch(ctx) {
    for (const { method, pattern, handler } of routes) {
      if (method !== ctx.req.method) continue;
      const match = pattern.exec(ctx.url.pathname);
      if (match) return handler({ ...ctx, params: match.groups ?? {} });
    }
  };
}
