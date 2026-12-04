import { Descriptions, Empty, Space, Tag, Typography } from "antd";
import { useAuth } from "@/stores/useAuth";

/**
 * 登录后落地页：本轮只用于验证会话与权限链路（M2 起替换为工作台）。
 */
export default function HomePage() {
  const { user } = useAuth();

  if (!user) {
    return <Empty description="未获取到用户信息" />;
  }

  return (
    <Space orientation="vertical" size={16} style={{ width: "100%" }}>
      <Typography.Title level={4} style={{ margin: 0 }}>
        你好，{user.name}
      </Typography.Title>
      <Typography.Text type="secondary">
        当前为 M1 认证与会话模块的落地页，后续模块将在这里替换为工作台与业务菜单。
      </Typography.Text>

      <Descriptions bordered column={2} size="middle">
        <Descriptions.Item label="账号 ID">{user.accountId}</Descriptions.Item>
        <Descriptions.Item label="人员类型">
          {user.type === "INTERNAL" ? "组织内（钉钉）" : "组织外（手机号）"}
        </Descriptions.Item>
        <Descriptions.Item label="数据范围">{user.scope}</Descriptions.Item>
        <Descriptions.Item label="角色">
          <Space size={4} wrap>
            {user.roles.length === 0 ? (
              <Tag>无角色</Tag>
            ) : (
              user.roles.map((role) => <Tag key={role}>{role}</Tag>)
            )}
          </Space>
        </Descriptions.Item>
        <Descriptions.Item label="权限点" span={2}>
          <Space size={4} wrap>
            {user.permissions.length === 0 ? (
              <Tag>无管理权限</Tag>
            ) : (
              user.permissions.map((perm) => <Tag key={perm}>{perm}</Tag>)
            )}
          </Space>
        </Descriptions.Item>
      </Descriptions>
    </Space>
  );
}
