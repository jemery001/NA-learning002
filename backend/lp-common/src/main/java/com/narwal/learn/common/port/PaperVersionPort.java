package com.narwal.learn.common.port;

/**
 * 试卷版本查询端口。
 * 任务模块需要「首次触达快照」锁定试卷版本，但 exam 依赖 task（开考要校验任务实例），
 * 直接依赖会成环。故在 common 定义端口，由 exam 实现，方向保持 api → application → domain。
 */
public interface PaperVersionPort {

    /** 最新已发布版本 ID，无已发布版本返回 null */
    Long latestPublishedVersionId(Long paperId);

    PaperSnapshot getVersion(Long paperVersionId);

    record PaperSnapshot(Long id, Long paperId, String title, String status, java.math.BigDecimal passLine,
                         int durationMin, int maxAttempts, String scorePolicy, boolean allowRetakeAfterPass,
                         int switchLimit, boolean showAnswer) {
    }
}
