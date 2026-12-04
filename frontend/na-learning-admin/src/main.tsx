import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import type { Root } from "react-dom/client";
import App from "@/App";
import "@/styles/global.css";

/**
 * qiankun 生命周期（围栏 5.1/5.2）：
 * 每次 mount 创建一个 root，真正 unmount 时卸载并释放，禁止只隐藏 DOM。
 * 独立开发模式（DEVELOP_MODE=STANDALONE）下自动挂载。
 */

let root: Root | null = null;

function getContainer(): HTMLElement {
  const id = "na-learning-admin-root";
  let container = document.getElementById(id);
  if (!container) {
    container = document.createElement("div");
    container.id = id;
    document.body.appendChild(container);
  }
  return container;
}

export async function bootstrap(): Promise<void> {
  // 预留：埋点 SDK、SourceMap 版本号上报
}

export async function mount(props?: { container?: HTMLElement }): Promise<void> {
  const container = props?.container ?? getContainer();
  root = createRoot(container);
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

export async function unmount(): Promise<void> {
  root?.unmount();
  root = null;
}

export async function update(): Promise<void> {
  // 基座下发的新 props（如主题、语言）在此消费
}

declare global {
  interface Window {
    __POWERED_BY_QIANKUN__?: boolean;
  }
}

if (!window.__POWERED_BY_QIANKUN__) {
  void bootstrap().then(() => mount());
}
