package com.narwal.learn.exam.service;

import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.narwal.learn.common.api.ErrorCode;
import com.narwal.learn.common.exception.BizException;
import com.narwal.learn.common.tenant.TenantContext;
import com.narwal.learn.exam.entity.Question;
import com.narwal.learn.exam.entity.QuestionOption;
import com.narwal.learn.exam.entity.PaperQuestion;
import com.narwal.learn.exam.mapper.PaperQuestionMapper;
import com.narwal.learn.exam.mapper.QuestionMapper;
import com.narwal.learn.exam.mapper.QuestionOptionMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/**
 * 题库（FR-QB-01~06）：6 类题型；正确答案统一存 question_option(correct=1)，
 * 填空题允许多行「可接受答案」，便于判分时做归一化比较。
 */
@Service
public class QuestionService {

    private final QuestionMapper questionMapper;
    private final QuestionOptionMapper optionMapper;
    private final PaperQuestionMapper paperQuestionMapper;

    public QuestionService(QuestionMapper questionMapper, QuestionOptionMapper optionMapper,
                           PaperQuestionMapper paperQuestionMapper) {
        this.questionMapper = questionMapper;
        this.optionMapper = optionMapper;
        this.paperQuestionMapper = paperQuestionMapper;
    }

    public IPage<Question> page(Long bankId, String type, String keyword, long pageNum, long pageSize) {
        return questionMapper.selectPage(new Page<>(pageNum, pageSize), Wrappers.<Question>lambdaQuery()
                .eq(bankId != null, Question::getBankId, bankId)
                .eq(type != null && !type.isBlank(), Question::getType, type)
                .like(keyword != null && !keyword.isBlank(), Question::getStem, keyword)
                .orderByDesc(Question::getId));
    }

    @Transactional
    public Question create(QuestionCommand command) {
        validate(command);
        Question question = new Question();
        question.setTenantId(TenantContext.get());
        question.setBankId(command.bankId());
        question.setType(command.type());
        question.setStem(command.stem());
        question.setDifficulty(command.difficulty() == null ? "MEDIUM" : command.difficulty());
        question.setKnowledgePoint(command.knowledgePoint());
        question.setScore(command.score() == null ? BigDecimal.valueOf(5) : command.score());
        question.setAnalysis(command.analysis());
        question.setStatus("ACTIVE");
        question.setCreatedAt(LocalDateTime.now());
        question.setUpdatedAt(LocalDateTime.now());
        questionMapper.insert(question);
        writeOptions(question.getId(), command.options());
        return question;
    }

    @Transactional
    public Question update(Long id, QuestionCommand command) {
        Question question = questionMapper.selectById(id);
        if (question == null) {
            throw new BizException(ErrorCode.NOT_FOUND, "题目不存在");
        }
        validate(command);
        Question update = new Question();
        update.setId(id);
        update.setStem(command.stem());
        update.setType(command.type());
        update.setDifficulty(command.difficulty());
        update.setKnowledgePoint(command.knowledgePoint());
        update.setScore(command.score());
        update.setAnalysis(command.analysis());
        update.setUpdatedAt(LocalDateTime.now());
        questionMapper.updateById(update);

        optionMapper.delete(Wrappers.<QuestionOption>lambdaQuery().eq(QuestionOption::getQuestionId, id));
        writeOptions(id, command.options());
        return questionMapper.selectById(id);
    }

    public QuestionDetail detail(Long id) {
        Question question = questionMapper.selectById(id);
        if (question == null) {
            throw new BizException(ErrorCode.NOT_FOUND, "题目不存在");
        }
        List<QuestionOption> options = optionMapper.selectList(Wrappers.<QuestionOption>lambdaQuery()
                .eq(QuestionOption::getQuestionId, id).orderByAsc(QuestionOption::getSortNo));
        return new QuestionDetail(question, options);
    }

    /** 删除题目：被试卷引用的题目禁止删除，避免组卷后断链 */
    @Transactional
    public void delete(Long questionId) {
        Question question = questionMapper.selectById(questionId);
        if (question == null) {
            throw new BizException(ErrorCode.NOT_FOUND, "题目不存在");
        }
        Long used = paperQuestionMapper.selectCount(Wrappers.<PaperQuestion>lambdaQuery()
                .eq(PaperQuestion::getQuestionId, questionId));
        if (used != null && used > 0) {
            throw new BizException(ErrorCode.STATE_CONFLICT, "该题目已被 %d 份试卷引用，不能删除".formatted(used));
        }
        optionMapper.delete(Wrappers.<QuestionOption>lambdaQuery().eq(QuestionOption::getQuestionId, questionId));
        questionMapper.deleteById(questionId);
    }

