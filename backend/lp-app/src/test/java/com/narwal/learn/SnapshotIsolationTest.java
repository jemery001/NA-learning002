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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * BR-01 核心规则验证：
 * 已开始学习的学员锁定快照版本；课程改版并重新发布后，其大纲不变；
 * 未开始 / 后加入的学员拿到最新已发布版本。
 */
@SpringBootTest(properties = {
        "learn.auth.sms-send-interval=1ms",
        "learn.outbox.relay-interval-ms=200"
})
@AutoConfigureMockMvc
class SnapshotIsolationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void snapshotFreezesVersionForStartedLearner() throws Exception {
        String trainer = login("13800000002");
        String learnerB = login("13900000002");
        String learnerA = login("13900000001");

        long courseId = createCourse(trainer, "洗地机上门服务标准作业", 2);
        publishCourse(trainer, courseId);
        long v1 = latestVersionId(trainer, courseId);

        long taskB = createTask(trainer, "BR01-快照稳定性-乙", courseId, 4L);
        call(post("/api/v1/tasks/" + taskB + "/publish"), trainer, null);
        long assignmentB = firstAssignment(learnerB);
        JsonNode enterB = call(post("/api/v1/my/tasks/" + assignmentB + "/enter"), learnerB, null);
        assertThat(enterB.path("data").path("courseVersionId").asLong()).isEqualTo(v1);

        // 课程改版：新增 1 个内容项并发布 v2
        editCourse(trainer, courseId, "洗地机上门服务标准作业", 3);
        publishCourse(trainer, courseId);
        long v2 = latestVersionId(trainer, courseId);
        assertThat(v2).isNotEqualTo(v1);

        // 已开始学员：仍是 v1、仍 2 个内容项
        JsonNode outlineB = call(get("/api/v1/my/tasks/" + assignmentB + "/outline"), learnerB, null);
        assertThat(outlineB.path("data").path("items").size()).isEqualTo(2);
        JsonNode enterBAgain = call(post("/api/v1/my/tasks/" + assignmentB + "/enter"), learnerB, null);
        assertThat(enterBAgain.path("data").path("courseVersionId").asLong()).isEqualTo(v1);

        // 后加入的学员：拿到最新 v2、3 个内容项
        long taskA = createTask(trainer, "BR01-快照稳定性-甲", courseId, 3L);
        call(post("/api/v1/tasks/" + taskA + "/publish"), trainer, null);
        long assignmentA = firstAssignment(learnerA);
        JsonNode enterA = call(post("/api/v1/my/tasks/" + assignmentA + "/enter"), learnerA, null);
        assertThat(enterA.path("data").path("courseVersionId").asLong()).isEqualTo(v2);
        JsonNode outlineA = call(get("/api/v1/my/tasks/" + assignmentA + "/outline"), learnerA, null);
        assertThat(outlineA.path("data").path("items").size()).isEqualTo(3);
    }

    // ---------------------------------------------------------------- helpers

    private String login(String phone) throws Exception {
        JsonNode send = call(post("/api/v1/auth/sms/send"), null, Map.of("phone", phone));
        JsonNode login = call(post("/api/v1/auth/mobile/login"), null,
                Map.of("phone", phone, "code", send.path("data").path("devCode").asText()));
        return login.path("data").path("accessToken").asText();
    }

    private long createCourse(String token, String title, int itemCount) throws Exception {
        JsonNode created = call(post("/api/v1/courses"), token, courseBody(title, itemCount));
        return created.path("data").path("id").asLong();
    }

    private void editCourse(String token, long courseId, String title, int itemCount) throws Exception {
        call(put("/api/v1/courses/" + courseId), token, courseBody(title, itemCount));
    }

    private Map<String, Object> courseBody(String title, int itemCount) {
        List<Map<String, Object>> items = new java.util.ArrayList<>();
        for (int i = 1; i <= itemCount; i++) {
            items.add(Map.of("title", "图文：章节 " + i, "contentHtml", "<p>内容 " + i + "</p>",
                    "required", true, "durationSec", 0));
        }
        return Map.of("title", title, "category", "履约培训",
                "chapters", List.of(Map.of("title", "第一章", "items", items)));
    }

    private void publishCourse(String token, long courseId) throws Exception {
        call(post("/api/v1/courses/" + courseId + "/publish"), token, null);
    }

    private long latestVersionId(String token, long courseId) throws Exception {
        JsonNode detail = call(get("/api/v1/courses/" + courseId), token, null);
        return detail.path("data").path("latestVersion").path("id").asLong();
    }

    private long createTask(String token, String name, long courseId, long accountId) throws Exception {
        JsonNode created = call(post("/api/v1/tasks"), token, Map.of(
                "name", name,
                "taskForm", "STUDY",
                "courseId", courseId,
                "courseCompletionPct", 100,
                "deadlineAt", "2026-12-31T23:59:59",
                "targets", List.of(Map.of("type", "USER", "id", accountId))));
        return created.path("data").path("id").asLong();
    }

    /** 只取本用例下发的任务（其他用例也会给同一学员发任务） */
    private long firstAssignment(String token) throws Exception {
        JsonNode myTasks = call(get("/api/v1/my/tasks?pageNum=1&pageSize=50"), token, null);
        for (JsonNode item : myTasks.path("data").path("list")) {
            if ("NOT_STARTED".equals(item.path("state").asText())
                    && item.path("taskName").asText().startsWith("BR01-")) {
                return item.path("assignmentId").asLong();
            }
        }
        throw new IllegalStateException("no pending assignment");
    }

    private JsonNode call(org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder builder,
                          String token, Object body) throws Exception {
        if (token != null) {
            builder.header("Authorization", "Bearer " + token);
        }
        if (body != null) {
            builder.contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(body));
        }
        MvcResult result = mockMvc.perform(builder).andExpect(status().isOk()).andReturn();
        String content = result.getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        JsonNode node = content.isBlank() ? objectMapper.createObjectNode() : objectMapper.readTree(content);
        if (node.has("code") && node.path("code").asInt() != 0) {
            throw new IllegalStateException("api error: " + content);
        }
        return node;
    }
}
