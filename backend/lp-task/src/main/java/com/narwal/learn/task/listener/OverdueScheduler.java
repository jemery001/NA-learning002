package com.narwal.learn.task.listener;

import com.narwal.learn.task.service.TaskService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** 逾期扫描：每 5 分钟把超过截止时间的实例置为 OVERDUE（BR-04）。 */
@Slf4j
@Component
public class OverdueScheduler {

    private final TaskService taskService;

    public OverdueScheduler(TaskService taskService) {
        this.taskService = taskService;
    }

    @Scheduled(fixedDelayString = "${learn.task.overdue-scan-interval-ms:300000}", initialDelay = 60000)
    public void scan() {
        int changed = taskService.markOverdue();
        if (changed > 0) {
            log.info("overdue scan marked {} assignments", changed);
        }
    }
}
