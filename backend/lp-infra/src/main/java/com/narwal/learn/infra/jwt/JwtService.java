package com.narwal.learn.infra.jwt;

import com.narwal.learn.common.security.CurrentUser;
import com.narwal.learn.common.security.TokenVerifier;
import com.narwal.learn.infra.cache.CacheStore;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.Date;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;

/**
 * JWT 签发与校验（ADR-08）。无状态横向扩容；token_version 支持停用/强制下线即时失效。
 */
@Component
@EnableConfigurationProperties(JwtProperties.class)
public class JwtService implements TokenVerifier {

    private static final String CLAIM_TENANT = "tid";
    private static final String CLAIM_NAME = "name";
    private static final String CLAIM_TYPE = "type";
    private static final String CLAIM_ROLES = "roles";
    private static final String CLAIM_SCOPE = "scope";
    private static final String CLAIM_TOKEN_TYPE = "typ";
    private static final String CLAIM_VERSION = "ver";

    private final JwtProperties properties;
    private final CacheStore cacheStore;
    private final SecretKey key;

    public JwtService(JwtProperties properties, CacheStore cacheStore) {
        this.properties = properties;
        this.cacheStore = cacheStore;
        this.key = Keys.hmacShaKeyFor(properties.getSecret().getBytes(StandardCharsets.UTF_8));
    }

    public String issueAccessToken(CurrentUser user) {
        Instant now = Instant.now();
        return Jwts.builder()
                .subject(String.valueOf(user.accountId()))
                .claim(CLAIM_TENANT, user.tenantId())
                .claim(CLAIM_NAME, user.name())
                .claim(CLAIM_TYPE, user.type())
                .claim(CLAIM_ROLES, List.copyOf(user.roles() == null ? Set.of() : user.roles()))
                .claim(CLAIM_SCOPE, user.scope())
                .claim(CLAIM_TOKEN_TYPE, "access")
                .claim(CLAIM_VERSION, currentVersion(user.accountId()))
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plus(properties.getAccessTtl())))
                .signWith(key)
                .compact();
    }

    public String issueRefreshToken(Long accountId, Long tenantId) {
        Instant now = Instant.now();
        String tokenId = java.util.UUID.randomUUID().toString();
        String token = Jwts.builder()
                .subject(String.valueOf(accountId))
                .id(tokenId)
                .claim(CLAIM_TENANT, tenantId)
                .claim(CLAIM_TOKEN_TYPE, "refresh")
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plus(properties.getRefreshTtl())))
                .signWith(key)
                .compact();
        // refresh 白名单：登出即可吊销（Redis / 内存实现均可）
        cacheStore.set("auth:refresh:" + tokenId, String.valueOf(accountId), properties.getRefreshTtl());
        return token;
    }

    public Optional<Claims> parse(String token) {
        try {
            return Optional.of(Jwts.parser().verifyWith(key).build().parseSignedClaims(token).getPayload());
        } catch (Exception e) {
            return Optional.empty();
        }
    }

    @Override
    public Optional<CurrentUser> verify(String token) {
        return parse(token).flatMap(claims -> {
            if (!"access".equals(claims.get(CLAIM_TOKEN_TYPE, String.class))) {
                return Optional.empty();
            }
            Long accountId = Long.valueOf(claims.getSubject());
            long tokenVersion = claims.get(CLAIM_VERSION) == null
                    ? 0L : ((Number) claims.get(CLAIM_VERSION)).longValue();
            if (tokenVersion != currentVersion(accountId)) {
                return Optional.empty();
            }
            Set<String> roles = new LinkedHashSet<>();
            Object rawRoles = claims.get(CLAIM_ROLES);
            if (rawRoles instanceof List<?> list) {
                list.forEach(r -> roles.add(String.valueOf(r)));
            }
            return Optional.of(new CurrentUser(
                    accountId,
                    claims.get(CLAIM_TENANT) == null ? 1L : ((Number) claims.get(CLAIM_TENANT)).longValue(),
                    claims.get(CLAIM_NAME, String.class),
                    claims.get(CLAIM_TYPE, String.class),
                    roles,
                    claims.get(CLAIM_SCOPE, String.class)));
        });
    }

    /** 校验 refresh token 并返回账号 ID（一次性使用：调用方负责吊销） */
    public Optional<Long> verifyRefresh(String token) {
        return parse(token).flatMap(claims -> {
            if (!"refresh".equals(claims.get(CLAIM_TOKEN_TYPE, String.class))) {
                return Optional.empty();
            }
            String tokenId = claims.getId();
            String cached = cacheStore.get("auth:refresh:" + tokenId);
            if (cached == null) {
                return Optional.empty();
            }
            return Optional.of(Long.valueOf(claims.getSubject()));
        });
    }

    public void revokeRefresh(String token) {
        parse(token).ifPresent(claims -> cacheStore.delete("auth:refresh:" + claims.getId()));
    }

    public void revokeAll(Long accountId) {
        String key = "auth:token-version:" + accountId;
        long next = currentVersion(accountId) + 1;
        cacheStore.set(key, String.valueOf(next), Duration.ofDays(30));
    }

    public long currentVersion(Long accountId) {
        String v = cacheStore.get("auth:token-version:" + accountId);
        return v == null ? 0L : Long.parseLong(v);
    }
}
