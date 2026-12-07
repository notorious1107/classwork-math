export function createAccountsDao(db) {
  return {
    byUsername(name) { return db.prepare('SELECT * FROM users WHERE username=?').get(name) ?? null; },
    byId(id) { return db.prepare('SELECT * FROM users WHERE id=?').get(id) ?? null; },
    teacherHash() { return db.prepare("SELECT password_hash FROM users WHERE role='teacher'").get().password_hash; },
    userForSession(hash, now) {
      return db.prepare('SELECT u.* FROM users u JOIN sessions s ON s.user_id=u.id WHERE s.token_hash=? AND s.expires>?').get(hash,now) ?? null;
    },
    activeSession(hash,id,now) { return !!db.prepare('SELECT 1 FROM sessions WHERE token_hash=? AND user_id=? AND expires>?').get(hash,id,now); },
    pruneExpired(now) { db.prepare('DELETE FROM sessions WHERE expires<=?').run(now); },
    addSession(hash,id,expires) { db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(hash,id,expires); },
    deleteSession(hash) { db.prepare('DELETE FROM sessions WHERE token_hash=?').run(hash); },
    revokeForUser(id, keepHash = null) { db.prepare('DELETE FROM sessions WHERE user_id=? AND (? IS NULL OR token_hash<>?)').run(id,keepHash,keepHash); },
    changeHashIfMatch(id, oldHash, newHash) { return db.prepare("UPDATE users SET password_hash=? WHERE id=? AND role='student' AND password_hash=?").run(newHash,id,oldHash).changes; },
    resetHashIfClass(id,classId,hash) { return db.prepare("UPDATE users SET password_hash=? WHERE id=? AND role='student' AND COALESCE(class_id,1)=?").run(hash,id,classId).changes; },
    insertStudent({username,name,hash,classId}, onDuplicate) {
      const conflict = onDuplicate === 'skip' ? ' ON CONFLICT(username) DO NOTHING' : '';
      const row = db.prepare("INSERT INTO users(username,name,password_hash,role,class_id) VALUES(?,?,?,'student',?)"+conflict).run(username,name,hash,classId);
      return row.changes ? Number(row.lastInsertRowid) : null;
    },
    moveStudent(id,classId) { return db.prepare("UPDATE users SET class_id=? WHERE id=? AND role='student'").run(classId,id).changes; },
    listStudents(classId) {
      return db.prepare("SELECT id,username,name,COALESCE(class_id,1) AS classId FROM users WHERE role='student' AND (? IS NULL OR COALESCE(class_id,1)=?) ORDER BY id").all(classId,classId);
    }
  };
}
