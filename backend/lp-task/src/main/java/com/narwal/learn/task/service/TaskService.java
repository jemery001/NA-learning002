package com.narwal.learn.task.service;

import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.narwal.learn.common.api.ErrorCode;
import com.narwal.learn.common.exception.BizException;
import com.narwal.learn.common.security.UserContext;
import com.narwal.learn.common.tenant.TenantContext;
import com.narwal.learn.infra.event.OutboxRecorder;
import com.narwal.learn.org.api.OrgQueryService;
import com.narwal.learn.task.api.AssignmentQueryService;
import com.narwal.learn.task.entity.Task;
import com.narwal.learn.task.entity.TaskAssignment;
import com.narwal.learn.task.entity.TaskTarget;
import com.narwal.learn.task.mapper.TaskAssignmentMapper;
import com.narwal.learn.task.mapper.TaskMapper;
import com.narwal.learn.task.mapper.TaskTargetMapper;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.stream.Collectors;

/**
 * 任务编排与下发（FR-TASK-01~11 / 方案 4.7）。
 * 下发：展开对象 → 去重 → 分片写入 → 每批投递事件；唯一索引 (task_id, account_id) 保证不重复下发。
 */
@Slf4j
@Service
public class TaskService implements AssignmentQueryService {

    private static final DateTimeFormatter DATE_FMT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");

    private final TaskMapper taskMapper;
    private final TaskTargetMapper targetMapper;
    private final TaskAssignmentMapper assignmentMapper;
    private final OrgQueryService orgQueryService;
    private final OutboxRecorder outboxRecorder;
    private final SnapshotService snapshotService;

    public TaskService(TaskMapper taskMapper, TaskTargetMapper targetMapper, TaskAssignmentMapper assignmentMapper,
                       OrgQueryService orgQueryService, OutboxRecorder outboxRecorder, SnapshotService snapshotService) {
        this.taskMapper = taskMapper;
        this.targetMapper = targetMapper;
        this.assignmentMapper = assignmentMapper;
        this.orgQueryService = orgQueryService;
        this.outboxRecorder = outboxRecorder;
        this.snapshotService = snapshotService;
    }

    public IPage<Task> page(String keyword, String status, long pageNum, long pageSize) {
        return taskMapper.selectPage(new Page<>(pageNum, pageSize), Wrappers.<Task>lambdaQuery()
                .like(keyword != null && !keyword.isBlank(), Task::getName, keyword)
                .eq(status != null && !status.isBlank(), Task::getStatus, status)
                .orderByDesc(Task::getId));
    }

    @Transactional
    public Task create(CreateTaskCommand command) {
        if (command.deadlineAt() == null) {
            throw new BizException(ErrorCode.BAD_REQUEST, "截止时间不能为空");
        }
        TaskRule rule = TaskRule.of(command.taskForm(), command.courseCompletionPct(), command.mode());
        if (rule.requireCourse() && command.courseId() == null) {
            throw new BizException(ErrorCode.BAD_REQUEST, "该任务形态必须选择课程");
        }
        if (rule.requireExam() && command.paperId() == null) {
            throw new BizException(ErrorCode.BAD_REQUEST, "该任务形态必须选择试卷");
        }
        Task task = new Task();
        task.setTenantId(TenantContext.get());
        task.setName(command.name());
        task.setBizLine(command.bizLine());
        task.setTaskForm(command.taskForm() == null ? "STUDY" : command.taskForm());
        task.setCourseId(command.courseId());
        task.setPaperId(command.paperId());
        task.setRuleJson(rule.toJson());
        task.setStartAt(command.startAt());
        task.setDeadlineAt(command.deadlineAt());
        task.setAllowOverdue(command.allowOverdue() == null ? 0 : command.allowOverdue());
        task.setStatus("DRAFT");
        task.setTotalCount(0);
        task.setCreatorId(UserContext.get() == null ? null : UserContext.get().accountId());
        task.setCreatedAt(LocalDateTime.now());
        task.setUpdatedAt(LocalDateTime.now());
        taskMapper.insert(task);

        if (command.targets() != null) {
            for (TargetDto target : command.targets()) {
                TaskTarget entity = new TaskTarget();
                entity.setTenantId(TenantContext.get());
                entity.setTaskId(task.getId());
                entity.setTargetType(target.type());
                entity.setTargetId(target.id());
                targetMapper.insert(entity);
            }
        }
        return task;
    }

