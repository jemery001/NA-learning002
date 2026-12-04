import { useEffect, useMemo, useState } from "react";
import { Select, Space, Tag } from "antd";
import { assetApi } from "@/network";
import type { Asset } from "@/types/domain";
import { formatDuration } from "@/utils/format";

interface AssetSelectProps {
  value?: number | null;
  /** 第二个参数带出完整资源，便于自动填充标题与时长 */
  onChange?: (value: number | null, asset?: Asset) => void;
  placeholder?: string;
}

/** 资源选择器：课程内容项引用资源库（FR-CRS-01） */
export default function AssetSelect({
  value,
  onChange,
  placeholder = "选择资源库资源",
}: AssetSelectProps) {
  const [assets, setAssets] = useState<Asset[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    // 首次加载资源列表属于外部数据同步，非渲染派生状态
    // oxlint-disable-next-line react/set-state-in-effect
    setLoading(true);
    assetApi
      .listAssets({ pageNum: 1, pageSize: 50 })
      .then((data) => {
        if (!cancelled) setAssets(data.list ?? []);
      })
      .catch(() => {
        if (!cancelled) setAssets([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const options = useMemo(
    () =>
      assets.map((asset) => ({
        value: asset.id,
        label: `${asset.title}（${formatDuration(asset.durationSec)}）`,
        asset,
      })),
    [assets],
  );

  return (
    <Select<number | null>
      allowClear
      showSearch
      loading={loading}
      value={value ?? undefined}
      placeholder={placeholder}
      style={{ width: "100%" }}
      optionFilterProp="label"
      onChange={(next) =>
        onChange?.(
          next ?? null,
          assets.find((asset) => asset.id === next),
        )
      }
      options={options}
      optionRender={(option) => {
        const asset = (option.data as { asset?: Asset }).asset;
        return (
          <Space size={8}>
            <span>{option.label}</span>
            {asset ? <Tag>{asset.type}</Tag> : null}
          </Space>
        );
      }}
    />
  );
}
