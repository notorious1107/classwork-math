import { createReportsDao } from './dao/reports.mjs';
import { createAssignmentsDao } from './dao/assignments.mjs';
import { createClassesDao } from './dao/classes.mjs';
import { createAssignmentAccess } from './services/assignment-access.mjs';
import { createReportsService } from './services/reports.mjs';

export function createServices({ db, clock = Date.now, auth = { recheck: session => session.recheck() } }) {
  const classes = createClassesDao(db), assignments = createAssignmentsDao(db);
  const access = createAssignmentAccess({ assignments });
  const reports = createReportsService({ reports:createReportsDao(db), classes, access, clock, auth });
  return { reports, access };
}
