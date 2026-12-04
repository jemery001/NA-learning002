package com.narwal.learn.infra.storage;

import java.time.Duration;

/**
 * 对象存储抽象（MinIO / OSS 可切换）。
 * 播放地址签名 + 有效期，杜绝把地址复制到别处或过期后仍可访问（FR-RES-07）。
 */
public interface StorageService {

    String presignedPutUrl(String objectKey, Duration ttl);

    String signedPlayUrl(String objectKey, Duration ttl, String userRef);

    boolean verifySignature(String objectKey, long expiresAt, String userRef, String signature);

    /** 本地/对象存储写入（生产替换为直传后由客户端写入，这里用于应用侧落盘） */
    void store(String objectKey, byte[] content);
}
