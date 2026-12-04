import type { NotifyRecord, PageData, PageQuery } from "@/types/domain";
import { request } from "./client";

/** 通知触达记录（对应后端 /api/v1/notify/records） */

export function listNotifyRecords(
  params: PageQuery & { status?: string; channel?: string; bizKey?: string },
): Promise<PageData<NotifyRecord>> {
  const query = new URLSearchParams();
  query.set("pageNum", String(params.pageNum ?? 1));
  query.set("pageSize", String(params.pageSize ?? 20));
  if (params.status) query.set("status", params.status);
  if (params.channel) query.set("channel", params.channel);
  if (params.bizKey) query.set("bizKey", params.bizKey);
  return request<PageData<NotifyRecord>>(`/notify/records?${query.toString()}`);
}

export function resendNotify(recordId: number): Promise<string> {
  return request<string>(`/notify/records/${recordId}/resend`, { method: "POST" });
}
