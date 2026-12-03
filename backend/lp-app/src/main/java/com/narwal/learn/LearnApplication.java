package com.narwal.learn;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableAsync;
import org.springframework.scheduling.annotation.EnableScheduling;

/**
 * 模块化单体启动类（ADR-01）：8000 账号规模下，先按 Maven 模块划边界，
 * 压力边界出现（见方案 3.3）再拆服务，不提前引入分布式事务与运维成本。
 */
@EnableAsync
@EnableScheduling
@SpringBootApplication(scanBasePackages = "com.narwal.learn")
public class LearnApplication {

    public static void main(String[] args) {
        SpringApplication.run(LearnApplication.class, args);
    }
}
