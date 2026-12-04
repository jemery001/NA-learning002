import type { ReactNode } from "react";
import { Button, Layout, Menu, Space, Tag, Typography } from "antd";
import {
  BarChartOutlined,
  BellOutlined,
  DatabaseOutlined,
  FileTextOutlined,
  HomeOutlined,
  LogoutOutlined,
  ReadOutlined,
  ScheduleOutlined,
  SettingOutlined,
  TeamOutlined,
} from "@ant-design/icons";
import { Outlet, useLocation, useNavigate } from "react-router";
import { authStore } from "@/stores/auth";
import { useAuth } from "@/stores/useAuth";

const { Header, Sider, Content } = Layout;

interface MenuEntry {
  key: string;
  label: string;
  icon: ReactNode;
  perm?: string;
}

const MENU: MenuEntry[] = [
  { key: "/", label: "工作台", icon: <HomeOutlined /> },
  { key: "/assets", label: "资源库", icon: <DatabaseOutlined />, perm: "asset:manage" },
  { key: "/courses", label: "学习项目", icon: <ReadOutlined />, perm: "course:manage" },
  { key: "/papers", label: "试卷", icon: <FileTextOutlined />, perm: "paper:manage" },
  { key: "/org", label: "组织与账号", icon: <TeamOutlined />, perm: "org:manage" },
  { key: "/tasks", label: "学习任务", icon: <ScheduleOutlined />, perm: "task:manage" },
  { key: "/reports", label: "报表", icon: <BarChartOutlined />, perm: "report:view" },
  { key: "/notify", label: "通知触达", icon: <BellOutlined />, perm: "task:manage" },
  { key: "/sys", label: "系统管理", icon: <SettingOutlined />, perm: "sys:manage" },
];

/** 应用壳：菜单按权限点过滤（围栏 5.5：菜单不硬编码在基座，子应用自管） */
export default function AppLayout() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const permitted = MENU.filter(
    (item) => !item.perm || (user?.permissions ?? []).includes(item.perm),
  );
  const activeKey =
    permitted
      .filter((item) => item.key !== "/" && location.pathname.startsWith(item.key))
      .sort((a, b) => b.key.length - a.key.length)[0]?.key ?? "/";

  const handleLogout = async () => {
    await authStore.logout();
    navigate("/login", { replace: true });
  };

  return (
    <Layout style={{ minHeight: "100vh" }}>
      <Sider width={208} theme="light" breakpoint="lg" collapsedWidth={64}>
        <div style={{ padding: "16px 16px 8px" }}>
          <Typography.Text strong>企业学习平台</Typography.Text>
        </div>
        <Menu
          mode="inline"
          selectedKeys={[activeKey]}
          onClick={({ key }) => navigate(key)}
          items={permitted.map((item) => ({
            key: item.key,
            icon: item.icon,
            label: item.label,
          }))}
          style={{ borderInlineEnd: "none" }}
        />
      </Sider>
      <Layout>
        <Header className="app-header">
          <Typography.Text type="secondary" style={{ fontSize: 13 }}>
            管理端 · 内容与考核配置
          </Typography.Text>
          <Space size={12}>
            {user ? (
              <>
                <Typography.Text>{user.name}</Typography.Text>
                {user.roles.slice(0, 2).map((role) => (
                  <Tag key={role} color="blue">
                    {role}
                  </Tag>
                ))}
              </>
            ) : null}
            <Button type="text" icon={<LogoutOutlined />} onClick={handleLogout}>
              退出
            </Button>
          </Space>
        </Header>
        <Content className="app-content">
          <Outlet />
        </Content>
      </Layout>
    </Layout>
  );
}
