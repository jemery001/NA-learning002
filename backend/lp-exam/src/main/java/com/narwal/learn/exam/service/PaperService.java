package com.narwal.learn.exam.service;

import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.narwal.learn.common.api.ErrorCode;
import com.narwal.learn.common.exception.BizException;
import com.narwal.learn.common.security.UserContext;
import com.narwal.learn.common.tenant.TenantContext;
import com.narwal.learn.exam.entity.Paper;
import com.narwal.learn.exam.entity.PaperQuestion;
import com.narwal.learn.exam.entity.PaperRule;
import com.narwal.learn.exam.entity.PaperVersion;
import com.narwal.learn.exam.entity.Question;
import com.narwal.learn.exam.entity.QuestionOption;
import com.narwal.learn.exam.mapper.PaperMapper;
import com.narwal.learn.exam.mapper.PaperQuestionMapper;
import com.narwal.learn.exam.mapper.PaperRuleMapper;
import com.narwal.learn.exam.mapper.PaperVersionMapper;
import com.narwal.learn.exam.mapper.QuestionMapper;
import com.narwal.learn.exam.mapper.QuestionOptionMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * 试卷与组卷（FR-EXAM-01~03）。
 * 固定组卷：手工选题；随机组卷：按题型/难度抽题，开考时固化到 attempt.question_snapshot。
 */
@Service
public class PaperService {

    private final PaperMapper paperMapper;
    private final PaperVersionMapper versionMapper;
    private final PaperQuestionMapper paperQuestionMapper;
    private final PaperRuleMapper ruleMapper;
    private final QuestionMapper questionMapper;
    private final QuestionOptionMapper optionMapper;

    public PaperService(PaperMapper paperMapper, PaperVersionMapper versionMapper,
                        PaperQuestionMapper paperQuestionMapper, PaperRuleMapper ruleMapper,
                        QuestionMapper questionMapper, QuestionOptionMapper optionMapper) {
        this.paperMapper = paperMapper;
        this.versionMapper = versionMapper;
        this.paperQuestionMapper = paperQuestionMapper;
        this.ruleMapper = ruleMapper;
        this.questionMapper = questionMapper;
        this.optionMapper = optionMapper;
    }

    public IPage<Paper> page(String keyword, long pageNum, long pageSize) {
        return paperMapper.selectPage(new Page<>(pageNum, pageSize), Wrappers.<Paper>lambdaQuery()
                .like(keyword != null && !keyword.isBlank(), Paper::getTitle, keyword)
                .orderByDesc(Paper::getId));
    }

    @Transactional
    public Paper create(PaperCommand command) {
        Paper paper = new Paper();
        paper.setTenantId(TenantContext.get());
        paper.setTitle(command.title());
        paper.setStatus("DRAFT");
        paper.setCreatedBy(UserContext.get() == null ? null : UserContext.get().accountId());
        paper.setCreatedAt(LocalDateTime.now());
        paper.setUpdatedAt(LocalDateTime.now());
        paperMapper.insert(paper);

        PaperVersion version = newVersion(paper.getId(), 1, command);
        versionMapper.insert(version);
        writeStructure(version.getId(), command);

        Paper update = new Paper();
        update.setId(paper.getId());
        update.setLatestVersionId(version.getId());
        paperMapper.updateById(update);
        paper.setLatestVersionId(version.getId());
        return paper;
    }

