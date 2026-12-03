package com.narwal.learn.org.service;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.narwal.learn.common.tenant.TenantContext;
import com.narwal.learn.org.entity.UserTag;
import com.narwal.learn.org.entity.UserTagRel;
import com.narwal.learn.org.mapper.UserTagMapper;
import com.narwal.learn.org.mapper.UserTagRelMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;

/** 用户标签（FR-ORG-03）：标签可作为任务下发对象，选择后展示覆盖人数。 */
@Service
public class TagService {

    private final UserTagMapper tagMapper;
    private final UserTagRelMapper tagRelMapper;

    public TagService(UserTagMapper tagMapper, UserTagRelMapper tagRelMapper) {
        this.tagMapper = tagMapper;
        this.tagRelMapper = tagRelMapper;
    }

    public List<UserTag> list() {
        return tagMapper.selectList(Wrappers.<UserTag>lambdaQuery().orderByAsc(UserTag::getId));
    }

    public UserTag create(String name, String category) {
        UserTag tag = new UserTag();
        tag.setTenantId(TenantContext.get());
        tag.setName(name);
        tag.setCategory(category);
        tag.setCreatedAt(LocalDateTime.now());
        tagMapper.insert(tag);
        return tag;
    }

    @Transactional
    public void addMembers(Long tagId, Collection<Long> accountIds) {
        for (Long accountId : accountIds) {
            Long exists = tagRelMapper.selectCount(Wrappers.<UserTagRel>lambdaQuery()
                    .eq(UserTagRel::getTagId, tagId)
                    .eq(UserTagRel::getAccountId, accountId));
            if (exists != null && exists > 0) {
                continue;
            }
            UserTagRel rel = new UserTagRel();
            rel.setTenantId(TenantContext.get());
            rel.setTagId(tagId);
            rel.setAccountId(accountId);
            tagRelMapper.insert(rel);
        }
    }

    public long memberCount(Long tagId) {
        return tagRelMapper.selectCount(Wrappers.<UserTagRel>lambdaQuery().eq(UserTagRel::getTagId, tagId));
    }
}
