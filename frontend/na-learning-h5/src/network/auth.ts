import type { LoginResponse, SmsSendResult, UserView } from "@/types/api";
import { request } from "./client";

/** 认证接口（对应后端 /api/v1/auth/*）。类型从 types/api.ts 一路传导，页面层不写 any。 */

export function sendSmsCode(phone: string): Promise<SmsSendResult> {
  return request<SmsSendResult>("/auth/sms/send", {
    method: "POST",
    body: { phone, scene: "LOGIN" },
    auth: false,
    retryOn401: false,
  });
}

export function mobileLogin(phone: string, code: string): Promise<LoginResponse> {
  return request<LoginResponse>("/auth/mobile/login", {
    method: "POST",
    body: { phone, code },
    auth: false,
    retryOn401: false,
  });
}

/** 钉钉免登：待接入 JSAPI 后由页面传入免登 code 对应的 userId */
export function dingtalkLogin(dingUserId: string): Promise<LoginResponse> {
  return request<LoginResponse>("/auth/dingtalk/login", {
    method: "POST",
    body: { dingUserId },
    auth: false,
    retryOn401: false,
  });
}

export function logout(refreshToken: string | null): Promise<void> {
  return request<void>("/auth/logout", {
    method: "POST",
    body: refreshToken ? { refreshToken } : {},
    retryOn401: false,
  });
}

export function fetchMe(): Promise<UserView> {
  return request<UserView>("/auth/me");
}
