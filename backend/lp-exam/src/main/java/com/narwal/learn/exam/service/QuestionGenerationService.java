package com.narwal.learn.exam.service;

import com.narwal.learn.common.api.ErrorCode;
import com.narwal.learn.common.exception.BizException;
import com.narwal.learn.common.tenant.TenantContext;
import com.narwal.learn.content.api.ContentQueryService;
import com.narwal.learn.exam.entity.Question;
import com.narwal.learn.exam.entity.QuestionOption;
import com.narwal.learn.exam.mapper.QuestionMapper;
import com.narwal.learn.exam.mapper.QuestionOptionMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * 基于资源库内容自动出题（当前为本地规则引擎）。
 * 生产接入 LLM 时只替换本类实现，接口与落库结构不变：
 *  素材（课程内容项正文 + 资源标题）→ 生成 → 落库 → 前端预览/编辑/删除/补题。
 */
@Service
public class QuestionGenerationService {

    private static final List<String> FALLBACK_DISTRACTORS = List.of(
            "该内容与本次培训目标无关，可以跳过",
            "学习该内容不需要完成任何练习",
            "该内容仅适用于管理人员，与一线无关",
            "该内容可以跳过后直接参加考试"
    );

    private final QuestionMapper questionMapper;
    private final QuestionOptionMapper optionMapper;
    private final ContentQueryService contentQueryService;

    public QuestionGenerationService(QuestionMapper questionMapper, QuestionOptionMapper optionMapper,
                                     ContentQueryService contentQueryService) {
        this.questionMapper = questionMapper;
        this.optionMapper = optionMapper;
        this.contentQueryService = contentQueryService;
    }

    public record GenerateCommand(Long bankId, Long courseId, List<Long> assetIds, String difficulty,
                                  int singleCount, int multiCount, int judgeCount, String targetScope) {
    }

    public record GeneratedOption(String key, String content, boolean correct) {
    }

    public record GeneratedQuestion(Long id, String type, String stem, String difficulty, BigDecimal score,
                                    String knowledgePoint, String analysis, String targetScope,
                                    List<GeneratedOption> options) {
    }

    private record Doc(String title, String category, List<String> sentences) {
    }

    @Transactional
    public List<GeneratedQuestion> generate(GenerateCommand command) {
        List<Doc> docs = loadDocs(command);
        if (docs.isEmpty()) {
            throw new BizException(ErrorCode.BAD_REQUEST, "请先选择课程或资源作为出题素材");
        }
        if (command.singleCount() < 0 || command.multiCount() < 0 || command.judgeCount() < 0) {
            throw new BizException(ErrorCode.BAD_REQUEST, "题量不能为负");
        }
        if (command.singleCount() + command.multiCount() + command.judgeCount() == 0) {
            throw new BizException(ErrorCode.BAD_REQUEST, "题量至少为 1");
        }
        List<GeneratedQuestion> result = new ArrayList<>();
        result.addAll(buildSingle(docs, command));
        result.addAll(buildMulti(docs, command));
        result.addAll(buildJudge(docs, command));
        return result;
    }

    /** 单题补生成（删除后「AI 补一题」） */
    @Transactional
    public GeneratedQuestion generateOne(GenerateCommand command, String type) {
        List<Doc> docs = loadDocs(command);
        if (docs.isEmpty()) {
            throw new BizException(ErrorCode.BAD_REQUEST, "请先选择课程或资源作为出题素材");
        }
        List<GeneratedQuestion> generated = switch (type) {
            case "SINGLE" -> buildSingle(docs, new GenerateCommand(command.bankId(), command.courseId(),
                    command.assetIds(), command.difficulty(), 1, 0, 0, command.targetScope()));
            case "MULTI" -> buildMulti(docs, new GenerateCommand(command.bankId(), command.courseId(),
                    command.assetIds(), command.difficulty(), 0, 1, 0, command.targetScope()));
            case "JUDGE" -> buildJudge(docs, new GenerateCommand(command.bankId(), command.courseId(),
                    command.assetIds(), command.difficulty(), 0, 0, 1, command.targetScope()));
            default -> throw new BizException(ErrorCode.BAD_REQUEST, "不支持补题的题型：" + type);
        };
        return generated.get(0);
    }

