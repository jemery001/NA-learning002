package com.narwal.learn.content.api;

import java.util.List;

/**
 * 内容查询能力（跨模块唯一入口）。
 * 任务快照只需要版本 ID；学习大纲按快照版本读取，保证已开始学员不受后续编辑影响。
 */
public interface ContentQueryService {

    Long latestPublishedVersionId(Long courseId);

    CourseOutline outline(Long courseVersionId);

    record OutlineItem(Long itemId, String title, int durationSec, boolean required, Long assetId, String itemType) {
    }

    record CourseOutline(Long courseVersionId, Long courseId, String title, int itemCount, int totalMinutes,
                         List<OutlineItem> items) {
    }
}
