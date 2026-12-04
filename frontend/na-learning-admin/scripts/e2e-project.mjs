// 学习项目 E2E：新建项目 → 填名称/说明 → 添加素材 → 基于素材 AI 出题 → 保存草稿
// 依赖：Chrome 9222；管理端 5173；后端 8080；已 seed-demo（资源库有视频）
// 用法：node scripts/e2e-project.mjs [devCode] [phone]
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

  /** antd Select 必须真实鼠标事件才能展开 */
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
  const proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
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
  const projectName = `E2E 学习项目${String(Date.now()).slice(-5)}`;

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
  check("进入学习项目列表", (await cdp.evaluate(`location.pathname`)) === "/courses");
  const listText = await cdp.evaluate(`document.body.innerText`);
  check("列表页已改名为学习项目", listText.includes("学习项目") && !listText.includes("题库"), listText.slice(0, 80).replace(/\n/g, " "));

  // 2. 打开新建
  await cdp.evaluate(HELPERS);
  await cdp.evaluate(`window.__clickText('新建学习项目')`);
  await sleep(1800);
  const builderText = await cdp.evaluate(`document.body.innerText`);
  check("新建学习项目页渲染", builderText.includes("项目名称") && builderText.includes("闯关模式"), builderText.slice(0, 100).replace(/\n/g, " "));
  check("展示样式四种可选", builderText.includes("列表排列") && builderText.includes("案例教学法") && builderText.includes("宇宙探索") && builderText.includes("沙漠绿洲"));
  check("阶段与添加内容入口", builderText.includes("阶段1") && builderText.includes("添加内容"));

  // 3. 填项目名称与阶段说明
  await cdp.evaluate(`(() => {
    const nameInput = document.querySelector('input[placeholder="未命名的学习项目"]');
    if (nameInput) window.__setInput(nameInput, ${JSON.stringify(projectName)});
    const desc = document.querySelector('textarea[placeholder="请输入说明，最多输入 240 个字"]');
    if (desc) window.__setInput(desc, '第一阶段：账号与密码安全');
  })()`);
  check("填写项目名称", (await cdp.evaluate(`document.querySelector('input[placeholder="未命名的学习项目"]').value`)) === projectName);

  // 4. 选择阶段素材（资源库视频）
  const openedAsset = await cdp.clickBox(`(() => {
    const selects = [...document.querySelectorAll('.ant-select')];
    const target = selects.find((s) => (s.innerText || '').includes('选择资源库资源'));
    return target ? target.querySelector('.ant-select-content') : null;
  })()`);
  await sleep(900);
  const assetPicked = await cdp.clickBox(`(() => {
    const options = [...document.querySelectorAll('.ant-select-item-option')];
    return options.find((o) => (o.textContent || '').includes('洗地机')) ?? options[0];
  })()`);
  check("选择阶段素材", openedAsset === true && assetPicked === true);
  await sleep(800);
  const afterAsset = await cdp.evaluate(`document.body.innerText`);
  check("AI 出题按钮已可用（1 个素材）", afterAsset.includes("AI 生成题目（1 个素材）"), afterAsset.slice(0, 120).replace(/\n/g, " "));
  await cdp.shot("pc-10-project-builder.png");

  // 5. 基于素材 AI 出题
  await cdp.evaluate(`window.__clickText('AI 生成题目')`);
  await sleep(1500);
  const drawerOpened = await cdp.evaluate(`Boolean(document.querySelector('.ant-drawer'))`);
  check("打开 AI 出题抽屉", drawerOpened === true);
  await cdp.evaluate(`window.__clickText('生成题目', '.ant-drawer button')`);
  await sleep(4000);
  const generated = await cdp.evaluate(`document.querySelector('.ant-drawer')?.innerText ?? ''`);
  check("按素材生成 10/10/5", generated.includes("单选题（10）") && generated.includes("多选题（10）") && generated.includes("判断题（5）"), generated.slice(0, 100).replace(/\n/g, " "));
  await cdp.shot("pc-11-project-ai-questions.png");
  await cdp.evaluate(`document.querySelector('.ant-drawer-close')?.click()`);
  await sleep(800);

  // 6. 保存草稿并回到列表
  await cdp.evaluate(`window.__clickText('保存草稿')`);
  await sleep(2500);
  const backToList = await cdp.evaluate(`JSON.stringify({ path: location.pathname, text: document.body.innerText.slice(0, 400) })`);
  const listState = JSON.parse(backToList);
  check("保存后回到列表", listState.path === "/courses", listState.path);
  check("列表出现新项目", listState.text.includes(projectName), listState.text.slice(0, 140).replace(/\n/g, " "));
  await cdp.shot("pc-12-project-list.png");

  // antd 弃用提示属于 warning（且 Runtime.enable 会重放历史日志），不计入运行时错误
  const realErrors = consoleErrors.filter(
    (item) => !item.includes("favicon") && !item.includes("Warning: [antd:"),
  );
  check("无控制台/网络错误", realErrors.length === 0, realErrors.slice(0, 3).join(" | "));

  console.log(`\n${failures.length === 0 ? "PROJECT E2E PASSED" : `PROJECT E2E FAILED: ${failures.join(", ")}`}`);
  process.exit(failures.length === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error("E2E 异常：", error.message);
  process.exit(1);
});
