package com.narwal.learn.org.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

@Data
@TableName("user_tag_rel")
public class UserTagRel {
    @TableId(type = IdType.AUTO)
    private Long id;
    private Long tenantId;
    private Long tagId;
    private Long accountId;
}
