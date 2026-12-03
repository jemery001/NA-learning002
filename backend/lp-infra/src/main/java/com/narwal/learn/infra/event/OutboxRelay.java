package com.narwal.learn.infra.event;

import com.narwal.learn.common.tenant.TenantContext;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.List;

/**
 * Outbox relay：定时扫描未发布事件并投递。
 * 一期用进程内事件总线替代 RocketMQ（换 MQ 只需替换 publish 方法），语义仍是「至少一次」。
 */
@Slf4j
@Component
public class OutboxRelay {

    private final OutboxEventMapper outboxEventMapper;
    private final ApplicationEventPublisher publisher;

    @Value("${learn.outbox.batch-size:500}")
    private int batchSize;

    @Value("${learn.outbox.max-retry:3}")
    private int maxRetry;

    public OutboxRelay(OutboxEventMapper outboxEventMapper, ApplicationEventPublisher publisher) {
        this.outboxEventMapper = outboxEventMapper;
        this.publisher = publisher;
    }

    @Scheduled(fixedDelayString = "${learn.outbox.relay-interval-ms:1000}")
    public void relay() {
        List<OutboxEvent> batch = outboxEventMapper.selectUnpublished(batchSize);
        for (OutboxEvent event : batch) {
            try {
                TenantContext.set(event.getTenantId());
                publisher.publishEvent(new DomainEvent(event.getEventId(), event.getEventName(),
                        event.getAggregateId(), event.getTenantId(), event.getSchemaVersion(), event.getPayload()));
                outboxEventMapper.markPublished(event.getId(), LocalDateTime.now());
            } catch (Exception e) {
                outboxEventMapper.incrRetry(event.getId());
                if (event.getRetryCount() != null && event.getRetryCount() + 1 >= maxRetry) {
                    log.error("outbox publish failed, moved to dead letter eventId={} name={}",
                            event.getEventId(), event.getEventName(), e);
                } else {
                    log.warn("outbox publish failed, will retry eventId={} name={}", event.getEventId(),
                            event.getEventName());
                }
            } finally {
                TenantContext.clear();
            }
        }
    }

    /** 单条立即投递（不落 outbox，仅用于埋点等允许丢失的事件） */
    public void publishNow(String eventName, String aggregateId, Object payload) {
        publisher.publishEvent(DomainEvent.of(eventName, aggregateId, payload));
    }
}
