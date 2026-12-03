package com.narwal.learn.task.controller;

import com.narwal.learn.common.api.Result;
import com.narwal.learn.task.service.StudyService;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** 学习心跳（方案 4.5.1）：每 15s 一次，写压力先落 Redis 聚合，本地实现直落库。 */
@RestController
@RequestMapping("/api/v1/study")
public class StudyController {

    private final StudyService studyService;

    public StudyController(StudyService studyService) {
        this.studyService = studyService;
    }

    @PostMapping("/heartbeat")
    public Result<StudyService.HeartbeatResult> heartbeat(@RequestBody StudyService.HeartbeatCommand command) {
        return Result.ok(studyService.heartbeat(command));
    }
}
