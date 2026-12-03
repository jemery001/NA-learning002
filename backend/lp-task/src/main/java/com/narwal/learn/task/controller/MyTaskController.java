package com.narwal.learn.task.controller;

import com.baomidou.mybatisplus.core.metadata.IPage;
import com.narwal.learn.common.api.PageResult;
import com.narwal.learn.common.api.Result;
import com.narwal.learn.task.service.StudyService;
import org.springframework.web.bind.annotation.*;

/** 学员端接口（H5 全功能，FR-H5-01）。 */
@RestController
@RequestMapping("/api/v1/my/tasks")
public class MyTaskController {

    private final StudyService studyService;

    public MyTaskController(StudyService studyService) {
        this.studyService = studyService;
    }

    @GetMapping
    public Result<PageResult<StudyService.MyTask>> myTasks(@RequestParam(required = false) String state,
                                                           @RequestParam(defaultValue = "1") long pageNum,
                                                           @RequestParam(defaultValue = "20") long pageSize) {
        IPage<StudyService.MyTask> page = studyService.myTasks(state, pageNum, pageSize);
        return Result.ok(PageResult.of(page.getRecords(), page.getTotal(), pageNum, pageSize));
    }

    @PostMapping("/{assignmentId}/enter")
    public Result<StudyService.EnterResult> enter(@PathVariable Long assignmentId) {
        return Result.ok(studyService.enter(assignmentId));
    }

    @GetMapping("/{assignmentId}/outline")
    public Result<StudyService.OutlineResult> outline(@PathVariable Long assignmentId) {
        return Result.ok(studyService.outline(assignmentId));
    }
}
