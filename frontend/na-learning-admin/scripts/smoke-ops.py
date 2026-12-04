import json
import time
import urllib.parse
import urllib.request

BASE = "http://localhost:8080/api/v1"


def call(method, path, body=None, token=None, raw=False):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(BASE + urllib.parse.quote(path, safe="/?=&:"), data=data, method=method)
    req.add_header("Content-Type", "application/json")
    if token:
        req.add_header("Authorization", "Bearer " + token)
    with urllib.request.urlopen(req, timeout=20) as resp:
        text = resp.read().decode("utf-8")
    if raw:
        return text
    payload = json.loads(text)
    if payload.get("code") != 0:
        raise RuntimeError(f"{method} {path} -> {payload}")
    return payload.get("data")


def login(phone):
    sms = call("POST", "/auth/sms/send", {"phone": phone, "scene": "LOGIN"})
    return call("POST", "/auth/mobile/login", {"phone": phone, "code": sms["devCode"]})["accessToken"]


SUFFIX = str(int(time.time()))[-6:]
admin = login("13800000001")
trainer = login("13800000002")
print("login ok: admin + trainer")

# ---------------- M2 组织与账号（需要 org:manage，用管理员）
depts = call("GET", "/depts", None, admin)
new_dept = call("POST", "/depts", {"parentId": 1, "name": f"冒烟部门{SUFFIX}"}, admin)
tags = call("GET", "/tags", None, admin)
new_tag = call("POST", "/tags", {"name": f"冒烟标签{SUFFIX}", "category": "测试"}, admin)
account = call("POST", "/accounts", {
    "userNo": f"E9{SUFFIX}", "name": "冒烟学员", "type": "EXTERNAL",
    "deptId": new_dept["id"], "mobile": f"139{SUFFIX}01",
}, admin)
page = call("GET", "/accounts?pageNum=1&pageSize=10&keyword=冒烟", None, admin)
call("PATCH", f"/accounts/{account['id']}/disable", None, admin)
call("PATCH", f"/accounts/{account['id']}/enable", None, admin)
call("PUT", f"/accounts/{account['id']}/mobile", {"mobile": f"139{SUFFIX}02"}, admin)
import_result = call("POST", "/accounts/import", [
    {"userNo": f"E9{SUFFIX}A", "name": "导入学员", "mobile": f"139{SUFFIX}03", "deptName": f"冒烟部门{SUFFIX}", "type": "EXTERNAL"},
    {"userNo": f"E9{SUFFIX}B", "name": "", "mobile": f"139{SUFFIX}04"},
], admin)
call("POST", f"/tags/{new_tag['id']}/members", [account["id"]], admin)
print("M2 ok: depts", len(depts), "accounts", page["total"], "import", import_result["successCount"],
      "fail", import_result["failCount"], "errors", import_result["errors"][:1])

# ---------------- M7 学习任务（需要 task:manage，用培训管理员）
courses = call("GET", "/courses?pageNum=1&pageSize=10", None, trainer)
papers = call("GET", "/papers?pageNum=1&pageSize=10", None, trainer)

# 空库时先造内容：课程（1 个图文项）+ 试卷（固定 1 题 + 随机 1 题）
if not courses["list"]:
    course = call("POST", "/courses", {
        "title": f"冒烟课程{SUFFIX}", "category": "测试",
        "chapters": [{"title": "第一章", "items": [
            {"title": "图文：测试内容", "contentHtml": "<p>内容</p>", "required": True, "durationSec": 0},
        ]}],
    }, trainer)
    call("POST", f"/courses/{course['id']}/publish", None, trainer)
    course_id = course["id"]
else:
    course_id = courses["list"][0]["id"]

