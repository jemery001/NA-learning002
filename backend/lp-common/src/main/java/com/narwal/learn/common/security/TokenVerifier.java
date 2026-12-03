package com.narwal.learn.common.security;

import java.util.Optional;

/**
 * JWT 校验扩展点：lp-infra 实现（jjwt），lp-common 只依赖接口，避免反向依赖。
 * 校验内容包括签名、过期时间与 token_version（停用/强制下线即失效）。
 */
public interface TokenVerifier {

    Optional<CurrentUser> verify(String token);
}
