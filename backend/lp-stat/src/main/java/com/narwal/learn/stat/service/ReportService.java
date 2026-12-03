package com.narwal.learn.stat.service;

import com.narwal.learn.common.api.ErrorCode;
import com.narwal.learn.common.exception.BizException;
import com.narwal.learn.exam.entity.ExamAttempt;
import com.narwal.learn.exam.service.ExamService;
import com.narwal.learn.org.api.OrgQueryService;
import com.narwal.learn.task.entity.TaskAssignment;
import com.narwal.learn.task.service.TaskService;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.*;
import java.util.stream.Collectors;

/**
 * 报表（FR-RPT-01~03）：
 * 实时监控读任务实例表（延迟 ≤ 1 分钟）；T+1 精确报表由预聚合任务产出（一期用实时口径）。
 */
@Service
public class ReportService {

    private final TaskService taskService;
    private final ExamService examService;
    private final OrgQueryService orgQueryService;

    public ReportService(TaskService taskService, ExamService examService, OrgQueryService orgQueryService) {
        this.taskService = taskService;
        this.examService = examService;
        this.orgQueryService = orgQueryService;
    }

    /** 用户维度：全部任务完成情况 + 累计学时 + 考试记录 */
    public UserReport userReport(Long accountId) {
        OrgQueryService.AccountBrief account = orgQueryService.getBrief(accountId);
        if (account == null) {
            throw new BizException(ErrorCode.NOT_FOUND, "账号不存在");
        }
        List<TaskAssignment> assignments = taskService.assignmentsOf(accountId);
        Map<Long, String> names = taskService.taskNames(
                assignments.stream().map(TaskAssignment::getTaskId).collect(Collectors.toSet()));
        List<UserReportItem> items = new ArrayList<>();
        for (TaskAssignment assignment : assignments) {
            List<ExamAttempt> attempts = examService.attemptsOfAssignment(assignment.getId());
            items.add(new UserReportItem(assignment.getId(), assignment.getTaskId(),
                    names.getOrDefault(assignment.getTaskId(), ""),
                    assignment.getState(), assignment.getProgressPct(), assignment.getStudySec(),
                    assignment.getExamBestScore(), assignment.getExamPassed() != null && assignment.getExamPassed() == 1,
                    attempts.size()));
        }
        long completed = items.stream().filter(i -> "COMPLETED".equals(i.state())).count();
        int studyMinutes = items.stream().mapToInt(i -> i.studySec() == null ? 0 : i.studySec()).sum() / 60;
        return new UserReport(account.id(), account.name(), account.type(), items.size(), completed,
                studyMinutes, items);
    }

    /** 部门维度：按部门聚合完成率，支持逐级下钻（含子部门由前端按 deptId 过滤） */
    public List<DeptReport> deptReport(Long taskId) {
        List<TaskAssignment> assignments = taskService.assignmentsByTask(taskId);
        Map<Long, OrgQueryService.AccountBrief> briefs = orgQueryService
                .listBriefs(assignments.stream().map(TaskAssignment::getAccountId).collect(Collectors.toSet()))
                .stream().collect(Collectors.toMap(OrgQueryService.AccountBrief::id, b -> b));
        Map<Long, List<TaskAssignment>> byDept = assignments.stream()
                .filter(a -> briefs.get(a.getAccountId()) != null && briefs.get(a.getAccountId()).deptId() != null)
                .collect(Collectors.groupingBy(a -> briefs.get(a.getAccountId()).deptId()));
        List<DeptReport> reports = new ArrayList<>();
        byDept.forEach((deptId, list) -> {
            long total = list.stream().filter(a -> !"REMOVED".equals(a.getState())).count();
            long completed = list.stream().filter(a -> "COMPLETED".equals(a.getState())).count();
            double rate = total == 0 ? 0 : completed * 100.0 / total;
            reports.add(new DeptReport(deptId, total, completed,
                    BigDecimal.valueOf(rate).setScale(2, RoundingMode.HALF_UP)));
        });
        reports.sort(Comparator.comparing(DeptReport::deptId));
        return reports;
    }

    /** 任务维度的实例明细（复用任务服务的查询，供报表页下钻） */
    public List<TaskAssignment> taskAssignments(Long taskId) {
        return taskService.assignmentsByTask(taskId);
    }

    public record UserReportItem(Long assignmentId, Long taskId, String taskName, String state,
                                 BigDecimal progressPct, Integer studySec, BigDecimal examScore,
                                 boolean examPassed, int attemptCount) {
    }

    public record UserReport(Long accountId, String name, String type, int taskCount, long completedCount,
                             int studyMinutes, List<UserReportItem> items) {
    }

    public record DeptReport(Long deptId, long total, long completed, BigDecimal completionRate) {
    }
}
