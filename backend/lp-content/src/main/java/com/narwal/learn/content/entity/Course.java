package com.narwal.learn.content.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

@Data
@TableName("course")
public class Course {
    @TableId(type = IdType.AUTO)
    private Long id;
    private Long tenantId;
    private String title;
    private String category;
    /** DRAFT / PUBLISHED / OFFLINE */
    private String status;
    /** 闯关模式：开启后学员必须按阶段顺序解锁 */
    private Integer passMode;
    /** 阶段解锁：开启后需满足解锁时间与学习条件 */
    private Integer stageUnlock;
    /** 展示样式：LIST / CASE / SPACE / DESERT（仅学员端生效） */
    private String displayStyle;
    /** 资源分类（学习项目表单里的「资源分类」） */
    private String resourceCategory;
    private Long latestVersionId;
    private Long createdBy;
    private java.time.LocalDateTime createdAt;
    private java.time.LocalDateTime updatedAt;
}
