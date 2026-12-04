"""本地演示数据：上传一个真实视频 + 建课程/试卷/任务，方便手动登录后看到完整数据。

用法（后端 8080 已启动）：
    python scripts/seed-demo.py
"""

import json
import os
import urllib.parse
import urllib.request
import uuid

BASE = "http://localhost:8080/api/v1"
VIDEO = os.path.abspath("../测试资源文件/VID20260916211541.mp4")


def call(method, path, body=None, token=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(BASE + urllib.parse.quote(path, safe="/?=&:"), data=data, method=method)
    req.add_header("Content-Type", "application/json")
    if token:
        req.add_header("Authorization", "Bearer " + token)
    with urllib.request.urlopen(req, timeout=30) as resp:
        payload = json.loads(resp.read().decode("utf-8"))
    if payload.get("code") != 0:
        raise RuntimeError(f"{method} {path} -> {payload}")
    return payload.get("data")


def login(phone):
    sms = call("POST", "/auth/sms/send", {"phone": phone, "scene": "LOGIN"})
    return call("POST", "/auth/mobile/login", {"phone": phone, "code": sms["devCode"]})["accessToken"]


def upload(token, file_path, title, asset_type, duration):
    boundary = "----seed" + uuid.uuid4().hex
    content = open(file_path, "rb").read()
    body = (
        f'--{boundary}\r\nContent-Disposition: form-data; name="title"\r\n\r\n{title}\r\n'
        f'--{boundary}\r\nContent-Disposition: form-data; name="type"\r\n\r\n{asset_type}\r\n'
        f'--{boundary}\r\nContent-Disposition: form-data; name="durationSec"\r\n\r\n{duration}\r\n'
        f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="{os.path.basename(file_path)}"\r\n'
        f"Content-Type: application/octet-stream\r\n\r\n"
    ).encode() + content + f"\r\n--{boundary}--\r\n".encode()
    req = urllib.request.Request(f"{BASE}/assets/upload/file", data=body, method="POST")
    req.add_header("Content-Type", f"multipart/form-data; boundary={boundary}")
    req.add_header("Authorization", "Bearer " + token)
    payload = json.loads(urllib.request.urlopen(req, timeout=60).read())
    if payload.get("code") != 0:
        raise RuntimeError(payload)
    return payload["data"]


token = login("13800000001")

asset = upload(token, VIDEO, "洗地机上门服务标准作业（视频）", "VIDEO", 12)
print("asset", asset["id"], asset["sizeBytes"])

course = call("POST", "/courses", {
    "title": "信息安全入门（演示）",
    "category": "安全培训",
    "chapters": [{
        "title": "第一章 账号与密码",
        "items": [
            {"title": "视频：上门服务安全规范", "assetId": asset["id"], "required": True, "durationSec": 12},
            {"title": "图文：密码管理规范", "contentHtml": "<p>使用强密码，不与他人共享。</p>",
             "required": True, "durationSec": 0},
        ],
    }],
}, token)
call("POST", f"/courses/{course['id']}/publish", None, token)
print("course", course["id"])

single = call("POST", "/questions", {
    "bankId": 1, "type": "SINGLE", "stem": "以下哪种密码更安全？", "difficulty": "EASY",
    "knowledgePoint": "账号安全", "score": 40,
    "options": [{"key": "A", "content": "Passw0rd!2026", "correct": True},
                {"key": "B", "content": "123456", "correct": False}],
}, token)
multi = call("POST", "/questions", {
    "bankId": 1, "type": "MULTI", "stem": "以下属于敏感信息的有？", "difficulty": "MEDIUM",
    "knowledgePoint": "数据分级", "score": 60,
    "options": [{"key": "A", "content": "手机号", "correct": True},
                {"key": "B", "content": "身份证号", "correct": True},
                {"key": "C", "content": "公开产品手册", "correct": False}],
}, token)
paper = call("POST", "/papers", {
    "title": "信息安全考试（演示）", "passLine": 60, "durationMin": 30, "maxAttempts": 3,
    "scorePolicy": "HIGHEST", "allowRetakeAfterPass": 0, "shuffleQuestion": 0,
    "shuffleOption": 0, "showAnswer": 1, "switchLimit": 5,
    "questions": [{"questionId": single["id"], "score": 40}, {"questionId": multi["id"], "score": 60}],
    "rules": [],
}, token)
call("POST", f"/papers/{paper['id']}/publish", None, token)
print("paper", paper["id"])

task = call("POST", "/tasks", {
    "name": "2026 信息安全培训（演示）",
    "bizLine": "安全培训",
    "taskForm": "BOTH",
    "courseId": course["id"],
    "paperId": paper["id"],
    "courseCompletionPct": 100,
    "mode": "AND",
    "startAt": None,
    "deadlineAt": "2026-12-31T23:59:59",
    "allowOverdue": 0,
    "targets": [{"type": "USER", "id": 3}],
}, token)
published = call("POST", f"/tasks/{task['id']}/publish", None, token)
print("task", task["id"], "覆盖人数", published["totalCount"])

print("\n演示数据就绪：")
print("  资源 1 个 / 课程 1 门（已发布）/ 试卷 1 份（已发布）/ 任务 1 个（已下发给学员甲）")
