# 企业学习平台 · 学员端 H5（na-learning-h5）

React 19.3.1 + antd-mobile 5.43 + React Router 8.5.1 + Vite 8.3.8，与管理端同仓、同一套门禁。
当前进度：**M11 学员端 H5 已实现，并与后端完成接口级 + 真实浏览器联调**。

> 模块拆分、技术栈决策与联调结论见 `docs/04-前端模块拆分与实施顺序.md` 第 6 节。

---

## 1. 启动

```bash
cd frontend/na-learning-h5
NODE_OPTIONS= pnpm.CMD install
NODE_OPTIONS= pnpm.CMD dev        # http://localhost:5174，代理 /api → 8080
```

后端（H2 + 种子数据）：

```bash
cd backend
SERVER_PORT=8080 java -jar lp-app/target/lp-app-1.0.0-SNAPSHOT.jar
```

学员账号：`13900000001`（学员甲）/ `13900000002`（学员乙）。
本地 `learn.auth.expose-code=true`，登录页获取验证码后会自动回填并提示。

## 2. 门禁

```bash
NODE_OPTIONS= pnpm.CMD typecheck
NODE_OPTIONS= pnpm.CMD lint
NODE_OPTIONS= pnpm.CMD format:check
NODE_OPTIONS= pnpm.CMD test
NODE_OPTIONS= pnpm.CMD build
node scripts/check-boundaries.mjs
```

实测（2026-12-04）：typecheck 通过；lint 0 error / 84 warning；format 通过（27 文件）；
test **11/11**；build 552KB（gzip 180KB）；boundaries 通过（26 文件）。

## 3. 目录

```
src/
├── main.tsx            入口 + antd-mobile React 19 兼容注册（unstableSetRender）
├── App.tsx             RouterProvider
├── router/index.tsx    登录 / Tab 页 / 任务详情 / 考试，含 RequireAuth
├── layouts/TabLayout   底部导航：我的任务 / 学习记录 / 我的
├── pages/login         手机号验证码登录
├── pages/tasks         任务列表（状态 Tab）
├── pages/tasks/detail  大纲 + 图文/音视频学习 + 心跳 + 考试入口
├── pages/exam          开考/续考、答题、答题卡、交卷、判分轮询
├── pages/records       已完成任务与成绩
├── pages/profile       账号与退出
├── network/            client（复用管理端实现）+ auth + learner
├── stores/             auth（复用）+ useAuth
├── utils/              examAnswers（答题状态）/ taskState（状态口径）/ format / error / storage
└── types/              api + learner
```

## 4. 功能

| 页面 | 路由 | 说明 |
| --- | --- | --- |
| 登录 | `/login` | 验证码登录、倒计时、devCode 回填、错误码文案 |
| 首页（PC） | `/` | 顶部导航 + 公告 + 课程卡片（含大纲抽屉）+ 我的任务 + 学习概览/动态/待办 |
| 我的任务 | `/`（移动端）、`/tasks` | 状态筛选、进度条、截止提示、考试分数 |
| 任务详情 | `/tasks/:id` | 进入即生成快照（幂等）、大纲、图文/音视频、心跳上报、开始考试 |
| 考试 | `/exam/:id` | 倒计时、单选/多选/判断/填空、答题卡、切屏计数、交卷、判分轮询、解析 |
| 学习记录 | `/records` | 已完成任务与成绩 |
| 我的 | `/profile` | 账号信息、退出 |

## 4.1 PC 适配

- **≥1024px**：`AppShell` 渲染顶部导航（首页 / 学习任务 / 学习记录 / 我的）+ 1200 宽内容区，首页切到门户布局；详情/考试页收窄到 960
- **<1024px**：沿用底部 TabBar 与任务列表首页，行为不变
- 课程目录走新增的 `GET /my/courses`（学员可访问，仅已发布课程），点击卡片打开大纲抽屉
- 设计稿里的「讲师 / 学分排行 / 积分排行」无后端数据模型，替换为「学习概览 / 学习动态 / 待办提醒」（真实数据）

## 5. 联调与功能测试

### 5.1 接口级（走 dev server 代理）

```bash
python scripts/integration-flow.py
```

覆盖：造课/卷/任务 → 学员登录 → 我的任务 → 进入快照 → 大纲 → 心跳学完 → 100% → 开考 → 答题 →
交卷 → 判分 100 分 → 任务 COMPLETED → 通知触达。

### 5.2 真实浏览器 E2E（Chrome headless + CDP）

```bash
# 1) 造数据并取验证码
python scripts/seed-e2e.py

# 2) 启动无头 Chrome（带 CDP）
"/c/Program Files/Google/Chrome/Application/chrome.exe" --headless=new \
  --remote-debugging-port=9222 \
  --user-data-dir="C:/Users/<user>/.workbuddynarwal/chrome-h5-profile" about:blank &

# 3) 跑 E2E（参数：验证码 手机号）
node scripts/e2e-h5.mjs <devCode> 13900000001
```

19 项断言覆盖登录、任务列表、详情、学习、考试、交卷、结果、记录与「无控制台/网络错误」，
截图输出到 `shots/`。最近一次结果：**E2E PASSED**。

### 5.3 PC 布局 E2E

```bash
node scripts/e2e-pc.mjs <devCode> 13900000001
```

1440×900 校验门户首页（导航/公告/课程卡片/任务/三栏概览/大纲抽屉/任务详情），
再切 390×844 校验移动端仍走 TabBar。17 项断言，最近一次：**PC E2E PASSED**，
截图 `shots/h5-pc-01..04`。

## 6. 已知限制

| 项 | 现状 | 后续 |
| --- | --- | --- |
| 视频播放 | 资源库仅登记元数据，headless 无法加载真实视频 | 接对象存储后真机验证播放器与 15s 心跳 |
| 主观题阅卷 | 可作答、交卷后显示「待人工阅卷」 | 管理端阅卷页（M10 之外） |
| 离线容错 | 请求失败直接提示 | 断网重试 + 本地缓存（FR-H5-04） |
| 移动适配审计 | 仅 390×844 视口 E2E | 补 360/375/横屏 + 触控目标/安全区检查 |
| 钉钉内嵌 | 独立部署 | 如需工作台入口，补 JSAPI 免登与容器适配 |
| 技术栈 | React + antd-mobile（方案写 Vant） | 已在 docs/04 6.1 说明理由，待评审确认 |
