package com.narwal.learn.task.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

@Data
@TableName("assignment_snapshot")
public class AssignmentSnapshot {
    @TableId(type = IdType.AUTO)
    private Long id;
    private Long assignmentId;
    private Long courseVersionId;
    private Long paperVersionId;
    private String ruleJson;
    private java.time.LocalDateTime createdAt;
}
