package com.narwal.learn.sys.service;

import com.narwal.learn.common.security.CurrentUser;
import com.narwal.learn.common.security.UserContext;
import com.narwal.learn.common.tenant.TenantContext;
import com.narwal.learn.common.util.Mask;
import com.narwal.learn.common.web.ErrorLogRecorder;
import com.narwal.learn.sys.entity.SysErrorLog;
import com.narwal.learn.sys.mapper.SysErrorLogMapper;
import jakarta.servlet.http.HttpServletRequest;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDateTime;
import java.util.Arrays;
import java.util.HexFormat;

/**
 * 后端异常自动落库（FR-LOG-04）+ 指纹聚合（FR-LOG-05）。
 * 入参脱敏后写入；堆栈只进受控日志与运维可见字段，不透给用户。
 */
@Slf4j
@Component
public class ErrorLogRecorderImpl implements ErrorLogRecorder {

    private final SysErrorLogMapper errorLogMapper;
    private final String env;
    private final String version;

    public ErrorLogRecorderImpl(SysErrorLogMapper errorLogMapper,
                                @Value("${spring.profiles.active:local}") String env,
                                @Value("${learn.version:dev}") String version) {
        this.errorLogMapper = errorLogMapper;
        this.env = env;
        this.version = version;
    }

    @Override
    public void record(Throwable error, HttpServletRequest request, String traceId) {
        try {
            SysErrorLog row = new SysErrorLog();
            row.setTraceId(traceId == null ? "unknown" : traceId);
            row.setOccurredAt(LocalDateTime.now());
            row.setLevel("ERROR");
            row.setSource("BACKEND");
            row.setTenantId(TenantContext.get());
            CurrentUser user = UserContext.get();
            row.setAccountId(user == null ? null : user.accountId());
            row.setModule(moduleOf(request));
            row.setAction(request == null ? null : request.getMethod() + " " + request.getRequestURI());
            row.setErrorType(error.getClass().getName());
            row.setMessage(truncate(String.valueOf(error.getMessage()), 1000));
            String stack = stackOf(error);
            row.setStackText(stack);
            row.setFingerprint(fingerprint(error, stack, row.getModule()));
            if (request != null) {
                row.setRequestUri(request.getRequestURI());
                row.setHttpMethod(request.getMethod());
                row.setParamsMasked(Mask.scrub(request.getQueryString()));
                row.setClientIp(request.getRemoteAddr());
                row.setUserAgent(truncate(request.getHeader("User-Agent"), 512));
            }
            row.setAppVersion(version);
            row.setEnv(env);
            row.setHandled(0);
            row.setCreatedAt(LocalDateTime.now());
            errorLogMapper.insert(row);
        } catch (Exception e) {
            log.error("error log persist failed", e);
        }
    }

    private String moduleOf(HttpServletRequest request) {
        if (request == null) {
            return "unknown";
        }
        String[] parts = request.getRequestURI().split("/");
        // /api/v1/{module}/...
        return parts.length > 3 ? parts[3] : "unknown";
    }

    private String stackOf(Throwable error) {
        StringBuilder sb = new StringBuilder();
        Arrays.stream(error.getStackTrace()).limit(30)
                .forEach(el -> sb.append(el).append('\n'));
        return sb.toString();
    }

    private String fingerprint(Throwable error, String stack, String module) {
        String firstLine = stack == null || stack.isEmpty() ? "" : stack.split("\n")[0];
        String raw = error.getClass().getName() + "|" + firstLine + "|" + module;
        try {
            MessageDigest md5 = MessageDigest.getInstance("MD5");
            return HexFormat.of().formatHex(md5.digest(raw.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            return "0".repeat(32);
        }
    }

    private String truncate(String value, int max) {
        if (value == null) {
            return null;
        }
        return value.length() <= max ? value : value.substring(0, max);
    }
}
