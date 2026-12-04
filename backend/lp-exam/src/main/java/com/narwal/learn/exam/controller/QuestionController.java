package com.narwal.learn.exam.controller;

import com.baomidou.mybatisplus.core.metadata.IPage;
import com.narwal.learn.common.api.PageResult;
import com.narwal.learn.common.api.Result;
import com.narwal.learn.common.security.RequirePerm;
import com.narwal.learn.exam.entity.Question;
import com.narwal.learn.exam.service.QuestionGenerationService;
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
    private final QuestionGenerationService generationService;

    public QuestionController(QuestionService questionService, QuestionGenerationService generationService) {
        this.questionService = questionService;
        this.generationService = generationService;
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

    /** 基于资源库内容自动生成题目（默认 10 单选 + 10 多选 + 5 判断） */
    @PostMapping("/generate")
    @RequirePerm("question:manage")
    public Result<List<QuestionGenerationService.GeneratedQuestion>> generate(
            @RequestBody GenerateRequest request) {
        return Result.ok(generationService.generate(request.toCommand()));
    }

    /** 删除后补一道同题型题目 */
    @PostMapping("/generate/one")
    @RequirePerm("question:manage")
    public Result<QuestionGenerationService.GeneratedQuestion> generateOne(
            @RequestBody GenerateOneRequest request) {
        return Result.ok(generationService.generateOne(request.toCommand(), request.type()));
    }

    @DeleteMapping("/{id}")
    @RequirePerm("question:manage")
    public Result<Void> delete(@PathVariable Long id) {
        questionService.delete(id);
        return Result.ok();
    }

    /** Excel 导入的结构化等价入口：前端解析 Excel 后按行提交 */
    @PostMapping("/import")
    @RequirePerm("question:manage")
    public Result<QuestionService.ImportResult> importQuestions(
            @RequestBody List<QuestionService.QuestionCommand> rows) {
        return Result.ok(questionService.importBatch(rows));
    }

    public record GenerateRequest(Long bankId, Long courseId, List<Long> assetIds, String difficulty,
                                  Integer singleCount, Integer multiCount, Integer judgeCount,
                                  List<Long> deptIds, List<Long> tagIds, List<Long> accountIds) {
        QuestionGenerationService.GenerateCommand toCommand() {
            return new QuestionGenerationService.GenerateCommand(bankId, courseId, assetIds, difficulty,
                    singleCount == null ? 10 : singleCount,
                    multiCount == null ? 10 : multiCount,
                    judgeCount == null ? 5 : judgeCount,
                    scopeJson(deptIds, tagIds, accountIds));
        }
    }

    public record GenerateOneRequest(String type, Long bankId, Long courseId, List<Long> assetIds,
                                     String difficulty, List<Long> deptIds, List<Long> tagIds,
                                     List<Long> accountIds) {
        QuestionGenerationService.GenerateCommand toCommand() {
            return new QuestionGenerationService.GenerateCommand(bankId, courseId, assetIds, difficulty,
                    0, 0, 0, scopeJson(deptIds, tagIds, accountIds));
        }
    }

    private static String scopeJson(List<Long> deptIds, List<Long> tagIds, List<Long> accountIds) {
        return "{\"deptIds\":%s,\"tagIds\":%s,\"accountIds\":%s}".formatted(
                deptIds == null ? "[]" : deptIds.toString(),
                tagIds == null ? "[]" : tagIds.toString(),
                accountIds == null ? "[]" : accountIds.toString());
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
