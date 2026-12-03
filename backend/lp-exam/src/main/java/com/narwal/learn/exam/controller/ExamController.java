package com.narwal.learn.exam.controller;

import com.narwal.learn.common.api.Result;
import com.narwal.learn.common.security.RequirePerm;
import com.narwal.learn.exam.service.ExamService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.List;

/** 考试接口（方案设计 6.2 学员端）。 */
@RestController
@RequestMapping("/api/v1/exam/attempts")
public class ExamController {

    private final ExamService examService;

    public ExamController(ExamService examService) {
        this.examService = examService;
    }

    @PostMapping
    public Result<ExamService.AttemptView> start(@RequestBody StartRequest request, HttpServletRequest servletRequest) {
        return Result.ok(examService.start(request.assignmentId(), clientIp(servletRequest),
                servletRequest.getHeader("User-Agent")));
    }

    @GetMapping("/{id}")
    public Result<ExamService.AttemptView> get(@PathVariable Long id) {
        return Result.ok(examService.get(id));
    }

    @PostMapping("/{id}/answers")
    public Result<Void> saveAnswers(@PathVariable Long id, @RequestBody List<ExamService.AnswerItem> answers) {
        examService.saveAnswers(id, answers);
        return Result.ok();
    }

    @PostMapping("/{id}/submit")
    public Result<ExamService.SubmitResult> submit(@PathVariable Long id,
                                                   @RequestBody(required = false) SubmitRequest request) {
        return Result.ok(examService.submit(id, request == null ? 0 : request.switchCount()));
    }

    @GetMapping("/{id}/result")
    public Result<ExamService.ResultView> result(@PathVariable Long id) {
        return Result.ok(examService.result(id));
    }

    @PostMapping("/{id}/review")
    @RequirePerm("review:grade")
    public Result<Void> review(@PathVariable Long id, @RequestBody ReviewRequest request) {
        examService.review(id, request.questionId(), request.score(), request.comment());
        return Result.ok();
    }

    private String clientIp(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        return forwarded != null && !forwarded.isBlank() ? forwarded.split(",")[0].trim() : request.getRemoteAddr();
    }

    public record StartRequest(Long assignmentId) {
    }

    public record SubmitRequest(Integer switchCount) {
    }

    public record ReviewRequest(Long questionId, BigDecimal score, String comment) {
    }
}
