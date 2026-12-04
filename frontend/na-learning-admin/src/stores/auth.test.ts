import { beforeEach, describe, expect, it, vi } from "vitest";
import { authApi } from "@/network";
import { authStore } from "./auth";
import type { LoginResponse } from "@/types/api";

vi.mock("@/network/auth", () => ({
  sendSmsCode: vi.fn(),
  mobileLogin: vi.fn(),
  dingtalkLogin: vi.fn(),
  logout: vi.fn(),
  fetchMe: vi.fn(),
}));

const TRAINER: LoginResponse["user"] = {
  accountId: 2,
  name: "培训管理员",
  type: "INTERNAL",
  tenantId: 1,
  roles: ["TRAINER"],
  permissions: ["task:manage", "report:view"],
  scope: "BIZ_LINE",
};

const SESSION: LoginResponse = {
  accessToken: "access-token",
  refreshToken: "refresh-token",
  expiresIn: 7200,
  user: TRAINER,
};

describe("stores/auth", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    authStore.clearSession();
  });

  it("登录成功后写入内存状态与 localStorage", async () => {
    vi.mocked(authApi.mobileLogin).mockResolvedValue(SESSION);

    await authStore.login("13800000002", "123456");

    expect(authStore.isAuthenticated()).toBe(true);
    expect(authStore.getState().user?.name).toBe("培训管理员");
    expect(window.localStorage.getItem("na.access_token")).toBe("access-token");
    expect(window.localStorage.getItem("na.refresh_token")).toBe("refresh-token");
    expect(JSON.parse(window.localStorage.getItem("na.user") ?? "{}").accountId).toBe(2);
  });

  it("权限点精确匹配，不做前缀/通配", async () => {
    vi.mocked(authApi.mobileLogin).mockResolvedValue(SESSION);
    await authStore.login("13800000002", "123456");

    expect(authStore.hasPerm("task:manage")).toBe(true);
    expect(authStore.hasPerm("report:view")).toBe(true);
    expect(authStore.hasPerm("report:view:all")).toBe(false);
    expect(authStore.hasPerm("sys:manage")).toBe(false);
  });

  it("登出清空令牌、用户与存储", async () => {
    vi.mocked(authApi.mobileLogin).mockResolvedValue(SESSION);
    vi.mocked(authApi.logout).mockResolvedValue(undefined);
    await authStore.login("13800000002", "123456");

    await authStore.logout();

    expect(authStore.isAuthenticated()).toBe(false);
    expect(authStore.getState().user).toBeNull();
    expect(window.localStorage.getItem("na.access_token")).toBeNull();
    expect(window.localStorage.getItem("na.refresh_token")).toBeNull();
    expect(window.localStorage.getItem("na.user")).toBeNull();
    expect(authApi.logout).toHaveBeenCalledWith("refresh-token");
  });

  it("登出接口失败也要清理本地会话", async () => {
    vi.mocked(authApi.mobileLogin).mockResolvedValue(SESSION);
    vi.mocked(authApi.logout).mockRejectedValue(new Error("network down"));
    await authStore.login("13800000002", "123456");

    await authStore.logout();

    expect(authStore.isAuthenticated()).toBe(false);
    expect(window.localStorage.getItem("na.access_token")).toBeNull();
  });

  it("reloadMe 刷新权限并通知订阅者", async () => {
    vi.mocked(authApi.mobileLogin).mockResolvedValue(SESSION);
    await authStore.login("13800000002", "123456");

    const listener = vi.fn();
    const unsubscribe = authStore.subscribe(listener);
    vi.mocked(authApi.fetchMe).mockResolvedValue({
      ...TRAINER,
      permissions: [...TRAINER.permissions, "sys:manage"],
    });

    await authStore.reloadMe();

    expect(authStore.hasPerm("sys:manage")).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
  });
});
