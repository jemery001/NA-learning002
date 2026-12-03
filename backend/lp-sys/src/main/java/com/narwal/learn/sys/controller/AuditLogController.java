package com.narwal.learn.sys.controller;

import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.narwal.learn.common.api.PageResult;
import com.narwal.learn.common.api.Result;
import com.narwal.learn.common.security.RequirePerm;
import com.narwal.learn.sys.entity.SysAuditLog;
import com.narwal.learn.sys.mapper.SysAuditLogMapper;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDateTime;

/** 审计日志检索（FR-SYS-02）：按人 / 时间 / 操作类型。 */
@RestController
@RequestMapping("/api/v1/sys/audit-logs")
public class AuditLogController {

    private final SysAuditLogMapper auditLogMapper;

    public AuditLogController(SysAuditLogMapper auditLogMapper) {
        this.auditLogMapper = auditLogMapper;
    }

    @GetMapping
    @RequirePerm("sys:manage")
    public Result<PageResult<SysAuditLog>> page(
            @RequestParam(required = false) Long accountId,
            @RequestParam(required = false) String action,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime to,
            @RequestParam(defaultValue = "1") long pageNum,
            @RequestParam(defaultValue = "20") long pageSize) {
        IPage<SysAuditLog> page = auditLogMapper.selectPage(new Page<>(pageNum, pageSize),
                Wrappers.<SysAuditLog>lambdaQuery()
                        .eq(accountId != null, SysAuditLog::getAccountId, accountId)
                        .eq(action != null && !action.isBlank(), SysAuditLog::getAction, action)
                        .ge(from != null, SysAuditLog::getCreatedAt, from)
                        .le(to != null, SysAuditLog::getCreatedAt, to)
                        .orderByDesc(SysAuditLog::getId));
        return Result.ok(PageResult.of(page.getRecords(), page.getTotal(), pageNum, pageSize));
    }
}
