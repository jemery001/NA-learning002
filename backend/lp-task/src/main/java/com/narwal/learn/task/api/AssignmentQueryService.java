package com.narwal.learn.task.api;

import java.time.LocalDateTime;

/** 任务实例查询能力（供考试模块使用，避免 task ↔ exam 循环依赖）。 */
public interface AssignmentQueryService {

    ExamContext examContext(Long assignmentId, Long accountId);

    void increaseAttemptCount(Long assignmentId);

    Long accountIdOf(Long assignmentId);

    record ExamContext(Long assignmentId, Long taskId, String taskName, Long paperId, Long paperVersionId,
                       String state, boolean examPassed, int attemptCount, LocalDateTime deadlineAt,
                       boolean allowOverdue) {
    }
}
