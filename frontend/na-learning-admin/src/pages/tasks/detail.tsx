import { useEffect, useState } from "react";
import {
  App,
  Button,
  Card,
  Col,
  Input,
  Modal,
  Row,
  Select,
  Space,
  Statistic,
  Tag,
  Typography,
} from "antd";
import { ArrowLeftOutlined, DownloadOutlined, NotificationOutlined } from "@ant-design/icons";
import { useNavigate, useParams } from "react-router";
import DataTable from "@/components/DataTable";
import PageHeader from "@/components/PageHeader";
import StatusTag from "@/components/StatusTag";
import { usePagedQuery } from "@/hooks/usePagedQuery";
import { taskApi } from "@/network";
import { authStore } from "@/stores/auth";
import type { AssignmentState, AssignmentView, TaskDetail, TaskStat } from "@/types/domain";
import { describeError } from "@/utils/error";
import { formatDateTime } from "@/utils/format";
import { TASK_FORM_LABELS } from "@/utils/taskRule";

const STATE_OPTIONS: Array<{ value: AssignmentState | ""; label: string }> = [
  { value: "", label: "全部状态" },
  { value: "NOT_STARTED", label: "未开始" },
  { value: "IN_PROGRESS", label: "进行中" },
  { value: "COMPLETED", label: "已完成" },
  { value: "OVERDUE", label: "已逾期" },
  { value: "REMOVED", label: "已移除" },
];

