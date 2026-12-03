package com.narwal.learn.content.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

@Data
@TableName("course_version")
public class CourseVersion {
    @TableId(type = IdType.AUTO)
    private Long id;
    private Long tenantId;
    private Long courseId;
    private Integer versionNo;
    /** DRAFT / PUBLISHED / ARCHIVED */
    private String status;
    private Integer totalMinutes;
    private Integer itemCount;
    private java.time.LocalDateTime publishedAt;
    private java.time.LocalDateTime createdAt;
}
