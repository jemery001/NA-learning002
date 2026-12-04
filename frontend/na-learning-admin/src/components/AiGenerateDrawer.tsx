import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  App,
  Button,
  Checkbox,
  Drawer,
  Empty,
  Input,
  InputNumber,
  Modal,
  Radio,
  Select,
  Space,
  Tag,
  TreeSelect,
  Typography,
} from "antd";
import {
  DeleteOutlined,
  EditOutlined,
  RobotOutlined,
  ThunderboltOutlined,
} from "@ant-design/icons";
import { QUESTION_TYPES, courseApi, orgApi, questionApi } from "@/network";
import type { GeneratedQuestion, OrgDept, QuestionType, UserTag } from "@/types/domain";
import { describeError } from "@/utils/error";
import { buildDeptTree, toTreeSelectData } from "@/utils/orgTree";
import {
  addOption,
  fromQuestionDetail,
  isObjective,
  markCorrect,
  removeOption,
  toQuestionPayload,
  validateQuestionDraft,
} from "@/utils/questionForm";
import type { QuestionDraft } from "@/utils/questionForm";

const TYPE_LABEL = Object.fromEntries(QUESTION_TYPES.map((item) => [item.value, item.label]));
const TYPE_ORDER: QuestionType[] = ["SINGLE", "MULTI", "JUDGE"];

interface AiGenerateDrawerProps {
  open: boolean;
  onClose: () => void;
  onChanged: () => void;
  /** 固定素材来源（学习项目里按阶段素材生成）；不传则可选课程/资源 */
  assetIds?: number[];
  sourceLabel?: string;
}

/**
 * AI 出题：素材 → 题量 → 面向组织 → 生成 → 预览/编辑/删除/补题。
 * 生成逻辑在后端（本地规则引擎，接 LLM 时只换后端实现）。
 */
