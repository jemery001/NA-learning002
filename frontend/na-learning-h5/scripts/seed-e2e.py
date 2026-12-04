"""为 H5 浏览器 E2E 造数据：新建课程/试卷/任务（目标学员 3），并返回登录验证码。"""

import json
import sys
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
    token = call("POST", "/auth/mobile/login", {"phone": phone, "code": sms["devCode"]})["accessToken"]
    return token


admin = login("13800000001")

course = call("POST", "/courses", {
    "title": f"H5 联调任务{SUFFIX}",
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
    "bankId": 1, "type": "SINGLE", "stem": f"E2E 单选{SUFFIX}：哪种密码更安全？", "difficulty": "EASY", "score": 40,
    "options": [{"key": "A", "content": "Passw0rd!2026", "correct": True},
                {"key": "B", "content": "123456", "correct": False}],
}, admin)
multi = call("POST", "/questions", {
    "bankId": 1, "type": "MULTI", "stem": f"E2E 多选{SUFFIX}：哪些属于敏感信息？", "difficulty": "EASY", "score": 60,
    "options": [{"key": "A", "content": "手机号", "correct": True},
                {"key": "B", "content": "身份证号", "correct": True},
                {"key": "C", "content": "公开手册", "correct": False}],
}, admin)
paper = call("POST", "/papers", {
    "title": f"E2E 试卷{SUFFIX}", "passLine": 60, "durationMin": 30, "maxAttempts": 3,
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
assert published["totalCount"] >= 1, published

# 学员登录验证码（E2E 表单直接填）
sms = call("POST", "/auth/sms/send", {"phone": "13900000001", "scene": "LOGIN"})
print(json.dumps({"taskId": task["id"], "devCode": sms["devCode"], "taskName": task["name"]}))
