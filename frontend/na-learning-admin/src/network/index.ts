/**
 * 接口层统一出口（围栏 3.2）：页面只从这里取方法。
 * 说明：团队约定接口代码由 api-helper 生成；当前私服未开通，先手写并按生成产物同构组织，
 * 后续替换时只改本文件与各域文件，页面不动。
 */
export {
  ApiError,
  API_BASE_URL,
  configureSession,
  currentAccessToken,
  download,
  request,
} from "./client";
export type { RequestOptions, SessionPort, Tokens } from "./client";
export * as authApi from "./auth";
export * as assetApi from "./assets";
export * as courseApi from "./courses";
export * as questionApi from "./questions";
export * as paperApi from "./papers";
export * as orgApi from "./org";
export * as taskApi from "./tasks";
export * as reportApi from "./reports";
export * as notifyApi from "./notify";
export * as sysApi from "./sys";
export { DIFFICULTIES, QUESTION_TYPES } from "./questions";