export default function AiGenerateDrawer({
  open,
  onClose,
  onChanged,
  assetIds,
  sourceLabel,
}: AiGenerateDrawerProps) {
  const { message, modal } = App.useApp();
  const fixedSource = Array.isArray(assetIds) && assetIds.length > 0;

  const [courses, setCourses] = useState<Array<{ value: number; label: string }>>([]);
  const [depts, setDepts] = useState<OrgDept[]>([]);
  const [tags, setTags] = useState<UserTag[]>([]);

  const [courseId, setCourseId] = useState<number | undefined>();
  const [deptIds, setDeptIds] = useState<number[]>([]);
  const [tagIds, setTagIds] = useState<number[]>([]);
  const [counts, setCounts] = useState({ single: 10, multi: 10, judge: 5 });

  const [generating, setGenerating] = useState(false);
  const [generated, setGenerated] = useState<GeneratedQuestion[]>([]);
  const [pendingRefill, setPendingRefill] = useState<QuestionType[]>([]);
  const [refillingType, setRefillingType] = useState<QuestionType | null>(null);

  const [editId, setEditId] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState<QuestionDraft | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    Promise.all([
      courseApi.listCourses({ pageNum: 1, pageSize: 100 }),
      orgApi.listDepts(),
      orgApi.listTags(),
    ])
      .then(([coursePage, deptList, tagList]) => {
        if (cancelled) return;
        setCourses(
          (coursePage.list ?? [])
            .filter((course) => course.status === "PUBLISHED")
            .map((course) => ({ value: course.id, label: course.title })),
        );
        setDepts(deptList);
        setTags(tagList);
      })
      .catch((error) => message.error(describeError(error)));
    return () => {
      cancelled = true;
    };
  }, [open, message]);

  const deptTree = useMemo(() => toTreeSelectData(buildDeptTree(depts)), [depts]);
  const scopeText = [
    deptIds.length > 0 ? `部门 ${deptIds.length} 个` : "",
    tagIds.length > 0 ? `标签 ${tagIds.length} 个` : "",
  ]
    .filter(Boolean)
    .join(" · ");

  const payload = () => ({
    bankId: 1,
    courseId: fixedSource ? null : (courseId ?? null),
    assetIds: fixedSource ? assetIds : [],
    difficulty: "MEDIUM" as const,
    deptIds,
    tagIds,
  });

  const runGenerate = async () => {
    if (!fixedSource && !courseId) {
      message.warning("请先选择课程或资源作为出题素材");
      return;
    }
    setGenerating(true);
    try {
      const list = await questionApi.generateQuestions({
        ...payload(),
        singleCount: counts.single,
        multiCount: counts.multi,
        judgeCount: counts.judge,
      });
      setGenerated(list);
      setPendingRefill([]);
      onChanged();
      message.success(`已生成 ${list.length} 道题`);
    } catch (error) {
      message.error(describeError(error));
    } finally {
      setGenerating(false);
    }
  };

  const removeOne = (question: GeneratedQuestion) => {
    modal.confirm({
      title: "删除这道题？",
      content: "删除后可点「AI 补一题」按同题型重新生成。",
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await questionApi.deleteQuestion(question.id);
          setGenerated((prev) => prev.filter((item) => item.id !== question.id));
          setPendingRefill((prev) => [...prev, question.type]);
          onChanged();
          message.success("已删除");
        } catch (error) {
          message.error(describeError(error));
        }
      },
    });
  };

  const refill = async (type: QuestionType) => {
    setRefillingType(type);
    try {
      const question = await questionApi.generateOneQuestion({ ...payload(), type });
      setGenerated((prev) => [...prev, question]);
      setPendingRefill((prev) => {
        const next = [...prev];
        const index = next.indexOf(type);
        if (index >= 0) next.splice(index, 1);
        return next;
      });
      onChanged();
      message.success(`已补 1 道${TYPE_LABEL[type]}`);
    } catch (error) {
      message.error(describeError(error));
    } finally {
      setRefillingType(null);
    }
  };

  const openEdit = async (questionId: number) => {
    try {
      const detail = await questionApi.getQuestion(questionId);
      setEditDraft(fromQuestionDetail(detail));
      setEditId(questionId);
    } catch (error) {
      message.error(describeError(error));
    }
  };

  const saveEdit = async () => {
    if (!editId || !editDraft) return;
    const errors = validateQuestionDraft(editDraft);
    if (errors.length > 0) {
      message.error(errors[0]);
      return;
    }
    setSavingEdit(true);
    try {
      await questionApi.updateQuestion(editId, toQuestionPayload(editDraft, 1));
      setGenerated((prev) =>
        prev.map((item) =>
          item.id === editId
            ? {
                ...item,
                stem: editDraft.stem,
                score: editDraft.score,
                options: editDraft.options.map((option) => ({
                  key: option.key,
                  content: option.content,
                  correct: Boolean(option.correct),
                })),
              }
            : item,
        ),
      );
      setEditId(null);
      setEditDraft(null);
      onChanged();
      message.success("已保存");
    } catch (error) {
      message.error(describeError(error));
    } finally {
      setSavingEdit(false);
    }
  };

  const grouped = TYPE_ORDER.map((type) => ({
    type,
    items: generated.filter((question) => question.type === type),
  }));

  const objective = editDraft ? isObjective(editDraft.type) : false;
  const singleCorrect = editDraft?.type === "SINGLE" || editDraft?.type === "JUDGE";

  return (
    <>
      <Drawer
        title="AI 出题（基于素材内容）"
        open={open}
        size={860}
        onClose={onClose}
        destroyOnHidden
        extra={
          <Button
            type="primary"
            icon={<ThunderboltOutlined />}
            loading={generating}
            onClick={runGenerate}
          >
            生成题目
          </Button>
        }
      >
        <Space orientation="vertical" size={16} style={{ width: "100%" }}>
          <Alert
            type="info"
            showIcon
            icon={<RobotOutlined />}
            title="按素材内容自动出题"
            description="默认生成 10 道单选、10 道多选、5 道判断题；生成后可直接预览、编辑、删除，删除的题目可让 AI 按同题型补一题。"
          />

          {fixedSource ? (
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              素材来源：{sourceLabel ?? `${assetIds?.length ?? 0} 个资源`}
            </Typography.Text>
          ) : (
            <Space wrap size={12}>
              <div>
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  素材课程
                </Typography.Text>
                <Select<number>
                  allowClear
                  style={{ width: 280, marginTop: 4 }}
                  placeholder="选择已发布课程"
                  value={courseId}
                  onChange={(value) => setCourseId(value)}
                  options={courses}
                />
              </div>
            </Space>
          )}

          <Space wrap size={12}>
            {(
              [
                ["single", "单选题"],
                ["multi", "多选题"],
                ["judge", "判断题"],
              ] as const
            ).map(([key, label]) => (
              <div key={key}>
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  {label}数量
                </Typography.Text>
                <InputNumber
                  min={0}
                  max={50}
                  style={{ width: 110, marginTop: 4, display: "block" }}
                  value={counts[key]}
                  onChange={(value) => setCounts({ ...counts, [key]: value ?? 0 })}
                />
              </div>
            ))}
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              合计 {counts.single + counts.multi + counts.judge} 题
            </Typography.Text>
          </Space>

          <Space wrap size={12}>
            <div>
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                面向学员组织（部门）
              </Typography.Text>
              <TreeSelect
                multiple
                allowClear
                treeData={deptTree}
                placeholder="选择部门，可留空"
                style={{ width: 300, marginTop: 4 }}
                value={deptIds}
                onChange={(value: number[]) => setDeptIds(value)}
              />
            </div>
            <div>
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                面向学员标签
              </Typography.Text>
              <Select<number[]>
                mode="multiple"
                allowClear
                style={{ width: 240, marginTop: 4 }}
                placeholder="选择标签，可留空"
                value={tagIds}
                onChange={(value) => setTagIds(value)}
                options={tags.map((tag) => ({
                  value: tag.id,
                  label: `${tag.name}（${tag.memberCount}）`,
                }))}
              />
            </div>
          </Space>
          {scopeText ? (
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {scopeText}
            </Typography.Text>
          ) : null}

          {generated.length === 0 ? (
            <Empty description="还没有生成题目，先点右上角「生成题目」" />
          ) : (
            <>
              <Space wrap>
                {grouped.map((group) => (
                  <Tag key={group.type} color="blue">
                    {TYPE_LABEL[group.type]} {group.items.length}
                  </Tag>
                ))}
              </Space>

              {pendingRefill.length > 0 ? (
                <Alert
                  type="warning"
                  showIcon
                  title={`已删除 ${pendingRefill.length} 道题，可让 AI 按同题型补回`}
                  description={
                    <Space wrap>
                      {Array.from(new Set(pendingRefill)).map((type) => (
                        <Button
                          key={type}
                          size="small"
                          loading={refillingType === type}
                          onClick={() => refill(type)}
                        >
                          AI 补一道{TYPE_LABEL[type]}
                        </Button>
                      ))}
                    </Space>
                  }
                />
              ) : null}

              {grouped.map((group) => (
                <div key={group.type}>
                  <Typography.Title level={5} style={{ marginBottom: 8 }}>
                    {TYPE_LABEL[group.type]}（{group.items.length}）
                  </Typography.Title>
                  <Space orientation="vertical" size={8} style={{ width: "100%" }}>
                    {group.items.map((question, index) => (
                      <div
                        key={question.id}
                        style={{
                          border: "1px solid #f0f0f0",
                          borderRadius: 8,
                          padding: "10px 12px",
                        }}
                      >
                        <div style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
                          <Typography.Text type="secondary">{index + 1}.</Typography.Text>
                          <div style={{ flex: 1 }}>
                            <Typography.Text>{question.stem}</Typography.Text>
                            <div style={{ marginTop: 6, fontSize: 12, color: "#6b7280" }}>
                              {question.options.map((option) => (
                                <div
                                  key={option.key}
                                  style={{ color: option.correct ? "#16a34a" : undefined }}
                                >
                                  {option.key}. {option.content}
                                  {option.correct ? " ✓" : ""}
                                </div>
                              ))}
                            </div>
                            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                              知识点：{question.knowledgePoint ?? "—"} · {question.score} 分
                            </Typography.Text>
                          </div>
                          <Space size={4}>
                            <Button
                              type="link"
                              size="small"
                              icon={<EditOutlined />}
                              onClick={() => openEdit(question.id)}
                            >
                              编辑
                            </Button>
                            <Button
                              type="link"
                              size="small"
                              danger
                              icon={<DeleteOutlined />}
                              onClick={() => removeOne(question)}
                            >
                              删除
                            </Button>
                          </Space>
                        </div>
                      </div>
                    ))}
                  </Space>
                </div>
              ))}
            </>
          )}
        </Space>
      </Drawer>

      <Modal
        title="编辑题目"
        open={editId !== null}
        confirmLoading={savingEdit}
        onOk={saveEdit}
        onCancel={() => {
          setEditId(null);
          setEditDraft(null);
        }}
        okText="保存"
        destroyOnHidden
        width={720}
      >
        {editDraft ? (
          <Space orientation="vertical" size={12} style={{ width: "100%" }}>
            <Input.TextArea
              rows={3}
              value={editDraft.stem}
              onChange={(event) => setEditDraft({ ...editDraft, stem: event.target.value })}
            />
            <Space size={4}>
              <InputNumber
                min={1}
                value={editDraft.score}
                onChange={(value) => setEditDraft({ ...editDraft, score: value ?? 0 })}
              />
              <Typography.Text type="secondary">分</Typography.Text>
            </Space>
            {objective
              ? editDraft.options.map((option, index) => (
                  <Space key={option.key} style={{ width: "100%" }}>
                    <Tag>{option.key}</Tag>
                    <Input
                      style={{ width: 420 }}
                      value={option.content}
                      onChange={(event) => {
                        const options = editDraft.options.map((item, itemIndex) =>
                          itemIndex === index ? { ...item, content: event.target.value } : item,
                        );
                        setEditDraft({ ...editDraft, options });
                      }}
                    />
                    {singleCorrect ? (
                      <Radio
                        checked={Boolean(option.correct)}
                        onChange={() => setEditDraft(markCorrect(editDraft, option.key))}
                      >
                        正确
                      </Radio>
                    ) : (
                      <Checkbox
                        checked={Boolean(option.correct)}
                        onChange={(event) => {
                          const options = editDraft.options.map((item, itemIndex) =>
                            itemIndex === index ? { ...item, correct: event.target.checked } : item,
                          );
                          setEditDraft({ ...editDraft, options });
                        }}
                      >
                        正确
                      </Checkbox>
                    )}
                    {editDraft.type === "MULTI" ? (
                      <Button
                        size="small"
                        type="link"
                        danger
                        disabled={editDraft.options.length <= 2}
                        onClick={() => setEditDraft(removeOption(editDraft, option.key))}
                      >
                        删除
                      </Button>
                    ) : null}
                  </Space>
                ))
              : null}
            {editDraft.type === "MULTI" ? (
              <Button size="small" type="dashed" onClick={() => setEditDraft(addOption(editDraft))}>
                添加选项
              </Button>
            ) : null}
            {editDraft.stem.trim() === "" ? (
              <Typography.Text type="danger">题干不能为空</Typography.Text>
            ) : null}
          </Space>
        ) : null}
      </Modal>
    </>
  );
}
