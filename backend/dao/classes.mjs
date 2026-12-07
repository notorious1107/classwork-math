export function createClassesDao(db) {
  return {
    get(id) { return db.prepare('SELECT id,name FROM classes WHERE id=?').get(id) ?? null; }
  };
}
