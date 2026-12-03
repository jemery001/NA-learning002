package com.narwal.learn.exam.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.narwal.learn.exam.entity.Paper;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface PaperMapper extends BaseMapper<Paper> {
}
