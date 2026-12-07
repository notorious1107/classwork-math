export function createSubmissionsDao(db) {
  return {
    get(id,sid) { return db.prepare('SELECT * FROM submissions WHERE assignment_id=? AND student_id=?').get(id,sid) ?? null; },
    startOf(id,sid) { return db.prepare('SELECT started_at FROM assignment_starts WHERE assignment_id=? AND student_id=?').get(id,sid)?.started_at ?? null; }
  };
}
