package com.narwal.learn.auth.service;

import com.narwal.learn.common.api.ErrorCode;
import com.narwal.learn.common.exception.BizException;
import com.narwal.learn.common.util.Mask;
import com.narwal.learn.infra.cache.CacheStore;
import com.narwal.learn.infra.sms.SmsSender;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.security.SecureRandom;
import java.time.Duration;
import java.time.LocalDate;

/**
 * 短信验证码（需求 7.3）：
 * 6 位数字 / 5 分钟有效 / 同号 60s 一次 / 日上限 / 同 IP 每小时上限 / 错 5 次锁 10 分钟。
 * 校验采用「先校验后删除」，避免并发重放。
 */
@Slf4j
@Service
public class SmsCodeService {

    private static final SecureRandom RANDOM = new SecureRandom();

    private final CacheStore cacheStore;
    private final SmsSender smsSender;
    private final boolean exposeCode;
    private final Duration codeTtl;
    private final Duration sendInterval;
    private final int dailyLimit;
    private final int errorLimit;
    private final Duration lockTtl;

    public SmsCodeService(CacheStore cacheStore, SmsSender smsSender,
                          @Value("${learn.auth.expose-code:false}") boolean exposeCode,
                          @Value("${learn.auth.sms-code-ttl:5m}") Duration codeTtl,
                          @Value("${learn.auth.sms-send-interval:60s}") Duration sendInterval,
                          @Value("${learn.auth.sms-daily-limit:10}") int dailyLimit,
                          @Value("${learn.auth.sms-error-limit:5}") int errorLimit,
                          @Value("${learn.auth.sms-lock-ttl:10m}") Duration lockTtl) {
        this.cacheStore = cacheStore;
        this.smsSender = smsSender;
        this.exposeCode = exposeCode;
        this.codeTtl = codeTtl;
        this.sendInterval = sendInterval;
        this.dailyLimit = dailyLimit;
        this.errorLimit = errorLimit;
        this.lockTtl = lockTtl;
    }

    /** @return 验证码（仅 expose-code=true 时返回，生产为 null） */
    public String send(String phone, String clientIp, String scene) {
        if (!cacheStore.setIfAbsent("sms:interval:" + phone, "1", sendInterval)) {
            throw new BizException(ErrorCode.SMS_TOO_FREQUENT, "验证码发送过于频繁，请稍后再试");
        }
        long daily = cacheStore.increment("sms:daily:" + phone + ":" + LocalDate.now(), Duration.ofDays(1));
        if (daily > dailyLimit) {
            throw new BizException(ErrorCode.SMS_TOO_FREQUENT, "今日验证码发送次数已达上限");
        }
        if (clientIp != null) {
            long ipCount = cacheStore.increment("sms:ip:" + clientIp, Duration.ofHours(1));
            if (ipCount > 20) {
                throw new BizException(ErrorCode.SMS_TOO_FREQUENT, "请求过于频繁，请稍后再试");
            }
        }
        String code = String.format("%06d", RANDOM.nextInt(1_000_000));
        cacheStore.set("sms:code:" + phone, code, codeTtl);
        smsSender.send(phone, "【纳沃学习】验证码 " + code + "，5 分钟内有效。", scene);
        log.info("sms code issued phone={} scene={}", Mask.phone(phone), scene);
        return exposeCode ? code : null;
    }

    /** 校验通过后立即删除；失败累加计数，超限锁定 */
    public void verify(String phone, String code) {
        if (cacheStore.get("sms:lock:" + phone) != null) {
            throw new BizException(ErrorCode.SMS_CODE_LOCKED, "验证码错误次数过多，请 10 分钟后再试");
        }
        String cached = cacheStore.get("sms:code:" + phone);
        if (cached == null) {
            throw new BizException(ErrorCode.SMS_CODE_INVALID, "验证码已过期，请重新获取");
        }
        if (!cached.equals(code)) {
            long errors = cacheStore.increment("sms:err:" + phone, lockTtl);
            if (errors >= errorLimit) {
                cacheStore.set("sms:lock:" + phone, "1", lockTtl);
            }
            throw new BizException(ErrorCode.SMS_CODE_INVALID, "验证码不正确");
        }
        cacheStore.delete("sms:code:" + phone);
        cacheStore.delete("sms:err:" + phone);
    }
}
