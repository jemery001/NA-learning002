package com.narwal.learn.common.tenant;

/**
 * 租户上下文：一期共享库共享表，tenant_id 字段隔离（方案设计 4.10）。
 * 未登录接口（登录、验证码）默认落到 1 号租户。
 */
public final class TenantContext {

    public static final long DEFAULT_TENANT = 1L;

    private static final ThreadLocal<Long> HOLDER = new ThreadLocal<>();

    private TenantContext() {
    }

    public static void set(Long tenantId) {
        HOLDER.set(tenantId == null ? DEFAULT_TENANT : tenantId);
    }

    public static long get() {
        Long v = HOLDER.get();
        return v == null ? DEFAULT_TENANT : v;
    }

    public static void clear() {
        HOLDER.remove();
    }
}
