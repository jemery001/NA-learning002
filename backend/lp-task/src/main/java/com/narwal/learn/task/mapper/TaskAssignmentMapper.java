package com.narwal.learn.task.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.narwal.learn.task.entity.TaskAssignment;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface TaskAssignmentMapper extends BaseMapper<TaskAssignment> {
}
