package com.narwal.learn.sys.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

@Data
@TableName("sys_error_log")
public class SysErrorLog {
    @TableId(type = IdType.AUTO)
    private Long id;
    private String traceId;
    private java.time.LocalDateTime occurredAt;
    private String level;
    private String source;
    private Long tenantId;
    private Long accountId;
    private String module;
    private String action;
    private String errorCode;
    private String errorType;
    private String message;
    private String stackText;
    private String fingerprint;
    private String requestUri;
    private String httpMethod;
    private String paramsMasked;
    private String clientIp;
    private String userAgent;
    private String appVersion;
    private String env;
    private Integer handled;
    private Long handledBy;
    private java.time.LocalDateTime createdAt;
}
