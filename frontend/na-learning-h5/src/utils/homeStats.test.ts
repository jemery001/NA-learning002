import { describe, expect, it } from "vitest";
import {
  coverGradient,
  COVER_GRADIENTS,
  filterByHomeTab,
  recentCompleted,
  summarizeTasks,
} from "./homeStats";
import type { MyTask } from "@/types/learner";

function task(partial: Partial<MyTask>): MyTask {
  return {
    assignmentId: 1,
    taskId: 1,
    taskName: "任务",
    taskForm: "STUDY",
    state: "NOT_STARTED",
    progressPct: 0,
    deadlineAt: "2026-12-31T23:59:59",
    examPassed: false,
    ...partial,
  };
}

const TASKS: MyTask[] = [
  task({
    assignmentId: 1,
    taskForm: "BOTH",
    state: "COMPLETED",
    examScore: 100,
    completedAt: "2026-12-04T10:00:00",
  }),
  task({
    assignmentId: 2,
    taskForm: "EXAM",
    state: "IN_PROGRESS",
    examScore: 60,
    completedAt: "2026-12-03T10:00:00",
  }),
  task({ assignmentId: 3, taskForm: "STUDY", state: "OVERDUE" }),
  task({ assignmentId: 4, taskForm: "STUDY", state: "NOT_STARTED" }),
];

describe("utils/homeStats", () => {
  it("汇总完成数、均分、逾期与待办", () => {
    const summary = summarizeTasks(TASKS);
    expect(summary.total).toBe(4);
    expect(summary.completed).toBe(1);
    expect(summary.avgScore).toBe(100);
    expect(summary.overdue).toBe(1);
    expect(summary.todo).toBe(2);
  });

  it("无成绩时均分为 0，不出现 NaN", () => {
    const summary = summarizeTasks([task({ state: "NOT_STARTED" })]);
    expect(summary.avgScore).toBe(0);
  });

  it("考试/学习 tab 都包含 BOTH 形态", () => {
    expect(filterByHomeTab(TASKS, "EXAM").map((t) => t.assignmentId)).toEqual([1, 2]);
    expect(filterByHomeTab(TASKS, "STUDY").map((t) => t.assignmentId)).toEqual([1, 3, 4]);
    expect(filterByHomeTab(TASKS, "ALL")).toHaveLength(4);
  });

  it("最近完成按完成时间倒序", () => {
    expect(recentCompleted(TASKS).map((t) => t.assignmentId)).toEqual([1]);
  });

  it("封面渐变对同一 seed 稳定，且落在调色板内", () => {
    expect(coverGradient(7)).toBe(COVER_GRADIENTS[2]);
    expect(coverGradient(7)).toBe(coverGradient(7));
    expect(COVER_GRADIENTS).toContain(coverGradient(-3));
  });
});
