package com.narwal.learn.infra.storage;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.security.MessageDigest;
import java.time.Duration;
import java.util.Base64;
import java.util.HexFormat;

/**
 * 本地实现：不接真实对象存储，只产出带 HMAC 签名的地址，验证链路可用性。
 * 生产替换为 MinIO/OSS 的预签名 API，接口不变。
 */
@Component
public class LocalStorageService implements StorageService {

    private final String baseUrl;
    private final String secret;
    private final Path root;

    public LocalStorageService(@Value("${learn.storage.base-url:http://localhost:8080/files}") String baseUrl,
                               @Value("${learn.storage.secret:local-storage-secret}") String secret,
                               @Value("${learn.storage.local-dir:./data/files}") String localDir) {
        this.baseUrl = baseUrl;
        this.secret = secret;
        this.root = Paths.get(localDir).toAbsolutePath().normalize();
    }

    /** 本地存储根目录（资源处理器按此目录对外暴露 /files/**） */
    public Path root() {
        return root;
    }

    @Override
    public void store(String objectKey, byte[] content) {
        try {
            Path target = root.resolve(objectKey).normalize();
            if (!target.startsWith(root)) {
                throw new IllegalArgumentException("非法的 objectKey：" + objectKey);
            }
            Files.createDirectories(target.getParent());
            Files.write(target, content);
        } catch (IOException e) {
            throw new IllegalStateException("写入文件失败：" + objectKey, e);
        }
    }

    @Override
    public String presignedPutUrl(String objectKey, Duration ttl) {
        long expiresAt = System.currentTimeMillis() / 1000 + ttl.toSeconds();
        String sig = sign(objectKey, expiresAt, "upload");
        return "%s/%s?expires=%d&signature=%s".formatted(baseUrl, objectKey, expiresAt, sig);
    }

    @Override
    public String signedPlayUrl(String objectKey, Duration ttl, String userRef) {
        long expiresAt = System.currentTimeMillis() / 1000 + ttl.toSeconds();
        String sig = sign(objectKey, expiresAt, userRef);
        return "%s/%s?expires=%d&uid=%s&signature=%s".formatted(baseUrl, objectKey, expiresAt, userRef, sig);
    }

    @Override
    public boolean verifySignature(String objectKey, long expiresAt, String userRef, String signature) {
        if (expiresAt < System.currentTimeMillis() / 1000) {
            return false;
        }
        return MessageDigest.isEqual(
                sign(objectKey, expiresAt, userRef).getBytes(StandardCharsets.UTF_8),
                signature.getBytes(StandardCharsets.UTF_8));
    }

    private String sign(String objectKey, long expiresAt, String userRef) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            String raw = objectKey + "|" + expiresAt + "|" + userRef;
            byte[] digest = mac.doFinal(raw.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (Exception e) {
            throw new IllegalStateException("sign failed", e);
        }
    }

    @SuppressWarnings("unused")
    private String basic(String value) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(value.getBytes(StandardCharsets.UTF_8));
    }
}