    // ------------------------------------------------------------ 素材

    private List<Doc> loadDocs(GenerateCommand command) {
        List<ContentQueryService.ContentText> texts =
                contentQueryService.contentTexts(command.courseId(), command.assetIds());
        List<Doc> docs = new ArrayList<>();
        for (ContentQueryService.ContentText text : texts) {
            List<String> sentences = splitSentences(text.text());
            if (sentences.isEmpty()) {
                sentences = List.of("本节围绕「" + text.title() + "」展开，是本次培训的必修内容");
            }
            docs.add(new Doc(text.title(), text.category(), sentences));
        }
        return docs;
    }

    private List<String> splitSentences(String text) {
        if (text == null || text.isBlank()) {
            return List.of();
        }
        List<String> sentences = new ArrayList<>();
        for (String raw : text.split("[。！？!?；;\\n]")) {
            String sentence = raw.replaceAll("\\s+", " ").trim();
            if (sentence.length() >= 6) {
                sentences.add(sentence.length() > 60 ? sentence.substring(0, 60) : sentence);
            }
        }
        return sentences;
    }

    // ------------------------------------------------------------ 三类题型

    private List<GeneratedQuestion> buildSingle(List<Doc> docs, GenerateCommand command) {
        List<GeneratedQuestion> list = new ArrayList<>();
        for (int i = 0; i < command.singleCount(); i++) {
            Doc doc = docs.get(i % docs.size());
            String correct = doc.sentences().get((i / docs.size()) % doc.sentences().size());
            List<String> distractors = pickDistractors(docs, doc, correct, 3);
            String stem = uniqueStem("关于《%s》，下列说法正确的是？".formatted(doc.title()), i);
            list.add(persist(command, "SINGLE", stem, BigDecimal.valueOf(5), doc.title(),
                    optionsWithCorrect(correct, distractors, i), "取自《%s》的内容要点".formatted(doc.title())));
        }
        return list;
    }

    private List<GeneratedQuestion> buildMulti(List<Doc> docs, GenerateCommand command) {
        List<GeneratedQuestion> list = new ArrayList<>();
        for (int i = 0; i < command.multiCount(); i++) {
            Doc doc = docs.get(i % docs.size());
            List<String> correct = new ArrayList<>();
            correct.add(doc.sentences().get((i / docs.size()) % doc.sentences().size()));
            String second = doc.sentences().size() > 1
                    ? doc.sentences().get(((i / docs.size()) + 1) % doc.sentences().size())
                    : "「%s」属于本次培训的必修内容".formatted(doc.title());
            if (!second.equals(correct.get(0))) {
                correct.add(second);
            }
            List<String> distractors = pickDistractors(docs, doc, String.join("|", correct), 4 - correct.size());
            String stem = uniqueStem("以下哪些内容属于《%s》的学习要点？（多选）".formatted(doc.title()), i);
            list.add(persist(command, "MULTI", stem, BigDecimal.valueOf(10), doc.title(),
                    optionsWithCorrect(String.join("|", correct), distractors, i),
                    "多选题：正确答案来自《%s》".formatted(doc.title())));
        }
        return list;
    }

