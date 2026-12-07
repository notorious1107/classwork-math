import { esc, pageTitle } from '../ui.mjs';
import { assignmentSummary } from '../paper-summary.mjs';
import { date, deadline, closedMessage } from '../deadline.mjs';

export function createWorkPage(ctx, route) {
  const {state, session, dialog, api, render, load, toast, recovery, isCurrent} = ctx;
  const {document, location, Date} = ctx.win;
  const {errorAt} = ctx.ui;
  const {routePath} = ctx.navigation;
  const {closed, assignmentNow} = ctx.time;
  const {mistakeMatch, match} = route;
  const confirm = message => ctx.win.confirm(message);
  const setTimeout = (fn,delay) => ctx.win.setTimeout(fn,delay);
  const clearTimeout = id => ctx.win.clearTimeout(id);

  let autosaveTimer, draftFlight = null, draftConflict = null, draftRetryDelay = 1000;
  function resetDraftSaving() { clearTimeout(autosaveTimer); draftFlight = null; draftConflict = null; draftRetryDelay = 1000; }
  function syncDeadlineUI() {
    const a = state.assignment;
    const timer = document.querySelector('#countdown');
    if (timer && a?.effectiveDueAt) {
      const seconds = Math.max(0, Math.ceil((Date.parse(a.effectiveDueAt) - assignmentNow(a)) / 1000));
      timer.textContent = `剩余 ${Math.floor(seconds / 60)} 分 ${String(seconds % 60).padStart(2, '0')} 秒`;
    }
    if (session.user?.role !== 'student' || !a || a.submittedAt || !closed(a)) return;
    const start = document.querySelector('[data-action="start"]');
    if (start) { start.disabled = true; start.textContent = '已截止，不能开始'; }
    const message = document.querySelector('#deadline-state');
    if (message) { message.hidden = false; message.textContent = closedMessage; }
    const button = document.querySelector('[data-submit]');
    if (button) { button.disabled = true; button.textContent = '已截止'; }
    if (dialog.open) dialog.close();
  }
  function workbook(a) {
    const done = !!a.submittedAt;
    const original = routePath().match(/^#\/mistakes\/([1-9]\d*)\/([1-9]\d*)\/original$/);
    const sourceNote = original ? `<div class="mistake-source-note">来自错题本 · 第 ${original[2]} 题已标出。<a href="#/mistakes/${original[1]}/${original[2]}">合上原卷，独立订正 →</a></div>` : '';
    if (a.timeLimitMinutes && !a.startedAt && !done) return `<a class="back-link" href="#/">← 返回我的作业</a>${pageTitle('限时练习', esc(a.title), `${assignmentSummary(a)} · ${deadline(a)}`)}<section class="panel"><h2>准备好后开始作答</h2><p>点击后开始计时，刷新或重新登录不会暂停。个人限时和全班截止以先到者为准；到点仍可保存草稿，未提交计为未交。</p><button class="button" data-action="start" ${closed(a) ? 'disabled' : ''}>${closed(a) ? '已截止，不能开始' : '开始作答'}</button><p id="start-error" class="form-error" role="alert"></p></section>`;
    const count = a.answers.filter(v => v !== null).length;
    return `<a class="back-link" href="${original ? '#/mistakes' : '#/'}">← 返回${original ? '我的错题本' : '我的作业'}</a>${sourceNote}<div class="workbook-heading">${pageTitle(done ? '练习完成' : '专心算一算', esc(a.title), `${assignmentSummary(a)} · 每题 ${100 / a.questionCount} 分 · ${a.category === 'composite' ? '按每题标注的范围填写整数' : `答案是 0–${a.answerMax} 的整数`} · ${deadline(a)}`)}${done ? `<div class="score-stamp"><strong>${a.score}</strong><span>/ 100 分</span></div>` : ''}</div>
      ${done ? `<div class="result-banner"><strong>${a.score === 100 ? '全部答对，真棒！' : `答对了 ${a.results.filter(r => r.correct).length} / ${a.questionCount} 道题，再看看需要订正的地方。`}</strong><span>${date(a.submittedAt)} 提交 · 已自动批改</span></div>` : `<div class="progress-heading"><span id="progress-label">已作答 ${count} / ${a.questionCount} 题</span><span id="save-state" class="muted" role="status" aria-live="polite">${a.savedAt ? `草稿保存于 ${date(a.savedAt)}` : '停笔一会儿会自动保存，也可手动保存。'}</span></div><progress id="progress" max="${a.questionCount}" value="${count}" aria-label="作答进度"></progress>`}
      ${a.timeLimitMinutes && !done ? `<div class="timer-panel"><strong id="countdown" role="timer"></strong><span>开始于 ${date(a.startedAt)} · 最晚 ${date(a.effectiveDueAt)}（北京时间）</span></div>` : ''}<p id="deadline-state" class="deadline-message" role="status" hidden></p>${!done ? '<section id="draft-conflict" class="draft-conflict" role="alert" hidden><p></p><div class="actions"><button class="button secondary" data-action="load-saved-draft">载入已保存草稿</button><button class="button" data-action="keep-local-draft">保留本页答案并保存</button></div></section>' : ''}<form id="answer-form"><fieldset ${done ? 'disabled' : ''}><legend class="sr-only">${a.questionCount} 道计算题</legend><div class="question-grid">${a.expressions.map((expression, i) => `<div data-original-question="${i + 1}" class="question ${original && Number(original[2]) === i + 1 ? 'source-question' : ''} ${done ? (a.results[i].correct ? 'correct' : 'incorrect') : ''}"><span class="question-number">第 ${i + 1} 题${a.category === 'composite' ? ` · 答案 0–${a.answerMaxes[i]}` : ''}</span><div class="equation"><label for="answer-${i}"><span class="sr-only">第 ${i + 1} 题：</span>${esc(expression)} <span class="operator">＝</span></label><input id="answer-${i}" name="answer-${i}" type="number" min="0" max="${a.answerMaxes?.[i] ?? a.answerMax}" step="1" inputmode="numeric" autocomplete="off" aria-label="第 ${i + 1} 题答案" ${done ? '' : `aria-describedby="hint-${i}"`} value="${esc(a.answers[i])}" ${done ? 'readonly' : ''}></div>${done ? `<div class="question-feedback">${a.results[i].missing ? `漏答 · 正确答案：${a.results[i].correctAnswer}` : a.results[i].correct ? '✓ 答对了' : `✕ 正确答案：${a.results[i].correctAnswer}`}</div>` : `<span id="hint-${i}" class="draft-hint">请填写 0–${a.answerMaxes?.[i] ?? a.answerMax} 的整数。其他题可先保存。</span>`}</div>`).join('')}</div></fieldset>
      ${done ? '<div class="actions result-actions"><a class="button secondary" href="#/">返回我的作业</a><span class="muted">作业已提交，答案不能再修改。</span></div>' : `<div class="answer-actions"><div><strong>慢慢算，认真检查。</strong><p class="small muted">保存草稿后，下次登录可以接着写。</p></div><div class="actions"><button type="button" class="button secondary" data-action="save">保存草稿</button><button type="button" class="button secondary" data-action="save-leave">保存并离开</button><button type="submit" class="button" data-submit>提交作业 →</button></div></div><p id="answer-error" class="form-error" role="alert"></p>`}</form>`;
  }
  function readAnswers(form = document.querySelector('#answer-form')) {
    return Array.from({ length: state.assignment.questionCount }, (_, i) => { const value = form.elements[`answer-${i}`].value; return value === '' ? null : Number(value); });
  }
  function draftSnapshot(form, assignment) {
    const invalid = [];
    const answers = assignment.answers.map((saved, i) => {
      const input = form.elements[`answer-${i}`];
      if (input.validity.valid) return input.value === '' ? null : Number(input.value);
      invalid.push(i + 1);
      return saved;
    });
    return { answers, invalid };
  }
  const sameAnswers = (left, right) => left.every((value, i) => value === right[i]);
  let activeRecovery = null;
  const recoveryKey = id => recovery.key(session.user,id);
  const readRecovery = recovery.read;
  function rememberEdits() {
    const a = state.assignment, form = document.querySelector('#answer-form');
    if (!state.dirty || session.user?.role !== 'student' || !a || a.submittedAt || !form) return;
    const values = a.answers.map((saved, i) => {
      const field = form.elements[`answer-${i}`];
      // Number inputs do not expose unfinished tokens such as a lone minus sign.
      return field.validity.badInput ? String(saved ?? '') : field.value;
    });
    const key = recoveryKey(a.id);
    const text = recovery.write(key,{createdAt:a.createdAt,revision:a.draftRevision,values});
    activeRecovery = {key,text};
  }
  function forgetEdits() {
    if (!activeRecovery) return;
    const { key, text } = activeRecovery;
    activeRecovery = null;
    recovery.removeIfEqual(key,text);
  }
  function restoreEdits(a) {
    const key = recoveryKey(a.id), text = readRecovery(key);
    if (!text) return;
    activeRecovery = { key, text };
    let record;
    try { record = JSON.parse(text); } catch { forgetEdits(); return; }
    if (a.submittedAt || record?.createdAt !== a.createdAt || !Number.isSafeInteger(record.revision) || record.revision < 0 ||
        !Array.isArray(record.values) || record.values.length !== a.questionCount || !record.values.every(v => typeof v === 'string')) {
      forgetEdits(); return;
    }
    const form = document.querySelector('#answer-form');
    if (!form) return;
    record.values.forEach((value, i) => { form.elements[`answer-${i}`].value = value; });
    const { answers, invalid } = draftSnapshot(form, a);
    const changed = !sameAnswers(answers, a.answers);
    state.dirty = changed || invalid.length > 0;
    if (!state.dirty) { forgetEdits(); return; }
    updateProgress(form);
    if (changed && record.revision !== a.draftRevision) {
      const revision = a.draftRevision;
      a.draftRevision = record.revision;
      showDraftConflict({ code: 'DRAFT_CONFLICT', draftRevision: revision, answers: a.answers, message: '已恢复上次输入。账号中的草稿已更新，请选择要继续使用的答案。' });
      return;
    }
    saveStatus('已恢复上次输入，正在等待自动保存。');
    scheduleAutosave();
  }
  function updateProgress(form) {
    const count = [...form.querySelectorAll('.equation input')].filter(input => input.value !== '').length;
    document.querySelector('#progress').value = count;
    document.querySelector('#progress-label').textContent = `已作答 ${count} / ${state.assignment.questionCount} 题`;
  }
  function saveStatus(message) { const node = document.querySelector('#save-state'); if (node) node.textContent = message; }
  function scheduleAutosave(delay = 1000) {
    clearTimeout(autosaveTimer);
    if (session.user?.role === 'student' && state.assignment && !state.assignment.submittedAt && state.dirty && !draftConflict) autosaveTimer = setTimeout(() => saveDraft(), delay);
  }
  function showDraftConflict(error) {
    clearTimeout(autosaveTimer);
    draftConflict = { revision: error.draftRevision, answers: error.answers, submitted: error.code !== 'DRAFT_CONFLICT' };
    const panel = document.querySelector('#draft-conflict');
    if (panel) { panel.hidden = false; panel.querySelector('p').textContent = error.message; panel.querySelector('[data-action="keep-local-draft"]').hidden = draftConflict.submitted; }
    saveStatus('自动保存已暂停 · 本页答案仍保留');
  }
  async function saveDraft(manual = false) {
    if (!state.assignment || state.assignment.submittedAt || session.user?.role !== 'student' || (state.busy && !manual) || draftConflict) return false;
    clearTimeout(autosaveTimer);
    if (draftFlight) return draftFlight;
    const form = document.querySelector('#answer-form');
    if (!form) return false;
    const a = state.assignment, { answers } = draftSnapshot(form, a);
    const button = form.querySelector('[data-action="save"]');
    const current = () => isCurrent() && state.assignment === a && form.isConnected;
    let retry = false;
    saveStatus('正在保存草稿…'); if (button) button.disabled = true;
    errorAt('answer-error', '');
    const flight = (async () => {
      try {
        const saved = await api(`/assignments/${a.id}/draft`, 'PUT', { answers, draftRevision: a.draftRevision });
        if (!current()) return false;
        a.answers = saved.answers; a.savedAt = saved.savedAt; a.draftRevision = saved.draftRevision;
        const latest = draftSnapshot(form, a);
        retry = !sameAnswers(latest.answers, saved.answers);
        state.dirty = retry || latest.invalid.length > 0;
        if (!state.dirty) forgetEdits();
        else if (activeRecovery) rememberEdits();
        draftRetryDelay = 1000;
        if (retry) saveStatus('有新修改，稍后自动保存');
        else if (latest.invalid.length) saveStatus(`第 ${latest.invalid.join('、')} 题需修改，其他答案已保存。`);
        else saveStatus(`已保存 · 草稿保存于 ${date(saved.savedAt)}`);
        if (manual && !state.dirty) toast('草稿已保存，下次可以接着写。');
        return true;
      } catch (e) {
        if (!current()) return false;
        errorAt('answer-error', e.message);
        if (e.status === 409) showDraftConflict(e);
        else { retry = true; saveStatus('保存失败 · 本页答案仍保留，将自动重试'); draftRetryDelay = Math.min(30000, Math.max(3000, draftRetryDelay * 2)); }
        return false;
      } finally { if (current() && button) button.disabled = false; }
    })();
    draftFlight = flight;
    try { return await flight; }
    finally { if (draftFlight === flight) { draftFlight = null; if (current() && retry) scheduleAutosave(draftRetryDelay); } }
  }
  async function saveAndLeave() {
    if (draftConflict) {
      document.querySelector('[data-action="load-saved-draft"]')?.focus();
      return;
    }
    const form = document.querySelector('#answer-form'), a = state.assignment;
    state.busy = true;
    try {
      // Edits made while a previous save was in flight must reach the server too.
      let latest;
      do {
        if (!await saveDraft(true) || !form.isConnected) return;
        latest = draftSnapshot(form, a);
      } while (!sameAnswers(latest.answers, a.answers));
      if (latest.invalid.length && !confirm(`其他答案已保存。第 ${latest.invalid.join('、')} 题的输入无效，离开后这几题将保留上次保存的答案。确定离开吗？`)) {
        form.reportValidity();
        return;
      }
      forgetEdits();
      state.dirty = false;
      location.hash = '#/';
    } finally { state.busy = false; }
  }
  async function submitAnswers() {
    if (state.busy || !state.assignment || state.assignment.submittedAt) return;
    if (closed(state.assignment)) { syncDeadlineUI(); errorAt('answer-error', closedMessage); return; }
    const form = document.querySelector('#answer-form');
    if (!form.reportValidity()) return;
    const answers = readAnswers(form);
    clearTimeout(autosaveTimer);
    state.busy = true;
    const fieldset = form.querySelector('fieldset'); fieldset.disabled = true;
    form.querySelectorAll('button').forEach(b => { b.disabled = true; });
    errorAt('answer-error', '');
    try {
      if (draftFlight) await draftFlight;
      if (!state.assignment || !form.isConnected) return;
      if (draftConflict) { errorAt('answer-error', '请先处理草稿冲突，再确认交卷。本页答案仍保留。'); return; }
      state.assignment = await api(`/assignments/${state.assignment.id}/submit`, 'POST', { answers, draftRevision: state.assignment.draftRevision, allowIncomplete: answers.includes(null) });
      forgetEdits(); state.dirty = false; render(); toast('作业已提交，批改结果出来啦！');
    } catch (e) {
      if (e.code === 'DRAFT_CONFLICT') showDraftConflict(e);
      else if (e.status === 409 && e.message.includes('已截止')) state.assignment.isClosed = true;
      errorAt('answer-error', e.message);
    }
    finally { state.busy = false; fieldset.disabled = false; form.querySelectorAll('button').forEach(b => { b.disabled = false; }); syncDeadlineUI(); scheduleAutosave(); }
  }
  function focusMissing(event) {
    const button = event.target.closest('button[data-answer-id]');
    if (!button) return;
    const input = document.getElementById(button.dataset.answerId);
    dialog.close();
    input?.focus({ preventScroll: true });
    input?.closest('.question').scrollIntoView?.({ block: 'center' });
  }
  async function onSubmit(event, form) {
    if (form.id === 'answer-form' && !state.busy) {
      if (closed(state.assignment)) { syncDeadlineUI(); errorAt('answer-error', closedMessage); }
      else if (form.reportValidity()) {
        const missing = readAnswers(form).flatMap((answer, index) => answer === null ? [index + 1] : []);
        document.querySelector('#submit-missing').hidden = missing.length === 0;
        document.querySelector('#missing-summary').textContent = missing.length
          ? `还有 ${missing.length} 题没答。点题号可返回补答。按现有答案交卷时，空题计 0 分。` : '';
        document.querySelector('#missing-questions').innerHTML = missing.map(number =>
          `<button type="button" data-answer-id="answer-${number - 1}">第 ${number} 题</button>`
        ).join('');
        document.querySelector('#confirm-submit').textContent = missing.length ? '确认按现有答案交卷' : '确认提交';
        dialog.showModal();
      }
    }
  }
  async function onClick(event, action) {
    if (action === 'load-saved-draft' && confirm('将载入已保存的答案，放弃本页尚未保存的修改。确定继续吗？')) { forgetEdits(); state.dirty = false; await load(); }
    if (action === 'keep-local-draft' && draftConflict && !draftConflict.submitted && confirm('将以本页答案替换其他窗口已保存的草稿。确定保留本页答案吗？')) {
      state.assignment.draftRevision = draftConflict.revision;
      state.assignment.answers = draftConflict.answers ?? state.assignment.answers;
      draftConflict = null; document.querySelector('#draft-conflict').hidden = true; await saveDraft(true);
    }
    if (action === 'save') await saveDraft(true);
    if (action === 'save-leave') await saveAndLeave();
    if (action === 'start') {
      state.busy = true;
      try { state.assignment = await api(`/assignments/${state.assignment.id}/start`, 'POST', {}); render(); }
      catch (e) { errorAt('start-error', e.message); }
      finally { state.busy = false; }
    }
  }
  async function onInput(event) {
    if (event.target.closest('#answer-form')) {
      state.dirty = true;
      updateProgress(event.target.form);
      saveStatus(draftConflict ? '自动保存已暂停 · 本页答案仍保留' : '有未保存的修改，停笔后自动保存');
      scheduleAutosave();
    }
  }
  async function loadPage() {
    if (mistakeMatch) state.assignment = await api(`/mistakes/${mistakeMatch[1]}/${mistakeMatch[2]}/original`);
    else state.assignment = await api('/assignments/'+match[1]);
  }
  return {
    load: loadPage,
    render: () => workbook(state.assignment),
    tick: syncDeadlineUI,
    schedule: scheduleAutosave,
    remember: rememberEdits,
    discard: forgetEdits,
    loaded: () => restoreEdits(state.assignment),
    afterRender: syncDeadlineUI,
    dispose: resetDraftSaving,
    focusMissing,
    submitAnswers,
    onSubmit,
    onClick,
    onInput,
  };
}
