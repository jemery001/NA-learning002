package com.narwal.learn.task.service;

import com.narwal.learn.common.util.Json;

/**
 * 任务规则快照（BR-02 完成判定 + 4.3.2 规则也快照）。
 * 规则变更不应影响已开始的人，故随快照一并冻结。
 */
public record TaskRule(int courseCompletionPct, boolean requireCourse, boolean requireExam, String mode) {

    public static TaskRule of(String taskForm, Integer completionPct, String mode) {
        boolean requireCourse = !"EXAM".equals(taskForm);
        boolean requireExam = !"STUDY".equals(taskForm);
        int pct = completionPct == null ? 100 : completionPct;
        return new TaskRule(pct, requireCourse, requireExam, mode == null ? "AND" : mode);
    }

    public static TaskRule parse(String json) {
        if (json == null || json.isBlank()) {
            return new TaskRule(100, true, false, "AND");
        }
        return Json.read(json, TaskRule.class);
    }

    public String toJson() {
        return Json.write(this);
    }
}
