#!/usr/bin/env node
/**
 * 依赖围栏检查 —— 版本锁定、废弃依赖、包管理器一致性。
 *   node scripts/check-deps.mjs
 * 退出码：0 = 通过，1 = 有违规。
 */
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const errors = [];
const warns = [];

const pkgPath = join(ROOT, 'package.json');
if (!existsSync(pkgPath)) {
  console.error('[check-deps] 未找到 package.json，请确认在项目根目录执行');
  process.exit(1);
}
const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));

// ---------- 1. 包管理器与 Node 版本 ----------
const EXPECTED_PM = 'pnpm@10.24.0';
if (pkg.packageManager !== EXPECTED_PM) {
  errors.push(`package.json 的 packageManager 应为 "${EXPECTED_PM}"，当前为 "${pkg.packageManager ?? '(空)'}"`);
}

const nodeRange = pkg.engines?.node;
if (!nodeRange) {
  errors.push('package.json 缺少 engines.node');
} else if (!/>=\s*22\.22/.test(nodeRange) && !/>=\s*24/.test(nodeRange)) {
  errors.push(`engines.node 应为 ">=22.22.0"（或 24+），当前为 "${nodeRange}"`);
}

const nodeVersionFile = join(ROOT, '.node-version');
if (!existsSync(nodeVersionFile)) {
  warns.push('.node-version 不存在：建议固定为 22.22.x，避免 Node 23');
} else {
  const v = readFileSync(nodeVersionFile, 'utf8').trim();
  if (/^23\./.test(v)) errors.push(`.node-version 为 ${v}：禁止 Node 23`);
  else if (!/^22\.22\./.test(v) && !/^2[4-9]\./.test(v)) {
    warns.push(`.node-version 为 ${v}：规范要求 22.22.x 或 24+`);
  }
}

// ---------- 2. 废弃依赖 ----------
const FORBIDDEN_DEPS = {
  'react-router-dom': '已废弃，改用 react-router（RouterProvider 从 react-router/dom 导入）',
  eslint: '已废弃，本项目用 Oxlint',
  prettier: '已废弃，本项目用 Oxfmt',
  'tsconfig-paths': '已废弃',
  'eslint-plugin-react': '已废弃，随 ESLint 一并移除',
  'eslint-plugin-react-hooks': '已废弃，随 ESLint 一并移除',
  '@typescript-eslint/parser': '已废弃，随 ESLint 一并移除',
};
const allDeps = { ...pkg.dependencies, ...pkg.devDependencies };
for (const [name, reason] of Object.entries(FORBIDDEN_DEPS)) {
  if (allDeps[name]) errors.push(`存在废弃依赖 ${name}：${reason}`);
}

// ---------- 3. 禁止 latest / 通配 ----------
for (const [name, ver] of Object.entries(allDeps)) {
  if (typeof ver !== 'string') continue;
  if (ver === 'latest' || ver === '*' || ver === '') {
    errors.push(`依赖 ${name} 版本为 "${ver}"：禁止使用 latest / *，必须锁定版本`);
  }
}

// ---------- 4. 核心依赖版本锁定（只告警，避免与模板自身范围冲突） ----------
const CORE = {
  react: '19.3.1',
  'react-dom': '19.3.1',
  antd: '6.7.1',
  '@ant-design/icons': '6.3.4',
  'react-router': '8.5.1',
  nuqs: '2.10.2',
  vite: '8.3.8',
  tailwindcss: '3',
};
for (const [name, expect] of Object.entries(CORE)) {
  const actual = allDeps[name];
  if (!actual) {
    warns.push(`核心依赖 ${name} 未安装（模板应为 ${expect}）`);
    continue;
  }
  const bare = String(actual).replace(/^[\^~]/, '');
  if (!bare.startsWith(expect)) {
    warns.push(`核心依赖 ${name} 为 "${actual}"，模板锁定 "${expect}"；跨 major 升级需走评审`);
  }
}

// ---------- 5. 锁文件 ----------
if (!existsSync(join(ROOT, 'pnpm-lock.yaml'))) {
  warns.push('pnpm-lock.yaml 不存在：首次安装后必须提交');
}
if (!existsSync(join(ROOT, 'skills-lock.json'))) {
  warns.push('skills-lock.json 不存在：scaffold 应生成并提交（记录 skills 来源/commit/hash）');
}
for (const f of ['package-lock.json', 'yarn.lock']) {
  if (existsSync(join(ROOT, f))) errors.push(`存在 ${f}：本项目只允许 pnpm`);
}

// ---------- 6. 脚本门禁 ----------
const scripts = pkg.scripts ?? {};
for (const s of ['lint', 'format:check', 'typecheck', 'test', 'build']) {
  if (!scripts[s]) warns.push(`package.json 缺少脚本 "${s}"，CI 门禁无法执行`);
}

// ---------- 输出 ----------
for (const w of warns) console.warn(`  warn  ${w}`);
if (errors.length) {
  console.error(`\n[check-deps] 失败：${errors.length} 项违规\n`);
  for (const e of errors) console.error(`  error ${e}`);
  process.exit(1);
}
console.log(`[check-deps] 通过（${Object.keys(allDeps).length} 个依赖，${warns.length} 条提示）`);
