package com.narwal.learn.exam.service;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.narwal.learn.common.port.PaperVersionPort;
import com.narwal.learn.exam.entity.Paper;
import com.narwal.learn.exam.entity.PaperVersion;
import com.narwal.learn.exam.mapper.PaperMapper;
import com.narwal.learn.exam.mapper.PaperVersionMapper;
import org.springframework.stereotype.Component;

/** 试卷版本端口实现：任务快照与考试引擎共用同一份版本定义。 */
@Component
public class PaperVersionPortImpl implements PaperVersionPort {

    private final PaperVersionMapper versionMapper;
    private final PaperMapper paperMapper;

    public PaperVersionPortImpl(PaperVersionMapper versionMapper, PaperMapper paperMapper) {
        this.versionMapper = versionMapper;
        this.paperMapper = paperMapper;
    }

    @Override
    public Long latestPublishedVersionId(Long paperId) {
        PaperVersion version = versionMapper.selectOne(Wrappers.<PaperVersion>lambdaQuery()
                .eq(PaperVersion::getPaperId, paperId)
                .eq(PaperVersion::getStatus, "PUBLISHED")
                .orderByDesc(PaperVersion::getVersionNo)
                .last("limit 1"));
        return version == null ? null : version.getId();
    }

    @Override
    public PaperSnapshot getVersion(Long paperVersionId) {
        PaperVersion version = versionMapper.selectById(paperVersionId);
        if (version == null) {
            return null;
        }
        Paper paper = paperMapper.selectById(version.getPaperId());
        return new PaperSnapshot(version.getId(), version.getPaperId(),
                paper == null ? "" : paper.getTitle(), version.getStatus(),
                version.getPassLine() == null ? java.math.BigDecimal.valueOf(60) : version.getPassLine(),
                version.getDurationMin() == null ? 60 : version.getDurationMin(),
                version.getMaxAttempts() == null ? 3 : version.getMaxAttempts(),
                version.getScorePolicy() == null ? "HIGHEST" : version.getScorePolicy(),
                version.getAllowRetakeAfterPass() != null && version.getAllowRetakeAfterPass() == 1,
                version.getSwitchLimit() == null ? 5 : version.getSwitchLimit(),
                version.getShowAnswer() != null && version.getShowAnswer() == 1);
    }
}
