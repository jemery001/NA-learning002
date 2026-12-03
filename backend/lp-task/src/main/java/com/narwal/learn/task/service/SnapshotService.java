package com.narwal.learn.task.service;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.narwal.learn.common.api.ErrorCode;
import com.narwal.learn.common.exception.BizException;
import com.narwal.learn.common.port.PaperVersionPort;
import com.narwal.learn.content.api.ContentQueryService;
import com.narwal.learn.task.entity.AssignmentSnapshot;
import com.narwal.learn.task.entity.Task;
import com.narwal.learn.task.entity.TaskAssignment;
import com.narwal.learn.task.mapper.AssignmentSnapshotMapper;
import com.narwal.learn.task.mapper.TaskAssignmentMapper;
import com.narwal.learn.task.mapper.TaskMapper;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;

/**
 * 首次触达快照（ADR-03 / BR-01）。
 * 只记录版本 ID + 规则快照，不复制内容；唯一索引保证并发下只生成一次（幂等）。
 */
@Slf4j
@Service
public class SnapshotService {

    private final AssignmentSnapshotMapper snapshotMapper;
    private final TaskAssignmentMapper assignmentMapper;
    private final TaskMapper taskMapper;
    private final ContentQueryService contentQueryService;
    private final ObjectProvider<PaperVersionPort> paperVersionPortProvider;

    public SnapshotService(AssignmentSnapshotMapper snapshotMapper, TaskAssignmentMapper assignmentMapper,
                           TaskMapper taskMapper, ContentQueryService contentQueryService,
                           ObjectProvider<PaperVersionPort> paperVersionPortProvider) {
        this.snapshotMapper = snapshotMapper;
        this.assignmentMapper = assignmentMapper;
        this.taskMapper = taskMapper;
        this.contentQueryService = contentQueryService;
        this.paperVersionPortProvider = paperVersionPortProvider;
    }

    @Transactional
    public AssignmentSnapshot ensure(Long assignmentId) {
        AssignmentSnapshot existing = findByAssignment(assignmentId);
        if (existing != null) {
            return existing;
        }
        TaskAssignment assignment = assignmentMapper.selectById(assignmentId);
        if (assignment == null) {
            throw new BizException(ErrorCode.NOT_FOUND, "任务实例不存在");
        }
        Task task = taskMapper.selectById(assignment.getTaskId());
        if (task == null) {
            throw new BizException(ErrorCode.NOT_FOUND, "任务不存在");
        }
        TaskRule effectiveRule = TaskRule.parse(task.getRuleJson());

        Long courseVersionId = null;
        if (task.getCourseId() != null) {
            courseVersionId = contentQueryService.latestPublishedVersionId(task.getCourseId());
            if (courseVersionId == null && effectiveRule.requireCourse()) {
                throw new BizException(ErrorCode.CONTENT_OFFLINE, "内容已下架，请联系管理员");
            }
        }
        Long paperVersionId = null;
        PaperVersionPort paperPort = paperVersionPortProvider.getIfAvailable();
        if (task.getPaperId() != null && paperPort != null) {
            paperVersionId = paperPort.latestPublishedVersionId(task.getPaperId());
            if (paperVersionId == null && effectiveRule.requireExam()) {
                throw new BizException(ErrorCode.CONTENT_OFFLINE, "试卷已下架，请联系管理员");
            }
        }

        AssignmentSnapshot snapshot = new AssignmentSnapshot();
        snapshot.setAssignmentId(assignmentId);
        snapshot.setCourseVersionId(courseVersionId);
        snapshot.setPaperVersionId(paperVersionId);
        snapshot.setRuleJson(effectiveRule.toJson());
        snapshot.setCreatedAt(LocalDateTime.now());
        try {
            snapshotMapper.insert(snapshot);
        } catch (DuplicateKeyException e) {
            // 并发兜底：唯一索引 uk_snapshot_assignment
            log.info("snapshot concurrent created, reuse existing assignmentId={}", assignmentId);
            return findByAssignment(assignmentId);
        }
        return snapshot;
    }

    public AssignmentSnapshot findByAssignment(Long assignmentId) {
        return snapshotMapper.selectOne(Wrappers.<AssignmentSnapshot>lambdaQuery()
                .eq(AssignmentSnapshot::getAssignmentId, assignmentId)
                .last("limit 1"));
    }
}
