# 前端工程初始化 — 环境搭建记录

**日期：2026-12-02　|　依据：AIoT 前端团队文档（create-narwal-react-admin / 前端环境搭建 / 团队 Skills 指南 / 微前端集成）+ better-ui skill**

---

## 1. 结论先行

| 事项 | 状态 |
| --- | --- |
| 工具链（fnm / Node 22.22.2 / corepack / pnpm 10.24.0 / Git） | **已完成并实测通过** |
| 环境自检脚本 | **已完成**（`verify-env.ps1`，9 项检查） |
| 前端规范 skill 配置 | **部分完成** — better-ui 已落地；团队两个官方 skill 被 GitLab 仓库权限阻塞 |
| 前端围栏 | **已完成**（规则文档 + 2 个检查脚本 + 提交钩子 + CI 流水线 + 一键落地脚本） |
| 项目脚手架生成 | **阻塞** — `@narwal/create-narwal-react-admin` 读不到，缺 npm 私服凭据 |

阻塞项不是技术问题，是权限问题。拿到两样东西后，一条命令即可跑完剩余全部步骤。

---

## 2. 本机环境实测

| 工具 | 实测值 | 规范要求 | 结论 |
| --- | --- | --- | --- |
| fnm | 1.39.0 | Windows 推荐 winget 安装 | 通过 |
| Node.js | **v22.22.2**（fnm 已安装，`.node-version` 固定） | 22.22.x 或 24+，禁 23 | 通过 |
| npm | 10.9.7 | — | — |
| corepack | **0.36.0**（本次修复，原为损坏状态） | 用于启用 pnpm | 通过 |
| pnpm | **10.24.0**（corepack prepare 激活） | 10.24.0 | 通过 |
| Git | 2.55.0.windows.3 | 必需 | 通过 |
| PowerShell profile | 已含 `fnm env --use-on-cd --shell powershell` + `pnpm` 包装函数 | 必需 | 通过 |

### 本次实际执行的修复

```powershell
# 1. Node 22.22.2 纳入 fnm 管理（原本只有 v26.13.1）
fnm install 22.22.2

# 2. 修复 corepack：原安装缺少 dist 产物，导致 corepack / pnpm 全部无法启动
npm install --global corepack@latest        # → 0.36.0

# 3. 启用并固定 pnpm 版本
corepack enable pnpm
corepack prepare pnpm@10.24.0 --activate

# 4. 项目内固定 Node 版本（根目录 .node-version = 22.22.2）
```

> fnm 的全局默认仍是 v26.13.1（满足"24+"），**未改动**，避免影响你其他项目。本项目靠 `.node-version` 在进入目录时自动切到 22.22.2。

### 已知坑：Git Bash 下 pnpm 报 MODULE_NOT_FOUND

corepack 生成的 POSIX sh 兼容层在 MSYS 下会把 `/c/Users/...` 二次解释成 `c:\c\Users\...`：

```
Error: Cannot find module 'c:\c\Users\...\node_modules\corepack\dist\pnpm.js'
```

- **PowerShell / cmd 不受影响**（`pnpm.ps1`、`pnpm.cmd` 用 Windows 原生路径）
- **Git Bash 下用 `pnpm.CMD` 代替 `pnpm`**
- profile 里已有的 `function pnpm { & pnpm.cmd @args }` 正是这个问题的补丁，保留即可

---

## 3. 阻塞项与证据

### 阻塞 1：npm 私服读不到 `@narwal/*`

已排查到什么程度：

| 探测 | 结果 |
| --- | --- |
| `registry.npmjs.org` 上的 `@narwal/create-narwal-react-admin` | **404**（确认是私有包） |
| `https://npm.narwaltech.com`（443） | **connection refused**（443 未开放） |
| `http://npm.narwaltech.com`（80） | **200**，Nexus Repository Manager 3.38.1 |
| 匿名读取公共包（`/repository/npm_group/react`） | **200** → 匿名可读 |
| 匿名读取 `@narwal/create-narwal-react-admin` | **404**（npm_group / npm-registry / npm_hosted / narwal-business-* / npm-test 全部 404） |
| Nexus 搜索 `aiot-react-components` | **命中**（`npm_hosted` 有该包，说明团队包确实在这个 Nexus） |
| Nexus 搜索 `create-narwal` | 无该包 |

**结论**：Nexus 是团队的私服，公共包可匿名读，`@narwal/*` 需要认证（或该 scope 走另一个 Nexus 实例）。文档里的"npm 私服访问权限"指的就是这一步。

**需要的**：私服 registry 路径 + 账号/token。写入 `.npmrc`（模板已备好 `frontend/.npmrc.template`）。

### 阻塞 2：GitLab 文档仓库无读权限

