import { useState } from "react";
import { App, Button, Input, Select, Space, Tag, Typography } from "antd";
import DataTable from "@/components/DataTable";
import PageHeader from "@/components/PageHeader";
import StatusTag from "@/components/StatusTag";
import { usePagedQuery } from "@/hooks/usePagedQuery";
import { notifyApi } from "@/network";
import { authStore } from "@/stores/auth";
import type { NotifyRecord } from "@/types/domain";
import { describeError } from "@/utils/error";
import { formatDateTime } from "@/utils/format";

/** 通知（M9）：触达记录、失败原因、重发 */
export default function NotifyPage() {
  const { message } = App.useApp();
  const canManage = authStore.hasPerm("task:manage") || authStore.hasPerm("sys:manage");

  const [status, setStatus] = useState("");
  const [channel, setChannel] = useState("");
  const [bizInput, setBizInput] = useState("");
  const [bizKey, setBizKey] = useState("");

  const { list, total, pageNum, pageSize, loading, reload, changePage } =
    usePagedQuery<NotifyRecord>(
      (page, size) =>
        notifyApi.listNotifyRecords({ pageNum: page, pageSize: size, status, channel, bizKey }),
      [status, channel, bizKey],
      (error) => message.error(describeError(error)),
    );

  const handleResend = async (record: NotifyRecord) => {
    try {
      const result = await notifyApi.resendNotify(record.id);
      message.success(result === "SENT" ? "已重发" : `重发结果：${result}`);
      reload();
    } catch (error) {
      message.error(describeError(error));
    }
  };

  return (
    <>
      <PageHeader
        title="通知触达"
        description="内部人员走钉钉 + 站内信，外部人员走短信 + 站内信；短信日上限 5 条，超限降级站内信。"
      />

      <DataTable<NotifyRecord>
        rowKey="id"
        loading={loading}
        dataSource={list}
        total={total}
        pageNum={pageNum}
        pageSize={pageSize}
        onPageChange={changePage}
        toolbar={
          <Space wrap>
            <Input.Search
              allowClear
              placeholder="按业务键搜索（如 assignment:12）"
              style={{ width: 260 }}
              value={bizInput}
              onChange={(event) => setBizInput(event.target.value)}
              onSearch={(value) => setBizKey(value.trim())}
            />
            <Select
              style={{ width: 140 }}
              value={status}
              onChange={setStatus}
              options={[
                { value: "", label: "全部状态" },
                { value: "SENT", label: "已发送" },
                { value: "FAILED", label: "失败" },
                { value: "DEGRADED", label: "已降级" },
              ]}
            />
            <Select
              style={{ width: 140 }}
              value={channel}
              onChange={setChannel}
              options={[
                { value: "", label: "全部通道" },
                { value: "SMS", label: "短信" },
                { value: "INBOX", label: "站内信" },
                { value: "DINGTALK", label: "钉钉" },
              ]}
            />
          </Space>
        }
        columns={[
          {
            title: "通道",
            dataIndex: "channel",
            width: 100,
            render: (value: string) => <Tag>{value}</Tag>,
          },
          { title: "模板", dataIndex: "templateCode", width: 160 },
          {
            title: "标题",
            dataIndex: "title",
            width: 220,
            render: (value: string) => value || "—",
          },
          {
            title: "状态",
            dataIndex: "status",
            width: 100,
            render: (value: string) => <StatusTag status={value} />,
          },
          {
            title: "手机号",
            dataIndex: "phoneMasked",
            width: 130,
            render: (value: string) => value || "—",
          },
          {
            title: "失败原因",
            dataIndex: "errorMsg",
            width: 220,
            render: (value: string) => (
              <Typography.Text type="danger" style={{ fontSize: 12 }}>
                {value || "—"}
              </Typography.Text>
            ),
          },
          {
            title: "业务键",
            dataIndex: "bizKey",
            width: 160,
            render: (value: string) => value || "—",
          },
          {
            title: "发送时间",
            dataIndex: "createdAt",
            width: 160,
            render: (value: string) => formatDateTime(value),
          },
          {
            title: "操作",
            key: "actions",
            width: 90,
            render: (_, record) =>
              canManage && (record.status === "FAILED" || record.status === "DEGRADED") ? (
                <Button type="link" size="small" onClick={() => handleResend(record)}>
                  重发
                </Button>
              ) : (
                "—"
              ),
          },
        ]}
      />
    </>
  );
}
