import { formatExpression, inferCategory, questionCategoriesFor } from '../store.mjs';
import { practiceOptions } from '../questions.mjs';

export function decodeAssignment(row) {
  const questions = JSON.parse(row.questions);
  const category = row.category ?? inferCategory(questions);
  const questionCategories = questionCategoriesFor(row, questions), selectedCategories = row.selected_categories ? JSON.parse(row.selected_categories) : category === 'composite' ? [...new Set(questionCategories)] : [category];
  const answerMaxes = questionCategories.map(c => c === 'mixed-100' ? 100 : 20);
  return {
    id: row.id, title: row.title, createdAt: row.created_at, category, questionCount: questions.length, dueAt: row.due_at ?? null,
    timeLimitMinutes: row.time_limit_minutes ?? null,
    difficulty: row.difficulty ?? null, grade: row.mixed_grade ?? null, knowledgePoints: row.knowledge_points ? JSON.parse(row.knowledge_points) : [],
    knowledgePointNames: row.knowledge_points ? JSON.parse(row.knowledge_points).map(id => practiceOptions.topics.find(t => t.id === id)?.name ?? id) : [],
    selectedCategories, questionCategories, components: selectedCategories.map(category => ({ category, count: questionCategories.filter(c => c === category).length })),
    answerMax: Math.max(...answerMaxes), answerMaxes,
    questions, expressions: questions.map(q => formatExpression(q))
  };
}

export function createAssignmentsDao(db) {
  return {
    hasAny() { return !!db.prepare('SELECT id FROM assignments LIMIT 1').get(); },
    get(id) { const row = db.prepare('SELECT * FROM assignments WHERE id=?').get(id); return row ? decodeAssignment(row) : null; },
    classesOf(id) {
      return db.prepare('SELECT c.id,c.name FROM classes c JOIN assignment_classes ac ON ac.class_id=c.id WHERE ac.assignment_id=? ORDER BY c.id').all(id);
    },
    sourceOf(id) {
      return db.prepare('SELECT source_assignment_id AS assignmentId,question_number AS questionNumber FROM remedial_assignments WHERE assignment_id=?').get(id) ?? null;
    }
  };
}
