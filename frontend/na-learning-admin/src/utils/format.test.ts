import { describe, expect, it } from "vitest";
import { formatBytes, formatDateTime, formatDuration, formatScore } from "./format";

describe("utils/format", () => {
  it("时长格式化为 mm:ss，非法值显示占位", () => {
    expect(formatDuration(0)).toBe("—");
    expect(formatDuration(65)).toBe("1:05");
    expect(formatDuration(3600)).toBe("60:00");
    expect(formatDuration(null)).toBe("—");
  });

  it("字节按单位换算", () => {
    expect(formatBytes(0)).toBe("—");
    expect(formatBytes(1024)).toBe("1.0 KB");
    expect(formatBytes(5 * 1024 * 1024)).toBe("5.0 MB");
  });

  it("时间格式化为 yyyy-MM-dd HH:mm", () => {
    expect(formatDateTime("2026-12-04T10:05:00")).toBe("2026-12-04 10:05");
    expect(formatDateTime(undefined)).toBe("—");
    expect(formatDateTime("not-a-date")).toBe("not-a-date");
  });

  it("分数去掉多余小数", () => {
    expect(formatScore(100)).toBe("100");
    expect(formatScore("86.5")).toBe("86.50");
    expect(formatScore(null)).toBe("—");
  });
});
