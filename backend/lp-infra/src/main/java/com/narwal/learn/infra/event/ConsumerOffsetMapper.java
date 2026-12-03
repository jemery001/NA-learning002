package com.narwal.learn.infra.event;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface ConsumerOffsetMapper extends BaseMapper<ConsumerOffset> {
}
