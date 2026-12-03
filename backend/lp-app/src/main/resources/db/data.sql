-- ============================================================================
-- 本地开发种子数据（H2）。生产环境请使用 db/mysql/seed-prod.sql，由 DBA 执行。
-- 显式指定 id 后必须 RESTART 自增序列，否则后续自动插入会主键冲突。
-- ============================================================================

INSERT INTO tenant (id, code, name) VALUES (1, 'NARWAL', '纳沃内部组织');

INSERT INTO org_dept (id, tenant_id, parent_id, path, name, source) VALUES
  (1, 1, NULL, '/1/', '总部', 'DINGTALK'),
  (2, 1, 1, '/1/2/', '履约中心', 'DINGTALK'),
  (3, 1, 2, '/1/2/3/', '华东网点', 'MANUAL'),
  (4, 1, 1, '/1/4/', '客服中心', 'DINGTALK');

INSERT INTO account (id, tenant_id, user_no, name, type, status, dept_id, mobile_masked) VALUES
  (1, 1, 'A0001', '平台管理员', 'INTERNAL', 'ACTIVE', 1, '138****0001'),
  (2, 1, 'A0002', '培训管理员', 'INTERNAL', 'ACTIVE', 2, '138****0002'),
  (3, 1, 'E0001', '学员甲', 'EXTERNAL', 'ACTIVE', 3, '139****0001'),
  (4, 1, 'E0002', '学员乙', 'EXTERNAL', 'ACTIVE', 3, '139****0002');

INSERT INTO auth_identity (id, tenant_id, account_id, type, identifier) VALUES
  (1, 1, 1, 'MOBILE', '13800000001'),
  (2, 1, 2, 'MOBILE', '13800000002'),
  (3, 1, 3, 'MOBILE', '13900000001'),
  (4, 1, 4, 'MOBILE', '13900000002');

INSERT INTO user_tag (id, tenant_id, name, category) VALUES
  (1, 1, '上门师傅', '人员类型'),
  (2, 1, '华东区', '区域');

INSERT INTO user_tag_rel (id, tenant_id, tag_id, account_id) VALUES
  (1, 1, 1, 3),
  (2, 1, 2, 3),
  (3, 1, 2, 4);

INSERT INTO sys_role (id, tenant_id, code, name, scope) VALUES
  (1, 1, 'PLATFORM_ADMIN', '平台超管', 'ALL'),
  (2, 1, 'TENANT_ADMIN', '租户管理员', 'ALL'),
  (3, 1, 'TRAINER', '培训管理员', 'BIZ_LINE'),
  (4, 1, 'EDITOR', '内容编辑', 'SELF'),
  (5, 1, 'REVIEWER', '阅卷人', 'SELF'),
  (6, 1, 'LEARNER', '学员', 'SELF');

INSERT INTO sys_permission (id, code, name, module) VALUES
  (1, 'org:manage', '组织与账号维护', 'org'),
  (2, 'role:manage', '角色与权限分配', 'sys'),
  (3, 'asset:manage', '资源维护', 'content'),
  (4, 'course:manage', '课程创建与发布', 'content'),
  (5, 'question:manage', '题库维护', 'exam'),
  (6, 'paper:manage', '组卷与发布', 'exam'),
  (7, 'task:manage', '任务编排与下发', 'task'),
  (8, 'report:view', '查看本业务线报表', 'stat'),
  (9, 'report:view:all', '查看全量报表', 'stat'),
  (10, 'review:grade', '主观题阅卷', 'exam'),
  (11, 'sys:manage', '系统配置与审计', 'sys'),
  (12, 'export:log', '日志导出', 'sys');

INSERT INTO sys_role_permission (role_id, permission_id) VALUES
  (1,1),(1,2),(1,3),(1,4),(1,5),(1,6),(1,7),(1,8),(1,9),(1,10),(1,11),(1,12),
  (2,1),(2,2),(2,3),(2,4),(2,5),(2,6),(2,7),(2,8),(2,9),(2,10),(2,11),(2,12),
  (3,3),(3,4),(3,5),(3,6),(3,7),(3,8),(3,10),
  (4,3),(4,4),(4,5),(4,6),
  (5,10);

INSERT INTO sys_user_role (tenant_id, account_id, role_id) VALUES
  (1, 1, 1),
  (1, 2, 3),
  (1, 3, 6),
  (1, 4, 6);

INSERT INTO sys_dict (tenant_id, dict_type, dict_key, dict_value, sort_no) VALUES
  (1, 'task_form', 'STUDY', '仅内容学习', 1),
  (1, 'task_form', 'EXAM', '仅线上考试', 2),
  (1, 'task_form', 'BOTH', '内容学习 + 线上考试', 3),
  (1, 'question_type', 'SINGLE', '单选题', 1),
  (1, 'question_type', 'MULTI', '多选题', 2),
  (1, 'question_type', 'JUDGE', '判断题', 3),
  (1, 'question_type', 'BLANK', '填空题', 4),
  (1, 'question_type', 'ESSAY', '简答题', 5),
  (1, 'question_type', 'MATERIAL', '材料题', 6),
  (1, 'difficulty', 'EASY', '易', 1),
  (1, 'difficulty', 'MEDIUM', '中', 2),
  (1, 'difficulty', 'HARD', '难', 3);

INSERT INTO notify_template (tenant_id, code, channel, title_tpl, body_tpl) VALUES
  (1, 'TASK_ASSIGNED', 'INBOX', '新任务：{taskName}', '你有一条新任务「{taskName}」，请在 {deadline} 前完成。'),
  (1, 'TASK_ASSIGNED', 'SMS', '新任务通知', '【纳沃学习】新任务「{taskName}」，截止 {deadline}，请及时完成。'),
  (1, 'TASK_ASSIGNED', 'DINGTALK', '新任务：{taskName}', '你有一条新任务「{taskName}」，请在 {deadline} 前完成。'),
  (1, 'TASK_URGE', 'INBOX', '学习提醒：{taskName}', '任务「{taskName}」即将于 {deadline} 截止，当前完成率 {progress}%，请尽快完成。'),
  (1, 'TASK_URGE', 'SMS', '学习提醒', '【纳沃学习】任务「{taskName}」截止 {deadline}，请尽快完成。');

INSERT INTO question_bank (id, tenant_id, parent_id, name) VALUES
  (1, 1, NULL, '信息安全基础题库');

-- 自增序列重置（H2 语法）
ALTER TABLE tenant ALTER COLUMN id RESTART WITH 100;
ALTER TABLE org_dept ALTER COLUMN id RESTART WITH 100;
ALTER TABLE account ALTER COLUMN id RESTART WITH 100;
ALTER TABLE auth_identity ALTER COLUMN id RESTART WITH 100;
ALTER TABLE user_tag ALTER COLUMN id RESTART WITH 100;
ALTER TABLE user_tag_rel ALTER COLUMN id RESTART WITH 100;
ALTER TABLE sys_role ALTER COLUMN id RESTART WITH 100;
ALTER TABLE sys_permission ALTER COLUMN id RESTART WITH 100;
ALTER TABLE sys_role_permission ALTER COLUMN id RESTART WITH 100;
ALTER TABLE sys_user_role ALTER COLUMN id RESTART WITH 100;
ALTER TABLE sys_dict ALTER COLUMN id RESTART WITH 100;
ALTER TABLE notify_template ALTER COLUMN id RESTART WITH 100;
ALTER TABLE question_bank ALTER COLUMN id RESTART WITH 100;
