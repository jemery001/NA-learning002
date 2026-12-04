package com.narwal.learn;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * 黄金链路集成测试：
 * 登录 → 建资源/课程/题库/试卷 → 建任务并下发 → 学员进入（快照）→ 学习心跳 → 开考 → 交卷
 * → 异步判分 → 成绩回写 → 任务完成判定 → 通知触达。
 */
@SpringBootTest(properties = {
        "learn.auth.sms-send-interval=1ms",
        "learn.outbox.relay-interval-ms=200"
})
@AutoConfigureMockMvc
class GoldenPathTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void fullLearningAndExamFlow() throws Exception {
        String trainerToken = login("13800000002");
        String learnerToken = login("13900000001");

        // 1. 资源 + 课程 + 发布
        long assetId = createAsset(trainerToken);
        long courseId = createAndPublishCourse(trainerToken, assetId);

        // 2. 题库 + 试卷 + 发布
        long paperId = createAndPublishPaper(trainerToken);

        // 3. 任务下发（指定学员甲）
        long taskId = createTask(trainerToken, courseId, paperId, 3L);
        JsonNode publish = call(post("/api/v1/tasks/" + taskId + "/publish"), trainerToken, null, 200);
        assertThat(publish.path("data").path("totalCount").asInt()).isEqualTo(1);

        // 4. 学员进入任务（首次触达快照）
        // 其他用例可能给同一学员下发任务，这里按任务名精确定位
        JsonNode myTasks = call(get("/api/v1/my/tasks?pageNum=1&pageSize=50"), learnerToken, null, 200);
        long assignmentId = 0;
        for (JsonNode item : myTasks.path("data").path("list")) {
            if ("2026 信息安全培训".equals(item.path("taskName").asText())) {
                assignmentId = item.path("assignmentId").asLong();
            }
        }
        assertThat(assignmentId).isGreaterThan(0);

        JsonNode enter = call(post("/api/v1/my/tasks/" + assignmentId + "/enter"), learnerToken, null, 200);
        assertThat(enter.path("data").path("state").asText()).isEqualTo("IN_PROGRESS");
        assertThat(enter.path("data").path("courseVersionId").asLong()).isGreaterThan(0);
        assertThat(enter.path("data").path("paperVersionId").asLong()).isGreaterThan(0);

        // 幂等：重复进入不刷新快照
        JsonNode enterAgain = call(post("/api/v1/my/tasks/" + assignmentId + "/enter"), learnerToken, null, 200);
        assertThat(enterAgain.path("data").path("courseVersionId").asLong())
                .isEqualTo(enter.path("data").path("courseVersionId").asLong());

        JsonNode outline = call(get("/api/v1/my/tasks/" + assignmentId + "/outline"), learnerToken, null, 200);
        JsonNode items = outline.path("data").path("items");
        assertThat(items.size()).isEqualTo(2);

        // 5. 学习心跳：两个内容项都看到结尾
        for (JsonNode item : items) {
            long itemId = item.path("itemId").asLong();
            int duration = item.path("durationSec").asInt();
            JsonNode heartbeat = call(post("/api/v1/study/heartbeat"), learnerToken,
                    Map.of("assignmentId", assignmentId, "itemId", itemId,
                            "position", duration, "playedDelta", duration > 0 ? Math.min(duration, 60) : 30,
                            "event", "PLAY"), 200);
            assertThat(heartbeat.path("data").path("completed").asBoolean()).isTrue();
        }
        JsonNode afterStudy = call(get("/api/v1/my/tasks/" + assignmentId + "/outline"), learnerToken, null, 200);
        assertThat(afterStudy.path("data").path("progressPct").asDouble()).isEqualTo(100.0);

        // 6. 开考（抽题固化）
        JsonNode attempt = call(post("/api/v1/exam/attempts"), learnerToken,
                Map.of("assignmentId", assignmentId), 200);
        long attemptId = attempt.path("data").path("attemptId").asLong();
        JsonNode questions = attempt.path("data").path("questions");
        assertThat(questions.size()).isEqualTo(3);
        assertThat(attempt.path("data").path("remainingSeconds").asLong()).isGreaterThan(0);

