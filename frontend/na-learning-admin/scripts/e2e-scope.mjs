// 学习项目「变更发布范围」E2E：已发布项目再次点发布 → 带回原对象 → 改为个人 → 保存
// 依赖：Chrome 9222；管理端 5173；后端 8080
// 用法：node scripts/e2e-scope.mjs [devCode] [phone]
import fs from "node:fs";
import path from "node:path";

const BASE = "http://127.0.0.1:9222";
const APP = "http://localhost:5173";
const SHOTS = path.resolve("shots");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const failures = [];
const consoleErrors = [];

function check(name, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failures.push(name);
}

async function pickTarget() {
  const res = await fetch(`${BASE}/json/list`);
  const list = await res.json();
  const page = list.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
  if (!page) throw new Error("没有 page target");
  return page;
}

class CDP {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    ws.onmessage = (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result);
        return;
      }
      if (msg.method === "Runtime.exceptionThrown") {
        consoleErrors.push(`exception: ${msg.params.exceptionDetails.text}`);
      }
      if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error") {
        consoleErrors.push(`console.error: ${msg.params.args.map((a) => a.value ?? a.description).join(" ")}`);
      }
      if (msg.method === "Network.responseReceived" && msg.params.response.status >= 400) {
        consoleErrors.push(`HTTP ${msg.params.response.status} ${msg.params.response.url}`);
      }
    };
  }

  static async attach() {
    const target = await pickTarget();
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      ws.onopen = resolve;
      ws.onerror = () => reject(new Error("ws 连接失败"));
    });
    return new CDP(ws);
  }

  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
  }

  async evaluate(expression) {
    const result = await this.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(`evaluate failed: ${result.exceptionDetails.text}`);
    return result.result.value;
  }

  async navigate(url) {
    await this.send("Page.navigate", { url });
    await sleep(1600);
  }

  async shot(name) {
    fs.mkdirSync(SHOTS, { recursive: true });
    const { data } = await this.send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(SHOTS, name), Buffer.from(data, "base64"));
    console.log(`  shot -> shots/${name}`);
  }

  async clickBox(boxExpression) {
    const box = await this.evaluate(`(() => {
      const el = ${boxExpression};
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      return JSON.stringify({ x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 });
    })()`);
    if (!box) return false;
    const { x, y } = JSON.parse(box);
    await this.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
    await this.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
    return true;
  }
}

const HELPERS = `
window.__setInput = (el, value) => {
  Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
};
window.__clickText = (text, selector = 'button') => {
  const nodes = [...document.querySelectorAll(selector)];
  const target = nodes.find((n) => (n.textContent || '').replace(/\\s/g, '').includes(text.replace(/\\s/g, '')));
  if (!target) return false;
  target.click();
  return true;
};
true;
`;

