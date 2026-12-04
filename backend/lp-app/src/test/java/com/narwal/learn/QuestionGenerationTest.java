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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * 资源库自动出题：10 单选 + 10 多选 + 5 判断 → 预览数据 → 删除 → 单题补生成。
 */
@SpringBootTest(properties = {
        "learn.auth.sms-send-interval=1ms",
        "learn.outbox.relay-interval-ms=200"
})
@AutoConfigureMockMvc
class QuestionGenerationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void generateFromCourseThenDeleteAndRefill() throws Exception {
        String token = login("13800000001");

        JsonNode course = call(post("/api/v1/courses"), token, Map.of(
                "title", "出题素材课程",
                "category", "安全培训",
                "chapters", List.of(Map.of(
                        "title", "第一章",
                        "items", List.of(
                                Map.of("title", "图文：账号安全规范", "required", true, "durationSec", 0,
                                        "contentHtml", "<p>密码至少十二位并包含大小写与符号。禁止将验证码转发给他人。"
                                                + "离开工位必须锁定屏幕。发现异常登录立即上报安全组。</p>"),
                                Map.of("title", "图文：数据分级要求", "required", true, "durationSec", 0,
                                        "contentHtml", "<p>客户手机号属于敏感信息，需要脱敏展示。"
                                                + "身份证号不得明文存储在共享盘。对外传输需走审批流程。</p>"))))));
        long courseId = course.path("data").path("id").asLong();

        JsonNode generated = call(post("/api/v1/questions/generate"), token, Map.of(
                "courseId", courseId,
                "singleCount", 10,
                "multiCount", 10,
                "judgeCount", 5,
                "difficulty", "MEDIUM",
                "deptIds", List.of(3),
                "tagIds", List.of(1)));
        JsonNode questions = generated.path("data");
        assertThat(questions.size()).isEqualTo(25);

        long single = 0;
        long multi = 0;
        long judge = 0;
        for (JsonNode question : questions) {
            String type = question.path("type").asText();
            JsonNode options = question.path("options");
            long correct = 0;
            for (JsonNode option : options) {
                if (option.path("correct").asBoolean()) {
                    correct++;
                }
            }
            switch (type) {
                case "SINGLE" -> {
                    single++;
                    assertThat(options.size()).isEqualTo(4);
                    assertThat(correct).isEqualTo(1);
                }
                case "MULTI" -> {
                    multi++;
                    assertThat(options.size()).isEqualTo(4);
                    assertThat(correct).isGreaterThanOrEqualTo(2);
                }
                case "JUDGE" -> {
                    judge++;
                    assertThat(options.size()).isEqualTo(2);
                    assertThat(correct).isEqualTo(1);
                }
                default -> throw new AssertionError("unexpected type " + type);
            }
            assertThat(question.path("targetScope").asText()).contains("\"deptIds\":[3]");
        }
        assertThat(single).isEqualTo(10);
        assertThat(multi).isEqualTo(10);
        assertThat(judge).isEqualTo(5);

        // 题库列表能看到生成的题
        JsonNode page = call(get("/api/v1/questions?pageNum=1&pageSize=50&keyword=关于《"), token, null);
        assertThat(page.path("data").path("total").asInt()).isGreaterThanOrEqualTo(10);

        // 删除一题
        long firstId = questions.get(0).path("id").asLong();
        call(delete("/api/v1/questions/" + firstId), token, null);

        // 单题补生成
        JsonNode refill = call(post("/api/v1/questions/generate/one"), token, Map.of(
                "type", "SINGLE",
                "courseId", courseId,
                "difficulty", "MEDIUM",
                "deptIds", List.of(3)));
        assertThat(refill.path("data").path("type").asText()).isEqualTo("SINGLE");
        assertThat(refill.path("data").path("id").asLong()).isNotEqualTo(firstId);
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
