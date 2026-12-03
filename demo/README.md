# 学习平台 · 门户首页 Demo

单文件静态原型，直接双击 `index.html` 即可预览（无需构建、无外部依赖）。

**布局参考**：酷学院门户首页截图（顶栏 + 公告 + 课程 + 我的任务 + 底部四栏）
**内容来源**：《企业学习平台需求文档 v1.0》的四条业务线
**视觉规则**：better-ui（`.agents/skills/better-ui`）+ 团队 antd 6 设计基线

---

## 1. 区块与需求的对应

| 区块 | 对应需求 | 说明 |
| --- | --- | --- |
| 顶栏 | 门户框架 | 首页/知识库/社区/个人中心 + 全局搜索（Ctrl K）+ 管理端入口 |
| 公告条 | FR-MSG-01 / 任务通知 | 单条滚动公告，指向全员必修的信息安全培训 |
| 课程 | FR-CRS-01~06、FR-RES | 4 门课程，覆盖新人/安全/履约/客服四条业务线 |
| 我的任务 | **FR-TASK-01~11、BR-02、BR-04** | 6 个页签；任务行体现三种任务形态与四种状态 |
| 讲师 | — | 门户展示位，非 P0 功能，保留以对齐布局 |
| 学分/积分排行 | P2 积分体系（预留） | 我的数据 + Top3，数字用等宽数位对齐 |
| 学习动态 | FR-STUDY-06 | 3 条动态，支持「换一换」 |

### 任务状态映射（BR-02 / BR-04）

| 界面状态 | 业务含义 | 触发规则 |
| --- | --- | --- |
| 待开始 | `NOT_STARTED` | 已下发、未进入任务（尚未生成快照） |
| 进行中 | `IN_PROGRESS` | 已首次进入并生成快照，未满足完成条件 |
| 已完成 | `COMPLETED` | 内容完成率达标 + 考试及格 |
| 已逾期 | `OVERDUE` | 超过截止时间且未完成，文案单独标红 |

任务行左侧图标区分形态：`仅内容学习` / `仅线上考试` / `内容学习 + 线上考试` / `学习项目`，对应 FR-TASK-01 的三种组合。

---

## 2. 交互清单

| 交互 | 行为 |
| --- | --- |
| 点页签 | 切换任务列表；`考试` 页签带待办数徽标；`调研` 展示空状态 |
| `?tab=survey` | 直接定位到某个页签，便于分享与截图 |
| 换一换 | 轮换 3 组学习动态 |
| Ctrl / Cmd + K | 聚焦全局搜索 |
| 课程卡片悬停 | 封面出现「N 节 · N 分钟」浮层 + 阴影抬升（仅 hover-capable 设备） |
| 键盘 | 所有可交互元素有 `:focus-visible` 描边 |

---

## 3. 视觉实现要点（better-ui 落地）

| 规则 | 实现 |
| --- | --- |
| 嵌套圆角 | 卡片 14px、内层 10px；卡片 padding 18px 已超过半径，按「独立面」处理，不强行做 14-18 的减法 |
| 阴影管层级 / 边框管结构 | 卡片用 1px 边框 + 极浅阴影；分割线、表格、输入框保留 border |
| shadow ring 兜底 | 封面、头像等用 `inset 0 0 0 1px rgba(0,0,0,.08)`，forced-colors 下仍可见边界 |
| 图片描边 | 封面与缩略图用 inset ring 代替 border，避免挤占内容区 |
| hover 仅限可悬停设备 | 所有 hover 样式包在 `@media (hover:hover)` 内 |
| 图标 | 单套 SVG symbol + `currentColor`，线宽 1.5px 对齐正文 400 字重 |
| 数字对齐 | 统计、排行、进度统一 `font-variant-numeric: tabular-nums` |
| 光学对齐 | 图标与文字用 `align-items:center` + 视觉微调，标签页图标单独 14px |

**设计 token**：全部集中在 `:root`（颜色、圆角、阴影、容器宽度），移植时可直接映射到 antd `ConfigProvider.theme.token`。

---

## 4. 移植到 narwal react admin 的映射

脚手架生成后，本页应落到 `src/pages/home/index.tsx`：

| Demo 区块 | 落地组件 |
| --- | --- |
| 顶栏 | 基座提供（子应用内不实现导航），仅保留页面内搜索与「管理端」跳转 |
| 公告条 | `Alert` / 自定义 `Banner`，数据取 `GET /api/v1/notices/latest` |
| 课程卡片 | `ProCard` + 自定义 `CourseCard`；封面用 `asset.coverUrl`，缺失时回落渐变占位 |
| 我的任务 | `Tabs` + `ProList`（或 `BaseProTable` 的卡片模式），数据取 `GET /api/v1/my/tasks?tab=` |
| 排行 | `List` + `Avatar`，数据取 `GET /api/v1/rank/{credit\|point}` |
| 学习动态 | `List` + 轮询/`换一换` 拉取 `GET /api/v1/feed?cursor=` |

**注意**：`src/main.tsx` 必须导出 qiankun 四生命周期；路由 basename 固定 `/<appId>`；本页不写死菜单，菜单由基座配置。

---

## 5. 接口契约草案（对应方案设计第 6 章）

```http
GET /api/v1/my/tasks?tab=latest&pageNum=1&pageSize=20
→ { code:0, data:{ total:4, list:[{
      assignmentId, title, taskForm,          // STUDY | EXAM | STUDY_EXAM | PROJECT
      state,                                  // NOT_STARTED | IN_PROGRESS | COMPLETED | OVERDUE
      progressPct, examScore, deadlineAt, actionText
   }]}}

GET /api/v1/courses/recommend?limit=4
→ { code:0, data:[{ courseId, title, coverUrl, lecturerName, itemCount, durationMin,
                    viewCount, likeCount, commentCount, rating, tag }]}

GET /api/v1/rank/credit?limit=3
GET /api/v1/rank/point?limit=3
GET /api/v1/feed?cursor=&limit=3
```

字段命名与《方案设计》第 6 章一致，`assignmentId` 进入任务时调用 `POST /my/tasks/{id}/enter` 触发首次触达快照（BR-01）。

---

## 6. 已知取舍

- **封面用 CSS 渐变占位**：暂无课程封面素材，避免引用外链图片导致离线打不开。接入真实资源后替换为 `<img>` 并保留 inset ring。
- **单文件、无框架**：目的是先确认布局与信息层级，不引入构建依赖。确认后再按第 4 节移植。
- **数据为静态示例**：文案与数字取自需求文档的业务方与账号规模（2400 / 340 / 1500），非真实数据。
- **未做移动端独立布局**：学员端 H5 按 FR-H5-01 单独设计，本页只保证 640px 以下单列可用。
- **底部四栏等高**：`align-items:stretch` 让四张卡底部对齐，内容少的卡会留白；若后续内容量差异大，可改回 `start`。
