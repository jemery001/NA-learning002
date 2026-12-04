import { useEffect, useMemo, useState } from "react";
import {
  App,
  Button,
  Card,
  Col,
  Form,
  Input,
  Modal,
  Row,
  Select,
  Space,
  Tag,
  Tree,
  TreeSelect,
  Typography,
} from "antd";
import { PlusOutlined, UploadOutlined } from "@ant-design/icons";
import DataTable from "@/components/DataTable";
import PageHeader from "@/components/PageHeader";
import StatusTag from "@/components/StatusTag";
import { usePagedQuery } from "@/hooks/usePagedQuery";
import { orgApi } from "@/network";
import { authStore } from "@/stores/auth";
import type { Account, AccountImportRow, OrgDept, UserTag } from "@/types/domain";
import { describeError } from "@/utils/error";
import { formatDateTime } from "@/utils/format";
import { buildDeptTree, deptNameMap, toAntdTreeData, toTreeSelectData } from "@/utils/orgTree";

interface CreateAccountForm {
  userNo: string;
  name: string;
  type: "INTERNAL" | "EXTERNAL";
  deptId?: number;
  mobile?: string;
}

/** 组织与账号（M2）：部门树、账号检索、批量导入、标签、停用/改号 */
export default function OrgPage() {
  const { message, modal } = App.useApp();
  const canManage = authStore.hasPerm("org:manage");

  const [depts, setDepts] = useState<OrgDept[]>([]);
  const [tags, setTags] = useState<UserTag[]>([]);
  const [deptId, setDeptId] = useState<number | undefined>();
  const [tagId, setTagId] = useState<number | undefined>();
  const [status, setStatus] = useState("");
  const [keywordInput, setKeywordInput] = useState("");
  const [keyword, setKeyword] = useState("");

  const [accountOpen, setAccountOpen] = useState(false);
  const [accountForm] = Form.useForm<CreateAccountForm>();
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState("");
  const [importErrors, setImportErrors] = useState<string[]>([]);
  const [mobileTarget, setMobileTarget] = useState<Account | null>(null);
  const [newMobile, setNewMobile] = useState("");

  const deptTree = useMemo(() => buildDeptTree(depts), [depts]);
  const treeData = useMemo(() => toAntdTreeData(deptTree), [deptTree]);
  const selectTreeData = useMemo(() => toTreeSelectData(deptTree), [deptTree]);
  const deptNames = useMemo(() => deptNameMap(depts), [depts]);

  const { list, total, pageNum, pageSize, loading, reload, changePage } = usePagedQuery<Account>(
    (page, size) =>
      orgApi.listAccounts({ pageNum: page, pageSize: size, deptId, tagId, status, keyword }),
    [deptId, tagId, status, keyword],
    (error) => message.error(describeError(error)),
  );

  const loadMeta = async () => {
    try {
      const [deptList, tagList] = await Promise.all([orgApi.listDepts(), orgApi.listTags()]);
      setDepts(deptList);
      setTags(tagList);
    } catch (error) {
      message.error(describeError(error));
    }
  };

  useEffect(() => {
    // 组织树与标签来自接口，属于外部数据同步
    // oxlint-disable-next-line react/set-state-in-effect
    void loadMeta();
    // 只在首次进入加载组织树与标签
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCreateAccount = async () => {
    const values = await accountForm.validateFields();
    try {
      await orgApi.createAccount(values);
      message.success("账号已创建");
      setAccountOpen(false);
      accountForm.resetFields();
      reload();
    } catch (error) {
      message.error(describeError(error));
    }
  };

  const handleImport = async () => {
    try {
      const rows = JSON.parse(importText) as AccountImportRow[];
      if (!Array.isArray(rows)) throw new Error("请输入 JSON 数组");
      const result = await orgApi.importAccounts(rows);
      setImportErrors([
        `成功 ${result.successCount} 行，失败 ${result.failCount} 行`,
        ...result.errors,
      ]);
      if (result.failCount === 0) {
        message.success(`已导入 ${result.successCount} 行`);
        setImportOpen(false);
        setImportText("");
        reload();
      }
    } catch (error) {
      message.error(
        error instanceof SyntaxError ? "JSON 解析失败，请检查格式" : describeError(error),
      );
    }
  };

  const toggleStatus = (account: Account) => {
    const enabling = account.status === "DISABLED";
    modal.confirm({
      title: `${enabling ? "启用" : "停用"}账号「${account.name}」？`,
      content: enabling
        ? "启用后可正常登录，历史学习记录保留。"
        : "停用后不可登录，历史学习记录保留。",
      okButtonProps: { danger: !enabling },
      onOk: async () => {
        try {
          await orgApi.setAccountStatus(account.id, enabling);
          message.success(enabling ? "已启用" : "已停用");
          reload();
        } catch (error) {
          message.error(describeError(error));
        }
      },
    });
  };

  const submitMobile = async () => {
    if (!mobileTarget) return;
    if (!/^1[3-9]\d{9}$/.test(newMobile)) {
      message.error("手机号格式不正确");
      return;
    }
    try {
      await orgApi.changeMobile(mobileTarget.id, newMobile);
      message.success("手机号已更新，旧号立即失效");
      setMobileTarget(null);
      setNewMobile("");
      reload();
    } catch (error) {
      message.error(describeError(error));
    }
  };

  return (
    <>
      <PageHeader
        title="组织与账号"
        description="组织内以钉钉通讯录为准，组织外手工维护；手机号是外部人员唯一账号标识。"
        extra={
          canManage ? (
            <Space>
              <Button icon={<UploadOutlined />} onClick={() => setImportOpen(true)}>
                批量导入
              </Button>
              <Button type="primary" icon={<PlusOutlined />} onClick={() => setAccountOpen(true)}>
                新增账号
              </Button>
            </Space>
          ) : null
        }
      />

      <Row gutter={16}>
        <Col xs={24} md={7} lg={6}>
          <Card
            size="small"
            title="组织架构"
            extra={
              canManage ? (
                <Button
                  size="small"
                  type="link"
                  onClick={() => {
                    let name = "";
                    modal.confirm({
                      title: "新增部门",
                      content: (
                        <Input
                          placeholder="部门名称"
                          onChange={(event) => (name = event.target.value)}
                        />
                      ),
                      onOk: async () => {
                        if (!name.trim()) {
                          message.error("部门名称不能为空");
                          throw new Error("empty");
                        }
                        await orgApi.createDept({ parentId: deptId ?? null, name: name.trim() });
                        message.success("部门已创建");
                        await loadMeta();
                      },
                    });
                  }}
                >
                  新增
                </Button>
              ) : null
            }
            style={{ marginBottom: 16 }}
          >
            <Tree
              treeData={treeData}
              defaultExpandAll
              selectedKeys={deptId ? [deptId] : []}
              onSelect={(keys) => setDeptId(keys.length > 0 ? Number(keys[0]) : undefined)}
            />
          </Card>

          <Card
            size="small"
            title="标签"
            extra={
              canManage ? (
                <Button
                  size="small"
                  type="link"
                  onClick={() => {
                    let name = "";
                    modal.confirm({
                      title: "新增标签",
                      content: (
                        <Input
                          placeholder="如：上门师傅"
                          onChange={(event) => (name = event.target.value)}
                        />
                      ),
                      onOk: async () => {
                        if (!name.trim()) {
                          message.error("标签名称不能为空");
                          throw new Error("empty");
                        }
                        await orgApi.createTag({ name: name.trim() });
                        await loadMeta();
                        message.success("标签已创建");
                      },
                    });
                  }}
                >
                  新增
                </Button>
              ) : null
            }
          >
            <Space wrap size={6}>
              <Tag.CheckableTag checked={!tagId} onChange={() => setTagId(undefined)}>
                全部
              </Tag.CheckableTag>
              {tags.map((tag) => (
                <Tag.CheckableTag
                  key={tag.id}
                  checked={tagId === tag.id}
                  onChange={() => setTagId(tagId === tag.id ? undefined : tag.id)}
                >
                  {tag.name}（{tag.memberCount}）
                </Tag.CheckableTag>
              ))}
            </Space>
          </Card>
        </Col>

        <Col xs={24} md={17} lg={18}>
          <DataTable<Account>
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
                  placeholder="姓名 / 工号 / 手机号"
                  style={{ width: 260 }}
                  value={keywordInput}
                  onChange={(event) => setKeywordInput(event.target.value)}
                  onSearch={(value) => setKeyword(value.trim())}
                />
                <Select
                  style={{ width: 130 }}
                  value={status}
                  onChange={setStatus}
                  options={[
                    { value: "", label: "全部状态" },
                    { value: "ACTIVE", label: "启用" },
                    { value: "DISABLED", label: "停用" },
                  ]}
                />
                {deptId ? (
                  <Tag closable onClose={() => setDeptId(undefined)}>
                    部门：{deptNames[deptId] ?? deptId}
                  </Tag>
                ) : null}
              </Space>
            }
            columns={[
              { title: "姓名", dataIndex: "name", width: 120 },
              { title: "工号", dataIndex: "userNo", width: 110 },
              {
                title: "类型",
                dataIndex: "type",
                width: 100,
                render: (value: string) => (value === "INTERNAL" ? "组织内" : "组织外"),
              },
              {
                title: "部门",
                dataIndex: "deptId",
                width: 140,
                render: (value: number | null) => (value ? (deptNames[value] ?? `#${value}`) : "—"),
              },
              {
                title: "手机号",
                dataIndex: "mobileMasked",
                width: 140,
                render: (value: string) => value || "—",
              },
              {
                title: "状态",
                dataIndex: "status",
                width: 90,
                render: (value: string) => <StatusTag status={value} />,
              },
              {
                title: "创建时间",
                dataIndex: "createdAt",
                width: 160,
                render: (value: string) => formatDateTime(value),
              },
              {
                title: "操作",
                key: "actions",
                width: 180,
                render: (_, account) =>
                  canManage ? (
                    <Space size={4}>
                      <Button type="link" size="small" onClick={() => toggleStatus(account)}>
                        {account.status === "DISABLED" ? "启用" : "停用"}
                      </Button>
                      <Button
                        type="link"
                        size="small"
                        onClick={() => {
                          setMobileTarget(account);
                          setNewMobile("");
                        }}
                      >
                        改号
                      </Button>
                    </Space>
                  ) : (
                    "—"
                  ),
              },
            ]}
          />
        </Col>
      </Row>

      <Modal
        title="新增账号"
        open={accountOpen}
        onOk={handleCreateAccount}
        onCancel={() => setAccountOpen(false)}
        okText="创建"
        destroyOnHidden
      >
        <Form<CreateAccountForm>
          form={accountForm}
          layout="vertical"
          initialValues={{ type: "EXTERNAL" }}
        >
          <Form.Item label="姓名" name="name" rules={[{ required: true, message: "请输入姓名" }]}>
            <Input />
          </Form.Item>
          <Form.Item
            label="工号 / 外部编号"
            name="userNo"
            rules={[{ required: true, message: "请输入编号" }]}
          >
            <Input placeholder="如 E0003" />
          </Form.Item>
          <Form.Item label="人员类型" name="type" rules={[{ required: true }]}>
            <Select
              options={[
                { value: "INTERNAL", label: "组织内" },
                { value: "EXTERNAL", label: "组织外" },
              ]}
            />
          </Form.Item>
          <Form.Item label="部门" name="deptId">
            <TreeSelect allowClear treeData={selectTreeData} placeholder="选择部门" />
          </Form.Item>
          <Form.Item
            label="手机号"
            name="mobile"
            rules={[{ pattern: /^1[3-9]\d{9}$/, message: "手机号格式不正确" }]}
            extra="组织外人员必填，作为唯一登录标识"
          >
            <Input maxLength={11} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="批量导入账号"
        open={importOpen}
        width={640}
        onOk={handleImport}
        onCancel={() => setImportOpen(false)}
        okText="导入"
        destroyOnHidden
      >
        <Typography.Paragraph type="secondary" style={{ fontSize: 12 }}>
          字段：userNo、name、mobile、deptName、type（INTERNAL/EXTERNAL）。失败行会逐行返回原因，不影响其他行。
        </Typography.Paragraph>
        <Input.TextArea
          rows={10}
          value={importText}
          onChange={(event) => setImportText(event.target.value)}
          placeholder={
            '[{"userNo":"E0003","name":"张三","mobile":"13900000003","deptName":"华东网点","type":"EXTERNAL"}]'
          }
        />
        {importErrors.length > 0 ? (
          <Typography.Paragraph type="warning" style={{ marginTop: 8, fontSize: 12 }}>
            {importErrors.slice(0, 8).map((line) => (
              <div key={line}>{line}</div>
            ))}
          </Typography.Paragraph>
        ) : null}
      </Modal>

      <Modal
        title={`修改手机号 · ${mobileTarget?.name ?? ""}`}
        open={Boolean(mobileTarget)}
        onOk={submitMobile}
        onCancel={() => setMobileTarget(null)}
        okText="确认修改"
        destroyOnHidden
      >
        <Typography.Paragraph type="secondary" style={{ fontSize: 12 }}>
          修改后旧手机号立即失效，学员端不支持自助改号（防止任务被转交他人代学）。
        </Typography.Paragraph>
        <Input
          placeholder="新手机号"
          maxLength={11}
          value={newMobile}
          onChange={(event) => setNewMobile(event.target.value)}
        />
      </Modal>
    </>
  );
}
