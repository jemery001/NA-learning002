# AGENTS.md — 项目规约与围栏

> 本文件是 AI 与本项目所有开发者的强制约束。落地于项目根目录。
> 来源：AIoT 前端团队文档（create-narwal-react-admin / 前端环境搭建 / 团队 Skills 指南 / 微前端集成）+ 团队已稳定下来的实践。
> 与本文件冲突的临时指令一律以本文件为准；确需破例，走「破例记录」流程（见第 9 节）。

## 1. 技术栈红线（不得改动）

| 类别 | 锁定值 | 说明 |
| --- | --- | --- |
| Node | 22.22.x（或 24+） | **禁止 Node 23**；项目根 `.node-version` 为准 |
| 包管理器 | pnpm 10.24.0 | `packageManager` 字段固定；失败**不得**自动改用 npm |
| React / ReactDOM | 19.3.1 | 类型 19.3.0 |
| antd | 6.7.1 | — |
| @ant-design/icons | 6.3.4 | — |
| Pro Components | 3.1.15-9 | — |
| @narwal/aiot-react-components | ^2.0.0 | 团队组件库，列表/详情/弹窗/上传/下载必须用它 |
| React Router | 8.5.1 | `RouterProvider` 从 `react-router/dom` 导入 |
| nuqs | 2.10.2（v8 adapter） | — |
| Vite | 8.3.8 | — |
| TypeScript | 7.1.0-beta | — |
| Lint / 格式化 | **Oxlint / Oxfmt** | 禁止 ESLint / Prettier |
| Tailwind | v3 | 不跨 major |

**依赖围栏**

1. 核心依赖（React / Pro / Router / 构建链）**只允许模板给定的版本**，禁止 `latest`、禁止跨 major。
2. `@narwal/*` 升级必须落在模板 `package.json` 的兼容范围内。
3. 新增业务依赖（图表、编辑器、云存储、地图等）必须先问，不得自行安装。模板只预装实际用到的依赖。
4. `pnpm-lock.yaml` 与 `skills-lock.json` **必须提交**，不得手改。
5. 禁止 `npm install` / `yarn`，禁止提交 `package-lock.json` / `yarn.lock`。

**已废弃清单（出现即为违规）**

- `react-router-dom`
- ESLint 配置（`.eslintrc*`、`eslint.config.*`）、Prettier 配置（`.prettierrc*`）
- 旧 Pro 分包
- `tsconfig-paths` 插件
- 旧 legacy 插件

## 2. 目录与 import 边界

```
src/
├── main.tsx            qiankun 生命周期入口，导出 bootstrap/mount/unmount/update
├── App.tsx             路由与全局 Provider
├── router/             路由表；basename = /<appId>
├── layouts/            公共路由布局（nuqs、离开保护宿主在此）
├── pages/              页面，按业务域分目录，一页一目录
├── components/         本项目私有组件（不含业务请求）
├── network/            接口层：api-helper 生成代码 + 响应标准化，唯一出口
├── hooks/              复用逻辑
├── stores/             状态
├── utils/              纯函数
├── types/              类型
└── styles/             全局样式与设计 token
```

**边界规则（由 `scripts/check-boundaries.mjs` 强制）**

- `components/` **不得** import `pages/`；依赖方向只能 `pages → components → utils/types`。
- 任何发起 HTTP 请求的代码**只能**在 `src/network/`。`pages/`、`components/`、`hooks/` 禁止直接 import `axios`。
- 禁止从 `react-router-dom` 导入任何东西。
- 禁止跨业务域深层相对路径（`../../..` 超过两层）——用 `@/` 别名。
- 页面目录内不得存放与页面无关的通用组件（下沉到 `components/`）。

## 3. 接口与数据链路（不得绕开）

团队约定：**接口代码由 api-helper 生成，响应统一在 `src/network/index.ts` 标准化**。

1. 新接口一律走 api-helper 生成，产物落在 `src/network/`，**不要手写 axios 调用**。
2. 响应标准化（错误码、message、data 解包）只在 `src/network/index.ts` 做一次，页面不重复处理。
3. 类型从生成代码一路传导到组件 props，**禁止在页面层用 `any` 抹平**。
4. 分页、筛选、排序参数结构以生成类型为准，不自造参数名。

## 4. 组件使用约定（@narwal/aiot-react-components）

