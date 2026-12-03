package com.narwal.learn.sys.service;

import com.narwal.learn.common.security.CurrentUser;
import com.narwal.learn.common.security.UserContext;
import com.narwal.learn.common.tenant.TenantContext;
import com.narwal.learn.common.web.TraceContext;
import com.narwal.learn.sys.entity.SysAuditLog;
import com.narwal.learn.sys.mapper.SysAuditLogMapper;
import jakarta.servlet.http.HttpServletRequest;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import java.time.LocalDateTime;

/**
 * 审计日志（FR-SYS-02）：追加写、不可变、不得采样，保留 2 年。
 * 记录登录、任务下发、成绩修改、导出等关键操作。
 */
@Slf4j
@Service
public class AuditService {

    private final SysAuditLogMapper auditLogMapper;

    public AuditService(SysAuditLogMapper auditLogMapper) {
        this.auditLogMapper = auditLogMapper;
    }

    public void record(String action, String resource, String detail) {
        record(action, resource, detail, "success");
    }

    public void record(String action, String resource, String detail, String result) {
        try {
            SysAuditLog logRow = new SysAuditLog();
            logRow.setTenantId(TenantContext.get());
            CurrentUser user = UserContext.get();
            logRow.setAccountId(user == null ? null : user.accountId());
            logRow.setAction(action);
            logRow.setResource(resource);
            logRow.setDetail(detail);
            logRow.setResult(result);
            logRow.setTraceId(TraceContext.traceId());
            logRow.setClientIp(clientIp());
            logRow.setCreatedAt(LocalDateTime.now());
            auditLogMapper.insert(logRow);
        } catch (Exception e) {
            // 审计失败不能阻断业务，但必须告警
            log.error("audit log write failed action={} resource={}", action, resource, e);
        }
    }

    private String clientIp() {
        ServletRequestAttributes attrs = (ServletRequestAttributes) RequestContextHolder.getRequestAttributes();
        if (attrs == null) {
            return null;
        }
        HttpServletRequest request = attrs.getRequest();
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        return request.getRemoteAddr();
    }
}
