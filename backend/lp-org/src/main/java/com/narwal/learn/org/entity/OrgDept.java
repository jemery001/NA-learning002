package com.narwal.learn.org.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

@Data
@TableName("org_dept")
public class OrgDept {
    @TableId(type = IdType.AUTO)
    private Long id;
    private Long tenantId;
    private Long parentId;
    private String path;
    private String name;
    private String source;
    private Integer sortNo;
    private java.time.LocalDateTime createdAt;
    private java.time.LocalDateTime updatedAt;
}
