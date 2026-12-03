package com.narwal.learn.common.api;

/**
 * 错误码规范（方案设计 6.4）：数字码保持稳定供前端映射，errorKey 供跨语言/日志检索。
 * retryable 决定前端是否允许安全重试（false 时禁止自动重试）。
 */
public enum ErrorCode {

    OK(0, "OK", false),

    // 1xxxx 认证与权限
    UNAUTHORIZED(10001, "UNAUTHORIZED", false),
    TOKEN_EXPIRED(10002, "TOKEN_EXPIRED", true),
    FORBIDDEN(10003, "FORBIDDEN", false),
    ACCOUNT_NOT_OPENED(10010, "ACCOUNT_NOT_OPENED", false),
    ACCOUNT_DISABLED(10011, "ACCOUNT_DISABLED", false),
    SMS_TOO_FREQUENT(10012, "SMS_TOO_FREQUENT", true),
    SMS_CODE_INVALID(10013, "SMS_CODE_INVALID", false),
    SMS_CODE_LOCKED(10014, "SMS_CODE_LOCKED", false),
    DINGTALK_NOT_MEMBER(10020, "AUTH_DINGTALK_NOT_MEMBER", false),

    // 2xxxx 参数校验
    BAD_REQUEST(20001, "BAD_REQUEST", false),
    NOT_FOUND(20002, "NOT_FOUND", false),

    // 3xxxx 业务规则
    TASK_NOT_STARTED(30001, "TASK_NOT_STARTED", false),
    TASK_OVERDUE(30002, "TASK_OVERDUE", false),
    EXAM_ATTEMPT_LIMIT(30003, "EXAM_ATTEMPT_LIMIT", false),
    CONTENT_OFFLINE(30004, "CONTENT_OFFLINE", false),
    TASK_ALREADY_COMPLETED(30005, "TASK_ALREADY_COMPLETED", false),
    EXAM_PASSED_NO_RETAKE(30006, "EXAM_PASSED_NO_RETAKE", false),
    ASSIGNMENT_REMOVED(30007, "ASSIGNMENT_REMOVED", false),

    // 4xxxx 资源与状态
    ASSET_IN_USE(40001, "ASSET_IN_USE", false),
    VERSION_FROZEN(40002, "VERSION_FROZEN", false),
    STATE_CONFLICT(40009, "STATE_CONFLICT", false),

    // 5xxxx 系统异常
    SYSTEM_ERROR(50001, "SYSTEM_ERROR", false),
    DEPENDENCY_UNAVAILABLE(50003, "DEPENDENCY_UNAVAILABLE", true);

    private final int code;
    private final String errorKey;
    private final boolean retryable;

    ErrorCode(int code, String errorKey, boolean retryable) {
        this.code = code;
        this.errorKey = errorKey;
        this.retryable = retryable;
    }

    public int code() {
        return code;
    }

    public String errorKey() {
        return errorKey;
    }

    public boolean retryable() {
        return retryable;
    }
}
