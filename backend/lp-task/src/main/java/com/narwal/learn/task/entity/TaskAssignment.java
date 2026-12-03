package com.narwal.learn.task.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

@Data
@TableName("task_assignment")
public class TaskAssignment {
    @TableId(type = IdType.AUTO)
    private Long id;
    private Long tenantId;
    private Long taskId;
    private Long accountId;
    /** NOT_STARTED / IN_PROGRESS / COMPLETED / OVERDUE / REMOVED */
    private String state;
    private java.math.BigDecimal progressPct;
    private Integer studySec;
    private java.math.BigDecimal examBestScore;
    private java.math.BigDecimal examLastScore;
    private Integer examPassed;
    private Integer examAttemptCount;
    private java.time.LocalDateTime startedAt;
    private java.time.LocalDateTime completedAt;
    private java.time.LocalDateTime deadlineAt;
    private java.time.LocalDateTime createdAt;
    private java.time.LocalDateTime updatedAt;
}
