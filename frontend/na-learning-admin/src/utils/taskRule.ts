import type { TargetType, TaskForm, TaskPayload } from "@/types/domain";

/** 任务编排（纯函数）：形态决定必需内容、校验时间与对象、组装下发 payload */

export const TASK_FORM_LABELS: Record<TaskForm, string> = {
  STUDY: "仅内容学习",
  EXAM: "仅线上考试",
  BOTH: "内容学习 + 线上考试",
};

export interface TaskTargetDraft {
  type: TargetType;
  id: number;
  label?: string;
}

export interface TaskDraft {
  name: string;
  bizLine: string;
  taskForm: TaskForm;
  courseId?: number | null;
  paperId?: number | null;
  courseCompletionPct: number;
  mode: "AND" | "OR";
  startAt?: string;
  deadlineAt: string;
  allowOverdue: boolean;
  targets: TaskTargetDraft[];
}

export function emptyTaskDraft(): TaskDraft {
  return {
    name: "",
    bizLine: "",
    taskForm: "STUDY",
    courseId: null,
    paperId: null,
    courseCompletionPct: 100,
    mode: "AND",
    startAt: "",
    deadlineAt: "",
    allowOverdue: false,
    targets: [],
  };
}

export function formRequires(form: TaskForm): { course: boolean; exam: boolean } {
  return { course: form !== "EXAM", exam: form !== "STUDY" };
}

/** antd 原生 datetime-local 输出到后端 LocalDateTime 的归一化 */
export function normalizeDateTime(value: string): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(trimmed)) return `${trimmed}:00`;
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(trimmed)) return trimmed;
  return null;
}

export function validateTaskDraft(draft: TaskDraft): string[] {
  const errors: string[] = [];
  if (!draft.name.trim()) errors.push("任务名称不能为空");

  const requires = formRequires(draft.taskForm);
  if (requires.course && !draft.courseId) errors.push("该任务形态必须选择课程");
  if (requires.exam && !draft.paperId) errors.push("该任务形态必须选择试卷");
  if (draft.courseCompletionPct < 0 || draft.courseCompletionPct > 100) {
    errors.push("内容完成率阈值应在 0–100 之间");
  }

  const deadline = normalizeDateTime(draft.deadlineAt);
  if (!deadline) errors.push("截止时间不能为空");
  const start = draft.startAt ? normalizeDateTime(draft.startAt) : null;
  if (draft.startAt && !start) errors.push("生效时间格式不正确");
  if (start && deadline && start >= deadline) errors.push("生效时间必须早于截止时间");

  if (draft.targets.length === 0) errors.push("至少选择一个下发对象");
  const dedup = new Set(draft.targets.map((target) => `${target.type}:${target.id}`));
  if (dedup.size !== draft.targets.length) errors.push("下发对象存在重复");

  return errors;
}

export function toTaskPayload(draft: TaskDraft): TaskPayload {
  return {
    name: draft.name.trim(),
    bizLine: draft.bizLine.trim() || undefined,
    taskForm: draft.taskForm,
    courseId: formRequires(draft.taskForm).course ? draft.courseId : null,
    paperId: formRequires(draft.taskForm).exam ? draft.paperId : null,
    courseCompletionPct: draft.courseCompletionPct,
    mode: draft.mode,
    startAt: normalizeDateTime(draft.startAt ?? ""),
    deadlineAt: normalizeDateTime(draft.deadlineAt) as string,
    allowOverdue: draft.allowOverdue ? 1 : 0,
    targets: draft.targets.map((target) => ({ type: target.type, id: target.id })),
  };
}

export function summarizeTargets(targets: TaskTargetDraft[]): Record<TargetType, number> {
  return targets.reduce(
    (acc, target) => {
      acc[target.type] += 1;
      return acc;
    },
    { USER: 0, DEPT: 0, TAG: 0 } as Record<TargetType, number>,
  );
}

export function completionRuleText(draft: TaskDraft): string {
  const requires = formRequires(draft.taskForm);
  if (!requires.course) return "考试达到及格线即完成";
  if (!requires.exam) return `课程完成率 ≥ ${draft.courseCompletionPct}% 即完成`;
  const joiner = draft.mode === "OR" ? "或" : "且";
  return `课程完成率 ≥ ${draft.courseCompletionPct}% ${joiner} 考试及格`;
}