        // 7. 暂存 + 交卷（异步判分）
        long singleQ = findQuestion(questions, "SINGLE");
        long multiQ = findQuestion(questions, "MULTI");
        long judgeQ = findQuestion(questions, "JUDGE");
        call(post("/api/v1/exam/attempts/" + attemptId + "/answers"), learnerToken, List.of(
                Map.of("questionId", singleQ, "answer", List.of("A")),
                Map.of("questionId", multiQ, "answer", List.of("A", "B")),
                Map.of("questionId", judgeQ, "answer", List.of("F"))
        ), 200);

        JsonNode submit = call(post("/api/v1/exam/attempts/" + attemptId + "/submit"), learnerToken,
                Map.of("switchCount", 0), 200);
        assertThat(submit.path("data").path("status").asText()).isEqualTo("GRADING");

        // 8. 等待 outbox relay → 判分 → 成绩回写 → 完成判定
        JsonNode result = awaitResult(learnerToken, attemptId);
        assertThat(result.path("status").asText()).isEqualTo("GRADED");
        assertThat(result.path("score").asDouble()).isEqualTo(100.0);
        assertThat(result.path("passed").asInt()).isEqualTo(1);

        JsonNode finalTask = awaitCompleted(learnerToken, assignmentId);
        assertThat(finalTask.path("state").asText()).isEqualTo("COMPLETED");

        // 9. 通知触达（外部人员：短信 + 站内信）
        JsonNode inbox = call(get("/api/v1/my/inbox"), learnerToken, null, 200);
        assertThat(inbox.path("data").path("total").asInt()).isGreaterThanOrEqualTo(1);

        // 10. 任务统计与明细导出
        JsonNode stat = call(get("/api/v1/tasks/" + taskId + "/stat"), trainerToken, null, 200);
        assertThat(stat.path("data").path("completed").asInt()).isEqualTo(1);
        assertThat(stat.path("data").path("completionRate").asDouble()).isEqualTo(100.0);

