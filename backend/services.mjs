import { createAccountsDao } from './dao/accounts.mjs';
import { runInTransaction } from './db/transaction.mjs';
import { createAuthService } from './services/auth.mjs';
import { createRosterService } from './services/roster.mjs';
import { createReportsDao } from './dao/reports.mjs';
import { createAssignmentsDao } from './dao/assignments.mjs';
import { createClassesDao } from './dao/classes.mjs';
import { createAssignmentAccess } from './services/assignment-access.mjs';
import { createReportsService } from './services/reports.mjs';

export function createServices({ db, clock = Date.now, authClock = Date.now }) {
  const classes = createClassesDao(db), assignments = createAssignmentsDao(db);
  const accounts = createAccountsDao(db), tx = fn => runInTransaction(db,fn);
  const auth = createAuthService({accounts,classes,authClock,tx});
  const roster = createRosterService({accounts,classes,tx});
  const access = createAssignmentAccess({ assignments });
  const reports = createReportsService({ reports:createReportsDao(db), classes, access, clock, auth });
  return { reports, access, auth, roster };
}
