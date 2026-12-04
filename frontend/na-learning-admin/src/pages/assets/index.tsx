import { useState } from "react";
import {
  App,
  Button,
  Input,
  InputNumber,
  Modal,
  Progress,
  Select,
  Space,
  Typography,
  Upload,
} from "antd";
import {
  CloudUploadOutlined,
  DeleteOutlined,
  FileTextOutlined,
  PlayCircleOutlined,
} from "@ant-design/icons";
import PageHeader from "@/components/PageHeader";
import DataTable from "@/components/DataTable";
import StatusTag from "@/components/StatusTag";
import { usePagedQuery } from "@/hooks/usePagedQuery";
import { assetApi } from "@/network";
import { authStore } from "@/stores/auth";
import type { Asset, AssetType, PlayToken } from "@/types/domain";
import { formatBytes, formatDateTime, formatDuration } from "@/utils/format";
import { describeError } from "@/utils/error";

const TYPE_LABELS: Record<AssetType, string> = {
  VIDEO: "视频",
  DOC: "文档",
  IMAGE_TEXT: "图文",
  AUDIO: "音频",
};

interface UploadMeta {
  title: string;
  type: AssetType;
  durationSec: number;
}

/** 按扩展名推断资源类型（与后端 type 枚举对齐） */
function inferType(fileName: string): AssetType {
  const ext = fileName.toLowerCase().split(".").pop() ?? "";
  if (["mp4", "mov", "m4v", "webm", "mkv"].includes(ext)) return "VIDEO";
  if (["mp3", "wav", "m4a", "aac"].includes(ext)) return "AUDIO";
  return "DOC";
}

/** 读取本地音视频时长（秒），失败返回 0，不阻塞上传 */
function readDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const element = document.createElement("video");
    const done = (value: number) => {
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(value) ? Math.round(value) : 0);
    };
    element.preload = "metadata";
    element.onloadedmetadata = () => done(element.duration);
    element.onerror = () => done(0);
    element.src = url;
  });
}

