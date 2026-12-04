import { useEffect, useState } from "react";
import {
  App,
  Button,
  Form,
  Input,
  InputNumber,
  Modal,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
  Typography,
} from "antd";
import { PlusOutlined, ReloadOutlined } from "@ant-design/icons";
import DataTable from "@/components/DataTable";
import PageHeader from "@/components/PageHeader";
import { usePagedQuery } from "@/hooks/usePagedQuery";
import { sysApi } from "@/network";
import type { AuditLog, ErrorFingerprint, ErrorLog, SysDict } from "@/types/domain";
import { describeError } from "@/utils/error";
import { formatDateTime } from "@/utils/format";

interface DictForm {
  dictType: string;
  dictKey: string;
  dictValue: string;
  sortNo: number;
}

/** 系统管理（M10）：字典、审计日志、异常日志与指纹聚合 */
export default function SysPage() {
  const { message } = App.useApp();

  // 字典
  const [dictType, setDictType] = useState("task_form");
  const [dicts, setDicts] = useState<SysDict[]>([]);
  const [dictOpen, setDictOpen] = useState(false);
  const [dictForm] = Form.useForm<DictForm>();

  // 审计
  const [auditAction, setAuditAction] = useState("");
  const [auditInput, setAuditInput] = useState("");
  const audit = usePagedQuery<AuditLog>(
    (page, size) => sysApi.listAuditLogs({ pageNum: page, pageSize: size, action: auditAction }),
    [auditAction],
    (error) => message.error(describeError(error)),
  );

  // 异常日志
  const [level, setLevel] = useState("");
  const [module, setModule] = useState("");
  const [handled, setHandled] = useState<number | undefined>();
  const errors = usePagedQuery<ErrorLog>(
    (page, size) => sysApi.listErrorLogs({ pageNum: page, pageSize: size, level, module, handled }),
    [level, module, handled],
    (error) => message.error(describeError(error)),
  );
  const [fingerprints, setFingerprints] = useState<ErrorFingerprint[]>([]);

  const loadDicts = async () => {
    try {
      setDicts(await sysApi.listDicts(dictType || undefined));
    } catch (error) {
      message.error(describeError(error));
    }
  };

  const loadFingerprints = async () => {
    try {
      setFingerprints(await sysApi.listErrorFingerprints());
    } catch (error) {
      message.error(describeError(error));
    }
  };

  useEffect(() => {
    // 字典项来自接口，属于外部数据同步
    // oxlint-disable-next-line react/set-state-in-effect
    void loadDicts();
    // 字典类型变化时重新加载
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [dictType]);

  const createDict = async () => {
    const values = await dictForm.validateFields();
    try {
      await sysApi.createDict({ ...values, enabled: 1 });
      message.success("字典项已创建");
      setDictOpen(false);
      dictForm.resetFields();
      await loadDicts();
    } catch (error) {
      message.error(describeError(error));
    }
  };

  const removeDict = async (dict: SysDict) => {
    try {
      await sysApi.deleteDict(dict.id);
      message.success("已删除");
      await loadDicts();
    } catch (error) {
      message.error(describeError(error));
    }
  };

  const markHandled = async (error: ErrorLog) => {
    try {
      await sysApi.markErrorHandled(error.id);
      message.success("已标记处理");
      errors.reload();
    } catch (err) {
      message.error(describeError(err));
    }
  };

  return (
    <>
      <PageHeader
        title="系统管理"
        description="字典用于前端下拉与业务口径；审计日志保留 2 年；异常日志按指纹折叠，避免循环报错刷屏。"
      />

      <Tabs
        items={[
          {
            key: "dict",
            label: "字典",
            children: (
              <Space orientation="vertical" size={12} style={{ width: "100%" }}>
                <Space wrap>
                  <Select
                    style={{ width: 200 }}
                    value={dictType}
                    onChange={setDictType}
                    options={[
                      { value: "task_form", label: "任务形态" },
                      { value: "question_type", label: "题型" },
                      { value: "difficulty", label: "难度" },
                    ]}
                  />
                  <Button icon={<ReloadOutlined />} onClick={loadDicts}>
                    刷新
                  </Button>
                  <Button type="primary" icon={<PlusOutlined />} onClick={() => setDictOpen(true)}>
                    新增字典项
                  </Button>
                </Space>
                <Table<SysDict>
                  rowKey="id"
                  size="middle"
                  dataSource={dicts}
                  pagination={false}
                  columns={[
                    { title: "类型", dataIndex: "dictType", width: 160 },
                    { title: "键", dataIndex: "dictKey", width: 160 },
                    { title: "值", dataIndex: "dictValue" },
                    { title: "排序", dataIndex: "sortNo", width: 80 },
                    {
                      title: "状态",
                      dataIndex: "enabled",
                      width: 90,
                      render: (value: number) =>
                        value === 1 ? <Tag color="green">启用</Tag> : <Tag>停用</Tag>,
                    },
                    {
                      title: "操作",
                      key: "actions",
                      width: 90,
                      render: (_, dict) => (
                        <Button type="link" size="small" danger onClick={() => removeDict(dict)}>
                          删除
                        </Button>
                      ),
                    },
                  ]}
                />
              </Space>
            ),
          },
          {
            key: "audit",
            label: "审计日志",
            children: (
              <DataTable<AuditLog>
                rowKey="id"
                loading={audit.loading}
                dataSource={audit.list}
                total={audit.total}
                pageNum={audit.pageNum}
                pageSize={audit.pageSize}
                onPageChange={audit.changePage}
                toolbar={
                  <Input.Search
                    allowClear
                    placeholder="按操作类型筛选（如 auth.login）"
                    style={{ width: 280 }}
                    value={auditInput}
                    onChange={(event) => setAuditInput(event.target.value)}
                    onSearch={(value) => setAuditAction(value.trim())}
                  />
                }
                columns={[
                  { title: "操作", dataIndex: "action", width: 160 },
                  {
                    title: "资源",
                    dataIndex: "resource",
                    width: 200,
                    render: (value: string) => value || "—",
                  },
                  {
                    title: "账号 ID",
                    dataIndex: "accountId",
                    width: 100,
                    render: (value: number) => value ?? "—",
                  },
                  { title: "结果", dataIndex: "result", width: 90 },
                  {
                    title: "IP",
                    dataIndex: "clientIp",
                    width: 140,
                    render: (value: string) => value || "—",
                  },
                  {
                    title: "traceId",
                    dataIndex: "traceId",
                    width: 200,
                    render: (value: string) => value || "—",
                  },
                  {
                    title: "时间",
                    dataIndex: "createdAt",
                    width: 160,
                    render: (value: string) => formatDateTime(value),
                  },
                ]}
              />
            ),
          },
          {
            key: "error",
            label: "异常日志",
            children: (
              <Space orientation="vertical" size={16} style={{ width: "100%" }}>
                <DataTable<ErrorLog>
                  rowKey="id"
                  loading={errors.loading}
                  dataSource={errors.list}
                  total={errors.total}
                  pageNum={errors.pageNum}
                  pageSize={errors.pageSize}
                  onPageChange={errors.changePage}
                  toolbar={
                    <Space wrap>
                      <Select
                        style={{ width: 130 }}
                        value={level}
                        onChange={setLevel}
                        options={[
                          { value: "", label: "全部级别" },
                          { value: "ERROR", label: "ERROR" },
                          { value: "WARN", label: "WARN" },
                        ]}
                      />
                      <Input
                        placeholder="模块（如 exam）"
                        style={{ width: 160 }}
                        value={module}
                        onChange={(event) => setModule(event.target.value)}
                      />
                      <Select<number | undefined>
                        style={{ width: 130 }}
                        value={handled}
                        onChange={setHandled}
                        options={[
                          { value: undefined, label: "全部处理状态" },
                          { value: 0, label: "未处理" },
                          { value: 1, label: "已处理" },
                        ]}
                      />
                      <Button
                        icon={<ReloadOutlined />}
                        onClick={() => {
                          errors.reload();
                          void loadFingerprints();
                        }}
                      >
                        刷新 / 看聚合
                      </Button>
                    </Space>
                  }
                  columns={[
                    { title: "级别", dataIndex: "level", width: 80 },
                    { title: "模块", dataIndex: "module", width: 100 },
                    {
                      title: "异常",
                      dataIndex: "message",
                      render: (value: string) => (
                        <Typography.Text ellipsis={{ tooltip: value }} style={{ maxWidth: 380 }}>
                          {value}
                        </Typography.Text>
                      ),
                    },
                    {
                      title: "URI",
                      dataIndex: "requestUri",
                      width: 200,
                      render: (value: string) => value || "—",
                    },
                    { title: "traceId", dataIndex: "traceId", width: 200 },
                    {
                      title: "时间",
                      dataIndex: "occurredAt",
                      width: 160,
                      render: (value: string) => formatDateTime(value),
                    },
                    {
                      title: "操作",
                      key: "actions",
                      width: 100,
                      render: (_, row) =>
                        row.handled === 1 ? (
                          <Tag color="green">已处理</Tag>
                        ) : (
                          <Button type="link" size="small" onClick={() => markHandled(row)}>
                            标记处理
                          </Button>
                        ),
                    },
                  ]}
                />

                <div>
                  <Typography.Text strong>指纹聚合（同类异常折叠）</Typography.Text>
                  <Table<ErrorFingerprint>
                    style={{ marginTop: 8 }}
                    rowKey="fingerprint"
                    size="small"
                    dataSource={fingerprints}
                    pagination={false}
                    locale={{ emptyText: "点击上方「刷新 / 看聚合」加载" }}
                    columns={[
                      { title: "异常类型", dataIndex: "errorType", width: 260 },
                      { title: "样例消息", dataIndex: "sampleMessage" },
                      { title: "次数", dataIndex: "total", width: 90 },
                      {
                        title: "最近发生",
                        dataIndex: "lastAt",
                        width: 160,
                        render: (value: string) => formatDateTime(value),
                      },
                      {
                        title: "处理",
                        dataIndex: "handled",
                        width: 90,
                        render: (value: number) => (value === 1 ? "已处理" : "未处理"),
                      },
                    ]}
                  />
                </div>
              </Space>
            ),
          },
        ]}
      />

      <Modal
        title="新增字典项"
        open={dictOpen}
        onOk={createDict}
        onCancel={() => setDictOpen(false)}
        okText="创建"
        destroyOnHidden
      >
        <Form<DictForm> form={dictForm} layout="vertical" initialValues={{ dictType, sortNo: 0 }}>
          <Form.Item
            label="类型"
            name="dictType"
            rules={[{ required: true, message: "请输入类型" }]}
          >
            <Input />
          </Form.Item>
          <Form.Item label="键" name="dictKey" rules={[{ required: true, message: "请输入键" }]}>
            <Input />
          </Form.Item>
          <Form.Item label="值" name="dictValue" rules={[{ required: true, message: "请输入值" }]}>
            <Input />
          </Form.Item>
          <Form.Item label="排序" name="sortNo">
            <InputNumber min={0} style={{ width: "100%" }} />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}