if not papers["list"]:
    question = call("POST", "/questions", {
        "bankId": 1, "type": "SINGLE", "stem": f"冒烟题{SUFFIX}：哪种密码更安全？",
        "difficulty": "EASY", "score": 50,
        "options": [{"key": "A", "content": "Passw0rd!2026", "correct": True},
                    {"key": "B", "content": "123456", "correct": False}],
    }, trainer)
    paper = call("POST", "/papers", {
        "title": f"冒烟试卷{SUFFIX}", "passLine": 60, "durationMin": 30, "maxAttempts": 3,
        "scorePolicy": "HIGHEST", "allowRetakeAfterPass": 0, "shuffleQuestion": 1,
        "shuffleOption": 1, "showAnswer": 1, "switchLimit": 5,
        "questions": [{"questionId": question["id"], "score": 50}],
        "rules": [{"questionType": "SINGLE", "difficulty": "EASY", "count": 1, "score": 50}],
    }, trainer)
    call("POST", f"/papers/{paper['id']}/publish", None, trainer)
    paper_id = paper["id"]
else:
    paper_id = papers["list"][0]["id"]
task = call("POST", "/tasks", {
    "name": "冒烟学习任务",
    "bizLine": "安全培训",
    "taskForm": "BOTH",
    "courseId": course_id,
    "paperId": paper_id,
    "courseCompletionPct": 100,
    "mode": "AND",
    "startAt": None,
    "deadlineAt": "2026-12-31T23:59:59",
    "allowOverdue": 0,
    "targets": [{"type": "DEPT", "id": 3}, {"type": "TAG", "id": 1}],
}, trainer)
publish = call("POST", f"/tasks/{task['id']}/publish", None, trainer)
detail = call("GET", f"/tasks/{task['id']}", None, trainer)
stat = call("GET", f"/tasks/{task['id']}/stat", None, trainer)
assignments = call("GET", f"/tasks/{task['id']}/assignments?pageNum=1&pageSize=10", None, trainer)
urged = call("POST", f"/tasks/{task['id']}/urge", None, trainer)
call("PATCH", f"/tasks/{task['id']}/deadline", {"deadlineAt": "2027-01-15T23:59:59"}, trainer)
copied = call("POST", f"/tasks/{task['id']}/copy", None, trainer)
csv = call("GET", f"/tasks/{task['id']}/export", None, trainer, raw=True)
assert publish["totalCount"] == 2, publish
assert len(detail["targets"]) == 2
assert assignments["total"] == 2
assert "任务名称" in csv
print("M7 ok: task", task["id"], "total", publish["totalCount"], "inserted", publish["inserted"],
      "urged", urged["urged"], "copy", copied["id"], "stat", stat["completed"], "/", stat["total"])

# ---------------- M8 报表
dept_report = call("GET", f"/reports/depts?taskId={task['id']}", None, trainer)
user_report = call("GET", "/reports/users/3", None, trainer)
print("M8 ok: deptRows", len(dept_report), "userTasks", user_report["taskCount"],
      "items", len(user_report["items"]))

# ---------------- M9 通知触达（outbox relay 每秒投递，稍等再查）
time.sleep(3)
records = call("GET", "/notify/records?pageNum=1&pageSize=20", None, admin)
print("M9 ok: records", records["total"], "sampleStatus",
      records["list"][0]["status"] if records["list"] else "-")

# ---------------- M10 系统管理
dicts = call("GET", "/sys/dicts?dictType=task_form", None, admin)
created_dict = call("POST", "/sys/dicts", {
    "dictType": "smoke_test", "dictKey": "K1", "dictValue": "冒烟值", "sortNo": 1, "enabled": 1,
}, admin)
audits = call("GET", "/sys/audit-logs?pageNum=1&pageSize=10", None, admin)
errors = call("GET", "/sys/error-logs?pageNum=1&pageSize=10", None, admin)
fps = call("GET", "/sys/error-logs/fingerprints", None, admin)
call("DELETE", f"/sys/dicts/{created_dict['id']}", None, admin)
assert any(log["action"] == "auth.login" for log in audits["list"]), "audit login missing"
print("M10 ok: dicts", len(dicts), "audits", audits["total"], "errors", errors["total"], "fingerprints", len(fps))

print("ALL OPS CONTRACT ASSERTIONS PASSED")
