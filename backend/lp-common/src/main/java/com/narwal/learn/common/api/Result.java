package com.narwal.learn.common.api;

import com.narwal.learn.common.web.TraceContext;
import lombok.Data;

/**
 * 统一响应结构（方案设计 6.1）：
 * code / errorKey / message / data / requestId / traceId / retryable / details
 */
@Data
public class Result<T> {

    private int code;
    private String errorKey;
    private String message;
    private T data;
    private String requestId;
    private String traceId;
    private boolean retryable;
    private Object details;

    public static <T> Result<T> ok(T data) {
        Result<T> r = new Result<>();
        r.code = ErrorCode.OK.code();
        r.errorKey = null;
        r.message = "ok";
        r.data = data;
        r.retryable = false;
        return r;
    }

    public static <T> Result<T> ok() {
        return ok(null);
    }

    public static <T> Result<T> fail(ErrorCode ec, String message) {
        return fail(ec, message, null);
    }

    public static <T> Result<T> fail(ErrorCode ec, String message, Object details) {
        Result<T> r = new Result<>();
        r.code = ec.code();
        r.errorKey = ec.errorKey();
        r.message = message;
        r.retryable = ec.retryable();
        r.details = details;
        return r;
    }

    /** 兼容手工错误码（如第三方透传的 400/429） */
    public static <T> Result<T> fail(int code, String errorKey, String message, boolean retryable) {
        Result<T> r = new Result<>();
        r.code = code;
        r.errorKey = errorKey;
        r.message = message;
        r.retryable = retryable;
        return r;
    }

    /** 由 ResponseBodyAdvice 统一补齐链路标识，保证每个响应都能被客服定位 */
    public Result<T> withTrace() {
        if (this.requestId == null) {
            this.requestId = TraceContext.requestId();
        }
        if (this.traceId == null) {
            this.traceId = TraceContext.traceId();
        }
        return this;
    }
}
