-- ============================================================================
-- 企业学习平台 · 核心表结构（可移植子集：H2(MySQL 模式) 与 MySQL 8 均可执行）
-- 约定：
--   1) 金额/分数统一 DECIMAL，时间统一 DATETIME，JSON 用 TEXT 承载（跨库可移植）
--   2) 唯一约束一律内联 CONSTRAINT，便于两种库共用同一份脚本
--   3) 生产 MySQL 的二级索引见 docs/sql/schema-mysql-index.sql
-- ============================================================================

CREATE TABLE IF NOT EXISTS tenant (
  id         BIGINT PRIMARY KEY AUTO_INCREMENT,
  code       VARCHAR(32)  NOT NULL,
  name       VARCHAR(128) NOT NULL,
  status     VARCHAR(16)  NOT NULL DEFAULT 'ACTIVE',
  created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uk_tenant_code UNIQUE (code)
);

CREATE TABLE IF NOT EXISTS org_dept (
  id         BIGINT PRIMARY KEY AUTO_INCREMENT,
  tenant_id  BIGINT       NOT NULL,
  parent_id  BIGINT       NULL,
  path       VARCHAR(512) NOT NULL DEFAULT '/',
  name       VARCHAR(128) NOT NULL,
  source     VARCHAR(16)  NOT NULL DEFAULT 'MANUAL',
  sort_no    INT          NOT NULL DEFAULT 0,
  created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS account (
  id            BIGINT PRIMARY KEY AUTO_INCREMENT,
  tenant_id     BIGINT       NOT NULL,
  user_no       VARCHAR(64)  NOT NULL,
  name          VARCHAR(64)  NOT NULL,
  type          VARCHAR(16)  NOT NULL DEFAULT 'EXTERNAL',
  status        VARCHAR(16)  NOT NULL DEFAULT 'ACTIVE',
  dept_id       BIGINT       NULL,
  mobile_masked VARCHAR(32)  NULL,
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uk_account_no UNIQUE (tenant_id, user_no)
);

CREATE TABLE IF NOT EXISTS auth_identity (
  id         BIGINT PRIMARY KEY AUTO_INCREMENT,
  tenant_id  BIGINT       NOT NULL,
  account_id BIGINT       NOT NULL,
  type       VARCHAR(16)  NOT NULL,
  identifier VARCHAR(128) NOT NULL,
  extra      TEXT         NULL,
  verified   TINYINT      NOT NULL DEFAULT 1,
  created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uk_identity UNIQUE (tenant_id, type, identifier)
);

CREATE TABLE IF NOT EXISTS user_tag (
  id         BIGINT PRIMARY KEY AUTO_INCREMENT,
  tenant_id  BIGINT       NOT NULL,
  name       VARCHAR(64)  NOT NULL,
  category   VARCHAR(64)  NULL,
  created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uk_tag_name UNIQUE (tenant_id, name)
);

CREATE TABLE IF NOT EXISTS user_tag_rel (
  id         BIGINT PRIMARY KEY AUTO_INCREMENT,
  tenant_id  BIGINT NOT NULL,
  tag_id     BIGINT NOT NULL,
  account_id BIGINT NOT NULL,
  CONSTRAINT uk_tag_rel UNIQUE (tag_id, account_id)
);

CREATE TABLE IF NOT EXISTS res_asset (
  id                BIGINT PRIMARY KEY AUTO_INCREMENT,
  tenant_id         BIGINT       NOT NULL,
  title             VARCHAR(255) NOT NULL,
  type              VARCHAR(16)  NOT NULL,
  category          VARCHAR(64)  NULL,
  tags              VARCHAR(255) NULL,
  cover_url         VARCHAR(512) NULL,
  duration_sec      INT          NOT NULL DEFAULT 0,
  size_bytes        BIGINT       NOT NULL DEFAULT 0,
  status            VARCHAR(16)  NOT NULL DEFAULT 'UPLOADED',
  object_key        VARCHAR(255) NULL,
  play_url_template VARCHAR(512) NULL,
  created_by        BIGINT       NULL,
  created_at        DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS course (
  id                BIGINT PRIMARY KEY AUTO_INCREMENT,
  tenant_id         BIGINT       NOT NULL,
  title             VARCHAR(255) NOT NULL,
  category          VARCHAR(64)  NULL,
  status            VARCHAR(16)  NOT NULL DEFAULT 'DRAFT',
  pass_mode         TINYINT      NOT NULL DEFAULT 0,
  stage_unlock      TINYINT      NOT NULL DEFAULT 0,
  display_style     VARCHAR(32)  NOT NULL DEFAULT 'LIST',
  resource_category VARCHAR(64)  NULL,
  latest_version_id BIGINT       NULL,
  created_by        BIGINT       NULL,
  created_at        DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS course_version (
  id            BIGINT PRIMARY KEY AUTO_INCREMENT,
  tenant_id     BIGINT NOT NULL,
  course_id     BIGINT NOT NULL,
  version_no    INT    NOT NULL,
  status        VARCHAR(16) NOT NULL DEFAULT 'DRAFT',
  total_minutes INT    NOT NULL DEFAULT 0,
  item_count    INT    NOT NULL DEFAULT 0,
  published_at  DATETIME NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uk_course_version UNIQUE (course_id, version_no)
);

CREATE TABLE IF NOT EXISTS course_chapter (
  id                BIGINT PRIMARY KEY AUTO_INCREMENT,
  course_version_id BIGINT NOT NULL,
  parent_id         BIGINT NULL,
  title             VARCHAR(255) NOT NULL,
  description       VARCHAR(500) NULL,
  sort_no           INT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS course_item (
  id                BIGINT PRIMARY KEY AUTO_INCREMENT,
  course_version_id BIGINT NOT NULL,
  chapter_id        BIGINT NULL,
  title             VARCHAR(255) NOT NULL,
  asset_id          BIGINT NULL,
  content_html      TEXT NULL,
  required          TINYINT NOT NULL DEFAULT 1,
  duration_sec      INT NOT NULL DEFAULT 0,
  sort_no           INT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS question_bank (
  id         BIGINT PRIMARY KEY AUTO_INCREMENT,
  tenant_id  BIGINT NOT NULL,
  parent_id  BIGINT NULL,
  name       VARCHAR(128) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS question (
  id              BIGINT PRIMARY KEY AUTO_INCREMENT,
  tenant_id       BIGINT NOT NULL,
  bank_id         BIGINT NOT NULL,
  type            VARCHAR(16) NOT NULL,
  stem            TEXT NOT NULL,
  difficulty      VARCHAR(8) NOT NULL DEFAULT 'MEDIUM',
  knowledge_point VARCHAR(128) NULL,
  score           DECIMAL(5,2) NOT NULL DEFAULT 0,
  analysis        TEXT NULL,
  status          VARCHAR(16) NOT NULL DEFAULT 'ACTIVE',
  target_scope    VARCHAR(500) NULL,
  source_assets   VARCHAR(500) NULL,
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS question_option (
  id          BIGINT PRIMARY KEY AUTO_INCREMENT,
  question_id BIGINT NOT NULL,
  option_key  VARCHAR(8) NOT NULL,
  content     VARCHAR(1000) NOT NULL,
  correct     TINYINT NOT NULL DEFAULT 0,
  sort_no     INT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS paper (
  id                BIGINT PRIMARY KEY AUTO_INCREMENT,
  tenant_id         BIGINT NOT NULL,
  title             VARCHAR(255) NOT NULL,
  status            VARCHAR(16) NOT NULL DEFAULT 'DRAFT',
  latest_version_id BIGINT NULL,
  created_by        BIGINT NULL,
  created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS paper_version (
  id                       BIGINT PRIMARY KEY AUTO_INCREMENT,
  tenant_id                BIGINT NOT NULL,
  paper_id                 BIGINT NOT NULL,
  version_no               INT NOT NULL,
  status                   VARCHAR(16) NOT NULL DEFAULT 'DRAFT',
  total_score              DECIMAL(6,2) NOT NULL DEFAULT 0,
  pass_line                DECIMAL(6,2) NOT NULL DEFAULT 60,
  duration_min             INT NOT NULL DEFAULT 60,
  max_attempts             INT NOT NULL DEFAULT 3,
  score_policy             VARCHAR(16) NOT NULL DEFAULT 'HIGHEST',
  allow_retake_after_pass  TINYINT NOT NULL DEFAULT 0,
  shuffle_question         TINYINT NOT NULL DEFAULT 1,
  shuffle_option           TINYINT NOT NULL DEFAULT 1,
  show_answer              TINYINT NOT NULL DEFAULT 0,
  switch_limit             INT NOT NULL DEFAULT 5,
  published_at             DATETIME NULL,
  created_at               DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uk_paper_version UNIQUE (paper_id, version_no)
);

CREATE TABLE IF NOT EXISTS paper_question (
  id                BIGINT PRIMARY KEY AUTO_INCREMENT,
  paper_version_id  BIGINT NOT NULL,
  question_id       BIGINT NOT NULL,
  score             DECIMAL(5,2) NOT NULL DEFAULT 0,
  sort_no           INT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS paper_rule (
  id               BIGINT PRIMARY KEY AUTO_INCREMENT,
  paper_version_id BIGINT NOT NULL,
  question_type    VARCHAR(16) NOT NULL,
  difficulty       VARCHAR(8) NULL,
  question_count   INT NOT NULL DEFAULT 0,
  score            DECIMAL(5,2) NOT NULL DEFAULT 0,
  sort_no          INT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS task (
  id            BIGINT PRIMARY KEY AUTO_INCREMENT,
  tenant_id     BIGINT NOT NULL,
  name          VARCHAR(255) NOT NULL,
  biz_line      VARCHAR(64) NULL,
  task_form     VARCHAR(16) NOT NULL DEFAULT 'STUDY',
  course_id     BIGINT NULL,
  paper_id      BIGINT NULL,
  rule_json     TEXT NOT NULL,
  start_at      DATETIME NULL,
  deadline_at   DATETIME NOT NULL,
  allow_overdue TINYINT NOT NULL DEFAULT 0,
  status        VARCHAR(16) NOT NULL DEFAULT 'DRAFT',
  total_count   INT NOT NULL DEFAULT 0,
  creator_id    BIGINT NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS task_target (
  id          BIGINT PRIMARY KEY AUTO_INCREMENT,
  tenant_id   BIGINT NOT NULL,
  task_id     BIGINT NOT NULL,
  target_type VARCHAR(16) NOT NULL,
  target_id   BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS task_assignment (
  id                 BIGINT PRIMARY KEY AUTO_INCREMENT,
  tenant_id          BIGINT NOT NULL,
  task_id            BIGINT NOT NULL,
  account_id         BIGINT NOT NULL,
  state              VARCHAR(16) NOT NULL DEFAULT 'NOT_STARTED',
  progress_pct       DECIMAL(5,2) NOT NULL DEFAULT 0,
  study_sec          INT NOT NULL DEFAULT 0,
  exam_best_score    DECIMAL(5,2) NULL,
  exam_last_score    DECIMAL(5,2) NULL,
  exam_passed        TINYINT NOT NULL DEFAULT 0,
  exam_attempt_count INT NOT NULL DEFAULT 0,
  started_at         DATETIME NULL,
  completed_at       DATETIME NULL,
  deadline_at        DATETIME NOT NULL,
  created_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uk_task_account UNIQUE (task_id, account_id)
);

CREATE TABLE IF NOT EXISTS assignment_snapshot (
  id                BIGINT PRIMARY KEY AUTO_INCREMENT,
  assignment_id     BIGINT NOT NULL,
  course_version_id BIGINT NULL,
  paper_version_id  BIGINT NULL,
  rule_json         TEXT NOT NULL,
  created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uk_snapshot_assignment UNIQUE (assignment_id)
);

CREATE TABLE IF NOT EXISTS study_progress (
  id            BIGINT PRIMARY KEY AUTO_INCREMENT,
  assignment_id BIGINT NOT NULL,
  item_id       BIGINT NOT NULL,
  position_sec  INT NOT NULL DEFAULT 0,
  played_sec    INT NOT NULL DEFAULT 0,
  completed     TINYINT NOT NULL DEFAULT 0,
  last_at       DATETIME NULL,
  CONSTRAINT uk_progress_item UNIQUE (assignment_id, item_id)
);

CREATE TABLE IF NOT EXISTS exam_attempt (
  id                BIGINT PRIMARY KEY AUTO_INCREMENT,
  tenant_id         BIGINT NOT NULL,
  assignment_id     BIGINT NOT NULL,
  paper_version_id  BIGINT NOT NULL,
  attempt_no        INT NOT NULL,
  question_snapshot TEXT NOT NULL,
  status            VARCHAR(24) NOT NULL DEFAULT 'IN_PROGRESS',
  score             DECIMAL(6,2) NULL,
  passed            TINYINT NULL,
  started_at        DATETIME NOT NULL,
  deadline_at       DATETIME NOT NULL,
  submitted_at      DATETIME NULL,
  switch_count      INT NOT NULL DEFAULT 0,
  client_ip         VARCHAR(64) NULL,
  user_agent        VARCHAR(512) NULL,
  created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uk_attempt_no UNIQUE (assignment_id, attempt_no)
);

CREATE TABLE IF NOT EXISTS exam_answer (
  id          BIGINT PRIMARY KEY AUTO_INCREMENT,
  attempt_id  BIGINT NOT NULL,
  question_id BIGINT NOT NULL,
  answer_json TEXT NULL,
  score       DECIMAL(5,2) NULL,
  correct     TINYINT NULL,
  graded      TINYINT NOT NULL DEFAULT 0,
  updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uk_answer_question UNIQUE (attempt_id, question_id)
);

CREATE TABLE IF NOT EXISTS exam_review (
  id          BIGINT PRIMARY KEY AUTO_INCREMENT,
  tenant_id   BIGINT NOT NULL,
  attempt_id  BIGINT NOT NULL,
  question_id BIGINT NOT NULL,
  reviewer_id BIGINT NOT NULL,
  score       DECIMAL(5,2) NOT NULL,
  comment     VARCHAR(1000) NULL,
  reviewed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS notify_template (
  id         BIGINT PRIMARY KEY AUTO_INCREMENT,
  tenant_id  BIGINT NOT NULL,
  code       VARCHAR(64) NOT NULL,
  channel    VARCHAR(16) NOT NULL,
  title_tpl  VARCHAR(255) NOT NULL,
  body_tpl   VARCHAR(1000) NOT NULL,
  enabled    TINYINT NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uk_notify_tpl UNIQUE (tenant_id, code, channel)
);

CREATE TABLE IF NOT EXISTS notify_record (
  id            BIGINT PRIMARY KEY AUTO_INCREMENT,
  tenant_id     BIGINT NOT NULL,
  template_code VARCHAR(64) NOT NULL,
  channel       VARCHAR(16) NOT NULL,
  account_id    BIGINT NULL,
  phone_masked  VARCHAR(32) NULL,
  title         VARCHAR(255) NULL,
  content       VARCHAR(2000) NULL,
  status        VARCHAR(16) NOT NULL DEFAULT 'PENDING',
  error_msg     VARCHAR(500) NULL,
  external_id   VARCHAR(64) NULL,
  biz_key       VARCHAR(64) NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS sys_role (
  id         BIGINT PRIMARY KEY AUTO_INCREMENT,
  tenant_id  BIGINT NOT NULL,
  code       VARCHAR(64) NOT NULL,
  name       VARCHAR(64) NOT NULL,
  scope      VARCHAR(16) NOT NULL DEFAULT 'SELF',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uk_role_code UNIQUE (tenant_id, code)
);

CREATE TABLE IF NOT EXISTS sys_permission (
  id     BIGINT PRIMARY KEY AUTO_INCREMENT,
  code   VARCHAR(64) NOT NULL,
  name   VARCHAR(64) NOT NULL,
  module VARCHAR(32) NOT NULL,
  CONSTRAINT uk_perm_code UNIQUE (code)
);

CREATE TABLE IF NOT EXISTS sys_role_permission (
  id            BIGINT PRIMARY KEY AUTO_INCREMENT,
  role_id       BIGINT NOT NULL,
  permission_id BIGINT NOT NULL,
  CONSTRAINT uk_role_perm UNIQUE (role_id, permission_id)
);

CREATE TABLE IF NOT EXISTS sys_user_role (
  id         BIGINT PRIMARY KEY AUTO_INCREMENT,
  tenant_id  BIGINT NOT NULL,
  account_id BIGINT NOT NULL,
  role_id    BIGINT NOT NULL,
  CONSTRAINT uk_user_role UNIQUE (account_id, role_id)
);

CREATE TABLE IF NOT EXISTS sys_dict (
  id         BIGINT PRIMARY KEY AUTO_INCREMENT,
  tenant_id  BIGINT NOT NULL,
  dict_type  VARCHAR(64) NOT NULL,
  dict_key   VARCHAR(64) NOT NULL,
  dict_value VARCHAR(255) NOT NULL,
  sort_no    INT NOT NULL DEFAULT 0,
  enabled    TINYINT NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS sys_audit_log (
  id         BIGINT PRIMARY KEY AUTO_INCREMENT,
  tenant_id  BIGINT NOT NULL,
  account_id BIGINT NULL,
  action     VARCHAR(64) NOT NULL,
  resource   VARCHAR(128) NULL,
  detail     VARCHAR(2000) NULL,
  result     VARCHAR(16) NOT NULL DEFAULT 'success',
  client_ip  VARCHAR(64) NULL,
  trace_id   VARCHAR(32) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS sys_error_log (
  id            BIGINT PRIMARY KEY AUTO_INCREMENT,
  trace_id      VARCHAR(32) NOT NULL,
  occurred_at   DATETIME NOT NULL,
  level         VARCHAR(8) NOT NULL,
  source        VARCHAR(16) NOT NULL,
  tenant_id     BIGINT NULL,
  account_id    BIGINT NULL,
  module        VARCHAR(32) NOT NULL,
  action        VARCHAR(64) NULL,
  error_code    VARCHAR(32) NULL,
  error_type    VARCHAR(128) NOT NULL,
  message       VARCHAR(1000) NOT NULL,
  stack_text    TEXT NULL,
  fingerprint   VARCHAR(32) NOT NULL,
  request_uri   VARCHAR(512) NULL,
  http_method   VARCHAR(8) NULL,
  params_masked TEXT NULL,
  client_ip     VARCHAR(64) NULL,
  user_agent    VARCHAR(512) NULL,
  app_version   VARCHAR(32) NULL,
  env           VARCHAR(16) NOT NULL DEFAULT 'local',
  handled       TINYINT NOT NULL DEFAULT 0,
  handled_by    BIGINT NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS sys_export_task (
  id          BIGINT PRIMARY KEY AUTO_INCREMENT,
  tenant_id   BIGINT NOT NULL,
  export_type VARCHAR(32) NOT NULL,
  params_json TEXT NULL,
  status      VARCHAR(16) NOT NULL DEFAULT 'PENDING',
  file_key    VARCHAR(255) NULL,
  row_count   INT NOT NULL DEFAULT 0,
  created_by  BIGINT NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  finished_at DATETIME NULL
);

CREATE TABLE IF NOT EXISTS outbox_event (
  id             BIGINT PRIMARY KEY AUTO_INCREMENT,
  event_id       CHAR(26) NOT NULL,
  event_name     VARCHAR(64) NOT NULL,
  aggregate_id   VARCHAR(64) NOT NULL,
  tenant_id      BIGINT NOT NULL,
  topic          VARCHAR(64) NOT NULL,
  payload        TEXT NOT NULL,
  schema_version INT NOT NULL DEFAULT 1,
  retry_count    INT NOT NULL DEFAULT 0,
  published_at   DATETIME NULL,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uk_outbox_event_id UNIQUE (event_id)
);

CREATE TABLE IF NOT EXISTS outbox_dead_letter (
  id           BIGINT PRIMARY KEY AUTO_INCREMENT,
  event_id     CHAR(26) NOT NULL,
  event_name   VARCHAR(64) NOT NULL,
  payload      TEXT NOT NULL,
  error_msg    VARCHAR(1000) NULL,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS consumer_offset (
  id            BIGINT PRIMARY KEY AUTO_INCREMENT,
  consumer_name VARCHAR(64) NOT NULL,
  event_id      CHAR(26) NOT NULL,
  consumed_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uk_consumer_event UNIQUE (consumer_name, event_id)
);
