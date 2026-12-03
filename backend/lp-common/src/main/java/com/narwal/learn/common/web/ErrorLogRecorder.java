package com.narwal.learn.common.web;

import jakarta.servlet.http.HttpServletRequest;

/**
 * 异常落库扩展点：lp-sys 实现写 sys_error_log，lp-common 不反向依赖。
 */
public interface ErrorLogRecorder {

    void record(Throwable error, HttpServletRequest request, String traceId);

    ErrorLogRecorder NOOP = (error, request, traceId) -> {
    };
}
