import type {
  Asset,
  AssetType,
  PageData,
  PageQuery,
  PlayToken,
  UploadCompletePayload,
  UploadInit,
} from "@/types/domain";
import { API_BASE_URL, ApiError, currentAccessToken, request } from "./client";

/** 资源库（对应后端 /api/v1/assets） */

export function listAssets(
  params: PageQuery & { type?: AssetType | "" },
): Promise<PageData<Asset>> {
  const query = new URLSearchParams();
  query.set("pageNum", String(params.pageNum ?? 1));
  query.set("pageSize", String(params.pageSize ?? 20));
  if (params.type) query.set("type", params.type);
  if (params.keyword) query.set("keyword", params.keyword);
  return request<PageData<Asset>>(`/assets?${query.toString()}`);
}

export function initUpload(
  fileName: string,
  type: AssetType,
  sizeBytes: number,
): Promise<UploadInit> {
  return request<UploadInit>("/assets/upload/init", {
    method: "POST",
    body: { fileName, type, sizeBytes },
  });
}

export function completeUpload(payload: UploadCompletePayload): Promise<Asset> {
  return request<Asset>("/assets/upload/complete", { method: "POST", body: payload });
}

export function getPlayToken(assetId: number): Promise<PlayToken> {
  return request<PlayToken>(`/assets/${assetId}/play-token`);
}

export function deleteAsset(assetId: number): Promise<void> {
  return request<void>(`/assets/${assetId}`, { method: "DELETE" });
}

/**
 * 真实文件上传（multipart + 进度）。
 * 用 XHR 而不是 fetch：需要 upload.onprogress；仍属 network 层，页面不直接发请求。
 */
export function uploadFile(
  file: File,
  meta: { title: string; type: AssetType; durationSec: number },
  onProgress?: (percent: number) => void,
): Promise<Asset> {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    form.append("file", file);
    form.append("title", meta.title);
    form.append("type", meta.type);
    form.append("durationSec", String(meta.durationSec));

    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${API_BASE_URL}/assets/upload/file`);
    const token = currentAccessToken();
    if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };
    xhr.onerror = () =>
      reject(new ApiError("上传失败，请检查网络后重试", { code: 0, retryable: true }));
    xhr.onload = () => {
      try {
        const payload = JSON.parse(xhr.responseText) as {
          code: number;
          message: string;
          errorKey?: string;
          requestId?: string;
          data: Asset;
        };
        if (xhr.status >= 400 || payload.code !== 0) {
          reject(
            new ApiError(payload.message || `上传失败（HTTP ${xhr.status}）`, {
              code: payload.code ?? xhr.status,
              errorKey: payload.errorKey,
              requestId: payload.requestId,
              httpStatus: xhr.status,
            }),
          );
          return;
        }
        resolve(payload.data);
      } catch {
        reject(new ApiError("上传响应解析失败", { code: 0 }));
      }
    };
    xhr.send(form);
  });
}
