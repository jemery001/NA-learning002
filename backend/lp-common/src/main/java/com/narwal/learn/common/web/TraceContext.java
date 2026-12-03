package com.narwal.learn.common.web;

import org.slf4j.MDC;

/**
 * 链路上下文（方案设计 11.2.2）：W3C traceparent 的 traceId + 面向人的 requestId。
 * 前端未带时由过滤器生成，响应体与响应头都会回传。
 */
public final class TraceContext {

    public static final String MDC_TRACE_ID = "traceId";
    public static final String MDC_SPAN_ID = "spanId";
    public static final String MDC_REQUEST_ID = "requestId";
    public static final String MDC_TENANT_ID = "tenantId";
    public static final String MDC_USER_HASH = "userHash";

    private TraceContext() {
    }

    public static String traceId() {
        return MDC.get(MDC_TRACE_ID);
    }

    public static String spanId() {
        return MDC.get(MDC_SPAN_ID);
    }

    public static String requestId() {
        return MDC.get(MDC_REQUEST_ID);
    }

    public static String userHash() {
        return MDC.get(MDC_USER_HASH);
    }

    public static void put(String key, String value) {
        if (value != null) {
            MDC.put(key, value);
        }
    }

    public static void clear() {
        MDC.remove(MDC_TRACE_ID);
        MDC.remove(MDC_SPAN_ID);
        MDC.remove(MDC_REQUEST_ID);
        MDC.remove(MDC_TENANT_ID);
        MDC.remove(MDC_USER_HASH);
    }
}
