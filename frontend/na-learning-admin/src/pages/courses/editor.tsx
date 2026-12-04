import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  App,
  Button,
  Card,
  Input,
  InputNumber,
  Modal,
  Select,
  Space,
  Switch,
  Tag,
  Typography,
} from "antd";
import {
  ArrowDownOutlined,
  ArrowLeftOutlined,
  ArrowUpOutlined,
  DeleteOutlined,
  PlusOutlined,
  RobotOutlined,
} from "@ant-design/icons";
import { useNavigate, useParams } from "react-router";
import AssetSelect from "@/components/AssetSelect";
import AiGenerateDrawer from "@/components/AiGenerateDrawer";
import PageHeader from "@/components/PageHeader";
import PublishProjectModal from "@/components/PublishProjectModal";
import { courseApi } from "@/network";
import { authStore } from "@/stores/auth";
import type { DisplayStyle } from "@/types/domain";
import {
  addChapter,
  addItem,
  emptyCourseEditor,
  fromCourseDetail,
  moveItem,
  projectStats,
  removeChapter,
  removeItem,
  toCoursePayload,
  updateChapter,
  updateItem,
  validateCourse,
} from "@/utils/courseEditor";
import type { CourseEditorState, EditorChapter } from "@/utils/courseEditor";
import { describeError } from "@/utils/error";
import { formatDuration } from "@/utils/format";

const CATEGORY_OPTIONS = ["通用培训", "安全培训", "履约培训", "新员工培训", "产品培训"].map(
  (value) => ({
    value,
    label: value,
  }),
);

const RESOURCE_CATEGORIES = ["视频课程", "图文资料", "制度文档", "案例库"].map((value) => ({
  value,
  label: value,
}));

const DISPLAY_STYLES: Array<{ value: DisplayStyle; label: string; gradient: string }> = [
  { value: "LIST", label: "列表排列", gradient: "linear-gradient(135deg,#f8fafc,#e2e8f0)" },
  { value: "CASE", label: "案例教学法", gradient: "linear-gradient(135deg,#a78bfa,#7c3aed)" },
  { value: "SPACE", label: "宇宙探索", gradient: "linear-gradient(135deg,#1e3a8a,#312e81)" },
  { value: "DESERT", label: "沙漠绿洲", gradient: "linear-gradient(135deg,#f59e0b,#84cc16)" },
];

/** 可添加的内容类型：一期仅「素材」可用，其余置灰待接入 */
const CONTENT_TYPES = [
  { key: "ASSET", label: "素材", enabled: true },
  { key: "COURSE", label: "课程", enabled: false },
  { key: "DOC", label: "在线文档", enabled: false },
  { key: "LIVE", label: "直播", enabled: false },
  { key: "EXAM", label: "考试", enabled: false },
  { key: "PRACTICE", label: "练习", enabled: false },
  { key: "TASK", label: "实操作业", enabled: false },
  { key: "OFFLINE", label: "线下课", enabled: false },
  { key: "ATTEND", label: "考勤", enabled: false },
  { key: "MENTOR", label: "带教", enabled: false },
];

