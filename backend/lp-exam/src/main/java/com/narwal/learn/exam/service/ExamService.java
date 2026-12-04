package com.narwal.learn.exam.service;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.fasterxml.jackson.core.type.TypeReference;
import com.narwal.learn.common.api.ErrorCode;
import com.narwal.learn.common.exception.BizException;
import com.narwal.learn.common.port.PaperVersionPort;
import com.narwal.learn.common.security.UserContext;
import com.narwal.learn.common.tenant.TenantContext;
import com.narwal.learn.common.util.Json;
import com.narwal.learn.exam.entity.ExamAnswer;
import com.narwal.learn.exam.entity.ExamAttempt;
import com.narwal.learn.exam.entity.ExamReview;
import com.narwal.learn.exam.mapper.ExamAnswerMapper;
import com.narwal.learn.exam.mapper.ExamAttemptMapper;
import com.narwal.learn.exam.mapper.ExamReviewMapper;
import com.narwal.learn.infra.event.OutboxRecorder;
import com.narwal.learn.task.api.AssignmentQueryService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.*;

/**
 * 考试引擎（方案 4.6）：
 * 开考抽题固化 → 答题暂存 → 交卷削峰（只落库 + 投递）→ 异步判分 → 主观题阅卷。
 */
@Slf4j
@Service
public class ExamService {

    private static final Set<String> OBJECTIVE_TYPES = Set.of("SINGLE", "MULTI", "JUDGE", "BLANK");

    private final ExamAttemptMapper attemptMapper;
    private final ExamAnswerMapper answerMapper;
    private final ExamReviewMapper reviewMapper;
    private final PaperService paperService;
    private final PaperVersionPort paperVersionPort;
    private final AssignmentQueryService assignmentQueryService;
    private final OutboxRecorder outboxRecorder;

    public ExamService(ExamAttemptMapper attemptMapper, ExamAnswerMapper answerMapper, ExamReviewMapper reviewMapper,
                       PaperService paperService, PaperVersionPort paperVersionPort,
                       AssignmentQueryService assignmentQueryService, OutboxRecorder outboxRecorder) {
        this.attemptMapper = attemptMapper;
        this.answerMapper = answerMapper;
        this.reviewMapper = reviewMapper;
        this.paperService = paperService;
        this.paperVersionPort = paperVersionPort;
        this.assignmentQueryService = assignmentQueryService;
        this.outboxRecorder = outboxRecorder;
    }

    /** 开考：校验次数与及格策略 → 抽题固化 → 返回题目（不含答案） */
    @Transactional
    public AttemptView start(Long assignmentId, String clientIp, String userAgent) {
        AssignmentQueryService.ExamContext ctx = assignmentQueryService.examContext(assignmentId, UserContext.accountId());
        if (ctx.paperVersionId() == null) {
            throw new BizException(ErrorCode.STATE_CONFLICT, "该任务未配置试卷或尚未生成快照");
        }
        PaperVersionPort.PaperSnapshot paper = paperVersionPort.getVersion(ctx.paperVersionId());
        if (paper == null) {
            throw new BizException(ErrorCode.CONTENT_OFFLINE, "试卷不存在或已下架");
        }
        if (ctx.examPassed() && !paper.allowRetakeAfterPass()) {
            throw new BizException(ErrorCode.EXAM_PASSED_NO_RETAKE, "已通过考试，不可重复考试");
        }
        if (paper.maxAttempts() > 0 && ctx.attemptCount() >= paper.maxAttempts()) {
            throw new BizException(ErrorCode.EXAM_ATTEMPT_LIMIT, "考试次数已用尽");
        }
        // 断点续考：已有进行中的 attempt 直接返回
        ExamAttempt inProgress = attemptMapper.selectOne(Wrappers.<ExamAttempt>lambdaQuery()
                .eq(ExamAttempt::getAssignmentId, assignmentId)
                .eq(ExamAttempt::getStatus, "IN_PROGRESS")
                .orderByDesc(ExamAttempt::getId)
                .last("limit 1"));
        if (inProgress != null) {
            return toView(inProgress, paper);
        }

        List<PaperService.SnapshotQuestion> snapshot = paperService.buildSnapshot(ctx.paperVersionId());
        ExamAttempt attempt = new ExamAttempt();
        attempt.setTenantId(TenantContext.get());
        attempt.setAssignmentId(assignmentId);
        attempt.setPaperVersionId(ctx.paperVersionId());
        attempt.setAttemptNo(ctx.attemptCount() + 1);
        attempt.setQuestionSnapshot(Json.write(snapshot));
        attempt.setStatus("IN_PROGRESS");
        attempt.setStartedAt(LocalDateTime.now());
        attempt.setDeadlineAt(LocalDateTime.now().plusMinutes(paper.durationMin()));
        attempt.setSwitchCount(0);
        attempt.setClientIp(clientIp);
        attempt.setUserAgent(userAgent == null ? null : userAgent.substring(0, Math.min(500, userAgent.length())));
        attempt.setCreatedAt(LocalDateTime.now());
        attempt.setUpdatedAt(LocalDateTime.now());
        try {
            attemptMapper.insert(attempt);
        } catch (org.springframework.dao.DuplicateKeyException e) {
            // 并发开考（双击 / 多端）兜底：复用已存在的进行中记录
            ExamAttempt concurrent = attemptMapper.selectOne(Wrappers.<ExamAttempt>lambdaQuery()
                    .eq(ExamAttempt::getAssignmentId, assignmentId)
                    .eq(ExamAttempt::getStatus, "IN_PROGRESS")
                    .orderByDesc(ExamAttempt::getId)
                    .last("limit 1"));
            if (concurrent != null) {
                return toView(concurrent, paper);
            }
            throw e;
        }
        assignmentQueryService.increaseAttemptCount(assignmentId);
        log.info("exam started attemptId={} assignmentId={} attemptNo={}", attempt.getId(), assignmentId,
                attempt.getAttemptNo());
        return toView(attempt, paper);
    }

