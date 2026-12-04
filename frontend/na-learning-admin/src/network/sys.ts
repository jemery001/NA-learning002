import type {
  AuditLog,
  ErrorFingerprint,
  ErrorLog,
  PageData,
  PageQuery,
  SysDict,
} from "@/types/domain";
import { request } from "./client";

/** 系统管理（对应后端 /api/v1/sys） */

export function listDicts(dictType?: string): Promise<SysDict[]> {
  const suffix = dictType ? `?dictType=${encodeURIComponent(dictType)}` : "";
  return request<SysDict[]>(`/sys/dicts${suffix}`);
}

export function createDict(payload: Omit<SysDict, "id">): Promise<SysDict> {
  return request<SysDict>("/sys/dicts", { method: "POST", body: payload });
}

export function updateDict(dictId: number, payload: Partial<SysDict>): Promise<void> {
  return request<void>(`/sys/dicts/${dictId}`, { method: "PUT", body: payload });
}

export function deleteDict(dictId: number): Promise<void> {
  return request<void>(`/sys/dicts/${dictId}`, { method: "DELETE" });
}

export function listAuditLogs(
  params: PageQuery & { accountId?: number; action?: string },
): Promise<PageData<AuditLog>> {
  const query = new URLSearchParams();
  query.set("pageNum", String(params.pageNum ?? 1));
  query.set("pageSize", String(params.pageSize ?? 20));
  if (params.accountId) query.set("accountId", String(params.accountId));
  if (params.action) query.set("action", params.action);
  return request<PageData<AuditLog>>(`/sys/audit-logs?${query.toString()}`);
}

export function listErrorLogs(
  params: PageQuery & { level?: string; module?: string; traceId?: string; handled?: number },
): Promise<PageData<ErrorLog>> {
  const query = new URLSearchParams();
  query.set("pageNum", String(params.pageNum ?? 1));
  query.set("pageSize", String(params.pageSize ?? 20));
  if (params.level) query.set("level", params.level);
  if (params.module) query.set("module", params.module);
  if (params.traceId) query.set("traceId", params.traceId);
  if (params.handled !== undefined) query.set("handled", String(params.handled));
  return request<PageData<ErrorLog>>(`/sys/error-logs?${query.toString()}`);
}

export function listErrorFingerprints(): Promise<ErrorFingerprint[]> {
  return request<ErrorFingerprint[]>("/sys/error-logs/fingerprints");
}

export function markErrorHandled(errorId: number): Promise<void> {
  return request<void>(`/sys/error-logs/${errorId}/handled`, { method: "PATCH" });
}
