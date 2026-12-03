package com.narwal.learn.org.controller;

import com.narwal.learn.common.api.Result;
import com.narwal.learn.common.security.RequirePerm;
import com.narwal.learn.org.entity.OrgDept;
import com.narwal.learn.org.entity.UserTag;
import com.narwal.learn.org.service.DeptService;
import com.narwal.learn.org.service.TagService;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** 组织树与标签。 */
@RestController
@RequestMapping("/api/v1")
public class OrgController {

    private final DeptService deptService;
    private final TagService tagService;

    public OrgController(DeptService deptService, TagService tagService) {
        this.deptService = deptService;
        this.tagService = tagService;
    }

    @GetMapping("/depts")
    public Result<List<OrgDept>> depts() {
        return Result.ok(deptService.listAll());
    }

    @PostMapping("/depts")
    @RequirePerm("org:manage")
    public Result<OrgDept> createDept(@RequestBody CreateDeptRequest request) {
        return Result.ok(deptService.create(request.parentId(), request.name(), request.source()));
    }

    @GetMapping("/tags")
    public Result<List<TagView>> tags() {
        return Result.ok(tagService.list().stream()
                .map(tag -> new TagView(tag.getId(), tag.getName(), tag.getCategory(), tagService.memberCount(tag.getId())))
                .toList());
    }

    @PostMapping("/tags")
    @RequirePerm("org:manage")
    public Result<UserTag> createTag(@RequestBody CreateTagRequest request) {
        return Result.ok(tagService.create(request.name(), request.category()));
    }

    @PostMapping("/tags/{id}/members")
    @RequirePerm("org:manage")
    public Result<Void> addMembers(@PathVariable Long id, @RequestBody List<Long> accountIds) {
        tagService.addMembers(id, accountIds);
        return Result.ok();
    }

    public record CreateDeptRequest(Long parentId, String name, String source) {
    }

    public record CreateTagRequest(String name, String category) {
    }

    public record TagView(Long id, String name, String category, long memberCount) {
    }
}
