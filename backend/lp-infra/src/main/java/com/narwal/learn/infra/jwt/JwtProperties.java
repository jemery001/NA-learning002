package com.narwal.learn.infra.jwt;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.time.Duration;

@ConfigurationProperties(prefix = "learn.jwt")
public class JwtProperties {

    /** HMAC-SHA256 密钥，长度需 >= 32 字节；生产从密钥托管注入，不入库不入日志 */
    private String secret = "narwal-learn-platform-dev-secret-key-please-override";

    private Duration accessTtl = Duration.ofHours(2);

    private Duration refreshTtl = Duration.ofDays(7);

    public String getSecret() {
        return secret;
    }

    public void setSecret(String secret) {
        this.secret = secret;
    }

    public Duration getAccessTtl() {
        return accessTtl;
    }

    public void setAccessTtl(Duration accessTtl) {
        this.accessTtl = accessTtl;
    }

    public Duration getRefreshTtl() {
        return refreshTtl;
    }

    public void setRefreshTtl(Duration refreshTtl) {
        this.refreshTtl = refreshTtl;
    }
}
