package com.narwal.learn.content.config;

import com.narwal.learn.infra.storage.StorageService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.web.servlet.HandlerInterceptor;

import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;

/**
 * 文件访问签名校验（FR-RES-07）：
 * /files/** 必须带 expires / uid / signature，地址被复制到别处或过期即 403。
 * 校验通过后交给 Spring 资源处理器，Range 请求（视频拖动）由其原生支持。
 */
public class FileSignatureInterceptor implements HandlerInterceptor {

    private static final String PREFIX = "/files/";

    private final StorageService storageService;

    public FileSignatureInterceptor(StorageService storageService) {
        this.storageService = storageService;
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler)
            throws Exception {
        String uri = URLDecoder.decode(request.getRequestURI(), StandardCharsets.UTF_8);
        int index = uri.indexOf(PREFIX);
        if (index < 0) {
            deny(response, "非法资源路径");
            return false;
        }
        String objectKey = uri.substring(index + PREFIX.length());
        String expires = request.getParameter("expires");
        String uid = request.getParameter("uid");
        String signature = request.getParameter("signature");
        if (expires == null || uid == null || signature == null) {
            deny(response, "缺少访问签名");
            return false;
        }
        long expiresAt;
        try {
            expiresAt = Long.parseLong(expires);
        } catch (NumberFormatException e) {
            deny(response, "签名参数非法");
            return false;
        }
        if (!storageService.verifySignature(objectKey, expiresAt, uid, signature)) {
            deny(response, "访问地址已过期或无效");
            return false;
        }
        return true;
    }

    private void deny(HttpServletResponse response, String message) throws Exception {
        response.setStatus(HttpServletResponse.SC_FORBIDDEN);
        response.setContentType("application/json;charset=UTF-8");
        response.getWriter().write("{\"code\":40300,\"errorKey\":\"FILE_FORBIDDEN\",\"message\":\"%s\"}"
                .formatted(message));
    }
}
