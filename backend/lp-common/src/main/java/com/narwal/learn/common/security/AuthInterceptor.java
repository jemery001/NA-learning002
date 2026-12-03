package com.narwal.learn.common.security;

import com.narwal.learn.common.api.ErrorCode;
import com.narwal.learn.common.exception.BizException;
import com.narwal.learn.common.tenant.TenantContext;
import com.narwal.learn.common.web.TraceContext;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.HandlerInterceptor;

import java.util.Arrays;
import java.util.Optional;
import java.util.Set;

/**
 * 认证 + 接口级鉴权拦截器。
 * 越权防护不允许只靠前端隐藏（需求 7.3），这里统一拦。
 */
public class AuthInterceptor implements HandlerInterceptor {

    private static final String BEARER = "Bearer ";

    private final TokenVerifier tokenVerifier;
    private final PermissionProvider permissionProvider;

    public AuthInterceptor(TokenVerifier tokenVerifier, PermissionProvider permissionProvider) {
        this.tokenVerifier = tokenVerifier;
        this.permissionProvider = permissionProvider;
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        if ("OPTIONS".equalsIgnoreCase(request.getMethod())) {
            return true;
        }
        String header = request.getHeader("Authorization");
        if (header == null || !header.startsWith(BEARER)) {
            throw new BizException(ErrorCode.UNAUTHORIZED, "未登录或登录已过期");
        }
        String token = header.substring(BEARER.length()).trim();
        Optional<CurrentUser> user = tokenVerifier.verify(token);
        if (user.isEmpty()) {
            throw new BizException(ErrorCode.TOKEN_EXPIRED, "登录已过期，请重新登录");
        }
        CurrentUser cu = user.get();
        UserContext.set(cu);
        TenantContext.set(cu.tenantId());
        TraceContext.put(TraceContext.MDC_TENANT_ID, String.valueOf(cu.tenantId()));

        if (handler instanceof HandlerMethod hm) {
            RequirePerm perm = hm.getMethodAnnotation(RequirePerm.class);
            if (perm == null) {
                perm = hm.getBeanType().getAnnotation(RequirePerm.class);
            }
            if (perm != null && perm.value().length > 0) {
                Set<String> owned = permissionProvider.permissionsOf(cu.accountId());
                boolean allowed = Arrays.stream(perm.value()).anyMatch(owned::contains);
                if (!allowed) {
                    throw new BizException(ErrorCode.FORBIDDEN, "无权限执行该操作");
                }
            }
        }
        return true;
    }

    @Override
    public void afterCompletion(HttpServletRequest request, HttpServletResponse response, Object handler, Exception ex) {
        UserContext.clear();
        TenantContext.clear();
    }
}
