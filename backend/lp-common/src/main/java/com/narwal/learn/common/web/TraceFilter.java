package com.narwal.learn.common.web;

import com.narwal.learn.common.util.Ulid;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.security.SecureRandom;
import java.util.HexFormat;

/**
 * 链路标识过滤器（方案设计 11.2.2）：
 * 读取 W3C traceparent，缺失时生成；traceId/spanId/requestId 写入 MDC 并在响应头回传。
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class TraceFilter extends OncePerRequestFilter {

    public static final String HEADER_TRACEPARENT = "traceparent";
    public static final String HEADER_REQUEST_ID = "X-Request-Id";
    public static final String HEADER_TRACE_ID = "X-Trace-Id";
    private static final SecureRandom RANDOM = new SecureRandom();

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String traceId = null;
        String spanId = null;

        String traceparent = request.getHeader(HEADER_TRACEPARENT);
        if (traceparent != null) {
            // 00-<32 hex trace-id>-<16 hex parent-id>-<2 hex flags>
            String[] parts = traceparent.split("-");
            if (parts.length >= 4 && parts[1].length() == 32) {
                traceId = parts[1].toLowerCase();
                spanId = parts[2].toLowerCase();
            }
        }
        if (traceId == null) {
            traceId = randomHex(16);
        }
        if (spanId == null || spanId.length() != 16) {
            spanId = randomHex(8);
        }
        String requestId = request.getHeader(HEADER_REQUEST_ID);
        if (requestId == null || requestId.isBlank()) {
            requestId = Ulid.requestId();
        }

        TraceContext.put(TraceContext.MDC_TRACE_ID, traceId);
        TraceContext.put(TraceContext.MDC_SPAN_ID, spanId);
        TraceContext.put(TraceContext.MDC_REQUEST_ID, requestId);
        response.setHeader(HEADER_REQUEST_ID, requestId);
        response.setHeader(HEADER_TRACE_ID, traceId);
        try {
            chain.doFilter(request, response);
        } finally {
            TraceContext.clear();
        }
    }

    private String randomHex(int bytes) {
        byte[] buf = new byte[bytes];
        RANDOM.nextBytes(buf);
        return HexFormat.of().formatHex(buf);
    }
}