/** 任务详情（M7）：统计 + 明细下钻 + 催学/延期/导出 */
export default function TaskDetailPage() {
  const { message } = App.useApp();
  const navigate = useNavigate();
  const params = useParams<{ taskId: string }>();
  const taskId = Number(params.taskId);
  const canManage = authStore.hasPerm("task:manage");

  const [detail, setDetail] = useState<TaskDetail | null>(null);
  const [stat, setStat] = useState<TaskStat | null>(null);
  const [state, setState] = useState<AssignmentState | "">("");
  const [deadlineOpen, setDeadlineOpen] = useState(false);
  const [deadline, setDeadline] = useState("");

  const { list, total, pageNum, pageSize, loading, reload, changePage } =
    usePagedQuery<AssignmentView>(
      (page, size) => taskApi.listTaskAssignments(taskId, { pageNum: page, pageSize: size, state }),
      [taskId, state],
      (error) => message.error(describeError(error)),
    );

  const loadSummary = async () => {
    try {
      const [taskDetail, taskStat] = await Promise.all([
        taskApi.getTask(taskId),
        taskApi.getTaskStat(taskId),
      ]);
      setDetail(taskDetail);
      setStat(taskStat);
      setDeadline(taskDetail.task.deadlineAt?.slice(0, 16) ?? "");
    } catch (error) {
      message.error(describeError(error));
    }
  };

  useEffect(() => {
    // 汇总数据来自接口，属于外部数据同步
    // oxlint-disable-next-line react/set-state-in-effect
    if (Number.isFinite(taskId)) void loadSummary();
    // 任务 ID 变化才重新拉取汇总
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [taskId]);

  const handleUrge = async () => {
    try {
      const result = await taskApi.urgeTask(taskId);
      message.success(`已发起催学，覆盖 ${result.urged} 人`);
    } catch (error) {
      message.error(describeError(error));
    }
  };

  const handleDeadline = async () => {
    try {
      const normalized = deadline.length === 16 ? `${deadline}:00` : deadline;
      await taskApi.updateTaskDeadline(taskId, normalized);
      message.success("截止时间已更新，已逾期人员恢复可学");
      setDeadlineOpen(false);
      await loadSummary();
      reload();
    } catch (error) {
      message.error(describeError(error));
    }
  };

  const task = detail?.task;

  return (
    <>
      <PageHeader
        title={task ? task.name : "任务详情"}
        description={
          task
            ? `${TASK_FORM_LABELS[task.taskForm]} · 截止 ${formatDateTime(task.deadlineAt)} · 覆盖 ${task.totalCount} 人`
            : undefined
        }
        extra={
          <Space>
            <Button icon={<ArrowLeftOutlined />} onClick={() => navigate("/tasks")}>
              返回
            </Button>
            <Button
              icon={<DownloadOutlined />}
              onClick={() =>
                taskApi.exportTask(taskId).catch((error) => message.error(describeError(error)))
              }
            >
              导出明细
            </Button>
            {canManage ? (
              <>
                <Button icon={<NotificationOutlined />} onClick={handleUrge}>
                  催学
                </Button>
                <Button onClick={() => setDeadlineOpen(true)}>延期</Button>
              </>
            ) : null}
          </Space>
        }
      />

      <Row gutter={12} style={{ marginBottom: 16 }}>
        {[
          { title: "应学人数", value: stat?.total ?? 0 },
          { title: "已开始", value: stat?.started ?? 0 },
          { title: "已完成", value: stat?.completed ?? 0 },
          { title: "未开始", value: stat?.notStarted ?? 0 },
          { title: "已逾期", value: stat?.overdue ?? 0 },
          { title: "完成率(%)", value: stat?.completionRate ?? 0 },
          { title: "平均分", value: stat?.avgScore ?? 0 },
          { title: "平均学时(分)", value: stat?.avgStudyMinutes ?? 0 },
        ].map((item) => (
          <Col key={item.title} xs={12} sm={8} md={6} lg={3}>
            <Card size="small">
              <Statistic title={item.title} value={item.value} />
            </Card>
          </Col>
        ))}
      </Row>

      {detail && detail.targets.length > 0 ? (
        <Typography.Paragraph type="secondary" style={{ fontSize: 12 }}>
          下发对象：
          {detail.targets.map((target) => (
            <Tag key={`${target.targetType}-${target.targetId}`}>
              {target.targetType === "USER"
                ? "用户"
                : target.targetType === "DEPT"
                  ? "部门"
                  : "标签"}{" "}
              #{target.targetId}
            </Tag>
          ))}
        </Typography.Paragraph>
      ) : null}

      <DataTable<AssignmentView>
        rowKey={(row) => row.assignment.id}
        loading={loading}
        dataSource={list}
        total={total}
        pageNum={pageNum}
        pageSize={pageSize}
        onPageChange={changePage}
        emptyText="尚未下发或暂无学员"
        toolbar={
          <Space>
            <Select<AssignmentState | "">
              style={{ width: 150 }}
              value={state}
              onChange={setState}
              options={STATE_OPTIONS}
            />
            <Typography.Text type="secondary">共 {total} 条实例</Typography.Text>
          </Space>
        }
        columns={[
          {
            title: "姓名",
            dataIndex: "accountName",
            width: 120,
            render: (value: string) => value || "—",
          },
          {
            title: "手机号",
            dataIndex: "mobileMasked",
            width: 140,
            render: (value: string) => value || "—",
          },
          {
            title: "状态",
            key: "state",
            width: 100,
            render: (_, row) => <StatusTag status={row.assignment.state} />,
          },
          {
            title: "进度",
            key: "progress",
            width: 90,
            render: (_, row) => `${row.assignment.progressPct ?? 0}%`,
          },
          {
            title: "学习时长(分)",
            key: "study",
            width: 120,
            render: (_, row) => Math.round((row.assignment.studySec ?? 0) / 60),
          },
          {
            title: "考试最高分",
            key: "score",
            width: 120,
            render: (_, row) => row.assignment.examBestScore ?? "—",
          },
          {
            title: "是否通过",
            key: "passed",
            width: 100,
            render: (_, row) => (row.assignment.examPassed === 1 ? "是" : "否"),
          },
          {
            title: "开始时间",
            key: "startedAt",
            width: 160,
            render: (_, row) => formatDateTime(row.assignment.startedAt),
          },
          {
            title: "完成时间",
            key: "completedAt",
            width: 160,
            render: (_, row) => formatDateTime(row.assignment.completedAt),
          },
        ]}
      />

      <Modal
        title="调整截止时间"
        open={deadlineOpen}
        onOk={handleDeadline}
        onCancel={() => setDeadlineOpen(false)}
        okText="确认延期"
        destroyOnHidden
      >
        <Typography.Paragraph type="secondary" style={{ fontSize: 12 }}>
          仅调整截止时间：已逾期人员恢复可学，已完成后状态不变，进行中人员进度保留。
        </Typography.Paragraph>
        <Input
          type="datetime-local"
          value={deadline}
          onChange={(event) => setDeadline(event.target.value)}
        />
      </Modal>
    </>
  );
}
