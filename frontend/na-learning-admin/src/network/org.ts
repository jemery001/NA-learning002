import type {
  Account,
  AccountOption,
  AccountImportResult,
  AccountImportRow,
  AccountType,
  OrgDept,
  PageData,
  PageQuery,
  UserTag,
} from "@/types/domain";
import { request } from "./client";

/** 组织与账号（对应后端 /api/v1/{depts,accounts,tags}） */

export function listDepts(): Promise<OrgDept[]> {
  return request<OrgDept[]>("/depts");
}

export function createDept(payload: {
  parentId?: number | null;
  name: string;
  source?: string;
}): Promise<OrgDept> {
  return request<OrgDept>("/depts", { method: "POST", body: payload });
}

export function listAccounts(
  params: PageQuery & { deptId?: number; tagId?: number; status?: string },
): Promise<PageData<Account>> {
  const query = new URLSearchParams();
  query.set("pageNum", String(params.pageNum ?? 1));
  query.set("pageSize", String(params.pageSize ?? 20));
  if (params.keyword) query.set("keyword", params.keyword);
  if (params.deptId) query.set("deptId", String(params.deptId));
  if (params.tagId) query.set("tagId", String(params.tagId));
  if (params.status) query.set("status", params.status);
  return request<PageData<Account>>(`/accounts?${query.toString()}`);
}

export function createAccount(payload: {
  userNo: string;
  name: string;
  type: AccountType;
  deptId?: number | null;
  mobile?: string;
}): Promise<Account> {
  return request<Account>("/accounts", { method: "POST", body: payload });
}

export function importAccounts(rows: AccountImportRow[]): Promise<AccountImportResult> {
  return request<AccountImportResult>("/accounts/import", { method: "POST", body: rows });
}

export function setAccountStatus(accountId: number, enabled: boolean): Promise<void> {
  return request<void>(`/accounts/${accountId}/${enabled ? "enable" : "disable"}`, {
    method: "PATCH",
  });
}

export function changeMobile(accountId: number, mobile: string): Promise<void> {
  return request<void>(`/accounts/${accountId}/mobile`, { method: "PUT", body: { mobile } });
}

export function listTags(): Promise<UserTag[]> {
  return request<UserTag[]>("/tags");
}

export function createTag(payload: { name: string; category?: string }): Promise<UserTag> {
  return request<UserTag>("/tags", { method: "POST", body: payload });
}

export function addTagMembers(tagId: number, accountIds: number[]): Promise<void> {
  return request<void>(`/tags/${tagId}/members`, { method: "POST", body: accountIds });
}

/** 人员选择器：有 task:manage 或 course:manage 即可用 */
export function accountOptions(keyword?: string): Promise<AccountOption[]> {
  const suffix = keyword ? `?keyword=${encodeURIComponent(keyword)}` : "";
  return request<AccountOption[]>(`/accounts/options${suffix}`);
}
