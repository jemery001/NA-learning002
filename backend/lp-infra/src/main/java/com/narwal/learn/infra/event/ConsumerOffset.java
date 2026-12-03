package com.narwal.learn.infra.event;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

@Data
@TableName("consumer_offset")
public class ConsumerOffset {

    @TableId(type = IdType.AUTO)
    private Long id;
    private String consumerName;
    private String eventId;
    private LocalDateTime consumedAt;
}
