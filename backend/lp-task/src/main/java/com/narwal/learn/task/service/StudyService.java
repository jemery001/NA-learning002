package com.narwal.learn.task.service;

import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.narwal.learn.common.api.ErrorCode;
import com.narwal.learn.common.exception.BizException;
import com.narwal.learn.common.port.PaperVersionPort;
import com.narwal.learn.common.security.UserContext;
import com.narwal.learn.content.api.ContentQueryService;
import com.narwal.learn.task.entity.AssignmentSnapshot;
import com.narwal.learn.task.entity.StudyProgress;
import com.narwal.learn.task.entity.Task;
import com.narwal.learn.task.entity.TaskAssignment;
import com.narwal.learn.task.mapper.StudyProgressMapper;
import com.narwal.learn.task.mapper.TaskAssignmentMapper;
import com.narwal.learn.task.mapper.TaskMapper;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * 学员侧学习链路（FR-STUDY-01~07）：
 * 进入任务生成快照 → 大纲 → 心跳上报（防拖拽、有效时长）→ 完成判定。
 */
@Service
public class StudyService {

    private static final int MAX_DELTA_SEC = 300;
    private static final int DOC_MIN_STAY_SEC = 30;

    private final TaskAssignmentMapper assignmentMapper;
    private final TaskMapper taskMapper;
    private final StudyProgressMapper progressMapper;
    private final SnapshotService snapshotService;
    private final CompletionService completionService;
    private final ContentQueryService contentQueryService;
    private final ObjectProvider<PaperVersionPort> paperVersionPortProvider;

    public StudyService(TaskAssignmentMapper assignmentMapper, TaskMapper taskMapper,
                        StudyProgressMapper progressMapper, SnapshotService snapshotService,
                        CompletionService completionService, ContentQueryService contentQueryService,
                        ObjectProvider<PaperVersionPort> paperVersionPortProvider) {
        this.assignmentMapper = assignmentMapper;
        this.taskMapper = taskMapper;
        this.progressMapper = progressMapper;
        this.snapshotService = snapshotService;
        this.completionService = completionService;
        this.contentQueryService = contentQueryService;
        this.paperVersionPortProvider = paperVersionPortProvider;
    }

    public IPage<MyTask> myTasks(String state, long pageNum, long pageSize) {
        IPage<TaskAssignment> page = assignmentMapper.selectPage(new Page<>(pageNum, pageSize),
                Wrappers.<TaskAssignment>lambdaQuery()
                        .eq(TaskAssignment::getAccountId, UserContext.accountId())
                        .eq(state != null && !state.isBlank(), TaskAssignment::getState, state)
                        .orderByDesc(TaskAssignment::getId));
        List<Long> taskIds = page.getRecords().stream().map(TaskAssignment::getTaskId).distinct().toList();
        Map<Long, Task> tasks = taskIds.isEmpty() ? Map.of()
                : taskMapper.selectBatchIds(taskIds).stream().collect(Collectors.toMap(Task::getId, Function.identity()));
        List<MyTask> list = new ArrayList<>();
        for (TaskAssignment assignment : page.getRecords()) {
            Task task = tasks.get(assignment.getTaskId());
            list.add(new MyTask(assignment.getId(), assignment.getTaskId(),
                    task == null ? "" : task.getName(),
                    task == null ? "" : task.getTaskForm(),
                    assignment.getState(), assignment.getProgressPct(), assignment.getDeadlineAt(),
                    assignment.getCompletedAt(), assignment.getExamBestScore(),
                    assignment.getExamPassed() != null && assignment.getExamPassed() == 1));
        }
        return new Page<MyTask>(page.getCurrent(), page.getSize(), page.getTotal()).setRecords(list);
    }

    /** 进入任务：首次触达生成快照（幂等），并置为进行中 */
    @Transactional
    public EnterResult enter(Long assignmentId) {
        TaskAssignment assignment = requireOwnAssignment(assignmentId);
        Task task = requireTask(assignment.getTaskId());
        assertEnterable(assignment, task);

        AssignmentSnapshot snapshot = snapshotService.ensure(assignmentId);
        if ("NOT_STARTED".equals(assignment.getState())) {
            TaskAssignment update = new TaskAssignment();
            update.setId(assignmentId);
            update.setState("IN_PROGRESS");
            update.setStartedAt(LocalDateTime.now());
            update.setUpdatedAt(LocalDateTime.now());
            assignmentMapper.updateById(update);
            assignment.setState("IN_PROGRESS");
        }
        ContentQueryService.CourseOutline outline = snapshot.getCourseVersionId() == null ? null
                : contentQueryService.outline(snapshot.getCourseVersionId());
        TaskRule rule = TaskRule.parse(snapshot.getRuleJson());
        return new EnterResult(assignmentId, assignment.getState(), snapshot.getCourseVersionId(),
                snapshot.getPaperVersionId(),
                outline == null ? "" : outline.title(),
                outline == null ? 0 : outline.itemCount(),
                rule.requireExam(), assignment.getProgressPct(), assignment.getDeadlineAt());
    }

