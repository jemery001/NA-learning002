package com.narwal.learn.infra.cache;

import java.time.Duration;

/**
 * 缓存抽象：验证码、token_version、频控计数、进度聚合都走这里。
 * 本地开发用内存实现，生产切 Redis 实现（接口不变，业务代码零改动）。
 */
public interface CacheStore {

    void set(String key, String value, Duration ttl);

    String get(String key);

    void delete(String key);

    /** 自增并在首次写入时设置过期，返回自增后的值 */
    long increment(String key, Duration ttl);

    boolean setIfAbsent(String key, String value, Duration ttl);
}
