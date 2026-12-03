package com.narwal.learn.exam.listener;

import com.narwal.learn.exam.service.ExamService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** 考试超时扫描：每分钟把超过 deadline 的 IN_PROGRESS 记录强制交卷。 */
@Slf4j
@Component
public class ExamTimeoutScheduler {

    private final ExamService examService;

    public ExamTimeoutScheduler(ExamService examService) {
        this.examService = examService;
    }

    @Scheduled(fixedDelayString = "${learn.exam.timeout-scan-interval-ms:60000}", initialDelay = 30000)
    public void scan() {
        int count = examService.autoSubmitExpired();
        if (count > 0) {
            log.info("exam timeout auto-submitted {} attempts", count);
        }
    }
}
