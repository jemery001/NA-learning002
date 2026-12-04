package com.narwal.learn.common.port;

import java.time.LocalDateTime;
import java.util.List;

/**
 * 学习项目发布到学员的端口。
 * 发布对象（组织/个人）最终落成任务实例，但任务模块依赖内容模块，直接调用会成环，
 * 因此在 common 定义端口，由 task 模块实现。
 */
public interface CoursePublishPort {

    /** @return 实际覆盖人数 */
    int publishToLearners(Long courseId, String projectName, LocalDateTime deadlineAt, List<Target> targets);

    /** 变更已发布范围：更新任务对象并同步实例（新增补发、移除标记 REMOVED） */
    ScopeChange updateScope(Long courseId, Long taskId, String projectName, LocalDateTime deadlineAt,
                            List<Target> targets);

    record ScopeChange(int added, int removed, int total) {
    }

    record Target(String type, Long id) {
    }
}