    @Transactional
    public PublishResult publish(Long taskId) {
        Task task = requireTask(taskId);
        if ("PUBLISHED".equals(task.getStatus())) {
            return addAssignments(taskId);
        }
        if (!"DRAFT".equals(task.getStatus())) {
            throw new BizException(ErrorCode.STATE_CONFLICT, "任务状态不允许下发");
        }
        Set<Long> accountIds = resolveTargets(taskId);
        int inserted = insertAssignments(task, accountIds, task.getDeadlineAt());

        Task update = new Task();
        update.setId(taskId);
        update.setStatus("PUBLISHED");
        update.setTotalCount((int) countAssignments(taskId));
        update.setStartAt(task.getStartAt() == null ? LocalDateTime.now() : task.getStartAt());
        update.setUpdatedAt(LocalDateTime.now());
        taskMapper.updateById(update);

        outboxRecorder.record("task.published", "task:" + taskId, Map.of(
                "taskId", taskId, "taskName", task.getName(), "totalCount", update.getTotalCount()));
        log.info("task published taskId={} total={} inserted={}", taskId, update.getTotalCount(), inserted);
        return new PublishResult(taskId, inserted, update.getTotalCount(), "PUBLISHED");
    }

    /** 加人（BR-05）：新增人员沿用任务截止时间，不影响存量人员进度 */
    @Transactional
    public PublishResult addAssignments(Long taskId) {
        Task task = requireTask(taskId);
        Set<Long> accountIds = resolveTargets(taskId);
        int inserted = insertAssignments(task, accountIds, task.getDeadlineAt());
        Task update = new Task();
        update.setId(taskId);
        update.setTotalCount((int) countAssignments(taskId));
        update.setUpdatedAt(LocalDateTime.now());
        taskMapper.updateById(update);
        return new PublishResult(taskId, inserted, update.getTotalCount(), task.getStatus());
    }

    @Transactional
    public PublishResult addTargets(Long taskId, List<TargetDto> targets) {
        for (TargetDto target : targets) {
            TaskTarget entity = new TaskTarget();
            entity.setTenantId(TenantContext.get());
            entity.setTaskId(taskId);
            entity.setTargetType(target.type());
            entity.setTargetId(target.id());
            targetMapper.insert(entity);
        }
        return addAssignments(taskId);
    }

    /** 催学：对未完成人员逐条投递事件，通道由通知服务按人员类型路由 */
    public int urge(Long taskId) {
        Task task = requireTask(taskId);
        List<TaskAssignment> pending = assignmentMapper.selectList(Wrappers.<TaskAssignment>lambdaQuery()
                .eq(TaskAssignment::getTaskId, taskId)
                .notIn(TaskAssignment::getState, List.of("COMPLETED", "REMOVED")));
        for (TaskAssignment assignment : pending) {
            outboxRecorder.record("task.urged", "assignment:" + assignment.getId(), Map.of(
                    "assignmentId", assignment.getId(),
                    "taskId", taskId,
                    "accountId", assignment.getAccountId(),
                    "taskName", task.getName(),
                    "deadline", task.getDeadlineAt() == null ? "-" : task.getDeadlineAt().format(DATE_FMT),
                    "progress", assignment.getProgressPct() == null ? 0 : assignment.getProgressPct().intValue()));
        }
        return pending.size();
    }

