import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  App,
  Button,
  Input,
  InputNumber,
  Modal,
  Select,
  Space,
  Switch,
  Tag,
  TreeSelect,
  Typography,
} from "antd";
import { PlusOutlined } from "@ant-design/icons";
import { useNavigate } from "react-router";
import DataTable from "@/components/DataTable";
import PageHeader from "@/components/PageHeader";
import StatusTag from "@/components/StatusTag";
import { usePagedQuery } from "@/hooks/usePagedQuery";
import { courseApi, orgApi, paperApi, taskApi } from "@/network";
import { authStore } from "@/stores/auth";
import type { Course, OrgDept, Paper, Task, TaskForm, TaskStatus, UserTag } from "@/types/domain";
import { describeError } from "@/utils/error";
import { formatDateTime } from "@/utils/format";
import { buildDeptTree, toTreeSelectData } from "@/utils/orgTree";
import {
  TASK_FORM_LABELS,
  completionRuleText,
  emptyTaskDraft,
  formRequires,
  summarizeTargets,
  toTaskPayload,
  validateTaskDraft,
} from "@/utils/taskRule";
import type { TaskDraft } from "@/utils/taskRule";

/** 学习任务（M7）：编排 + 下发 + 监控入口 */
export default function TasksPage() {
  const { message, modal } = App.useApp();
  const navigate = useNavigate();
  const canManage = authStore.hasPerm("task:manage");

  const [keywordInput, setKeywordInput] = useState("");
  const [keyword, setKeyword] = useState("");
  const [status, setStatus] = useState<TaskStatus | "">("");

  const [createOpen, setCreateOpen] = useState(false);
  const [draft, setDraft] = useState<TaskDraft>(emptyTaskDraft);
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const [courses, setCourses] = useState<Course[]>([]);
  const [papers, setPapers] = useState<Paper[]>([]);
  const [depts, setDepts] = useState<OrgDept[]>([]);
  const [tags, setTags] = useState<UserTag[]>([]);
  const [manualAccountIds, setManualAccountIds] = useState("");

  const { list, total, pageNum, pageSize, loading, reload, changePage } = usePagedQuery<Task>(
    (page, size) => taskApi.listTasks({ pageNum: page, pageSize: size, status, keyword }),
    [status, keyword],
    (error) => message.error(describeError(error)),
  );

  useEffect(() => {
    Promise.all([
      courseApi.listCourses({ pageNum: 1, pageSize: 100 }),
      paperApi.listPapers({ pageNum: 1, pageSize: 100 }),
      orgApi.listDepts(),
      orgApi.listTags(),
    ])
      .then(([coursePage, paperPage, deptList, tagList]) => {
        setCourses(coursePage.list ?? []);
        setPapers(paperPage.list ?? []);
        setDepts(deptList);
        setTags(tagList);
      })
      .catch((error) => message.error(describeError(error)));
    // 选项数据只加载一次
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const deptTree = useMemo(() => toTreeSelectData(buildDeptTree(depts)), [depts]);
  const targetSummary = summarizeTargets(draft.targets);

  const openCreate = () => {
    setDraft(emptyTaskDraft());
    setErrors([]);
    setManualAccountIds("");
    setCreateOpen(true);
  };

  const patch = (next: Partial<TaskDraft>) => setDraft((current) => ({ ...current, ...next }));

  const handleCreate = async (publish: boolean) => {
    // 手动输入的账号 ID 合并进下发对象
    const manual = manualAccountIds
      .split(/[,，\s]+/)
      .map((value) => Number(value.trim()))
      .filter((value) => Number.isFinite(value) && value > 0);
    const merged: TaskDraft = {
      ...draft,
      targets: [
        ...draft.targets,
        ...manual
          .filter(
            (id) => !draft.targets.some((target) => target.type === "USER" && target.id === id),
          )
          .map((id) => ({ type: "USER" as const, id })),
      ],
    };
    const found = validateTaskDraft(merged);
    setErrors(found);
    if (found.length > 0) return;

    setSaving(true);
    try {
      const created = await taskApi.createTask(toTaskPayload(merged));
      if (publish) {
        const result = await taskApi.publishTask(created.id);
        message.success(`已下发，覆盖 ${result.totalCount} 人`);
      } else {
        message.success("任务已保存为草稿");
      }
      setCreateOpen(false);
      reload();
    } catch (error) {
      message.error(describeError(error));
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async (task: Task) => {
    try {
      const result = await taskApi.publishTask(task.id);
      message.success(`已下发，新增 ${result.inserted} 人，共 ${result.totalCount} 人`);
      reload();
    } catch (error) {
      message.error(describeError(error));
    }
  };

  const handleUrge = (task: Task) => {
    modal.confirm({
      title: `对「${task.name}」未完成人员催学？`,
      content: "按人员类型自动路由通道：内部走钉钉 + 站内信，外部走短信 + 站内信。",
      onOk: async () => {
        try {
          const result = await taskApi.urgeTask(task.id);
          message.success(`已发起催学，覆盖 ${result.urged} 人`);
        } catch (error) {
          message.error(describeError(error));
        }
      },
    });
  };

  const handleCopy = async (task: Task) => {
    try {
      const copy = await taskApi.copyTask(task.id);
      message.success(`已复制为「${copy.name}」`);
      reload();
    } catch (error) {
      message.error(describeError(error));
    }
  };

  const requires = formRequires(draft.taskForm);

  return (
    <>
      <PageHeader
        title="学习任务"
        description="内容 + 规则 + 对象；下发时展开对象并去重，学员首次进入才锁定内容版本。"
        extra={
          canManage ? (
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
              新建任务
            </Button>
          ) : null
        }
      />

      <DataTable<Task>
        rowKey="id"
        loading={loading}
        dataSource={list}
        total={total}
        pageNum={pageNum}
        pageSize={pageSize}
        onPageChange={changePage}
        toolbar={
          <Space wrap>
            <Input.Search
              allowClear
              placeholder="按任务名称搜索"
              style={{ width: 260 }}
              value={keywordInput}
              onChange={(event) => setKeywordInput(event.target.value)}
              onSearch={(value) => setKeyword(value.trim())}
            />
            <Select<TaskStatus | "">
              style={{ width: 140 }}
              value={status}
              onChange={setStatus}
              options={[
                { value: "", label: "全部状态" },
                { value: "DRAFT", label: "草稿" },
                { value: "PUBLISHED", label: "已下发" },
                { value: "CLOSED", label: "已结束" },
              ]}
            />
          </Space>
        }
        columns={[
          { title: "任务名称", dataIndex: "name", width: 260 },
          {
            title: "形态",
            dataIndex: "taskForm",
            width: 170,
            render: (value: TaskForm) => <Tag>{TASK_FORM_LABELS[value]}</Tag>,
          },
          {
            title: "状态",
            dataIndex: "status",
            width: 100,
            render: (value: string) => <StatusTag status={value} />,
          },
          { title: "覆盖人数", dataIndex: "totalCount", width: 100 },
          {
            title: "截止时间",
            dataIndex: "deadlineAt",
            width: 160,
            render: (value: string) => formatDateTime(value),
          },
          {
            title: "操作",
            key: "actions",
            width: 320,
            render: (_, task) => (
              <Space size={4} wrap>
                <Button type="link" size="small" onClick={() => navigate(`/tasks/${task.id}`)}>
                  详情
                </Button>
                {canManage && task.status === "DRAFT" ? (
                  <Button type="link" size="small" onClick={() => handlePublish(task)}>
                    下发
                  </Button>
                ) : null}
                {canManage && task.status === "PUBLISHED" ? (
                  <Button type="link" size="small" onClick={() => handleUrge(task)}>
                    催学
                  </Button>
                ) : null}
                {canManage ? (
                  <Button type="link" size="small" onClick={() => handleCopy(task)}>
                    复制
                  </Button>
                ) : null}
                <Button
                  type="link"
                  size="small"
                  onClick={() =>
                    taskApi
                      .exportTask(task.id)
                      .catch((error) => message.error(describeError(error)))
                  }
                >
                  导出
                </Button>
              </Space>
            ),
          },
        ]}
      />

      <Modal
        title="新建学习任务"
        open={createOpen}
        width={820}
        confirmLoading={saving}
        onOk={() => handleCreate(false)}
        onCancel={() => setCreateOpen(false)}
        okText="保存草稿"
        footer={(_, { OkBtn, CancelBtn }) => (
          <>
            <CancelBtn />
            <OkBtn />
            <Button type="primary" loading={saving} onClick={() => handleCreate(true)}>
              保存并下发
            </Button>
          </>
        )}
        destroyOnHidden
      >
        <Space orientation="vertical" size={12} style={{ width: "100%" }}>
          <Space wrap size={12}>
            <Input
              placeholder="任务名称"
              style={{ width: 280 }}
              value={draft.name}
              onChange={(event) => patch({ name: event.target.value })}
            />
            <Input
              placeholder="业务线（可选）"
              style={{ width: 160 }}
              value={draft.bizLine}
              onChange={(event) => patch({ bizLine: event.target.value })}
            />
            <Select<TaskForm>
              style={{ width: 200 }}
              value={draft.taskForm}
              onChange={(value) => patch({ taskForm: value })}
              options={Object.entries(TASK_FORM_LABELS).map(([value, label]) => ({ value, label }))}
            />
          </Space>

          <Space wrap size={12}>
            <Select<number>
              style={{ width: 260 }}
              allowClear
              placeholder="选择课程"
              disabled={!requires.course}
              value={draft.courseId ?? undefined}
              onChange={(value) => patch({ courseId: value ?? null })}
              options={courses.map((course) => ({ value: course.id, label: course.title }))}
            />
            <Select<number>
              style={{ width: 240 }}
              allowClear
              placeholder="选择试卷"
              disabled={!requires.exam}
              value={draft.paperId ?? undefined}
              onChange={(value) => patch({ paperId: value ?? null })}
              options={papers.map((paper) => ({ value: paper.id, label: paper.title }))}
            />
            <InputNumber
              min={0}
              max={100}
              addonBefore="完成率"
              addonAfter="%"
              disabled={!requires.course}
              value={draft.courseCompletionPct}
              onChange={(value) => patch({ courseCompletionPct: value ?? 100 })}
            />
            <Select<"AND" | "OR">
              style={{ width: 160 }}
              value={draft.mode}
              disabled={!(requires.course && requires.exam)}
              onChange={(value) => patch({ mode: value })}
              options={[
                { value: "AND", label: "同时满足" },
                { value: "OR", label: "满足其一" },
              ]}
            />
          </Space>

          <Space wrap size={12}>
            <div>
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                生效时间
              </Typography.Text>
              <Input
                type="datetime-local"
                style={{ width: 210 }}
                value={draft.startAt}
                onChange={(event) => patch({ startAt: event.target.value })}
              />
            </div>
            <div>
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                截止时间
              </Typography.Text>
              <Input
                type="datetime-local"
                style={{ width: 210 }}
                value={draft.deadlineAt}
                onChange={(event) => patch({ deadlineAt: event.target.value })}
              />
            </div>
            <Space size={4}>
              <Typography.Text type="secondary">允许逾期学习</Typography.Text>
              <Switch
                size="small"
                checked={draft.allowOverdue}
                onChange={(checked) => patch({ allowOverdue: checked })}
              />
            </Space>
          </Space>

          <div>
            <Typography.Text strong>下发对象</Typography.Text>
            <Space wrap size={12} style={{ display: "flex", marginTop: 8 }}>
              <TreeSelect
                multiple
                treeData={deptTree}
                placeholder="按部门（含子部门）"
                style={{ minWidth: 240 }}
                value={draft.targets
                  .filter((target) => target.type === "DEPT")
                  .map((target) => target.id)}
                onChange={(values: number[]) =>
                  patch({
                    targets: [
                      ...draft.targets.filter((target) => target.type !== "DEPT"),
                      ...values.map((id) => ({ type: "DEPT" as const, id })),
                    ],
                  })
                }
              />
              <Select
                mode="multiple"
                placeholder="按标签"
                style={{ minWidth: 220 }}
                value={draft.targets
                  .filter((target) => target.type === "TAG")
                  .map((target) => target.id)}
                onChange={(values: number[]) =>
                  patch({
                    targets: [
                      ...draft.targets.filter((target) => target.type !== "TAG"),
                      ...values.map((id) => ({ type: "TAG" as const, id })),
                    ],
                  })
                }
                options={tags.map((tag) => ({
                  value: tag.id,
                  label: `${tag.name}（${tag.memberCount}）`,
                }))}
              />
              <Input
                placeholder="指定账号 ID，逗号分隔"
                style={{ width: 220 }}
                value={manualAccountIds}
                onChange={(event) => setManualAccountIds(event.target.value)}
              />
            </Space>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              已选：部门 {targetSummary.DEPT}、标签 {targetSummary.TAG}
              {manualAccountIds.trim() ? "、指定账号见输入框" : ""}
            </Typography.Text>
          </div>

          <Alert type="info" showIcon title={`完成规则：${completionRuleText(draft)}`} />

          {errors.length > 0 ? (
            <Alert
              type="error"
              showIcon
              title={`有 ${errors.length} 项待修正`}
              description={errors.join("；")}
            />
          ) : null}
        </Space>
      </Modal>
    </>
  );
}
