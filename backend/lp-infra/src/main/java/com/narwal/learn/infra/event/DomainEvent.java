package com.narwal.learn.infra.event;

import com.narwal.learn.common.util.Json;
import com.narwal.learn.common.util.Ulid;
import lombok.Getter;
import org.springframework.context.ApplicationEvent;

/**
 * 领域事件信封（ADR-10）：eventId / eventName(domain.object.action) / schemaVersion / aggregateId。
 * 消费端按 (consumerName, eventId) 去重，允许重复投递但不允许丢。
 */
@Getter
public class DomainEvent extends ApplicationEvent {

    private final String eventId;
    private final String eventName;
    private final String aggregateId;
    private final Long tenantId;
    private final int schemaVersion;
    private final String payload;

    public DomainEvent(String eventId, String eventName, String aggregateId, Long tenantId,
                       int schemaVersion, String payload) {
        super(aggregateId);
        this.eventId = eventId;
        this.eventName = eventName;
        this.aggregateId = aggregateId;
        this.tenantId = tenantId;
        this.schemaVersion = schemaVersion;
        this.payload = payload;
    }

    public static DomainEvent of(String eventName, String aggregateId, Object payload) {
        return new DomainEvent(Ulid.eventId(), eventName, aggregateId, null, 1, Json.write(payload));
    }

    public <T> T payloadAs(Class<T> type) {
        return Json.read(payload, type);
    }

    public boolean is(String name) {
        return eventName.equals(name);
    }
}
