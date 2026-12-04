package com.narwal.learn.content.config;

import com.narwal.learn.infra.storage.LocalStorageService;
import com.narwal.learn.infra.storage.StorageService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import java.nio.file.Path;
import java.nio.file.Paths;

/**
 * 本地文件服务：/files/** → 磁盘目录，带签名校验。
 * 生产替换为对象存储/CDN 后，本配置整体移除即可（前端只用签名地址，不感知实现）。
 */
@Configuration
public class FileServingConfig implements WebMvcConfigurer {

    private final StorageService storageService;
    private final String localDir;

    public FileServingConfig(StorageService storageService,
                             @Value("${learn.storage.local-dir:./data/files}") String localDir) {
        this.storageService = storageService;
        this.localDir = localDir;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(new FileSignatureInterceptor(storageService))
                .addPathPatterns("/files/**");
    }

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        Path root = storageService instanceof LocalStorageService local
                ? local.root()
                : Paths.get(localDir).toAbsolutePath().normalize();
        String location = "file:" + root.toString().replace('\\', '/') + "/";
        registry.addResourceHandler("/files/**")
                .addResourceLocations(location)
                .setCacheControl(org.springframework.http.CacheControl.maxAge(java.time.Duration.ofMinutes(10)));
    }
}
