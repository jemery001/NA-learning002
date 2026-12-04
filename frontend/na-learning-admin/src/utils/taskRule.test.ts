import { describe, expect, it } from "vitest";
import {
  completionRuleText,
  emptyTaskDraft,
  formRequires,
  normalizeDateTime,
  summarizeTargets,
  toTaskPayload,
  validateTaskDraft,
} from "./taskRule";

function baseDraft() {
  return {
    ...emptyTaskDraft(),
    name: "2026 信息安全培训",
    deadlineAt: "2026-12-31T23:59",
    courseId: 1,
    paperId: 2,
    targets: [{ type: "USER" as const, id: 3 }],
  };
}

describe("utils/taskRule", () => {
  it("任务形态决定必需内容", () => {
    expect(formRequires("STUDY")).toEqual({ course: true, exam: false });
    expect(formRequires("EXAM")).toEqual({ course: false, exam: true });
    expect(formRequires("BOTH")).toEqual({ course: true, exam: true });
  });

  it("仅考试形态不要求课程；缺试卷时报错", () => {
    const draft = { ...baseDraft(), taskForm: "EXAM" as const, paperId: null };
    expect(validateTaskDraft(draft)).toContain("该任务形态必须选择试卷");
    const ok = { ...draft, paperId: 2 };
    expect(validateTaskDraft(ok)).toEqual([]);
  });

  it("缺课程、缺对象、时间倒置均报错", () => {
    const draft = {
      ...baseDraft(),
      taskForm: "BOTH" as const,
      courseId: null,
      targets: [],
      startAt: "2027-01-01T10:00",
    };
    const errors = validateTaskDraft(draft);
    expect(errors).toContain("该任务形态必须选择课程");
    expect(errors).toContain("至少选择一个下发对象");
    expect(errors).toContain("生效时间必须早于截止时间");
  });

  it("重复下发对象报错", () => {
    const draft = {
      ...baseDraft(),
      targets: [
        { type: "USER" as const, id: 3 },
        { type: "USER" as const, id: 3 },
      ],
    };
    expect(validateTaskDraft(draft)).toContain("下发对象存在重复");
  });

  it("时间归一化补秒，非法格式返回 null", () => {
    expect(normalizeDateTime("2026-12-31T23:59")).toBe("2026-12-31T23:59:00");
    expect(normalizeDateTime("2026-12-31T23:59:59")).toBe("2026-12-31T23:59:59");
    expect(normalizeDateTime("2026/12/31")).toBeNull();
    expect(normalizeDateTime("")).toBeNull();
  });

  it("payload 按形态裁剪无关字段，布尔转 0/1", () => {
    const examOnly = toTaskPayload({ ...baseDraft(), taskForm: "EXAM", allowOverdue: true });
    expect(examOnly.courseId).toBeNull();
    expect(examOnly.paperId).toBe(2);
    expect(examOnly.allowOverdue).toBe(1);
    expect(examOnly.deadlineAt).toBe("2026-12-31T23:59:00");

    const studyOnly = toTaskPayload({ ...baseDraft(), taskForm: "STUDY" });
    expect(studyOnly.paperId).toBeNull();
  });

  it("下发对象统计与完成规则文案", () => {
    const summary = summarizeTargets([
      { type: "USER", id: 1 },
      { type: "DEPT", id: 2 },
      { type: "DEPT", id: 3 },
    ]);
    expect(summary).toEqual({ USER: 1, DEPT: 2, TAG: 0 });

    expect(completionRuleText({ ...baseDraft(), taskForm: "STUDY", courseCompletionPct: 80 })).toBe(
      "课程完成率 ≥ 80% 即完成",
    );
    expect(completionRuleText({ ...baseDraft(), taskForm: "EXAM" })).toBe("考试达到及格线即完成");
    expect(completionRuleText({ ...baseDraft(), taskForm: "BOTH", mode: "OR" })).toBe(
      "课程完成率 ≥ 100% 或 考试及格",
    );
  });
});
