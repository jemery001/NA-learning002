import { beforeEach, describe, expect, it, vi } from "vitest";
import { App as AntdApp } from "antd";
import { render, screen, waitFor } from "@testing-library/react";
import AssetsPage from "./index";
import { assetApi, authApi } from "@/network";
import { authStore } from "@/stores/auth";
import type { LoginResponse } from "@/types/api";
import type { Asset } from "@/types/domain";

vi.mock("@/network/auth", () => ({
  sendSmsCode: vi.fn(),
  mobileLogin: vi.fn(),
  dingtalkLogin: vi.fn(),
  logout: vi.fn(),
  fetchMe: vi.fn(),
}));

vi.mock("@/network/assets", () => ({
  listAssets: vi.fn(),
  initUpload: vi.fn(),
  completeUpload: vi.fn(),
  getPlayToken: vi.fn(),
  deleteAsset: vi.fn(),
}));

const ASSET: Asset = {
  id: 101,
  title: "洗地机上门服务标准作业",
  type: "VIDEO",
  durationSec: 605,
  sizeBytes: 5 * 1024 * 1024,
  status: "READY",
  createdAt: "2026-12-04T09:30:00",
};

function sessionWith(permissions: string[]): LoginResponse {
  return {
    accessToken: "token",
    refreshToken: "refresh",
    expiresIn: 7200,
    user: {
      accountId: 2,
      name: "培训管理员",
      type: "INTERNAL",
      tenantId: 1,
      roles: ["TRAINER"],
      permissions,
      scope: "BIZ_LINE",
    },
  };
}

function renderPage() {
  return render(
    <AntdApp>
      <AssetsPage />
    </AntdApp>,
  );
}

describe("pages/assets", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    authStore.clearSession();
    vi.mocked(assetApi.listAssets).mockResolvedValue({
      list: [ASSET],
      total: 1,
      pageNum: 1,
      pageSize: 20,
    });
  });

  it("渲染资源列表与格式化后的时长", async () => {
    vi.mocked(authApi.mobileLogin).mockResolvedValue(sessionWith(["asset:manage"]));
    await authStore.login("13800000002", "123456");

    renderPage();

    expect(await screen.findByText("洗地机上门服务标准作业")).toBeInTheDocument();
    expect(screen.getByText("10:05")).toBeInTheDocument();
    expect(screen.getByText("5.0 MB")).toBeInTheDocument();
    expect(assetApi.listAssets).toHaveBeenCalledWith({
      pageNum: 1,
      pageSize: 20,
      type: "",
      keyword: "",
    });
  });

  it("无 asset:manage 权限时不显示上传与删除入口", async () => {
    vi.mocked(authApi.mobileLogin).mockResolvedValue(sessionWith([]));
    await authStore.login("13900000001", "123456");

    renderPage();

    expect(await screen.findByText("洗地机上门服务标准作业")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /上传资源/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /删除/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /播放/ })).toBeInTheDocument();
  });

  it("播放时请求签名地址", async () => {
    vi.mocked(authApi.mobileLogin).mockResolvedValue(sessionWith(["asset:manage"]));
    await authStore.login("13800000002", "123456");
    vi.mocked(assetApi.getPlayToken).mockResolvedValue({
      assetId: 101,
      type: "VIDEO",
      url: "http://localhost:8080/files/assets/1/demo.mp4?signature=abc",
      expiresAt: Math.floor(Date.now() / 1000) + 3600,
      durationSec: 605,
    });

    renderPage();

    const playButton = await screen.findByRole("button", { name: /播放/ });
    playButton.click();

    await waitFor(() => {
      expect(assetApi.getPlayToken).toHaveBeenCalledWith(101);
    });
    expect(await screen.findByText(/地址有效期至/)).toBeInTheDocument();
  });
});
