package com.narwal.learn.exam.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

@Data
@TableName("exam_attempt")
public class ExamAttempt {
    @TableId(type = IdType.AUTO)
    private Long id;
    private Long tenantId;
    private Long assignmentId;
    private Long paperVersionId;
    private Integer attemptNo;
    private String questionSnapshot;
    /** IN_PROGRESS / SUBMITTED / GRADING / PENDING_REVIEW / GRADED / ABNORMAL */
    private String status;
    private java.math.BigDecimal score;
    private Integer passed;
    private java.time.LocalDateTime startedAt;
    private java.time.LocalDateTime deadlineAt;
    private java.time.LocalDateTime submittedAt;
    private Integer switchCount;
    private String clientIp;
    private String userAgent;
    private java.time.LocalDateTime createdAt;
    private java.time.LocalDateTime updatedAt;
}
