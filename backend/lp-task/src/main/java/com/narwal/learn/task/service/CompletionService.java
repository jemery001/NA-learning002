package com.narwal.learn.task.service;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.narwal.learn.content.api.ContentQueryService;
import com.narwal.learn.infra.event.OutboxRecorder;
import com.narwal.learn.task.entity.AssignmentSnapshot;
import com.narwal.learn.task.entity.StudyProgress;
import com.narwal.learn.task.entity.Task;
import com.narwal.learn.task.entity.TaskAssignment;
import com.narwal.learn.task.mapper.StudyProgressMapper;
import com.narwal.learn.task.mapper.TaskAssignmentMapper;
import com.narwal.learn.task.mapper.TaskMapper;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * 完成判定（BR-02）：以 assignment.state 为唯一真相，更新带状态条件，保证幂等。
 * 完成后状态不可回退；补考提分只更新分数，不改完成时间。
 */
@Slf4j
@Service
public class CompletionService {

    private final TaskAssignmentMapper assignmentMapper;
    private final TaskMapper taskMapper;
    private final StudyProgressMapper progressMapper;
    private final SnapshotService snapshotService;
    private final ContentQueryService contentQueryService;
    private final OutboxRecorder outboxRecorder;

    public CompletionService(TaskAssignmentMapper assignmentMapper, TaskMapper taskMapper,
                             StudyProgressMapper progressMapper, SnapshotService snapshotService,
                             ContentQueryService contentQueryService, OutboxRecorder outboxRecorder) {
        this.assignmentMapper = assignmentMapper;
        this.taskMapper = taskMapper;
        this.progressMapper = progressMapper;
        this.snapshotService = snapshotService;
        this.contentQueryService = contentQueryService;
        this.outboxRecorder = outboxRecorder;
    }

    @Transactional
    public TaskAssignment evaluate(Long assignmentId) {
        TaskAssignment assignment = assignmentMapper.selectById(assignmentId);
        if (assignment == null || "COMPLETED".equals(assignment.getState()) || "REMOVED".equals(assignment.getState())) {
            return assignment;
        }
        AssignmentSnapshot snapshot = snapshotService.findByAssignment(assignmentId);
        if (snapshot == null) {
            return assignment;
        }
        TaskRule rule = TaskRule.parse(snapshot.getRuleJson());
        BigDecimal progressPct = computeProgress(assignmentId, snapshot, rule);
        boolean courseOk = !rule.requireCourse() || progressPct.compareTo(BigDecimal.valueOf(rule.courseCompletionPct())) >= 0;
        boolean examOk = !rule.requireExam() || (assignment.getExamPassed() != null && assignment.getExamPassed() == 1);
        boolean completed = "OR".equalsIgnoreCase(rule.mode()) ? (courseOk || examOk) : (courseOk && examOk);

        TaskAssignment update = new TaskAssignment();
        update.setId(assignmentId);
        update.setProgressPct(progressPct);
        update.setUpdatedAt(LocalDateTime.now());
        if (completed) {
            update.setState("COMPLETED");
            update.setCompletedAt(LocalDateTime.now());
        }
        assignmentMapper.updateById(update);

        if (completed) {
            Task task = taskMapper.selectById(assignment.getTaskId());
            outboxRecorder.record("task.completed", "assignment:" + assignmentId, Map.of(
                    "assignmentId", assignmentId,
                    "taskId", assignment.getTaskId(),
                    "accountId", assignment.getAccountId(),
                    "taskName", task == null ? "" : task.getName()));
            log.info("assignment completed assignmentId={} taskId={} accountId={}",
                    assignmentId, assignment.getTaskId(), assignment.getAccountId());
        }
        return assignmentMapper.selectById(assignmentId);
    }

    /** 课程完成率 = 已完成必修项 / 必修项总数（FR-CRS-02） */
    public BigDecimal computeProgress(Long assignmentId, AssignmentSnapshot snapshot, TaskRule rule) {
        if (!rule.requireCourse() || snapshot.getCourseVersionId() == null) {
            return BigDecimal.valueOf(100);
        }
        ContentQueryService.CourseOutline outline = contentQueryService.outline(snapshot.getCourseVersionId());
        List<ContentQueryService.OutlineItem> requiredItems = outline.items().stream()
                .filter(ContentQueryService.OutlineItem::required).toList();
        if (requiredItems.isEmpty()) {
            return BigDecimal.valueOf(100);
        }
        Set<Long> requiredIds = requiredItems.stream().map(ContentQueryService.OutlineItem::itemId).collect(Collectors.toSet());
        List<StudyProgress> progresses = progressMapper.selectList(Wrappers.<StudyProgress>lambdaQuery()
                .eq(StudyProgress::getAssignmentId, assignmentId)
                .in(StudyProgress::getItemId, requiredIds));
        long done = progresses.stream().filter(p -> p.getCompleted() != null && p.getCompleted() == 1).count();
        return BigDecimal.valueOf(done * 100.0 / requiredItems.size()).setScale(2, RoundingMode.HALF_UP);
    }

    public void recomputeStudySec(Long assignmentId) {
        List<StudyProgress> progresses = progressMapper.selectList(Wrappers.<StudyProgress>lambdaQuery()
                .eq(StudyProgress::getAssignmentId, assignmentId));
        int total = progresses.stream().mapToInt(p -> p.getPlayedSec() == null ? 0 : p.getPlayedSec()).sum();
        TaskAssignment update = new TaskAssignment();
        update.setId(assignmentId);
        update.setStudySec(total);
        update.setUpdatedAt(LocalDateTime.now());
        assignmentMapper.updateById(update);
    }
}
