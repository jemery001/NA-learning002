package com.narwal.learn.infra.event;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

/** 事务内事件外发表（ADR-09）：与业务事实同事务写入，relay 异步发布。 */
@Data
@TableName("outbox_event")
public class OutboxEvent {

    @TableId(type = IdType.AUTO)
    private Long id;
    private String eventId;
    private String eventName;
    private String aggregateId;
    private Long tenantId;
    private String topic;
    private String payload;
    private Integer schemaVersion;
    private Integer retryCount;
    private LocalDateTime publishedAt;
    private LocalDateTime createdAt;
}
