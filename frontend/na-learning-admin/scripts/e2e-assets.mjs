// PC 管理端资源库 E2E：真实文件上传（视频/PDF/PPT）→ 列表校验 → 视频播放 → PDF 预览 → PPT 下载
// 依赖：Chrome --remote-debugging-port=9222；管理端 dev server 在 5173；后端在 8080
// 用法：node scripts/e2e-assets.mjs <devCode> [adminPhone]
import fs from "node:fs";
import path from "node:path";

const BASE = "http://127.0.0.1:9222";
const APP = "http://localhost:5173";
const API = "http://localhost:8080/api/v1";
const SHOTS = path.resolve("shots");
const FILES_DIR = path.resolve("../../测试资源文件");
const VIDEO = path.join(FILES_DIR, "VID20260916211541.mp4");
const PDF = path.join(FILES_DIR, "机器人版本灰度流程.pdf");
const PPT = path.join(FILES_DIR, "信息化建设规划-2024.01.pptx");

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
  if (!page) throw new Error("没有 page target（Chrome 是否带 --remote-debugging-port 启动？）");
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

  /** 把本地文件塞进页面里当前可见的 file input（antd Upload） */
  async setFile(filePath) {
    const doc = await this.send("DOM.getDocument", { depth: -1 });
    const node = await this.send("DOM.querySelector", {
      nodeId: doc.root.nodeId,
      selector: 'input[type="file"]',
    });
    if (!node.nodeId) throw new Error("未找到 file input");
    await this.send("DOM.setFileInputFiles", { nodeId: node.nodeId, files: [filePath] });
  }
}

const HELPERS = `
window.__clickText = (text, selector = 'button') => {
  const nodes = [...document.querySelectorAll(selector)];
  const target = nodes.find((n) => (n.textContent || '').replace(/\\s/g, '').includes(text.replace(/\\s/g, '')));
  if (!target) return false;
  target.click();
  return true;
};
window.__setInput = (el, value) => {
  const proto = window.HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
};
true;
`;

async function uploadOne(cdp, filePath, expectedTitle) {
  await cdp.evaluate(`window.__clickText('上传资源')`);
  await sleep(800);
  await cdp.setFile(filePath);
  await sleep(2000);

  const formState = await cdp.evaluate(`(() => {
    const modal = document.querySelector('.ant-modal');
    if (!modal) return null;
    const inputs = [...modal.querySelectorAll('input')];
    return JSON.stringify({ title: inputs.map((i) => i.value).find((v) => v && v.length > 1) || '' });
  })()`);
  check(`上传弹窗已填入文件名（${expectedTitle}）`, Boolean(formState) && formState.includes(expectedTitle.slice(0, 6)), String(formState).slice(0, 120));

  const clicked = await cdp.evaluate(
    `(() => {
      const footer = document.querySelector('.ant-modal-footer');
      if (!footer) return false;
      const buttons = [...footer.querySelectorAll('button')];
      const primary = buttons.find((b) => b.className.includes('ant-btn-primary'));
      if (!primary) return false;
      primary.click();
      return true;
    })()`,
  );
  check(`点击上传（${expectedTitle}）`, clicked === true);

  for (let i = 0; i < 40; i += 1) {
    await sleep(500);
    const open = await cdp.evaluate(`document.querySelectorAll('.ant-modal').length > 0`);
    if (!open) return true;
  }
  return false;
}

async function fetchStatus(url) {
  const res = await fetch(url);
  return { status: res.status, type: res.headers.get("content-type"), length: res.headers.get("content-length") };
}

