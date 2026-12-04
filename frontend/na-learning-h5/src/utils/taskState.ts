import type { AssignmentState, TaskForm } from "@/types/learner";

/** 任务状态与形态的展示口径（学员端） */

export const STATE_LABELS: Record<AssignmentState, string> = {
  NOT_STARTED: "未开始",
  IN_PROGRESS: "学习中",
  COMPLETED: "已完成",
  OVERDUE: "已逾期",
  REMOVED: "已移除",
};

export const STATE_COLORS: Record<AssignmentState, string> = {
  NOT_STARTED: "#8a8a8a",
  IN_PROGRESS: "#2563eb",
  COMPLETED: "#16a34a",
  OVERDUE: "#dc2626",
  REMOVED: "#8a8a8a",
};

export const FORM_LABELS: Record<TaskForm, string> = {
  STUDY: "内容学习",
  EXAM: "线上考试",
  BOTH: "学习 + 考试",
};

export interface TaskTab {
  key: string;
  title: string;
  state?: AssignmentState;
}

/** 底部/顶部筛选：全部、待完成（未开始 + 学习中）、已完成、已逾期 */
export const TASK_TABS: TaskTab[] = [
  { key: "ALL", title: "全部" },
  { key: "TODO", title: "待完成" },
  { key: "COMPLETED", title: "已完成", state: "COMPLETED" },
  { key: "OVERDUE", title: "已逾期", state: "OVERDUE" },
];

export function matchesTab(state: AssignmentState, tabKey: string): boolean {
  switch (tabKey) {
    case "TODO":
      return state === "NOT_STARTED" || state === "IN_PROGRESS";
    case "COMPLETED":
      return state === "COMPLETED";
    case "OVERDUE":
      return state === "OVERDUE";
    default:
      return true;
  }
}

export function progressText(progressPct: number | null | undefined): string {
  const value = Math.max(0, Math.min(100, Math.round(progressPct ?? 0)));
  return `${value}%`;
}

/** 截止时间提示：逾期 / 剩余天数 */
export function deadlineHint(deadlineAt: string, now: Date = new Date()): string {
  if (!deadlineAt) return "";
  const deadline = new Date(deadlineAt);
  if (Number.isNaN(deadline.getTime())) return deadlineAt;
  const diff = deadline.getTime() - now.getTime();
  if (diff <= 0) return "已截止";
  const days = Math.ceil(diff / (24 * 3600 * 1000));
  if (days <= 1) {
    const hours = Math.max(1, Math.ceil(diff / (3600 * 1000)));
    return `剩 ${hours} 小时`;
  }
  return `剩 ${days} 天`;
}
