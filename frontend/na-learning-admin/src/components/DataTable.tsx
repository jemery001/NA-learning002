import type { Key, ReactNode } from "react";
import { Empty, Space, Table } from "antd";
import type { ColumnsType } from "antd/es/table";

interface DataTableProps<T> {
  columns: ColumnsType<T>;
  dataSource: T[];
  rowKey: keyof T | ((row: T) => Key);
  loading?: boolean;
  total?: number;
  pageNum?: number;
  pageSize?: number;
  onPageChange?: (pageNum: number, pageSize: number) => void;
  toolbar?: ReactNode;
  emptyText?: string;
}

/**
 * 列表容器（临时替代 @narwal/aiot-react-components 的 BaseProTable）：
 * 统一分页、loading、空态与工具栏。私服开通后按围栏第 4 节替换为 BaseProTable，页面只改这一处。
 */
export default function DataTable<T extends object>({
  columns,
  dataSource,
  rowKey,
  loading,
  total = 0,
  pageNum = 1,
  pageSize = 20,
  onPageChange,
  toolbar,
  emptyText = "暂无数据",
}: DataTableProps<T>) {
  return (
    <Space orientation="vertical" size={12} style={{ width: "100%" }}>
      {toolbar}
      <Table<T>
        columns={columns}
        dataSource={dataSource}
        rowKey={rowKey}
        loading={loading}
        size="middle"
        scroll={{ x: "max-content" }}
        locale={{ emptyText: <Empty description={emptyText} /> }}
        pagination={{
          current: pageNum,
          pageSize,
          total,
          showSizeChanger: true,
          showTotal: (count) => `共 ${count} 条`,
          onChange: onPageChange,
        }}
      />
    </Space>
  );
}
