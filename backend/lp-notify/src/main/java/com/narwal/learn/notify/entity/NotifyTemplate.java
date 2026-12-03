package com.narwal.learn.notify.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

@Data
@TableName("notify_template")
public class NotifyTemplate {
    @TableId(type = IdType.AUTO)
    private Long id;
    private Long tenantId;
    private String code;
    /** DINGTALK / SMS / INBOX */
    private String channel;
    private String titleTpl;
    private String bodyTpl;
    private Integer enabled;
    private java.time.LocalDateTime createdAt;
}
