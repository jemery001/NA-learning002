import type {
  PaperDetail,
  PaperFixedQuestion,
  PaperPayload,
  PaperRandomRule,
  ScorePolicy,
} from "@/types/domain";

/** 试卷编辑器状态与校验（纯函数）：固定题 + 随机规则，总分必须与及格线自洽 */

export interface PaperEditorState {
  title: string;
  passLine: number;
  durationMin: number;
  maxAttempts: number;
  scorePolicy: ScorePolicy;
  allowRetakeAfterPass: boolean;
  shuffleQuestion: boolean;
  shuffleOption: boolean;
  showAnswer: boolean;
  switchLimit: number;
  questions: PaperFixedQuestion[];
  rules: PaperRandomRule[];
}

export function emptyPaperEditor(): PaperEditorState {
  return {
    title: "",
    passLine: 60,
    durationMin: 60,
    maxAttempts: 3,
    scorePolicy: "HIGHEST",
    allowRetakeAfterPass: false,
    shuffleQuestion: true,
    shuffleOption: true,
    showAnswer: false,
    switchLimit: 5,
    questions: [],
    rules: [],
  };
}

/** 总分 = 固定题分值之和 + Σ(抽题数量 × 单题分值) */
export function totalScore(state: PaperEditorState): number {
  const fixed = state.questions.reduce((sum, question) => sum + (question.score || 0), 0);
  const random = state.rules.reduce((sum, rule) => sum + (rule.count || 0) * (rule.score || 0), 0);
  return fixed + random;
}

export function questionCount(state: PaperEditorState): number {
  const fixed = state.questions.length;
  const random = state.rules.reduce((sum, rule) => sum + (rule.count || 0), 0);
  return fixed + random;
}

export function validatePaper(state: PaperEditorState): string[] {
  const errors: string[] = [];
  if (!state.title.trim()) errors.push("试卷标题不能为空");
  if (questionCount(state) === 0) errors.push("至少需要一道固定题或一条抽题规则");
  if (state.passLine <= 0) errors.push("及格线必须大于 0");
  if (state.passLine > totalScore(state)) errors.push("及格线不能高于试卷总分");
  if (state.durationMin <= 0) errors.push("考试时长必须大于 0");
  if (state.maxAttempts < 0) errors.push("考试次数不能为负");
  if (state.switchLimit < 0) errors.push("切屏上限不能为负");
  state.questions.forEach((question, index) => {
    if (!question.questionId) errors.push(`第 ${index + 1} 道固定题未选择题目`);
    if (question.score <= 0) errors.push(`第 ${index + 1} 道固定题分值必须大于 0`);
  });
  state.rules.forEach((rule, index) => {
    if (!rule.questionType) errors.push(`第 ${index + 1} 条抽题规则未选择题型`);
    if (rule.count <= 0) errors.push(`第 ${index + 1} 条抽题规则数量必须大于 0`);
    if (rule.score <= 0) errors.push(`第 ${index + 1} 条抽题规则单题分值必须大于 0`);
  });
  return errors;
}

export function toPaperPayload(state: PaperEditorState): PaperPayload {
  return {
    title: state.title.trim(),
    passLine: state.passLine,
    durationMin: state.durationMin,
    maxAttempts: state.maxAttempts,
    scorePolicy: state.scorePolicy,
    allowRetakeAfterPass: state.allowRetakeAfterPass ? 1 : 0,
    shuffleQuestion: state.shuffleQuestion ? 1 : 0,
    shuffleOption: state.shuffleOption ? 1 : 0,
    showAnswer: state.showAnswer ? 1 : 0,
    switchLimit: state.switchLimit,
    questions: state.questions,
    rules: state.rules,
  };
}

export function fromPaperDetail(detail: PaperDetail): PaperEditorState {
  const version = detail.version;
  return {
    title: detail.paper.title,
    passLine: version?.passLine ?? 60,
    durationMin: version?.durationMin ?? 60,
    maxAttempts: version?.maxAttempts ?? 3,
    scorePolicy: version?.scorePolicy ?? "HIGHEST",
    allowRetakeAfterPass: version?.allowRetakeAfterPass === 1,
    shuffleQuestion: version?.shuffleQuestion === 1,
    shuffleOption: version?.shuffleOption === 1,
    showAnswer: version?.showAnswer === 1,
    switchLimit: version?.switchLimit ?? 5,
    questions: detail.questions.map((question) => ({
      questionId: question.questionId,
      score: question.score,
    })),
    rules: detail.rules.map((rule) => ({
      questionType: rule.questionType,
      difficulty: rule.difficulty ?? null,
      count: rule.questionCount,
      score: rule.score,
    })),
  };
}
