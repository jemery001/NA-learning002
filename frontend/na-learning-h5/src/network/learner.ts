import type {
  AttemptView,
  MyCourse,
  MyCourseDetail,
  EnterResult,
  HeartbeatResult,
  MyTask,
  OutlineResult,
  PlayToken,
  ResultView,
  SubmitResult,
} from "@/types/learner";
import type { PageData } from "@/types/api";
import { request } from "./client";

/** 学员端接口：我的任务 / 课程目录 / 学习 / 考试 / 播放签名 */

export function listMyTasks(
  state: string | undefined,
  pageNum: number,
  pageSize: number,
): Promise<PageData<MyTask>> {
  const query = new URLSearchParams();
  query.set("pageNum", String(pageNum));
  query.set("pageSize", String(pageSize));
  if (state) query.set("state", state);
  return request<PageData<MyTask>>(`/my/tasks?${query.toString()}`);
}

/** 进入任务：首次触达生成快照（幂等） */
export function enterTask(assignmentId: number): Promise<EnterResult> {
  return request<EnterResult>(`/my/tasks/${assignmentId}/enter`, { method: "POST" });
}

export function getOutline(assignmentId: number): Promise<OutlineResult> {
  return request<OutlineResult>(`/my/tasks/${assignmentId}/outline`);
}

export function heartbeat(payload: {
  assignmentId: number;
  itemId: number;
  position: number;
  playedDelta: number;
  event: string;
}): Promise<HeartbeatResult> {
  return request<HeartbeatResult>("/study/heartbeat", { method: "POST", body: payload });
}

export function getPlayToken(assetId: number): Promise<PlayToken> {
  return request<PlayToken>(`/assets/${assetId}/play-token`);
}

export function startExam(assignmentId: number): Promise<AttemptView> {
  return request<AttemptView>("/exam/attempts", { method: "POST", body: { assignmentId } });
}

export function getAttempt(attemptId: number): Promise<AttemptView> {
  return request<AttemptView>(`/exam/attempts/${attemptId}`);
}

export function saveAnswers(
  attemptId: number,
  answers: Array<{ questionId: number; answer: string[] }>,
): Promise<void> {
  return request<void>(`/exam/attempts/${attemptId}/answers`, { method: "POST", body: answers });
}

export function submitExam(attemptId: number, switchCount: number): Promise<SubmitResult> {
  return request<SubmitResult>(`/exam/attempts/${attemptId}/submit`, {
    method: "POST",
    body: { switchCount },
  });
}

export function getExamResult(attemptId: number): Promise<ResultView> {
  return request<ResultView>(`/exam/attempts/${attemptId}/result`);
}

/** 学员端课程目录（仅已发布课程，PC 首页「课程」区） */
export function listMyCourses(): Promise<MyCourse[]> {
  return request<MyCourse[]>("/my/courses");
}

export function getMyCourse(courseId: number): Promise<MyCourseDetail> {
  return request<MyCourseDetail>(`/my/courses/${courseId}`);
}
