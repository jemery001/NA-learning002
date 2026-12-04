# 企业学习平台 · 后端

依据 `docs/02-方案设计-企业学习平台v1.2.md` 落地，模块化单体（ADR-01），Java 17 + Spring Boot 3.2.5 + MyBatis-Plus 3.5.5。

当前状态：**核心链路已跑通并通过集成测试**（登录 → 资源/课程 → 题库/试卷 → 任务下发 → 首次触达快照 → 学习心跳 → 开考 → 交卷 → 异步判分 → 成绩回写 → 完成判定 → 通知触达 → 报表导出）。

---

## 1. 快速开始

```bash
cd backend

# 编译（本机无全局 mvn 时，./mvnw 会复用 ~/.m2/wrapper 下的 Maven 发行版）
./mvnw -DskipTests install

# 运行（默认 H2 内存库 + 自动建表 + 种子数据）
java -jar lp-app/target/lp-app-1.0.0-SNAPSHOT.jar

# 集成测试（H2，覆盖黄金链路与 BR-01 快照隔离）
./mvnw -pl lp-app -DskipTests=false test
```

- 服务端口 `8080`（若环境里设置了 `SERVER_PORT`，该环境变量优先级更高，会覆盖 yml）。
- H2 控制台：`http://localhost:8080/h2-console`（JDBC URL `jdbc:h2:mem:learn`，用户 `sa`，空密码）。
- 健康检查：`GET /actuator/health`。

### 种子账号（本地验证用，手机号验证码登录）

| 手机号 | 姓名 | 角色 | 数据范围 |
| --- | --- | --- | --- |
| 13800000001 | 平台管理员 | PLATFORM_ADMIN | ALL |
| 13800000002 | 培训管理员 | TRAINER | BIZ_LINE |
| 13900000001 | 学员甲 | LEARNER | SELF |
| 13900000002 | 学员乙 | LEARNER | SELF |

`learn.auth.expose-code=true`（默认开启，仅本地）时，`POST /api/v1/auth/sms/send` 会在 `data.devCode` 直接返回验证码，方便联调；**生产必须置为 false**。

```bash
curl -s -X POST localhost:8080/api/v1/auth/sms/send \
  -H 'Content-Type: application/json' -d '{"phone":"13800000002"}'
# → {"code":0,"data":{"sent":true,"devCode":"123456"}}

curl -s -X POST localhost:8080/api/v1/auth/mobile/login \
  -H 'Content-Type: application/json' -d '{"phone":"13800000002","code":"123456"}'
```

---

## 2. 模块划分与依赖方向

```
lp-common    统一响应/异常/错误码、TraceId(W3C traceparent)、租户与登录上下文、
             RBAC 拦截器、MyBatis 租户+分页+审计字段、脱敏与 JSON 工具、跨模块端口
lp-infra     CacheStore(内存/可换 Redis)、JWT 签发校验、Outbox 事务外发 + relay、
             消费幂等、对象存储签名、短信适配器
lp-sys       RBAC（角色→权限点→数据范围）、字典、审计日志、异常日志落库与指纹聚合
lp-org       账号/身份绑定、组织树(物化路径)、标签、批量导入、下发对象展开
lp-auth      手机号验证码登录、钉钉免登入口、刷新/登出、/auth/me
lp-content   资源(上传初始化/签名播放/引用保护)、课程版本化(草稿→发布冻结→复制/下架)
lp-notify    模板渲染、通道路由(内部钉钉+站内信 / 外部短信+站内信)、短信频控、触达记录
lp-task      任务编排、异步分片下发、首次触达快照、学习心跳与防拖拽、完成判定、催学/延期/导出
lp-exam      题库、固定/随机组卷、开考抽题固化、断点续考、交卷削峰、异步判分、人工阅卷
lp-stat      任务/用户/部门维度报表
lp-app       启动器、配置、H2/MySQL 建表与种子数据、集成测试
```

依赖方向：`api → application → domain ← infra`。跨模块只调 `*/api` 下的接口（`OrgQueryService`、`ContentQueryService`、`AssignmentQueryService`），不直接引用其他模块的 Mapper。

