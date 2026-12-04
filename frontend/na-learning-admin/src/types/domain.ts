/** 内容域（资源/课程/题库/试卷）前端类型：字段与后端实体、DTO 一一对应 */

export interface PageQuery {
  pageNum?: number;
  pageSize?: number;
  keyword?: string;
}

export interface PageData<T> {
  list: T[];
  total: number;
  pageNum: number;
  pageSize: number;
}

// ---------------------------------------------------------------- 资源

export type AssetType = "VIDEO" | "DOC" | "IMAGE_TEXT" | "AUDIO";
export type AssetStatus = "UPLOADED" | "TRANSCODING" | "READY" | "FAILED";

export interface Asset {
  id: number;
  title: string;
  type: AssetType;
  category?: string | null;
  tags?: string | null;
  coverUrl?: string | null;
  durationSec: number;
  sizeBytes: number;
  status: AssetStatus;
  objectKey?: string | null;
  createdAt?: string;
}

export interface UploadInit {
  uploadId: string;
  objectKey: string;
  uploadUrl: string;
  type: AssetType;
}

export interface PlayToken {
  assetId: number;
  type: AssetType;
  url: string;
  expiresAt: number;
  durationSec: number;
}

export interface UploadCompletePayload {
  uploadId: string;
  title: string;
  type: AssetType;
  durationSec: number;
  sizeBytes: number;
  coverUrl?: string;
}

// ---------------------------------------------------------------- 课程

export type CourseStatus = "DRAFT" | "PUBLISHED" | "OFFLINE";
export type VersionStatus = "DRAFT" | "PUBLISHED" | "ARCHIVED";

export type DisplayStyle = "LIST" | "CASE" | "SPACE" | "DESERT";

export interface Course {
  id: number;
  title: string;
  category?: string | null;
  status: CourseStatus;
  passMode?: number;
  stageUnlock?: number;
  displayStyle?: DisplayStyle;
  resourceCategory?: string | null;
  latestVersionId?: number | null;
  createdAt?: string;
}

export interface CourseVersion {
  id: number;
  courseId: number;
  versionNo: number;
  status: VersionStatus;
  totalMinutes: number;
  itemCount: number;
  publishedAt?: string | null;
  createdAt?: string;
}

export interface CourseItemPayload {
  title: string;
  assetId?: number | null;
  contentHtml?: string;
  required: boolean;
  durationSec: number;
}

export interface CourseChapterPayload {
  title: string;
  description?: string;
  items: CourseItemPayload[];
  children?: CourseChapterPayload[];
}

export interface CoursePayload {
  title: string;
  category?: string;
  passMode?: number;
  stageUnlock?: number;
  displayStyle?: DisplayStyle;
  resourceCategory?: string;
  chapters: CourseChapterPayload[];
}

export interface CourseChapterItem {
  id: number;
  title: string;
  assetId?: number | null;
  durationSec?: number | null;
  required?: boolean;
  contentHtml?: string | null;
}

export interface CourseChapterDetail {
  id: number;
  title: string;
  description?: string | null;
  sortNo?: number;
  items: CourseChapterItem[];
}

export interface CourseDetail {
  course: Course;
  latestVersion?: CourseVersion | null;
  chapters?: CourseChapterDetail[];
}

export interface OutlineItem {
  itemId: number;
  title: string;
  durationSec: number;
  required: boolean;
  assetId?: number | null;
  itemType: string;
}

export interface CourseOutline {
  courseVersionId: number;
  courseId: number;
  title: string;
  itemCount: number;
  totalMinutes: number;
  items: OutlineItem[];
}

// ---------------------------------------------------------------- 题库

export type QuestionType = "SINGLE" | "MULTI" | "JUDGE" | "BLANK" | "ESSAY" | "MATERIAL";
export type Difficulty = "EASY" | "MEDIUM" | "HARD";

export interface QuestionOptionPayload {
  key: string;
  content: string;
  correct?: boolean;
}

export interface Question {
  id: number;
  bankId: number;
  type: QuestionType;
  stem: string;
  difficulty: Difficulty;
  knowledgePoint?: string | null;
  score: number;
  analysis?: string | null;
  status: string;
  createdAt?: string;
}

