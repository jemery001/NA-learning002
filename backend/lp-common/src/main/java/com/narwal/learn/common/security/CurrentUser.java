package com.narwal.learn.common.security;

import java.util.Set;

/** 当前请求的登录主体（来自 JWT，不含敏感信息）。 */
public record CurrentUser(
        Long accountId,
        Long tenantId,
        String name,
        String type,
        Set<String> roles,
        String scope) {

    public boolean isInternal() {
        return "INTERNAL".equals(type);
    }
}
