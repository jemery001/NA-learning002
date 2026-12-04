import type { DeptReport, TaskAssignment, UserReport } from "@/types/domain";
import { request } from "./client";

/** 报表（对应后端 /api/v1/reports） */

export function getUserReport(accountId: number): Promise<UserReport> {
  return request<UserReport>(`/reports/users/${accountId}`);
}

export function getDeptReport(taskId: number): Promise<DeptReport[]> {
  return request<DeptReport[]>(`/reports/depts?taskId=${taskId}`);
}

export function getTaskAssignmentRows(taskId: number): Promise<TaskAssignment[]> {
  return request<TaskAssignment[]>(`/reports/tasks/${taskId}/assignments`);
}
