import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, configureSession, request } from "./client";
import type { SessionPort } from "./client";
import type { LoginResponse } from "@/types/api";

const USER: LoginResponse["user"] = {
  accountId: 2,
  name: "培训管理员",
  type: "INTERNAL",
  tenantId: 1,
  roles: ["TRAINER"],
  permissions: ["task:manage"],
  scope: "BIZ_LINE",
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function createSession() {
  return {
    accessToken: "access-1",
    refreshToken: "refresh-1",
    getAccessToken: vi.fn(() => "access-1"),
    getRefreshToken: vi.fn(() => "refresh-1"),
    saveTokens: vi.fn(),
    saveUser: vi.fn(),
    clear: vi.fn(),
  } satisfies SessionPort & Record<string, unknown>;
}

describe("network/client", () => {
  let session: ReturnType<typeof createSession>;

  beforeEach(() => {
    session = createSession();
    configureSession(session);
  });

  it("code=0 时解包 data 并带 Authorization", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse({ code: 0, message: "ok", data: { id: 7 } }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(request<{ id: number }>("/tasks")).resolves.toEqual({ id: 7 });

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(String(url)).toContain("/api/v1/tasks");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer access-1");
  });

  it("auth=false 时不带 Authorization（验证码/登录接口）", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ code: 0, message: "ok", data: {} }));
    vi.stubGlobal("fetch", fetchMock);

    await request("/auth/sms/send", {
      method: "POST",
      auth: false,
      body: { phone: "13900000001" },
    });

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect((init.headers as Record<string, string>).Authorization).toBeUndefined();
  });

  it("业务错误抛 ApiError，保留 code / errorKey / requestId", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        jsonResponse(
          {
            code: 30002,
            errorKey: "TASK_OVERDUE",
            message: "任务已逾期",
            requestId: "req_01ABC",
            traceId: "trace-01",
          },
          409,
        ),
      ),
    );

    const error = await request("/tasks/1").catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    const apiError = error as ApiError;
    expect(apiError.code).toBe(30002);
    expect(apiError.errorKey).toBe("TASK_OVERDUE");
    expect(apiError.requestId).toBe("req_01ABC");
    expect(apiError.message).toBe("任务已逾期");
    expect(apiError.isUnauthorized).toBe(false);
  });

  it("401 时刷新令牌并重放原请求一次", async () => {
    let dataAttempts = 0;
    const fetchMock = vi.fn(async (url: string) => {
      if (String(url).includes("/auth/refresh")) {
        return jsonResponse({
          code: 0,
          message: "ok",
          data: { accessToken: "access-2", refreshToken: "refresh-2", expiresIn: 7200, user: USER },
        });
      }
      dataAttempts += 1;
      return dataAttempts === 1
        ? jsonResponse({ code: 10002, errorKey: "TOKEN_EXPIRED", message: "登录已过期" }, 401)
        : jsonResponse({ code: 0, message: "ok", data: { ok: true } });
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(request("/tasks")).resolves.toEqual({ ok: true });

    expect(dataAttempts).toBe(2);
    expect(session.saveTokens).toHaveBeenCalledWith({
      accessToken: "access-2",
      refreshToken: "refresh-2",
    });
    expect(session.clear).not.toHaveBeenCalled();
  });

  it("并发两个 401 只触发一次刷新", async () => {
    const attempts = new Map<string, number>();
    let refreshCalls = 0;
    const fetchMock = vi.fn(async (url: string) => {
      const target = String(url);
      if (target.includes("/auth/refresh")) {
        refreshCalls += 1;
        return jsonResponse({
          code: 0,
          message: "ok",
          data: { accessToken: "access-2", refreshToken: "refresh-2", expiresIn: 7200, user: USER },
        });
      }
      const count = (attempts.get(target) ?? 0) + 1;
      attempts.set(target, count);
      return count === 1
        ? jsonResponse({ code: 10001, errorKey: "UNAUTHORIZED", message: "未登录" }, 401)
        : jsonResponse({ code: 0, message: "ok", data: { ok: true } });
    });
    vi.stubGlobal("fetch", fetchMock);

    const [first, second] = await Promise.all([request("/a"), request("/b")]);

    expect(first).toEqual({ ok: true });
    expect(second).toEqual({ ok: true });
    expect(refreshCalls).toBe(1);
  });

  it("刷新失败时清空会话并抛未授权错误，不无限重试", async () => {
    const fetchMock = vi.fn(async (url: string) =>
      String(url).includes("/auth/refresh")
        ? jsonResponse({ code: 10002, errorKey: "TOKEN_EXPIRED", message: "登录已过期" }, 401)
        : jsonResponse({ code: 10001, errorKey: "UNAUTHORIZED", message: "未登录" }, 401),
    );
    vi.stubGlobal("fetch", fetchMock);

    const error = (await request("/tasks").catch((e: unknown) => e)) as ApiError;

    expect(error.isUnauthorized).toBe(true);
    expect(session.clear).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("网络异常转成可重试的 ApiError", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));

    const error = (await request("/tasks").catch((e: unknown) => e)) as ApiError;

    expect(error).toBeInstanceOf(ApiError);
    expect(error.code).toBe(0);
    expect(error.retryable).toBe(true);
  });
});
