export function parseHash(hash, role) {
  const [path, search = ''] = hash.split('?'), params = new URLSearchParams(search);
  const match = path.match(/^#\/assignment\/([1-9]\d*)$/);
  const reviewMatch = path.match(/^#\/assignment\/([1-9]\d*)\/student\/([1-9]\d*)$/);
  const historyMatch = path.match(/^#\/students(?:\/([1-9]\d*))?\/history$/);
  const mistakeMatch = path.match(/^#\/mistakes\/([1-9]\d*)\/([1-9]\d*)(\/original|\/practice\/[1-9]\d*)?$/);
  let kind = 'session';
  if (role === 'teacher') {
    if (/^#\/students\/[1-9]\d*\/password$/.test(path)) kind = 'session';
    else if (reviewMatch || historyMatch) kind = 'records';
    else if (match) kind = 'report';
    else kind = ({'#/students':'roster','#/calendar':'calendar','#/analytics':'analytics'})[path] || 'publish';
  } else if (role === 'student') {
    if (match || mistakeMatch?.[3] === '/original') kind = 'work';
    else if (path === '#/mistakes' || mistakeMatch) kind = 'mistakes';
    else if (path !== '#/password') kind = 'home';
  }
  return {kind,path,params,match,reviewMatch,historyMatch,mistakeMatch};
}

export function href({path,params}) {
  const query = params.toString();
  return path + (query ? '?' + query : '');
}

export const recordFilters = params => Object.fromEntries(['from', 'to', 'topic'].map(key => [key, params.get(key) || '']));

export function createNavigation(win,{state,teacher}) {
  const routePath = () => win.location.hash.split('?')[0];
  const routeParams = () => new URLSearchParams(win.location.hash.split('?')[1] ?? '');
  function historyHref(studentId, filters = {}, classId = teacher.classId) {
    const params = new URLSearchParams({ classId: String(classId) });
    for (const key of ['from', 'to', 'topic']) if (filters[key]) params.set(key, filters[key]);
    return `#/students${studentId ? `/${studentId}` : ''}/history?${params}`;
  }
  function reviewHref(assignmentId, studentId, context = {}) {
    return `#/assignment/${assignmentId}/student/${studentId}?${new URLSearchParams({ classId: String(teacher.classId), ...context })}`;
  }
  function reportHref(assignmentId, classId = teacher.classId) {
    const params = new URLSearchParams({ classId: String(classId) });
    if (routeParams().has('calendar')) params.set('calendar', routeParams().get('calendar'));
    return href({path:`#/assignment/${assignmentId}`,params});
  }
  function analyticsHref({ filters = {}, classId = teacher.classId, selection = null, all = state.analyticsAll } = {}) {
    const params = new URLSearchParams({ classId: String(classId) });
    for (const key of ['from', 'to']) if (Object.hasOwn(filters, key)) params.set(key, filters[key]);
    if (selection) { params.set('assignmentId', selection.assignmentId); params.set('questionNumber', selection.questionNumber); }
    if (all) params.set('all', '1');
    return `#/analytics?${params}`;
  }
  function calendarHref(month, day, classId = teacher.classId) {
    const params = new URLSearchParams({ classId: String(classId) });
    if (month) params.set('month', month);
    if (day) params.set('day', day);
    return `#/calendar?${params}`;
  }
  return {routePath,routeParams,historyHref,reviewHref,reportHref,analyticsHref,calendarHref};
}
