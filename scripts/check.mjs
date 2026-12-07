import { posix } from 'node:path';
import { existsSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { walkFiles } from './discover.mjs';

const files = ['backend', 'frontend', 'scripts', 'tests'].flatMap(dir => walkFiles(process.cwd(), dir))
  .filter(file => file.endsWith('.mjs'));
if (existsSync('playwright.config.mjs')) files.push('playwright.config.mjs');
const layers = {
  controllers: ['http/transport','domain/validation','adapters/roster-file'],
  services: ['domain','adapters'],
  dao: ['domain','dao/assignments','db/preview-schema'],
  db: ['db','adapters/passwords'],
  adapters: ['domain/validation'],
  domain: ['domain'],
  http: ['controllers','domain/validation','http']
};

function checkDependencies(file) {
  const source = readFileSync(file,'utf8');
  const layer = file.startsWith('backend/') && file.split('/')[1];
  const allowed = layers[layer];
  if (allowed && !['dao','db'].includes(layer) && /\bdb\.(prepare|exec)\s*\(/.test(source)) {
    throw new Error(file + ' 包含跨层 SQL');
  }
  for (const match of source.matchAll(/(?:import|export)\s+(?:[^;]*?\sfrom\s+)?['"]([^'"]+)['"]/g)) {
    const specifier = match[1];
    if (!specifier.startsWith('.')) {
      if (allowed && !['dao','db'].includes(layer) && specifier === 'node:sqlite') throw new Error(file + ' 直接依赖 SQLite');
      continue;
    }
    const target = posix.normalize(posix.join(posix.dirname(file),specifier));
    if (!existsSync(target)) throw new Error(file + ' 导入不存在的 ' + target);
    const module = target.replace(/^backend\//,'').replace(/\.mjs$/,'');
    if (allowed && !allowed.some(prefix => module === prefix || module.startsWith(prefix + '/'))) {
      throw new Error(file + ' 依赖方向错误 ' + target);
    }
    if (file.startsWith('frontend/') && !target.startsWith('frontend/')) throw new Error(file + ' 跨出前端目录 ' + target);
  }
}

for (const file of files) {
  const result = spawnSync(process.execPath, ['--check', file], { stdio: 'inherit' });
  if (result.status !== 0) process.exit(1);
  checkDependencies(file);
}
console.log(files.length + ' 个 JavaScript 文件语法检查通过');
