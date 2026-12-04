import { Tag } from "antd";

const LABELS: Record<string, { text: string; color: string }> = {
  // 课程 / 试卷
  DRAFT: { text: "草稿", color: "default" },
  PUBLISHED: { text: "已发布", color: "green" },
  OFFLINE: { text: "已下架", color: "red" },
  ARCHIVED: { text: "历史版本", color: "default" },
  // 任务实例
  NOT_STARTED: { text: "未开始", color: "default" },
  IN_PROGRESS: { text: "进行中", color: "processing" },
  COMPLETED: { text: "已完成", color: "green" },
  OVERDUE: { text: "已逾期", color: "red" },
  REMOVED: { text: "已移除", color: "default" },
  // 账号
  ACTIVE: { text: "启用", color: "green" },
  DISABLED: { text: "停用", color: "red" },
  // 通知
  SENT: { text: "已发送", color: "green" },
  PENDING: { text: "待发送", color: "gold" },
  DEGRADED: { text: "已降级", color: "orange" },
  // 资源
  UPLOADED: { text: "已上传", color: "blue" },
  TRANSCODING: { text: "转码中", color: "gold" },
  READY: { text: "可用", color: "green" },
  FAILED: { text: "失败", color: "red" },
};

/** 状态标签：统一课程/试卷/资源的状态文案与配色 */
export default function StatusTag({ status }: { status: string }) {
  const config = LABELS[status] ?? { text: status, color: "default" };
  return <Tag color={config.color}>{config.text}</Tag>;
}