    /** 续考：返回题目、剩余时间与已答内容（FR-EXAM-05） */
    public AttemptView get(Long attemptId) {
        ExamAttempt attempt = requireOwnAttempt(attemptId);
        PaperVersionPort.PaperSnapshot paper = paperVersionPort.getVersion(attempt.getPaperVersionId());
        return toView(attempt, paper);
    }

    /** 暂存答案：只 upsert，不判分（方案 4.6.2） */
    @Transactional
    public void saveAnswers(Long attemptId, List<AnswerItem> answers) {
        ExamAttempt attempt = requireOwnAttempt(attemptId);
        if (!"IN_PROGRESS".equals(attempt.getStatus())) {
            throw new BizException(ErrorCode.STATE_CONFLICT, "考试已提交，不能继续作答");
        }
        if (answers == null) {
            return;
        }
        for (AnswerItem item : answers) {
            ExamAnswer existing = answerMapper.selectOne(Wrappers.<ExamAnswer>lambdaQuery()
                    .eq(ExamAnswer::getAttemptId, attemptId)
                    .eq(ExamAnswer::getQuestionId, item.questionId())
                    .last("limit 1"));
            String json = Json.write(item.answer());
            if (existing == null) {
                ExamAnswer answer = new ExamAnswer();
                answer.setAttemptId(attemptId);
                answer.setQuestionId(item.questionId());
                answer.setAnswerJson(json);
                answer.setGraded(0);
                answer.setUpdatedAt(LocalDateTime.now());
                answerMapper.insert(answer);
            } else {
                ExamAnswer update = new ExamAnswer();
                update.setId(existing.getId());
                update.setAnswerJson(json);
                update.setUpdatedAt(LocalDateTime.now());
                answerMapper.updateById(update);
            }
        }
    }

    /**
     * 交卷（ADR-06 削峰）：只做状态更新 + 投递事件，立即返回 GRADING。
     * 幂等：已提交直接返回首次结果。
     */
    @Transactional
    public SubmitResult submit(Long attemptId, Integer switchCount) {
        ExamAttempt attempt = requireOwnAttempt(attemptId);
        if (!"IN_PROGRESS".equals(attempt.getStatus())) {
            return new SubmitResult(attemptId, attempt.getStatus());
        }
        int switches = switchCount == null ? 0 : switchCount;
        boolean overLimit = switches > (paperVersionPort.getVersion(attempt.getPaperVersionId()).switchLimit());
        boolean timeout = LocalDateTime.now().isAfter(attempt.getDeadlineAt());

        ExamAttempt update = new ExamAttempt();
        update.setId(attemptId);
        update.setStatus(overLimit || timeout ? "ABNORMAL" : "SUBMITTED");
        update.setSubmittedAt(LocalDateTime.now());
        update.setSwitchCount(switches);
        update.setUpdatedAt(LocalDateTime.now());
        attemptMapper.updateById(update);

        outboxRecorder.record("exam.submitted", "attempt:" + attemptId, Map.of(
                "attemptId", attemptId,
                "assignmentId", attempt.getAssignmentId()));
        log.info("exam submitted attemptId={} switches={} abnormal={}", attemptId, switches, overLimit || timeout);
        return new SubmitResult(attemptId, "GRADING");
    }

