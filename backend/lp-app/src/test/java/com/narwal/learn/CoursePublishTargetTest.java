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
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * 学习项目发布对象：发布给组织 → 自动生成学习任务 → 组织内学员能看到任务。
 */
@SpringBootTest(properties = {
        "learn.auth.sms-send-interval=1ms",
        "learn.outbox.relay-interval-ms=200"
})
@AutoConfigureMockMvc
class CoursePublishTargetTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void publishToDeptCreatesTaskForLearners() throws Exception {
        String admin = login("13800000001");
        String learner = login("13900000001");

        JsonNode course = call(post("/api/v1/courses"), admin, Map.of(
                "title", "发布对象测试项目",
                "category", "安全培训",
                "chapters", List.of(Map.of(
                        "title", "阶段1",
                        "description", "入门",
                        "items", List.of(Map.of("title", "图文：测试素材", "required", true,
                                "durationSec", 0, "contentHtml", "<p>内容</p>"))))));
        long courseId = course.path("data").path("id").asLong();

        JsonNode published = call(post("/api/v1/courses/" + courseId + "/publish"), admin, Map.of(
                "name", "发布对象测试任务",
                "deadlineAt", "2026-12-31T23:59:59",
                "targets", List.of(Map.of("type", "DEPT", "id", 3))));
        int assigned = published.path("data").path("assignedCount").asInt();
        assertThat(assigned).isGreaterThanOrEqualTo(1);
        assertThat(published.path("data").path("version").path("status").asText()).isEqualTo("PUBLISHED");

        JsonNode tasks = call(get("/api/v1/my/tasks?pageNum=1&pageSize=50"), learner, null);
        boolean found = false;
        for (JsonNode task : tasks.path("data").path("list")) {
            if ("发布对象测试任务".equals(task.path("taskName").asText())) {
                found = true;
                assertThat(task.path("taskForm").asText()).isEqualTo("STUDY");
            }
        }
        assertThat(found).isTrue();

        // 变更发布范围：带回现有对象 → 改为个人
        JsonNode scope = call(get("/api/v1/tasks/publish-scope?courseId=" + courseId), admin, null);
        assertThat(scope.path("data").path("deptIds").size()).isEqualTo(1);
        long taskId = scope.path("data").path("taskId").asLong();
        JsonNode changed = call(post("/api/v1/courses/" + courseId + "/publish"), admin, Map.of(
                "name", "发布对象测试任务",
                "deadlineAt", "2026-12-31T23:59:59",
                "taskId", taskId,
                "targets", List.of(Map.of("type", "USER", "id", 4))));
        assertThat(changed.path("data").path("assignedCount").asInt()).isEqualTo(1);
        JsonNode scopeAfter = call(get("/api/v1/tasks/publish-scope?courseId=" + courseId), admin, null);
        assertThat(scopeAfter.path("data").path("deptIds").size()).isEqualTo(0);
        assertThat(scopeAfter.path("data").path("userIds").get(0).asLong()).isEqualTo(4);

        // 个人对象：只发给学员乙
        JsonNode course2 = call(post("/api/v1/courses"), admin, Map.of(
                "title", "个人发布测试项目",
                "chapters", List.of(Map.of("title", "阶段1", "items",
                        List.of(Map.of("title", "图文：x", "required", true, "durationSec", 0,
                                "contentHtml", "<p>x</p>"))))));
        JsonNode personal = call(post("/api/v1/courses/" + course2.path("data").path("id").asLong() + "/publish"),
                admin, Map.of(
                        "name", "个人发布测试任务",
                        "deadlineAt", "2026-12-31T23:59:59",
                        "targets", List.of(Map.of("type", "USER", "id", 4))));
        assertThat(personal.path("data").path("assignedCount").asInt()).isEqualTo(1);
    }

    private String login(String phone) throws Exception {
        JsonNode send = call(post("/api/v1/auth/sms/send"), null, Map.of("phone", phone, "scene", "LOGIN"));
        JsonNode login = call(post("/api/v1/auth/mobile/login"), null,
                Map.of("phone", phone, "code", send.path("data").path("devCode").asText()));
        return login.path("data").path("accessToken").asText();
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