`task` 与 `exam` 的循环依赖用两种方式打破：
- 试卷版本查询走 `lp-common` 的 `PaperVersionPort`，由 `lp-exam` 实现；
- 成绩回写走事件 `exam.scored`，`lp-task` 只做消费，不反向依赖。

---

## 3. 关键机制落点

| 机制 | 代码位置 | 说明 |
| --- | --- | --- |
| 首次触达快照（BR-01/ADR-03） | `task/service/SnapshotService` | 只存版本 ID + 规则 JSON；`assignment_snapshot.assignment_id` 唯一索引 + `DuplicateKeyException` 兜底，保证并发只生成一次 |
| 内容版本化（ADR-02） | `content/service/CourseService`、`exam/service/PaperService` | 发布即冻结；编辑已发布内容自动生成新 DRAFT 版本 |
| Outbox 可靠投递（ADR-09） | `infra/event/OutboxRecorder`、`OutboxRelay` | 与业务事实同事务写入，relay 每秒扫描投递，消费端 `(consumer_name, event_id)` 去重 |
| 交卷削峰（ADR-06） | `exam/service/ExamService#submit` + `listener/GradingListener` | 交卷只落状态 + 投递事件，立即返回 `GRADING`；判分异步，前端轮询 `/result` |
| 学习心跳与防拖拽 | `task/service/StudyService#heartbeat` | 位置跳跃超过 `playedDelta × 3 + 10` 判定 seek，本次不计有效时长 |
| 完成判定（BR-02） | `task/service/CompletionService` | 以 `assignment.state` 为唯一真相，`AND/OR` 规则可配，完成后不回退 |
| 租户隔离（4.10） | `common/config/MybatisPlusConfig` | 拦截器自动注入 `tenant_id`，无该列的表在忽略清单中显式声明 |
| RBAC + 数据范围 | `common/security/AuthInterceptor`、`sys/service/PermissionServiceImpl` | 接口注解 `@RequirePerm`，权限点缓存 60s |
| 日志与异常 | `common/web/TraceFilter`、`GlobalExceptionHandler`、`sys/service/ErrorLogRecorderImpl` | W3C `traceparent` 透传，响应体回传 `requestId/traceId`；系统异常落 `sys_error_log` 并按指纹聚合 |
| 脱敏 | `common/util/Mask`、`ErrorLogRecorderImpl` | 手机号 `138****8888`；验证码/token 不落日志 |

### 事件清单（已实现）

`task.published`、`task.assigned`、`task.urged`、`task.completed`、`exam.submitted`、`exam.scored`。

---

## 4. 接口清单（已实现）

**认证**
`POST /api/v1/auth/sms/send`、`POST /auth/mobile/login`、`POST /auth/dingtalk/login`、`POST /auth/refresh`、`POST /auth/logout`、`GET /auth/me`

**组织账号**
`GET|POST /api/v1/accounts`、`POST /accounts/import`、`PATCH /accounts/{id}/disable|enable`、`PUT /accounts/{id}/mobile`、`GET|POST /depts`、`GET|POST /tags`、`POST /tags/{id}/members`

**资源与课程**
`POST /assets/upload/file`（multipart 真实上传）、`POST /assets/upload/init`、`POST /assets/upload/complete`、`GET /assets`、`GET /assets/{id}/play-token`、`DELETE /assets/{id}`、
`GET|POST /courses`、`GET|PUT /courses/{id}`、`POST /courses/{id}/publish|offline|copy`、`GET /courses/{id}/versions`、`GET /courses/versions/{vid}/outline`

**题库与试卷**
`GET|POST /questions`、`GET|PUT /questions/{id}`、`POST /questions/import`、`GET /questions/export`、
`GET|POST /papers`、`PUT /papers/{id}`、`POST /papers/{id}/publish|preview`、`GET /papers/{id}`、`GET /papers/{id}/versions`

**任务与学习**
`GET|POST /tasks`、`GET /tasks/{id}`、`POST /tasks/{id}/publish`、`POST /tasks/{id}/assignments`、`GET /tasks/{id}/assignments|stat|export`、`POST /tasks/{id}/urge|copy`、`PATCH /tasks/{id}/deadline`、
`GET /my/tasks`、`POST /my/tasks/{aid}/enter`、`GET /my/tasks/{aid}/outline`、`POST /study/heartbeat`