    /** 异步判分：客观题即时判分，含主观题转待阅卷 */
    @Transactional
    public void grade(Long attemptId) {
        ExamAttempt attempt = attemptMapper.selectById(attemptId);
        if (attempt == null || !List.of("SUBMITTED", "ABNORMAL", "GRADING").contains(attempt.getStatus())) {
            return;
        }
        List<PaperService.SnapshotQuestion> snapshot = Json.read(attempt.getQuestionSnapshot(),
                new TypeReference<List<PaperService.SnapshotQuestion>>() {
                });
        List<ExamAnswer> answers = answerMapper.selectList(Wrappers.<ExamAnswer>lambdaQuery()
                .eq(ExamAnswer::getAttemptId, attemptId));
        Map<Long, ExamAnswer> answerMap = new HashMap<>();
        answers.forEach(a -> answerMap.put(a.getQuestionId(), a));

        BigDecimal total = BigDecimal.ZERO;
        boolean pendingReview = false;
        for (PaperService.SnapshotQuestion question : snapshot) {
            ExamAnswer answer = answerMap.get(question.questionId());
            if (OBJECTIVE_TYPES.contains(question.type())) {
                List<String> given = answer == null ? List.of()
                        : Json.read(answer.getAnswerJson(), new TypeReference<List<String>>() {
                });
                boolean correct = isCorrect(question, given);
                BigDecimal score = correct ? question.score() : BigDecimal.ZERO;
                total = total.add(score);
                if (answer != null) {
                    ExamAnswer update = new ExamAnswer();
                    update.setId(answer.getId());
                    update.setScore(score);
                    update.setCorrect(correct ? 1 : 0);
                    update.setGraded(1);
                    update.setUpdatedAt(LocalDateTime.now());
                    answerMapper.updateById(update);
                }
            } else {
                pendingReview = true;
                if (answer != null) {
                    ExamAnswer update = new ExamAnswer();
                    update.setId(answer.getId());
                    update.setGraded(0);
                    update.setUpdatedAt(LocalDateTime.now());
                    answerMapper.updateById(update);
                }
            }
        }
        finishAttempt(attempt, total, pendingReview);
    }

    /** 人工阅卷（FR-EXAM-07）：按题批改，全部批完自动出分 */
    @Transactional
    public void review(Long attemptId, Long questionId, BigDecimal score, String comment) {
        ExamAttempt attempt = attemptMapper.selectById(attemptId);
        if (attempt == null) {
            throw new BizException(ErrorCode.NOT_FOUND, "考试记录不存在");
        }
        ExamAnswer answer = answerMapper.selectOne(Wrappers.<ExamAnswer>lambdaQuery()
                .eq(ExamAnswer::getAttemptId, attemptId)
                .eq(ExamAnswer::getQuestionId, questionId)
                .last("limit 1"));
        if (answer == null) {
            throw new BizException(ErrorCode.NOT_FOUND, "该题没有作答记录");
        }
        ExamReview review = new ExamReview();
        review.setTenantId(TenantContext.get());
        review.setAttemptId(attemptId);
        review.setQuestionId(questionId);
        review.setReviewerId(UserContext.accountId());
        review.setScore(score);
        review.setComment(comment);
        review.setReviewedAt(LocalDateTime.now());
        reviewMapper.insert(review);

        ExamAnswer update = new ExamAnswer();
        update.setId(answer.getId());
        update.setScore(score);
        update.setGraded(1);
        update.setUpdatedAt(LocalDateTime.now());
        answerMapper.updateById(update);

        List<ExamAnswer> all = answerMapper.selectList(Wrappers.<ExamAnswer>lambdaQuery()
                .eq(ExamAnswer::getAttemptId, attemptId));
        boolean allGraded = all.stream().allMatch(a -> a.getGraded() != null && a.getGraded() == 1);
        if (allGraded) {
            BigDecimal total = all.stream().map(a -> a.getScore() == null ? BigDecimal.ZERO : a.getScore())
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
            finishAttempt(attempt, total, false);
        }
    }

    /** 用户维度报表：某任务实例的全部考试记录（FR-RPT-02） */
    public List<ExamAttempt> attemptsOfAssignment(Long assignmentId) {
        return attemptMapper.selectList(Wrappers.<ExamAttempt>lambdaQuery()
                .eq(ExamAttempt::getAssignmentId, assignmentId)
                .orderByAsc(ExamAttempt::getAttemptNo));
    }

