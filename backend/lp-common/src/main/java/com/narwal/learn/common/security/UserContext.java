package com.narwal.learn.common.security;

import com.narwal.learn.common.api.ErrorCode;
import com.narwal.learn.common.exception.BizException;

/** 登录态上下文。 */
public final class UserContext {

    private static final ThreadLocal<CurrentUser> HOLDER = new ThreadLocal<>();

    private UserContext() {
    }

    public static void set(CurrentUser user) {
        HOLDER.set(user);
    }

    public static CurrentUser get() {
        return HOLDER.get();
    }

    public static CurrentUser require() {
        CurrentUser user = HOLDER.get();
        if (user == null) {
            throw new BizException(ErrorCode.UNAUTHORIZED, "未登录或登录已过期");
        }
        return user;
    }

    public static Long accountId() {
        return require().accountId();
    }

    public static Long tenantId() {
        return require().tenantId();
    }

    public static void clear() {
        HOLDER.remove();
    }
}
