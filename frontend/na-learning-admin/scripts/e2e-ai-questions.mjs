// PC 管理端 AI 出题 E2E：素材选择 → 生成 10/10/5 → 删除一道 → AI 补一题
// 依赖：Chrome 9222；管理端 5173；后端 8080；已执行 backend/scripts/seed-demo.py
// 用法：node scripts/e2e-ai-questions.mjs <devCode> [phone]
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
    await sleep(1500);
  }

  async shot(name) {
    fs.mkdirSync(SHOTS, { recursive: true });
    const { data } = await this.send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(SHOTS, name), Buffer.from(data, "base64"));
    console.log(`  shot -> shots/${name}`);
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
  const devCode = process.argv[2];
  const phone = process.argv[3] ?? "13800000001";
  if (!devCode) throw new Error("用法：node scripts/e2e-ai-questions.mjs <devCode> [phone]");

  const cdp = await CDP.attach();
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Network.enable");
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });

  // 1. 登录（同 profile 已有会话时直接复用，省一次验证码）
  await cdp.navigate(`${APP}/questions`);
  const already = await cdp.evaluate(`location.pathname !== '/login'`);
  if (!already) {
    await cdp.evaluate(HELPERS);
    await cdp.evaluate(`(() => {
      const inputs = [...document.querySelectorAll('input')];
      window.__setInput(inputs[0], ${JSON.stringify(phone)});
      window.__setInput(inputs[1], ${JSON.stringify(devCode || "")});
    })()`);
    await cdp.evaluate(`window.__clickText('登录')`);
    await sleep(2800);
    await cdp.navigate(`${APP}/questions`);
  }
  check("管理员已登录并进入题库", (await cdp.evaluate(`location.pathname`)) === "/questions");

  // 2. 进入题库并打开 AI 出题
  await cdp.navigate(`${APP}/questions`);
  await cdp.evaluate(HELPERS);
  const opened = await cdp.evaluate(`window.__clickText('AI 生成')`);
  check("打开 AI 出题抽屉", opened === true);
  await sleep(1200);
  const drawerText = await cdp.evaluate(`document.querySelector('.ant-drawer')?.innerText ?? ''`);
  check("抽屉含素材/题量/组织配置", drawerText.includes("素材课程") && drawerText.includes("面向学员组织"), drawerText.slice(0, 80).replace(/\n/g, " "));

  // 3. 选择素材课程（antd Select 响应 mousedown，必须用真实鼠标事件）
  const clickBox = async (boxExpression) => {
    const box = await cdp.evaluate(`(() => {
      const el = ${boxExpression};
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      return JSON.stringify({ x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 });
    })()`);
    if (!box) return false;
    const { x, y } = JSON.parse(box);
    await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
    await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
    return true;
  };

  await clickBox(`document.querySelector('.ant-drawer .ant-select-content')`);
  await sleep(900);
  const optionDebug = await cdp.evaluate(`JSON.stringify({
    options: [...document.querySelectorAll('.ant-select-item-option')].map((o) => o.textContent).slice(0, 5),
    dropdowns: document.querySelectorAll('.ant-select-dropdown').length,
  })`);
  const coursePicked = await clickBox(`(() => {
    const options = [...document.querySelectorAll('.ant-select-item-option')];
    return options.find((o) => o.textContent.includes('信息安全入门（演示）')) ?? options[0];
  })()`);
  check("选择素材课程", coursePicked === true, optionDebug);
  await sleep(700);

  // 4. 生成题目
  const generateClicked = await cdp.evaluate(`window.__clickText('生成题目', '.ant-drawer button')`);
  check("点击生成题目", generateClicked === true);
  await sleep(4000);
  const afterGenerate = await cdp.evaluate(`document.querySelector('.ant-drawer')?.innerText ?? ''`);
  check("生成 10 道单选题", afterGenerate.includes("单选题（10）"), afterGenerate.slice(0, 100).replace(/\n/g, " "));
  check("生成 10 道多选题", afterGenerate.includes("多选题（10）"));
  check("生成 5 道判断题", afterGenerate.includes("判断题（5）"));
  await cdp.shot("pc-07-ai-generated.png");

  // 5. 删除第一道题
  const deleteClicked = await cdp.evaluate(`(() => {
    const buttons = [...document.querySelectorAll('.ant-drawer button')];
    const target = buttons.find((b) => b.innerText.trim() === '删除');
    if (!target) return false;
    target.click();
    return true;
  })()`);
  check("点击删除题目", deleteClicked === true);
  await sleep(600);
  const confirmDebug = await cdp.evaluate(`JSON.stringify({
    modals: document.querySelectorAll('.ant-modal').length,
    buttons: [...document.querySelectorAll('.ant-modal button')].map((b) => b.innerText).slice(0, 6),
  })`);
  const confirmed = await cdp.evaluate(`(() => {
    const modals = [...document.querySelectorAll('.ant-modal')];
    const modal = modals[modals.length - 1];
    const scope = modal ?? document.body;
    const buttons = [...scope.querySelectorAll('button')];
    const ok = buttons.find((b) => /确定|OK|确认/.test(b.innerText.replace(/\\s/g, '')));
    if (!ok) return false;
    ok.click();
    return true;
  })()`);
  check("确认删除", confirmed === true, confirmDebug);
  await sleep(1500);
  const afterDelete = await cdp.evaluate(`document.querySelector('.ant-drawer')?.innerText ?? ''`);
  check("删除后出现 AI 补题入口", afterDelete.includes("AI 补一道单选题"), afterDelete.slice(0, 120).replace(/\n/g, " "));

  // 6. AI 补一题
  const refillClicked = await cdp.evaluate(`window.__clickText('AI 补一道单选题', '.ant-drawer button')`);
  check("点击 AI 补题", refillClicked === true);
  await sleep(2500);
  const afterRefill = await cdp.evaluate(`document.querySelector('.ant-drawer')?.innerText ?? ''`);
  check("补题后单选恢复 10 道", afterRefill.includes("单选题（10）"), afterRefill.slice(0, 100).replace(/\n/g, " "));
  check("补题提示消失", !afterRefill.includes("AI 补一道单选题"));
  await cdp.shot("pc-08-ai-refilled.png");

  // 7. 关闭抽屉后题库列表可见生成的题
  await cdp.evaluate(`document.querySelector('.ant-drawer-close')?.click()`);
  await sleep(1500);
  const listText = await cdp.evaluate(`document.body.innerText`);
  check("题库列表包含生成的题", listText.includes("关于《信息安全入门（演示）》") || listText.includes("以下哪些内容属于《"), listText.slice(0, 120).replace(/\n/g, " "));
  await cdp.shot("pc-09-question-list.png");

  const realErrors = consoleErrors.filter((item) => !item.includes("favicon"));
  check("无控制台/网络错误", realErrors.length === 0, realErrors.slice(0, 3).join(" | "));

  console.log(`\n${failures.length === 0 ? "AI E2E PASSED" : `AI E2E FAILED: ${failures.join(", ")}`}`);
  process.exit(failures.length === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error("E2E 异常：", error.message);
  process.exit(1);
});
