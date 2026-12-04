import type {
  CourseChapterPayload,
  CourseDetail,
  CourseItemPayload,
  CoursePayload,
  DisplayStyle,
} from "@/types/domain";

/**
 * 学习项目编辑器状态与转换（纯函数）。
 * 项目 = 阶段（后端 course_chapter）+ 阶段内容（course_item，素材类型）。
 * 闯关模式 / 阶段解锁 / 展示样式 / 资源分类 落在 course 表上。
 */

export interface EditorItem {
  key: string;
  title: string;
  assetId?: number | null;
  contentHtml?: string;
  required: boolean;
  durationSec: number;
}

export interface EditorChapter {
  key: string;
  title: string;
  description: string;
  items: EditorItem[];
}

export interface CourseEditorState {
  title: string;
  category: string;
  resourceCategory: string;
  passMode: boolean;
  stageUnlock: boolean;
  displayStyle: DisplayStyle;
  chapters: EditorChapter[];
}

let seq = 0;
export function nextKey(prefix = "k"): string {
  seq += 1;
  return `${prefix}-${Date.now()}-${seq}`;
}

export function emptyItem(): EditorItem {
  return {
    key: nextKey("it"),
    title: "",
    assetId: null,
    contentHtml: "",
    required: true,
    durationSec: 0,
  };
}

export function emptyChapter(index = 1): EditorChapter {
  return { key: nextKey("ch"), title: `阶段${index}`, description: "", items: [emptyItem()] };
}

export function emptyCourseEditor(): CourseEditorState {
  return {
    title: "",
    category: "通用培训",
    resourceCategory: "",
    passMode: false,
    stageUnlock: false,
    displayStyle: "LIST",
    chapters: [emptyChapter(1)],
  };
}

export function addChapter(state: CourseEditorState): CourseEditorState {
  return { ...state, chapters: [...state.chapters, emptyChapter(state.chapters.length + 1)] };
}

export function removeChapter(state: CourseEditorState, chapterKey: string): CourseEditorState {
  return { ...state, chapters: state.chapters.filter((chapter) => chapter.key !== chapterKey) };
}

export function updateChapter(
  state: CourseEditorState,
  chapterKey: string,
  patch: Partial<Pick<EditorChapter, "title" | "description">>,
): CourseEditorState {
  return {
    ...state,
    chapters: state.chapters.map((chapter) =>
      chapter.key === chapterKey ? { ...chapter, ...patch } : chapter,
    ),
  };
}

export function addItem(state: CourseEditorState, chapterKey: string): CourseEditorState {
  return {
    ...state,
    chapters: state.chapters.map((chapter) =>
      chapter.key === chapterKey ? { ...chapter, items: [...chapter.items, emptyItem()] } : chapter,
    ),
  };
}

export function updateItem(
  state: CourseEditorState,
  chapterKey: string,
  itemKey: string,
  patch: Partial<EditorItem>,
): CourseEditorState {
  return {
    ...state,
    chapters: state.chapters.map((chapter) =>
      chapter.key !== chapterKey
        ? chapter
        : {
            ...chapter,
            items: chapter.items.map((item) =>
              item.key === itemKey ? { ...item, ...patch } : item,
            ),
          },
    ),
  };
}

export function removeItem(
  state: CourseEditorState,
  chapterKey: string,
  itemKey: string,
): CourseEditorState {
  return {
    ...state,
    chapters: state.chapters.map((chapter) =>
      chapter.key !== chapterKey
        ? chapter
        : { ...chapter, items: chapter.items.filter((item) => item.key !== itemKey) },
    ),
  };
}

/** 阶段内内容排序直接决定学员端学习顺序 */
export function moveItem(
  state: CourseEditorState,
  chapterKey: string,
  itemKey: string,
  direction: -1 | 1,
): CourseEditorState {
  return {
    ...state,
    chapters: state.chapters.map((chapter) => {
      if (chapter.key !== chapterKey) return chapter;
      const index = chapter.items.findIndex((item) => item.key === itemKey);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= chapter.items.length) return chapter;
      const items = [...chapter.items];
      [items[index], items[target]] = [items[target], items[index]];
      return { ...chapter, items };
    }),
  };
}

export interface ProjectStats {
  stages: number;
  items: number;
  required: number;
  optional: number;
  totalSec: number;
}

export function projectStats(state: CourseEditorState): ProjectStats {
  const items = state.chapters.flatMap((chapter) => chapter.items);
  return {
    stages: state.chapters.length,
    items: items.length,
    required: items.filter((item) => item.required).length,
    optional: items.filter((item) => !item.required).length,
    totalSec: items.reduce((sum, item) => sum + (item.durationSec || 0), 0),
  };
}

export function validateCourse(state: CourseEditorState): string[] {
  const errors: string[] = [];
  if (!state.title.trim()) errors.push("项目名称不能为空");
  if (state.chapters.length === 0) errors.push("至少需要一个阶段");
  state.chapters.forEach((chapter, chapterIndex) => {
    if (!chapter.title.trim()) errors.push(`阶段${chapterIndex + 1}名称不能为空`);
    chapter.items.forEach((item, itemIndex) => {
      const position = `阶段${chapterIndex + 1}第 ${itemIndex + 1} 个内容`;
      if (!item.title.trim()) errors.push(`${position}标题不能为空`);
      if (!item.assetId && !item.contentHtml?.trim()) {
        errors.push(`${position}需选择素材或填写图文内容`);
      }
      if (item.durationSec < 0) errors.push(`${position}时长不能为负`);
    });
  });
  return errors;
}

export function toCoursePayload(state: CourseEditorState): CoursePayload {
  const chapters: CourseChapterPayload[] = state.chapters.map((chapter) => ({
    title: chapter.title.trim(),
    description: chapter.description.trim() || undefined,
    items: chapter.items.map<CourseItemPayload>((item) => ({
      title: item.title.trim(),
      assetId: item.assetId ?? null,
      contentHtml: item.contentHtml?.trim() || undefined,
      required: item.required,
      durationSec: item.durationSec,
    })),
  }));
  return {
    title: state.title.trim(),
    category: state.category.trim() || undefined,
    resourceCategory: state.resourceCategory.trim() || undefined,
    passMode: state.passMode ? 1 : 0,
    stageUnlock: state.stageUnlock ? 1 : 0,
    displayStyle: state.displayStyle,
    chapters,
  };
}

/** 编辑已有项目：从后端 detail.chapters 还原（阶段说明、设置项都保留） */
export function fromCourseDetail(detail: CourseDetail): CourseEditorState {
  const course = detail.course;
  const chapters = (detail.chapters ?? []).map<EditorChapter>((chapter) => ({
    key: nextKey("ch"),
    title: chapter.title,
    description: chapter.description ?? "",
    items: chapter.items.map<EditorItem>((item) => ({
      key: nextKey("it"),
      title: item.title,
      assetId: item.assetId ?? null,
      contentHtml: item.contentHtml ?? "",
      required: item.required ?? true,
      durationSec: item.durationSec ?? 0,
    })),
  }));
  return {
    title: course.title,
    category: course.category ?? "通用培训",
    resourceCategory: course.resourceCategory ?? "",
    passMode: course.passMode === 1,
    stageUnlock: course.stageUnlock === 1,
    displayStyle: course.displayStyle ?? "LIST",
    chapters: chapters.length > 0 ? chapters : [emptyChapter(1)],
  };
}

export function totalDurationSec(state: CourseEditorState): number {
  return projectStats(state).totalSec;
}