    /** 延期（BR-05）：已逾期人员恢复可学，已完成后状态不变 */
    @Transactional
    public void updateDeadline(Long taskId, LocalDateTime newDeadline) {
        requireTask(taskId);
        Task update = new Task();
        update.setId(taskId);
        update.setDeadlineAt(newDeadline);
        update.setUpdatedAt(LocalDateTime.now());
        taskMapper.updateById(update);

        assignmentMapper.update(null, Wrappers.<TaskAssignment>lambdaUpdate()
                .eq(TaskAssignment::getTaskId, taskId)
                .ne(TaskAssignment::getState, "COMPLETED")
                .ne(TaskAssignment::getState, "REMOVED")
                .set(TaskAssignment::getDeadlineAt, newDeadline)
                .set(TaskAssignment::getUpdatedAt, LocalDateTime.now()));

        // 已逾期人员恢复可学；进行中人员的 started_at / 进度保持不动
        assignmentMapper.update(null, Wrappers.<TaskAssignment>lambdaUpdate()
                .eq(TaskAssignment::getTaskId, taskId)
                .eq(TaskAssignment::getState, "OVERDUE")
                .set(TaskAssignment::getState, "NOT_STARTED")
                .set(TaskAssignment::getUpdatedAt, LocalDateTime.now()));
    }

    @Transactional
    public Task copy(Long taskId) {
        Task source = requireTask(taskId);
        Task copy = new Task();
        copy.setTenantId(TenantContext.get());
        copy.setName(source.getName() + "（副本）");
        copy.setBizLine(source.getBizLine());
        copy.setTaskForm(source.getTaskForm());
        copy.setCourseId(source.getCourseId());
        copy.setPaperId(source.getPaperId());
        copy.setRuleJson(source.getRuleJson());
        copy.setStartAt(null);
        copy.setDeadlineAt(source.getDeadlineAt());
        copy.setAllowOverdue(source.getAllowOverdue());
        copy.setStatus("DRAFT");
        copy.setTotalCount(0);
        copy.setCreatorId(UserContext.get() == null ? null : UserContext.get().accountId());
        copy.setCreatedAt(LocalDateTime.now());
        copy.setUpdatedAt(LocalDateTime.now());
        taskMapper.insert(copy);

        targetMapper.selectList(Wrappers.<TaskTarget>lambdaQuery().eq(TaskTarget::getTaskId, taskId))
                .forEach(target -> {
                    TaskTarget clone = new TaskTarget();
                    clone.setTenantId(TenantContext.get());
                    clone.setTaskId(copy.getId());
                    clone.setTargetType(target.getTargetType());
                    clone.setTargetId(target.getTargetId());
                    targetMapper.insert(clone);
                });
        return copy;
    }

    public TaskDetail detail(Long taskId) {
        Task task = requireTask(taskId);
        List<TaskTarget> targets = targetMapper.selectList(
                Wrappers.<TaskTarget>lambdaQuery().eq(TaskTarget::getTaskId, taskId));
        return new TaskDetail(task, targets);
    }

    public Stat stat(Long taskId) {
        List<TaskAssignment> assignments = assignmentMapper.selectList(
                Wrappers.<TaskAssignment>lambdaQuery().eq(TaskAssignment::getTaskId, taskId));
        long total = assignments.stream().filter(a -> !"REMOVED".equals(a.getState())).count();
        long started = assignments.stream().filter(a -> a.getStartedAt() != null && !"REMOVED".equals(a.getState())).count();
        long completed = assignments.stream().filter(a -> "COMPLETED".equals(a.getState())).count();
        long overdue = assignments.stream().filter(a -> "OVERDUE".equals(a.getState())).count();
        long notStarted = assignments.stream().filter(a -> "NOT_STARTED".equals(a.getState())).count();
        List<BigDecimal> scores = assignments.stream().map(TaskAssignment::getExamBestScore)
                .filter(Objects::nonNull).toList();
        BigDecimal avgScore = scores.isEmpty() ? BigDecimal.ZERO
                : scores.stream().reduce(BigDecimal.ZERO, BigDecimal::add)
                .divide(BigDecimal.valueOf(scores.size()), 2, RoundingMode.HALF_UP);
        double avgStudyMin = assignments.stream()
                .filter(a -> a.getStudySec() != null)
                .mapToInt(TaskAssignment::getStudySec).average().orElse(0) / 60.0;
        double completionRate = total == 0 ? 0 : completed * 100.0 / total;
        return new Stat(total, started, completed, notStarted, overdue,
                BigDecimal.valueOf(completionRate).setScale(2, RoundingMode.HALF_UP),
                avgScore, BigDecimal.valueOf(avgStudyMin).setScale(1, RoundingMode.HALF_UP));
    }

