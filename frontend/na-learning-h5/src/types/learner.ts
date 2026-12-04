/** 学员端类型：与后端 /my/*、/study/*、/exam/*、/assets/* 一一对应 */

export type AssignmentState = "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED" | "OVERDUE" | "REMOVED";
export type TaskForm = "STUDY" | "EXAM" | "BOTH";
export type QuestionType = "SINGLE" | "MULTI" | "JUDGE" | "BLANK" | "ESSAY" | "MATERIAL";

export interface MyTask {
  assignmentId: number;
  taskId: number;
  taskName: string;
  taskForm: TaskForm;
  state: AssignmentState;
  progressPct: number;
  deadlineAt: string;
  completedAt?: string | null;
  examScore?: number | null;
  examPassed: boolean;
}

export interface EnterResult {
  assignmentId: number;
  state: AssignmentState;
  courseVersionId?: number | null;
  paperVersionId?: number | null;
  courseTitle: string;
  itemCount: number;
  examRequired: boolean;
  progressPct: number;
  deadlineAt: string;
}

export interface OutlineItemView {
  itemId: number;
  title: string;
  durationSec: number;
  required: boolean;
  assetId?: number | null;
  itemType: string;
  positionSec: number;
  playedSec: number;
  completed: boolean;
}

export interface PaperInfo {
  paperVersionId: number;
  title: string;
  passLine: number;
  durationMin: number;
  maxAttempts: number;
}

export interface OutlineResult {
  assignmentId: number;
  state: AssignmentState;
  progressPct: number;
  deadlineAt: string;
  items: OutlineItemView[];
  paper?: PaperInfo | null;
  attemptCount: number;
  examPassed: boolean;
}

export interface HeartbeatResult {
  assignmentId: number;
  itemId: number;
  positionSec: number;
  playedSec: number;
  completed: boolean;
  assignmentState: AssignmentState;
  progressPct: number;
  seekDetected: boolean;
}

export interface OptionView {
  key: string;
  content: string;
}

export interface QuestionView {
  questionId: number;
  type: QuestionType;
  score: number;
  stem: string;
  options: OptionView[];
}

export interface AttemptView {
  attemptId: number;
  assignmentId: number;
  attemptNo: number;
  status: string;
  durationMin: number;
  remainingSeconds: number;
  passLine: number;
  switchLimit: number;
  switchCount: number;
  questions: QuestionView[];
  answers: Record<string, string[]>;
}

export interface SubmitResult {
  attemptId: number;
  status: string;
}

export interface QuestionResult {
  questionId: number;
  type: QuestionType;
  fullScore: number;
  score?: number | null;
  correct?: number | null;
  answer: string[];
}

export interface ResultView {
  attemptId: number;
  status: string;
  score?: number | null;
  passed?: number | null;
  passLine: number;
  attemptNo: number;
  showAnswer: boolean;
  detail: QuestionResult[];
}

export interface PlayToken {
  assetId: number;
  type: string;
  url: string;
  expiresAt: number;
  durationSec: number;
}

export interface MyCourse {
  id: number;
  title: string;
  category?: string | null;
  versionId: number;
  itemCount: number;
  totalMinutes: number;
  coverSeed: number;
}

export interface MyCourseItem {
  itemId: number;
  title: string;
  itemType: string;
  durationSec: number;
  required: boolean;
}

export interface MyCourseDetail {
  id: number;
  title: string;
  category?: string | null;
  versionId: number;
  itemCount: number;
  totalMinutes: number;
  items: MyCourseItem[];
}
