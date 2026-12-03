package com.narwal.learn.notify.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

@Data
@TableName("notify_record")
public class NotifyRecord {
    @TableId(type = IdType.AUTO)
    private Long id;
    private Long tenantId;
    private String templateCode;
    private String channel;
    private Long accountId;
    private String phoneMasked;
    private String title;
    private String content;
    /** PENDING / SENT / FAILED / DEGRADED */
    private String status;
    private String errorMsg;
    private String externalId;
    private String bizKey;
    private java.time.LocalDateTime createdAt;
}
