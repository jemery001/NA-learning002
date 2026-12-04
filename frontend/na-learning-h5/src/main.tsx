import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { unstableSetRender } from "antd-mobile";
import App from "@/App";
import "@/styles/global.css";

/**
 * antd-mobile v5 默认只支持 React 16~18：Dialog/Toast 等命令式组件内部走 ReactDOM.render。
 * React 19 必须注册自定义 render（官方 v5-for-19 方案），否则弹窗/提示不生效。
 */
unstableSetRender((node, container) => {
  const host = container as HTMLElement & { _reactRoot?: ReturnType<typeof createRoot> };
  host._reactRoot ??= createRoot(host);
  const root = host._reactRoot;
  root.render(node);
  return async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
    root.unmount();
  };
});

const container = document.getElementById("root");
if (!container) {
  throw new Error("缺少 #root 容器");
}

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
