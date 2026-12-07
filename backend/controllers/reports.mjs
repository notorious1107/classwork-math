import { json } from '../http/transport.mjs';

export function createReportsController(service) {
  return {
    getReport: ({session, params, query}) => json(service.getReport(session, Number(params.id), query)),
    async exportGrades({session, params, query}) {
      const {buffer, disposition} = await service.exportGrades(session, Number(params.id), query);
      return {kind:'file',status:200,bytes:buffer,headers:{'Content-Type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition':disposition,'Content-Length':buffer.length}};
    }
  };
}