async function main() {
  const devCode = process.argv[2];
  const phone = process.argv[3] ?? "13800000001";
  if (!devCode) throw new Error("用法：node scripts/e2e-assets.mjs <devCode> [phone]");

  for (const file of [VIDEO, PDF, PPT]) {
    if (!fs.existsSync(file)) throw new Error(`测试文件不存在：${file}`);
  }

  const cdp = await CDP.attach();
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Network.enable");
  await cdp.send("DOM.enable");
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });

  // 1. 登录
  await cdp.navigate(`${APP}/login`);
  await cdp.evaluate(HELPERS);
  await cdp.evaluate(`(() => {
    const inputs = [...document.querySelectorAll('input')];
    window.__setInput(inputs[0], ${JSON.stringify(phone)});
    window.__setInput(inputs[1], ${JSON.stringify(devCode)});
  })()`);
  await cdp.evaluate(`window.__clickText('登录')`);
  await sleep(2500);
  const home = await cdp.evaluate(`JSON.stringify({ path: location.pathname, text: document.body.innerText.slice(0, 80) })`);
  check("管理员登录成功", JSON.parse(home).path === "/", home);

  // 2. 进入资源库
  await cdp.navigate(`${APP}/assets`);
  await sleep(1500);
  await cdp.evaluate(HELPERS);
  const assetsPage = await cdp.evaluate(`document.body.innerText.slice(0, 120)`);
  check("资源库页面渲染", assetsPage.includes("资源库"), assetsPage.replace(/\n/g, " "));
  await cdp.shot("pc-01-assets.png");

  // 3. 上传三个真实文件
  const uploaded = [];
  uploaded.push(await uploadOne(cdp, VIDEO, "VID20260916211541"));
  uploaded.push(await uploadOne(cdp, PDF, "机器人版本灰度流程"));
  uploaded.push(await uploadOne(cdp, PPT, "信息化建设规划"));
  check("三个文件上传完成", uploaded.every(Boolean), JSON.stringify(uploaded));

  await sleep(1500);
  const listText = await cdp.evaluate(`document.body.innerText`);
  check("列表出现视频资源", listText.includes("VID20260916211541"), "");
  check("列表出现 PDF 资源", listText.includes("机器人版本灰度流程"), "");
  check("列表出现 PPT 资源", listText.includes("信息化建设规划"), "");
  await cdp.shot("pc-02-assets-uploaded.png");

  // 4. 视频播放
  const playClicked = await cdp.evaluate(`(() => {
    const rows = [...document.querySelectorAll('tbody tr')];
    const row = rows.find((r) => r.innerText.includes('VID20260916211541'));
    if (!row) return false;
    const button = [...row.querySelectorAll('button')].find((b) => b.innerText.includes('播放'));
    if (!button) return false;
    button.click();
    return true;
  })()`);
  check("点击视频播放", playClicked === true);
  await sleep(3000);
  const videoState = await cdp.evaluate(`(async () => {
    const video = document.querySelector('.ant-modal video');
    if (!video) return JSON.stringify({ found: false });
    video.muted = true;
    try { await video.play(); } catch (e) { /* autoplay 可能被拦，忽略 */ }
    await new Promise((r) => setTimeout(r, 2000));
    return JSON.stringify({
      found: true,
      src: video.currentSrc.slice(0, 60),
      readyState: video.readyState,
      duration: Math.round(video.duration),
      currentTime: Number(video.currentTime.toFixed(1)),
      paused: video.paused,
      error: video.error ? video.error.code : null,
    });
  })()`);
  const video = JSON.parse(videoState);
  check("视频元素加载成功", video.found === true, videoState);
  check("视频元数据就绪（readyState≥2）", video.readyState >= 2, `readyState=${video.readyState}`);
  check("视频时长识别正确", video.duration > 0, `duration=${video.duration}s`);
  check("视频可播放且时间推进", video.currentTime > 0.3 || video.paused === false, `currentTime=${video.currentTime} paused=${video.paused}`);
  await cdp.shot("pc-03-video-playing.png");

  const videoSrc = await cdp.evaluate(`document.querySelector('.ant-modal video')?.currentSrc || ''`);
  await cdp.evaluate(`document.querySelector('.ant-modal .ant-modal-close')?.click()`);
  await sleep(500);

  // 5. PDF 预览
  const pdfClicked = await cdp.evaluate(`(() => {
    const rows = [...document.querySelectorAll('tbody tr')];
    const row = rows.find((r) => r.innerText.includes('机器人版本灰度流程'));
    if (!row) return false;
    const button = [...row.querySelectorAll('button')].find((b) => b.innerText.includes('打开'));
    if (!button) return false;
    button.click();
    return true;
  })()`);
  check("点击 PDF 打开", pdfClicked === true);
  await sleep(2500);
  const iframeState = await cdp.evaluate(`(() => {
    const frame = document.querySelector('.ant-modal iframe');
    return JSON.stringify({ found: Boolean(frame), src: frame ? frame.getAttribute('src').slice(0, 70) : '' });
  })()`);
  const frame = JSON.parse(iframeState);
  check("PDF 内嵌 iframe 渲染", frame.found === true, iframeState);
  await cdp.shot("pc-04-pdf-preview.png");
  const pdfSrc = await cdp.evaluate(`document.querySelector('.ant-modal iframe')?.getAttribute('src') || ''`);
  await cdp.evaluate(`document.querySelector('.ant-modal .ant-modal-close')?.click()`);
  await sleep(500);

  // 6. PPT 下载入口
  const pptClicked = await cdp.evaluate(`(() => {
    const rows = [...document.querySelectorAll('tbody tr')];
    const row = rows.find((r) => r.innerText.includes('信息化建设规划'));
    if (!row) return false;
    const button = [...row.querySelectorAll('button')].find((b) => b.innerText.includes('打开'));
    if (!button) return false;
    button.click();
    return true;
  })()`);
  check("点击 PPT 打开", pptClicked === true);
  await sleep(2000);
  const pptText = await cdp.evaluate(`document.body.innerText`);
  check("PPT 提示下载打开", pptText.includes("下载 / 打开文件"), "");
  await cdp.shot("pc-05-ppt-download.png");
  const pptHref = await cdp.evaluate(`document.querySelector('.ant-modal a[target="_blank"]')?.href || ''`);
  await cdp.evaluate(`document.querySelector('.ant-modal .ant-modal-close')?.click()`);

  // 7. 文件服务校验（签名地址真实可取）
  const videoFile = await fetchStatus(videoSrc);
  check("视频签名地址可访问", videoFile.status === 200 || videoFile.status === 206, `HTTP ${videoFile.status} ${videoFile.type}`);
  const pdfFile = await fetchStatus(pdfSrc);
  check("PDF 签名地址可访问", pdfFile.status === 200, `HTTP ${pdfFile.status} ${pdfFile.type}`);
  const pptFile = await fetchStatus(pptHref);
  check("PPT 签名地址可访问", pptFile.status === 200, `HTTP ${pptFile.status} ${pptFile.type}`);

  const tampered = videoSrc.replace(/signature=[0-9a-f]+/, "signature=deadbeef");
  const tamperedRes = await fetchStatus(tampered);
  check("篡改签名被拒绝（403）", tamperedRes.status === 403, `HTTP ${tamperedRes.status}`);

  // 8. 引用保护：把视频挂到课程后删除应被拒绝（ASSET_IN_USE）
  const token = await cdp.evaluate(`localStorage.getItem('na.access_token')`);
  const apiCall = async (method, path, body) => {
    const res = await fetch(`${API}${path}`, {
      method,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: body ? JSON.stringify(body) : undefined,
    });
    return res.json();
  };
  const assetPage = await apiCall("GET", "/assets?pageNum=1&pageSize=20&keyword=VID20260916211541");
  const videoAsset = assetPage.data.list[0];
  const course = await apiCall("POST", "/courses", {
    title: `E2E 引用保护课程${Date.now() % 100000}`,
    chapters: [{ title: "第一章", items: [{ title: "视频项", assetId: videoAsset.id, durationSec: 10, required: true }] }],
  });
  check("课程创建成功（含视频引用）", course.code === 0, JSON.stringify(course).slice(0, 120));
  const deleteRes = await apiCall("DELETE", `/assets/${videoAsset.id}`);
  check(
    "被引用资源禁止删除（ASSET_IN_USE）",
    deleteRes.code !== 0 && deleteRes.errorKey === "ASSET_IN_USE",
    JSON.stringify(deleteRes).slice(0, 140),
  );

  const realErrors = consoleErrors.filter((e) => !e.includes("favicon") && !e.includes("HTTP 404 http://localhost:8080/files"));
  check("无控制台/网络错误", realErrors.length === 0, realErrors.slice(0, 3).join(" | "));

  console.log(`\n${failures.length === 0 ? "ASSET E2E PASSED" : `ASSET E2E FAILED: ${failures.join(", ")}`}`);
  process.exit(failures.length === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error("E2E 异常：", error.message);
  process.exit(1);
});
