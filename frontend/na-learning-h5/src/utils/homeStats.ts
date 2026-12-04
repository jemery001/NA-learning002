import type { MyTask } from "@/types/learner";

/** PC 首页统计与筛选（纯函数） */

export interface HomeSummary {
  total: number;
  completed: number;
  studyMinutes: number;
  avgScore: number;
  overdue: number;
  todo: number;
}

export function summarizeTasks(tasks: MyTask[]): HomeSummary {
  const completedTasks = tasks.filter((task) => task.state === "COMPLETED");
  const scores = completedTasks
    .map((task) => task.examScore)
    .filter((score): score is number => typeof score === "number");
  const avgScore =
    scores.length === 0 ? 0 : Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
  return {
    total: tasks.length,
    completed: completedTasks.length,
    studyMinutes: 0,
    avgScore,
    overdue: tasks.filter((task) => task.state === "OVERDUE").length,
    todo: tasks.filter((task) => task.state === "NOT_STARTED" || task.state === "IN_PROGRESS")
      .length,
  };
}

export type HomeTaskTab = "ALL" | "EXAM" | "STUDY";

/** 首页「我的任务」筛选：考试类含 BOTH，学习类也含 BOTH */
export function filterByHomeTab(tasks: MyTask[], tab: HomeTaskTab): MyTask[] {
  if (tab === "EXAM")
    return tasks.filter((task) => task.taskForm === "EXAM" || task.taskForm === "BOTH");
  if (tab === "STUDY")
    return tasks.filter((task) => task.taskForm === "STUDY" || task.taskForm === "BOTH");
  return tasks;
}

export function recentCompleted(tasks: MyTask[], limit = 3): MyTask[] {
  return tasks
    .filter((task) => task.state === "COMPLETED" && task.completedAt)
    .sort((a, b) => String(b.completedAt).localeCompare(String(a.completedAt)))
    .slice(0, limit);
}

/** 课程封面渐变：后端只给 coverSeed，前端保证同一课程颜色稳定 */
export const COVER_GRADIENTS = [
  "linear-gradient(135deg, #7c3aed 0%, #4f46e5 100%)",
  "linear-gradient(135deg, #f59e0b 0%, #fbbf24 100%)",
  "linear-gradient(135deg, #2563eb 0%, #7c3aed 100%)",
  "linear-gradient(135deg, #8b5cf6 0%, #d946ef 100%)",
  "linear-gradient(135deg, #0ea5e9 0%, #6366f1 100%)",
];

export function coverGradient(seed: number): string {
  const index = Math.abs(Math.trunc(seed)) % COVER_GRADIENTS.length;
  return COVER_GRADIENTS[index];
}
