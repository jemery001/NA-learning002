import type {
  PageData,
  PageQuery,
  Paper,
  PaperDetail,
  PaperPayload,
  PaperPreviewQuestion,
  PaperVersion,
} from "@/types/domain";
import { request } from "./client";

/** 试卷与组卷（对应后端 /api/v1/papers） */

export function listPapers(params: PageQuery): Promise<PageData<Paper>> {
  const query = new URLSearchParams();
  query.set("pageNum", String(params.pageNum ?? 1));
  query.set("pageSize", String(params.pageSize ?? 20));
  if (params.keyword) query.set("keyword", params.keyword);
  return request<PageData<Paper>>(`/papers?${query.toString()}`);
}

export function getPaper(paperId: number): Promise<PaperDetail> {
  return request<PaperDetail>(`/papers/${paperId}`);
}

export function createPaper(payload: PaperPayload): Promise<Paper> {
  return request<Paper>("/papers", { method: "POST", body: payload });
}

export function updatePaper(paperId: number, payload: PaperPayload): Promise<PaperVersion> {
  return request<PaperVersion>(`/papers/${paperId}`, { method: "PUT", body: payload });
}

export function publishPaper(paperId: number): Promise<PaperVersion> {
  return request<PaperVersion>(`/papers/${paperId}/publish`, { method: "POST" });
}

export function listPaperVersions(paperId: number): Promise<PaperVersion[]> {
  return request<PaperVersion[]>(`/papers/${paperId}/versions`);
}

export function previewPaper(paperId: number): Promise<PaperPreviewQuestion[]> {
  return request<PaperPreviewQuestion[]>(`/papers/${paperId}/preview`, { method: "POST" });
}