    private List<GeneratedQuestion> buildJudge(List<Doc> docs, GenerateCommand command) {
        List<GeneratedQuestion> list = new ArrayList<>();
        for (int i = 0; i < command.judgeCount(); i++) {
            Doc doc = docs.get(i % docs.size());
            boolean truth = i % 2 == 0;
            String sentence;
            if (truth) {
                sentence = doc.sentences().get((i / docs.size()) % doc.sentences().size());
            } else {
                Doc other = docs.get((i + 1) % docs.size());
                sentence = other.sentences().get(i % other.sentences().size());
                if (other.title().equals(doc.title())) {
                    sentence = "学习该内容无需关注任何操作规范";
                }
            }
            String stem = "《%s》中提到：%s。".formatted(doc.title(), sentence);
            List<GeneratedOption> options = List.of(
                    new GeneratedOption("T", "正确", truth),
                    new GeneratedOption("F", "错误", !truth));
            list.add(persist(command, "JUDGE", stem, BigDecimal.valueOf(5), doc.title(), options,
                    truth ? "判断题：原文表述正确" : "判断题：该表述并非出自本课程"));
        }
        return list;
    }

    // ------------------------------------------------------------ 选项

    private List<GeneratedOption> optionsWithCorrect(String correctJoined, List<String> distractors, int rotate) {
        List<String> correct = List.of(correctJoined.split("\\|"));
        List<String> values = new ArrayList<>(correct);
        values.addAll(distractors);
        List<String> ordered = rotate(values, rotate);
        List<GeneratedOption> options = new ArrayList<>();
        String[] keys = {"A", "B", "C", "D", "E", "F"};
        for (int i = 0; i < ordered.size(); i++) {
            options.add(new GeneratedOption(keys[i], ordered.get(i), correct.contains(ordered.get(i))));
        }
        return options;
    }

    private List<String> pickDistractors(List<Doc> docs, Doc self, String exclude, int count) {
        Set<String> picked = new LinkedHashSet<>();
        for (Doc doc : docs) {
            if (doc == self) {
                continue;
            }
            for (String sentence : doc.sentences()) {
                if (!sentence.equals(exclude) && picked.size() < count) {
                    picked.add(sentence);
                }
            }
        }
        for (String fallback : FALLBACK_DISTRACTORS) {
            if (picked.size() >= count) {
                break;
            }
            picked.add(fallback);
        }
        return new ArrayList<>(picked);
    }

    private List<String> rotate(List<String> values, int rotate) {
        if (values.isEmpty()) {
            return values;
        }
        int offset = Math.floorMod(rotate, values.size());
        List<String> result = new ArrayList<>(values.subList(offset, values.size()));
        result.addAll(values.subList(0, offset));
        return result;
    }

    private String uniqueStem(String stem, int index) {
        return index == 0 ? stem : stem + "（%d）".formatted(index + 1);
    }

    // ------------------------------------------------------------ 落库

    private GeneratedQuestion persist(GenerateCommand command, String type, String stem, BigDecimal score,
                                      String knowledgePoint, List<GeneratedOption> options, String analysis) {
        Question question = new Question();
        question.setTenantId(TenantContext.get());
        question.setBankId(command.bankId() == null ? 1L : command.bankId());
        question.setType(type);
        question.setStem(stem);
        question.setDifficulty(command.difficulty() == null ? "MEDIUM" : command.difficulty());
        question.setKnowledgePoint(knowledgePoint);
        question.setScore(score);
        question.setAnalysis(analysis);
        question.setStatus("ACTIVE");
        question.setTargetScope(command.targetScope());
        question.setSourceAssets(command.assetIds() == null ? null
                : command.assetIds().stream().map(String::valueOf).reduce((a, b) -> a + "," + b).orElse(null));
        question.setCreatedAt(LocalDateTime.now());
        question.setUpdatedAt(LocalDateTime.now());
        questionMapper.insert(question);

        int sort = 0;
        for (GeneratedOption option : options) {
            QuestionOption entity = new QuestionOption();
            entity.setQuestionId(question.getId());
            entity.setOptionKey(option.key());
            entity.setContent(option.content());
            entity.setCorrect(option.correct() ? 1 : 0);
            entity.setSortNo(sort++);
            optionMapper.insert(entity);
        }
        return new GeneratedQuestion(question.getId(), type, stem, question.getDifficulty(), score,
                knowledgePoint, analysis, question.getTargetScope(), options);
    }
}
