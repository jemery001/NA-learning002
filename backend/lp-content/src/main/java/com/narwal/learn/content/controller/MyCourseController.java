package com.narwal.learn.content.controller;

import com.narwal.learn.common.api.Result;
import com.narwal.learn.content.service.CourseService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** 学员端课程目录（无需管理权限）：仅返回已发布课程 */
@RestController
@RequestMapping("/api/v1/my/courses")
public class MyCourseController {

    private final CourseService courseService;

    public MyCourseController(CourseService courseService) {
        this.courseService = courseService;
    }

    @GetMapping
    public Result<List<CourseService.MyCourseView>> list() {
        return Result.ok(courseService.listPublished());
    }

    @GetMapping("/{courseId}")
    public Result<CourseService.MyCourseDetail> detail(@PathVariable Long courseId) {
        return Result.ok(courseService.publishedDetail(courseId));
    }
}
