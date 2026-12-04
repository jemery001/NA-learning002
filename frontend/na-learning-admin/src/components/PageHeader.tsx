import type { ReactNode } from "react";
import { Space, Typography } from "antd";

interface PageHeaderProps {
  title: string;
  description?: string;
  extra?: ReactNode;
}

/** 页面标题区：标题 + 说明 + 右侧操作（各业务页统一） */
export default function PageHeader({ title, description, extra }: PageHeaderProps) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "flex-start",
        justifyContent: "space-between",
        gap: 16,
        marginBottom: 16,
      }}
    >
      <Space orientation="vertical" size={2}>
        <Typography.Title level={4} style={{ margin: 0 }}>
          {title}
        </Typography.Title>
        {description ? (
          <Typography.Text type="secondary" style={{ fontSize: 13 }}>
            {description}
          </Typography.Text>
        ) : null}
      </Space>
      {extra}
    </div>
  );
}