/** 资源库（M3）：真实文件上传、签名播放、引用保护 */
export default function AssetsPage() {
  const { message, modal } = App.useApp();
  const canManage = authStore.hasPerm("asset:manage");

  const [type, setType] = useState<AssetType | "">("");
  const [keywordInput, setKeywordInput] = useState("");
  const [keyword, setKeyword] = useState("");

  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [file, setFile] = useState<File | null>(null);
  const [meta, setMeta] = useState<UploadMeta>({ title: "", type: "VIDEO", durationSec: 0 });

  const [preview, setPreview] = useState<{ token: PlayToken; asset: Asset } | null>(null);

  const { list, total, pageNum, pageSize, loading, reload, changePage } = usePagedQuery<Asset>(
    (page, size) => assetApi.listAssets({ pageNum: page, pageSize: size, type, keyword }),
    [type, keyword],
    (error) => message.error(describeError(error)),
  );

  const openUpload = () => {
    setFile(null);
    setProgress(0);
    setMeta({ title: "", type: "VIDEO", durationSec: 0 });
    setUploadOpen(true);
  };

  const handlePick = async (picked: File) => {
    setFile(picked);
    const inferred = inferType(picked.name);
    const title = picked.name.replace(/\.[^.]+$/, "");
    const duration = inferred === "VIDEO" || inferred === "AUDIO" ? await readDuration(picked) : 0;
    setMeta({ title, type: inferred, durationSec: duration });
    return Upload.LIST_IGNORE;
  };

  const handleUpload = async () => {
    if (!file) {
      message.error("请先选择文件");
      return;
    }
    if (!meta.title.trim()) {
      message.error("请输入标题");
      return;
    }
    setUploading(true);
    setProgress(0);
    try {
      await assetApi.uploadFile(
        file,
        { title: meta.title.trim(), type: meta.type, durationSec: meta.durationSec ?? 0 },
        setProgress,
      );
      message.success("上传成功，已可播放");
      setUploadOpen(false);
      reload();
    } catch (error) {
      message.error(describeError(error));
    } finally {
      setUploading(false);
    }
  };

  const handlePlay = async (asset: Asset) => {
    try {
      const token = await assetApi.getPlayToken(asset.id);
      setPreview({ token, asset });
    } catch (error) {
      message.error(describeError(error));
    }
  };

  const handleDelete = (asset: Asset) => {
    modal.confirm({
      title: `删除资源「${asset.title}」？`,
      content: "被课程引用的资源不可删除，需先解除引用。",
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await assetApi.deleteAsset(asset.id);
          message.success("已删除");
          reload();
        } catch (error) {
          const detail = (error as { details?: unknown }).details;
          modal.error({
            title: "删除失败",
            content: Array.isArray(detail)
              ? `被 ${detail.length} 门课程引用：${detail.join("、")}`
              : describeError(error),
          });
        }
      },
    });
  };

  const isPdf = preview?.asset.objectKey?.toLowerCase().endsWith(".pdf") ?? false;

  return (
    <>
      <PageHeader
        title="资源库"
        description="视频 / 音频 / 文档 / 图文的最小学习单元；上传后立即可播，被课程引用的资源不可删除。"
        extra={
          canManage ? (
            <Button type="primary" icon={<CloudUploadOutlined />} onClick={openUpload}>
              上传资源
            </Button>
          ) : null
        }
      />

      <DataTable<Asset>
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
            <Select<AssetType | "">
              style={{ width: 140 }}
              value={type}
              onChange={setType}
              options={[
                { value: "", label: "全部类型" },
                ...Object.entries(TYPE_LABELS).map(([value, label]) => ({
                  value: value as AssetType,
                  label,
                })),
              ]}
            />
            <Typography.Text type="secondary">共 {total} 个资源</Typography.Text>
          </Space>
        }
        columns={[
          { title: "标题", dataIndex: "title", width: 260 },
          {
            title: "类型",
            dataIndex: "type",
            width: 90,
            render: (value: AssetType) => TYPE_LABELS[value] ?? value,
          },
          {
            title: "状态",
            dataIndex: "status",
            width: 100,
            render: (value: string) => <StatusTag status={value} />,
          },
          {
            title: "时长",
            dataIndex: "durationSec",
            width: 90,
            render: (value: number) => formatDuration(value),
          },
          {
            title: "大小",
            dataIndex: "sizeBytes",
            width: 100,
            render: (value: number) => formatBytes(value),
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
            width: 160,
            render: (_, asset) => (
              <Space size={4}>
                <Button
                  type="link"
                  size="small"
                  icon={asset.type === "DOC" ? <FileTextOutlined /> : <PlayCircleOutlined />}
                  onClick={() => handlePlay(asset)}
                >
                  {asset.type === "DOC" ? "打开" : "播放"}
                </Button>
                {canManage ? (
                  <Button
                    type="link"
                    size="small"
                    danger
                    icon={<DeleteOutlined />}
                    onClick={() => handleDelete(asset)}
                  >
                    删除
                  </Button>
                ) : null}
              </Space>
            ),
          },
        ]}
      />

      <Modal
        title="上传资源"
        open={uploadOpen}
        confirmLoading={uploading}
        onOk={handleUpload}
        onCancel={() => setUploadOpen(false)}
        okText="上传"
        okButtonProps={{ disabled: !file }}
        destroyOnHidden
      >
        <Space orientation="vertical" size={12} style={{ width: "100%" }}>
          <div>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              选择文件
            </Typography.Text>
            <div style={{ marginTop: 6 }}>
              <Upload
                beforeUpload={handlePick}
                maxCount={1}
                showUploadList={false}
                accept="video/*,audio/*,.pdf,.ppt,.pptx,.doc,.docx"
              >
                <Button icon={<CloudUploadOutlined />}>选择本地文件</Button>
              </Upload>
            </div>
            {file ? (
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                已选：{file.name}（{formatBytes(file.size)}）
              </Typography.Text>
            ) : (
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                支持 mp4/mov/mp3/pdf/ppt/pptx/doc，单文件 ≤ 200MB
              </Typography.Text>
            )}
            {uploading ? <Progress percent={progress} size="small" /> : null}
          </div>
          <div>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              标题
            </Typography.Text>
            <Input
              style={{ marginTop: 6 }}
              placeholder="默认取文件名，可修改"
              value={meta.title}
              onChange={(event) => setMeta({ ...meta, title: event.target.value })}
            />
          </div>
          <Space size={12} style={{ display: "flex" }}>
            <div style={{ flex: 1 }}>
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                类型
              </Typography.Text>
              <Select<AssetType>
                style={{ width: "100%", marginTop: 6 }}
                value={meta.type}
                onChange={(value) => setMeta({ ...meta, type: value })}
                options={Object.entries(TYPE_LABELS).map(([value, label]) => ({
                  value: value as AssetType,
                  label,
                }))}
              />
            </div>
            <div style={{ flex: 1 }}>
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                时长（秒，自动识别）
              </Typography.Text>
              <InputNumber
                style={{ width: "100%", marginTop: 6 }}
                min={0}
                value={meta.durationSec}
                onChange={(value) => setMeta({ ...meta, durationSec: value ?? 0 })}
              />
            </div>
          </Space>
        </Space>
      </Modal>

      <Modal
        title={preview ? `${preview.asset.title}` : "预览"}
        open={Boolean(preview)}
        footer={null}
        onCancel={() => setPreview(null)}
        width={preview?.token.type === "DOC" ? 900 : 760}
        destroyOnHidden
      >
        {preview?.token.type === "VIDEO" ? (
          // 资源库视频暂无字幕轨，接入字幕后补 <track kind="captions" />
          // oxlint-disable-next-line jsx-a11y/media-has-caption
          <video controls autoPlay style={{ width: "100%" }} src={preview.token.url} />
        ) : null}
        {preview?.token.type === "AUDIO" ? (
          // 音频暂无字幕轨
          // oxlint-disable-next-line jsx-a11y/media-has-caption
          <audio controls autoPlay style={{ width: "100%" }} src={preview.token.url} />
        ) : null}
        {preview?.token.type === "DOC" && isPdf ? (
          <iframe
            title={preview.asset.title}
            src={preview.token.url}
            style={{ width: "100%", height: "70vh", border: 0 }}
          />
        ) : null}
        {preview?.token.type === "DOC" && !isPdf ? (
          <Space orientation="vertical" size={8}>
            <Typography.Text type="secondary">
              PPT / Word 浏览器无法内嵌预览，请下载后用本地应用打开。
            </Typography.Text>
            <Button type="primary" href={preview.token.url} target="_blank">
              下载 / 打开文件
            </Button>
          </Space>
        ) : null}
        {preview ? (
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            签名地址有效期至 {new Date(preview.token.expiresAt * 1000).toLocaleString()}
            ，复制到其他浏览器或过期后访问会被拒绝。
          </Typography.Text>
        ) : null}
      </Modal>
    </>
  );
}
