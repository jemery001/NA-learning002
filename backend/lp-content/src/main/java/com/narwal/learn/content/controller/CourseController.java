package com.narwal.learn.content.controller;

import com.baomidou.mybatisplus.core.metadata.IPage;
import com.narwal.learn.common.api.PageResult;
import com.narwal.learn.common.api.Result;
import com.narwal.learn.common.security.RequirePerm;
import com.narwal.learn.content.api.ContentQueryService;
import com.narwal.learn.content.entity.Course;
import com.narwal.learn.content.entity.CourseVersion;
import com.narwal.learn.content.service.CourseService;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** 课程与版本接口（FR-CRS-01~06）。 */
@RestController
@RequestMapping("/api/v1/courses")
public class CourseController {

    private final CourseService courseService;

    public CourseController(CourseService courseService) {
        this.courseService = courseService;
    }

    @GetMapping
    public Result<PageResult<Course>> page(@RequestParam(required = false) String keyword,
                                           @RequestParam(required = false) String status,
                                           @RequestParam(defaultValue = "1") long pageNum,
                                           @RequestParam(defaultValue = "20") long pageSize) {
        IPage<Course> page = courseService.page(keyword, status, pageNum, pageSize);
        return Result.ok(PageResult.of(page.getRecords(), page.getTotal(), pageNum, pageSize));
    }

    @PostMapping
    @RequirePerm("course:manage")
    public Result<Course> create(@RequestBody CourseRequest request) {
        return Result.ok(courseService.create(request.title(), request.category(), request.chapters()));
    }

    @GetMapping("/{id}")
    public Result<CourseService.CourseDetail> detail(@PathVariable Long id) {
        return Result.ok(courseService.detail(id));
    }

    @PutMapping("/{id}")
    @RequirePerm("course:manage")
    public Result<CourseVersion> edit(@PathVariable Long id, @RequestBody CourseRequest request) {
        return Result.ok(courseService.edit(id, request.title(), request.category(), request.chapters()));
    }

    @PostMapping("/{id}/publish")
    @RequirePerm("course:manage")
    public Result<CourseVersion> publish(@PathVariable Long id) {
        return Result.ok(courseService.publish(id));
    }

    @PostMapping("/{id}/offline")
    @RequirePerm("course:manage")
    public Result<Void> offline(@PathVariable Long id) {
        courseService.offline(id);
        return Result.ok();
    }

    @PostMapping("/{id}/copy")
    @RequirePerm("course:manage")
    public Result<Course> copy(@PathVariable Long id) {
        return Result.ok(courseService.copy(id));
    }

    @GetMapping("/{id}/versions")
    public Result<List<CourseVersion>> versions(@PathVariable Long id) {
        return Result.ok(courseService.versions(id));
    }

    /** 预览指定版本大纲（不产生快照） */
    @GetMapping("/versions/{versionId}/outline")
    public Result<ContentQueryService.CourseOutline> outline(@PathVariable Long versionId) {
        return Result.ok(courseService.outline(versionId));
    }

    public record CourseRequest(String title, String category, List<CourseService.ChapterDto> chapters) {
    }
}