    public IPage<TaskAssignment> assignments(Long taskId, String state, long pageNum, long pageSize) {
        return assignmentMapper.selectPage(new Page<>(pageNum, pageSize), Wrappers.<TaskAssignment>lambdaQuery()
                .eq(TaskAssignment::getTaskId, taskId)
                .eq(state != null && !state.isBlank(), TaskAssignment::getState, state)
                .orderByAsc(TaskAssignment::getId));
    }

    /** 明细导出：Excel 可直接打开的 UTF-8 BOM CSV（FR-TASK-11） */
    public String exportCsv(Long taskId) {
        Task task = requireTask(taskId);
        List<TaskAssignment> assignments = assignmentMapper.selectList(
                Wrappers.<TaskAssignment>lambdaQuery().eq(TaskAssignment::getTaskId, taskId)
                        .orderByAsc(TaskAssignment::getId));
        Map<Long, OrgQueryService.AccountBrief> accounts = orgQueryService
                .listBriefs(assignments.stream().map(TaskAssignment::getAccountId).collect(Collectors.toSet()))
                .stream().collect(Collectors.toMap(OrgQueryService.AccountBrief::id, a -> a));

        StringBuilder sb = new StringBuilder("\uFEFF");
        sb.append("任务名称,姓名,手机号,部门ID,状态,开始时间,完成时间,学习时长(分钟),考试成绩,是否通过,进度(%)\n");
        for (TaskAssignment a : assignments) {
            OrgQueryService.AccountBrief account = accounts.get(a.getAccountId());
            sb.append(csv(task.getName())).append(',')
                    .append(csv(account == null ? "" : account.name())).append(',')
                    .append(csv(account == null ? "" : account.mobileMasked())).append(',')
                    .append(account == null || account.deptId() == null ? "" : account.deptId()).append(',')
                    .append(csv(a.getState())).append(',')
                    .append(a.getStartedAt() == null ? "" : a.getStartedAt().format(DATE_FMT)).append(',')
                    .append(a.getCompletedAt() == null ? "" : a.getCompletedAt().format(DATE_FMT)).append(',')
                    .append(a.getStudySec() == null ? 0 : a.getStudySec() / 60).append(',')
                    .append(a.getExamBestScore() == null ? "" : a.getExamBestScore()).append(',')
                    .append(a.getExamPassed() != null && a.getExamPassed() == 1 ? "是" : "否").append(',')
                    .append(a.getProgressPct() == null ? "0" : a.getProgressPct()).append('\n');
        }
        return sb.toString();
    }

    @Override
    public ExamContext examContext(Long assignmentId, Long accountId) {
        TaskAssignment assignment = assignmentMapper.selectById(assignmentId);
        if (assignment == null) {
            throw new BizException(ErrorCode.NOT_FOUND, "任务实例不存在");
        }
        if (!assignment.getAccountId().equals(accountId)) {
            throw new BizException(ErrorCode.FORBIDDEN, "无权访问该任务实例");
        }
        Task task = requireTask(assignment.getTaskId());
        var snapshot = snapshotService.findByAssignment(assignmentId);
        return new ExamContext(assignmentId, task.getId(), task.getName(), task.getPaperId(),
                snapshot == null ? null : snapshot.getPaperVersionId(),
                assignment.getState(),
                assignment.getExamPassed() != null && assignment.getExamPassed() == 1,
                assignment.getExamAttemptCount() == null ? 0 : assignment.getExamAttemptCount(),
                assignment.getDeadlineAt(),
                task.getAllowOverdue() != null && task.getAllowOverdue() == 1);
    }

