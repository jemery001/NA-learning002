package com.narwal.learn.content.controller;

import com.baomidou.mybatisplus.core.metadata.IPage;
import com.narwal.learn.common.api.PageResult;
import com.narwal.learn.common.api.Result;
import com.narwal.learn.common.security.RequirePerm;
import com.narwal.learn.content.entity.ResAsset;
import com.narwal.learn.content.service.AssetService;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;

/** 资源库接口（方案设计 6.2）。 */
@RestController
@RequestMapping("/api/v1/assets")
public class AssetController {

    private final AssetService assetService;

    public AssetController(AssetService assetService) {
        this.assetService = assetService;
    }

    @PostMapping("/upload/init")
    @RequirePerm("asset:manage")
    public Result<AssetService.UploadInit> initUpload(@RequestBody UploadInitRequest request) {
        return Result.ok(assetService.initUpload(request.fileName(), request.type(), request.sizeBytes()));
    }

    @PostMapping("/upload/complete")
    @RequirePerm("asset:manage")
    public Result<ResAsset> completeUpload(@RequestBody UploadCompleteRequest request) {
        return Result.ok(assetService.completeUpload(request.uploadId(), request.title(), request.type(),
                request.durationSec(), request.sizeBytes(), request.coverUrl()));
    }

    /** 真实文件上传（multipart），本地存储落盘后立即可播 */
    @PostMapping(value = "/upload/file", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @RequirePerm("asset:manage")
    public Result<ResAsset> uploadFile(@RequestPart("file") MultipartFile file,
                                       @RequestParam String title,
                                       @RequestParam(required = false) String type,
                                       @RequestParam(required = false) Integer durationSec) throws IOException {
        return Result.ok(assetService.uploadFile(title, type, durationSec,
                file.getOriginalFilename(), file.getBytes()));
    }

    @GetMapping
    public Result<PageResult<ResAsset>> page(@RequestParam(required = false) String type,
                                             @RequestParam(required = false) String keyword,
                                             @RequestParam(defaultValue = "1") long pageNum,
                                             @RequestParam(defaultValue = "20") long pageSize) {
        IPage<ResAsset> page = assetService.page(type, keyword, pageNum, pageSize);
        return Result.ok(PageResult.of(page.getRecords(), page.getTotal(), pageNum, pageSize));
    }

    @GetMapping("/{id}/play-token")
    public Result<AssetService.PlayToken> playToken(@PathVariable Long id) {
        return Result.ok(assetService.playToken(id));
    }

    @DeleteMapping("/{id}")
    @RequirePerm("asset:manage")
    public Result<Void> delete(@PathVariable Long id) {
        assetService.delete(id);
        return Result.ok();
    }

    public record UploadInitRequest(String fileName, String type, long sizeBytes) {
    }

    public record UploadCompleteRequest(String uploadId, String title, String type, Integer durationSec,
                                        Long sizeBytes, String coverUrl) {
    }
}
