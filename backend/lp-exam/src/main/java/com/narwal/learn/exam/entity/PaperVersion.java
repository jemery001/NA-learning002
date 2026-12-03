package com.narwal.learn.exam.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

@Data
@TableName("paper_version")
public class PaperVersion {
    @TableId(type = IdType.AUTO)
    private Long id;
    private Long tenantId;
    private Long paperId;
    private Integer versionNo;
    private String status;
    private java.math.BigDecimal totalScore;
    private java.math.BigDecimal passLine;
    private Integer durationMin;
    private Integer maxAttempts;
    /** HIGHEST / LAST */
    private String scorePolicy;
    private Integer allowRetakeAfterPass;
    private Integer shuffleQuestion;
    private Integer shuffleOption;
    private Integer showAnswer;
    private Integer switchLimit;
    private java.time.LocalDateTime publishedAt;
    private java.time.LocalDateTime createdAt;
}
