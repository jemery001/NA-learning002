/** 与后端统一响应结构（方案设计 6.1）一一对应 */
export interface ApiResult<T> {
  code: number;
  errorKey?: string | null;
  message: string;
  data: T;
  requestId?: string | null;
  traceId?: string | null;
  retryable?: boolean;
  details?: unknown;
}

export type AccountType = "INTERNAL" | "EXTERNAL";
export type DataScope = "ALL" | "BIZ_LINE" | "SELF";

export interface UserView {
  accountId: number;
  name: string;
  type: AccountType;
  tenantId: number;
  roles: string[];
  permissions: string[];
  scope: DataScope;
}

export interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user: UserView;
}

export interface SmsSendResult {
  sent: boolean;
  /** 仅本地/测试环境返回（learn.auth.expose-code=true） */
  devCode?: string;
}

export interface PageData<T> {
  list: T[];
  total: number;
  pageNum: number;
  pageSize: number;
}
