// 学习项目发布对象 E2E：新建草稿 → 发布 → 选组织 → 生成学习任务
// 依赖：Chrome 9222；管理端 5173；后端 8080
// 用法：node scripts/e2e-publish.mjs [devCode] [phone]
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
  const projectName = `发布对象项目${String(Date.now()).slice(-5)}`;
  const taskName = `发布对象任务${String(Date.now()).slice(-5)}`;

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

  // 1. 登录（会话存在则复用）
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
  check("已登录并进入学习项目列表", (await cdp.evaluate(`location.pathname`)) === "/courses");

  // 2. 通过接口建一个草稿项目（避免 UI 建项目耗时）
  const created = await cdp.evaluate(`(async () => {
    const token = localStorage.getItem('na.access_token');
    const res = await fetch('/api/v1/courses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({
        title: ${JSON.stringify(projectName)},
        category: '安全培训',
        chapters: [{ title: '阶段1', description: '发布对象测试', items: [
          { title: '图文：发布对象素材', contentHtml: '<p>内容</p>', required: true, durationSec: 0 },
        ] }],
      }),
    });
    const json = await res.json();
    return JSON.stringify({ code: json.code, id: json.data && json.data.id });
  })()`);
  const createdState = JSON.parse(created);
  check("创建草稿项目", createdState.code === 0 && createdState.id > 0, created);

  await cdp.navigate(`${APP}/courses`);
  await cdp.evaluate(HELPERS);
  await sleep(1200);

  // 3. 点该项目的「发布」
  const clicked = await cdp.evaluate(`(() => {
    const rows = [...document.querySelectorAll('tbody tr')];
    const row = rows.find((r) => r.innerText.includes(${JSON.stringify(projectName)}));
    if (!row) return false;
    const button = [...row.querySelectorAll('button')].find((b) => b.innerText.includes('发布'));
    if (!button) return false;
    button.click();
    return true;
  })()`);
  check("点击发布", clicked === true);
  await sleep(1500);
  const modalText = await cdp.evaluate(`document.body.innerText`);
  check("发布弹窗含组织/个人选择", modalText.includes("发布对象 · 组织") && modalText.includes("发布对象 · 个人"), modalText.slice(-160).replace(/\n/g, " "));
  await cdp.shot("pc-13-publish-modal.png");

  // 4. 选择组织：华东网点
  const openedDept = await cdp.clickBox(`(() => {
    const nodes = [...document.querySelectorAll('.ant-modal .ant-select')];
    const target = nodes.find((n) => (n.innerText || '').includes('选择部门'));
    return target ? (target.querySelector('.ant-select-content') ?? target) : null;
  })()`);
  await sleep(900);
  const deptPicked = await cdp.clickBox(`(() => {
    const nodes = [...document.querySelectorAll('.ant-select-tree-title, .ant-select-tree-node-content-wrapper')];
    return nodes.find((n) => (n.textContent || '').trim() === '华东网点') ?? null;
  })()`);
  check("选择组织（华东网点）", openedDept === true && deptPicked === true);
  await sleep(600);
  const footerText = await cdp.evaluate(`document.querySelector('.ant-modal-footer')?.innerText ?? ''`);
  check("底部按钮显示对象数量", footerText.includes("发布给 1 个对象"), footerText.replace(/\n/g, " "));

  // 5. 填写任务名称并发布
  await cdp.evaluate(`(() => {
    const modal = document.querySelector('.ant-modal');
    const input = modal ? modal.querySelector('input[placeholder="默认取项目名称"]') : null;
    if (input) window.__setInput(input, ${JSON.stringify(taskName)});
  })()`);
  const published = await cdp.evaluate(`(() => {
    const footer = document.querySelector('.ant-modal-footer');
    if (!footer) return false;
    const primary = [...footer.querySelectorAll('button')].find((b) => b.className.includes('ant-btn-primary'));
    if (!primary) return false;
    primary.click();
    return true;
  })()`);
  check("点击发布按钮", published === true);
  // 发布成功后弹窗关闭，列表该行状态变为「已发布」
  let modalClosed = false;
  for (let i = 0; i < 16; i += 1) {
    await sleep(300);
    modalClosed = (await cdp.evaluate(`document.querySelectorAll('.ant-modal').length`)) === 0;
    if (modalClosed) break;
  }
  check("发布后弹窗关闭", modalClosed === true);
  await sleep(800);
  const rowState = await cdp.evaluate(`(() => {
    const rows = [...document.querySelectorAll('tbody tr')];
    const row = rows.find((r) => r.innerText.includes(${JSON.stringify(projectName)}));
    return row ? row.innerText : '';
  })()`);
  check("列表状态变为已发布", rowState.includes("已发布"), rowState.replace(/\n/g, " ").slice(0, 100));
  await cdp.shot("pc-14-publish-done.png");

  // 6. 任务列表出现该任务
  await cdp.navigate(`${APP}/tasks`);
  await sleep(1600);
  const tasksText = await cdp.evaluate(`document.body.innerText`);
  check("任务列表出现新任务", tasksText.includes(taskName), tasksText.slice(0, 160).replace(/\n/g, " "));
  await cdp.shot("pc-15-task-created.png");

  const realErrors = consoleErrors.filter(
    (item) => !item.includes("favicon") && !item.includes("Warning: [antd:"),
  );
  check("无控制台/网络错误", realErrors.length === 0, realErrors.slice(0, 3).join(" | "));

  console.log(`\n${failures.length === 0 ? "PUBLISH E2E PASSED" : `PUBLISH E2E FAILED: ${failures.join(", ")}`}`);
  process.exit(failures.length === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error("E2E 异常：", error.message);
  process.exit(1);
});
