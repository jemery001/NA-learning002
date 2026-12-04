import { useEffect, useState } from "react";
import {
  App,
  Button,
  Card,
  Col,
  InputNumber,
  Row,
  Select,
  Space,
  Statistic,
  Table,
  Tabs,
  Tag,
  Typography,
} from "antd";
import PageHeader from "@/components/PageHeader";
import StatusTag from "@/components/StatusTag";
import { reportApi, taskApi } from "@/network";
import type { DeptReport, Task, UserReport } from "@/types/domain";
import { describeError } from "@/utils/error";

/** 报表（M8）：任务维度聚合 + 部门维度 + 用户维度 */
export default function ReportsPage() {
  const { message } = App.useApp();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [taskId, setTaskId] = useState<number>();
  const [stat, setStat] = useState<Awaited<ReturnType<typeof taskApi.getTaskStat>> | null>(null);
  const [deptRows, setDeptRows] = useState<DeptReport[]>([]);
  const [accountId, setAccountId] = useState<number>();
  const [userReport, setUserReport] = useState<UserReport | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    taskApi
      .listTasks({ pageNum: 1, pageSize: 100 })
      .then((page) => setTasks(page.list ?? []))
      .catch((error) => message.error(describeError(error)));
    // 任务下拉只加载一次
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadTaskReport = async (id: number) => {
    setTaskId(id);
    setLoading(true);
    try {
      const [taskStat, depts] = await Promise.all([
        taskApi.getTaskStat(id),
        reportApi.getDeptReport(id),
      ]);
      setStat(taskStat);
      setDeptRows(depts);
    } catch (error) {
      message.error(describeError(error));
    } finally {
      setLoading(false);
    }
  };

  const loadUserReport = async () => {
    if (!accountId) {
      message.warning("请输入账号 ID");
      return;
    }
    setLoading(true);
    try {
      setUserReport(await reportApi.getUserReport(accountId));
    } catch (error) {
      message.error(describeError(error));
      setUserReport(null);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <PageHeader
        title="报表"
        description="实时监控读任务实例（延迟 ≤ 1 分钟）；T+1 精确报表由预聚合任务产出。"
      />

      <Tabs
        items={[
          {
            key: "task",
            label: "任务维度",
            children: (
              <Space orientation="vertical" size={16} style={{ width: "100%" }}>
                <Space wrap>
                  <Select<number>
                    style={{ width: 320 }}
                    placeholder="选择任务"
                    value={taskId}
                    onChange={loadTaskReport}
                    options={tasks.map((task) => ({ value: task.id, label: task.name }))}
                  />
                  <Typography.Text type="secondary">
                    含子部门的部门聚合按实例部门归属统计
                  </Typography.Text>
                </Space>

                {stat ? (
                  <Row gutter={12}>
                    {[
                      { title: "应学人数", value: stat.total },
                      { title: "已开始", value: stat.started },
                      { title: "已完成", value: stat.completed },
                      { title: "未开始", value: stat.notStarted },
                      { title: "已逾期", value: stat.overdue },
                      { title: "完成率(%)", value: stat.completionRate },
                      { title: "平均分", value: stat.avgScore },
                      { title: "平均学时(分)", value: stat.avgStudyMinutes },
                    ].map((item) => (
                      <Col key={item.title} xs={12} md={6} lg={3}>
                        <Card size="small">
                          <Statistic title={item.title} value={item.value} />
                        </Card>
                      </Col>
                    ))}
                  </Row>
                ) : null}

                <Table<DeptReport>
                  rowKey="deptId"
                  size="middle"
                  loading={loading}
                  dataSource={deptRows}
                  pagination={false}
                  locale={{ emptyText: "选择任务后展示部门聚合" }}
                  columns={[
                    { title: "部门 ID", dataIndex: "deptId", width: 120 },
                    { title: "应学", dataIndex: "total", width: 100 },
                    { title: "已完成", dataIndex: "completed", width: 100 },
                    {
                      title: "完成率",
                      dataIndex: "completionRate",
                      render: (value: number) => `${value}%`,
                    },
                  ]}
                />
              </Space>
            ),
          },
          {
            key: "user",
            label: "用户维度",
            children: (
              <Space orientation="vertical" size={16} style={{ width: "100%" }}>
                <Space wrap>
                  <InputNumber
                    min={1}
                    placeholder="账号 ID"
                    style={{ width: 160 }}
                    value={accountId}
                    onChange={(value) => setAccountId(value ?? undefined)}
                  />
                  <Button type="link" onClick={loadUserReport}>
                    查询
                  </Button>
                  <Typography.Text type="secondary">
                    按人查看全部任务完成情况与考试记录
                  </Typography.Text>
                </Space>

                {userReport ? (
                  <>
                    <Space size={16} wrap>
                      <Tag color="blue">{userReport.name}</Tag>
                      <Typography.Text>任务 {userReport.taskCount} 个</Typography.Text>
                      <Typography.Text>完成 {userReport.completedCount} 个</Typography.Text>
                      <Typography.Text>累计学时 {userReport.studyMinutes} 分钟</Typography.Text>
                    </Space>
                    <Table
                      rowKey="assignmentId"
                      size="middle"
                      loading={loading}
                      dataSource={userReport.items}
                      pagination={false}
                      columns={[
                        { title: "任务", dataIndex: "taskName" },
                        {
                          title: "状态",
                          dataIndex: "state",
                          width: 110,
                          render: (value: string) => <StatusTag status={value} />,
                        },
                        {
                          title: "进度",
                          dataIndex: "progressPct",
                          width: 90,
                          render: (value: number) => `${value ?? 0}%`,
                        },
                        {
                          title: "学时(分)",
                          dataIndex: "studySec",
                          width: 100,
                          render: (value: number) => Math.round((value ?? 0) / 60),
                        },
                        {
                          title: "考试分",
                          dataIndex: "examScore",
                          width: 100,
                          render: (value: number | null) => value ?? "—",
                        },
                        {
                          title: "是否通过",
                          dataIndex: "examPassed",
                          width: 100,
                          render: (value: boolean) => (value ? "是" : "否"),
                        },
                        { title: "考试次数", dataIndex: "attemptCount", width: 100 },
                      ]}
                    />
                  </>
                ) : (
                  <Typography.Text type="secondary">
                    输入账号 ID 后查询（如 3 = 学员甲）
                  </Typography.Text>
                )}
              </Space>
            ),
          },
        ]}
      />
    </>
  );
}
