// H5 端真实浏览器 E2E：登录 → 任务列表 → 任务详情 → 考试 → 交卷 → 结果
// 依赖：Chrome 以 --remote-debugging-port=9222 启动；H5 dev server 在 5174
// 用法：node scripts/e2e-h5.mjs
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
  if (!page) throw new Error("没有可用的 page target（Chrome 是否带 --remote-debugging-port 启动？）");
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
      if (msg.method === "Network.loadingFailed") {
        consoleErrors.push(`loadingFailed: ${msg.params.errorText}`);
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
    const result = await this.send("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (result.exceptionDetails) {
      throw new Error(`evaluate failed: ${result.exceptionDetails.text} ${result.exceptionDetails.exception?.description ?? ""}`);
    }
    return result.result.value;
  }

  async navigate(url) {
    await this.send("Page.navigate", { url });
    await sleep(1200);
  }

  async shot(name) {
    fs.mkdirSync(SHOTS, { recursive: true });
    const { data } = await this.send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(SHOTS, name), Buffer.from(data, "base64"));
    console.log(`  shot -> shots/${name}`);
  }
}

/** 用原生 setter 写值，确保 React 受控组件能收到 input 事件 */
const SET_INPUT = `
window.__setInput = (el, value) => {
  const proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
};
window.__clickRe = (source, tag = 'button') => {
  const re = new RegExp(source);
  const nodes = [...document.querySelectorAll(tag)];
  const target = nodes.find((node) => re.test((node.textContent || '').trim()));
  if (!target) return false;
  target.click();
  return true;
};
window.__clickText = (text, tag = 'button') => {
  const nodes = [...document.querySelectorAll(tag)];
  const target = nodes.find((node) => (node.textContent || '').replace(/\\s/g, '').includes(text.replace(/\\s/g, '')));
  if (!target) return false;
  target.click();
  return true;
};
true;
`;

