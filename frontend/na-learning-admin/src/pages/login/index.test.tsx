import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import LoginPage from "./index";
import { ApiError, authApi } from "@/network";
import { authStore } from "@/stores/auth";
import type { LoginResponse } from "@/types/api";

vi.mock("@/network/auth", () => ({
  sendSmsCode: vi.fn(),
  mobileLogin: vi.fn(),
  dingtalkLogin: vi.fn(),
  logout: vi.fn(),
  fetchMe: vi.fn(),
}));

const SESSION: LoginResponse = {
  accessToken: "access-token",
  refreshToken: "refresh-token",
  expiresIn: 7200,
  user: {
    accountId: 3,
    name: "学员甲",
    type: "EXTERNAL",
    tenantId: 1,
    roles: ["LEARNER"],
    permissions: [],
    scope: "SELF",
  },
};

function renderLogin() {
  return render(
    <MemoryRouter initialEntries={["/login"]}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/" element={<div>home-page</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("pages/login", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    authStore.clearSession();
  });

  it("手机号格式不合法时不发验证码请求", async () => {
    const user = userEvent.setup();
    renderLogin();

    await user.type(screen.getByPlaceholderText("请输入手机号"), "123");
    await user.click(screen.getByRole("button", { name: "获取验证码" }));

    expect(await screen.findByText("手机号格式不正确")).toBeInTheDocument();
    expect(authApi.sendSmsCode).not.toHaveBeenCalled();
  });

  it("获取验证码成功后进入倒计时，并回填本地 devCode", async () => {
    vi.mocked(authApi.sendSmsCode).mockResolvedValue({ sent: true, devCode: "123456" });
    const user = userEvent.setup();
    renderLogin();

    await user.type(screen.getByPlaceholderText("请输入手机号"), "13900000001");
    await user.click(screen.getByRole("button", { name: "获取验证码" }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /后重发/ })).toBeDisabled();
    });
    expect(screen.getByPlaceholderText("6 位数字验证码")).toHaveValue("123456");
    expect(authApi.sendSmsCode).toHaveBeenCalledWith("13900000001");
  });

  it("登录成功后跳转到来源页", async () => {
    vi.mocked(authApi.mobileLogin).mockResolvedValue(SESSION);
    const user = userEvent.setup();
    renderLogin();

    await user.type(screen.getByPlaceholderText("请输入手机号"), "13900000001");
    await user.type(screen.getByPlaceholderText("6 位数字验证码"), "123456");
    await user.click(screen.getByRole("button", { name: /登\s*录/ }));

    expect(await screen.findByText("home-page")).toBeInTheDocument();
    expect(authStore.isAuthenticated()).toBe(true);
  });

  it("账号未开通时展示可读文案与问题编号", async () => {
    vi.mocked(authApi.mobileLogin).mockRejectedValue(
      new ApiError("账号未开通，请联系管理员", {
        code: 10010,
        errorKey: "ACCOUNT_NOT_OPENED",
        requestId: "req_01XYZ",
      }),
    );
    const user = userEvent.setup();
    renderLogin();

    await user.type(screen.getByPlaceholderText("请输入手机号"), "13900000009");
    await user.type(screen.getByPlaceholderText("6 位数字验证码"), "123456");
    await user.click(screen.getByRole("button", { name: /登\s*录/ }));

    expect(await screen.findByText(/账号未开通，请联系管理员/)).toBeInTheDocument();
    expect(screen.getByText(/req_01XYZ/)).toBeInTheDocument();
    expect(authStore.isAuthenticated()).toBe(false);
  });
});