    /** 编辑已发布试卷 → 生成新 DRAFT 版本，历史考试按原版本判分（FR-QB-06） */
    @Transactional
    public PaperVersion edit(Long paperId, PaperCommand command) {
        Paper paper = requirePaper(paperId);
        PaperVersion latest = versionMapper.selectOne(Wrappers.<PaperVersion>lambdaQuery()
                .eq(PaperVersion::getPaperId, paperId)
                .orderByDesc(PaperVersion::getVersionNo)
                .last("limit 1"));
        PaperVersion target;
        if (latest != null && "DRAFT".equals(latest.getStatus())) {
            target = latest;
            paperQuestionMapper.delete(Wrappers.<PaperQuestion>lambdaQuery()
                    .eq(PaperQuestion::getPaperVersionId, target.getId()));
            ruleMapper.delete(Wrappers.<PaperRule>lambdaQuery()
                    .eq(PaperRule::getPaperVersionId, target.getId()));
        } else {
            target = newVersion(paperId, latest == null ? 1 : latest.getVersionNo() + 1, command);
            versionMapper.insert(target);
        }
        writeStructure(target.getId(), command);

        Paper update = new Paper();
        update.setId(paperId);
        update.setTitle(command.title());
        update.setLatestVersionId(target.getId());
        update.setUpdatedAt(LocalDateTime.now());
        paperMapper.updateById(update);
        return target;
    }

    @Transactional
    public PaperVersion publish(Long paperId) {
        Paper paper = requirePaper(paperId);
        PaperVersion draft = versionMapper.selectOne(Wrappers.<PaperVersion>lambdaQuery()
                .eq(PaperVersion::getPaperId, paperId)
                .eq(PaperVersion::getStatus, "DRAFT")
                .orderByDesc(PaperVersion::getVersionNo)
                .last("limit 1"));
        if (draft == null) {
            throw new BizException(ErrorCode.STATE_CONFLICT, "没有待发布的草稿版本");
        }
        List<PaperQuestion> fixed = paperQuestionMapper.selectList(Wrappers.<PaperQuestion>lambdaQuery()
                .eq(PaperQuestion::getPaperVersionId, draft.getId()));
        List<PaperRule> rules = ruleMapper.selectList(Wrappers.<PaperRule>lambdaQuery()
                .eq(PaperRule::getPaperVersionId, draft.getId()));
        if (fixed.isEmpty() && rules.isEmpty()) {
            throw new BizException(ErrorCode.BAD_REQUEST, "试卷没有题目或抽题规则，不能发布");
        }
        BigDecimal total = fixed.stream().map(PaperQuestion::getScore).reduce(BigDecimal.ZERO, BigDecimal::add);
        total = total.add(rules.stream()
                .map(r -> r.getScore().multiply(BigDecimal.valueOf(r.getQuestionCount())))
                .reduce(BigDecimal.ZERO, BigDecimal::add));

        versionMapper.update(null, Wrappers.<PaperVersion>lambdaUpdate()
                .eq(PaperVersion::getPaperId, paperId)
                .eq(PaperVersion::getStatus, "PUBLISHED")
                .set(PaperVersion::getStatus, "ARCHIVED"));

        PaperVersion update = new PaperVersion();
        update.setId(draft.getId());
        update.setStatus("PUBLISHED");
        update.setTotalScore(total);
        update.setPublishedAt(LocalDateTime.now());
        versionMapper.updateById(update);

        Paper paperUpdate = new Paper();
        paperUpdate.setId(paperId);
        paperUpdate.setStatus("PUBLISHED");
        paperUpdate.setLatestVersionId(draft.getId());
        paperUpdate.setUpdatedAt(LocalDateTime.now());
        paperMapper.updateById(paperUpdate);
        return update;
    }

    public List<PaperVersion> versions(Long paperId) {
        return versionMapper.selectList(Wrappers.<PaperVersion>lambdaQuery()
                .eq(PaperVersion::getPaperId, paperId)
                .orderByDesc(PaperVersion::getVersionNo));
    }

    public PaperDetail detail(Long paperId) {
        Paper paper = requirePaper(paperId);
        PaperVersion version = paper.getLatestVersionId() == null ? null
                : versionMapper.selectById(paper.getLatestVersionId());
        List<PaperQuestion> fixed = version == null ? List.of()
                : paperQuestionMapper.selectList(Wrappers.<PaperQuestion>lambdaQuery()
                .eq(PaperQuestion::getPaperVersionId, version.getId()));
        List<PaperRule> rules = version == null ? List.of()
                : ruleMapper.selectList(Wrappers.<PaperRule>lambdaQuery()
                .eq(PaperRule::getPaperVersionId, version.getId()));
        return new PaperDetail(paper, version, fixed, rules);
    }

