"""H5 ↔ 后端联调脚本：全部请求走 H5 dev server 的 /api 代理（http://localhost:5174）。

覆盖：管理员造课/卷/任务 → 学员登录 → 我的任务 → 进入（快照）→ 大纲 →
心跳学完 2 个图文项 → 开考 → 答题 → 交卷 → 判分轮询 → 任务完成 → 通知触达。
"""

import json
import time
import urllib.parse
import urllib.request

BASE = "http://localhost:5174/api/v1"
SUFFIX = str(int(time.time()))[-6:]


def call(method, path, body=None, token=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(BASE + urllib.parse.quote(path, safe="/?=&:"), data=data, method=method)
    req.add_header("Content-Type", "application/json")
    if token:
        req.add_header("Authorization", "Bearer " + token)
    with urllib.request.urlopen(req, timeout=20) as resp:
        payload = json.loads(resp.read().decode("utf-8"))
    if payload.get("code") != 0:
        raise RuntimeError(f"{method} {path} -> {payload}")
    return payload.get("data")


def login(phone):
    sms = call("POST", "/auth/sms/send", {"phone": phone, "scene": "LOGIN"})
    return call("POST", "/auth/mobile/login", {"phone": phone, "code": sms["devCode"]})["accessToken"]


admin = login("13800000001")
learner = login("13900000001")
print("login ok: admin + learner")

# ---------------- 造内容
course = call("POST", "/courses", {
    "title": f"H5 联调课程{SUFFIX}",
    "category": "联调",
    "chapters": [{
        "title": "第一章",
        "items": [
            {"title": "图文：账号安全", "contentHtml": "<p>不要共享密码</p>", "required": True, "durationSec": 0},
            {"title": "图文：密码规范", "contentHtml": "<p>使用强密码</p>", "required": True, "durationSec": 0},
        ],
    }],
}, admin)
call("POST", f"/courses/{course['id']}/publish", None, admin)

single = call("POST", "/questions", {
    "bankId": 1, "type": "SINGLE", "stem": f"H5 联调单选{SUFFIX}：哪种密码更安全？",
    "difficulty": "EASY", "score": 40,
    "options": [{"key": "A", "content": "Passw0rd!2026", "correct": True},
                {"key": "B", "content": "123456", "correct": False}],
}, admin)
multi = call("POST", "/questions", {
    "bankId": 1, "type": "MULTI", "stem": f"H5 联调多选{SUFFIX}：哪些属于敏感信息？",
    "difficulty": "EASY", "score": 60,
    "options": [{"key": "A", "content": "手机号", "correct": True},
                {"key": "B", "content": "身份证号", "correct": True},
                {"key": "C", "content": "公开手册", "correct": False}],
}, admin)
paper = call("POST", "/papers", {
    "title": f"H5 联调试卷{SUFFIX}", "passLine": 60, "durationMin": 30, "maxAttempts": 3,
    "scorePolicy": "HIGHEST", "allowRetakeAfterPass": 0, "shuffleQuestion": 0,
    "shuffleOption": 0, "showAnswer": 1, "switchLimit": 5,
    "questions": [{"questionId": single["id"], "score": 40}, {"questionId": multi["id"], "score": 60}],
    "rules": [],
}, admin)
call("POST", f"/papers/{paper['id']}/publish", None, admin)

task = call("POST", "/tasks", {
    "name": f"H5 联调任务{SUFFIX}",
    "bizLine": "联调",
    "taskForm": "BOTH",
    "courseId": course["id"],
    "paperId": paper["id"],
    "courseCompletionPct": 100,
    "mode": "AND",
    "startAt": None,
    "deadlineAt": "2026-12-31T23:59:59",
    "allowOverdue": 0,
    "targets": [{"type": "USER", "id": 3}],
}, admin)
published = call("POST", f"/tasks/{task['id']}/publish", None, admin)
assert published["totalCount"] == 1, published
print("seed ok: course", course["id"], "paper", paper["id"], "task", task["id"])

# ---------------- 学员端流程
my_tasks = call("GET", "/my/tasks?pageNum=1&pageSize=20", None, learner)
assignment = next(item for item in my_tasks["list"] if item["taskId"] == task["id"])
assignment_id = assignment["assignmentId"]
print("my tasks ok: assignment", assignment_id, "state", assignment["state"])

enter = call("POST", f"/my/tasks/{assignment_id}/enter", None, learner)
assert enter["courseVersionId"], enter
assert enter["paperVersionId"], enter
outline = call("GET", f"/my/tasks/{assignment_id}/outline", None, learner)
assert len(outline["items"]) == 2, outline
print("enter ok: snapshot course", enter["courseVersionId"], "paper", enter["paperVersionId"],
      "items", len(outline["items"]))

for item in outline["items"]:
    result = call("POST", "/study/heartbeat", {
        "assignmentId": assignment_id, "itemId": item["itemId"],
        "position": item["durationSec"], "playedDelta": 30, "event": "END",
    }, learner)
    assert result["completed"], result
outline = call("GET", f"/my/tasks/{assignment_id}/outline", None, learner)
assert outline["progressPct"] == 100, outline
print("study ok: progress", outline["progressPct"])

attempt = call("POST", "/exam/attempts", {"assignmentId": assignment_id}, learner)
attempt_id = attempt["attemptId"]
assert len(attempt["questions"]) == 2, attempt
answers = []
for question in attempt["questions"]:
    if question["type"] == "SINGLE":
        answers.append({"questionId": question["questionId"], "answer": ["A"]})
    elif question["type"] == "MULTI":
        answers.append({"questionId": question["questionId"], "answer": ["A", "B"]})
call("POST", f"/exam/attempts/{attempt_id}/answers", answers, learner)
submitted = call("POST", f"/exam/attempts/{attempt_id}/submit", {"switchCount": 0}, learner)
assert submitted["status"] == "GRADING", submitted
print("exam ok: attempt", attempt_id, "submitted")

result = None
for _ in range(40):
    view = call("GET", f"/exam/attempts/{attempt_id}/result", None, learner)
    if view["status"] == "GRADED":
        result = view
        break
    time.sleep(1)
assert result is not None, "判分超时"
assert result["score"] == 100, result
assert result["passed"] == 1, result
print("grade ok: score", result["score"], "passed", result["passed"])

final = None
for _ in range(20):
    tasks = call("GET", "/my/tasks?pageNum=1&pageSize=20", None, learner)
    current = next(item for item in tasks["list"] if item["assignmentId"] == assignment_id)
    if current["state"] == "COMPLETED":
        final = current
        break
    time.sleep(1)
assert final is not None, "任务未完成"
print("complete ok: state", final["state"], "score", final["examScore"])

time.sleep(2)
records = call("GET", "/notify/records?pageNum=1&pageSize=50", None, admin)
mine = [record for record in records["list"] if str(record.get("accountId")) == "3"]
assert mine, "未找到学员通知记录"
print("notify ok: records", len(mine), "sample", mine[0]["channel"], mine[0]["status"])

print("H5 INTEGRATION PASSED")
