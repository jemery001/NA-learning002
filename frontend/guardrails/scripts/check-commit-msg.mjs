#!/usr/bin/env node
/**
 * 提交信息围栏 —— Conventional Commits 子集，不依赖 commitlint。
 *   node scripts/check-commit-msg.mjs "<提交信息文件路径>"
 * husky 传入 $1（.git/COMMIT_EDITMSG）。退出码 1 阻断提交。
 */
import { readFileSync } from 'node:fs';

const file = process.argv[2];
if (!file) {
  console.error('[check-commit-msg] 用法：node scripts/check-commit-msg.mjs <COMMIT_EDITMSG>');
  process.exit(1);
}

const raw = readFileSync(file, 'utf8');
const subject = raw.split('\n').find((l) => l.trim() && !l.startsWith('#'))?.trim() ?? '';

const TYPES = [
  'feat', 'fix', 'refactor', 'perf', 'style',
  'docs', 'test', 'build', 'ci', 'chore', 'revert',
];
const re = new RegExp(`^(${TYPES.join('|')})(\\([\\w./-]+\\))?!?:\\s+.+$`);

if (!subject) {
  console.error('[check-commit-msg] 提交信息为空');
  process.exit(1);
}
// 合并提交放行
if (/^Merge (branch|remote-tracking branch|pull request)/.test(subject)) process.exit(0);
// revert 提交放行
if (/^Revert "/.test(subject)) process.exit(0);

if (!re.test(subject)) {
  console.error('[check-commit-msg] 提交信息不符合规范：');
  console.error(`  ${subject}`);
  console.error('');
  console.error('  格式：<type>(<scope>): <subject>');
  console.error(`  type：${TYPES.join(' | ')}`);
  console.error('  示例：feat(task): 支持任务按标签下发');
  console.error('        fix(exam): 修复断网后答案未回传');
  process.exit(1);
}
if (subject.length > 100) {
  console.error(`[check-commit-msg] 标题过长（${subject.length} > 100），请精简`);
  process.exit(1);
}