    /** 超时强制交卷（服务端兜底，前端倒计时仅展示） */
    @Transactional
    public int autoSubmitExpired() {
        List<ExamAttempt> expired = attemptMapper.selectList(Wrappers.<ExamAttempt>lambdaQuery()
                .eq(ExamAttempt::getStatus, "IN_PROGRESS")
                .lt(ExamAttempt::getDeadlineAt, LocalDateTime.now()));
        for (ExamAttempt attempt : expired) {
            ExamAttempt update = new ExamAttempt();
            update.setId(attempt.getId());
            update.setStatus("ABNORMAL");
            update.setSubmittedAt(LocalDateTime.now());
            update.setUpdatedAt(LocalDateTime.now());
            attemptMapper.updateById(update);
            outboxRecorder.record("exam.submitted", "attempt:" + attempt.getId(), Map.of(
                    "attemptId", attempt.getId(),
                    "assignmentId", attempt.getAssignmentId()));
        }
        return expired.size();
    }

    /** 判分结果（前端轮询，1s 间隔最多 30s） */
    public ResultView result(Long attemptId) {
        ExamAttempt attempt = requireOwnAttempt(attemptId);
        PaperVersionPort.PaperSnapshot paper = paperVersionPort.getVersion(attempt.getPaperVersionId());
        boolean showAnswer = paper != null && paper.showAnswer();
        List<PaperService.SnapshotQuestion> snapshot = Json.read(attempt.getQuestionSnapshot(),
                new TypeReference<List<PaperService.SnapshotQuestion>>() {
                });
        Map<Long, ExamAnswer> answerMap = answerMapper.selectList(Wrappers.<ExamAnswer>lambdaQuery()
                        .eq(ExamAnswer::getAttemptId, attemptId))
                .stream().collect(java.util.stream.Collectors.toMap(ExamAnswer::getQuestionId, a -> a));

        List<QuestionResult> details = new ArrayList<>();
        for (PaperService.SnapshotQuestion question : snapshot) {
            ExamAnswer answer = answerMap.get(question.questionId());
            details.add(new QuestionResult(question.questionId(), question.type(), question.score(),
                    answer == null ? null : answer.getScore(),
                    answer == null ? null : answer.getCorrect(),
                    answer == null ? List.of() : Json.read(answer.getAnswerJson(), new TypeReference<List<String>>() {
                    })));
        }
        return new ResultView(attempt.getId(), attempt.getStatus(), attempt.getScore(), attempt.getPassed(),
                paper == null ? null : paper.passLine(), attempt.getAttemptNo(), showAnswer, details);
    }

    private void finishAttempt(ExamAttempt attempt, BigDecimal total, boolean pendingReview) {
        PaperVersionPort.PaperSnapshot paper = paperVersionPort.getVersion(attempt.getPaperVersionId());
        BigDecimal passLine = paper == null ? BigDecimal.valueOf(60) : paper.passLine();
        boolean passed = total.compareTo(passLine) >= 0;

        ExamAttempt update = new ExamAttempt();
        update.setId(attempt.getId());
        update.setScore(total);
        update.setPassed(passed ? 1 : 0);
        update.setStatus(pendingReview ? "PENDING_REVIEW" : "GRADED");
        update.setUpdatedAt(LocalDateTime.now());
        attemptMapper.updateById(update);

        if (!pendingReview) {
            publishScored(attempt, paper, total, passed);
        }
    }

    /** 成绩取值策略：最高分（默认）/ 最后一次（BR-03） */
    private void publishScored(ExamAttempt attempt, PaperVersionPort.PaperSnapshot paper,
                               BigDecimal score, boolean passed) {
        List<ExamAttempt> graded = attemptMapper.selectList(Wrappers.<ExamAttempt>lambdaQuery()
                .eq(ExamAttempt::getAssignmentId, attempt.getAssignmentId())
                .eq(ExamAttempt::getStatus, "GRADED"));
        BigDecimal best = graded.stream().map(ExamAttempt::getScore).filter(Objects::nonNull)
                .max(BigDecimal::compareTo).orElse(score);
        BigDecimal last = graded.stream()
                .max(Comparator.comparing(ExamAttempt::getSubmittedAt,
                        Comparator.nullsFirst(Comparator.naturalOrder())))
                .map(ExamAttempt::getScore).orElse(score);
        boolean highestPolicy = paper == null || !"LAST".equals(paper.scorePolicy());
        BigDecimal effective = highestPolicy ? best : (last == null ? score : last);
        BigDecimal passLine = paper == null ? BigDecimal.valueOf(60) : paper.passLine();
        boolean effectivePassed = effective.compareTo(passLine) >= 0;

        Long accountId = assignmentQueryService.accountIdOf(attempt.getAssignmentId());
        outboxRecorder.record("exam.scored", "attempt:" + attempt.getId(), Map.of(
                "attemptId", attempt.getId(),
                "assignmentId", attempt.getAssignmentId(),
                "accountId", accountId == null ? 0L : accountId,
                "score", effective,
                "passed", effectivePassed,
                "bestScore", best,
                "attemptCount", graded.size()));
        log.info("exam graded attemptId={} score={} passed={} policy={}", attempt.getId(), effective,
                effectivePassed, highestPolicy ? "HIGHEST" : "LAST");
    }

