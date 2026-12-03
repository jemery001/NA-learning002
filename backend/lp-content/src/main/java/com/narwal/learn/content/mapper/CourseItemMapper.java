package com.narwal.learn.content.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.narwal.learn.content.entity.CourseItem;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface CourseItemMapper extends BaseMapper<CourseItem> {
}
