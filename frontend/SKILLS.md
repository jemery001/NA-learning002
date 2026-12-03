# 前端规范 Skill 配置说明

本项目采用**三层约束**，不要混用：

| 层 | 载体 | 作用 | 谁维护 |
| --- | --- | --- | --- |
| 团队方法层 | `.agents/skills/admin-requirement-dev`、`aiot-react-components` | 团队已验证的开发链路与组件模式（接口生成 → 响应标准化 → 页面落地） | 前端团队共享文档仓库 |
| UI 质感层 | `.agents/skills/better-ui` | 视觉细节收口（圆角层级、阴影/边框分工、hover、图标、光学对齐） | 上游开源（jakubkrehel/skills） |
| 项目围栏层 | `AGENTS.guardrails.md` + `scripts/check-*.mjs` + CI | 本项目的硬边界（版本锁定、目录与 import 边界、门禁） | 本项目 |

原则：**团队方法 > 上游质感 > 模型自由发挥**。围栏不替代 skill，skill 也不越权改围栏。

---

## 1. 团队官方 skill（待权限）

**唯一来源**：`git@gitlab.narwaltech.com:narwal-frontend/packages/aiot-frontend-docs.git`

脚手架会自动安装这两项到项目 `.agents/skills`（universal、copy 模式），并生成 `skills-lock.json`（记录来源、commit、内容 hash，**必须提交**）。

| Skill | 用途 | 触发场景 |
| --- | --- | --- |
| `admin-requirement-dev` | 管理后台需求开发总控流程：需求到底要什么 → 后端契约 → api-helper 生成代码如何进项目 → `src/network/index.ts` 如何做响应标准化 → 页面如何用 `@narwal/aiot-react-components` 落地 | 新增后台页面、改造现有页面、排查"需求和实现不一致" |
| `aiot-react-components` | 团队组件库的使用范式：`BaseProTable` 为何依赖 `requestFn`/`requestListFn`、`BaseModalForm` 为何用 `modalRef.open(type, data)` 收敛状态、类型如何从 api-helper 传导到 props | 列表/详情/弹窗/上传/下载页面开发、需要标准 CRUD 骨架 |

选用顺序：先 `admin-requirement-dev` 建立完整链路，需要组件细节时再进 `aiot-react-components`。构建链升级另用 `vite-v8-upgrade`。

**当前状态：未安装**。原因是 GitLab 仓库无读权限（SSH 身份已通过，ACL 拒绝）。拿到 Read 权限后：

```bash
# 脚手架已安装时：更新到最新
pnpm skills:update

# 已有项目补装（官方命令）
npx skills add git@gitlab.narwaltech.com:narwal-frontend/packages/aiot-frontend-docs.git
```

**不做的替代方案**：不从文档站"Skill 原文"页面拼一份本地副本。那会与共享仓库分叉，之后 `skills:update` 会覆盖或冲突，反而制造问题。

---

## 2. better-ui（已安装）

| 项 | 内容 |
| --- | --- |
| 来源 | https://github.com/jakubkrehel/skills（`skills/better-ui`） |
| 安装位置 | `NA-learning002/.agents/skills/better-ui`，脚手架生成后由 `bootstrap.ps1` 复制进项目 `.agents/skills/better-ui` |
| 内容 | `SKILL.md` + `surfaces.md` + `icons.md` + `reporting.md` + `agents/openai.yaml` |
| 审计 | 通过（P2）。纯 Markdown，无可执行脚本、无网络请求、无凭据访问。详见 `.agents/skills/.audit-better-ui.md` |

### 定位

只做**视觉细节**，且**在交互正确之后**才应用。skill 原文明确：polish 发现不得凌驾于"交互坏掉"之上。

它不负责：文字排版（better-typography）、可访问性（better-accessibility）、布局断点（better-layout）、颜色对比（better-colors）、动效（better-motion）。需要这些时再单独引入，不要指望 better-ui 覆盖。

### 核心规则（已同步进 `AGENTS.guardrails.md` 第 6 节）

1. **嵌套圆角**：外圆角 = 内圆角 + padding + 边框宽度；padding > 24px 或刻意不对称时视为两个独立面
2. **阴影管层级，边框管结构**：纯为纵深的边框换成多层透明 `box-shadow`；分割线、表格、选中态、表单输入框保留 border
3. **带 shadow ring 时保留 `border: 1px solid transparent`**，保证 forced-colors 模式仍画得出边
4. **图片描边**：1px、内缩 1px、`oklch(0 0 0 / 0.1)` / 深色 `oklch(1 0 0 / 0.1)`；不用调色板近黑或强调色（会有色边）
5. **hover 只在 hover-capable 指针**：包 `@media (hover: hover)`。Tailwind 3 的 `hover:` 不自动包，需手写；Tailwind 4 才自动
6. **浮层滚动隔离**：弹窗/抽屉/菜单加 `overscroll-behavior: contain`
7. **图标**：`currentColor` + 一个资源，状态靠 CSS；线宽随字重（400→1.5px，700→2.5px）
8. **光学对齐**：几何居中看起来歪时按视觉微调
9. **一致性优先**：同一细节两种做法 = 缺陷；项目刻意统一的约定（如全站无阴影）= 偏好，不是缺陷

> 与本项目组件库的关系：`@narwal/aiot-react-components` 的密度、圆角、间距是项目约定，**不要**为了套 better-ui 去覆盖组件库 token。better-ui 只在自研组件与细节处生效。

---

## 3. 围栏与 skill 的边界

| 场景 | 归谁管 |
| --- | --- |
| 能不能新增这个依赖 | 围栏（`check-deps.mjs` + AGENTS 第 1 节） |
| 接口代码写在哪 | 围栏（`check-boundaries.mjs` 禁止 network 外 import axios） |
| 列表页用什么组件、怎么取数 | `aiot-react-components` skill |
| 从需求到页面的完整链路 | `admin-requirement-dev` skill |
| 按钮圆角、卡片阴影、hover 时机 | `better-ui` skill |
| 提交信息格式、CI 门禁 | 围栏（`check-commit-msg.mjs` + CI） |

---

## 4. 维护

- 团队 skill：`pnpm skills:update`，更新后提交 `skills-lock.json`。**不要手改** `.agents/skills/` 下的文件。
- better-ui：按审计记录的文件清单重新下载覆盖，并更新审计表。
- 围栏：改 `frontend/guardrails/` 下的源文件，然后对项目重跑 `apply.ps1`（幂等，会备份被覆盖的文件）。
- 三层中任何一层改动，都要同步检查另外两层是否还成立（例如组件库升级后，better-ui 的圆角规则可能不再适用）。
