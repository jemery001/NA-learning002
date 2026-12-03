package com.narwal.learn.common.security;

import java.util.Set;

/** 权限点与数据范围来源（lp-sys 实现，带缓存）。 */
public interface PermissionProvider {

    Set<String> permissionsOf(Long accountId);

    Set<String> rolesOf(Long accountId);

    /** ALL / BIZ_LINE / SELF（方案设计 4.1.4） */
    String scopeOf(Long accountId);
}
