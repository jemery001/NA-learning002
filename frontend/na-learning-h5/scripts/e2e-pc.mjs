// 学员端 PC 布局 E2E：登录 → 门户首页（课程/我的任务/学习概览）→ 课程大纲抽屉 → 任务详情
// 同时校验 390 宽移动端仍走底部 TabBar。
// 依赖：Chrome --remote-debugging-port=9222；H5 dev 5174；后端 8080
// 用法：node scripts/e2e-pc.mjs <devCode> [phone]
import fs from "node:fs";
import path from "node:path";

const BASE = "http://127.0.0.1:9222";
const APP = "http://localhost:5174";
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

  async viewport(width, height) {
    await this.send("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: width < 768,
    });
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
  const phone = process.argv[3] ?? "13900000001";
  if (!devCode) throw new Error("用法：node scripts/e2e-pc.mjs <devCode> [phone]");

  const cdp = await CDP.attach();
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Network.enable");

  // 1. PC 登录
  await cdp.viewport(1440, 900);
  await cdp.navigate(`${APP}/login`);
  await sleep(600);
  const loginState = await cdp.evaluate(`JSON.stringify({
    brand: Boolean(document.querySelector('.login-brand')),
    brandVisible: (() => { const el = document.querySelector('.login-brand'); return el ? getComputedStyle(el).display !== 'none' : false; })(),
    text: document.body.innerText.slice(0, 60),
  })`);
  const loginInfo = JSON.parse(loginState);
  check("PC 登录页为双栏（左品牌）", loginInfo.brand === true && loginInfo.brandVisible === true, loginState);
  await cdp.shot("h5-pc-00-login.png");
  await cdp.evaluate(HELPERS);
  await cdp.evaluate(`(() => {
    const inputs = [...document.querySelectorAll('input')];
    window.__setInput(inputs[0], ${JSON.stringify(phone)});
    window.__setInput(inputs[1], ${JSON.stringify(devCode)});
  })()`);
  await cdp.evaluate(`window.__clickText('登录')`);
  await sleep(2800);

  // 2. PC 首页
  const home = await cdp.evaluate(`JSON.stringify({
    path: location.pathname,
    hasNav: Boolean(document.querySelector('.pc-nav')),
    hasTabs: Boolean(document.querySelector('.adm-tab-bar')),
    text: document.body.innerText.slice(0, 400),
  })`);
  const homeState = JSON.parse(home);
  check("登录后进入 PC 首页", homeState.path === "/", homeState.path);
  check("PC 顶部导航渲染", homeState.hasNav === true);
  check("PC 不显示底部 TabBar", homeState.hasTabs === false);
  check("公告区渲染", homeState.text.includes("公告"), homeState.text.slice(0, 80).replace(/\n/g, " "));
  check("课程区渲染", homeState.text.includes("课程") && homeState.text.includes("信息安全入门（演示）"));
  check("我的任务区渲染", homeState.text.includes("我的任务") && homeState.text.includes("2026 信息安全培训（演示）"));
  check("学习概览/动态/待办渲染", homeState.text.includes("学习概览") && homeState.text.includes("学习动态") && homeState.text.includes("待办提醒"));
  const cardCount = await cdp.evaluate(`document.querySelectorAll('.pc-course-card').length`);
  check("课程卡片数量 ≥1", cardCount >= 1, `cards=${cardCount}`);
  await cdp.shot("h5-pc-01-home.png");

  // 3. 课程大纲抽屉
  await cdp.evaluate(`document.querySelector('.pc-course-card')?.click()`);
  await sleep(1500);
  const drawer = await cdp.evaluate(`document.body.innerText`);
  check("课程大纲抽屉打开", drawer.includes("上门服务安全规范") && drawer.includes("密码管理规范"), drawer.slice(-160).replace(/\n/g, " "));
  await cdp.shot("h5-pc-02-course-drawer.png");
  await cdp.evaluate(`document.querySelector('.adm-popup-close-icon')?.click()`);
  await sleep(600);

  // 4. 任务详情
  await cdp.evaluate(`document.querySelector('.pc-task-row')?.click()`);
  await sleep(2000);
  const detail = await cdp.evaluate(`JSON.stringify({ path: location.pathname, text: document.body.innerText.slice(0, 260) })`);
  const detailState = JSON.parse(detail);
  check("进入任务详情", /^\/tasks\/\d+$/.test(detailState.path), detailState.path);
  check("任务详情渲染大纲", detailState.text.includes("学习内容"), detailState.text.slice(0, 120).replace(/\n/g, " "));
  await cdp.shot("h5-pc-03-task-detail.png");

  // 5. 移动端仍走 TabBar
  await cdp.viewport(390, 844);
  await cdp.navigate(`${APP}/`);
  await cdp.evaluate(HELPERS);
  const mobile = await cdp.evaluate(`JSON.stringify({
    hasNav: Boolean(document.querySelector('.pc-nav')),
    hasTabs: Boolean(document.querySelector('.adm-tab-bar')),
    text: document.body.innerText.slice(0, 120),
  })`);
  const mobileState = JSON.parse(mobile);
  check("移动端无 PC 导航", mobileState.hasNav === false);
  check("移动端显示底部 TabBar", mobileState.hasTabs === true);
  check("移动端首页仍是任务列表", mobileState.text.includes("我的任务"), mobileState.text.slice(0, 80).replace(/\n/g, " "));
  await cdp.shot("h5-pc-04-mobile.png");

  const realErrors = consoleErrors.filter((item) => !item.includes("favicon"));
  check("无控制台/网络错误", realErrors.length === 0, realErrors.slice(0, 3).join(" | "));

  console.log(`\n${failures.length === 0 ? "PC E2E PASSED" : `PC E2E FAILED: ${failures.join(", ")}`}`);
  process.exit(failures.length === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error("E2E 异常：", error.message);
  process.exit(1);
});
