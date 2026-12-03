package com.narwal.learn.exam.controller;

import com.baomidou.mybatisplus.core.metadata.IPage;
import com.narwal.learn.common.api.PageResult;
import com.narwal.learn.common.api.Result;
import com.narwal.learn.common.security.RequirePerm;
import com.narwal.learn.exam.entity.Question;
import com.narwal.learn.exam.service.QuestionService;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** 题库接口（FR-QB-01~05）。 */
@RestController
@RequestMapping("/api/v1/questions")
public class QuestionController {

    private final QuestionService questionService;

    public QuestionController(QuestionService questionService) {
        this.questionService = questionService;
    }

    @GetMapping
    @RequirePerm({"question:manage", "paper:manage"})
    public Result<PageResult<Question>> page(@RequestParam(required = false) Long bankId,
                                             @RequestParam(required = false) String type,
                                             @RequestParam(required = false) String keyword,
                                             @RequestParam(defaultValue = "1") long pageNum,
                                             @RequestParam(defaultValue = "20") long pageSize) {
        IPage<Question> page = questionService.page(bankId, type, keyword, pageNum, pageSize);
        return Result.ok(PageResult.of(page.getRecords(), page.getTotal(), pageNum, pageSize));
    }

    @PostMapping
    @RequirePerm("question:manage")
    public Result<Question> create(@RequestBody QuestionService.QuestionCommand command) {
        return Result.ok(questionService.create(command));
    }

    @PutMapping("/{id}")
    @RequirePerm("question:manage")
    public Result<Question> update(@PathVariable Long id, @RequestBody QuestionService.QuestionCommand command) {
        return Result.ok(questionService.update(id, command));
    }

    @GetMapping("/{id}")
    @RequirePerm({"question:manage", "paper:manage"})
    public Result<QuestionService.QuestionDetail> detail(@PathVariable Long id) {
        return Result.ok(questionService.detail(id));
    }

    /** Excel 导入的结构化等价入口：前端解析 Excel 后按行提交 */
    @PostMapping("/import")
    @RequirePerm("question:manage")
    public Result<QuestionService.ImportResult> importQuestions(
            @RequestBody List<QuestionService.QuestionCommand> rows) {
        return Result.ok(questionService.importBatch(rows));
    }

    @GetMapping(value = "/export", produces = "text/csv;charset=UTF-8")
    @RequirePerm("question:manage")
    public ResponseEntity<byte[]> export(@RequestParam(required = false) Long bankId) {
        String csv = questionService.exportCsv(bankId);
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType("text/csv;charset=UTF-8"))
                .header("Content-Disposition", "attachment; filename=questions.csv")
                .body(csv.getBytes(java.nio.charset.StandardCharsets.UTF_8));
    }
}
