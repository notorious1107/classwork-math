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
  const routes = [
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
