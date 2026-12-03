package com.narwal.learn.org.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

@Data
@TableName("account")
public class Account {
    @TableId(type = IdType.AUTO)
    private Long id;
    private Long tenantId;
    private String userNo;
    private String name;
    /** INTERNAL / EXTERNAL */
    private String type;
    /** ACTIVE / DISABLED */
    private String status;
    private Long deptId;
    private String mobileMasked;
    private java.time.LocalDateTime createdAt;
    private java.time.LocalDateTime updatedAt;
}
