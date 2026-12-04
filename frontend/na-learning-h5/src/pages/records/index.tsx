import { useEffect, useState } from "react";
import { DotLoading, Empty, Tag, Toast } from "antd-mobile";
import { learnerApi } from "@/network";
import type { MyTask } from "@/types/learner";
import { describeError } from "@/utils/error";
import { formatDateTime } from "@/utils/format";
import { FORM_LABELS } from "@/utils/taskState";

/** 学习记录：已完成任务与成绩 */
export default function RecordsPage() {
  const [records, setRecords] = useState<MyTask[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    learnerApi
      .listMyTasks(undefined, 1, 50)
      .then((data) => {
        if (!cancelled) setRecords((data.list ?? []).filter((task) => task.state === "COMPLETED"));
      })
      .catch((error) => Toast.show({ content: describeError(error) }))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="page">
      <h2 style={{ fontSize: 20, margin: "4px 0 12px" }}>学习记录</h2>

      {loading ? (
        <div style={{ textAlign: "center", padding: 24 }}>
          <DotLoading />
        </div>
      ) : records.length === 0 ? (
        <Empty description="还没有完成的学习任务" />
      ) : (
        records.map((record) => (
          <div key={record.assignmentId} className="card">
            <p className="card__title">{record.taskName}</p>
            <p className="card__meta" style={{ margin: "2px 0 8px" }}>
              {FORM_LABELS[record.taskForm]} · 完成于 {formatDateTime(record.completedAt)}
            </p>
            <div style={{ display: "flex", gap: 8 }}>
              <Tag color="#16a34a" fill="outline">
                已完成
              </Tag>
              {record.examScore !== null && record.examScore !== undefined ? (
                <Tag color={record.examPassed ? "#16a34a" : "#dc2626"} fill="outline">
                  考试 {record.examScore} 分
                </Tag>
              ) : null}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
