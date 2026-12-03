package com.narwal.learn.common.config;

import com.narwal.learn.common.security.AuthInterceptor;
import com.narwal.learn.common.security.PermissionProvider;
import com.narwal.learn.common.security.TokenVerifier;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/**
 * Web 层装配：登录拦截、CORS。
 * 登录/刷新/验证码接口放行，其余 /api/v1/** 全部要求 Bearer token。
 */
@Configuration
public class WebConfig implements WebMvcConfigurer {

    private final TokenVerifier tokenVerifier;
    private final PermissionProvider permissionProvider;

    public WebConfig(TokenVerifier tokenVerifier, PermissionProvider permissionProvider) {
        this.tokenVerifier = tokenVerifier;
        this.permissionProvider = permissionProvider;
    }

    @Bean
    public AuthInterceptor authInterceptor() {
        return new AuthInterceptor(tokenVerifier, permissionProvider);
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(authInterceptor())
                .addPathPatterns("/api/v1/**")
                .excludePathPatterns(
                        "/api/v1/auth/sms/send",
                        "/api/v1/auth/mobile/login",
                        "/api/v1/auth/dingtalk/login",
                        "/api/v1/auth/refresh",
                        "/api/v1/open/**",
                        "/api/v1/track/**"
                );
    }

    @Override
    public void addCorsMappings(CorsRegistry registry) {
        registry.addMapping("/api/**")
                .allowedOriginPatterns("*")
                .allowedMethods("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS")
                .allowedHeaders("*")
                .exposedHeaders("X-Request-Id", "X-Trace-Id", "Retry-After")
                .maxAge(3600);
    }
}
