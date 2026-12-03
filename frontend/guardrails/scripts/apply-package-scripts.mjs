#!/usr/bin/env node
/**
 * 幂等地把门禁脚本并入 package.json 的 scripts。
 * 只补缺失项，不覆盖项目已有定义。
 *   node scripts/apply-package-scripts.mjs
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const pkgPath = join(ROOT, 'package.json');
if (!existsSync(pkgPath)) {
  console.error('[apply-package-scripts] 未找到 package.json');
  process.exit(1);
}

const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
pkg.scripts = pkg.scripts ?? {};

const WANT = {
  'guard:boundaries': 'node scripts/check-boundaries.mjs',
  'guard:deps': 'node scripts/check-deps.mjs',
  'guard:commit': 'node scripts/check-commit-msg.mjs',
  'guard:all': 'node scripts/check-deps.mjs && node scripts/check-boundaries.mjs',
  'check:all': 'pnpm typecheck && pnpm lint && pnpm format:check && pnpm guard:all',
};

const added = [];
for (const [k, v] of Object.entries(WANT)) {
  if (!pkg.scripts[k]) {
    pkg.scripts[k] = v;
    added.push(k);
  }
}

// 兜底：模板若缺 format:check，用 oxfmt 的检查模式补一个
if (!pkg.scripts['format:check']) {
  pkg.scripts['format:check'] = 'oxfmt --check';
  added.push('format:check');
}

writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');
console.log(
  added.length
    ? `[apply-package-scripts] 已补充 scripts：${added.join(', ')}`
    : '[apply-package-scripts] scripts 已完整，无改动',
);