    private boolean isCorrect(PaperService.SnapshotQuestion question, List<String> given) {
        if (given == null || given.isEmpty()) {
            return false;
        }
        List<String> correct = question.correctAnswers();
        return switch (question.type()) {
            case "MULTI" -> normalize(given).equals(normalize(correct));
            case "BLANK" -> correct.stream().anyMatch(c -> normalize(List.of(c)).equals(normalize(given)));
            default -> correct.stream().anyMatch(c -> c != null && c.equalsIgnoreCase(given.get(0)));
        };
    }

    private Set<String> normalize(List<String> values) {
        Set<String> set = new TreeSet<>();
        values.stream().filter(Objects::nonNull)
                .forEach(v -> set.add(v.trim().toLowerCase(Locale.ROOT)));
        return set;
    }

    private AttemptView toView(ExamAttempt attempt, PaperVersionPort.PaperSnapshot paper) {
        List<PaperService.SnapshotQuestion> snapshot = Json.read(attempt.getQuestionSnapshot(),
                new TypeReference<List<PaperService.SnapshotQuestion>>() {
                });
        Map<Long, ExamAnswer> answers = answerMapper.selectList(Wrappers.<ExamAnswer>lambdaQuery()
                        .eq(ExamAnswer::getAttemptId, attempt.getId()))
                .stream().collect(java.util.stream.Collectors.toMap(ExamAnswer::getQuestionId, a -> a));

        List<QuestionView> questions = snapshot.stream().map(q -> new QuestionView(q.questionId(), q.type(),
                q.score(), q.stem(),
                q.options().stream().map(o -> new OptionView(o.key(), o.content())).toList())).toList();
        Map<Long, List<String>> savedAnswers = new LinkedHashMap<>();
        answers.forEach((questionId, answer) -> savedAnswers.put(questionId,
                Json.read(answer.getAnswerJson(), new TypeReference<List<String>>() {
                })));

        long remaining = Math.max(0, Duration.between(LocalDateTime.now(), attempt.getDeadlineAt()).toSeconds());
        return new AttemptView(attempt.getId(), attempt.getAssignmentId(), attempt.getAttemptNo(), attempt.getStatus(),
                paper == null ? 0 : paper.durationMin(), remaining,
                paper == null ? null : paper.passLine(),
                paper == null ? 0 : paper.switchLimit(),
                attempt.getSwitchCount() == null ? 0 : attempt.getSwitchCount(),
                questions, savedAnswers);
    }

    private ExamAttempt requireOwnAttempt(Long attemptId) {
        ExamAttempt attempt = attemptMapper.selectById(attemptId);
        if (attempt == null) {
            throw new BizException(ErrorCode.NOT_FOUND, "考试记录不存在");
        }
        Long accountId = assignmentQueryService.accountIdOf(attempt.getAssignmentId());
        if (accountId == null || !accountId.equals(UserContext.accountId())) {
            throw new BizException(ErrorCode.FORBIDDEN, "无权访问该考试记录");
        }
        return attempt;
    }

    public record AnswerItem(Long questionId, List<String> answer) {
    }

    public record SubmitResult(Long attemptId, String status) {
    }

    public record OptionView(String key, String content) {
    }

    public record QuestionView(Long questionId, String type, BigDecimal score, String stem, List<OptionView> options) {
    }

    public record AttemptView(Long attemptId, Long assignmentId, int attemptNo, String status, int durationMin,
                              long remainingSeconds, BigDecimal passLine, int switchLimit, int switchCount,
                              List<QuestionView> questions, Map<Long, List<String>> answers) {
    }

    public record QuestionResult(Long questionId, String type, BigDecimal fullScore, BigDecimal score,
                                 Integer correct, List<String> answer) {
    }

    public record ResultView(Long attemptId, String status, BigDecimal score, Integer passed, BigDecimal passLine,
                             int attemptNo, boolean showAnswer, List<QuestionResult> detail) {
    }
}
