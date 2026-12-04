package com.narwal.learn.task.controller;

import com.baomidou.mybatisplus.core.metadata.IPage;
import com.narwal.learn.common.api.PageResult;
import com.narwal.learn.common.api.Result;
import com.narwal.learn.common.security.RequirePerm;
import com.narwal.learn.org.api.OrgQueryService;
import com.narwal.learn.task.entity.Task;
import com.narwal.learn.task.entity.TaskAssignment;
import com.narwal.learn.task.service.TaskService;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.List;

/** 管理端任务接口（方案设计 6.2）。 */
@RestController
@RequestMapping("/api/v1/tasks")
public class TaskController {

    private final TaskService taskService;
    private final OrgQueryService orgQueryService;

    public TaskController(TaskService taskService, OrgQueryService orgQueryService) {
        this.taskService = taskService;
        this.orgQueryService = orgQueryService;
    }

    /** 已发布范围回显：学习项目编辑/再次发布时带上现有对象 */
    @GetMapping("/publish-scope")
    @RequirePerm({"course:manage", "task:manage"})
    public Result<TaskService.PublishScope> publishScope(@RequestParam Long courseId) {
        return Result.ok(taskService.publishScope(courseId));
    }

    @GetMapping
    @RequirePerm({"task:manage", "report:view", "report:view:all"})
    public Result<PageResult<Task>> page(@RequestParam(required = false) String keyword,
                                         @RequestParam(required = false) String status,
                                         @RequestParam(defaultValue = "1") long pageNum,
                                         @RequestParam(defaultValue = "20") long pageSize) {
        IPage<Task> page = taskService.page(keyword, status, pageNum, pageSize);
        return Result.ok(PageResult.of(page.getRecords(), page.getTotal(), pageNum, pageSize));
    }

    @PostMapping
    @RequirePerm("task:manage")
    public Result<Task> create(@RequestBody TaskService.CreateTaskCommand command) {
        return Result.ok(taskService.create(command));
    }

    @GetMapping("/{id}")
    @RequirePerm({"task:manage", "report:view", "report:view:all"})
    public Result<TaskService.TaskDetail> detail(@PathVariable Long id) {
        return Result.ok(taskService.detail(id));
    }

    /** 下发（异步语义：一期同步执行分片写入，接口保持 jobId 形态便于后续切换） */
    @PostMapping("/{id}/publish")
    @RequirePerm("task:manage")
    public Result<TaskService.PublishResult> publish(@PathVariable Long id) {
        return Result.ok(taskService.publish(id));
    }

    @PostMapping("/{id}/assignments")
    @RequirePerm("task:manage")
    public Result<TaskService.PublishResult> addTargets(@PathVariable Long id,
                                                        @RequestBody List<TaskService.TargetDto> targets) {
        return Result.ok(taskService.addTargets(id, targets));
    }

    @GetMapping("/{id}/assignments")
    @RequirePerm({"task:manage", "report:view", "report:view:all"})
    public Result<PageResult<AssignmentView>> assignments(@PathVariable Long id,
                                                          @RequestParam(required = false) String state,
                                                          @RequestParam(defaultValue = "1") long pageNum,
                                                          @RequestParam(defaultValue = "20") long pageSize) {
        IPage<TaskAssignment> page = taskService.assignments(id, state, pageNum, pageSize);
        var briefs = orgQueryService.listBriefs(page.getRecords().stream()
                .map(TaskAssignment::getAccountId).toList()).stream()
                .collect(java.util.stream.Collectors.toMap(OrgQueryService.AccountBrief::id, b -> b));
        var views = page.getRecords().stream().map(a -> {
            var brief = briefs.get(a.getAccountId());
            return new AssignmentView(a, brief == null ? null : brief.name(),
                    brief == null ? null : brief.mobileMasked());
        }).toList();
        return Result.ok(PageResult.of(views, page.getTotal(), pageNum, pageSize));
    }

    @GetMapping("/{id}/stat")
    @RequirePerm({"task:manage", "report:view", "report:view:all"})
    public Result<TaskService.Stat> stat(@PathVariable Long id) {
        return Result.ok(taskService.stat(id));
    }

    @PostMapping("/{id}/urge")
    @RequirePerm("task:manage")
    public Result<java.util.Map<String, Object>> urge(@PathVariable Long id) {
        int count = taskService.urge(id);
        return Result.ok(java.util.Map.of("urged", count));
    }

    @PatchMapping("/{id}/deadline")
    @RequirePerm("task:manage")
    public Result<Void> updateDeadline(@PathVariable Long id,
                                       @RequestBody DeadlineRequest request) {
        taskService.updateDeadline(id, request.deadlineAt());
        return Result.ok();
    }

    @PostMapping("/{id}/copy")
    @RequirePerm("task:manage")
    public Result<Task> copy(@PathVariable Long id) {
        return Result.ok(taskService.copy(id));
    }

    @GetMapping(value = "/{id}/export", produces = "text/csv;charset=UTF-8")
    @RequirePerm({"task:manage", "report:view", "report:view:all"})
    public ResponseEntity<byte[]> export(@PathVariable Long id) {
        String csv = taskService.exportCsv(id);
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType("text/csv;charset=UTF-8"))
                .header("Content-Disposition", "attachment; filename=task-%d.csv".formatted(id))
                .body(csv.getBytes(java.nio.charset.StandardCharsets.UTF_8));
    }

    public record DeadlineRequest(@DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime deadlineAt) {
    }

    public record AssignmentView(TaskAssignment assignment, String accountName, String mobileMasked) {
    }
}
