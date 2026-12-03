#!/usr/bin/env node
/**
 * 结构围栏检查 —— 不依赖任何第三方包，直接用 node 运行。
 *   node scripts/check-boundaries.mjs
 * 退出码：0 = 通过，1 = 有违规。
 */
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join, relative, extname, resolve, dirname } from 'node:path';

const ROOT = process.cwd();
const SRC = join(ROOT, 'src');
const CODE_EXT = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs']);
const errors = [];
const warns = [];

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.')) continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (CODE_EXT.has(extname(name))) out.push(p);
  }
  return out;
}

/** 抓取所有 import / export-from / 动态 import 的模块说明符 */
function importsOf(code) {
  const specs = [];
  const re =
    /(?:import\s+(?:[^'"]*?\s+from\s+)?|export\s+[^'"]*?\s+from\s+|import\s*\(\s*)['"]([^'"]+)['"]/g;
  let m;
  while ((m = re.exec(code)) !== null) specs.push(m[1]);
  return specs;
}

function lineOf(code, index) {
  return code.slice(0, index).split('\n').length;
}

// ---------- 1. 废弃依赖与禁用导入 ----------
const FORBIDDEN_IMPORTS = [
  { spec: 'react-router-dom', msg: '已废弃：RouterProvider 从 react-router/dom 导入' },
  { spec: 'tsconfig-paths', msg: '已废弃：不要使用 tsconfig-paths' },
  { spec: 'eslint', msg: '已废弃：本项目用 Oxlint' },
  { spec: 'prettier', msg: '已废弃：本项目用 Oxfmt' },
];

// ---------- 2. 文件级规则 ----------
const files = walk(SRC);
if (files.length === 0) {
  console.error('[check-boundaries] 未找到 src/ 下的源码，跳过检查（请确认在项目根目录执行）');
  process.exit(0);
}

for (const file of files) {
  const rel = relative(ROOT, file).replace(/\\/g, '/');
  const code = readFileSync(file, 'utf8');
  const specs = importsOf(code);

  for (const spec of specs) {
    // 2.1 废弃依赖
    for (const f of FORBIDDEN_IMPORTS) {
      if (spec === f.spec || spec.startsWith(f.spec + '/')) {
        errors.push(`${rel} → import "${spec}"：${f.msg}`);
      }
    }

    // 2.2 axios 只允许出现在 src/network/
    if ((spec === 'axios' || spec.startsWith('axios/')) && !rel.startsWith('src/network/')) {
      errors.push(`${rel} → import "${spec}"：HTTP 请求只能写在 src/network/，页面层请调用 network 导出的函数`);
    }

    // 2.3 components 不得反向依赖 pages
    if (rel.startsWith('src/components/')) {
      const abs = spec.startsWith('@/')
        ? spec.replace(/^@\//, 'src/')
        : spec.startsWith('.')
          ? relative(ROOT, resolve(dirname(file), spec)).replace(/\\/g, '/')
          : null;
      if (abs && (abs.startsWith('src/pages/') || abs.startsWith('src/pages'))) {
        errors.push(`${rel} → import "${spec}"：components 不得依赖 pages（依赖方向应为 pages → components）`);
      }
    }

    // 2.4 深层相对路径
    if (spec.startsWith('../../../')) {
      errors.push(`${rel} → import "${spec}"：跨层相对路径过深，改用 @/ 别名`);
    }
  }

  // 2.5 页面目录不得出现通用组件命名
  if (rel.startsWith('src/pages/') && /\/(Base|Common|Shared)[A-Z]\w*\.(tsx|ts)$/.test(rel)) {
    warns.push(`${rel}：疑似通用组件放在页面目录，考虑下沉到 src/components/`);
  }
}

// ---------- 3. main.tsx 生命周期 ----------
const mainTsx = join(SRC, 'main.tsx');
if (existsSync(mainTsx)) {
  const code = readFileSync(mainTsx, 'utf8');
  for (const hook of ['bootstrap', 'mount', 'unmount', 'update']) {
    const re = new RegExp(`export\\s+(?:async\\s+)?function\\s+${hook}\\b|export\\s+(?:const|let)\\s+${hook}\\b`);
    if (!re.test(code)) {
      errors.push(`src/main.tsx：缺少 qiankun 生命周期导出 ${hook}`);
    }
  }
} else {
  warns.push('src/main.tsx 不存在，跳过 qiankun 生命周期检查');
}

// ---------- 4. 仓库根目录废弃配置 ----------
for (const f of [
  '.eslintrc',
  '.eslintrc.js',
  '.eslintrc.cjs',
  '.eslintrc.json',
  '.eslintrc.yml',
  'eslint.config.js',
  'eslint.config.mjs',
  '.prettierrc',
  '.prettierrc.js',
  '.prettierrc.json',
  '.prettierignore',
  'package-lock.json',
  'yarn.lock',
]) {
  if (existsSync(join(ROOT, f))) {
    errors.push(`仓库根目录存在 ${f}：该项目使用 Oxlint/Oxfmt + pnpm，请删除`);
  }
}

// ---------- 输出 ----------
for (const w of warns) console.warn(`  warn  ${w}`);
if (errors.length) {
  console.error(`\n[check-boundaries] 失败：${errors.length} 项违规\n`);
  for (const e of errors) console.error(`  error ${e}`);
  process.exit(1);
}
console.log(`[check-boundaries] 通过（检查 ${files.length} 个文件，${warns.length} 条提示）`);