    @Override
    public Long accountIdOf(Long assignmentId) {
        TaskAssignment assignment = assignmentMapper.selectById(assignmentId);
        return assignment == null ? null : assignment.getAccountId();
    }

    @Override
    public void increaseAttemptCount(Long assignmentId) {
        TaskAssignment assignment = assignmentMapper.selectById(assignmentId);
        if (assignment == null) {
            return;
        }
        TaskAssignment update = new TaskAssignment();
        update.setId(assignmentId);
        update.setExamAttemptCount((assignment.getExamAttemptCount() == null ? 0 : assignment.getExamAttemptCount()) + 1);
        update.setUpdatedAt(LocalDateTime.now());
        assignmentMapper.updateById(update);
    }

    /** 用户维度报表数据源（FR-RPT-02） */
    public List<TaskAssignment> assignmentsOf(Long accountId) {
        return assignmentMapper.selectList(Wrappers.<TaskAssignment>lambdaQuery()
                .eq(TaskAssignment::getAccountId, accountId)
                .orderByDesc(TaskAssignment::getId));
    }

    /** 任务维度报表数据源（FR-RPT-01） */
    public List<TaskAssignment> assignmentsByTask(Long taskId) {
        return assignmentMapper.selectList(Wrappers.<TaskAssignment>lambdaQuery()
                .eq(TaskAssignment::getTaskId, taskId)
                .orderByAsc(TaskAssignment::getId));
    }

    public Map<Long, String> taskNames(Collection<Long> taskIds) {
        if (taskIds == null || taskIds.isEmpty()) {
            return Map.of();
        }
        return taskMapper.selectBatchIds(taskIds).stream()
                .collect(Collectors.toMap(Task::getId, Task::getName));
    }

    /** 逾期扫描：允许逾期学习的任务保留可学状态（BR-04） */
    @Transactional
    public int markOverdue() {
        List<TaskAssignment> overdue = assignmentMapper.selectList(Wrappers.<TaskAssignment>lambdaQuery()
                .lt(TaskAssignment::getDeadlineAt, LocalDateTime.now())
                .in(TaskAssignment::getState, List.of("NOT_STARTED", "IN_PROGRESS")));
        int changed = 0;
        for (TaskAssignment assignment : overdue) {
            Task task = taskMapper.selectById(assignment.getTaskId());
            if (task != null && task.getAllowOverdue() != null && task.getAllowOverdue() == 1) {
                continue;
            }
            TaskAssignment update = new TaskAssignment();
            update.setId(assignment.getId());
            update.setState("OVERDUE");
            update.setUpdatedAt(LocalDateTime.now());
            assignmentMapper.updateById(update);
            changed++;
        }
        return changed;
    }

    /** 已发布范围回显：取该课程最近一次发布的「仅学习」任务 */
    public PublishScope publishScope(Long courseId) {
        Task task = taskMapper.selectOne(Wrappers.<Task>lambdaQuery()
                .eq(Task::getCourseId, courseId)
                .eq(Task::getTaskForm, "STUDY")
                .orderByDesc(Task::getId)
                .last("limit 1"));
        if (task == null) {
            return null;
        }
        List<TaskTarget> targets = targetMapper.selectList(Wrappers.<TaskTarget>lambdaQuery()
                .eq(TaskTarget::getTaskId, task.getId()));
        List<Long> deptIds = targets.stream().filter(target -> "DEPT".equals(target.getTargetType()))
                .map(TaskTarget::getTargetId).toList();
        List<Long> userIds = targets.stream().filter(target -> "USER".equals(target.getTargetType()))
                .map(TaskTarget::getTargetId).toList();
        return new PublishScope(task.getId(), task.getName(), task.getDeadlineAt(), deptIds, userIds);
    }

