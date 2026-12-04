package com.narwal.learn.content.service;

import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.narwal.learn.common.api.ErrorCode;
import com.narwal.learn.common.exception.BizException;
import com.narwal.learn.common.security.UserContext;
import com.narwal.learn.common.tenant.TenantContext;
import com.narwal.learn.common.util.Ulid;
import com.narwal.learn.content.entity.Course;
import com.narwal.learn.content.entity.CourseItem;
import com.narwal.learn.content.entity.CourseVersion;
import com.narwal.learn.content.entity.ResAsset;
import com.narwal.learn.content.mapper.CourseItemMapper;
import com.narwal.learn.content.mapper.CourseMapper;
import com.narwal.learn.content.mapper.CourseVersionMapper;
import com.narwal.learn.content.mapper.ResAssetMapper;
import com.narwal.learn.infra.cache.CacheStore;
import com.narwal.learn.infra.storage.StorageService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.List;

/**
 * 资源库（FR-RES-01~07）：
 * 分片上传初始化 → 完成落库 → 转码状态机（一期同步置 READY，Worker 接入点已隔离）→ 签名播放地址。
 */
@Service
public class AssetService {

    private static final Duration UPLOAD_TTL = Duration.ofHours(24);

    private final ResAssetMapper assetMapper;
    private final CourseItemMapper itemMapper;
    private final CourseVersionMapper versionMapper;
    private final CourseMapper courseMapper;
    private final StorageService storageService;
    private final CacheStore cacheStore;
    private final Duration playTokenTtl;

    public AssetService(ResAssetMapper assetMapper, CourseItemMapper itemMapper, CourseVersionMapper versionMapper,
                        CourseMapper courseMapper, StorageService storageService, CacheStore cacheStore,
                        @Value("${learn.storage.play-token-ttl:2h}") Duration playTokenTtl) {
        this.assetMapper = assetMapper;
        this.itemMapper = itemMapper;
        this.versionMapper = versionMapper;
        this.courseMapper = courseMapper;
        this.storageService = storageService;
        this.cacheStore = cacheStore;
        this.playTokenTtl = playTokenTtl;
    }

    public IPage<ResAsset> page(String type, String keyword, long pageNum, long pageSize) {
        return assetMapper.selectPage(new Page<>(pageNum, pageSize), Wrappers.<ResAsset>lambdaQuery()
                .eq(type != null && !type.isBlank(), ResAsset::getType, type)
                .like(keyword != null && !keyword.isBlank(), ResAsset::getTitle, keyword)
                .orderByDesc(ResAsset::getId));
    }

    /** 分片上传初始化：返回 uploadId 与预签名直传地址（不过应用服务器） */
    public UploadInit initUpload(String fileName, String type, long sizeBytes) {
        if (sizeBytes > 4L * 1024 * 1024 * 1024) {
            throw new BizException(ErrorCode.BAD_REQUEST, "单文件不能超过 4GB");
        }
        String uploadId = Ulid.next();
        String objectKey = "assets/%d/%s/%s".formatted(TenantContext.get(), uploadId, fileName);
        cacheStore.set("upload:" + uploadId, objectKey, UPLOAD_TTL);
        String putUrl = storageService.presignedPutUrl(objectKey, UPLOAD_TTL);
        return new UploadInit(uploadId, objectKey, putUrl, type);
    }

    public ResAsset completeUpload(String uploadId, String title, String type, Integer durationSec,
                                   Long sizeBytes, String coverUrl) {
        String objectKey = cacheStore.get("upload:" + uploadId);
        if (objectKey == null) {
            throw new BizException(ErrorCode.NOT_FOUND, "上传会话不存在或已过期");
        }
        ResAsset asset = new ResAsset();
        asset.setTenantId(TenantContext.get());
        asset.setTitle(title);
        asset.setType(type == null ? "VIDEO" : type);
        asset.setDurationSec(durationSec == null ? 0 : durationSec);
        asset.setSizeBytes(sizeBytes == null ? 0 : sizeBytes);
        asset.setCoverUrl(coverUrl);
        asset.setObjectKey(objectKey);
        asset.setStatus("READY");
        asset.setPlayUrlTemplate("/api/v1/assets/{id}/play-token");
        asset.setCreatedBy(UserContext.get() == null ? null : UserContext.get().accountId());
        asset.setCreatedAt(LocalDateTime.now());
        asset.setUpdatedAt(LocalDateTime.now());
        assetMapper.insert(asset);
        cacheStore.delete("upload:" + uploadId);
        return asset;
    }

