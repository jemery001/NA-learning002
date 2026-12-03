package com.narwal.learn.notify.controller;

import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.narwal.learn.common.api.PageResult;
import com.narwal.learn.common.api.Result;
import com.narwal.learn.common.security.RequirePerm;
import com.narwal.learn.common.security.UserContext;
import com.narwal.learn.notify.entity.NotifyRecord;
import com.narwal.learn.notify.mapper.NotifyRecordMapper;
import com.narwal.learn.notify.service.NotifyService;
import org.springframework.web.bind.annotation.*;

/** 站内信与触达记录。 */
@RestController
@RequestMapping("/api/v1")
public class NotifyController {

    private final NotifyRecordMapper recordMapper;
    private final NotifyService notifyService;

    public NotifyController(NotifyRecordMapper recordMapper, NotifyService notifyService) {
        this.recordMapper = recordMapper;
        this.notifyService = notifyService;
    }

    @GetMapping("/my/inbox")
    public Result<PageResult<NotifyRecord>> inbox(@RequestParam(defaultValue = "1") long pageNum,
                                                  @RequestParam(defaultValue = "20") long pageSize) {
        IPage<NotifyRecord> page = recordMapper.selectPage(new Page<>(pageNum, pageSize),
                Wrappers.<NotifyRecord>lambdaQuery()
                        .eq(NotifyRecord::getAccountId, UserContext.accountId())
                        .eq(NotifyRecord::getChannel, "INBOX")
                        .orderByDesc(NotifyRecord::getId));
        return Result.ok(PageResult.of(page.getRecords(), page.getTotal(), pageNum, pageSize));
    }

    @GetMapping("/notify/records")
    @RequirePerm({"task:manage", "sys:manage"})
    public Result<PageResult<NotifyRecord>> records(@RequestParam(required = false) String status,
                                                    @RequestParam(required = false) String channel,
                                                    @RequestParam(required = false) String bizKey,
                                                    @RequestParam(defaultValue = "1") long pageNum,
                                                    @RequestParam(defaultValue = "20") long pageSize) {
        IPage<NotifyRecord> page = recordMapper.selectPage(new Page<>(pageNum, pageSize),
                Wrappers.<NotifyRecord>lambdaQuery()
                        .eq(status != null && !status.isBlank(), NotifyRecord::getStatus, status)
                        .eq(channel != null && !channel.isBlank(), NotifyRecord::getChannel, channel)
                        .eq(bizKey != null && !bizKey.isBlank(), NotifyRecord::getBizKey, bizKey)
                        .orderByDesc(NotifyRecord::getId));
        return Result.ok(PageResult.of(page.getRecords(), page.getTotal(), pageNum, pageSize));
    }

    @PostMapping("/notify/records/{id}/resend")
    @RequirePerm({"task:manage", "sys:manage"})
    public Result<String> resend(@PathVariable Long id) {
        return Result.ok(notifyService.resend(id));
    }
}
