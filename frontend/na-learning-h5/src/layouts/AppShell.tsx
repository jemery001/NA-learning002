import { NavLink, Outlet } from "react-router";
import TabLayout from "@/layouts/TabLayout";
import { useIsDesktop } from "@/hooks/useIsDesktop";
import { useAuth } from "@/stores/useAuth";

const LINKS = [
  { to: "/", label: "首页", end: true },
  { to: "/tasks", label: "学习任务", end: false },
  { to: "/records", label: "学习记录", end: false },
  { to: "/profile", label: "我的", end: false },
];

/**
 * 应用外壳：
 * - PC（≥1024px）：顶部导航 + 1200 宽内容区（参考设计稿）
 * - 移动端：沿用底部 TabBar
 */
export default function AppShell() {
  const isDesktop = useIsDesktop();
  const { user } = useAuth();

  if (!isDesktop) {
    return <TabLayout />;
  }

  return (
    <div className="pc-shell">
      <header className="pc-nav">
        <div className="pc-nav__inner">
          <NavLink to="/" className="pc-brand">
            <span className="pc-brand__mark">N</span>
            企业学习平台
          </NavLink>
          <nav className="pc-nav__links">
            {LINKS.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.end}
                className={({ isActive }) =>
                  `pc-nav__link${isActive ? " pc-nav__link--active" : ""}`
                }
              >
                {link.label}
              </NavLink>
            ))}
          </nav>
          <div className="pc-nav__right">
            <span className="pc-nav__user">{user?.name ?? ""}</span>
            <NavLink to="/profile" className="pc-nav__avatar">
              {(user?.name ?? "学").slice(0, 1)}
            </NavLink>
          </div>
        </div>
      </header>
      <main className="pc-main">
        <Outlet />
      </main>
    </div>
  );
}
