import type { ReactElement } from "react";
import { Navigate, createBrowserRouter, useLocation } from "react-router";
import AppLayout from "@/layouts/AppLayout";
import HomePage from "@/pages/home";
import LoginPage from "@/pages/login";
import { authStore } from "@/stores/auth";

/** 业务页按路由懒加载：首屏只加载登录/壳，避免单包体积过大 */
const lazyPage = (loader: () => Promise<{ default: () => ReactElement }>) => async () => ({
  Component: (await loader()).default,
});

/** qiankun 子应用 ID 与路由 basename 必须一致（围栏 5.3）；独立开发时退化为 / */
export const APP_ID = "na-learning-admin";
export const ROUTER_BASENAME =
  import.meta.env.VITE_DEVELOP_MODE === "STANDALONE" ? "/" : `/${APP_ID}`;

/** 路由守卫：未登录跳登录页并记住来源，登录后回跳 */
function RequireAuth({ children }: { children: ReactElement }) {
  const location = useLocation();
  if (!authStore.isAuthenticated()) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  return children;
}

export const router = createBrowserRouter(
  [
    { path: "/login", element: <LoginPage /> },
    {
      path: "/",
      element: (
        <RequireAuth>
          <AppLayout />
        </RequireAuth>
      ),
      children: [
        { index: true, element: <HomePage /> },
        { path: "assets", lazy: lazyPage(() => import("@/pages/assets")) },
        { path: "courses", lazy: lazyPage(() => import("@/pages/courses")) },
        { path: "courses/new", lazy: lazyPage(() => import("@/pages/courses/editor")) },
        { path: "courses/:courseId", lazy: lazyPage(() => import("@/pages/courses/editor")) },
        { path: "papers", lazy: lazyPage(() => import("@/pages/papers")) },
        { path: "org", lazy: lazyPage(() => import("@/pages/org")) },
        { path: "tasks", lazy: lazyPage(() => import("@/pages/tasks")) },
        { path: "tasks/:taskId", lazy: lazyPage(() => import("@/pages/tasks/detail")) },
        { path: "reports", lazy: lazyPage(() => import("@/pages/reports")) },
        { path: "notify", lazy: lazyPage(() => import("@/pages/notify")) },
        { path: "sys", lazy: lazyPage(() => import("@/pages/sys")) },
      ],
    },
    { path: "*", element: <Navigate to="/" replace /> },
  ],
  { basename: ROUTER_BASENAME },
);
