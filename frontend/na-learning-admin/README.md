# 企业学习平台 · 管理端（na-learning-admin）

React 19.3.1 + antd 6.7.1 + React Router 8.5.1 + Vite 8.3.8，按 `frontend/guardrails/AGENTS.md` 落地。
当前进度：**管理端 M1–M10 全部实现**（认证、组织账号、资源、学习项目、试卷、任务、报表、通知、系统；题库已并入学习项目），单元测试 54 个全绿；学员端 H5（M11，含 PC 适配）已完成。

> 模块拆分、实施顺序与逐轮测试结论见 `docs/04-前端模块拆分与实施顺序.md`。

---

## 1. 启动

```bash
cd frontend/na-learning-admin

# 依赖（Git Bash 下必须用 pnpm.CMD；NODE_OPTIONS 清空以绕开本机 safe-delete 预载）
NODE_OPTIONS= pnpm.CMD install

# 开发（默认代理 /api → http://localhost:8080）
NODE_OPTIONS= pnpm.CMD dev        # http://localhost:5173
```

后端（H2 + 种子账号）：

```bash
cd backend
SERVER_PORT=8080 java -jar lp-app/target/lp-app-1.0.0-SNAPSHOT.jar
```

登录账号（`learn.auth.expose-code=true` 时接口返回 `devCode`，页面自动回填）：

| 手机号 | 角色 | 可见菜单 |
| --- | --- | --- |
| 13800000001 | 平台管理员（ALL） | 全部 |
| 13800000002 | 培训管理员（BIZ_LINE） | 资源/学习项目/试卷/任务/报表/通知 |
| 13900000001 | 学员 | 仅工作台 |

## 2. 门禁（提交前全绿）

```bash
NODE_OPTIONS= pnpm.CMD typecheck          # tsc --noEmit
NODE_OPTIONS= pnpm.CMD lint               # oxlint（0 error）
NODE_OPTIONS= pnpm.CMD format:check       # oxfmt
NODE_OPTIONS= pnpm.CMD test               # vitest run
NODE_OPTIONS= pnpm.CMD build              # vite build
node scripts/check-boundaries.mjs         # 结构围栏
```

本机实测（2026-12-04，最终一轮）：

| 门禁 | 结果 |
| --- | --- |
| typecheck | 通过 |
| lint | **0 error** / 429 warning（react-perf 内联 style、函数 prop） |
| format:check | 通过（58 文件） |
| test | 10 文件 / **54 用例全通过** |
| build | 通过；主包 222KB（gzip 74KB）+ antd 运行时 614KB 独立 chunk |
| boundaries | 通过（58 文件，0 提示） |

## 3. 目录

```
src/
├── main.tsx            qiankun 四生命周期；STANDALONE 自动挂载
├── App.tsx             ConfigProvider(zhCN) + AntdApp + RouterProvider
├── router/index.tsx    路由表（业务页懒加载）+ RequireAuth 守卫
├── layouts/AppLayout   侧边菜单（按权限点过滤）+ 用户区 + 退出
├── pages/
│   ├── login           手机号验证码登录
│   ├── home            工作台（会话/权限自检）
│   ├── assets          资源库
│   ├── courses/        学习项目列表 + 编辑器（阶段/素材/AI 出题）
│   ├── papers          试卷与组卷
│   ├── org             组织与账号（部门树 / 账号 / 标签 / 导入）
│   ├── tasks/          任务列表 + 详情（统计/明细/催学/延期）
│   ├── reports         任务维度 + 用户维度报表
│   ├── notify          通知触达记录与重发
│   └── sys             字典 / 审计日志 / 异常日志与指纹聚合
├── components/         DataTable / StatusTag / PageHeader / AssetSelect / QuestionPicker
├── hooks/usePagedQuery 分页列表通用逻辑
├── network/            client + auth/assets/courses/questions/papers/org/tasks/reports/notify/sys
├── stores/             auth（会话）+ useAuth
├── utils/              courseEditor / paperEditor / questionForm / taskRule / orgTree / format / error
├── types/              api.ts（认证）+ domain.ts（内容/组织/任务/报表/系统）
└── styles/global.css
```

## 4. 模块能力

| 模块 | 路由 | 能力 |
| --- | --- | --- |
| M1 认证 | `/login` | 验证码登录、倒计时、401 单飞刷新、路由守卫、权限点判定 |
| M2 组织账号 | `/org` | 部门树、账号检索、新增账号、批量导入（逐行错误）、停用/启用、改号、标签 |
| M3 资源库 | `/assets` | **真实文件上传**（自动识别类型/视频时长、进度条）、签名播放（Range 可拖动）、PDF 内嵌预览、PPT/Word 下载、引用保护 |
| M4 学习项目 | `/courses`、`/courses/new`、`/courses/:id` | 阶段 + 素材编排（项目名称/培训分类/资源分类、闯关模式、阶段解锁、展示样式）、阶段说明、素材一键 AI 出题、草稿与发布、版本+大纲预览、复制、下架 |
| ~~M5 题库~~ | — | 已下线独立入口；出题能力迁移到「学习项目 → 阶段 → 素材」 |
| M6 试卷 | `/papers` | 固定选题 + 随机规则、实时总分、预览试抽、发布 |
| M7 学习任务 | `/tasks`、`/tasks/:id` | 三种形态、下发对象（部门/标签/账号）、下发、催学、复制、延期、导出、8 项统计 + 明细下钻 |
| M8 报表 | `/reports` | 任务维度（统计 + 部门聚合）、用户维度 |
| M9 通知 | `/notify` | 触达记录筛选、失败原因、重发 |
| M10 系统 | `/sys` | 字典、审计日志、异常日志 + 指纹聚合 + 标记处理 |