    /**
     * 真实文件上传（本地存储版）：应用侧落盘后直接置 READY。
     * 生产替换为「客户端直传对象存储 + 回调 complete」，接口形态不变。
     */
    public ResAsset uploadFile(String title, String type, Integer durationSec, String fileName, byte[] content) {
        if (content == null || content.length == 0) {
            throw new BizException(ErrorCode.BAD_REQUEST, "文件内容为空");
        }
        if (content.length > 200L * 1024 * 1024) {
            throw new BizException(ErrorCode.BAD_REQUEST, "单文件不能超过 200MB");
        }
        String safeName = fileName == null ? "file" : fileName.replaceAll("[\\\\/:*?\"<>|]", "_");
        String objectKey = "assets/%d/%s/%s".formatted(TenantContext.get(), Ulid.next(), safeName);
        storageService.store(objectKey, content);

        ResAsset asset = new ResAsset();
        asset.setTenantId(TenantContext.get());
        asset.setTitle(title == null || title.isBlank() ? safeName : title);
        asset.setType(type == null ? "VIDEO" : type);
        asset.setDurationSec(durationSec == null ? 0 : durationSec);
        asset.setSizeBytes((long) content.length);
        asset.setObjectKey(objectKey);
        asset.setStatus("READY");
        asset.setPlayUrlTemplate("/api/v1/assets/{id}/play-token");
        asset.setCreatedBy(UserContext.get() == null ? null : UserContext.get().accountId());
        asset.setCreatedAt(LocalDateTime.now());
        asset.setUpdatedAt(LocalDateTime.now());
        assetMapper.insert(asset);
        return asset;
    }

    /** 播放地址签名：有效期默认 2 小时，绑定用户（FR-RES-07） */
    public PlayToken playToken(Long assetId) {
        ResAsset asset = assetMapper.selectById(assetId);
        if (asset == null) {
            throw new BizException(ErrorCode.NOT_FOUND, "资源不存在");
        }
        if (!"READY".equals(asset.getStatus())) {
            throw new BizException(ErrorCode.STATE_CONFLICT, "资源尚未就绪");
        }
        String userRef = String.valueOf(UserContext.accountId());
        String url = storageService.signedPlayUrl(asset.getObjectKey(), playTokenTtl, userRef);
        return new PlayToken(asset.getId(), asset.getType(), url,
                System.currentTimeMillis() / 1000 + playTokenTtl.toSeconds(),
                asset.getDurationSec());
    }

    /** 引用保护：被课程引用的资源不可删除（FR-RES-06） */
    public void delete(Long assetId) {
        List<CourseItem> items = itemMapper.selectList(Wrappers.<CourseItem>lambdaQuery()
                .eq(CourseItem::getAssetId, assetId));
        if (!items.isEmpty()) {
            List<Long> versionIds = items.stream().map(CourseItem::getCourseVersionId).distinct().toList();
            List<Long> courseIds = versionMapper.selectBatchIds(versionIds).stream()
                    .map(CourseVersion::getCourseId).distinct().toList();
            List<String> titles = courseIds.isEmpty() ? List.of()
                    : courseMapper.selectBatchIds(courseIds).stream().map(Course::getTitle).toList();
            throw new BizException(ErrorCode.ASSET_IN_USE,
                    "被 %d 门课程引用，不可删除".formatted(titles.size()), titles);
        }
        assetMapper.deleteById(assetId);
    }

    public record UploadInit(String uploadId, String objectKey, String uploadUrl, String type) {
    }

    public record PlayToken(Long assetId, String type, String url, long expiresAt, int durationSec) {
    }
}
