package com.narwal.learn.task.listener;

import com.narwal.learn.infra.event.DomainEvent;
import com.narwal.learn.infra.event.IdempotentConsumer;
import com.narwal.learn.task.entity.TaskAssignment;
import com.narwal.learn.task.mapper.TaskAssignmentMapper;
import com.narwal.learn.task.service.CompletionService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/**
 * 成绩回写消费者：exam.scored → 更新任务实例成绩 → 重新判定完成（BR-02）。
 * 任务模块不依赖 exam 模块，靠事件解耦。
 */
@Slf4j
@Component
public class ExamScoredListener {

    private static final String CONSUMER = "task-exam-scored-consumer";

    private final TaskAssignmentMapper assignmentMapper;
    private final CompletionService completionService;
    private final IdempotentConsumer idempotentConsumer;

    public ExamScoredListener(TaskAssignmentMapper assignmentMapper, CompletionService completionService,
                              IdempotentConsumer idempotentConsumer) {
        this.assignmentMapper = assignmentMapper;
        this.completionService = completionService;
        this.idempotentConsumer = idempotentConsumer;
    }

    @EventListener
    public void onEvent(DomainEvent event) {
        if (!event.is("exam.scored")) {
            return;
        }
        if (!idempotentConsumer.tryAcquire(CONSUMER, event.getEventId())) {
            return;
        }
        Payload payload = event.payloadAs(Payload.class);
        TaskAssignment assignment = assignmentMapper.selectById(payload.assignmentId());
        if (assignment == null) {
            return;
        }
        TaskAssignment update = new TaskAssignment();
        update.setId(payload.assignmentId());
        update.setExamBestScore(payload.bestScore() == null ? assignment.getExamBestScore() : payload.bestScore());
        update.setExamLastScore(payload.score() == null ? null : payload.score());
        update.setExamPassed(payload.passed() != null && payload.passed() ? 1 : 0);
        update.setExamAttemptCount(payload.attemptCount());
        update.setUpdatedAt(LocalDateTime.now());
        assignmentMapper.updateById(update);

        completionService.evaluate(payload.assignmentId());
        log.info("exam score written back assignmentId={} score={} passed={}",
                payload.assignmentId(), payload.score(), payload.passed());
    }

    public record Payload(Long attemptId, Long assignmentId, Long accountId, BigDecimal score, Boolean passed,
                          BigDecimal bestScore, Integer attemptCount) {
    }
}