async function main() {
  const devCode = process.argv[2];
  if (!devCode) throw new Error("用法：node scripts/e2e-h5.mjs <devCode>");
  const phone = process.argv[3] ?? "13900000001";

  const cdp = await CDP.attach();
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Network.enable");
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 844,
    deviceScaleFactor: 2,
    mobile: true,
  });

  // 1. 登录页
  await cdp.navigate(`${APP}/login`);
  await cdp.evaluate(SET_INPUT);
  const loginPage = await cdp.evaluate(
    `JSON.stringify({ path: location.pathname, text: document.body.innerText.slice(0, 80) })`,
  );
  check("登录页渲染", JSON.parse(loginPage).text.includes("企业学习平台"), loginPage);
  await cdp.shot("h5-01-login.png");

  const filled = await cdp.evaluate(`(() => {
    const inputs = [...document.querySelectorAll('input')];
    if (inputs.length < 2) return 'input-not-found';
    window.__setInput(inputs[0], ${JSON.stringify(phone)});
    window.__setInput(inputs[1], ${JSON.stringify(devCode)});
    return 'ok';
  })()`);
  check("登录表单可输入", filled === "ok", filled);

  const clicked = await cdp.evaluate(`window.__clickText('登录')`);
  check("点击登录", clicked === true);
  await sleep(2500);

  // 2. 任务列表
  const listState = await cdp.evaluate(
    `JSON.stringify({ path: location.pathname, text: document.body.innerText.slice(0, 200) })`,
  );
  const list = JSON.parse(listState);
  check("登录后进入任务列表", list.path === "/" && list.text.includes("我的任务"), listState);
  check("任务卡片渲染", list.text.includes("H5 联调任务"), list.text.slice(0, 120));
  await cdp.shot("h5-02-tasks.png");

  // 3. 任务详情
  const opened = await cdp.evaluate(`(() => {
    const card = document.querySelector('.card');
    if (!card) return false;
    card.click();
    return true;
  })()`);
  check("点击任务卡片", opened === true);
  await sleep(2000);
  const detailState = await cdp.evaluate(
    `JSON.stringify({ path: location.pathname, text: document.body.innerText.slice(0, 260) })`,
  );
  const detail = JSON.parse(detailState);
  check("进入任务详情", /^\/tasks\/\d+$/.test(detail.path), detail.path);
  check("大纲内容渲染", detail.text.includes("学习内容") && detail.text.includes("账号安全"), detail.text.slice(0, 160));
  check("考试入口渲染", detail.text.includes("线上考试"), detail.text.slice(0, 200));
  await cdp.shot("h5-03-detail.png");

  // 3.1 学完两个图文内容项（进度 100%）
  for (let i = 0; i < 2; i += 1) {
    await cdp.evaluate(`document.querySelectorAll('[data-testid^="item-"]')[${i}]?.click()`);
    await sleep(800);
    await cdp.evaluate(`document.querySelector('[data-testid="mark-read"]')?.click()`);
    await sleep(1200);
  }
  const afterStudy = await cdp.evaluate(`document.body.innerText`);
  check("学习进度到 100%", afterStudy.includes("进度 100%"), afterStudy.slice(0, 120));
  await cdp.shot("h5-03b-studied.png");

  // 4. 开始考试（处理 antd-mobile Dialog 确认）
  const clickedStart = await cdp.evaluate(`window.__clickRe('开始考试|再次考试')`);
  check("点击开始考试", clickedStart === true);
  let dialogSeen = false;
  for (let i = 0; i < 10; i += 1) {
    await sleep(300);
    dialogSeen = await cdp.evaluate(`document.querySelectorAll('.adm-dialog').length > 0`);
    if (dialogSeen) break;
  }
  check("开始考试确认弹窗", dialogSeen === true);
  const dialogText = await cdp.evaluate(
    `JSON.stringify([...document.querySelectorAll('.adm-dialog button')].map((b) => b.textContent.trim()))`,
  );
  const confirmedStart = await cdp.evaluate(`(() => {
    const buttons = [...document.querySelectorAll('.adm-dialog button')];
    const target = buttons.find((b) => /开始考试|确认|确定/.test(b.textContent || ''));
    if (!target) return false;
    target.click();
    return true;
  })()`);
  check("确认开始考试", confirmedStart === true, dialogText);
  await sleep(2500);

  const examState = await cdp.evaluate(
    `JSON.stringify({ path: location.pathname, text: document.body.innerText.slice(0, 220) })`,
  );
  const exam = JSON.parse(examState);
  check("进入考试页", /^\/exam\/\d+$/.test(exam.path), exam.path);
  check("题目与答题卡渲染", exam.text.includes("答题卡") && exam.text.includes("交卷"), exam.text.slice(0, 160));
  await cdp.shot("h5-04-exam.png");

  // 5. 作答：第 1 题单选选 A，翻页后第 2 题多选选 A+B
  const singleOptions = await cdp.evaluate(`(() => {
    const options = [...document.querySelectorAll('.option')];
    if (!options.length) return 0;
    options[0].click();
    return options.length;
  })()`);
  check("单选题可作答", singleOptions >= 2, `options=${singleOptions}`);

  await cdp.evaluate(`window.__clickText('下一题')`);
  await sleep(600);
  // 分两次点击并重新查询节点，模拟真实用户操作（也避免 React 重渲染后节点失效）
  const multiCount = await cdp.evaluate(`document.querySelectorAll('.option').length`);
  await cdp.evaluate(`document.querySelectorAll('.option')[0]?.click()`);
  await sleep(300);
  await cdp.evaluate(`document.querySelectorAll('.option')[1]?.click()`);
  await sleep(300);
  const activeCount = await cdp.evaluate(`document.querySelectorAll('.option--active').length`);
  check("多选题可多选", multiCount >= 3 && activeCount === 2, `options=${multiCount} active=${activeCount}`);
  await cdp.shot("h5-04b-answered.png");

  // 6. 交卷
  await cdp.evaluate(`window.__clickText('交卷')`);
  await sleep(600);
  const confirmed = await cdp.evaluate(
    `window.__clickText('交卷', '.adm-dialog-button') || window.__clickText('确认', '.adm-dialog-button')`,
  );
  check("交卷确认弹窗", confirmed === true);

  // 7. 轮询结果
  let resultText = "";
  for (let i = 0; i < 30; i += 1) {
    await sleep(1000);
    const text = await cdp.evaluate(`document.body.innerText`);
    if (text.includes("考试结果") || text.includes("已通过") || text.includes("未通过")) {
      resultText = text;
      break;
    }
  }
  check("判分结果展示", /已通过|未通过|待人工阅卷/.test(resultText), resultText.slice(0, 160));
  check("得分与题量自洽", resultText.includes("100") || resultText.includes("待人工阅卷"), resultText.slice(0, 120));
  await cdp.shot("h5-05-result.png");

  // 8. 记录页
  await cdp.navigate(`${APP}/records`);
  await sleep(1500);
  const recordsText = await cdp.evaluate(`document.body.innerText`);
  check("学习记录包含已完成任务", recordsText.includes("学习记录") && recordsText.includes("H5 联调任务"), recordsText.slice(0, 160));
  await cdp.shot("h5-06-records.png");

  const realErrors = consoleErrors.filter((item) => !item.includes("favicon"));
  check("无控制台/网络错误", realErrors.length === 0, realErrors.slice(0, 3).join(" | "));

  console.log(`\n${failures.length === 0 ? "E2E PASSED" : `E2E FAILED: ${failures.join(", ")}`}`);
  process.exit(failures.length === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error("E2E 异常：", error.message);
  process.exit(1);
});
