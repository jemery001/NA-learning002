package com.narwal.learn.exam.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

@Data
@TableName("exam_review")
public class ExamReview {
    @TableId(type = IdType.AUTO)
    private Long id;
    private Long tenantId;
    private Long attemptId;
    private Long questionId;
    private Long reviewerId;
    private java.math.BigDecimal score;
    private String comment;
    private java.time.LocalDateTime reviewedAt;
}
