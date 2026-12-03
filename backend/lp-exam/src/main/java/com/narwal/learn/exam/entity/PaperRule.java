package com.narwal.learn.exam.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

@Data
@TableName("paper_rule")
public class PaperRule {
    @TableId(type = IdType.AUTO)
    private Long id;
    private Long paperVersionId;
    private String questionType;
    private String difficulty;
    private Integer questionCount;
    private java.math.BigDecimal score;
    private Integer sortNo;
}
