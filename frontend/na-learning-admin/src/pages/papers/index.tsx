import { useState } from "react";
import {
  Alert,
  App,
  Button,
  Drawer,
  Input,
  InputNumber,
  Modal,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  Typography,
} from "antd";
import { PlusOutlined } from "@ant-design/icons";
import DataTable from "@/components/DataTable";
import PageHeader from "@/components/PageHeader";
import QuestionPicker from "@/components/QuestionPicker";
import StatusTag from "@/components/StatusTag";
import { usePagedQuery } from "@/hooks/usePagedQuery";
import { DIFFICULTIES, QUESTION_TYPES, paperApi, questionApi } from "@/network";
import { authStore } from "@/stores/auth";
import type {
  Difficulty,
  Paper,
  PaperPreviewQuestion,
  PaperRandomRule,
  Question,
  QuestionType,
  ScorePolicy,
} from "@/types/domain";
import { describeError } from "@/utils/error";
import { formatDateTime } from "@/utils/format";
import {
  emptyPaperEditor,
  fromPaperDetail,
  questionCount,
  toPaperPayload,
  totalScore,
  validatePaper,
} from "@/utils/paperEditor";
import type { PaperEditorState } from "@/utils/paperEditor";

const TYPE_LABEL = Object.fromEntries(QUESTION_TYPES.map((item) => [item.value, item.label]));