    /** 变更发布范围：重写对象 + 补发新增人员 + 移除不再覆盖的人（保留历史数据，状态置 REMOVED） */
    @Transactional
    public ScopeUpdateResult updateScope(Long taskId, Long courseId, String name, LocalDateTime deadlineAt,
                                         List<TargetDto> targets) {
        Task task = requireTask(taskId);
        if (courseId != null && !courseId.equals(task.getCourseId())) {
            throw new BizException(ErrorCode.STATE_CONFLICT, "任务与学习项目不匹配");
        }
        LocalDateTime deadline = deadlineAt == null ? task.getDeadlineAt() : deadlineAt;

        Task update = new Task();
        update.setId(taskId);
        update.setName(name == null || name.isBlank() ? task.getName() : name);
        update.setDeadlineAt(deadline);
        update.setUpdatedAt(LocalDateTime.now());
        taskMapper.updateById(update);
        assignmentMapper.update(null, Wrappers.<TaskAssignment>lambdaUpdate()
                .eq(TaskAssignment::getTaskId, taskId)
                .set(TaskAssignment::getDeadlineAt, deadline)
                .set(TaskAssignment::getUpdatedAt, LocalDateTime.now()));

        targetMapper.delete(Wrappers.<TaskTarget>lambdaQuery().eq(TaskTarget::getTaskId, taskId));
        Set<Long> desired = new LinkedHashSet<>();
        if (targets != null) {
            for (TargetDto dto : targets) {
                TaskTarget entity = new TaskTarget();
                entity.setTenantId(TenantContext.get());
                entity.setTaskId(taskId);
                entity.setTargetType(dto.type());
                entity.setTargetId(dto.id());
                targetMapper.insert(entity);
                desired.addAll(orgQueryService.expandUserIds(dto.type(), dto.id()));
            }
        }

        Task fresh = taskMapper.selectById(taskId);
        int added = insertAssignments(fresh, desired, deadline);

        int removed = 0;
        List<TaskAssignment> existing = assignmentMapper.selectList(Wrappers.<TaskAssignment>lambdaQuery()
                .eq(TaskAssignment::getTaskId, taskId));
        for (TaskAssignment assignment : existing) {
            if (!desired.contains(assignment.getAccountId()) && !"REMOVED".equals(assignment.getState())) {
                TaskAssignment mark = new TaskAssignment();
                mark.setId(assignment.getId());
                mark.setState("REMOVED");
                mark.setUpdatedAt(LocalDateTime.now());
                assignmentMapper.updateById(mark);
                removed++;
            }
        }

        Long aliveCount = assignmentMapper.selectCount(Wrappers.<TaskAssignment>lambdaQuery()
                .eq(TaskAssignment::getTaskId, taskId)
                .ne(TaskAssignment::getState, "REMOVED"));
        int total = aliveCount == null ? 0 : aliveCount.intValue();
        Task countUpdate = new Task();
        countUpdate.setId(taskId);
        countUpdate.setTotalCount(total);
        taskMapper.updateById(countUpdate);

        log.info("task scope updated taskId={} added={} removed={} total={}", taskId, added, removed, total);
        return new ScopeUpdateResult(added, removed, total);
    }

    public record PublishScope(Long taskId, String name, LocalDateTime deadlineAt,
                               List<Long> deptIds, List<Long> userIds) {
    }

    public record ScopeUpdateResult(int added, int removed, int total) {
    }