    /** 大纲：按快照版本读取，管理员后续编辑不影响已开始学员（BR-01） */
    public OutlineResult outline(Long assignmentId) {
        TaskAssignment assignment = requireOwnAssignment(assignmentId);
        AssignmentSnapshot snapshot = snapshotService.findByAssignment(assignmentId);
        if (snapshot == null) {
            throw new BizException(ErrorCode.STATE_CONFLICT, "请先进入任务");
        }
        Map<Long, StudyProgress> progressMap = progressMapper.selectList(Wrappers.<StudyProgress>lambdaQuery()
                        .eq(StudyProgress::getAssignmentId, assignmentId))
                .stream().collect(Collectors.toMap(StudyProgress::getItemId, Function.identity()));

        List<OutlineItemView> items = new ArrayList<>();
        if (snapshot.getCourseVersionId() != null) {
            for (ContentQueryService.OutlineItem item : contentQueryService.outline(snapshot.getCourseVersionId()).items()) {
                StudyProgress progress = progressMap.get(item.itemId());
                items.add(new OutlineItemView(item.itemId(), item.title(), item.durationSec(), item.required(),
                        item.assetId(), item.itemType(),
                        progress == null ? 0 : progress.getPositionSec(),
                        progress == null ? 0 : progress.getPlayedSec(),
                        progress != null && progress.getCompleted() != null && progress.getCompleted() == 1));
            }
        }
        PaperInfo paper = null;
        PaperVersionPort port = paperVersionPortProvider.getIfAvailable();
        if (snapshot.getPaperVersionId() != null && port != null) {
            PaperVersionPort.PaperSnapshot pv = port.getVersion(snapshot.getPaperVersionId());
            if (pv != null) {
                paper = new PaperInfo(pv.id(), pv.title(), pv.passLine(), pv.durationMin(), pv.maxAttempts());
            }
        }
        return new OutlineResult(assignmentId, assignment.getState(), assignment.getProgressPct(),
                assignment.getDeadlineAt(), items, paper,
                assignment.getExamAttemptCount(), assignment.getExamPassed() != null && assignment.getExamPassed() == 1);
    }

    /**
     * 心跳（方案 4.5）：播放进度累加 + 断点位置。
     * 防拖拽：位置跳跃超过 playedDelta × 3 视为 seek，本次不计有效时长。
     */
    @Transactional
    public HeartbeatResult heartbeat(HeartbeatCommand command) {
        TaskAssignment assignment = requireOwnAssignment(command.assignmentId());
        if ("REMOVED".equals(assignment.getState())) {
            throw new BizException(ErrorCode.ASSIGNMENT_REMOVED, "任务已移除");
        }
        AssignmentSnapshot snapshot = snapshotService.findByAssignment(command.assignmentId());
        if (snapshot == null) {
            throw new BizException(ErrorCode.STATE_CONFLICT, "请先进入任务");
        }
        ContentQueryService.OutlineItem item = contentQueryService.outline(snapshot.getCourseVersionId()).items()
                .stream().filter(i -> i.itemId().equals(command.itemId())).findFirst()
                .orElseThrow(() -> new BizException(ErrorCode.BAD_REQUEST, "内容项不属于当前任务快照"));

        int delta = Math.max(0, Math.min(command.playedDelta() == null ? 0 : command.playedDelta(), MAX_DELTA_SEC));
        StudyProgress existing = progressMapper.selectOne(Wrappers.<StudyProgress>lambdaQuery()
                .eq(StudyProgress::getAssignmentId, command.assignmentId())
                .eq(StudyProgress::getItemId, command.itemId())
                .last("limit 1"));
        int lastPosition = existing == null || existing.getPositionSec() == null ? 0 : existing.getPositionSec();
        int position = command.position() == null ? lastPosition : Math.max(0, command.position());

        boolean seek = position - lastPosition > delta * 3 + 10;
        int effective = seek ? 0 : delta;
        int played = (existing == null || existing.getPlayedSec() == null ? 0 : existing.getPlayedSec()) + effective;
        int maxPosition = Math.max(lastPosition, position);

        boolean completed = existing != null && existing.getCompleted() != null && existing.getCompleted() == 1;
        if (!completed) {
            if (item.durationSec() > 0) {
                completed = maxPosition >= item.durationSec() - 3;
            } else {
                completed = played >= DOC_MIN_STAY_SEC;
            }
        }

        if (existing == null) {
            StudyProgress progress = new StudyProgress();
            progress.setAssignmentId(command.assignmentId());
            progress.setItemId(command.itemId());
            progress.setPositionSec(maxPosition);
            progress.setPlayedSec(played);
            progress.setCompleted(completed ? 1 : 0);
            progress.setLastAt(LocalDateTime.now());
            progressMapper.insert(progress);
        } else {
            StudyProgress update = new StudyProgress();
            update.setId(existing.getId());
            update.setPositionSec(maxPosition);
            update.setPlayedSec(played);
            update.setCompleted(completed ? 1 : 0);
            update.setLastAt(LocalDateTime.now());
            progressMapper.updateById(update);
        }

        completionService.recomputeStudySec(command.assignmentId());
        TaskAssignment latest = completionService.evaluate(command.assignmentId());
        return new HeartbeatResult(command.assignmentId(), command.itemId(), maxPosition, played, completed,
                latest == null ? assignment.getState() : latest.getState(),
                latest == null ? assignment.getProgressPct() : latest.getProgressPct(), seek);
    }