export interface QuestionOption {
  id: number;
  questionId: number;
  optionKey: string;
  content: string;
  correct: number;
  sortNo: number;
}

export interface QuestionDetail {
  question: Question;
  options: QuestionOption[];
}

export interface QuestionPayload {
  bankId: number;
  type: QuestionType;
  stem: string;
  difficulty: Difficulty;
  knowledgePoint?: string;
  score: number;
  analysis?: string;
  options: QuestionOptionPayload[];
}

// ---------------------------------------------------------------- 试卷

export type ScorePolicy = "HIGHEST" | "LAST";

export interface Paper {
  id: number;
  title: string;
  status: "DRAFT" | "PUBLISHED";
  latestVersionId?: number | null;
  createdAt?: string;
}

export interface PaperVersion {
  id: number;
  paperId: number;
  versionNo: number;
  status: VersionStatus;
  totalScore: number;
  passLine: number;
  durationMin: number;
  maxAttempts: number;
  scorePolicy: ScorePolicy;
  allowRetakeAfterPass: number;
  shuffleQuestion: number;
  shuffleOption: number;
  showAnswer: number;
  switchLimit: number;
  publishedAt?: string | null;
}

export interface PaperFixedQuestion {
  questionId: number;
  score: number;
}

export interface PaperRandomRule {
  questionType: QuestionType;
  difficulty?: Difficulty | null;
  count: number;
  score: number;
}

export interface PaperPayload {
  title: string;
  passLine: number;
  durationMin: number;
  maxAttempts: number;
  scorePolicy: ScorePolicy;
  allowRetakeAfterPass: number;
  shuffleQuestion: number;
  shuffleOption: number;
  showAnswer: number;
  switchLimit: number;
  questions: PaperFixedQuestion[];
  rules: PaperRandomRule[];
}

export interface PaperDetail {
  paper: Paper;
  version?: PaperVersion | null;
  questions: Array<{
    id: number;
    paperVersionId: number;
    questionId: number;
    score: number;
    sortNo: number;
  }>;
  rules: Array<{
    id: number;
    paperVersionId: number;
    questionType: QuestionType;
    difficulty?: Difficulty | null;
    questionCount: number;
    score: number;
    sortNo: number;
  }>;
}

export interface PaperPreviewQuestion {
  questionId: number;
  type: QuestionType;
  score: number;
  stem: string;
  options: Array<{ key: string; content: string }>;
  correctAnswers: string[];
}

// ---------------------------------------------------------------- 组织与账号

export type AccountType = "INTERNAL" | "EXTERNAL";

export interface OrgDept {
  id: number;
  parentId?: number | null;
  path: string;
  name: string;
  source: string;
  sortNo?: number;
}

export interface Account {
  id: number;
  userNo: string;
  name: string;
  type: AccountType;
  status: "ACTIVE" | "DISABLED";
  deptId?: number | null;
  mobileMasked?: string | null;
  createdAt?: string;
}

export interface UserTag {
  id: number;
  name: string;
  category?: string | null;
  memberCount: number;
}

export interface AccountImportRow {
  userNo?: string;
  name: string;
  mobile: string;
  deptName?: string;
  type?: AccountType;
}

export interface AccountImportResult {
  successCount: number;
  failCount: number;
  errors: string[];
}

// ---------------------------------------------------------------- 学习任务

export type TaskForm = "STUDY" | "EXAM" | "BOTH";
export type TaskStatus = "DRAFT" | "PUBLISHED" | "CLOSED";
export type AssignmentState = "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED" | "OVERDUE" | "REMOVED";
export type TargetType = "USER" | "DEPT" | "TAG";

export interface Task {
  id: number;
  name: string;
  bizLine?: string | null;
  taskForm: TaskForm;
  courseId?: number | null;
  paperId?: number | null;
  ruleJson?: string;
  startAt?: string | null;
  deadlineAt: string;
  allowOverdue: number;
  status: TaskStatus;
  totalCount: number;
  createdAt?: string;
}

export interface TaskTarget {
  id: number;
  taskId: number;
  targetType: TargetType;
  targetId: number;
}

export interface TaskDetail {
  task: Task;
  targets: TaskTarget[];
}

