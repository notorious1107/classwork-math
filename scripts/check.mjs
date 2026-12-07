import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { walkFiles } from './discover.mjs';

const files = ['backend', 'frontend', 'scripts', 'tests'].flatMap(dir => walkFiles(process.cwd(), dir))
  .filter(file => file.endsWith('.mjs'));
if (existsSync('playwright.config.mjs')) files.push('playwright.config.mjs');
for (const file of files) {
  const result = spawnSync(process.execPath, ['--check', file], { stdio: 'inherit' });
  if (result.status !== 0) process.exit(1);
}
console.log(files.length + ' 个 JavaScript 文件语法检查通过');