        MvcResult csv = mockMvc.perform(get("/api/v1/tasks/" + taskId + "/export")
                        .header("Authorization", "Bearer " + trainerToken))
                .andExpect(status().isOk()).andReturn();
        assertThat(csv.getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8))
                .contains("学员甲");
    }

    // ---------------------------------------------------------------- helpers

    private String login(String phone) throws Exception {
        JsonNode send = call(post("/api/v1/auth/sms/send"), null, Map.of("phone", phone, "scene", "LOGIN"), 200);
        String code = send.path("data").path("devCode").asText();
        JsonNode login = call(post("/api/v1/auth/mobile/login"), null, Map.of("phone", phone, "code", code), 200);
        String token = login.path("data").path("accessToken").asText();
        assertThat(token).isNotBlank();
        return token;
    }

    private long createAsset(String token) throws Exception {
        JsonNode init = call(post("/api/v1/assets/upload/init"), token,
                Map.of("fileName", "safety.mp4", "type", "VIDEO", "sizeBytes", 1024), 200);
        String uploadId = init.path("data").path("uploadId").asText();
        JsonNode complete = call(post("/api/v1/assets/upload/complete"), token, Map.of(
                "uploadId", uploadId, "title", "信息安全基础", "type", "VIDEO",
                "durationSec", 30, "sizeBytes", 1024), 200);
        return complete.path("data").path("id").asLong();
    }

    private long createAndPublishCourse(String token, long assetId) throws Exception {
        Map<String, Object> body = Map.of(
                "title", "信息安全入门",
                "category", "安全培训",
                "chapters", List.of(Map.of(
                        "title", "第一章",
                        "items", List.of(
                                Map.of("title", "视频：账号安全", "assetId", assetId,
                                        "required", true, "durationSec", 10),
                                Map.of("title", "图文：密码规范", "contentHtml", "<p>使用强密码</p>",
                                        "required", true, "durationSec", 0)))));
        JsonNode created = call(post("/api/v1/courses"), token, body, 200);
        long courseId = created.path("data").path("id").asLong();
        call(post("/api/v1/courses/" + courseId + "/publish"), token, null, 200);
        return courseId;
    }

    private long createAndPublishPaper(String token) throws Exception {
        long single = createQuestion(token, "SINGLE", "以下哪种密码更安全？",
                List.of(Map.of("key", "A", "content", "Passw0rd!2026", "correct", true),
                        Map.of("key", "B", "content", "123456", "correct", false)));
        long multi = createQuestion(token, "MULTI", "以下属于敏感信息的有？",
                List.of(Map.of("key", "A", "content", "手机号", "correct", true),
                        Map.of("key", "B", "content", "身份证号", "correct", true),
                        Map.of("key", "C", "content", "公开的产品手册", "correct", false)));
        long judge = createQuestion(token, "JUDGE", "验证码可以转发给同事。",
                List.of(Map.of("key", "T", "content", "正确", "correct", false),
                        Map.of("key", "F", "content", "错误", "correct", true)));

        Map<String, Object> paper = Map.of(
                "title", "信息安全考试",
                "passLine", 60,
                "durationMin", 30,
                "maxAttempts", 3,
                "scorePolicy", "HIGHEST",
                "showAnswer", 1,
                "questions", List.of(
                        Map.of("questionId", single, "score", 40),
                        Map.of("questionId", multi, "score", 40),
                        Map.of("questionId", judge, "score", 20)));
        JsonNode created = call(post("/api/v1/papers"), token, paper, 200);
        long paperId = created.path("data").path("id").asLong();
        call(post("/api/v1/papers/" + paperId + "/publish"), token, null, 200);
        return paperId;
    }

    private long createQuestion(String token, String type, String stem, List<Map<String, Object>> options)
            throws Exception {
        JsonNode created = call(post("/api/v1/questions"), token, Map.of(
                "bankId", 1, "type", type, "stem", stem, "difficulty", "EASY",
                "knowledgePoint", "账号安全", "score", 10, "options", options), 200);
        return created.path("data").path("id").asLong();
    }

    private long createTask(String token, long courseId, long paperId, long accountId) throws Exception {
        Map<String, Object> task = Map.of(
                "name", "2026 信息安全培训",
                "bizLine", "安全培训",
                "taskForm", "BOTH",
                "courseId", courseId,
                "paperId", paperId,
                "courseCompletionPct", 100,
                "mode", "AND",
                "deadlineAt", "2026-12-31T23:59:59",
                "allowOverdue", 0,
                "targets", List.of(Map.of("type", "USER", "id", accountId)));
        JsonNode created = call(post("/api/v1/tasks"), token, task, 200);
        return created.path("data").path("id").asLong();
    }

    private long findQuestion(JsonNode questions, String type) {
        for (JsonNode q : questions) {
            if (type.equals(q.path("type").asText())) {
                return q.path("questionId").asLong();
            }
        }
        throw new IllegalStateException("question type not found: " + type);
    }

    private JsonNode awaitResult(String token, long attemptId) throws Exception {
        for (int i = 0; i < 40; i++) {
            JsonNode result = call(get("/api/v1/exam/attempts/" + attemptId + "/result"), token, null, 200);
            if ("GRADED".equals(result.path("data").path("status").asText())) {
                return result.path("data");
            }
            Thread.sleep(500);
        }
        throw new IllegalStateException("grading timeout");
    }

    private JsonNode awaitCompleted(String token, long assignmentId) throws Exception {
        for (int i = 0; i < 40; i++) {
            JsonNode myTasks = call(get("/api/v1/my/tasks"), token, null, 200);
            for (JsonNode item : myTasks.path("data").path("list")) {
                if (item.path("assignmentId").asLong() == assignmentId) {
                    if ("COMPLETED".equals(item.path("state").asText())) {
                        return item;
                    }
                }
            }
            Thread.sleep(500);
        }
        throw new IllegalStateException("assignment not completed in time");
    }

    private JsonNode call(org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder builder,
                          String token, Object body, int expectedStatus) throws Exception {
        if (token != null) {
            builder.header("Authorization", "Bearer " + token);
        }
        if (body != null) {
            builder.contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(body));
        }
        MvcResult result = mockMvc.perform(builder).andExpect(status().is(expectedStatus)).andReturn();
        String content = result.getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        return content.isBlank() ? objectMapper.createObjectNode() : objectMapper.readTree(content);
    }
}
