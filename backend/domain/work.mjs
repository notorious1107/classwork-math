export function submissionWindow(assignment, startedAt, now) {
  const classEnd = assignment.dueAt ? Date.parse(assignment.dueAt) : Infinity;
  const personalEnd = assignment.timeLimitMinutes && startedAt
    ? Date.parse(startedAt) + assignment.timeLimitMinutes * 60_000 : Infinity;
  const end = Math.min(classEnd, personalEnd);
  return {
    startedAt, effectiveDueAt: Number.isFinite(end) ? new Date(end).toISOString() : null,
    deadlineSource: personalEnd < classEnd ? 'personal' : assignment.dueAt ? 'class' : null,
    isClosed: now >= end
  };
}
