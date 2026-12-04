import { describe, expect, it } from "vitest";
import {
  addChapter,
  addItem,
  emptyCourseEditor,
  fromCourseDetail,
  moveItem,
  projectStats,
  removeChapter,
  removeItem,
  toCoursePayload,
  updateChapter,
  updateItem,
  validateCourse,
} from "./courseEditor";
import type { CourseDetail } from "@/types/domain";

function validState() {
  const state = emptyCourseEditor();
  const chapter = state.chapters[0];
  const item = chapter.items[0];
  const titled = { ...state, title: "信息安全学习项目" };
  const withChapter = updateChapter(titled, chapter.key, {
    title: "阶段1",
    description: "入门阶段",
  });
  return updateItem(withChapter, chapter.key, item.key, {
    title: "视频：账号安全",
    assetId: 101,
    durationSec: 600,
  });
}

describe("utils/courseEditor", () => {
  it("初始状态：1 个阶段 1 个内容，默认设置项", () => {
    const state = emptyCourseEditor();
    expect(state.chapters).toHaveLength(1);
    expect(state.chapters[0].items).toHaveLength(1);
    expect(state.displayStyle).toBe("LIST");
    expect(state.passMode).toBe(false);
  });

  it("阶段增删与说明编辑", () => {
    let state = addChapter(emptyCourseEditor());
    expect(state.chapters).toHaveLength(2);
    const key = state.chapters[1].key;
    state = updateChapter(state, key, { title: "阶段2", description: "进阶" });
    expect(state.chapters[1]).toMatchObject({ title: "阶段2", description: "进阶" });
    state = removeChapter(state, key);
    expect(state.chapters).toHaveLength(1);
  });

  it("内容项增删与上下移动", () => {
    let state = emptyCourseEditor();
    const chapterKey = state.chapters[0].key;
    state = addItem(state, chapterKey);
    const [first, second] = state.chapters[0].items;
    state = updateItem(state, chapterKey, first.key, { title: "A" });
    state = updateItem(state, chapterKey, second.key, { title: "B" });

    state = moveItem(state, chapterKey, second.key, -1);
    expect(state.chapters[0].items.map((item) => item.title)).toEqual(["B", "A"]);

    state = removeItem(state, chapterKey, first.key);
    expect(state.chapters[0].items).toHaveLength(1);
  });

  it("统计：阶段/内容/必修/选修/时长", () => {
    let state = validState();
    const chapterKey = state.chapters[0].key;
    state = addItem(state, chapterKey);
    const second = state.chapters[0].items[1];
    state = updateItem(state, chapterKey, second.key, {
      title: "图文：密码规范",
      contentHtml: "<p>强密码</p>",
      required: false,
      durationSec: 120,
    });
    expect(projectStats(state)).toEqual({
      stages: 1,
      items: 2,
      required: 1,
      optional: 1,
      totalSec: 720,
    });
  });

  it("校验：项目名、阶段名、内容来源", () => {
    const errors = validateCourse(emptyCourseEditor());
    expect(errors).toContain("项目名称不能为空");
    expect(errors.some((error) => error.includes("需选择素材或填写图文内容"))).toBe(true);
    expect(validateCourse(validState())).toEqual([]);
  });

  it("payload 带上设置项与阶段说明", () => {
    const state = {
      ...validState(),
      category: "安全培训",
      resourceCategory: "视频",
      passMode: true,
      stageUnlock: true,
      displayStyle: "CASE" as const,
    };
    const payload = toCoursePayload(state);
    expect(payload).toMatchObject({
      title: "信息安全学习项目",
      category: "安全培训",
      resourceCategory: "视频",
      passMode: 1,
      stageUnlock: 1,
      displayStyle: "CASE",
    });
    expect(payload.chapters[0].description).toBe("入门阶段");
  });

  it("从 detail 还原：阶段说明与设置项不丢", () => {
    const detail: CourseDetail = {
      course: {
        id: 1,
        title: "信息安全学习项目",
        category: "安全培训",
        status: "PUBLISHED",
        passMode: 1,
        stageUnlock: 0,
        displayStyle: "SPACE",
        resourceCategory: "视频",
        latestVersionId: 2,
      },
      chapters: [
        {
          id: 1,
          title: "阶段1",
          description: "入门阶段",
          items: [
            { id: 11, title: "视频：账号安全", assetId: 101, durationSec: 600, required: true },
            {
              id: 12,
              title: "图文：密码规范",
              assetId: null,
              durationSec: 0,
              required: false,
              contentHtml: "<p>x</p>",
            },
          ],
        },
      ],
    };
    const state = fromCourseDetail(detail);
    expect(state).toMatchObject({
      title: "信息安全学习项目",
      displayStyle: "SPACE",
      passMode: true,
      resourceCategory: "视频",
    });
    expect(state.chapters[0]).toMatchObject({ title: "阶段1", description: "入门阶段" });
    expect(state.chapters[0].items).toHaveLength(2);
  });
});
