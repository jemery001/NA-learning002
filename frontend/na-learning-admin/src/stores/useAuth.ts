import { useSyncExternalStore } from "react";
import { authStore } from "./auth";
import type { AuthState } from "./auth";

/** 订阅会话状态。getState 返回稳定引用，避免无谓重渲染。 */
export function useAuth(): AuthState {
  return useSyncExternalStore(authStore.subscribe, authStore.getState, authStore.getState);
}