| 探测 | 结果 |
| --- | --- |
| `ssh -T git@gitlab.narwaltech.com` | **Welcome to GitLab, @junhua.zeng!** → SSH key 已配好 |
| `git clone .../narwal-frontend/packages/aiot-frontend-docs.git` | **The project you were looking for could not be found** → 无仓库 ACL |

**影响**：拿不到 `admin-requirement-dev`、`aiot-react-components` 两个团队 skill，也无法执行 `pnpm skills:update`。

**需要的**：向 `narwal-frontend` 组申请 `aiot-frontend-docs` 仓库 **Read** 权限。

> 说明：文档站上 `/guide/skills/admin-requirement-dev.html` 等"Skill 原文"页面也是 404（未部署），所以无法用页面内容替代仓库。**不会**用拼凑的副本冒充官方 skill——那会让后续 `skills:update` 产生分叉。

---

## 4. 拿到底层凭据后怎么继续

```powershell
cd C:\Users\junhua.zeng\Desktop\NA-learning002\frontend

# 1. 填私服配置
Copy-Item .npmrc.template ..\.npmrc     # 填入 _authToken
# 2. 自检（应全 PASS）
.\verify-env.ps1 -Registry "http://npm.narwaltech.com/repository/npm_group"
# 3. 一键生成 + 落地围栏 + 装 skill + 验收
.\bootstrap.ps1 -ProjectName na-learning-admin -Registry "http://npm.narwaltech.com/repository/npm_group"
```

`bootstrap.ps1` 做六件事，任一步失败即停，不静默降级、不改用 npm：

1. 环境自检（9 项）
2. 校验私服可读到脚手架包
3. `pnpm dlx @narwal/create-narwal-react-admin -p <name> --yes`
4. 落地围栏（`guardrails\apply.ps1`）
5. 安装 better-ui skill 到项目 `.agents\skills`
6. 门禁验收：`typecheck` → `lint` → `format:check` → `guard:deps` → `guard:boundaries` → `test` → `build`

**项目名待确认**：脚本默认 `na-learning-admin`。这个名字会同时成为 qiankun 子应用 ID 和路由 basename（`/na-learning-admin`），必须在「前端子应用管理」里登记，测试与线上环境都要登记。如果基座侧已经定了别的 ID，改 `-ProjectName` 即可。

---

## 5. 目录说明

```
NA-learning002/
├── .node-version                     22.22.2（进入目录自动切版本）
├── .agents/skills/
│   ├── better-ui/                    UI 质感 skill（已审计，P2）
│   └── .audit-better-ui.md           审计记录
├── frontend/
│   ├── README.md                     本文件
│   ├── .npmrc.template               私服配置模板
│   ├── verify-env.ps1                环境自检（只读）
│   ├── bootstrap.ps1                 一键生成 + 落地 + 验收
│   └── guardrails/                   前端围栏
│       ├── AGENTS.md                 ★ 围栏规则（技术栈红线 / 边界 / 组件约定 / qiankun / 门禁）
│       ├── .oxlintrc.json            Oxlint 规则
│       ├── lint-staged.config.mjs    暂存文件门禁
│       ├── scripts/
│       │   ├── check-boundaries.mjs  结构围栏（import 边界、废弃依赖、生命周期）
│       │   ├── check-deps.mjs        依赖围栏（版本锁定、废弃包、锁文件）
│       │   ├── check-commit-msg.mjs  提交信息围栏（Conventional Commits）
│       │   └── apply-package-scripts.mjs  幂等补 scripts
│       ├── ci/.gitlab-ci.yml         7 道门禁的流水线
│       └── apply.ps1                 幂等落地到项目
└── docs/                             学习平台需求与方案（前序交付）
```

围栏的设计说明见 `guardrails/AGENTS.md`；skill 的配置说明见 `SKILLS.md`。

---

## 6. 规范要点备忘（来自团队文档，已固化进 AGENTS.md）

- Node 22.22.x / 24+，**禁 23**；pnpm 10.24.0，**失败不自动转 npm**
- 核心依赖走模板锁定版本，**不跨 major**、不用 `latest`
- Lint/格式化是 **Oxlint / Oxfmt**，ESLint / Prettier 已废弃
- `react-router-dom` 已废弃，`RouterProvider` 从 `react-router/dom` 导入
- 路由 basename = `/<project-name>`；`main.tsx` 导出 qiankun 四生命周期
- **Activity 页面缓存不默认启用**，按白名单 + 菜单 `keepAliveMap` 显式接入
- `pnpm-lock.yaml` 与 `skills-lock.json` **必须提交**
- 业务依赖（图表、编辑器、云存储）**按需添加**，模板不预装
- skills 装在项目 `.agents/skills`（copy 模式），**不改用户全局 skills**
