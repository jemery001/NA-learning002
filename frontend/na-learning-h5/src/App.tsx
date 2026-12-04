import { RouterProvider } from "react-router/dom";
import { router } from "@/router";

/** H5 入口：antd-mobile 组件默认中文文案，无需额外 locale 注入 */
export default function App() {
  return <RouterProvider router={router} />;
}
