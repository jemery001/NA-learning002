import { useEffect, useMemo, useState } from "react";
import { DotLoading, Empty, ProgressBar, Tabs, Tag, Toast } from "antd-mobile";
import { useNavigate } from "react-router";
import { learnerApi } from "@/network";
import type { MyTask } from "@/types/learner";
import { describeError } from "@/utils/error";
import { formatDateTime } from "@/utils/format";
import {
  deadlineHint,
  FORM_LABELS,
  matchesTab,
  progressText,
  STATE_COLORS,
  STATE_LABELS,
  TASK_TABS,
} from "@/utils/taskState";

/** 我的任务（M11）：按状态筛选，进入学习/考试 */
export default function TasksPage() {
  const navigate = useNavigate();
  const [tab, setTab] = useState("ALL");
  const [tasks, setTasks] = useState<MyTask[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    learnerApi
      .listMyTasks(undefined, 1, 50)
      .then((data) => {
        if (!cancelled) setTasks(data.list ?? []);
      })
      .catch((error) => Toast.show({ content: describeError(error) }))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const visible = useMemo(() => tasks.filter((task) => matchesTab(task.state, tab)), [tasks, tab]);

  return (
    <div className="page">
      <h2 style={{ fontSize: 20, margin: "4px 0 12px" }}>我的任务</h2>

      <Tabs activeKey={tab} onChange={setTab}>
        {TASK_TABS.map((item) => (
          <Tabs.Tab key={item.key} title={item.title} />
        ))}
      </Tabs>

      <div style={{ marginTop: 12 }}>
        {loading ? (
          <div style={{ textAlign: "center", padding: 24, color: "#8a8a8a" }}>
            <DotLoading />
          </div>
        ) : visible.length === 0 ? (
          <Empty description="暂无任务" />
        ) : (
          visible.map((task) => (
            <div
              key={task.assignmentId}
              className="card"
              onClick={() => navigate(`/tasks/${task.assignmentId}`)}
            >
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                <p className="card__title">{task.taskName}</p>
                <Tag color={STATE_COLORS[task.state]} fill="outline" style={{ height: 22 }}>
                  {STATE_LABELS[task.state]}
                </Tag>
              </div>
              <p className="card__meta" style={{ margin: "2px 0 8px" }}>
                {FORM_LABELS[task.taskForm]} · 截止 {formatDateTime(task.deadlineAt)} ·{" "}
                {deadlineHint(task.deadlineAt)}
              </p>
              <ProgressBar
                percent={Math.round(task.progressPct ?? 0)}
                style={{ marginBottom: 6 }}
              />
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span className="card__meta">学习进度 {progressText(task.progressPct)}</span>
                {task.examScore !== null && task.examScore !== undefined ? (
                  <span className="card__meta">
                    考试 {task.examScore} 分 {task.examPassed ? "（已通过）" : ""}
                  </span>
                ) : null}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
