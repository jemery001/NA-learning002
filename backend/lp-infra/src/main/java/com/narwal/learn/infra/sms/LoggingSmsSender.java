package com.narwal.learn.infra.sms;

import com.narwal.learn.common.util.Mask;
import com.narwal.learn.common.util.Ulid;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

/** 本地实现：只打日志（手机号脱敏），不发真实短信。 */
@Slf4j
@Component
@ConditionalOnProperty(name = "learn.sms.provider", havingValue = "log", matchIfMissing = true)
public class LoggingSmsSender implements SmsSender {

    @Override
    public String send(String phone, String content, String scene) {
        log.info("sms sent scene={} phone={} content={}", scene, Mask.phone(phone), content);
        return "local-" + Ulid.next();
    }
}
