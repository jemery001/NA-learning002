package com.narwal.learn.sys.controller;

import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.narwal.learn.common.api.PageResult;
import com.narwal.learn.common.api.Result;
import com.narwal.learn.common.security.RequirePerm;
import com.narwal.learn.sys.entity.SysErrorLog;
import com.narwal.learn.sys.mapper.SysErrorLogMapper;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * 异常日志查询与指纹聚合（FR-LOG-05/13）。
 * 查询维度：时间 / 级别 / 来源 / 模块 / 错误码 / traceId / 处理状态。
 */
@RestController
@RequestMapping("/api/v1/sys/error-logs")
public class ErrorLogController {

    private final SysErrorLogMapper errorLogMapper;

    public ErrorLogController(SysErrorLogMapper errorLogMapper) {
        this.errorLogMapper = errorLogMapper;
    }

    @GetMapping
    @RequirePerm({"sys:manage", "export:log"})
    public Result<PageResult<SysErrorLog>> page(
            @RequestParam(required = false) String level,
            @RequestParam(required = false) String module,
            @RequestParam(required = false) String errorCode,
            @RequestParam(required = false) String traceId,
            @RequestParam(required = false) Integer handled,
            @RequestParam(defaultValue = "1") long pageNum,
            @RequestParam(defaultValue = "20") long pageSize) {
        IPage<SysErrorLog> page = errorLogMapper.selectPage(new Page<>(pageNum, pageSize),
                Wrappers.<SysErrorLog>lambdaQuery()
                        .eq(level != null && !level.isBlank(), SysErrorLog::getLevel, level)
                        .eq(module != null && !module.isBlank(), SysErrorLog::getModule, module)
                        .eq(errorCode != null && !errorCode.isBlank(), SysErrorLog::getErrorCode, errorCode)
                        .eq(traceId != null && !traceId.isBlank(), SysErrorLog::getTraceId, traceId)
                        .eq(handled != null, SysErrorLog::getHandled, handled)
                        .orderByDesc(SysErrorLog::getId));
        return Result.ok(PageResult.of(page.getRecords(), page.getTotal(), pageNum, pageSize));
    }

    /** 同类异常按指纹折叠，展示出现次数与最近发生时间，避免循环报错刷屏 */
    @GetMapping("/fingerprints")
    @RequirePerm({"sys:manage", "export:log"})
    public Result<List<Map<String, Object>>> fingerprints() {
        return Result.ok(errorLogMapper.aggregateByFingerprint());
    }

    @PatchMapping("/{id}/handled")
    @RequirePerm("sys:manage")
    public Result<Void> markHandled(@PathVariable Long id) {
        SysErrorLog update = new SysErrorLog();
        update.setId(id);
        update.setHandled(1);
        errorLogMapper.updateById(update);
        return Result.ok();
    }
}
