package com.narwal.learn.common.web;

import com.narwal.learn.common.api.ErrorCode;
import com.narwal.learn.common.api.Result;
import com.narwal.learn.common.exception.BizException;
import jakarta.servlet.http.HttpServletRequest;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.validation.BindException;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 统一异常处理（方案设计 11.3.1）：业务异常不打堆栈，系统异常落 sys_error_log 并回传 traceId 短码。
 */
@Slf4j
@RestControllerAdvice
public class GlobalExceptionHandler {

    private final ErrorLogRecorder errorLogRecorder;

    public GlobalExceptionHandler(ErrorLogRecorder errorLogRecorder) {
        this.errorLogRecorder = errorLogRecorder;
    }

    @ExceptionHandler(BizException.class)
    public Result<Void> handleBiz(BizException e, HttpServletRequest req) {
        log.warn("biz error code={} key={} uri={} msg={}", e.getErrorCode().code(),
                e.getErrorCode().errorKey(), req.getRequestURI(), e.getMessage());
        return Result.fail(e.getErrorCode(), e.getMessage(), e.getDetails());
    }

    @ExceptionHandler({MethodArgumentNotValidException.class, BindException.class})
    public Result<Void> handleValidation(BindException e, HttpServletRequest req) {
        Map<String, String> fields = new LinkedHashMap<>();
        for (FieldError fe : e.getBindingResult().getFieldErrors()) {
            fields.putIfAbsent(fe.getField(), fe.getDefaultMessage());
        }
        log.warn("validation failed uri={} fields={}", req.getRequestURI(), fields.keySet());
        return Result.fail(ErrorCode.BAD_REQUEST, "参数校验失败", fields);
    }

    @ExceptionHandler({HttpMessageNotReadableException.class, MissingServletRequestParameterException.class,
            IllegalArgumentException.class})
    public Result<Void> handleBadRequest(Exception e, HttpServletRequest req) {
        log.warn("bad request uri={} msg={}", req.getRequestURI(), e.getMessage());
        return Result.fail(ErrorCode.BAD_REQUEST, "请求参数不合法");
    }

    @ExceptionHandler(DuplicateKeyException.class)
    public Result<Void> handleDuplicate(DuplicateKeyException e, HttpServletRequest req) {
        log.warn("duplicate key uri={} msg={}", req.getRequestURI(), e.getMostSpecificCause().getMessage());
        return Result.fail(ErrorCode.STATE_CONFLICT, "数据已存在或状态冲突，请刷新后重试");
    }

    @ExceptionHandler(Exception.class)
    public Result<Void> handleSystem(Exception e, HttpServletRequest req) {
        String traceId = TraceContext.traceId();
        errorLogRecorder.record(e, req, traceId);
        log.error("system error traceId={} uri={}", traceId, req.getRequestURI(), e);
        String shortTrace = traceId == null || traceId.length() < 6 ? "" : traceId.substring(traceId.length() - 6);
        return Result.fail(ErrorCode.SYSTEM_ERROR, "系统繁忙，请稍后重试（" + shortTrace + "）");
    }
}
