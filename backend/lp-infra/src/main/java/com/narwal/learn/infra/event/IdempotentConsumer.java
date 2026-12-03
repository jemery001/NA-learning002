package com.narwal.learn.infra.event;

import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;

/** 消费端幂等：唯一索引 (consumer_name, event_id)，重复投递时 insert 失败即跳过。 */
@Component
public class IdempotentConsumer {

    private final ConsumerOffsetMapper mapper;

    public IdempotentConsumer(ConsumerOffsetMapper mapper) {
        this.mapper = mapper;
    }

    /** @return true 表示首次消费，false 表示重复投递 */
    public boolean tryAcquire(String consumerName, String eventId) {
        ConsumerOffset offset = new ConsumerOffset();
        offset.setConsumerName(consumerName);
        offset.setEventId(eventId);
        offset.setConsumedAt(LocalDateTime.now());
        try {
            mapper.insert(offset);
            return true;
        } catch (DuplicateKeyException e) {
            return false;
        }
    }
}
