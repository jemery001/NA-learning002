package com.narwal.learn.content.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

@Data
@TableName("course_item")
public class CourseItem {
    @TableId(type = IdType.AUTO)
    private Long id;
    private Long courseVersionId;
    private Long chapterId;
    private String title;
    private Long assetId;
    private String contentHtml;
    private Integer required;
    private Integer durationSec;
    private Integer sortNo;
}
