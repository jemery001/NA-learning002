/**
 * lint-staged 配置（配合 husky pre-commit）
 * 只对暂存文件跑，保证提交门禁足够快。
 */
export default {
  '*.{ts,tsx,js,jsx,mjs,cjs}': [
    'oxlint --fix --deny-warnings',
    'oxfmt --write',
  ],
  '*.{json,jsonc,md,mdx,css,scss,html,yml,yaml}': [
    'oxfmt --write',
  ],
};