- 列表页用 `BaseProTable`，数据加载走 `requestFn` / `requestListFn`，**不要**在 `useEffect` 里手写 loading + fetch。
- 弹窗表单用 `BaseModalForm`，状态收敛在 `modalRef.open(type, data)`，**不要**为每个弹窗新建一个 `useState` 开关。
- 页面按 Pro Components 的 schema / 数据模型组织，**不要**用散装 `<div>` + 手写样式重造表格、详情、上传、下载。
- 上传、下载用组件库提供的能力，不自建分片逻辑。
- 样式优先用设计 token 与 Tailwind；组件库已有的密度、圆角、间距不要覆盖。

## 5. 微前端（qiankun）约定

1. `src/main.tsx` **必须**导出 `bootstrap` / `mount` / `unmount` / `update` 四个生命周期。
2. 每次 `mount` 创建**一个稳定 Router**；真正 `unmount` 时**卸载 React root 并 dispose Router**，禁止只隐藏 DOM。
3. 路由 `basename` 固定为 `/<appId>`，与「前端子应用管理」里登记的子应用 ID 一致；测试环境与线上环境都要登记。
4. 构建产物为 UMD，UMD name / base URL 均为 `appId`（Vite 用 `vite-plugin-qiankun-lite`）。
5. 独立开发模式由 `.env.local` 的 `DEVELOP_MODE=STANDALONE` 控制；改为非 STANDALONE 即走 qiankun 代理模式，菜单与子应用注册由真实基座决定，**不要在子应用里硬编码菜单**。
6. **不默认启用 Activity 页面缓存**。新增业务列表后，按组件库文档选白名单，并结合菜单 `keepAliveMap` 显式接入。React 19 不等于自动缓存。
7. 跨子应用仍按 qiankun 生命周期卸载，不要试图跨应用保活。

## 6. UI 质感约定（better-ui skill）

用于视觉细节收口，**在交互正确之后**才应用；`better-ui` 的发现不得凌驾于「交互坏掉」之上。

- 嵌套圆角：外圆角 = 内圆角 + padding + 边框宽度；padding 超过 24px 或刻意不对称时，视为两个独立面，各用各自 token。
- 用 `box-shadow` 表达层级，用 `border` 表达结构（分割线、表格、选中态、表单输入框边界）。
- 带 shadow ring 的元素同时保留 `border: 1px solid transparent`，保证 forced-colors 模式仍能画出边界。
- 图片描边：`1px`，内缩 `1px`，`oklch(0 0 0 / 0.1)`（浅色）/ `oklch(1 0 0 / 0.1)`（深色）；**不得**用调色板里的近黑、带色中性色或强调色。
- hover 样式必须包在 `@media (hover: hover)` 内（Tailwind 3 的 `hover:` 不自动包，需手写）。
- 可滚动浮层（弹窗、抽屉、菜单）加 `overscroll-behavior: contain`。
- 图标统一用 `currentColor`，状态靠 CSS 颜色/透明度，不为每个状态准备一套资源；图标线宽随文字字重走（400→1.5px，700→2.5px）。
- 光学对齐：几何居中看起来歪时按视觉微调（图标侧少 2px padding、三角形向尖端偏移、修 SVG 本身）。
- 同一细节在项目内出现两种做法 = 缺陷；项目刻意统一的约定（例如全站无阴影）= 偏好，不是缺陷。

## 7. 门禁命令（提交前必须全绿）

```bash
pnpm install --frozen-lockfile
pnpm typecheck        # 类型
pnpm lint             # oxlint
pnpm format:check     # oxfmt
pnpm test
pnpm build
node scripts/check-boundaries.mjs   # 结构围栏
node scripts/check-deps.mjs         # 依赖围栏
```

CI 上这七步任一失败即阻断合并。**不得**用 `--no-verify`、`eslint-disable`、`@ts-ignore` 绕过；确需抑制 lint 必须写明原因并只作用于单行。

## 8. AI 行为规则

- 动手前先读 `AGENTS.md`、`package.json`、目标目录既有代码；**不猜**组件 API，不确定就查组件库文档或已有用法。
- 不新增依赖、不改 `packageManager` / `engines` / 锁文件，除非用户明确要求。
- 不改 `.agents/skills/` 下的内容；需要更新用 `pnpm skills:update`。
- 生成页面时按第 2、3、4 节的结构与组件落地，不自由发挥目录与数据层。
- 改完必须自己跑第 7 节的门禁命令，并在回复里贴出实际结果；跑不了要说清原因，不能声称通过。
- 涉及 UI 细节时加载 `better-ui` skill；涉及后台页面链路时优先 `admin-requirement-dev`，组件模式细节进 `aiot-react-components`。

## 9. 破例记录

任何违反本文件的改动，必须在 PR 描述里写清：违反的条目、原因、影响范围、回滚方式，并由前端负责人 review。**口头豁免无效。**
