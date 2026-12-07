import { writeFileSync } from 'node:fs';
import { relative } from 'node:path';

export default async function* report(events) {
  const cases = [];
  for await (const { type, data } of events) {
    if (type === 'test:stderr') yield data.message;
    if (type !== 'test:pass' && type !== 'test:fail') continue;
    const match = /^\[([^\]]+)\]/.exec(data.name);
    const status = data.skip ? 'skip' : data.todo ? 'todo' : type.slice(5);
    const file = relative(process.cwd(), data.file).replaceAll('\\', '/');
    cases.push({ file, id: match?.[1], title: data.name, status, duration: data.details?.duration_ms });
    yield status + ' ' + data.name + '\n';
    if (data.details?.error) yield (data.details.error.cause?.stack || data.details.error.stack) + '\n';
  }
  writeFileSync(process.env.CLASSWORK_CASE_RESULTS, JSON.stringify(cases, null, 2));
}
