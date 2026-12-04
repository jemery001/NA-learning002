import type {
  Course,
  PublishRequest,
  PublishResult,
  CourseDetail,
  CourseOutline,
  CoursePayload,
  CourseStatus,
  CourseVersion,
  PageData,
  PageQuery,
} from "@/types/domain";
import { request } from "./client";

/** 课程（对应后端 /api/v1/courses）：发布即冻结，编辑已发布课程自动生成新草稿版本 */

export function listCourses(
  params: PageQuery & { status?: CourseStatus | "" },
): Promise<PageData<Course>> {
  const query = new URLSearchParams();
  query.set("pageNum", String(params.pageNum ?? 1));
  query.set("pageSize", String(params.pageSize ?? 20));
  if (params.status) query.set("status", params.status);
  if (params.keyword) query.set("keyword", params.keyword);
  return request<PageData<Course>>(`/courses?${query.toString()}`);
}

export function getCourse(courseId: number): Promise<CourseDetail> {
  return request<CourseDetail>(`/courses/${courseId}`);
}

export function createCourse(payload: CoursePayload): Promise<Course> {
  return request<Course>("/courses", { method: "POST", body: payload });
}

export function updateCourse(courseId: number, payload: CoursePayload): Promise<CourseVersion> {
  return request<CourseVersion>(`/courses/${courseId}`, { method: "PUT", body: payload });
}

/** 发布：可指定发布对象（组织/个人）；不传 targets 则仅发布不生成学习任务 */
export function publishCourse(courseId: number, payload?: PublishRequest): Promise<PublishResult> {
  return request<PublishResult>(`/courses/${courseId}/publish`, {
    method: "POST",
    body: payload ?? {},
  });
}

export function offlineCourse(courseId: number): Promise<void> {
  return request<void>(`/courses/${courseId}/offline`, { method: "POST" });
}

export function copyCourse(courseId: number): Promise<Course> {
  return request<Course>(`/courses/${courseId}/copy`, { method: "POST" });
}

export function listCourseVersions(courseId: number): Promise<CourseVersion[]> {
  return request<CourseVersion[]>(`/courses/${courseId}/versions`);
}

export function getCourseOutline(versionId: number): Promise<CourseOutline> {
  return request<CourseOutline>(`/courses/versions/${versionId}/outline`);
}
