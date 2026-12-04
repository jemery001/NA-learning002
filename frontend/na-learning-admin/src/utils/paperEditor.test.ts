import { describe, expect, it } from "vitest";
import {
  emptyPaperEditor,
  fromPaperDetail,
  questionCount,
  toPaperPayload,
  totalScore,
  validatePaper,
} from "./paperEditor";
import type { PaperDetail } from "@/types/domain";

describe("utils/paperEditor", () => {
  it("总分 = 固定题 + 抽题数量 × 单题分值", () => {
    const state = {
      ...emptyPaperEditor(),
      questions: [
        { questionId: 1, score: 20 },
        { questionId: 2, score: 30 },
      ],
      rules: [
        { questionType: "SINGLE" as const, difficulty: "EASY" as const, count: 5, score: 10 },
      ],
    };
    expect(totalScore(state)).toBe(100);
    expect(questionCount(state)).toBe(7);
  });

  it("空试卷校验不通过", () => {
    const errors = validatePaper(emptyPaperEditor());
    expect(errors).toContain("试卷标题不能为空");
    expect(errors).toContain("至少需要一道固定题或一条抽题规则");
  });

  it("及格线高于总分时报错", () => {
    const state = {
      ...emptyPaperEditor(),
      title: "信息安全考试",
      questions: [{ questionId: 1, score: 40 }],
      passLine: 60,
    };
    expect(validatePaper(state)).toContain("及格线不能高于试卷总分");
  });

  it("合法配置校验通过，布尔值转 0/1", () => {
    const state = {
      ...emptyPaperEditor(),
      title: "信息安全考试",
      passLine: 60,
      questions: [{ questionId: 1, score: 40 }],
      rules: [{ questionType: "SINGLE" as const, difficulty: null, count: 2, score: 10 }],
      allowRetakeAfterPass: true,
      showAnswer: false,
    };
    expect(validatePaper(state)).toEqual([]);
    const payload = toPaperPayload(state);
    expect(payload.allowRetakeAfterPass).toBe(1);
    expect(payload.showAnswer).toBe(0);
    expect(payload.rules[0]).toMatchObject({ count: 2, score: 10 });
  });

  it("从后端详情还原编辑器状态", () => {
    const detail: PaperDetail = {
      paper: { id: 1, title: "信息安全考试", status: "PUBLISHED", latestVersionId: 2 },
      version: {
        id: 2,
        paperId: 1,
        versionNo: 1,
        status: "PUBLISHED",
        totalScore: 100,
        passLine: 60,
        durationMin: 30,
        maxAttempts: 3,
        scorePolicy: "LAST",
        allowRetakeAfterPass: 1,
        shuffleQuestion: 0,
        shuffleOption: 1,
        showAnswer: 1,
        switchLimit: 5,
      },
      questions: [{ id: 1, paperVersionId: 2, questionId: 9001, score: 40, sortNo: 0 }],
      rules: [
        {
          id: 1,
          paperVersionId: 2,
          questionType: "MULTI",
          difficulty: "HARD",
          questionCount: 3,
          score: 20,
          sortNo: 0,
        },
      ],
    };
    const state = fromPaperDetail(detail);
    expect(state.scorePolicy).toBe("LAST");
    expect(state.allowRetakeAfterPass).toBe(true);
    expect(state.questions).toEqual([{ questionId: 9001, score: 40 }]);
    expect(state.rules[0]).toMatchObject({ questionType: "MULTI", count: 3, score: 20 });
  });
});
