package com.narwal.learn.sys.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.narwal.learn.sys.entity.SysAuditLog;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface SysAuditLogMapper extends BaseMapper<SysAuditLog> {
}
