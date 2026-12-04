import { ApiError } from "@/network";

/** 统一把异常转成用户可读文案（学员端不带技术细节） */
export function describeError(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return "操作失败，请稍后重试";
}
