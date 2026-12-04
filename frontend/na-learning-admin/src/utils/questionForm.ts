import type {
  Difficulty,
  QuestionDetail,
  QuestionOptionPayload,
  QuestionPayload,
  QuestionType,
} from "@/types/domain";

/** 题目编辑草稿与校验（纯函数）：6 类题型的选项/答案约束集中在这里 */

export interface QuestionDraft {
  type: QuestionType;
  stem: string;
  difficulty: Difficulty;
  knowledgePoint: string;
  score: number;
  analysis: string;
  options: QuestionOptionPayload[];
}

export const OBJECTIVE_TYPES: QuestionType[] = ["SINGLE", "MULTI", "JUDGE", "BLANK"];

export function isObjective(type: QuestionType): boolean {
  return OBJECTIVE_TYPES.includes(type);
}

export function defaultOptions(type: QuestionType): QuestionOptionPayload[] {
  switch (type) {
    case "SINGLE":
      return [
        { key: "A", content: "", correct: true },
        { key: "B", content: "", correct: false },
      ];
    case "MULTI":
      return [
        { key: "A", content: "", correct: true },
        { key: "B", content: "", correct: false },
        { key: "C", content: "", correct: false },
      ];
    case "JUDGE":
      return [
        { key: "T", content: "正确", correct: true },
        { key: "F", content: "错误", correct: false },
      ];
    case "BLANK":
      return [{ key: "A", content: "", correct: true }];
    default:
      return [];
  }
}

export function emptyQuestionDraft(type: QuestionType = "SINGLE"): QuestionDraft {
  return {
    type,
    stem: "",
    difficulty: "MEDIUM",
    knowledgePoint: "",
    score: 5,
    analysis: "",
    options: defaultOptions(type),
  };
}

/** 切题型时重置选项，避免单选残留多选答案 */
export function withType(draft: QuestionDraft, type: QuestionType): QuestionDraft {
  return { ...draft, type, options: defaultOptions(type) };
}

export function addOption(draft: QuestionDraft): QuestionDraft {
  if (draft.type === "JUDGE" || !isObjective(draft.type)) return draft;
  const nextKey = String.fromCharCode(65 + draft.options.length);
  return { ...draft, options: [...draft.options, { key: nextKey, content: "", correct: false }] };
}

export function removeOption(draft: QuestionDraft, key: string): QuestionDraft {
  if (draft.type === "JUDGE" || !isObjective(draft.type)) return draft;
  if (draft.type === "BLANK" && draft.options.length <= 1) return draft;
  const options = draft.options.filter((option) => option.key !== key);
  return {
    ...draft,
    options: options.map((option, index) => ({ ...option, key: String.fromCharCode(65 + index) })),
  };
}

/** 单选/判断只能有一个正确答案；多选可多个 */
export function markCorrect(draft: QuestionDraft, key: string): QuestionDraft {
  const single = draft.type === "SINGLE" || draft.type === "JUDGE";
  return {
    ...draft,
    options: draft.options.map((option) => ({
      ...option,
      correct: option.key === key ? true : single ? false : option.correct,
    })),
  };
}

export function validateQuestionDraft(draft: QuestionDraft): string[] {
  const errors: string[] = [];
  if (!draft.stem.trim()) errors.push("题干不能为空");
  if (draft.score <= 0) errors.push("分值必须大于 0");

  const correctCount = draft.options.filter((option) => option.correct).length;
  if (draft.type === "SINGLE" || draft.type === "JUDGE") {
    if (draft.options.length < 2) errors.push("至少需要 2 个选项");
    if (correctCount !== 1) errors.push("必须且只能有 1 个正确答案");
  }
  if (draft.type === "MULTI") {
    if (draft.options.length < 2) errors.push("至少需要 2 个选项");
    if (correctCount < 1) errors.push("至少需要 1 个正确答案");
  }
  if (draft.type === "BLANK" && correctCount < 1) {
    errors.push("填空题至少需要一个可接受答案");
  }
  if (isObjective(draft.type)) {
    draft.options.forEach((option, index) => {
      if (!option.content.trim()) errors.push(`选项 ${option.key || index + 1} 内容不能为空`);
    });
  }
  return errors;
}

export function toQuestionPayload(draft: QuestionDraft, bankId: number): QuestionPayload {
  return {
    bankId,
    type: draft.type,
    stem: draft.stem.trim(),
    difficulty: draft.difficulty,
    knowledgePoint: draft.knowledgePoint.trim() || undefined,
    score: draft.score,
    analysis: draft.analysis.trim() || undefined,
    options: isObjective(draft.type)
      ? draft.options.map((option) => ({
          key: option.key,
          content: option.content.trim(),
          correct: Boolean(option.correct),
        }))
      : [],
  };
}

export function fromQuestionDetail(detail: QuestionDetail): QuestionDraft {
  const question = detail.question;
  return {
    type: question.type,
    stem: question.stem,
    difficulty: question.difficulty,
    knowledgePoint: question.knowledgePoint ?? "",
    score: question.score,
    analysis: question.analysis ?? "",
    options: detail.options
      .slice()
      .sort((a, b) => a.sortNo - b.sortNo)
      .map((option) => ({
        key: option.optionKey,
        content: option.content,
        correct: option.correct === 1,
      })),
  };
}
