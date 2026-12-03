package com.narwal.learn.infra.event;

import com.narwal.learn.common.tenant.TenantContext;
import com.narwal.learn.common.util.Json;
import com.narwal.learn.common.util.Ulid;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;

/**
 * 事件记录器：必须在业务事务内调用，与业务事实同生共死。
 * 直接投 MQ 会在「事务已提交、消息未发出」窗口永久丢事件（ADR-09）。
 */
@Component
public class OutboxRecorder {

    private final OutboxEventMapper outboxEventMapper;

    public OutboxRecorder(OutboxEventMapper outboxEventMapper) {
        this.outboxEventMapper = outboxEventMapper;
    }

    public String record(String eventName, String aggregateId, Object payload) {
        OutboxEvent event = new OutboxEvent();
        event.setEventId(Ulid.eventId());
        event.setEventName(eventName);
        event.setAggregateId(aggregateId);
        event.setTenantId(TenantContext.get());
        event.setTopic(topicOf(eventName));
        event.setPayload(Json.write(payload));
        event.setSchemaVersion(1);
        event.setRetryCount(0);
        event.setCreatedAt(LocalDateTime.now());
        outboxEventMapper.insert(event);
        return event.getEventId();
    }

    /** 按 domain 前缀分 topic，消费方可按 exam.* 独立订阅 */
    private String topicOf(String eventName) {
        int idx = eventName.indexOf('.');
        return idx > 0 ? eventName.substring(0, idx) : eventName;
    }
}