    /** 预览：随机组卷试抽一次，校验规则可抽出足量题目（FR-EXAM-01） */
    public List<SnapshotQuestion> preview(Long paperId) {
        Paper paper = requirePaper(paperId);
        PaperVersion version = versionMapper.selectById(paper.getLatestVersionId());
        if (version == null) {
            throw new BizException(ErrorCode.NOT_FOUND, "试卷版本不存在");
        }
        return buildSnapshot(version.getId());
    }

    /**
     * 生成题目快照：固定组卷按 paper_question，随机组卷按 paper_rule 实时抽题。
     * 结果必须固化到 attempt，否则断点续考时题目会变（方案 4.6.1）。
     */
    public List<SnapshotQuestion> buildSnapshot(Long paperVersionId) {
        PaperVersion version = versionMapper.selectById(paperVersionId);
        if (version == null) {
            throw new BizException(ErrorCode.NOT_FOUND, "试卷版本不存在");
        }
        List<PaperQuestion> fixed = paperQuestionMapper.selectList(Wrappers.<PaperQuestion>lambdaQuery()
                .eq(PaperQuestion::getPaperVersionId, version.getId())
                .orderByAsc(PaperQuestion::getSortNo));
        List<PaperRule> rules = ruleMapper.selectList(Wrappers.<PaperRule>lambdaQuery()
                .eq(PaperRule::getPaperVersionId, version.getId())
                .orderByAsc(PaperRule::getSortNo));

        List<SnapshotQuestion> snapshot = new ArrayList<>();
        for (PaperQuestion pq : fixed) {
            snapshot.add(toSnapshot(pq.getQuestionId(), pq.getScore()));
        }
        for (PaperRule rule : rules) {
            List<Question> pool = questionMapper.selectList(Wrappers.<Question>lambdaQuery()
                    .eq(Question::getType, rule.getQuestionType())
                    .eq(rule.getDifficulty() != null && !rule.getDifficulty().isBlank(),
                            Question::getDifficulty, rule.getDifficulty())
                    .eq(Question::getStatus, "ACTIVE"));
            if (pool.size() < rule.getQuestionCount()) {
                throw new BizException(ErrorCode.BAD_REQUEST,
                        "题库中「%s」题目不足，需要 %d 题".formatted(rule.getQuestionType(), rule.getQuestionCount()));
            }
            List<Question> shuffled = new ArrayList<>(pool);
            Collections.shuffle(shuffled);
            shuffled.stream().limit(rule.getQuestionCount())
                    .forEach(q -> snapshot.add(toSnapshot(q.getId(), rule.getScore())));
        }
        if (version.getShuffleQuestion() != null && version.getShuffleQuestion() == 1) {
            Collections.shuffle(snapshot);
        }
        return snapshot;
    }

    private SnapshotQuestion toSnapshot(Long questionId, BigDecimal score) {
        Question question = questionMapper.selectById(questionId);
        if (question == null) {
            throw new BizException(ErrorCode.NOT_FOUND, "题目不存在：" + questionId);
        }
        List<QuestionOption> options = optionMapper.selectList(Wrappers.<QuestionOption>lambdaQuery()
                .eq(QuestionOption::getQuestionId, questionId)
                .orderByAsc(QuestionOption::getSortNo));
        List<SnapshotOption> optionViews = options.stream()
                .map(o -> new SnapshotOption(o.getOptionKey(), o.getContent())).toList();
        // 客观题存选项 key（客户端提交的也是 key）；填空题存可接受答案文本
        boolean blank = "BLANK".equals(question.getType());
        List<String> correct = options.stream().filter(o -> o.getCorrect() != null && o.getCorrect() == 1)
                .map(o -> blank ? o.getContent() : o.getOptionKey()).toList();
        return new SnapshotQuestion(question.getId(), question.getType(),
                score == null ? question.getScore() : score,
                question.getStem(), question.getAnalysis(), optionViews, correct);
    }

