import type {
  AssignmentView,
  PublishScope,
  AssignmentState,
  PageData,
  PageQuery,
  PublishResult,
  Task,
  TaskAssignment,
  TaskDetail,
  TaskPayload,
  TaskStat,
  TaskStatus,
  TargetType,
} from "@/types/domain";
import { download, request } from "./client";

/** 学习任务（对应后端 /api/v1/tasks） */

export function listTasks(
  params: PageQuery & { status?: TaskStatus | "" },
): Promise<PageData<Task>> {
  const query = new URLSearchParams();
  query.set("pageNum", String(params.pageNum ?? 1));
  query.set("pageSize", String(params.pageSize ?? 20));
  if (params.status) query.set("status", params.status);
  if (params.keyword) query.set("keyword", params.keyword);
  return request<PageData<Task>>(`/tasks?${query.toString()}`);
}

export function getTask(taskId: number): Promise<TaskDetail> {
  return request<TaskDetail>(`/tasks/${taskId}`);
}

export function createTask(payload: TaskPayload): Promise<Task> {
  return request<Task>("/tasks", { method: "POST", body: payload });
}

export function publishTask(taskId: number): Promise<PublishResult> {
  return request<PublishResult>(`/tasks/${taskId}/publish`, { method: "POST" });
}

export function addTaskTargets(
  taskId: number,
  targets: Array<{ type: TargetType; id: number }>,
): Promise<PublishResult> {
  return request<PublishResult>(`/tasks/${taskId}/assignments`, { method: "POST", body: targets });
}

export function listTaskAssignments(
  taskId: number,
  params: PageQuery & { state?: AssignmentState | "" },
): Promise<PageData<AssignmentView>> {
  const query = new URLSearchParams();
  query.set("pageNum", String(params.pageNum ?? 1));
  query.set("pageSize", String(params.pageSize ?? 20));
  if (params.state) query.set("state", params.state);
  return request<PageData<AssignmentView>>(`/tasks/${taskId}/assignments?${query.toString()}`);
}

export function getTaskStat(taskId: number): Promise<TaskStat> {
  return request<TaskStat>(`/tasks/${taskId}/stat`);
}

export function urgeTask(taskId: number): Promise<{ urged: number }> {
  return request<{ urged: number }>(`/tasks/${taskId}/urge`, { method: "POST" });
}

export function updateTaskDeadline(taskId: number, deadlineAt: string): Promise<void> {
  return request<void>(`/tasks/${taskId}/deadline`, { method: "PATCH", body: { deadlineAt } });
}

export function copyTask(taskId: number): Promise<Task> {
  return request<Task>(`/tasks/${taskId}/copy`, { method: "POST" });
}

export function exportTask(taskId: number): Promise<void> {
  return download(`/tasks/${taskId}/export`, `task-${taskId}-${Date.now()}.csv`);
}

export function taskAssignments(taskId: number): Promise<TaskAssignment[]> {
  return request<TaskAssignment[]>(`/reports/tasks/${taskId}/assignments`);
}

/** 已发布范围回显（学习项目编辑/再次发布） */
export function publishScope(courseId: number): Promise<PublishScope | null> {
  return request<PublishScope | null>(`/tasks/publish-scope?courseId=${courseId}`);
}
