import { describe, expect, it } from "vitest";
import {
  answeredCount,
  formatRemaining,
  isAnswered,
  questionCardStatus,
  setTextAnswer,
  toSubmitPayload,
  toggleOption,
} from "./examAnswers";
import type { QuestionView } from "@/types/learner";

const QUESTIONS: QuestionView[] = [
  { questionId: 1, type: "SINGLE", score: 40, stem: "单选", options: [] },
  { questionId: 2, type: "MULTI", score: 40, stem: "多选", options: [] },
  { questionId: 3, type: "BLANK", score: 20, stem: "填空", options: [] },
];

describe("utils/examAnswers", () => {
  it("单选点选互斥，再点同一项取消", () => {
    expect(toggleOption(undefined, "A", "SINGLE")).toEqual(["A"]);
    expect(toggleOption(["A"], "B", "SINGLE")).toEqual(["B"]);
    expect(toggleOption(["A"], "A", "SINGLE")).toEqual([]);
  });

  it("多选累加并按 key 排序，重复点取消", () => {
    expect(toggleOption(["B"], "A", "MULTI")).toEqual(["A", "B"]);
    expect(toggleOption(["A", "B"], "A", "MULTI")).toEqual(["B"]);
  });

  it("判断题与单选同规则", () => {
    expect(toggleOption(["T"], "F", "JUDGE")).toEqual(["F"]);
  });

  it("文本答案去空白，空串视为未答", () => {
    expect(setTextAnswer(undefined, "  5  ")).toEqual(["5"]);
    expect(setTextAnswer(undefined, "   ")).toEqual([]);
    expect(isAnswered([""])).toBe(false);
    expect(isAnswered(["5"])).toBe(true);
  });

  it("已答数量统计与答题卡状态", () => {
    const answers = { 1: ["A"], 2: ["A", "B"] };
    expect(answeredCount(QUESTIONS, answers)).toBe(2);
    expect(questionCardStatus(1, answers, 1)).toBe("current");
    expect(questionCardStatus(2, answers, 1)).toBe("answered");
    expect(questionCardStatus(3, answers, 1)).toBe("empty");
  });

  it("交卷 payload 过滤空答案", () => {
    const payload = toSubmitPayload({ 1: ["A"], 2: [], 3: ["5"] });
    expect(payload).toEqual([
      { questionId: 1, answer: ["A"] },
      { questionId: 3, answer: ["5"] },
    ]);
  });

  it("剩余时间格式化，负数归零", () => {
    expect(formatRemaining(65)).toBe("01:05");
    expect(formatRemaining(-3)).toBe("00:00");
    expect(formatRemaining(600)).toBe("10:00");
  });
});