/** 试卷与组卷（M6）：固定选题 + 随机抽题规则、预览试抽、发布 */
export default function PapersPage() {
  const { message } = App.useApp();
  const canManage = authStore.hasPerm("paper:manage");

  const [keywordInput, setKeywordInput] = useState("");
  const [keyword, setKeyword] = useState("");

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [state, setState] = useState<PaperEditorState>(emptyPaperEditor);
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const [pickerOpen, setPickerOpen] = useState(false);
  const [questionStems, setQuestionStems] = useState<Record<number, string>>({});

  const [preview, setPreview] = useState<PaperPreviewQuestion[] | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  const { list, total, pageNum, pageSize, loading, reload, changePage } = usePagedQuery<Paper>(
    (page, size) => paperApi.listPapers({ pageNum: page, pageSize: size, keyword }),
    [keyword],
    (error) => message.error(describeError(error)),
  );

  const openCreate = () => {
    setEditingId(null);
    setState(emptyPaperEditor());
    setErrors([]);
    setEditorOpen(true);
  };

  const openEdit = async (paper: Paper) => {
    try {
      const detail = await paperApi.getPaper(paper.id);
      setEditingId(paper.id);
      setState(fromPaperDetail(detail));
      setErrors([]);
      setEditorOpen(true);
      await loadStems(detail.questions.map((question) => question.questionId));
    } catch (error) {
      message.error(describeError(error));
    }
  };

  const loadStems = async (ids: number[]) => {
    if (ids.length === 0) return;
    try {
      const data = await questionApi.listQuestions({ pageNum: 1, pageSize: 100, bankId: 1 });
      const map: Record<number, string> = { ...questionStems };
      (data.list ?? []).forEach((question: Question) => {
        map[question.id] = question.stem;
      });
      setQuestionStems(map);
    } catch {
      // 题干仅用于展示，加载失败不影响编辑
    }
  };

  const save = async (publish: boolean) => {
    const found = validatePaper(state);
    setErrors(found);
    if (found.length > 0) return;
    setSaving(true);
    try {
      const payload = toPaperPayload(state);
      let paperId = editingId;
      if (paperId) {
        await paperApi.updatePaper(paperId, payload);
      } else {
        const created = await paperApi.createPaper(payload);
        paperId = created.id;
      }
      if (publish) {
        const version = await paperApi.publishPaper(paperId);
        message.success(`已发布 v${version.versionNo}，总分 ${version.totalScore}`);
      } else {
        message.success("草稿已保存");
      }
      setEditorOpen(false);
      reload();
    } catch (error) {
      message.error(describeError(error));
    } finally {
      setSaving(false);
    }
  };

  const handlePreview = async (paper: Paper) => {
    setPreviewLoading(true);
    setPreview([]);
    try {
      setPreview(await paperApi.previewPaper(paper.id));
    } catch (error) {
      message.error(describeError(error));
    } finally {
      setPreviewLoading(false);
    }
  };

  const handlePublish = async (paper: Paper) => {
    try {
      const version = await paperApi.publishPaper(paper.id);
      message.success(`已发布 v${version.versionNo}`);
      reload();
    } catch (error) {
      message.error(describeError(error));
    }
  };

  const updateRule = (index: number, patch: Partial<PaperRandomRule>) => {
    const rules = state.rules.map((rule, ruleIndex) =>
      ruleIndex === index ? { ...rule, ...patch } : rule,
    );
    setState({ ...state, rules });
  };

  return (
    <>
      <PageHeader
        title="试卷与组卷"
        description="固定选题与随机抽题可混用；抽题结果在学员开考时固化，保证断点续考题目不变。"
        extra={
          canManage ? (
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
              新建试卷
            </Button>
          ) : null
        }
      />

      <DataTable<Paper>
        rowKey="id"
        loading={loading}
        dataSource={list}
        total={total}
        pageNum={pageNum}
        pageSize={pageSize}
        onPageChange={changePage}
        toolbar={
          <Input.Search
            allowClear
            placeholder="按标题搜索"
            style={{ width: 280 }}
            value={keywordInput}
            onChange={(event) => setKeywordInput(event.target.value)}
            onSearch={(value) => setKeyword(value.trim())}
          />
        }
        columns={[
          { title: "试卷", dataIndex: "title", width: 320 },
          {
            title: "状态",
            dataIndex: "status",
            width: 110,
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
            width: 240,
            render: (_, paper) => (
              <Space size={4} wrap>
                {canManage ? (
                  <Button type="link" size="small" onClick={() => openEdit(paper)}>
                    编辑
                  </Button>
                ) : null}
                {canManage ? (
                  <Button type="link" size="small" onClick={() => handlePublish(paper)}>
                    发布
                  </Button>
                ) : null}
                <Button type="link" size="small" onClick={() => handlePreview(paper)}>
                  预览试抽
                </Button>
              </Space>
            ),
          },
        ]}
      />

      <Modal
        title={editingId ? "编辑试卷" : "新建试卷"}
        open={editorOpen}
        width={880}
        confirmLoading={saving}
        onOk={() => save(false)}
        onCancel={() => setEditorOpen(false)}
        okText="保存草稿"
        footer={(_, { OkBtn, CancelBtn }) => (
          <>
            <CancelBtn />
            <OkBtn />
            <Button type="primary" loading={saving} onClick={() => save(true)}>
              保存并发布
            </Button>
          </>
        )}
        destroyOnHidden
      >
        <Space orientation="vertical" size={12} style={{ width: "100%" }}>
          <Space wrap size={12}>
            <Input
              placeholder="试卷标题"
              style={{ width: 280 }}
              value={state.title}
              onChange={(event) => setState({ ...state, title: event.target.value })}
            />
            <InputNumber
              min={1}
              addonBefore="及格线"
              value={state.passLine}
              onChange={(value) => setState({ ...state, passLine: value ?? 0 })}
            />
            <InputNumber
              min={1}
              addonBefore="时长"
              addonAfter="分"
              value={state.durationMin}
              onChange={(value) => setState({ ...state, durationMin: value ?? 60 })}
            />
            <InputNumber
              min={0}
              addonBefore="次数"
              value={state.maxAttempts}
              onChange={(value) => setState({ ...state, maxAttempts: value ?? 3 })}
            />
            <Select<ScorePolicy>
              style={{ width: 150 }}
              value={state.scorePolicy}
              onChange={(value) => setState({ ...state, scorePolicy: value })}
              options={[
                { value: "HIGHEST", label: "取最高分" },
                { value: "LAST", label: "取最后一次" },
              ]}
            />
          </Space>

          <Space wrap size={16}>
            <Space size={4}>
              <Typography.Text type="secondary">题目乱序</Typography.Text>
              <Switch
                size="small"
                checked={state.shuffleQuestion}
                onChange={(checked) => setState({ ...state, shuffleQuestion: checked })}
              />
            </Space>
            <Space size={4}>
              <Typography.Text type="secondary">选项乱序</Typography.Text>
              <Switch
                size="small"
                checked={state.shuffleOption}
                onChange={(checked) => setState({ ...state, shuffleOption: checked })}
              />
            </Space>
            <Space size={4}>
              <Typography.Text type="secondary">显示答案</Typography.Text>
              <Switch
                size="small"
                checked={state.showAnswer}
                onChange={(checked) => setState({ ...state, showAnswer: checked })}
              />
            </Space>
            <Space size={4}>
              <Typography.Text type="secondary">及格后可重考</Typography.Text>
              <Switch
                size="small"
                checked={state.allowRetakeAfterPass}
                onChange={(checked) => setState({ ...state, allowRetakeAfterPass: checked })}
              />
            </Space>
            <InputNumber
              min={0}
              addonBefore="切屏上限"
              value={state.switchLimit}
              onChange={(value) => setState({ ...state, switchLimit: value ?? 5 })}
            />
          </Space>

          <Alert
            type="info"
            showIcon
            title={`当前 ${questionCount(state)} 题 / 总分 ${totalScore(state)} 分 / 及格线 ${state.passLine} 分`}
          />

          <div>
            <Space style={{ marginBottom: 8 }}>
              <Typography.Text strong>固定题目（{state.questions.length}）</Typography.Text>
              <Button size="small" onClick={() => setPickerOpen(true)}>
                选择题目
              </Button>
            </Space>
            <Table
              size="small"
              rowKey="questionId"
              pagination={false}
              dataSource={state.questions}
              locale={{ emptyText: "未选择固定题目" }}
              columns={[
                { title: "题目 ID", dataIndex: "questionId", width: 100 },
                {
                  title: "题干",
                  dataIndex: "questionId",
                  render: (value: number) => questionStems[value] ?? "—",
                },
                {
                  title: "分值",
                  dataIndex: "score",
                  width: 130,
                  render: (value: number, row) => (
                    <InputNumber
                      min={1}
                      value={value}
                      onChange={(next) =>
                        setState({
                          ...state,
                          questions: state.questions.map((question) =>
                            question.questionId === row.questionId
                              ? { ...question, score: next ?? 0 }
                              : question,
                          ),
                        })
                      }
                    />
                  ),
                },
                {
                  title: "",
                  key: "actions",
                  width: 80,
                  render: (_, row) => (
                    <Button
                      type="link"
                      size="small"
                      danger
                      onClick={() =>
                        setState({
                          ...state,
                          questions: state.questions.filter(
                            (question) => question.questionId !== row.questionId,
                          ),
                        })
                      }
                    >
                      移除
                    </Button>
                  ),
                },
              ]}
            />
          </div>

          <div>
            <Space style={{ marginBottom: 8 }}>
              <Typography.Text strong>随机抽题规则（{state.rules.length}）</Typography.Text>
              <Button
                size="small"
                onClick={() =>
                  setState({
                    ...state,
                    rules: [
                      ...state.rules,
                      { questionType: "SINGLE", difficulty: null, count: 5, score: 5 },
                    ],
                  })
                }
              >
                添加规则
              </Button>
            </Space>
            <Table
              size="small"
              rowKey={(_, index) => String(index)}
              pagination={false}
              dataSource={state.rules}
              locale={{ emptyText: "未配置抽题规则" }}
              columns={[
                {
                  title: "题型",
                  dataIndex: "questionType",
                  width: 140,
                  render: (value: QuestionType, _row, index) => (
                    <Select<QuestionType>
                      size="small"
                      value={value}
                      style={{ width: 120 }}
                      onChange={(next) => updateRule(index, { questionType: next })}
                      options={QUESTION_TYPES}
                    />
                  ),
                },
                {
                  title: "难度",
                  dataIndex: "difficulty",
                  width: 130,
                  render: (value: Difficulty | null, _row, index) => (
                    <Select<Difficulty | "">
                      size="small"
                      value={value ?? ""}
                      style={{ width: 110 }}
                      onChange={(next) => updateRule(index, { difficulty: next || null })}
                      options={[{ value: "", label: "不限" }, ...DIFFICULTIES]}
                    />
                  ),
                },
                {
                  title: "数量",
                  dataIndex: "count",
                  width: 110,
                  render: (value: number, _row, index) => (
                    <InputNumber
                      size="small"
                      min={1}
                      value={value}
                      onChange={(next) => updateRule(index, { count: next ?? 1 })}
                    />
                  ),
                },
                {
                  title: "单题分值",
                  dataIndex: "score",
                  width: 110,
                  render: (value: number, _row, index) => (
                    <InputNumber
                      size="small"
                      min={1}
                      value={value}
                      onChange={(next) => updateRule(index, { score: next ?? 1 })}
                    />
                  ),
                },
                {
                  title: "",
                  key: "actions",
                  width: 70,
                  render: (_, _row, index) => (
                    <Button
                      type="link"
                      size="small"
                      danger
                      onClick={() =>
                        setState({ ...state, rules: state.rules.filter((__, i) => i !== index) })
                      }
                    >
                      移除
                    </Button>
                  ),
                },
              ]}
            />
          </div>

          {errors.length > 0 ? (
            <Alert
              type="error"
              showIcon
              title={`有 ${errors.length} 项待修正`}
              description={errors.join("；")}
            />
          ) : null}
        </Space>
      </Modal>

      <QuestionPicker
        open={pickerOpen}
        selected={state.questions.map((question) => question.questionId)}
        onCancel={() => setPickerOpen(false)}
        onConfirm={(questions) => {
          setState({
            ...state,
            questions: questions.map((question) => ({
              questionId: question.id,
              score:
                state.questions.find((item) => item.questionId === question.id)?.score ??
                question.score,
            })),
          });
          setQuestionStems(
            Object.fromEntries(questions.map((question) => [question.id, question.stem])),
          );
          setPickerOpen(false);
        }}
      />

      <Drawer
        title="预览试抽（随机规则按当前题库抽样）"
        open={preview !== null}
        width={720}
        loading={previewLoading}
        onClose={() => setPreview(null)}
      >
        {preview && preview.length === 0 && !previewLoading ? (
          <Alert type="warning" showIcon title="题库中题目不足，无法按规则抽题" />
        ) : null}
        <Space orientation="vertical" size={12} style={{ width: "100%" }}>
          {(preview ?? []).map((question) => (
            <div
              key={question.questionId}
              style={{ borderBottom: "1px solid #f0f0f0", paddingBottom: 8 }}
            >
              <Space size={8}>
                <Tag>{TYPE_LABEL[question.type] ?? question.type}</Tag>
                <Tag color="blue">{question.score} 分</Tag>
              </Space>
              <Typography.Paragraph style={{ margin: "6px 0" }}>
                {question.stem}
              </Typography.Paragraph>
              {question.options.map((option) => (
                <div key={option.key} style={{ fontSize: 13 }}>
                  {option.key}. {option.content}
                </div>
              ))}
              {question.correctAnswers.length > 0 ? (
                <Typography.Text type="success" style={{ fontSize: 12 }}>
                  答案：{question.correctAnswers.join("、")}
                </Typography.Text>
              ) : null}
            </div>
          ))}
        </Space>
      </Drawer>
    </>
  );
}
