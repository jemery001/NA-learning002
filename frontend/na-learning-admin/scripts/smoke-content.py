import json
import urllib.request

BASE = "http://localhost:8080/api/v1"


def call(method, path, body=None, token=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(BASE + path, data=data, method=method)
    req.add_header("Content-Type", "application/json")
    if token:
        req.add_header("Authorization", "Bearer " + token)
    with urllib.request.urlopen(req, timeout=15) as resp:
        payload = json.loads(resp.read().decode("utf-8"))
    if payload.get("code") != 0:
        raise RuntimeError(f"{method} {path} -> {payload}")
    return payload.get("data")


# 1. 登录（培训管理员）
sms = call("POST", "/auth/sms/send", {"phone": "13800000002", "scene": "LOGIN"})
token = call("POST", "/auth/mobile/login", {"phone": "13800000002", "code": sms["devCode"]})["accessToken"]
print("login ok")

# 2. 资源
init = call("POST", "/assets/upload/init", {"fileName": "safety.mp4", "type": "VIDEO", "sizeBytes": 1048576}, token)
asset = call("POST", "/assets/upload/complete", {
    "uploadId": init["uploadId"], "title": "信息安全基础", "type": "VIDEO",
    "durationSec": 605, "sizeBytes": 1048576,
}, token)
print("asset", asset["id"], asset["status"], "keys:", sorted(asset.keys()))

# 3. 课程 + 发布 + 版本 + 大纲
course = call("POST", "/courses", {
    "title": "信息安全入门（冒烟）",
    "category": "安全培训",
    "chapters": [{
        "title": "第一章",
        "items": [
            {"title": "视频：账号安全", "assetId": asset["id"], "required": True, "durationSec": 600},
            {"title": "图文：密码规范", "contentHtml": "<p>强密码</p>", "required": True, "durationSec": 0},
        ],
    }],
}, token)
published = call("POST", f"/courses/{course['id']}/publish", None, token)
detail = call("GET", f"/courses/{course['id']}", None, token)
versions = call("GET", f"/courses/{course['id']}/versions", None, token)
outline = call("GET", f"/courses/versions/{published['id']}/outline", None, token)
print("course", course["id"], "status:", detail["course"]["status"],
      "latestVersion:", detail["latestVersion"]["id"], "versions:", len(versions),
      "outlineItems:", outline["itemCount"], "totalMinutes:", outline["totalMinutes"])

# 4. 题库
single = call("POST", "/questions", {
    "bankId": 1, "type": "SINGLE", "stem": "以下哪种密码更安全？", "difficulty": "EASY",
    "knowledgePoint": "账号安全", "score": 40,
    "options": [{"key": "A", "content": "Passw0rd!2026", "correct": True},
                {"key": "B", "content": "123456", "correct": False}],
}, token)
multi = call("POST", "/questions", {
    "bankId": 1, "type": "MULTI", "stem": "以下属于敏感信息的有？", "difficulty": "MEDIUM",
    "knowledgePoint": "数据分级", "score": 40,
    "options": [{"key": "A", "content": "手机号", "correct": True},
                {"key": "B", "content": "身份证号", "correct": True},
                {"key": "C", "content": "公开手册", "correct": False}],
}, token)
# 随机抽题需要足够题量：再补 2 道单选
for index in (2, 3):
    call("POST", "/questions", {
        "bankId": 1, "type": "SINGLE", "stem": f"补充单选题 {index}：以下哪项属于敏感信息？",
        "difficulty": "EASY", "knowledgePoint": "数据分级", "score": 10,
        "options": [{"key": "A", "content": "手机号", "correct": True},
                    {"key": "B", "content": "公开手册", "correct": False}],
    }, token)
q_page = call("GET", "/questions?pageNum=1&pageSize=10&bankId=1", None, token)
q_detail = call("GET", f"/questions/{single['id']}", None, token)
print("questions", single["id"], multi["id"], "pageTotal:", q_page["total"],
      "options:", len(q_detail["options"]))

# 5. 试卷：固定 2 题 + 随机 2 题，发布 + 预览
paper = call("POST", "/papers", {
    "title": "信息安全考试（冒烟）", "passLine": 60, "durationMin": 30, "maxAttempts": 3,
    "scorePolicy": "HIGHEST", "allowRetakeAfterPass": 0, "shuffleQuestion": 1,
    "shuffleOption": 1, "showAnswer": 1, "switchLimit": 5,
    "questions": [{"questionId": single["id"], "score": 40}, {"questionId": multi["id"], "score": 40}],
    "rules": [{"questionType": "SINGLE", "difficulty": "EASY", "count": 2, "score": 10}],
}, token)
paper_published = call("POST", f"/papers/{paper['id']}/publish", None, token)
paper_detail = call("GET", f"/papers/{paper['id']}", None, token)
preview = call("POST", f"/papers/{paper['id']}/preview", None, token)
print("paper", paper["id"], "totalScore:", paper_published["totalScore"],
      "detailQuestions:", len(paper_detail["questions"]),
      "detailRules:", len(paper_detail["rules"]),
      "ruleFields:", sorted(paper_detail["rules"][0].keys()),
      "previewCount:", len(preview), "previewFields:", sorted(preview[0].keys()))

# 6. 断言前端类型假设的字段都存在
assert paper_detail["rules"][0]["questionCount"] == 2
assert paper_detail["questions"][0]["score"] > 0
assert preview[0]["correctAnswers"]
assert detail["latestVersion"]["versionNo"] == 1
assert outline["items"][0]["itemType"] == "VIDEO"
print("ALL CONTRACT ASSERTIONS PASSED")
