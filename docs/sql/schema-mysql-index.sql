-- ============================================================================
-- 生产 MySQL 8 二级索引（schema.sql 已含唯一约束，此处补查询索引与分区建议）
-- 说明：schema.sql 使用可移植子集（H2/MySQL 通用），故未内联 KEY；
--      生产建表后执行本脚本，避免大表全表扫描。
-- ============================================================================

-- 组织与账号
CREATE INDEX idx_account_dept ON account (tenant_id, dept_id, status);
CREATE INDEX idx_account_type ON account (tenant_id, type, status);
CREATE INDEX idx_identity_account ON auth_identity (account_id);
CREATE INDEX idx_dept_path ON org_dept (tenant_id, path);
CREATE INDEX idx_tag_rel_account ON user_tag_rel (tenant_id, account_id);

-- 内容
CREATE INDEX idx_asset_type ON res_asset (tenant_id, type, status);
CREATE INDEX idx_course_status ON course (tenant_id, status);
CREATE INDEX idx_course_version ON course_version (course_id, status, version_no);
CREATE INDEX idx_chapter_version ON course_chapter (course_version_id, parent_id);
CREATE INDEX idx_item_version ON course_item (course_version_id, sort_no);
CREATE INDEX idx_item_asset ON course_item (asset_id);

-- 题库试卷
CREATE INDEX idx_question_bank ON question (tenant_id, bank_id, type, status);
CREATE INDEX idx_question_pick ON question (tenant_id, type, difficulty, status);
CREATE INDEX idx_option_question ON question_option (question_id, sort_no);
CREATE INDEX idx_paper_version ON paper_version (paper_id, status, version_no);
CREATE INDEX idx_pq_version ON paper_question (paper_version_id, sort_no);
CREATE INDEX idx_rule_version ON paper_rule (paper_version_id, sort_no);

-- 任务（大表，按 tenant_id + task_id 查询）
CREATE INDEX idx_task_status ON task (tenant_id, status, deadline_at);
CREATE INDEX idx_target_task ON task_target (task_id, target_type);
CREATE INDEX idx_assignment_task_state ON task_assignment (tenant_id, task_id, state);
CREATE INDEX idx_assignment_account_state ON task_assignment (account_id, state);
CREATE INDEX idx_assignment_deadline ON task_assignment (state, deadline_at);
CREATE INDEX idx_progress_assignment ON study_progress (assignment_id, item_id);

-- 考试
CREATE INDEX idx_attempt_assignment ON exam_attempt (assignment_id, attempt_no);
CREATE INDEX idx_attempt_status_deadline ON exam_attempt (status, deadline_at);
CREATE INDEX idx_answer_attempt ON exam_answer (attempt_id);
CREATE INDEX idx_review_attempt ON exam_review (attempt_id, question_id);

-- 通知 / 系统
CREATE INDEX idx_notify_account ON notify_record (tenant_id, account_id, channel);
CREATE INDEX idx_notify_biz ON notify_record (biz_key);
CREATE INDEX idx_audit_account_time ON sys_audit_log (tenant_id, account_id, created_at);
CREATE INDEX idx_audit_action_time ON sys_audit_log (tenant_id, action, created_at);
CREATE INDEX idx_error_time ON sys_error_log (occurred_at);
CREATE INDEX idx_error_fp ON sys_error_log (fingerprint, occurred_at);
CREATE INDEX idx_error_trace ON sys_error_log (trace_id);
CREATE INDEX idx_dict_type ON sys_dict (tenant_id, dict_type, sort_no);

-- 可靠性
CREATE INDEX idx_outbox_unpublished ON outbox_event (published_at, id);
CREATE INDEX idx_outbox_aggregate ON outbox_event (aggregate_id);
CREATE INDEX idx_consumer_time ON consumer_offset (consumed_at);

-- ============================================================================
-- 大表分区与归档（方案 5.3）
-- track_event 按月 RANGE 分区；本仓库暂未建该表，接入埋点后按以下形态建：
--   PARTITION BY RANGE (TO_DAYS(occurred_at)) (...)
-- study_progress / exam_answer：任务结束 12 个月后迁移 *_history 表
-- outbox_event：published_at 保留 7 天，定时清理
-- consumer_offset：保留 7 天，定时清理
-- ============================================================================
