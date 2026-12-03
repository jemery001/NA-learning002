package com.narwal.learn.task.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.narwal.learn.task.entity.StudyProgress;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface StudyProgressMapper extends BaseMapper<StudyProgress> {
}
