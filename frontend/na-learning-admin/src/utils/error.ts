import { ApiError } from "@/network";

/** 统一把异常转成用户可读文案：业务错误带上 requestId，便于客服定位 */
export function describeError(error: unknown): string {
  if (error instanceof ApiError) {
    return error.requestId ? `${error.message}（问题编号 ${error.requestId}）` : error.message;
  }
  if (error instanceof Error) return error.message;
  return "操作失败，请稍后重试";
}