/** 学习项目编辑（新建/编辑）：阶段 + 素材，素材可一键 AI 出题 */
export default function CourseEditorPage() {
  const { message } = App.useApp();
  const navigate = useNavigate();
  const params = useParams<{ courseId: string }>();
  const isNew = !params.courseId || params.courseId === "new";
  const canManage = authStore.hasPerm("course:manage");

  const [state, setState] = useState<CourseEditorState>(emptyCourseEditor);
  const [loading, setLoading] = useState(!isNew);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [status, setStatus] = useState("DRAFT");
  const [addTypeStage, setAddTypeStage] = useState<EditorChapter | null>(null);
  const [aiStage, setAiStage] = useState<EditorChapter | null>(null);
  const [publishTarget, setPublishTarget] = useState<{ id: number; title: string } | null>(null);

  const stats = useMemo(() => projectStats(state), [state]);
  const hours = Math.floor(stats.totalSec / 3600);
  const minutes = Math.round((stats.totalSec % 3600) / 60);

  useEffect(() => {
    if (isNew) {
      // 新建模式初始化表单，无外部数据可派生
      // oxlint-disable-next-line react/set-state-in-effect
      setState(emptyCourseEditor());
      setLoading(false);
      return;
    }
    const courseId = Number(params.courseId);
    let cancelled = false;
    setLoading(true);
    courseApi
      .getCourse(courseId)
      .then((detail) => {
        if (cancelled) return;
        setStatus(detail.course.status);
        setState(fromCourseDetail(detail));
      })
      .catch((error) => message.error(describeError(error)))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isNew, params.courseId, message]);

  const save = async (publish: boolean) => {
    const found = validateCourse(state);
    setErrors(found);
    if (found.length > 0) {
      message.error(`有 ${found.length} 项待修正，请查看底部提示`);
      return;
    }
    setSaving(true);
    try {
      const payload = toCoursePayload(state);
      let courseId = Number(params.courseId);
      if (isNew) {
        const created = await courseApi.createCourse(payload);
        courseId = created.id;
      } else {
        await courseApi.updateCourse(courseId, payload);
      }
      if (publish) {
        // 先落草稿，再弹出发布对象选择（组织 / 个人）
        message.success("草稿已保存，请选择发布对象");
        setPublishTarget({ id: courseId, title: payload.title });
      } else {
        message.success("草稿已保存");
        navigate("/courses");
      }
    } catch (error) {
      message.error(describeError(error));
    } finally {
      setSaving(false);
    }
  };

  const stageAssets = (chapter: EditorChapter) =>
    chapter.items.map((item) => item.assetId).filter((id): id is number => typeof id === "number");

  return (
    <>
      <PageHeader
        title={isNew ? "新建学习项目" : "编辑学习项目"}
        description={
          status === "PUBLISHED"
            ? "已有发布版本：保存会生成新的草稿版本，已发布内容不受影响。"
            : "阶段 + 素材组成学习项目；阶段素材可一键生成练习题。"
        }
        extra={
          <Space>
            <Button icon={<ArrowLeftOutlined />} onClick={() => navigate("/courses")}>
              返回
            </Button>
            {canManage ? (
              <>
                <Button loading={saving} onClick={() => save(false)}>
                  保存草稿
                </Button>
                <Button type="primary" loading={saving} onClick={() => save(true)}>
                  保存并发布
                </Button>
              </>
            ) : null}
          </Space>
        }
      />

      <Card size="small" style={{ marginBottom: 16, background: "#fafafa" }}>
        <Space wrap separator={<span style={{ color: "#d9d9d9" }}>|</span>}>
          <Typography.Text>共 {stats.stages} 个阶段</Typography.Text>
          <Typography.Text>{stats.items} 个内容</Typography.Text>
          <Typography.Text>{stats.required} 必修</Typography.Text>
          <Typography.Text>{stats.optional} 选修</Typography.Text>
          <Typography.Text>
            标准学习时长 {hours} 时 {minutes} 分
          </Typography.Text>
        </Space>
      </Card>

      <Card loading={loading} title="基本信息" style={{ marginBottom: 16 }}>
        <Space orientation="vertical" size={16} style={{ width: "100%" }}>
          <Space size={12} style={{ display: "flex" }} wrap>
            <div style={{ width: 360 }}>
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                <span style={{ color: "#dc2626" }}>*</span> 项目名称
              </Typography.Text>
              <Input
                style={{ marginTop: 4 }}
                placeholder="未命名的学习项目"
                value={state.title}
                onChange={(event) => setState({ ...state, title: event.target.value })}
              />
            </div>
            <div style={{ width: 260 }}>
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                培训分类
              </Typography.Text>
              <Select
                style={{ width: "100%", marginTop: 4 }}
                value={state.category}
                onChange={(value) => setState({ ...state, category: value })}
                options={CATEGORY_OPTIONS}
              />
            </div>
            <div style={{ width: 260 }}>
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                资源分类
              </Typography.Text>
              <Select
                allowClear
                style={{ width: "100%", marginTop: 4 }}
                placeholder="请选择资源分类"
                value={state.resourceCategory || undefined}
                onChange={(value) => setState({ ...state, resourceCategory: value ?? "" })}
                options={RESOURCE_CATEGORIES}
              />
            </div>
          </Space>
        </Space>
      </Card>

      <Card title="项目内容" style={{ marginBottom: 16 }}>
        <Space orientation="vertical" size={16} style={{ width: "100%" }}>
          <Space size={12} align="center">
            <Typography.Text type="secondary">闯关模式</Typography.Text>
            <Switch
              checked={state.passMode}
              onChange={(checked) => setState({ ...state, passMode: checked })}
            />
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              开启后，学员必须按阶段顺序解锁学习
            </Typography.Text>
          </Space>
          <Space size={12} align="center">
            <Typography.Text type="secondary">阶段解锁</Typography.Text>
            <Switch
              checked={state.stageUnlock}
              onChange={(checked) => setState({ ...state, stageUnlock: checked })}
            />
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              开启后，需同时满足解锁时间与学习条件才可进入下一阶段
            </Typography.Text>
          </Space>
          <div>
            <Typography.Text type="secondary">展示样式</Typography.Text>
            <Typography.Text type="secondary" style={{ fontSize: 12, marginLeft: 8 }}>
              仅学员端生效
            </Typography.Text>
            <div style={{ display: "flex", gap: 12, marginTop: 8, flexWrap: "wrap" }}>
              {DISPLAY_STYLES.map((style) => (
                <button
                  key={style.value}
                  type="button"
                  aria-label={`选择展示样式：${style.label}`}
                  onClick={() => setState({ ...state, displayStyle: style.value })}
                  style={{
                    width: 150,
                    height: 84,
                    borderRadius: 8,
                    border:
                      state.displayStyle === style.value
                        ? "2px solid #2563eb"
                        : "1px solid #e5e7eb",
                    background: style.gradient,
                    color: style.value === "LIST" ? "#475569" : "#fff",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "flex-end",
                    justifyContent: "center",
                    paddingBottom: 8,
                    fontSize: 13,
                  }}
                >
                  {style.label}
                </button>
              ))}
            </div>
          </div>
        </Space>
      </Card>

      {state.chapters.map((chapter, chapterIndex) => (
        <Card
          key={chapter.key}
          title={`阶段${chapterIndex + 1}`}
          extra={
            canManage && state.chapters.length > 1 ? (
              <Button
                danger
                size="small"
                onClick={() => setState(removeChapter(state, chapter.key))}
              >
                删除阶段
              </Button>
            ) : null
          }
          style={{ marginBottom: 16 }}
        >
          <Space orientation="vertical" size={12} style={{ width: "100%" }}>
            <Space size={12} style={{ display: "flex" }} wrap>
              <div style={{ width: 320 }}>
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  <span style={{ color: "#dc2626" }}>*</span> 阶段名称
                </Typography.Text>
                <Input
                  style={{ marginTop: 4 }}
                  value={chapter.title}
                  onChange={(event) =>
                    setState(updateChapter(state, chapter.key, { title: event.target.value }))
                  }
                />
              </div>
              <div style={{ flex: 1, minWidth: 320 }}>
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  阶段说明
                </Typography.Text>
                <Input.TextArea
                  style={{ marginTop: 4 }}
                  rows={2}
                  maxLength={240}
                  placeholder="请输入说明，最多输入 240 个字"
                  value={chapter.description}
                  onChange={(event) =>
                    setState(updateChapter(state, chapter.key, { description: event.target.value }))
                  }
                />
              </div>
            </Space>

            {chapter.items.map((item, itemIndex) => (
              <Card key={item.key} size="small" style={{ background: "#fafafa" }}>
                <Space wrap size={12} style={{ display: "flex" }}>
                  <Tag color="blue">素材</Tag>
                  <Input
                    value={item.title}
                    placeholder={`内容 ${itemIndex + 1} 标题`}
                    style={{ width: 220 }}
                    onChange={(event) =>
                      setState(
                        updateItem(state, chapter.key, item.key, { title: event.target.value }),
                      )
                    }
                  />
                  <div style={{ width: 260 }}>
                    <AssetSelect
                      value={item.assetId}
                      onChange={(assetId, asset) =>
                        setState(
                          updateItem(state, chapter.key, item.key, {
                            assetId,
                            // 选素材后自动带出标题与时长，避免必填项留空
                            title: item.title.trim() ? item.title : (asset?.title ?? ""),
                            durationSec: item.durationSec || asset?.durationSec || 0,
                          }),
                        )
                      }
                    />
                  </div>
                  <Space size={4}>
                    <InputNumber
                      min={0}
                      value={item.durationSec}
                      onChange={(value) =>
                        setState(
                          updateItem(state, chapter.key, item.key, { durationSec: value ?? 0 }),
                        )
                      }
                    />
                    <Typography.Text type="secondary">秒</Typography.Text>
                  </Space>
                  <Space size={4}>
                    <Typography.Text type="secondary">必修</Typography.Text>
                    <Switch
                      size="small"
                      checked={item.required}
                      onChange={(checked) =>
                        setState(updateItem(state, chapter.key, item.key, { required: checked }))
                      }
                    />
                  </Space>
                  <Button
                    size="small"
                    icon={<ArrowUpOutlined />}
                    disabled={itemIndex === 0}
                    onClick={() => setState(moveItem(state, chapter.key, item.key, -1))}
                  />
                  <Button
                    size="small"
                    icon={<ArrowDownOutlined />}
                    disabled={itemIndex === chapter.items.length - 1}
                    onClick={() => setState(moveItem(state, chapter.key, item.key, 1))}
                  />
                  <Button
                    size="small"
                    danger
                    icon={<DeleteOutlined />}
                    disabled={chapter.items.length === 1}
                    onClick={() => setState(removeItem(state, chapter.key, item.key))}
                  />
                </Space>
                {!item.assetId ? (
                  <Input.TextArea
                    style={{ marginTop: 8 }}
                    rows={2}
                    placeholder="未选择素材时填写图文内容（HTML）"
                    value={item.contentHtml}
                    onChange={(event) =>
                      setState(
                        updateItem(state, chapter.key, item.key, {
                          contentHtml: event.target.value,
                        }),
                      )
                    }
                  />
                ) : null}
              </Card>
            ))}

            <Space>
              <Button
                type="dashed"
                icon={<PlusOutlined />}
                onClick={() => setAddTypeStage(chapter)}
              >
                添加内容
              </Button>
              <Button
                icon={<RobotOutlined />}
                disabled={stageAssets(chapter).length === 0}
                onClick={() => setAiStage(chapter)}
              >
                AI 生成题目（{stageAssets(chapter).length} 个素材）
              </Button>
            </Space>
            {stageAssets(chapter).length === 0 ? (
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                先给阶段添加素材，才能基于素材自动生成练习题。
              </Typography.Text>
            ) : null}
          </Space>
        </Card>
      ))}

      <Space style={{ marginBottom: 16 }}>
        <Button type="dashed" icon={<PlusOutlined />} onClick={() => setState(addChapter(state))}>
          新增阶段
        </Button>
      </Space>

      {errors.length > 0 ? (
        <Alert
          type="error"
          showIcon
          title={`还有 ${errors.length} 项待修正`}
          description={
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              {errors.slice(0, 8).map((error) => (
                <li key={error}>{error}</li>
              ))}
            </ul>
          }
        />
      ) : null}

      <Modal
        title="选择内容类型"
        open={Boolean(addTypeStage)}
        footer={null}
        onCancel={() => setAddTypeStage(null)}
        destroyOnHidden
      >
        <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 10 }}>
          {CONTENT_TYPES.map((type) => (
            <Button
              key={type.key}
              disabled={!type.enabled}
              title={type.enabled ? "" : "即将支持"}
              onClick={() => {
                if (!addTypeStage) return;
                setState(addItem(state, addTypeStage.key));
                setAddTypeStage(null);
              }}
            >
              {type.label}
            </Button>
          ))}
        </div>
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          一期仅支持「素材」；课程、考试、直播、线下课等类型待后续接入。
        </Typography.Text>
      </Modal>

      <PublishProjectModal
        open={Boolean(publishTarget)}
        course={publishTarget}
        onClose={() => setPublishTarget(null)}
        onPublished={() => navigate("/courses")}
      />

      <AiGenerateDrawer
        open={Boolean(aiStage)}
        assetIds={aiStage ? stageAssets(aiStage) : []}
        sourceLabel={
          aiStage ? `${aiStage.title} 的 ${stageAssets(aiStage).length} 个素材` : undefined
        }
        onClose={() => setAiStage(null)}
        onChanged={() => undefined}
      />

      {stats.totalSec > 0 ? (
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          当前素材合计时长 {formatDuration(stats.totalSec)}
        </Typography.Text>
      ) : null}
    </>
  );
}
