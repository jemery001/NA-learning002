import { authApi, configureSession } from "@/network";
import type { LoginResponse, UserView } from "@/types/api";
import { storage } from "@/utils/storage";

/**
 * 会话状态（围栏 2：stores 层）。
 * - 只存令牌与用户信息，不存业务数据；
 * - 作为 SessionPort 注入 network/client，401 刷新由 client 驱动，避免循环依赖；
 * - 订阅式 store，配 useAuth 使用（不引入额外状态库）。
 */

const KEY_ACCESS = "na.access_token";
const KEY_REFRESH = "na.refresh_token";
const KEY_USER = "na.user";

export type AuthStatus = "anonymous" | "authenticated";

export interface AuthState {
  status: AuthStatus;
  user: UserView | null;
  accessToken: string | null;
}

function restore(): AuthState {
  const accessToken = storage.get(KEY_ACCESS);
  const user = storage.getJSON<UserView>(KEY_USER);
  if (accessToken && user) {
    return { status: "authenticated", user, accessToken };
  }
  return { status: "anonymous", user: null, accessToken: null };
}

let state: AuthState = restore();
const listeners = new Set<() => void>();

function emit(): void {
  listeners.forEach((listener) => listener());
}

function setState(next: AuthState): void {
  state = next;
  emit();
}

function clearStorage(): void {
  storage.remove(KEY_ACCESS);
  storage.remove(KEY_REFRESH);
  storage.remove(KEY_USER);
}

configureSession({
  getAccessToken: () => state.accessToken,
  getRefreshToken: () => storage.get(KEY_REFRESH),
  saveTokens: ({ accessToken, refreshToken }) => {
    storage.set(KEY_ACCESS, accessToken);
    storage.set(KEY_REFRESH, refreshToken);
    setState({ ...state, accessToken, status: state.user ? "authenticated" : state.status });
  },
  saveUser: (user) => {
    storage.setJSON(KEY_USER, user);
    setState({ ...state, user, status: "authenticated" });
  },
  clear: () => {
    clearStorage();
    setState({ status: "anonymous", user: null, accessToken: null });
  },
});

export const authStore = {
  getState(): AuthState {
    return state;
  },

  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },

  isAuthenticated(): boolean {
    return state.status === "authenticated";
  },

  /** 权限点精确匹配：report:view:all 不等于 report:view（后端权限点语义） */
  hasPerm(perm: string): boolean {
    return state.user?.permissions.includes(perm) ?? false;
  },

  async login(phone: string, code: string): Promise<LoginResponse> {
    const session = await authApi.mobileLogin(phone, code);
    storage.set(KEY_ACCESS, session.accessToken);
    storage.set(KEY_REFRESH, session.refreshToken);
    storage.setJSON(KEY_USER, session.user);
    setState({ status: "authenticated", user: session.user, accessToken: session.accessToken });
    return session;
  },

  /** 刷新用户信息（权限变更后重新拉取） */
  async reloadMe(): Promise<UserView> {
    const user = await authApi.fetchMe();
    storage.setJSON(KEY_USER, user);
    setState({ ...state, user, status: "authenticated" });
    return user;
  },

  /** 清理本地会话（登出、刷新失败、被踢下线共用） */
  clearSession(): void {
    clearStorage();
    setState({ status: "anonymous", user: null, accessToken: null });
  },

  async logout(): Promise<void> {
    const refreshToken = storage.get(KEY_REFRESH);
    try {
      await authApi.logout(refreshToken);
    } catch {
      // 登出失败不阻塞本地清理：令牌已在服务端吊销或无网络
    } finally {
      this.clearSession();
    }
  },
};
