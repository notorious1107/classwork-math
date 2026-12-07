import { fail } from '../domain/validation.mjs';

export function createAssignmentAccess({ assignments }) {
  function withClasses(paper) {
    const classes = assignments.classesOf(paper.id), source = assignments.sourceOf(paper.id);
    return { ...paper, classes, classIds: classes.map(c => c.id), ...(source ? { remediationSource:source } : {}) };
  }
  function load(id) {
    const paper = assignments.get(id);
    if (!paper) fail('missing','作业不存在');
    return withClasses(paper);
  }
  return { withClasses, load };
}
