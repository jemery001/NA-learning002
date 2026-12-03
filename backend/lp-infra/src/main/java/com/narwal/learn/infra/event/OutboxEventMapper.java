package com.narwal.learn.infra.event;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;

import java.time.LocalDateTime;
import java.util.List;

@Mapper
public interface OutboxEventMapper extends BaseMapper<OutboxEvent> {

    /**
     * 取未发布事件。生产多实例场景应使用 FOR UPDATE SKIP LOCKED（MySQL 8），
     * 这里用「先发后标记 + 消费幂等」保证至少一次语义。
     */
    @Select("SELECT * FROM outbox_event WHERE published_at IS NULL ORDER BY id ASC LIMIT #{limit}")
    List<OutboxEvent> selectUnpublished(@Param("limit") int limit);

    @Update("UPDATE outbox_event SET published_at = #{now} WHERE id = #{id} AND published_at IS NULL")
    int markPublished(@Param("id") Long id, @Param("now") LocalDateTime now);

    @Update("UPDATE outbox_event SET retry_count = retry_count + 1 WHERE id = #{id}")
    int incrRetry(@Param("id") Long id);
}