    private void writeStructure(Long paperVersionId, PaperCommand command) {
        if (command.questions() != null) {
            int sort = 0;
            for (FixedQuestion item : command.questions()) {
                PaperQuestion entity = new PaperQuestion();
                entity.setPaperVersionId(paperVersionId);
                entity.setQuestionId(item.questionId());
                entity.setScore(item.score() == null ? BigDecimal.valueOf(5) : item.score());
                entity.setSortNo(sort++);
                paperQuestionMapper.insert(entity);
            }
        }
        if (command.rules() != null) {
            int sort = 0;
            for (RandomRule rule : command.rules()) {
                PaperRule entity = new PaperRule();
                entity.setPaperVersionId(paperVersionId);
                entity.setQuestionType(rule.questionType());
                entity.setDifficulty(rule.difficulty());
                entity.setQuestionCount(rule.count());
                entity.setScore(rule.score() == null ? BigDecimal.valueOf(5) : rule.score());
                entity.setSortNo(sort++);
                ruleMapper.insert(entity);
            }
        }
    }

    private PaperVersion newVersion(Long paperId, int versionNo, PaperCommand command) {
        PaperVersion version = new PaperVersion();
        version.setTenantId(TenantContext.get());
        version.setPaperId(paperId);
        version.setVersionNo(versionNo);
        version.setStatus("DRAFT");
        version.setTotalScore(BigDecimal.ZERO);
        version.setPassLine(command.passLine() == null ? BigDecimal.valueOf(60) : command.passLine());
        version.setDurationMin(command.durationMin() == null ? 60 : command.durationMin());
        version.setMaxAttempts(command.maxAttempts() == null ? 3 : command.maxAttempts());
        version.setScorePolicy(command.scorePolicy() == null ? "HIGHEST" : command.scorePolicy());
        version.setAllowRetakeAfterPass(command.allowRetakeAfterPass() == null ? 0 : command.allowRetakeAfterPass());
        version.setShuffleQuestion(command.shuffleQuestion() == null ? 1 : command.shuffleQuestion());
        version.setShuffleOption(command.shuffleOption() == null ? 1 : command.shuffleOption());
        version.setShowAnswer(command.showAnswer() == null ? 0 : command.showAnswer());
        version.setSwitchLimit(command.switchLimit() == null ? 5 : command.switchLimit());
        version.setCreatedAt(LocalDateTime.now());
        return version;
    }

    private Paper requirePaper(Long paperId) {
        Paper paper = paperMapper.selectById(paperId);
        if (paper == null) {
            throw new BizException(ErrorCode.NOT_FOUND, "试卷不存在");
        }
        return paper;
    }

    public record SnapshotOption(String key, String content) {
    }

    public record SnapshotQuestion(Long questionId, String type, BigDecimal score, String stem, String analysis,
                                   List<SnapshotOption> options, List<String> correctAnswers) {
    }

    public record FixedQuestion(Long questionId, BigDecimal score) {
    }

    public record RandomRule(String questionType, String difficulty, Integer count, BigDecimal score) {
    }

    public record PaperCommand(String title, BigDecimal passLine, Integer durationMin, Integer maxAttempts,
                               String scorePolicy, Integer allowRetakeAfterPass, Integer shuffleQuestion,
                               Integer shuffleOption, Integer showAnswer, Integer switchLimit,
                               List<FixedQuestion> questions, List<RandomRule> rules) {
    }

    public record PaperDetail(Paper paper, PaperVersion version, List<PaperQuestion> questions, List<PaperRule> rules) {
    }
}
