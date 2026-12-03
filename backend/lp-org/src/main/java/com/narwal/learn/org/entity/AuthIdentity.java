package com.narwal.learn.org.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

@Data
@TableName("auth_identity")
public class AuthIdentity {
    @TableId(type = IdType.AUTO)
    private Long id;
    private Long tenantId;
    private Long accountId;
    /** DINGTALK / MOBILE / WECHAT */
    private String type;
    private String identifier;
    private String extra;
    private Integer verified;
    private java.time.LocalDateTime createdAt;
}
