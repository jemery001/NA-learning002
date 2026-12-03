package com.narwal.learn.org.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.narwal.learn.org.entity.AuthIdentity;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface AuthIdentityMapper extends BaseMapper<AuthIdentity> {
}
