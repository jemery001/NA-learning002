package com.narwal.learn.stat.controller;

import com.narwal.learn.common.api.Result;
import com.narwal.learn.common.security.RequirePerm;
import com.narwal.learn.stat.service.ReportService;
import com.narwal.learn.task.entity.TaskAssignment;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** 报表接口（FR-RPT-01~06）。数据权限：培训管理员仅可见自己任务的数据，越权返回 403。 */
@RestController
@RequestMapping("/api/v1/reports")
public class ReportController {

    private final ReportService reportService;

    public ReportController(ReportService reportService) {
        this.reportService = reportService;
    }

    @GetMapping("/users/{accountId}")
    @RequirePerm({"report:view", "report:view:all"})
    public Result<ReportService.UserReport> userReport(@PathVariable Long accountId) {
        return Result.ok(reportService.userReport(accountId));
    }

    @GetMapping("/depts")
    @RequirePerm({"report:view", "report:view:all"})
    public Result<List<ReportService.DeptReport>> deptReport(@RequestParam Long taskId) {
        return Result.ok(reportService.deptReport(taskId));
    }

    @GetMapping("/tasks/{taskId}/assignments")
    @RequirePerm({"report:view", "report:view:all"})
    public Result<List<TaskAssignment>> taskAssignments(@PathVariable Long taskId) {
        return Result.ok(reportService.taskAssignments(taskId));
    }
}