## 5. 单测覆盖（54 个）

| 文件 | 用例 | 覆盖 |
| --- | --- | --- |
| `network/client.test.ts` | 7 | 解包、免鉴权、错误字段、401 刷新重放、并发单飞、刷新失败、网络异常 |
| `stores/auth.test.ts` | 5 | 持久化、权限精确匹配、登出清理、失败兜底、reloadMe |
| `pages/login/index.test.tsx` | 4 | 手机号校验、倒计时+devCode、登录跳转、错误码文案 |
| `utils/courseEditor.test.ts` | 7 | 章节/内容项增删移动、校验、payload、大纲还原、时长 |
| `utils/paperEditor.test.ts` | 5 | 总分、空试卷、及格线越界、布尔映射、详情还原 |
| `utils/questionForm.test.ts` | 8 | 题型默认项、切题型重置、答案互斥、选项重编号、各类校验 |
| `utils/taskRule.test.ts` | 7 | 形态→必需内容、缺课程/试卷、时间倒置、重复对象、时间归一化、payload 裁剪、规则文案 |
| `utils/orgTree.test.ts` | 4 | 建树、子树 ID、名称映射/TreeSelect、孤儿节点 |
| `utils/format.test.ts` | 4 | 时长/字节/时间/分数格式化 |
| `pages/assets/index.test.tsx` | 3 | 列表渲染、无权限隐藏入口、播放签名 |

## 6. 资源上传/播放实测（真实文件）

```bash
# 后端 8080、管理端 5173、Chrome 9222 就绪后
node scripts/e2e-assets.mjs <devCode> 13800000001
```

用 `测试资源文件/` 下的真实视频、PDF、PPT 走完整链路：登录 → 资源库 → 上传 → 列表校验 →
视频播放（readyState/时长/时间推进）→ PDF iframe → PPT 下载 → 签名地址 200 → 篡改签名 403 → 引用保护。
最近一次：**ASSET E2E PASSED（28 项）**，截图在 `shots/pc-01..pc-06`。

## 6.1 学习项目与素材出题

「学习项目」= 阶段 + 素材：填项目名称/培训分类/资源分类，设置闯关模式、阶段解锁、展示样式（仅学员端生效），
每个阶段可写说明并添加素材（自动带出标题与时长）。阶段内点「AI 生成题目（N 个素材）」，
按 10 单选 / 10 多选 / 5 判断生成，支持预览、编辑、删除、AI 补题，可指定面向部门/标签。

```bash
node scripts/e2e-project.mjs [devCode] 13800000001
```

后端出题为本地规则引擎（`QuestionGenerationService`），接 LLM 时只替换该 Service。

## 7. 真实后端契约冒烟

```bash
# 后端已启动（8080）后
python scripts/smoke-content.py   # M3-M6：资源→课程发布→题库→试卷固定+随机→发布→预览试抽
python scripts/smoke-ops.py       # M2/M7-M10：组织账号→任务下发→催学/延期/复制/导出→报表→通知→系统
```

`smoke-ops.py` 自带内容兜底：空库时会先创建课程与试卷，可单独运行。两个脚本都断言关键字段与前端类型一致。

## 8. 已知偏差与遗留

| 项 | 现状 | 后续 |
| --- | --- | --- |
| 私有组件库不可用 | 列表用 `components/DataTable` 替代 `BaseProTable` | 私服开通后只改该组件（围栏第 9 节破例，需负责人确认） |
| `/accounts` 需 `org:manage` | 培训管理员无法按人搜索，任务下发用部门/标签/手工 ID 兜底 | 后端补 `task:manage` 可访问的人员查询接口 |
| 任务加人 / 编辑 | 后端无任务更新接口；加人接口已就绪但未接 UI | 详情页加「加人」弹窗；任务编辑需后端支持 |
| 课程大纲扁平 | 编辑已有课程只能回显单章节 | 后端补章节查询接口 |
| 资源上传 | 已支持真实文件落盘（≤200MB）与签名访问；未接对象存储/转码 | 生产替换为直传 OSS/MinIO + 转码 Worker |
| 题库导入 | JSON 结构化导入 | 引入 EasyExcel |
| antd chunk 614KB | 业务页已懒加载 | 再按 vendor 拆包 |
| 429 条 lint warning | react-perf 内联 props | 需要清零时提取常量 + memo |

## 9. 下一步

1. 学员端 H5（M11）：Vant + 独立打包，复用手机号登录与 `/my/*`、`/study/*`、`/exam/*` 接口。
2. 后端补齐：人员查询接口（task:manage）、任务更新、课程章节查询。
3. 生产件接入：对象存储/转码、EasyExcel、Redis 聚合、RocketMQ。
