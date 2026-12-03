package com.narwal.learn.exam.listener;

import com.narwal.learn.exam.service.ExamService;
import com.narwal.learn.infra.event.DomainEvent;
import com.narwal.learn.infra.event.IdempotentConsumer;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

/**
 * 判分消费者：exam.submitted → 异步判分（ADR-06）。
 * 交卷接口不等待判分，200 QPS 突发下不会因长事务丢卷。
 */
@Slf4j
@Component
public class GradingListener {

    private static final String CONSUMER = "exam-grading-consumer";

    private final ExamService examService;
    private final IdempotentConsumer idempotentConsumer;

    public GradingListener(ExamService examService, IdempotentConsumer idempotentConsumer) {
        this.examService = examService;
        this.idempotentConsumer = idempotentConsumer;
    }

    @EventListener
    public void onEvent(DomainEvent event) {
        if (!event.is("exam.submitted")) {
            return;
        }
        if (!idempotentConsumer.tryAcquire(CONSUMER, event.getEventId())) {
            log.info("duplicate exam.submitted ignored eventId={}", event.getEventId());
            return;
        }
        Payload payload = event.payloadAs(Payload.class);
        try {
            examService.grade(payload.attemptId());
        } catch (Exception e) {
            // 判分失败保留 SUBMITTED 状态，由重试任务补偿
            log.error("grading failed attemptId={}", payload.attemptId(), e);
        }
    }

    public record Payload(Long attemptId, Long assignmentId) {
    }
}
