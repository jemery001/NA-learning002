package com.narwal.learn.infra.cache;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;

/**
 * 内存实现（单机开发 / 测试）。生产必须切 Redis：多实例间验证码、token_version 需共享。
 */
@Component
@ConditionalOnProperty(name = "learn.cache.type", havingValue = "memory", matchIfMissing = true)
public class MemoryCacheStore implements CacheStore {

    private record Entry(String value, long expireAtMillis) {
        boolean expired() {
            return expireAtMillis > 0 && System.currentTimeMillis() > expireAtMillis;
        }
    }

    private final Map<String, Entry> store = new ConcurrentHashMap<>();

    @Override
    public void set(String key, String value, Duration ttl) {
        store.put(key, new Entry(value, expireAt(ttl)));
    }

    @Override
    public String get(String key) {
        Entry e = store.get(key);
        if (e == null) {
            return null;
        }
        if (e.expired()) {
            store.remove(key);
            return null;
        }
        return e.value();
    }

    @Override
    public void delete(String key) {
        store.remove(key);
    }

    @Override
    public long increment(String key, Duration ttl) {
        Entry current = store.get(key);
        if (current == null || current.expired()) {
            AtomicLong counter = new AtomicLong(1);
            store.put(key, new Entry(String.valueOf(counter.get()), expireAt(ttl)));
            return counter.get();
        }
        long next = Long.parseLong(current.value()) + 1;
        store.put(key, new Entry(String.valueOf(next), current.expireAtMillis()));
        return next;
    }

    @Override
    public boolean setIfAbsent(String key, String value, Duration ttl) {
        Entry current = store.get(key);
        if (current != null && !current.expired()) {
            return false;
        }
        store.put(key, new Entry(value, expireAt(ttl)));
        return true;
    }

    private long expireAt(Duration ttl) {
        return ttl == null || ttl.isZero() ? 0 : System.currentTimeMillis() + ttl.toMillis();
    }
}
