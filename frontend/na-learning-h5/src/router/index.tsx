import type { ReactElement } from "react";
import { Navigate, createBrowserRouter, useLocation } from "react-router";
import AppShell from "@/layouts/AppShell";
import ExamPage from "@/pages/exam";
import HomePage from "@/pages/home";
import LoginPage from "@/pages/login";
import ProfilePage from "@/pages/profile";
import RecordsPage from "@/pages/records";
import TasksPage from "@/pages/tasks";
import TaskDetailPage from "@/pages/tasks/detail";
import { authStore } from "@/stores/auth";

function RequireAuth({ children }: { children: ReactElement }) {
  const location = useLocation();
  if (!authStore.isAuthenticated()) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  return children;
}

export const router = createBrowserRouter([
  { path: "/login", element: <LoginPage /> },
  {
    path: "/",
    element: (
      <RequireAuth>
        <AppShell />
      </RequireAuth>
    ),
    children: [
      { index: true, element: <HomePage /> },
      { path: "tasks", element: <TasksPage /> },
      { path: "records", element: <RecordsPage /> },
      { path: "profile", element: <ProfilePage /> },
    ],
  },
  {
    path: "/tasks/:assignmentId",
    element: (
      <RequireAuth>
        <TaskDetailPage />
      </RequireAuth>
    ),
  },
  {
    path: "/exam/:assignmentId",
    element: (
      <RequireAuth>
        <ExamPage />
      </RequireAuth>
    ),
  },
  { path: "*", element: <Navigate to="/" replace /> },
]);
