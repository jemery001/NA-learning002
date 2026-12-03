package com.narwal.learn.sys.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.narwal.learn.sys.entity.SysErrorLog;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Select;

import java.util.List;
import java.util.Map;

@Mapper
public interface SysErrorLogMapper extends BaseMapper<SysErrorLog> {

    /** 指纹聚合：同类异常折叠展示，按出现次数倒序 */
    @Select("""
            SELECT fingerprint,
                   error_type AS errorType,
                   MIN(message) AS sampleMessage,
                   COUNT(*) AS total,
                   MAX(occurred_at) AS lastAt,
                   MIN(handled) AS handled
            FROM sys_error_log
            GROUP BY fingerprint, error_type
            ORDER BY COUNT(*) DESC
            LIMIT 100
            """)
    List<Map<String, Object>> aggregateByFingerprint();
}