    private void assertEnterable(TaskAssignment assignment, Task task) {
        if ("REMOVED".equals(assignment.getState())) {
            throw new BizException(ErrorCode.ASSIGNMENT_REMOVED, "任务已移除");
        }
        if ("COMPLETED".equals(assignment.getState())) {
            return;
        }
        LocalDateTime now = LocalDateTime.now();
        if (task.getStartAt() != null && now.isBefore(task.getStartAt())) {
            throw new BizException(ErrorCode.TASK_NOT_STARTED,
                    "任务将于 " + task.getStartAt() + " 开放");
        }
        boolean allowOverdue = task.getAllowOverdue() != null && task.getAllowOverdue() == 1;
        if (assignment.getDeadlineAt() != null && now.isAfter(assignment.getDeadlineAt()) && !allowOverdue) {
            throw new BizException(ErrorCode.TASK_OVERDUE, "任务已逾期");
        }
    }

    private TaskAssignment requireOwnAssignment(Long assignmentId) {
        TaskAssignment assignment = assignmentMapper.selectById(assignmentId);
        if (assignment == null) {
            throw new BizException(ErrorCode.NOT_FOUND, "任务实例不存在");
        }
        if (!assignment.getAccountId().equals(UserContext.accountId())) {
            throw new BizException(ErrorCode.FORBIDDEN, "无权访问该任务实例");
        }
        return assignment;
    }

    private Task requireTask(Long taskId) {
        Task task = taskMapper.selectById(taskId);
        if (task == null) {
            throw new BizException(ErrorCode.NOT_FOUND, "任务不存在");
        }
        return task;
    }

    public record MyTask(Long assignmentId, Long taskId, String taskName, String taskForm, String state,
                         java.math.BigDecimal progressPct, LocalDateTime deadlineAt, LocalDateTime completedAt,
                         java.math.BigDecimal examScore, boolean examPassed) {
    }

    public record EnterResult(Long assignmentId, String state, Long courseVersionId, Long paperVersionId,
                              String courseTitle, int itemCount, boolean examRequired,
                              java.math.BigDecimal progressPct, LocalDateTime deadlineAt) {
    }

    public record OutlineItemView(Long itemId, String title, int durationSec, boolean required, Long assetId,
                                  String itemType, int positionSec, int playedSec, boolean completed) {
    }

    public record PaperInfo(Long paperVersionId, String title, java.math.BigDecimal passLine, int durationMin,
                            int maxAttempts) {
    }

    public record OutlineResult(Long assignmentId, String state, java.math.BigDecimal progressPct,
                                LocalDateTime deadlineAt, List<OutlineItemView> items, PaperInfo paper,
                                int attemptCount, boolean examPassed) {
    }

    public record HeartbeatCommand(Long assignmentId, Long itemId, Integer position, Integer playedDelta,
                                   String event) {
    }

    public record HeartbeatResult(Long assignmentId, Long itemId, int positionSec, int playedSec, boolean completed,
                                  String assignmentState, java.math.BigDecimal progressPct, boolean seekDetected) {
    }
}
