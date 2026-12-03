package com.narwal.learn.notify.listener;

import com.narwal.learn.infra.event.DomainEvent;
import com.narwal.learn.infra.event.IdempotentConsumer;
import com.narwal.learn.notify.service.NotifyService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

import java.util.HashMap;
import java.util.Map;

/**
 * 通知消费者：监听 task.assigned / task.urged，按 (consumerName, eventId) 幂等。
 * 下发与通知解耦——通知失败可单独重试，不影响任务可用（方案 4.7）。
 */
@Slf4j
@Component
public class NotifyEventListener {

    private static final String CONSUMER = "notify-consumer";

    private final NotifyService notifyService;
    private final IdempotentConsumer idempotentConsumer;

    public NotifyEventListener(NotifyService notifyService, IdempotentConsumer idempotentConsumer) {
        this.notifyService = notifyService;
        this.idempotentConsumer = idempotentConsumer;
    }

    @EventListener
    public void onEvent(DomainEvent event) {
        if (!event.is("task.assigned") && !event.is("task.urged")) {
            return;
        }
        if (!idempotentConsumer.tryAcquire(CONSUMER, event.getEventId())) {
            log.info("duplicate event ignored consumer={} eventId={}", CONSUMER, event.getEventId());
            return;
        }
        Payload payload = event.payloadAs(Payload.class);
        Map<String, String> vars = new HashMap<>();
        vars.put("taskName", payload.taskName());
        vars.put("deadline", payload.deadline() == null ? "-" : payload.deadline());
        vars.put("progress", payload.progress() == null ? "0" : String.valueOf(payload.progress()));
        String template = event.is("task.assigned") ? "TASK_ASSIGNED" : "TASK_URGE";
        Map<String, String> result = notifyService.send(template, payload.accountId(), vars,
                "assignment:" + payload.assignmentId());
        log.info("notify dispatched event={} accountId={} result={}", event.getEventName(), payload.accountId(), result);
    }

    public record Payload(Long taskId, Long assignmentId, Long accountId, String taskName, String deadline,
                          Integer progress) {
    }
}
