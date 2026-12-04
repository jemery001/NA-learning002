import type {
  Difficulty,
  GeneratePayload,
  GeneratedQuestion,
  PageData,
  PageQuery,
  Question,
  QuestionDetail,
  QuestionPayload,
  QuestionType,
} from "@/types/domain";
import { download, request } from "./client";

/** 题库（对应后端 /api/v1/questions） */

export function listQuestions(
  params: PageQuery & { type?: QuestionType | ""; bankId?: number },
): Promise<PageData<Question>> {
  const query = new URLSearchParams();
  query.set("pageNum", String(params.pageNum ?? 1));
  query.set("pageSize", String(params.pageSize ?? 20));
  if (params.type) query.set("type", params.type);
  if (params.keyword) query.set("keyword", params.keyword);
  if (params.bankId) query.set("bankId", String(params.bankId));
  return request<PageData<Question>>(`/questions?${query.toString()}`);
}

export function getQuestion(questionId: number): Promise<QuestionDetail> {
  return request<QuestionDetail>(`/questions/${questionId}`);
}

export function createQuestion(payload: QuestionPayload): Promise<Question> {
  return request<Question>("/questions", { method: "POST", body: payload });
}

export function updateQuestion(questionId: number, payload: QuestionPayload): Promise<Question> {
  return request<Question>(`/questions/${questionId}`, { method: "PUT", body: payload });
}

export function importQuestions(rows: QuestionPayload[]): Promise<{
  successCount: number;
  failCount: number;
  errors: string[];
}> {
  return request("/questions/import", { method: "POST", body: rows });
}

/** 基于资源库内容自动出题（默认 10 单选 + 10 多选 + 5 判断） */
export function generateQuestions(payload: GeneratePayload): Promise<GeneratedQuestion[]> {
  return request<GeneratedQuestion[]>("/questions/generate", { method: "POST", body: payload });
}

/** 删除后补一道同题型题目 */
export function generateOneQuestion(
  payload: GeneratePayload & { type: QuestionType },
): Promise<GeneratedQuestion> {
  return request<GeneratedQuestion>("/questions/generate/one", { method: "POST", body: payload });
}

export function deleteQuestion(questionId: number): Promise<void> {
  return request<void>(`/questions/${questionId}`, { method: "DELETE" });
}

export function exportQuestions(bankId?: number): Promise<void> {
  const suffix = bankId ? `?bankId=${bankId}` : "";
  return download(`/questions/export${suffix}`, `questions-${Date.now()}.csv`);
}

export const DIFFICULTIES: Array<{ value: Difficulty; label: string }> = [
  { value: "EASY", label: "易" },
  { value: "MEDIUM", label: "中" },
  { value: "HARD", label: "难" },
];

export const QUESTION_TYPES: Array<{ value: QuestionType; label: string }> = [
  { value: "SINGLE", label: "单选题" },
  { value: "MULTI", label: "多选题" },
  { value: "JUDGE", label: "判断题" },
  { value: "BLANK", label: "填空题" },
  { value: "ESSAY", label: "简答题" },
  { value: "MATERIAL", label: "材料题" },
];
