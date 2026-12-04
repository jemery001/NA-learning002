import { TabBar } from "antd-mobile";
import { Outlet, useLocation, useNavigate } from "react-router";

const TABS = [
  { key: "/", title: "首页" },
  { key: "/records", title: "学习记录" },
  { key: "/profile", title: "我的" },
];

/** 底部导航：任务 / 记录 / 我的 */
export default function TabLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const activeKey =
    TABS.find((tab) => tab.key !== "/" && location.pathname.startsWith(tab.key))?.key ?? "/";

  return (
    <div style={{ minHeight: "100vh", paddingBottom: "calc(50px + env(safe-area-inset-bottom))" }}>
      <Outlet />
      <div
        style={{
          position: "fixed",
          left: 0,
          right: 0,
          bottom: 0,
          background: "#fff",
          borderTop: "1px solid #ebedf0",
          paddingBottom: "env(safe-area-inset-bottom)",
        }}
      >
        <TabBar activeKey={activeKey} onChange={(key) => navigate(key)}>
          {TABS.map((tab) => (
            <TabBar.Item key={tab.key} title={tab.title} />
          ))}
        </TabBar>
      </div>
    </div>
  );
}