    /** 批量导入（FR-QB-03）：逐行校验，失败行返回原因，不整体回滚 */
    public ImportResult importBatch(List<QuestionCommand> rows) {
        List<String> errors = new ArrayList<>();
        int success = 0;
        for (int i = 0; i < rows.size(); i++) {
            try {
                create(rows.get(i));
                success++;
            } catch (Exception e) {
                errors.add("第 %d 题：%s".formatted(i + 1, e.getMessage()));
            }
        }
        return new ImportResult(success, errors.size(), errors);
    }

    public String exportCsv(Long bankId) {
        List<Question> questions = questionMapper.selectList(Wrappers.<Question>lambdaQuery()
                .eq(bankId != null, Question::getBankId, bankId)
                .orderByAsc(Question::getId));
        StringBuilder sb = new StringBuilder("\uFEFF");
        sb.append("题目ID,题型,难度,知识点,分值,题干,正确答案,解析\n");
        for (Question q : questions) {
            String answers = optionMapper.selectList(Wrappers.<QuestionOption>lambdaQuery()
                            .eq(QuestionOption::getQuestionId, q.getId())
                            .eq(QuestionOption::getCorrect, 1)
                            .orderByAsc(QuestionOption::getSortNo))
                    .stream().map(QuestionOption::getContent).reduce((a, b) -> a + "|" + b).orElse("");
            sb.append(q.getId()).append(',').append(q.getType()).append(',')
                    .append(q.getDifficulty()).append(',')
                    .append(csv(q.getKnowledgePoint())).append(',')
                    .append(q.getScore()).append(',')
                    .append(csv(q.getStem())).append(',')
                    .append(csv(answers)).append(',')
                    .append(csv(q.getAnalysis())).append('\n');
        }
        return sb.toString();
    }

    private void validate(QuestionCommand command) {
        if (command.stem() == null || command.stem().isBlank()) {
            throw new BizException(ErrorCode.BAD_REQUEST, "题干不能为空");
        }
        if (command.type() == null) {
            throw new BizException(ErrorCode.BAD_REQUEST, "题型不能为空");
        }
        boolean objective = List.of("SINGLE", "MULTI", "JUDGE", "BLANK").contains(command.type());
        if (objective) {
            boolean hasCorrect = command.options() != null
                    && command.options().stream().anyMatch(o -> Boolean.TRUE.equals(o.correct()));
            if (!hasCorrect) {
                throw new BizException(ErrorCode.BAD_REQUEST, "客观题必须设置正确答案");
            }
        }
        if (List.of("SINGLE", "MULTI").contains(command.type())
                && (command.options() == null || command.options().size() < 2)) {
            throw new BizException(ErrorCode.BAD_REQUEST, "选择题至少需要 2 个选项");
        }
    }

    private void writeOptions(Long questionId, List<OptionDto> options) {
        if (options == null) {
            return;
        }
        int sort = 0;
        for (OptionDto option : options) {
            QuestionOption entity = new QuestionOption();
            entity.setQuestionId(questionId);
            entity.setOptionKey(option.key());
            entity.setContent(option.content());
            entity.setCorrect(Boolean.TRUE.equals(option.correct()) ? 1 : 0);
            entity.setSortNo(sort++);
            optionMapper.insert(entity);
        }
    }

    private String csv(String value) {
        if (value == null) {
            return "";
        }
        return value.contains(",") || value.contains("\"") || value.contains("\n")
                ? "\"" + value.replace("\"", "\"\"") + "\"" : value;
    }

    public record OptionDto(String key, String content, Boolean correct) {
    }

    public record QuestionCommand(Long bankId, String type, String stem, String difficulty, String knowledgePoint,
                                  BigDecimal score, String analysis, List<OptionDto> options) {
    }

    public record QuestionDetail(Question question, List<QuestionOption> options) {
    }

    public record ImportResult(int successCount, int failCount, List<String> errors) {
    }
}
