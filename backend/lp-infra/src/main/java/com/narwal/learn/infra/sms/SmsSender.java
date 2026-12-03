package com.narwal.learn.infra.sms;

/** 短信通道抽象：生产接短信服务商，本地/测试打日志。 */
public interface SmsSender {

    /** @return 服务商 messageId，失败抛异常由上层降级为站内信 */
    String send(String phone, String content, String scene);
}
