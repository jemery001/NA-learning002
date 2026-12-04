import { useEffect, useMemo, useState } from "react";
import { Alert, App, Input, Modal, Select, Space, TreeSelect, Typography } from "antd";
import { courseApi, orgApi, taskApi } from "@/network";
import type { AccountOption, OrgDept, PublishTarget } from "@/types/domain";
import { describeError } from "@/utils/error";
import { buildDeptTree, toTreeSelectData } from "@/utils/orgTree";

interface PublishProjectModalProps {
  open: boolean;
  course: { id: number; title: string } | null;
  onClose: () => void;
  onPublished: (assignedCount: number) => void;
}

function defaultDeadline(): string {
  const date = new Date(Date.now() + 30 * 24 * 3600 * 1000);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** 学习项目发布：选择发布对象（组织 / 个人），发布后生成学习任务 */
export default function PublishProjectModal({
  open,
  course,
  onClose,
  onPublished,
}: PublishProjectModalProps) {
  const { message, modal } = App.useApp();
  const [name, setName] = useState("");
  const [deadline, setDeadline] = useState(defaultDeadline());
  const [depts, setDepts] = useState<OrgDept[]>([]);
  const [accounts, setAccounts] = useState<AccountOption[]>([]);
  const [deptIds, setDeptIds] = useState<number[]>([]);
  const [userIds, setUserIds] = useState<number[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [existingTaskId, setExistingTaskId] = useState<number | null>(null);

  useEffect(() => {
    if (!open || !course) return;
    // 打开弹窗时按当前项目重置表单（受控回填）
    // oxlint-disable-next-line react/set-state-in-effect
    setName(course.title);
    // oxlint-disable-next-line react/set-state-in-effect
    setDeadline(defaultDeadline());
    // oxlint-disable-next-line react/set-state-in-effect
    setDeptIds([]);
    // oxlint-disable-next-line react/set-state-in-effect
    setUserIds([]);
    let cancelled = false;
    Promise.all([orgApi.listDepts(), orgApi.accountOptions(), taskApi.publishScope(course.id)])
      .then(([deptList, options, scope]) => {
        if (cancelled) return;
        setDepts(deptList);
        setAccounts(options);
        if (scope) {
          // 已发布过：带回现有发布范围，便于变更
          setExistingTaskId(scope.taskId);
          setName(scope.name);
          if (scope.deadlineAt) setDeadline(scope.deadlineAt.slice(0, 16));
          setDeptIds(scope.deptIds ?? []);
          setUserIds(scope.userIds ?? []);
        } else {
          setExistingTaskId(null);
        }
      })
      .catch((error) => message.error(describeError(error)));
    return () => {
      cancelled = true;
    };
  }, [open, course, message]);

  const deptTree = useMemo(() => toTreeSelectData(buildDeptTree(depts)), [depts]);
  const targetCount = deptIds.length + userIds.length;

  const submit = async () => {
    if (!course) return;
    const targets: PublishTarget[] = [
      ...deptIds.map((id) => ({ type: "DEPT" as const, id })),
      ...userIds.map((id) => ({ type: "USER" as const, id })),
    ];
    const run = async () => {
      setSubmitting(true);
      try {
        const normalized = deadline.length === 16 ? `${deadline}:00` : deadline;
        const result = await courseApi.publishCourse(course.id, {
          name: name.trim() || course.title,
          deadlineAt: normalized,
          targets,
          taskId: existingTaskId ?? undefined,
        });
        if (existingTaskId) {
          message.success(
            `发布范围已更新：新增 ${result.addedCount ?? 0} 人，移除 ${result.removedCount ?? 0} 人，当前 ${result.assignedCount} 人`,
          );
        } else {
          message.success(
            result.assignedCount > 0
              ? `已发布，覆盖 ${result.assignedCount} 人`
              : "已发布（未指定对象，未生成学习任务）",
          );
        }
        onPublished(result.assignedCount);
        onClose();
      } catch (error) {
        message.error(describeError(error));
      } finally {
        setSubmitting(false);
      }
    };

    if (targets.length === 0) {
      modal.confirm({
        title: "未选择发布对象",
        content: "不选择组织或个人时只发布项目，不会生成学员的学习任务。",
        okText: "仅发布",
        onOk: run,
      });
      return;
    }
    await run();
  };

  return (
    <Modal
      title={`发布学习项目 · ${course?.title ?? ""}`}
      open={open}
      onOk={submit}
      confirmLoading={submitting}
      onCancel={onClose}
      okText={targetCount > 0 ? `发布给 ${targetCount} 个对象` : "发布"}
      destroyOnHidden
      width={720}
    >
      <Space orientation="vertical" size={16} style={{ width: "100%" }}>
        <Alert
          type="info"
          showIcon
          title={existingTaskId ? "变更发布范围（已发布）" : "发布后自动生成学习任务"}
          description={
            existingTaskId
              ? "已带回当前发布范围；保存后按新范围同步：新增人员补发任务，被移除的人员不再可见（历史记录保留）。"
              : "选择组织会包含其子部门人员；个人按账号逐个下发。重复对象自动去重。"
          }
        />

        <div>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            任务名称
          </Typography.Text>
          <Input
            style={{ marginTop: 4 }}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="默认取项目名称"
          />
        </div>

        <div>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            截止时间
          </Typography.Text>
          <Input
            type="datetime-local"
            style={{ marginTop: 4, width: 240 }}
            value={deadline}
            onChange={(event) => setDeadline(event.target.value)}
          />
        </div>

        <div>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            发布对象 · 组织
          </Typography.Text>
          <TreeSelect
            multiple
            allowClear
            treeDefaultExpandAll
            treeData={deptTree}
            placeholder="选择部门（含子部门）"
            style={{ width: "100%", marginTop: 4 }}
            value={deptIds}
            onChange={(value: number[]) => setDeptIds(value)}
          />
        </div>

        <div>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            发布对象 · 个人
          </Typography.Text>
          <Select<number[]>
            mode="multiple"
            allowClear
            showSearch
            filterOption={false}
            placeholder="按姓名 / 工号搜索"
            style={{ width: "100%", marginTop: 4 }}
            value={userIds}
            onChange={(value) => setUserIds(value)}
            onSearch={(keyword) => {
              void orgApi
                .accountOptions(keyword)
                .then(setAccounts)
                .catch(() => undefined);
            }}
            options={accounts.map((account) => ({
              value: account.id,
              label: `${account.name}（${account.mobileMasked ?? account.id}）`,
            }))}
          />
        </div>

        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          已选：组织 {deptIds.length} 个 · 个人 {userIds.length} 个
        </Typography.Text>
      </Space>
    </Modal>
  );
}
