import type { QuestionType, QuestionView } from "@/types/learner";

/** 答题状态工具（纯函数）：单选互斥、多选增删、判断、填空/简答文本 */

export type AnswerMap = Record<number, string[]>;

export function toggleOption(
  current: string[] | undefined,
  key: string,
  type: QuestionType,
): string[] {
  const selected = current ?? [];
  if (type === "MULTI") {
    return selected.includes(key)
      ? selected.filter((item) => item !== key)
      : [...selected, key].sort();
  }
  // 单选/判断：点同一项取消，否则替换
  return selected[0] === key ? [] : [key];
}

export function setTextAnswer(_current: string[] | undefined, text: string): string[] {
  const trimmed = text.trim();
  return trimmed ? [trimmed] : [];
}

export function isAnswered(answer: string[] | undefined): boolean {
  return Boolean(answer?.some((item) => item.trim().length > 0));
}

export function answeredCount(questions: QuestionView[], answers: AnswerMap): number {
  return questions.filter((question) => isAnswered(answers[question.questionId])).length;
}

/** 交卷 payload：只提交已作答题目，空答案不提交（后端按未作答判 0 分） */
export function toSubmitPayload(
  answers: AnswerMap,
): Array<{ questionId: number; answer: string[] }> {
  return Object.entries(answers)
    .map(([questionId, answer]) => ({ questionId: Number(questionId), answer }))
    .filter((item) => isAnswered(item.answer));
}

/** 剩余时间格式化为 mm:ss，负数归零 */
export function formatRemaining(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(safe / 60);
  const rest = safe % 60;
  return `${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
}

/** 答题卡状态：未答 / 已答 / 当前 */
export function questionCardStatus(
  questionId: number,
  answers: AnswerMap,
  currentId?: number,
): "current" | "answered" | "empty" {
  if (currentId === questionId) return "current";
  return isAnswered(answers[questionId]) ? "answered" : "empty";
}
