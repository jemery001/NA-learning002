package com.narwal.learn.sys.service;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.narwal.learn.common.security.PermissionProvider;
import com.narwal.learn.common.util.Json;
import com.narwal.learn.infra.cache.CacheStore;
import com.narwal.learn.sys.entity.SysPermission;
import com.narwal.learn.sys.entity.SysRole;
import com.narwal.learn.sys.entity.SysRolePermission;
import com.narwal.learn.sys.entity.SysUserRole;
import com.narwal.learn.sys.mapper.SysPermissionMapper;
import com.narwal.learn.sys.mapper.SysRoleMapper;
import com.narwal.learn.sys.mapper.SysRolePermissionMapper;
import com.narwal.learn.sys.mapper.SysUserRoleMapper;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * RBAC：角色 → 权限点 → 数据范围（FR-SYS-01）。
 * 权限变更即时生效：缓存 TTL 60s + 变更时主动清理（角色分配接口调用 evict）。
 */
@Service
public class PermissionServiceImpl implements PermissionProvider {

    private static final Duration TTL = Duration.ofSeconds(60);

    private final SysUserRoleMapper userRoleMapper;
    private final SysRoleMapper roleMapper;
    private final SysRolePermissionMapper rolePermissionMapper;
    private final SysPermissionMapper permissionMapper;
    private final CacheStore cacheStore;

    public PermissionServiceImpl(SysUserRoleMapper userRoleMapper, SysRoleMapper roleMapper,
                                 SysRolePermissionMapper rolePermissionMapper, SysPermissionMapper permissionMapper,
                                 CacheStore cacheStore) {
        this.userRoleMapper = userRoleMapper;
        this.roleMapper = roleMapper;
        this.rolePermissionMapper = rolePermissionMapper;
        this.permissionMapper = permissionMapper;
        this.cacheStore = cacheStore;
    }

    @Override
    public Set<String> permissionsOf(Long accountId) {
        String cacheKey = "rbac:perms:" + accountId;
        String cached = cacheStore.get(cacheKey);
        if (cached != null) {
            return new LinkedHashSet<>(Json.read(cached, new com.fasterxml.jackson.core.type.TypeReference<List<String>>() {
            }));
        }
        Set<String> codes = loadPermissions(accountId);
        cacheStore.set(cacheKey, Json.write(codes), TTL);
        return codes;
    }

    @Override
    public Set<String> rolesOf(Long accountId) {
        List<Long> roleIds = userRoleMapper.selectList(
                        Wrappers.<SysUserRole>lambdaQuery().eq(SysUserRole::getAccountId, accountId))
                .stream().map(SysUserRole::getRoleId).toList();
        if (roleIds.isEmpty()) {
            return Set.of();
        }
        return roleMapper.selectBatchIds(roleIds).stream().map(SysRole::getCode)
                .collect(java.util.stream.Collectors.toCollection(LinkedHashSet::new));
    }

    @Override
    public String scopeOf(Long accountId) {
        String cacheKey = "rbac:scope:" + accountId;
        String cached = cacheStore.get(cacheKey);
        if (cached != null) {
            return cached;
        }
        String scope = loadScope(accountId);
        cacheStore.set(cacheKey, scope, TTL);
        return scope;
    }

    public void evict(Long accountId) {
        cacheStore.delete("rbac:perms:" + accountId);
        cacheStore.delete("rbac:scope:" + accountId);
    }

    private Set<String> loadPermissions(Long accountId) {
        List<Long> roleIds = userRoleMapper.selectList(
                        Wrappers.<SysUserRole>lambdaQuery().eq(SysUserRole::getAccountId, accountId))
                .stream().map(SysUserRole::getRoleId).toList();
        if (roleIds.isEmpty()) {
            return Set.of();
        }
        List<Long> permIds = rolePermissionMapper.selectList(
                        Wrappers.<SysRolePermission>lambdaQuery().in(SysRolePermission::getRoleId, roleIds))
                .stream().map(SysRolePermission::getPermissionId).distinct().toList();
        if (permIds.isEmpty()) {
            return Set.of();
        }
        return permissionMapper.selectList(Wrappers.<SysPermission>lambdaQuery().in(SysPermission::getId, permIds))
                .stream().map(SysPermission::getCode)
                .collect(java.util.stream.Collectors.toCollection(LinkedHashSet::new));
    }

    private String loadScope(Long accountId) {
        List<Long> roleIds = userRoleMapper.selectList(
                        Wrappers.<SysUserRole>lambdaQuery().eq(SysUserRole::getAccountId, accountId))
                .stream().map(SysUserRole::getRoleId).toList();
        if (roleIds.isEmpty()) {
            return "SELF";
        }
        List<SysRole> roles = roleMapper.selectBatchIds(roleIds);
        if (roles.stream().anyMatch(r -> "ALL".equals(r.getScope()))) {
            return "ALL";
        }
        if (roles.stream().anyMatch(r -> "BIZ_LINE".equals(r.getScope()))) {
            return "BIZ_LINE";
        }
        return "SELF";
    }
}
