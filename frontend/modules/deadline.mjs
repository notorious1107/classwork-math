export const date = value => value ? new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(value)) : '—';
export const dueTime = a => a.effectiveDueAt || a.dueAt ? Date.parse(a.effectiveDueAt || a.dueAt) : Infinity;
export const deadline = a => a.dueAt ? `截止：${date(a.dueAt)}（北京时间）` : '不限截止时间';
export const closedMessage = '已截止，不能提交。仍可保存草稿，老师处计为未交。';

export function createDeadlines(win) {
  const assignmentNow = a => a.serverNow && a.receivedAt !== undefined ? Date.parse(a.serverNow) + Math.max(0, win.performance.now() - a.receivedAt) : win.Date.now();
  const closed = (a, now = assignmentNow(a)) => a.isClosed || now >= dueTime(a);
  function badge(a, now) {
    if (a.submittedAt) return '<span class="badge done">已批改</span>';
    if (closed(a, now)) {
      const reason = a.deadlineSource === 'personal' ? '个人限时已到' : '已截止';
      return `<span class="badge overdue">${reason} · 未交，不能提交</span>`;
    }
    return a.savedAt ? '<span class="badge draft">草稿</span>' : a.startedAt ? '<span class="badge">作答中</span>' : '<span class="badge">待完成</span>';
  }
  return {assignmentNow,closed,badge};
}
