import { describe, expect, it } from "vitest";
import {
  addOption,
  defaultOptions,
  emptyQuestionDraft,
  fromQuestionDetail,
  markCorrect,
  removeOption,
  toQuestionPayload,
  validateQuestionDraft,
  withType,
} from "./questionForm";
import type { QuestionDetail } from "@/types/domain";

describe("utils/questionForm", () => {
  it("各题型默认选项：判断 T/F，填空单答案，简答无选项", () => {
    expect(defaultOptions("JUDGE").map((option) => option.key)).toEqual(["T", "F"]);
    expect(defaultOptions("BLANK")).toHaveLength(1);
    expect(defaultOptions("ESSAY")).toEqual([]);
  });

  it("切题型重置选项，避免单选残留多选答案", () => {
    let draft = emptyQuestionDraft("MULTI");
    draft = markCorrect(draft, "B");
    expect(draft.options.filter((option) => option.correct)).toHaveLength(2);
    draft = withType(draft, "SINGLE");
    expect(draft.options.filter((option) => option.correct)).toHaveLength(1);
  });

  it("单选题标记正确答案时互斥", () => {
    let draft = emptyQuestionDraft("SINGLE");
    draft = markCorrect(draft, "B");
    expect(draft.options.find((option) => option.key === "A")?.correct).toBe(false);
    expect(draft.options.find((option) => option.key === "B")?.correct).toBe(true);
  });

  it("新增/删除选项后 key 重新编号", () => {
    let draft = emptyQuestionDraft("SINGLE");
    draft = addOption(draft);
    expect(draft.options.map((option) => option.key)).toEqual(["A", "B", "C"]);
    draft = removeOption(draft, "A");
    expect(draft.options.map((option) => option.key)).toEqual(["A", "B"]);
  });

  it("单选题两个正确答案 → 校验失败", () => {
    let draft = emptyQuestionDraft("SINGLE");
    draft = {
      ...draft,
      stem: "题干",
      options: draft.options.map((option) => ({ ...option, correct: true })),
    };
    expect(validateQuestionDraft(draft)).toContain("必须且只能有 1 个正确答案");
  });

  it("填空题没有答案 → 校验失败；有答案则通过", () => {
    let draft = emptyQuestionDraft("BLANK");
    draft = { ...draft, stem: "验证码有效期为 ___ 分钟" };
    draft = { ...draft, options: [{ key: "A", content: "", correct: false }] };
    expect(validateQuestionDraft(draft)).toContain("填空题至少需要一个可接受答案");

    draft = { ...draft, options: [{ key: "A", content: "5", correct: true }] };
    expect(validateQuestionDraft(draft)).toEqual([]);
  });

  it("简答题不需要选项，payload 的 options 为空数组", () => {
    const draft = { ...emptyQuestionDraft("ESSAY"), stem: "请说明密码管理规范", score: 10 };
    expect(validateQuestionDraft(draft)).toEqual([]);
    const payload = toQuestionPayload(draft, 1);
    expect(payload.options).toEqual([]);
    expect(payload.type).toBe("ESSAY");
  });

  it("从后端详情还原并保持选项顺序", () => {
    const detail: QuestionDetail = {
      question: {
        id: 1,
        bankId: 1,
        type: "MULTI",
        stem: "以下属于敏感信息的有",
        difficulty: "EASY",
        knowledgePoint: "账号安全",
        score: 10,
        analysis: "手机号与身份证号均属敏感信息",
        status: "ACTIVE",
      },
      options: [
        { id: 2, questionId: 1, optionKey: "B", content: "身份证号", correct: 1, sortNo: 1 },
        { id: 1, questionId: 1, optionKey: "A", content: "手机号", correct: 1, sortNo: 0 },
      ],
    };
    const draft = fromQuestionDetail(detail);
    expect(draft.options.map((option) => option.key)).toEqual(["A", "B"]);
    expect(draft.options.every((option) => option.correct)).toBe(true);
  });
});