async function main() {
  const devCode = process.argv[2] ?? "";
  const phone = process.argv[3] ?? "13800000001";
  const projectName = `范围变更项目${String(Date.now()).slice(-5)}`;

  const cdp = await CDP.attach();
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Network.enable");
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  });

  await cdp.navigate(`${APP}/courses`);
  if ((await cdp.evaluate(`location.pathname`)) === "/login") {
    await cdp.evaluate(HELPERS);
    await cdp.evaluate(`(() => {
      const inputs = [...document.querySelectorAll('input')];
      window.__setInput(inputs[0], ${JSON.stringify(phone)});
      window.__setInput(inputs[1], ${JSON.stringify(devCode)});
    })()`);
    await cdp.evaluate(`window.__clickText('登录')`);
    await sleep(2800);
    await cdp.navigate(`${APP}/courses`);
  }
  check("已登录进入学习项目", (await cdp.evaluate(`location.pathname`)) === "/courses");

  // 建项目并发布给组织 3（华东网点）
  const prepared = await cdp.evaluate(`(async () => {
    const token = localStorage.getItem('na.access_token');
    const headers = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token };
    const created = await (await fetch('/api/v1/courses', {
      method: 'POST', headers,
      body: JSON.stringify({
        title: ${JSON.stringify(projectName)},
        category: '安全培训',
        chapters: [{ title: '阶段1', items: [{ title: '图文：范围变更素材', contentHtml: '<p>x</p>', required: true, durationSec: 0 }] }],
      }),
    })).json();
    const id = created.data.id;
    const published = await (await fetch('/api/v1/courses/' + id + '/publish', {
      method: 'POST', headers,
      body: JSON.stringify({ name: ${JSON.stringify(projectName)}, deadlineAt: '2026-12-31T23:59:59', targets: [{ type: 'DEPT', id: 3 }] }),
    })).json();
    return JSON.stringify({ id, assigned: published.data && published.data.assignedCount });
  })()`);
  const prep = JSON.parse(prepared);
  check("预置：已发布给组织", prep.id > 0 && prep.assigned >= 1, prepared);

  await cdp.navigate(`${APP}/courses`);
  await cdp.evaluate(HELPERS);
  await sleep(1200);

  // 再次点发布 → 应带回原对象
  const opened = await cdp.evaluate(`(() => {
    const rows = [...document.querySelectorAll('tbody tr')];
    const row = rows.find((r) => r.innerText.includes(${JSON.stringify(projectName)}));
    if (!row) return false;
    const button = [...row.querySelectorAll('button')].find((b) => b.innerText.includes('发布'));
    if (!button) return false;
    button.click();
    return true;
  })()`);
  check("点击已发布项目的发布", opened === true);
  await sleep(2000);
  const modalText = await cdp.evaluate(`document.body.innerText`);
  check("弹窗提示变更发布范围", modalText.includes("变更发布范围（已发布）"), modalText.slice(-200).replace(/\n/g, " "));
  check("带回原发布对象（组织 1 个）", modalText.includes("已选：组织 1 个"), modalText.slice(-160).replace(/\n/g, " "));
  await cdp.shot("pc-16-scope-prefilled.png");

  // 清空组织，改为个人（学员乙）
  await cdp.clickBox(`document.querySelector('.ant-modal .ant-select-clear')`);
  await sleep(500);
  const userOpened = await cdp.clickBox(`(() => {
    const nodes = [...document.querySelectorAll('.ant-modal .ant-select')];
    const target = nodes.find((n) => (n.innerText || '').includes('按姓名 / 工号搜索'));
    return target ? (target.querySelector('.ant-select-content') ?? target) : null;
  })()`);
  await sleep(900);
  const userPicked = await cdp.clickBox(`(() => {
    const options = [...document.querySelectorAll('.ant-select-item-option')];
    return options.find((o) => (o.textContent || '').includes('学员乙')) ?? options[0];
  })()`);
  check("改选个人（学员乙）", userOpened === true && userPicked === true);
  await sleep(600);
  const afterPick = await cdp.evaluate(`document.body.innerText`);
  check("已选统计更新为个人 1 个", afterPick.includes("已选：组织 0 个 · 个人 1 个"), afterPick.slice(-120).replace(/\n/g, " "));
  await cdp.shot("pc-17-scope-changed.png");

  const submitted = await cdp.evaluate(`(() => {
    const footer = document.querySelector('.ant-modal-footer');
    if (!footer) return false;
    const primary = [...footer.querySelectorAll('button')].find((b) => b.className.includes('ant-btn-primary'));
    if (!primary) return false;
    primary.click();
    return true;
  })()`);
  check("提交范围变更", submitted === true);
  let closed = false;
  for (let i = 0; i < 16; i += 1) {
    await sleep(300);
    closed = (await cdp.evaluate(`document.querySelectorAll('.ant-modal').length`)) === 0;
    if (closed) break;
  }
  check("保存后弹窗关闭", closed === true);

  // 用接口核对范围已变更为个人 4
  const scope = await cdp.evaluate(`(async () => {
    const token = localStorage.getItem('na.access_token');
    const res = await fetch('/api/v1/tasks/publish-scope?courseId=' + ${prep.id}, { headers: { Authorization: 'Bearer ' + token } });
    return JSON.stringify((await res.json()).data);
  })()`);
  const scopeState = JSON.parse(scope);
  check("发布范围已改为个人", scopeState.deptIds.length === 0 && scopeState.userIds.length === 1 && scopeState.userIds[0] === 4, scope);
  await cdp.shot("pc-18-scope-saved.png");

  const realErrors = consoleErrors.filter(
    (item) => !item.includes("favicon") && !item.includes("Warning: [antd:"),
  );
  check("无控制台/网络错误", realErrors.length === 0, realErrors.slice(0, 3).join(" | "));

  console.log(`\n${failures.length === 0 ? "SCOPE E2E PASSED" : `SCOPE E2E FAILED: ${failures.join(", ")}`}`);
  process.exit(failures.length === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error("E2E 异常：", error.message);
  process.exit(1);
});