export interface TaskAssignment {
  id: number;
  taskId: number;
  accountId: number;
  state: AssignmentState;
  progressPct: number;
  studySec: number;
  examBestScore?: number | null;
  examPassed: number;
  examAttemptCount: number;
  startedAt?: string | null;
  completedAt?: string | null;
  deadlineAt: string;
}

export interface AssignmentView {
  assignment: TaskAssignment;
  accountName?: string | null;
  mobileMasked?: string | null;
}

export interface TaskStat {
  total: number;
  started: number;
  completed: number;
  notStarted: number;
  overdue: number;
  completionRate: number;
  avgScore: number;
  avgStudyMinutes: number;
}

export interface TaskPayload {
  name: string;
  bizLine?: string;
  taskForm: TaskForm;
  courseId?: number | null;
  paperId?: number | null;
  courseCompletionPct: number;
  mode: "AND" | "OR";
  startAt?: string | null;
  deadlineAt: string;
  allowOverdue: number;
  targets: Array<{ type: TargetType; id: number }>;
}

export interface PublishResult {
  taskId: number;
  inserted: number;
  totalCount: number;
  status: string;
}

// ---------------------------------------------------------------- 报表

export interface UserReportItem {
  assignmentId: number;
  taskId: number;
  taskName: string;
  state: AssignmentState;
  progressPct: number;
  studySec: number;
  examScore?: number | null;
  examPassed: boolean;
  attemptCount: number;
}

export interface UserReport {
  accountId: number;
  name: string;
  type: AccountType;
  taskCount: number;
  completedCount: number;
  studyMinutes: number;
  items: UserReportItem[];
}

export interface DeptReport {
  deptId: number;
  total: number;
  completed: number;
  completionRate: number;
}

// ---------------------------------------------------------------- 通知 / 系统

export interface NotifyRecord {
  id: number;
  templateCode: string;
  channel: string;
  accountId?: number | null;
  phoneMasked?: string | null;
  title?: string | null;
  content?: string | null;
  status: string;
  errorMsg?: string | null;
  bizKey?: string | null;
  createdAt?: string;
}

export interface SysDict {
  id: number;
  dictType: string;
  dictKey: string;
  dictValue: string;
  sortNo: number;
  enabled: number;
}

export interface AuditLog {
  id: number;
  accountId?: number | null;
  action: string;
  resource?: string | null;
  detail?: string | null;
  result: string;
  clientIp?: string | null;
  traceId?: string | null;
  createdAt?: string;
}

export interface ErrorLog {
  id: number;
  traceId: string;
  occurredAt: string;
  level: string;
  source: string;
  module: string;
  errorType: string;
  message: string;
  requestUri?: string | null;
  handled: number;
}

export interface ErrorFingerprint {
  fingerprint: string;
  errorType: string;
  sampleMessage: string;
  total: number;
  lastAt: string;
  handled: number;
}

// ---------------------------------------------------------------- AI 出题

export interface GeneratedOption {
  key: string;
  content: string;
  correct: boolean;
}

export interface GeneratedQuestion {
  id: number;
  type: QuestionType;
  stem: string;
  difficulty: Difficulty;
  score: number;
  knowledgePoint?: string | null;
  analysis?: string | null;
  targetScope?: string | null;
  options: GeneratedOption[];
}

export interface GeneratePayload {
  bankId?: number;
  courseId?: number | null;
  assetIds?: number[];
  difficulty?: Difficulty;
  singleCount?: number;
  multiCount?: number;
  judgeCount?: number;
  deptIds?: number[];
  tagIds?: number[];
  accountIds?: number[];
}

// ---------------------------------------------------------------- 发布对象

export type PublishTargetType = "DEPT" | "USER";

export interface PublishTarget {
  type: PublishTargetType;
  id: number;
}

export interface PublishRequest {
  name?: string;
  deadlineAt?: string;
  targets: PublishTarget[];
  /** 传 taskId 表示变更已发布范围（更新原任务），不传则新建任务 */
  taskId?: number;
}

export interface PublishResult {
  version: CourseVersion;
  assignedCount: number;
  addedCount?: number;
  removedCount?: number;
}

export interface PublishScope {
  taskId: number;
  name: string;
  deadlineAt?: string | null;
  deptIds: number[];
  userIds: number[];
}

export interface AccountOption {
  id: number;
  name: string;
  deptId?: number | null;
  mobileMasked?: string | null;
}
