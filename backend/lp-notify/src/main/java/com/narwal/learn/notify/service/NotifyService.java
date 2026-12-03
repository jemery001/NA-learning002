package com.narwal.learn.notify.service;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.narwal.learn.common.tenant.TenantContext;
import com.narwal.learn.common.util.Mask;
import com.narwal.learn.infra.cache.CacheStore;
import com.narwal.learn.infra.sms.SmsSender;
import com.narwal.learn.notify.entity.NotifyRecord;
import com.narwal.learn.notify.entity.NotifyTemplate;
import com.narwal.learn.notify.mapper.NotifyRecordMapper;
import com.narwal.learn.notify.mapper.NotifyTemplateMapper;
import com.narwal.learn.org.api.OrgQueryService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 消息通知（FR-MSG-01~05）：
 * 路由策略 INTERNAL → 钉钉工作通知 + 站内信；EXTERNAL → 短信 + 站内信。
 * 短信日频控 5 条，超限降级站内信；失败记录可查、可重发。
 */
@Slf4j
@Service
public class NotifyService {

    private static final int SMS_DAILY_LIMIT = 5;

    private final NotifyTemplateMapper templateMapper;
    private final NotifyRecordMapper recordMapper;
    private final SmsSender smsSender;
    private final CacheStore cacheStore;
    private final OrgQueryService orgQueryService;

    public NotifyService(NotifyTemplateMapper templateMapper, NotifyRecordMapper recordMapper, SmsSender smsSender,
                         CacheStore cacheStore, OrgQueryService orgQueryService) {
        this.templateMapper = templateMapper;
        this.recordMapper = recordMapper;
        this.smsSender = smsSender;
        this.cacheStore = cacheStore;
        this.orgQueryService = orgQueryService;
    }

    /** 按人员类型路由通道并发送，返回各通道结果 */
    public Map<String, String> send(String templateCode, Long accountId, Map<String, String> vars, String bizKey) {
        Map<String, String> results = new LinkedHashMap<>();
        OrgQueryService.AccountBrief account = orgQueryService.getBrief(accountId);
        if (account == null) {
            return Map.of("result", "ACCOUNT_NOT_FOUND");
        }
        List<String> channels = "INTERNAL".equals(account.type())
                ? List.of("DINGTALK", "INBOX")
                : List.of("SMS", "INBOX");
        for (String channel : channels) {
            results.put(channel, sendOne(templateCode, channel, account, vars, bizKey));
        }
        return results;
    }

    private String sendOne(String templateCode, String channel, OrgQueryService.AccountBrief account,
                           Map<String, String> vars, String bizKey) {
        NotifyTemplate template = templateMapper.selectOne(Wrappers.<NotifyTemplate>lambdaQuery()
                .eq(NotifyTemplate::getCode, templateCode)
                .eq(NotifyTemplate::getChannel, channel)
                .eq(NotifyTemplate::getEnabled, 1)
                .last("limit 1"));
        if (template == null) {
            return "NO_TEMPLATE";
        }
        String title = render(template.getTitleTpl(), vars);
        String content = render(template.getBodyTpl(), vars);

        NotifyRecord record = new NotifyRecord();
        record.setTenantId(TenantContext.get());
        record.setTemplateCode(templateCode);
        record.setChannel(channel);
        record.setAccountId(account.id());
        record.setTitle(title);
        record.setContent(content);
        record.setBizKey(bizKey);
        record.setCreatedAt(LocalDateTime.now());
        record.setStatus("PENDING");
        recordMapper.insert(record);

        try {
            switch (channel) {
                case "SMS" -> {
                    String phone = orgQueryService.mobileOf(account.id());
                    record.setPhoneMasked(Mask.phone(phone));
                    long sent = cacheStore.increment("notify:sms:" + phone + ":" + LocalDate.now(), Duration.ofDays(1));
                    if (sent > SMS_DAILY_LIMIT) {
                        record.setStatus("DEGRADED");
                        record.setErrorMsg("短信日频控超限，已转站内信");
                        break;
                    }
                    record.setExternalId(smsSender.send(phone, content, templateCode));
                    record.setStatus("SENT");
                }
                case "DINGTALK" -> {
                    // 一期以日志模拟工作通知；接入钉钉开放平台后替换为消息 API
                    log.info("dingtalk work notify accountId={} title={}", account.id(), title);
                    record.setExternalId("dingtalk-local");
                    record.setStatus("SENT");
                }
                default -> record.setStatus("SENT");
            }
        } catch (Exception e) {
            record.setStatus("FAILED");
            record.setErrorMsg(e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage());
            log.warn("notify send failed code={} channel={} accountId={}", templateCode, channel, account.id());
        }
        recordMapper.updateById(record);
        return record.getStatus();
    }

    /** 重发失败项（FR-MSG-04） */
    public String resend(Long recordId) {
        NotifyRecord record = recordMapper.selectById(recordId);
        if (record == null) {
            return "NOT_FOUND";
        }
        try {
            if ("SMS".equals(record.getChannel())) {
                String phone = orgQueryService.mobileOf(record.getAccountId());
                record.setExternalId(smsSender.send(phone, record.getContent(), record.getTemplateCode()));
            }
            record.setStatus("SENT");
            record.setErrorMsg(null);
        } catch (Exception e) {
            record.setStatus("FAILED");
            record.setErrorMsg(e.getMessage());
        }
        recordMapper.updateById(record);
        return record.getStatus();
    }

    private String render(String template, Map<String, String> vars) {
        String result = template;
        if (vars != null) {
            for (Map.Entry<String, String> entry : vars.entrySet()) {
                result = result.replace("{" + entry.getKey() + "}", entry.getValue() == null ? "" : entry.getValue());
            }
        }
        return result;
    }
}
