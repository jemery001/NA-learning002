package com.narwal.learn.exam.controller;

import com.baomidou.mybatisplus.core.metadata.IPage;
import com.narwal.learn.common.api.PageResult;
import com.narwal.learn.common.api.Result;
import com.narwal.learn.common.security.RequirePerm;
import com.narwal.learn.exam.entity.Paper;
import com.narwal.learn.exam.entity.PaperVersion;
import com.narwal.learn.exam.service.PaperService;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** 试卷与组卷接口（FR-EXAM-01/02）。 */
@RestController
@RequestMapping("/api/v1/papers")
public class PaperController {

    private final PaperService paperService;

    public PaperController(PaperService paperService) {
        this.paperService = paperService;
    }

    @GetMapping
    @RequirePerm({"paper:manage", "task:manage"})
    public Result<PageResult<Paper>> page(@RequestParam(required = false) String keyword,
                                          @RequestParam(defaultValue = "1") long pageNum,
                                          @RequestParam(defaultValue = "20") long pageSize) {
        IPage<Paper> page = paperService.page(keyword, pageNum, pageSize);
        return Result.ok(PageResult.of(page.getRecords(), page.getTotal(), pageNum, pageSize));
    }

    @PostMapping
    @RequirePerm("paper:manage")
    public Result<Paper> create(@RequestBody PaperService.PaperCommand command) {
        return Result.ok(paperService.create(command));
    }

    @PutMapping("/{id}")
    @RequirePerm("paper:manage")
    public Result<PaperVersion> edit(@PathVariable Long id, @RequestBody PaperService.PaperCommand command) {
        return Result.ok(paperService.edit(id, command));
    }

    @PostMapping("/{id}/publish")
    @RequirePerm("paper:manage")
    public Result<PaperVersion> publish(@PathVariable Long id) {
        return Result.ok(paperService.publish(id));
    }

    @GetMapping("/{id}")
    @RequirePerm({"paper:manage", "task:manage"})
    public Result<PaperService.PaperDetail> detail(@PathVariable Long id) {
        return Result.ok(paperService.detail(id));
    }

    @GetMapping("/{id}/versions")
    @RequirePerm("paper:manage")
    public Result<List<PaperVersion>> versions(@PathVariable Long id) {
        return Result.ok(paperService.versions(id));
    }

    /** 预览：随机组卷试抽，校验规则可抽出足量题目 */
    @PostMapping("/{id}/preview")
    @RequirePerm("paper:manage")
    public Result<List<PaperService.SnapshotQuestion>> preview(@PathVariable Long id) {
        return Result.ok(paperService.preview(id));
    }
}