    private Set<Long> resolveTargets(Long taskId) {
        List<TaskTarget> targets = targetMapper.selectList(
                Wrappers.<TaskTarget>lambdaQuery().eq(TaskTarget::getTaskId, taskId));
        Set<Long> accountIds = new LinkedHashSet<>();
        for (TaskTarget target : targets) {
            accountIds.addAll(orgQueryService.expandUserIds(target.getTargetType(), target.getTargetId()));
        }
        return accountIds;
    }

    private int insertAssignments(Task task, Set<Long> accountIds, LocalDateTime deadline) {
        if (accountIds.isEmpty()) {
            return 0;
        }
        Set<Long> existing = assignmentMapper.selectList(Wrappers.<TaskAssignment>lambdaQuery()
                        .eq(TaskAssignment::getTaskId, task.getId())
                        .select(TaskAssignment::getAccountId))
                .stream().map(TaskAssignment::getAccountId).collect(Collectors.toSet());

        int inserted = 0;
        int batch = 0;
        List<TaskAssignment> buffer = new ArrayList<>(500);
        for (Long accountId : accountIds) {
            if (existing.contains(accountId)) {
                continue;
            }
            TaskAssignment assignment = new TaskAssignment();
            assignment.setTenantId(TenantContext.get());
            assignment.setTaskId(task.getId());
            assignment.setAccountId(accountId);
            assignment.setState("NOT_STARTED");
            assignment.setProgressPct(BigDecimal.ZERO);
            assignment.setStudySec(0);
            assignment.setExamPassed(0);
            assignment.setExamAttemptCount(0);
            assignment.setDeadlineAt(deadline);
            assignment.setCreatedAt(LocalDateTime.now());
            assignment.setUpdatedAt(LocalDateTime.now());
            buffer.add(assignment);
            if (buffer.size() >= 500) {
                inserted += flush(buffer, task);
                batch++;
            }
        }
        if (!buffer.isEmpty()) {
            inserted += flush(buffer, task);
            batch++;
        }
        log.info("task assignment inserted taskId={} inserted={} batches={}", task.getId(), inserted, batch);
        return inserted;
    }

    private int flush(List<TaskAssignment> buffer, Task task) {
        int count = 0;
        for (TaskAssignment assignment : buffer) {
            assignmentMapper.insert(assignment);
            outboxRecorder.record("task.assigned", "assignment:" + assignment.getId(), Map.of(
                    "assignmentId", assignment.getId(),
                    "taskId", task.getId(),
                    "accountId", assignment.getAccountId(),
                    "taskName", task.getName(),
                    "deadline", task.getDeadlineAt() == null ? "-" : task.getDeadlineAt().format(DATE_FMT)));
            count++;
        }
        buffer.clear();
        return count;
    }

    private long countAssignments(Long taskId) {
        Long count = assignmentMapper.selectCount(Wrappers.<TaskAssignment>lambdaQuery()
                .eq(TaskAssignment::getTaskId, taskId));
        return count == null ? 0 : count;
    }

    private Task requireTask(Long taskId) {
        Task task = taskMapper.selectById(taskId);
        if (task == null) {
            throw new BizException(ErrorCode.NOT_FOUND, "任务不存在");
        }
        return task;
    }

    private String csv(String value) {
        if (value == null) {
            return "";
        }
        return value.contains(",") || value.contains("\"") ? "\"" + value.replace("\"", "\"\"") + "\"" : value;
    }

    public record TargetDto(String type, Long id) {
    }

    public record CreateTaskCommand(String name, String bizLine, String taskForm, Long courseId, Long paperId,
                                    Integer courseCompletionPct, String mode, LocalDateTime startAt,
                                    LocalDateTime deadlineAt, Integer allowOverdue, List<TargetDto> targets) {
    }

    public record PublishResult(Long taskId, int inserted, long totalCount, String status) {
    }

    public record TaskDetail(Task task, List<TaskTarget> targets) {
    }

    public record Stat(long total, long started, long completed, long notStarted, long overdue,
                       BigDecimal completionRate, BigDecimal avgScore, BigDecimal avgStudyMinutes) {
    }
}
