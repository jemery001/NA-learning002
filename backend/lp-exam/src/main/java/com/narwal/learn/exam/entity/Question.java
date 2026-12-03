package com.narwal.learn.exam.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

@Data
@TableName("question")
public class Question {
    @TableId(type = IdType.AUTO)
    private Long id;
    private Long tenantId;
    private Long bankId;
    /** SINGLE / MULTI / JUDGE / BLANK / ESSAY / MATERIAL */
    private String type;
    private String stem;
    /** EASY / MEDIUM / HARD */
    private String difficulty;
    private String knowledgePoint;
    private java.math.BigDecimal score;
    private String analysis;
    private String status;
    private java.time.LocalDateTime createdAt;
    private java.time.LocalDateTime updatedAt;
}
