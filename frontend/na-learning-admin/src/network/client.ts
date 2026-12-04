import type { ApiResult, LoginResponse } from "@/types/api";

/**
 * 唯一 HTTP 出口（围栏 2/3）：页面、组件、hooks 一律不得直接 fetch/axios。
 * 职责：
 *  1. Result 解包，非 0 一律抛 ApiError；
 *  2. 401/令牌过期时单飞刷新并重放一次（并发请求只触发一次刷新）；
 *  3. 透出 requestId / traceId，便于用户报障与日志检索（方案 11.2.2）。
 */

export interface Tokens {
  accessToken: string;
  refreshToken: string;
}

export interface SessionPort {
  getAccessToken(): string | null;
  getRefreshToken(): string | null;
  saveTokens(tokens: Tokens): void;
  saveUser(user: LoginResponse["user"]): void;
  clear(): void;
}

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export interface RequestOptions {
  method?: HttpMethod;
  body?: unknown;
  /** 默认 true；登录/验证码类接口传 false */
  auth?: boolean;
  timeoutMs?: number;
  /** 是否允许 401 后刷新重放，默认 true；刷新接口自身必须传 false */
  retryOn401?: boolean;
}

export const API_BASE_URL: string = import.meta.env.VITE_API_BASE_URL ?? "/api/v1";

const DEFAULT_TIMEOUT_MS = 15_000;
const CODE_UNAUTHORIZED = 10001;
const CODE_TOKEN_EXPIRED = 10002;

export class ApiError extends Error {
  readonly code: number;
  readonly errorKey?: string;
  readonly requestId?: string;
  readonly traceId?: string;
  readonly retryable: boolean;
  readonly details?: unknown;
  readonly httpStatus?: number;

  constructor(
    message: string,
    init: {
      code: number;
      errorKey?: string;
      requestId?: string;
      traceId?: string;
      retryable?: boolean;
      details?: unknown;
      httpStatus?: number;
    },
  ) {
    super(message);
    this.name = "ApiError";
    this.code = init.code;
    this.errorKey = init.errorKey;
    this.requestId = init.requestId;
    this.traceId = init.traceId;
    this.retryable = init.retryable ?? false;
    this.details = init.details;
    this.httpStatus = init.httpStatus;
  }

  /** 令牌失效类错误，页面据此跳登录 */
  get isUnauthorized(): boolean {
    return (
      this.code === CODE_UNAUTHORIZED || this.code === CODE_TOKEN_EXPIRED || this.httpStatus === 401
    );
  }
}

let sessionPort: SessionPort | null = null;
let refreshInFlight: Promise<boolean> | null = null;

/** 由 stores/auth 在启动时注入，避免 client 反向依赖业务状态 */
export function configureSession(port: SessionPort | null): void {
  sessionPort = port;
}

/** 供上传进度（XHR）等少数场景复用当前令牌；业务代码不要直接用它发请求 */
export function currentAccessToken(): string | null {
  return sessionPort?.getAccessToken() ?? null;
}

function buildUrl(path: string): string {
  if (/^https?:\/\//.test(path)) return path;
  const base = API_BASE_URL.replace(/\/$/, "");
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}

function toApiError(payload: ApiResult<unknown> | null, status: number): ApiError {
  if (payload) {
    return new ApiError(payload.message || "请求失败", {
      code: payload.code,
      errorKey: payload.errorKey ?? undefined,
      requestId: payload.requestId ?? undefined,
      traceId: payload.traceId ?? undefined,
      retryable: payload.retryable,
      details: payload.details,
      httpStatus: status,
    });
  }
  return new ApiError(status === 0 ? "网络异常，请检查网络后重试" : `请求失败（HTTP ${status}）`, {
    code: status,
    httpStatus: status,
  });
}

async function parseBody(response: Response): Promise<ApiResult<unknown> | null> {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text) as ApiResult<unknown>;
  } catch {
    return null;
  }
}

interface RawCall {
  response: Response;
  payload: ApiResult<unknown> | null;
}

async function rawRequest(path: string, options: RequestOptions): Promise<RawCall> {
  const { method = "GET", body, auth = true, timeoutMs = DEFAULT_TIMEOUT_MS } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (auth) {
      const token = sessionPort?.getAccessToken();
      if (token) headers.Authorization = `Bearer ${token}`;
    }
    const response = await fetch(buildUrl(path), {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
    return { response, payload: await parseBody(response) };
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new ApiError("请求超时，请稍后重试", { code: 0, retryable: true });
    }
    throw new ApiError("网络异常，请检查网络后重试", { code: 0, retryable: true });
  } finally {
    clearTimeout(timer);
  }
}

async function refreshSession(): Promise<boolean> {
  const refreshToken = sessionPort?.getRefreshToken();
  if (!refreshToken) return false;
  if (refreshInFlight) return refreshInFlight;

  const pending = (async () => {
    try {
      const { response, payload } = await rawRequest("/auth/refresh", {
        method: "POST",
        body: { refreshToken },
        auth: false,
      });
      if (!response.ok || !payload || payload.code !== 0) {
        sessionPort?.clear();
        return false;
      }
      const data = payload.data as LoginResponse;
      sessionPort?.saveTokens({ accessToken: data.accessToken, refreshToken: data.refreshToken });
      sessionPort?.saveUser(data.user);
      return true;
    } catch {
      sessionPort?.clear();
      return false;
    } finally {
      refreshInFlight = null;
    }
  })();

  refreshInFlight = pending;
  return pending;
}

/** 文件下载（导出 CSV）：带鉴权取 blob，再交给浏览器保存 */
export async function download(path: string, filename: string): Promise<void> {
  const token = sessionPort?.getAccessToken();
  const response = await fetch(buildUrl(path), {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) {
    throw new ApiError(`导出失败（HTTP ${response.status}）`, {
      code: response.status,
      httpStatus: response.status,
    });
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { auth = true, retryOn401 = true } = options;
  let { response, payload } = await rawRequest(path, options);

  const unauthorized =
    response.status === 401 ||
    payload?.code === CODE_UNAUTHORIZED ||
    payload?.code === CODE_TOKEN_EXPIRED;

  if (unauthorized && auth && retryOn401) {
    const refreshed = await refreshSession();
    if (!refreshed) throw toApiError(payload, response.status);
    ({ response, payload } = await rawRequest(path, options));
  }

  if (!response.ok || !payload || payload.code !== 0) {
    throw toApiError(payload, response.status);
  }
  return payload.data as T;
}
