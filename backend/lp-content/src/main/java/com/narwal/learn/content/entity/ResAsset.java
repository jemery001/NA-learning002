package com.narwal.learn.content.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

@Data
@TableName("res_asset")
public class ResAsset {
    @TableId(type = IdType.AUTO)
    private Long id;
    private Long tenantId;
    private String title;
    /** VIDEO / DOC / IMAGE_TEXT / AUDIO */
    private String type;
    private String category;
    private String tags;
    private String coverUrl;
    private Integer durationSec;
    private Long sizeBytes;
    /** UPLOADED / TRANSCODING / READY / FAILED */
    private String status;
    private String objectKey;
    private String playUrlTemplate;
    private Long createdBy;
    private java.time.LocalDateTime createdAt;
    private java.time.LocalDateTime updatedAt;
}
