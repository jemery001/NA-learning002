import { describe, expect, it } from "vitest";
import { deadlineHint, FORM_LABELS, matchesTab, progressText, STATE_LABELS } from "./taskState";

describe("utils/taskState", () => {
  it("状态与形态文案齐全", () => {
    expect(STATE_LABELS.NOT_STARTED).toBe("未开始");
    expect(STATE_LABELS.COMPLETED).toBe("已完成");
    expect(FORM_LABELS.BOTH).toBe("学习 + 考试");
  });

  it("待完成 tab 覆盖未开始与学习中", () => {
    expect(matchesTab("NOT_STARTED", "TODO")).toBe(true);
    expect(matchesTab("IN_PROGRESS", "TODO")).toBe(true);
    expect(matchesTab("COMPLETED", "TODO")).toBe(false);
    expect(matchesTab("OVERDUE", "TODO")).toBe(false);
    expect(matchesTab("COMPLETED", "ALL")).toBe(true);
    expect(matchesTab("COMPLETED", "COMPLETED")).toBe(true);
  });

  it("进度取整并夹在 0–100", () => {
    expect(progressText(0)).toBe("0%");
    expect(progressText(33.6)).toBe("34%");
    expect(progressText(180)).toBe("100%");
    expect(progressText(null)).toBe("0%");
  });

  it("截止提示：逾期/小时/天", () => {
    const now = new Date("2026-12-04T10:00:00");
    expect(deadlineHint("2026-12-03T10:00:00", now)).toBe("已截止");
    expect(deadlineHint("2026-12-04T15:00:00", now)).toBe("剩 5 小时");
    expect(deadlineHint("2026-12-10T10:00:00", now)).toBe("剩 6 天");
  });
});
