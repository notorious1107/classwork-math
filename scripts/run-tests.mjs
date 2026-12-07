import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { selectTests } from './discover.mjs';

const root = process.cwd();
const scripts = fileURLToPath(new URL('.', import.meta.url));
const catalog = JSON.parse(readFileSync(resolve(root, 'tests/scenarios.json'), 'utf8'));
const [mode = 'node', ...args] = process.argv.slice(2);
const file = args[0] === '--file' && args[1]?.replaceAll('\\', '/');
if (args.length && (!file || args.length !== 2)) throw new Error('用法：<层名> [--file tests/…]');

function node(args, env = {}) {
  const child = spawnSync(process.execPath, args, { cwd: root, stdio: 'inherit', env: { ...process.env, ...env } });
  if (child.error) throw child.error;
  return child.status === 0;
}

function reconcile(expected, actual) {
  const remaining = new Map(expected.map(c => [c.id, c.file]));
  if (remaining.size !== expected.length) throw new Error('登记表包含重复 ID');
  for (const row of actual) {
    if (!row.id || remaining.get(row.id) !== row.file || row.status !== 'pass') {
      throw new Error([row.file, row.id || row.title, row.status, '未通过或未正确登记'].join(' '));
    }
    remaining.delete(row.id);
  }
  if (remaining.size) throw new Error('漏跑 ' + [...remaining].map(([id, path]) => path + ' [' + id + ']').join(', '));
}

function runLayer(layer, tz) {
  const files = selectTests(root, { layer, file });
  const expected = catalog.cases.filter(c => c.layer !== 'browser' && (!file || c.file === file) && (!layer || c.layer === layer));
  const registered = new Set(expected.map(c => c.file));
  for (const path of files) if (!registered.has(path)) throw new Error('未登记的文件 ' + path);
  for (const path of registered) if (!files.includes(path)) throw new Error('未发现的文件 ' + path);
  mkdirSync('test-results', { recursive: true });
  const report = resolve('test-results', [layer || 'node', (tz || 'local').replaceAll('/', '-'), randomUUID()].join('-') + '.json');
  const ok = node(['--experimental-sqlite', '--test', '--test-concurrency=3', '--test-reporter', new URL('./case-reporter.mjs', import.meta.url).href, ...files],
    { CLASSWORK_CASE_RESULTS: report, ...(tz ? { TZ: tz } : {}) });
  reconcile(expected, JSON.parse(readFileSync(report, 'utf8')));
  if (!ok) throw new Error('测试进程失败 ' + report);
  console.log(files.length + ' 个文件，' + expected.length + ' 项通过。' + report);
}

if (mode === 'tz') {
  for (const tz of ['Asia/Shanghai', 'America/Los_Angeles']) runLayer(undefined, tz);
} else {
  runLayer(mode === 'node' ? undefined : mode);
}
