package com.narwal.learn.task.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

@Data
@TableName("study_progress")
public class StudyProgress {
    @TableId(type = IdType.AUTO)
    private Long id;
    private Long assignmentId;
    private Long itemId;
    private Integer positionSec;
    private Integer playedSec;
    private Integer completed;
    private java.time.LocalDateTime lastAt;
}
