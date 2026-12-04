import { useState } from "react";
import { App, Button, Drawer, Input, Select, Space, Table, Typography } from "antd";
import { CopyOutlined, EditOutlined, PlusOutlined } from "@ant-design/icons";
import { useNavigate } from "react-router";
import DataTable from "@/components/DataTable";
import PageHeader from "@/components/PageHeader";
import PublishProjectModal from "@/components/PublishProjectModal";
import StatusTag from "@/components/StatusTag";
import { usePagedQuery } from "@/hooks/usePagedQuery";
import { courseApi } from "@/network";
import { authStore } from "@/stores/auth";
import type { Course, CourseOutline, CourseStatus, CourseVersion } from "@/types/domain";
import { describeError } from "@/utils/error";
import { formatDateTime } from "@/utils/format";

const STATUS_OPTIONS: Array<{ value: CourseStatus | ""; label: string }> = [
  { value: "", label: "全部状态" },
  { value: "DRAFT", label: "草稿" },
  { value: "PUBLISHED", label: "已发布" },
  { value: "OFFLINE", label: "已下架" },
];

/** 学习项目（原课程）：列表、发布、版本、复制、下架；编辑走独立页面 */
export default function CoursesPage() {
  const { message, modal } = App.useApp();
  const navigate = useNavigate();
  const canManage = authStore.hasPerm("course:manage");

  const [keywordInput, setKeywordInput] = useState("");
  const [keyword, setKeyword] = useState("");
  const [status, setStatus] = useState<CourseStatus | "">("");

  const [publishTarget, setPublishTarget] = useState<Course | null>(null);
  const [versionCourse, setVersionCourse] = useState<Course | null>(null);
  const [versions, setVersions] = useState<CourseVersion[]>([]);
  const [versionLoading, setVersionLoading] = useState(false);
  const [outline, setOutline] = useState<CourseOutline | null>(null);

  const { list, total, pageNum, pageSize, loading, reload, changePage } = usePagedQuery<Course>(
    (page, size) => courseApi.listCourses({ pageNum: page, pageSize: size, status, keyword }),
    [status, keyword],
    (error) => message.error(describeError(error)),
  );

  const handleCopy = async (course: Course) => {
    try {
      const copy = await courseApi.copyCourse(course.id);
      message.success(`已复制为「${copy.title}」`);
      reload();
    } catch (error) {
      message.error(describeError(error));
    }
  };

  const handleOffline = (course: Course) => {
    modal.confirm({
      title: `下架课程「${course.title}」？`,
      content: "下架后不可被新任务引用，已下发任务按快照继续。",
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await courseApi.offlineCourse(course.id);
          message.success("已下架");
          reload();
        } catch (error) {
          message.error(describeError(error));
        }
      },
    });
  };

  const openVersions = async (course: Course) => {
    setVersionCourse(course);
    setOutline(null);
    setVersionLoading(true);
    try {
      setVersions(await courseApi.listCourseVersions(course.id));
    } catch (error) {
      message.error(describeError(error));
    } finally {
      setVersionLoading(false);
    }
  };

  const previewVersion = async (version: CourseVersion) => {
    try {
      setOutline(await courseApi.getCourseOutline(version.id));
    } catch (error) {
      message.error(describeError(error));
    }
  };

  return (
    <>
      <PageHeader
        title="学习项目"
        description="阶段 + 素材组成学习项目；发布即冻结，已发布项目再次编辑会生成新的草稿版本。"
        extra={
          canManage ? (
            <Button type="primary" icon={<PlusOutlined />} onClick={() => navigate("/courses/new")}>
              新建学习项目
            </Button>
          ) : null
        }
      />

      <DataTable<Course>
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
              placeholder="按标题搜索"
              style={{ width: 240 }}
              value={keywordInput}
              onChange={(event) => setKeywordInput(event.target.value)}
              onSearch={(value) => setKeyword(value.trim())}
            />
            <Select<CourseStatus | "">
              style={{ width: 140 }}
              value={status}
              onChange={setStatus}
              options={STATUS_OPTIONS}
            />
          </Space>
        }
        columns={[
          { title: "学习项目", dataIndex: "title", width: 300 },
          {
            title: "分类",
            dataIndex: "category",
            width: 140,
            render: (value: string) => value || "—",
          },
          {
            title: "状态",
            dataIndex: "status",
            width: 110,
            render: (value: string) => <StatusTag status={value} />,
          },
          {
            title: "最新版本",
            dataIndex: "latestVersionId",
            width: 110,
            render: (value: number | null) => (value ? `#${value}` : "—"),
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
            width: 300,
            render: (_, course) => (
              <Space size={4} wrap>
                <Button
                  type="link"
                  size="small"
                  icon={<EditOutlined />}
                  onClick={() => navigate(`/courses/${course.id}`)}
                >
                  {canManage ? "编辑" : "查看"}
                </Button>
                {canManage && course.status !== "OFFLINE" ? (
                  <Button type="link" size="small" onClick={() => setPublishTarget(course)}>
                    发布
                  </Button>
                ) : null}
                <Button type="link" size="small" onClick={() => openVersions(course)}>
                  版本
                </Button>
                {canManage ? (
                  <Button
                    type="link"
                    size="small"
                    icon={<CopyOutlined />}
                    onClick={() => handleCopy(course)}
                  >
                    复制
                  </Button>
                ) : null}
                {canManage && course.status === "PUBLISHED" ? (
                  <Button type="link" size="small" danger onClick={() => handleOffline(course)}>
                    下架
                  </Button>
                ) : null}
              </Space>
            ),
          },
        ]}
      />

      <PublishProjectModal
        open={Boolean(publishTarget)}
        course={publishTarget}
        onClose={() => setPublishTarget(null)}
        onPublished={() => reload()}
      />

      <Drawer
        title={versionCourse ? `版本记录 · ${versionCourse.title}` : "版本记录"}
        open={Boolean(versionCourse)}
        size={620}
        onClose={() => setVersionCourse(null)}
      >
        <Table<CourseVersion>
          rowKey="id"
          size="small"
          loading={versionLoading}
          dataSource={versions}
          pagination={false}
          columns={[
            {
              title: "版本",
              dataIndex: "versionNo",
              width: 80,
              render: (value: number) => `v${value}`,
            },
            {
              title: "状态",
              dataIndex: "status",
              width: 110,
              render: (value: string) => <StatusTag status={value} />,
            },
            { title: "内容项", dataIndex: "itemCount", width: 90 },
            { title: "时长(分)", dataIndex: "totalMinutes", width: 90 },
            {
              title: "发布时间",
              dataIndex: "publishedAt",
              width: 160,
              render: (value: string) => formatDateTime(value),
            },
            {
              title: "操作",
              key: "actions",
              render: (_, version) => (
                <Button type="link" size="small" onClick={() => previewVersion(version)}>
                  预览大纲
                </Button>
              ),
            },
          ]}
        />
        {outline ? (
          <div style={{ marginTop: 16 }}>
            <Typography.Text strong>
              大纲：{outline.title}（{outline.itemCount} 项 / {outline.totalMinutes} 分钟）
            </Typography.Text>
            <Table
              style={{ marginTop: 8 }}
              size="small"
              rowKey="itemId"
              pagination={false}
              dataSource={outline.items}
              columns={[
                { title: "内容项", dataIndex: "title" },
                { title: "类型", dataIndex: "itemType", width: 110 },
                {
                  title: "必修",
                  dataIndex: "required",
                  width: 80,
                  render: (value: boolean) => (value ? "是" : "否"),
                },
              ]}
            />
          </div>
        ) : null}
      </Drawer>
    </>
  );
}