**考试**
`POST /exam/attempts`、`GET /exam/attempts/{id}`、`POST /exam/attempts/{id}/answers|submit|review`、`GET /exam/attempts/{id}/result`

**通知与系统**
`GET /my/inbox`、`GET /notify/records`、`POST /notify/records/{id}/resend`、
`GET|POST|PUT|DELETE /sys/dicts`、`GET /sys/audit-logs`、`GET /sys/error-logs`、`GET /sys/error-logs/fingerprints`、`PATCH /sys/error-logs/{id}/handled`

**报表**
`GET /reports/users/{accountId}`、`GET /reports/depts?taskId=`、`GET /reports/tasks/{taskId}/assignments`

统一响应：`code / errorKey / message / data / requestId / traceId / retryable / details`（方案 6.1）。

---

## 5. 本地实现与生产组件的差异

| 方案要求 | 当前实现 | 替换点 |
| --- | --- | --- |
| MySQL 8 主从 | H2（MySQL 模式，内存库） | `application.yml` 的 datasource + `learn.db.type=mysql`；建表脚本见 `lp-app/src/main/resources/db/schema.sql`（可移植子集），MySQL 索引见 `docs/sql/schema-mysql-index.sql` |
| Redis 7 | `MemoryCacheStore`（单机） | 新增 `RedisCacheStore implements CacheStore`，`learn.cache.type=redis` |
| RocketMQ 5 | 进程内 `ApplicationEventPublisher` | 替换 `OutboxRelay#relay` 的 publish 与消费端监听，outbox/幂等表不动 |
| MinIO / OSS | `LocalStorageService`：真实落盘到 `learn.storage.local-dir`，`/files/**` 带签名校验并支持 Range | 实现 `StorageService` 换预签名直传，`/files` 与拦截器整体移除 |
| XXL-Job | `@Scheduled`（outbox relay / 逾期扫描 / 考试超时扫描） | 迁移为 XXL-Job handler，逻辑不变 |
| 钉钉免登 | 按 `DINGTALK` 身份匹配的入口（未调开放平台） | `AuthService#dingtalkLogin` 内补 code→userid |
| Excel 导入导出 | JSON 结构化导入 + UTF-8 BOM CSV 导出 | 引入 EasyExcel 后替换 Controller 出入口，Service 复用 |
| 转码 Worker | 上传完成直接置 `READY`（未转码） | `AssetService#uploadFile` 改为投递 `asset.uploaded` 并起 Worker |
| 埋点 `track_event` | 未建表（仅 outbox 业务事件） | 按方案 11.5 补表与批量上报通道 |

---

## 6. 已验证的测试

`lp-app/src/test/java/com/narwal/learn/`

- `GoldenPathTest`：登录 → 资源/课程/题库/试卷 → 任务下发 → 进入快照 → 两项内容学完（进度 100%）→ 开考 3 题 → 交卷 → 异步判分 100 分通过 → 任务 `COMPLETED` → 站内信触达 → 统计与 CSV 导出。
- `SnapshotIsolationTest`：已开始学员在课程改版后仍锁定 v1 大纲；后加入学员拿到 v2（BR-01 双规则）。

```bash
./mvnw -pl lp-app -DskipTests=false test
# Tests run: 2, Failures: 0, Errors: 0
```

---

## 7. 下一步（按方案优先级）

1. 接 Redis：`CacheStore` 双实现 + 学习进度 Redis 聚合（ADR-05），把心跳写放大从 MySQL 挪走。
2. 接 RocketMQ：outbox relay 改为真实投递，`FOR UPDATE SKIP LOCKED` 多实例抢占。
3. 独立 `lp-worker`：转码、判分、导出、通知消费者拆进程（方案 3.2）。
4. 主观题阅卷队列与成绩可见性开关（`show_answer` 已入库，前端未接）。
5. 日志导出双档（自助/合规）、`sys_export_task` 异步导出与签名下载。
6. 数据权限细化：`scope=BIZ_LINE` 目前只做角色判定，任务查询尚未按 `creator_id` 过滤。
