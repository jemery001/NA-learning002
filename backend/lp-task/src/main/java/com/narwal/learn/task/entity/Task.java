package com.narwal.learn.task.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

@Data
@TableName("task")
public class Task {
    @TableId(type = IdType.AUTO)
    private Long id;
    private Long tenantId;
    private String name;
    private String bizLine;
    /** STUDY / EXAM / BOTH */
    private String taskForm;
    private Long courseId;
    private Long paperId;
    private String ruleJson;
    private java.time.LocalDateTime startAt;
    private java.time.LocalDateTime deadlineAt;
    private Integer allowOverdue;
    /** DRAFT / PUBLISHED / CLOSED */
    private String status;
    private Integer totalCount;
    private Long creatorId;
    private java.time.LocalDateTime createdAt;
    private java.time.LocalDateTime updatedAt;
}
