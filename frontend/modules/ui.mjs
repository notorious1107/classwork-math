export const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export function pageTitle(eyebrow, title, detail, extra = '') {
  return `<div class="page-title"><div><span class="eyebrow">${eyebrow}</span><h1>${title}</h1><p class="muted">${detail}</p></div>${extra}</div>`;
}

export function createNotices(win,node) {
  let timer;
  function show(message,error = false) {
    win.clearTimeout(timer); node.textContent = message; node.classList.toggle('error',error); node.hidden = false;
    timer = win.setTimeout(()=>{ node.hidden = true; },error ? 8000 : 4000);
  }
  return {show,dispose:()=>win.clearTimeout(timer)};
}

export function createUi(win,{state,teacher,session},navigation,toast,isCurrent) {
  const {document,location,FormData} = win;
  const {routePath,routeParams} = navigation;
  function header() {
    const inAnalytics = routePath() === '#/analytics' || (state.reviewData && routeParams().has('analytics'));
    const inCalendar = routePath() === '#/calendar' || !!state.calendarBack;
    const inStudents = routePath().startsWith('#/students') || (state.reviewData && new URLSearchParams(location.hash.split('?')[1]).has('historyClassId'));
    const inMistakes = routePath().startsWith('#/mistakes');
    const inPassword = routePath() === '#/password';
    return `<header class="header"><a href="#/" class="brand"><span class="brand-mark">＋</span><span>小小算术<small>班级作业本</small></span></a>
      ${session.user ? `<nav aria-label="主导航"><a href="#/" ${!inStudents && !inCalendar && !inMistakes && !inAnalytics && !inPassword ? 'aria-current="page"' : ''}>${session.user.role === 'teacher' ? '作业与成绩' : '我的作业'}</a>${session.user.role === 'teacher' ? `<a href="#/calendar" ${inCalendar ? 'aria-current="page"' : ''}>练习月历</a><a href="#/analytics" ${inAnalytics ? 'aria-current="page"' : ''}>班级学情</a><a href="#/students" ${inStudents ? 'aria-current="page"' : ''}>学生名单</a>` : `<a href="#/mistakes" ${inMistakes ? 'aria-current="page"' : ''}>我的错题本</a><a href="#/password" ${inPassword ? 'aria-current="page"' : ''}>修改密码</a>`}</nav>
      <div class="user"><span>${esc(session.user.name)}<small>${session.user.role === 'teacher' ? '教师' : '学生'} · ${esc(session.user.username)}</small></span><button class="text-button" data-action="logout">退出</button></div>` : '<span class="header-note">每天练一练，一点点进步。</span>'}</header>`;
  }
  const classOptions = (selected = teacher.classId, classes = teacher.classes) => classes.map(c => `<option value="${c.id}" ${c.id === selected ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
  const classPicker = (classes = teacher.classes) => `<label class="class-picker">当前班级<select name="currentClass">${classOptions(teacher.classId, classes)}</select></label>`;
  function errorAt(id, message) {
    if (!isCurrent()) return;
    const el = document.getElementById(id); if (el) el.textContent = message; else toast(message, true);
  }
  async function formAction(form, errorId, action) {
    if (state.busy) return;
    state.busy = true;
    const buttons = [...form.querySelectorAll('button')]; buttons.forEach(b => { b.disabled = true; });
    errorAt(errorId, '');
    try { await action(Object.fromEntries(new FormData(form))); }
    catch (e) { errorAt(errorId, e.message); }
    finally { state.busy = false; buttons.forEach(b => { b.disabled = false; }); }
  }
  return {header,classOptions,classPicker,errorAt,formAction};
}
