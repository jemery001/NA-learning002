package com.narwal.learn.org.service;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.narwal.learn.common.api.ErrorCode;
import com.narwal.learn.common.exception.BizException;
import com.narwal.learn.common.tenant.TenantContext;
import com.narwal.learn.org.entity.OrgDept;
import com.narwal.learn.org.mapper.OrgDeptMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

/** 组织节点维护：物化路径 path 支持子树查询（path LIKE '/1/12/%'）。 */
@Service
public class DeptService {

    private final OrgDeptMapper deptMapper;

    public DeptService(OrgDeptMapper deptMapper) {
        this.deptMapper = deptMapper;
    }

    public List<OrgDept> listAll() {
        return deptMapper.selectList(Wrappers.<OrgDept>lambdaQuery().orderByAsc(OrgDept::getPath));
    }

    @Transactional
    public OrgDept create(Long parentId, String name, String source) {
        OrgDept dept = new OrgDept();
        dept.setTenantId(TenantContext.get());
        dept.setParentId(parentId);
        dept.setName(name);
        dept.setSource(source == null ? "MANUAL" : source);
        dept.setSortNo(0);
        dept.setPath("/");
        dept.setCreatedAt(LocalDateTime.now());
        dept.setUpdatedAt(LocalDateTime.now());
        deptMapper.insert(dept);

        String parentPath = "/";
        if (parentId != null) {
            OrgDept parent = deptMapper.selectById(parentId);
            if (parent == null) {
                throw new BizException(ErrorCode.NOT_FOUND, "上级组织不存在");
            }
            parentPath = parent.getPath();
        }
        OrgDept update = new OrgDept();
        update.setId(dept.getId());
        update.setPath(parentPath + dept.getId() + "/");
        deptMapper.updateById(update);
        dept.setPath(update.getPath());
        return dept;
    }
}
