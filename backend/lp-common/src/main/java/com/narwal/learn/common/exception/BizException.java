package com.narwal.learn.common.exception;

import com.narwal.learn.common.api.ErrorCode;
import lombok.Getter;

/** 业务异常：可预期，不打堆栈，只记 WARN + 业务码。 */
@Getter
public class BizException extends RuntimeException {

    private final ErrorCode errorCode;
    private final Object details;

    public BizException(ErrorCode errorCode) {
        super(errorCode.errorKey());
        this.errorCode = errorCode;
        this.details = null;
    }

    public BizException(ErrorCode errorCode, String message) {
        super(message);
        this.errorCode = errorCode;
        this.details = null;
    }

    public BizException(ErrorCode errorCode, String message, Object details) {
        super(message);
        this.errorCode = errorCode;
        this.details = details;
    }

    public static BizException of(ErrorCode ec, String message) {
        return new BizException(ec, message);
    }
}
