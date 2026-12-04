package com.narwal.learn.content.service;

import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.narwal.learn.common.api.ErrorCode;
import com.narwal.learn.common.exception.BizException;
import com.narwal.learn.common.port.CoursePublishPort;
import com.narwal.learn.common.security.UserContext;
import com.narwal.learn.common.tenant.TenantContext;
import com.narwal.learn.content.api.ContentQueryService;
import com.narwal.learn.content.entity.Course;
import com.narwal.learn.content.entity.CourseChapter;
import com.narwal.learn.content.entity.CourseItem;
import com.narwal.learn.content.entity.CourseVersion;
import com.narwal.learn.content.entity.ResAsset;
import com.narwal.learn.content.mapper.CourseChapterMapper;
import com.narwal.learn.content.mapper.CourseItemMapper;
import com.narwal.learn.content.mapper.CourseMapper;
import com.narwal.learn.content.mapper.CourseVersionMapper;
import com.narwal.learn.content.mapper.ResAssetMapper;
import org.springframework.context.annotation.Lazy;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * 课程与版本（ADR-02 发布即冻结 / BR-01 快照基础）。
 * 编辑已发布课程 → 自动生成新的 DRAFT 版本，已发布版本永不被改写。
 */
@Service
public class CourseService implements ContentQueryService {

    private final CourseMapper courseMapper;
    private final CourseVersionMapper versionMapper;
    private final CourseChapterMapper chapterMapper;
    private final CourseItemMapper itemMapper;
    private final ResAssetMapper assetMapper;
    private final CoursePublishPort coursePublishPort;

    public CourseService(CourseMapper courseMapper, CourseVersionMapper versionMapper,
                         CourseChapterMapper chapterMapper, CourseItemMapper itemMapper, ResAssetMapper assetMapper,
                         @Lazy CoursePublishPort coursePublishPort) {
        this.courseMapper = courseMapper;
        this.versionMapper = versionMapper;
        this.chapterMapper = chapterMapper;
        this.itemMapper = itemMapper;
        this.assetMapper = assetMapper;
        this.coursePublishPort = coursePublishPort;
    }

    public IPage<Course> page(String keyword, String status, long pageNum, long pageSize) {
        return courseMapper.selectPage(new Page<>(pageNum, pageSize), Wrappers.<Course>lambdaQuery()
                .like(keyword != null && !keyword.isBlank(), Course::getTitle, keyword)
                .eq(status != null && !status.isBlank(), Course::getStatus, status)
                .orderByDesc(Course::getId));
    }

    public CourseDetail detail(Long courseId) {
        Course course = requireCourse(courseId);
        CourseVersion latest = course.getLatestVersionId() == null ? null
                : versionMapper.selectById(course.getLatestVersionId());
        List<ChapterDetail> chapters = new ArrayList<>();
        if (latest != null) {
            List<CourseChapter> chapterEntities = chapterMapper.selectList(Wrappers.<CourseChapter>lambdaQuery()
                    .eq(CourseChapter::getCourseVersionId, latest.getId())
                    .orderByAsc(CourseChapter::getSortNo));
            List<CourseItem> items = itemMapper.selectList(Wrappers.<CourseItem>lambdaQuery()
                    .eq(CourseItem::getCourseVersionId, latest.getId()));
            Map<Long, List<CourseItem>> byChapter = items.stream()
                    .filter(item -> item.getChapterId() != null)
                    .collect(Collectors.groupingBy(CourseItem::getChapterId));
            for (CourseChapter chapter : chapterEntities) {
                List<ChapterItem> chapterItems = byChapter.getOrDefault(chapter.getId(), List.of()).stream()
                        .sorted(Comparator.comparingInt(item -> item.getSortNo() == null ? 0 : item.getSortNo()))
                        .map(item -> new ChapterItem(item.getId(), item.getTitle(), item.getAssetId(),
                                item.getDurationSec(),
                                item.getRequired() != null && item.getRequired() == 1,
                                item.getContentHtml()))
                        .toList();
                chapters.add(new ChapterDetail(chapter.getId(), chapter.getTitle(), chapter.getDescription(),
                        chapter.getSortNo(), chapterItems));
            }
        }
        return new CourseDetail(course, latest, chapters);
    }

    /** 学员端课程目录：仅已发布课程（PC 首页「课程」区） */
    public List<MyCourseView> listPublished() {
        List<Course> courses = courseMapper.selectList(Wrappers.<Course>lambdaQuery()
                .eq(Course::getStatus, "PUBLISHED")
                .orderByDesc(Course::getId));
        List<MyCourseView> views = new ArrayList<>();
        for (Course course : courses) {
            if (course.getLatestVersionId() == null) {
                continue;
            }
            CourseVersion version = versionMapper.selectById(course.getLatestVersionId());
            if (version == null) {
                continue;
            }
            views.add(new MyCourseView(course.getId(), course.getTitle(), course.getCategory(),
                    version.getId(), version.getItemCount(), version.getTotalMinutes(),
                    (int) (course.getId() % 5)));
        }
        return views;
    }

    /** 学员端课程详情（含大纲），用于首页课程卡片预览 */
    public MyCourseDetail publishedDetail(Long courseId) {
        Course course = requireCourse(courseId);
        if (!"PUBLISHED".equals(course.getStatus()) || course.getLatestVersionId() == null) {
            throw new BizException(ErrorCode.CONTENT_OFFLINE, "课程未发布或已下架");
        }
        CourseVersion version = versionMapper.selectById(course.getLatestVersionId());
        CourseOutline outline = outline(version.getId());
        List<MyCourseItem> itemViews = outline.items().stream()
                .map(item -> new MyCourseItem(item.itemId(), item.title(), item.itemType(),
                        item.durationSec(), item.required()))
                .toList();
        return new MyCourseDetail(course.getId(), course.getTitle(), course.getCategory(),
                version.getId(), version.getItemCount(), version.getTotalMinutes(), itemViews);
    }

    public record MyCourseView(Long id, String title, String category, Long versionId,
                               int itemCount, int totalMinutes, int coverSeed) {
    }

    public record MyCourseItem(Long itemId, String title, String itemType, int durationSec, boolean required) {
    }

    public record MyCourseDetail(Long id, String title, String category, Long versionId,
                                 int itemCount, int totalMinutes, List<MyCourseItem> items) {
    }

    public record ChapterItem(Long id, String title, Long assetId, Integer durationSec, Boolean required,
                              String contentHtml) {
    }

    public record ChapterDetail(Long id, String title, String description, Integer sortNo,
                                List<ChapterItem> items) {
    }

    public record CourseDetail(Course course, CourseVersion latestVersion, List<ChapterDetail> chapters) {
    }

    @Transactional
    public Course create(String title, String category, Integer passMode, Integer stageUnlock,
                         String displayStyle, String resourceCategory, List<ChapterDto> chapters) {
        Course course = new Course();
        course.setTenantId(TenantContext.get());
        course.setTitle(title);
        course.setCategory(category);
        course.setStatus("DRAFT");
        course.setPassMode(passMode == null ? 0 : passMode);
        course.setStageUnlock(stageUnlock == null ? 0 : stageUnlock);
        course.setDisplayStyle(displayStyle == null ? "LIST" : displayStyle);
        course.setResourceCategory(resourceCategory);
        course.setCreatedBy(currentAccountId());
        course.setCreatedAt(LocalDateTime.now());
        course.setUpdatedAt(LocalDateTime.now());
        courseMapper.insert(course);

        CourseVersion version = newVersion(course.getId(), 1);
        versionMapper.insert(version);
        writeStructure(version.getId(), chapters);

        Course update = new Course();
        update.setId(course.getId());
        update.setLatestVersionId(version.getId());
        courseMapper.updateById(update);
        course.setLatestVersionId(version.getId());
        return course;
    }

    /**
     * 编辑课程：最新版本是 DRAFT 则原地替换，是 PUBLISHED 则新建 DRAFT 版本。
     * 已发布版本内容不可修改（FR-CRS-04）。
     */
    @Transactional
    public CourseVersion edit(Long courseId, String title, String category, Integer passMode,
                              Integer stageUnlock, String displayStyle, String resourceCategory,
                              List<ChapterDto> chapters) {
        Course course = requireCourse(courseId);
        if ("OFFLINE".equals(course.getStatus())) {
            throw new BizException(ErrorCode.STATE_CONFLICT, "课程已下架，请先重新上架");
        }
        CourseVersion latest = versionMapper.selectOne(Wrappers.<CourseVersion>lambdaQuery()
                .eq(CourseVersion::getCourseId, courseId)
                .orderByDesc(CourseVersion::getVersionNo)
                .last("limit 1"));
        CourseVersion target;
        if (latest != null && "DRAFT".equals(latest.getStatus())) {
            target = latest;
            chapterMapper.delete(Wrappers.<CourseChapter>lambdaQuery()
                    .eq(CourseChapter::getCourseVersionId, target.getId()));
            itemMapper.delete(Wrappers.<CourseItem>lambdaQuery()
                    .eq(CourseItem::getCourseVersionId, target.getId()));
        } else {
            int nextNo = latest == null ? 1 : latest.getVersionNo() + 1;
            target = newVersion(courseId, nextNo);
            versionMapper.insert(target);
        }
        writeStructure(target.getId(), chapters);

        Course update = new Course();
        update.setId(courseId);
        update.setTitle(title);
        update.setCategory(category);
        if (passMode != null) {
            update.setPassMode(passMode);
        }
        if (stageUnlock != null) {
            update.setStageUnlock(stageUnlock);
        }
        if (displayStyle != null) {
            update.setDisplayStyle(displayStyle);
        }
        update.setResourceCategory(resourceCategory);
        update.setLatestVersionId(target.getId());
        update.setUpdatedAt(LocalDateTime.now());
        courseMapper.updateById(update);
        return target;
    }

    /**
     * 发布并指定学员对象：组织（DEPT）或个人（USER）。
     * 发布动作 + 任务下发在同一事务内，任一步失败整体回滚。
     */
    @Transactional
    public PublishWithTargetsResult publishWithTargets(Long courseId, String projectName,
                                                       LocalDateTime deadlineAt,
                                                       List<CoursePublishPort.Target> targets,
                                                       Long taskId) {
        // 变更范围时项目可能已发布且没有新草稿，此时沿用当前发布版本
        CourseVersion version = taskId != null ? publishOrCurrent(courseId) : publish(courseId);
        LocalDateTime deadline = deadlineAt == null ? LocalDateTime.now().plusDays(30) : deadlineAt;
        String name = projectName == null || projectName.isBlank()
                ? requireCourse(courseId).getTitle()
                : projectName;
        if (taskId != null) {
            // 变更已发布范围：更新原任务对象并同步实例
            CoursePublishPort.ScopeChange change =
                    coursePublishPort.updateScope(courseId, taskId, name, deadline, targets);
            return new PublishWithTargetsResult(version, change.total(), change.added(), change.removed());
        }
        int assigned = coursePublishPort.publishToLearners(courseId, name, deadline, targets);
        return new PublishWithTargetsResult(version, assigned, assigned, 0);
    }

    public record PublishWithTargetsResult(CourseVersion version, int assignedCount,
                                           int addedCount, int removedCount) {
    }

    /** 有草稿则发布，没有则返回当前发布版本（用于仅变更发布范围） */
    private CourseVersion publishOrCurrent(Long courseId) {
        CourseVersion draft = versionMapper.selectOne(Wrappers.<CourseVersion>lambdaQuery()
                .eq(CourseVersion::getCourseId, courseId)
                .eq(CourseVersion::getStatus, "DRAFT")
                .orderByDesc(CourseVersion::getVersionNo)
                .last("limit 1"));
        if (draft != null) {
            return publish(courseId);
        }
        Course course = requireCourse(courseId);
        CourseVersion current = course.getLatestVersionId() == null ? null
                : versionMapper.selectById(course.getLatestVersionId());
        if (current == null) {
            throw new BizException(ErrorCode.STATE_CONFLICT, "学习项目尚未发布");
        }
        return current;
    }

    /** 发布：DRAFT → PUBLISHED，旧发布版本归档；发布后内容冻结 */
    @Transactional
    public CourseVersion publish(Long courseId) {
        Course course = requireCourse(courseId);
        CourseVersion draft = versionMapper.selectOne(Wrappers.<CourseVersion>lambdaQuery()
                .eq(CourseVersion::getCourseId, courseId)
                .eq(CourseVersion::getStatus, "DRAFT")
                .orderByDesc(CourseVersion::getVersionNo)
                .last("limit 1"));
        if (draft == null) {
            throw new BizException(ErrorCode.STATE_CONFLICT, "没有待发布的草稿版本");
        }
        List<CourseItem> items = itemMapper.selectList(Wrappers.<CourseItem>lambdaQuery()
                .eq(CourseItem::getCourseVersionId, draft.getId()));
        if (items.isEmpty()) {
            throw new BizException(ErrorCode.BAD_REQUEST, "课程内容为空，不能发布");
        }
        int totalSec = items.stream().mapToInt(i -> i.getDurationSec() == null ? 0 : i.getDurationSec()).sum();

        versionMapper.update(null, Wrappers.<CourseVersion>lambdaUpdate()
                .eq(CourseVersion::getCourseId, courseId)
                .eq(CourseVersion::getStatus, "PUBLISHED")
                .set(CourseVersion::getStatus, "ARCHIVED"));

        CourseVersion update = new CourseVersion();
        update.setId(draft.getId());
        update.setStatus("PUBLISHED");
        update.setPublishedAt(LocalDateTime.now());
        update.setItemCount(items.size());
        update.setTotalMinutes((totalSec + 59) / 60);
        versionMapper.updateById(update);

        Course courseUpdate = new Course();
        courseUpdate.setId(courseId);
        courseUpdate.setStatus("PUBLISHED");
        courseUpdate.setLatestVersionId(draft.getId());
        courseUpdate.setUpdatedAt(LocalDateTime.now());
        courseMapper.updateById(courseUpdate);
        return update;
    }

    /** 下架：不再可被新任务引用，已下发任务按快照继续（FR-CRS-05） */
    public void offline(Long courseId) {
        Course course = requireCourse(courseId);
        Course update = new Course();
        update.setId(course.getId());
        update.setStatus("OFFLINE");
        update.setUpdatedAt(LocalDateTime.now());
        courseMapper.updateById(update);
    }

    /** 复制课程：生成新课程与独立版本，后续修改互不影响（FR-CRS-06） */
    @Transactional
    public Course copy(Long courseId) {
        Course source = requireCourse(courseId);
        Course copy = new Course();
        copy.setTenantId(TenantContext.get());
        copy.setTitle(source.getTitle() + "（副本）");
        copy.setCategory(source.getCategory());
        copy.setStatus("DRAFT");
        copy.setCreatedBy(currentAccountId());
        copy.setCreatedAt(LocalDateTime.now());
        copy.setUpdatedAt(LocalDateTime.now());
        courseMapper.insert(copy);

        CourseVersion sourceVersion = source.getLatestVersionId() == null ? null
                : versionMapper.selectById(source.getLatestVersionId());
        CourseVersion version = newVersion(copy.getId(), 1);
        versionMapper.insert(version);

        if (sourceVersion != null) {
            List<CourseItem> items = itemMapper.selectList(Wrappers.<CourseItem>lambdaQuery()
                    .eq(CourseItem::getCourseVersionId, sourceVersion.getId())
                    .orderByAsc(CourseItem::getSortNo));
            for (CourseItem item : items) {
                CourseItem clone = new CourseItem();
                clone.setCourseVersionId(version.getId());
                clone.setChapterId(null);
                clone.setTitle(item.getTitle());
                clone.setAssetId(item.getAssetId());
                clone.setContentHtml(item.getContentHtml());
                clone.setRequired(item.getRequired());
                clone.setDurationSec(item.getDurationSec());
                clone.setSortNo(item.getSortNo());
                itemMapper.insert(clone);
            }
        }
        Course update = new Course();
        update.setId(copy.getId());
        update.setLatestVersionId(version.getId());
        courseMapper.updateById(update);
        copy.setLatestVersionId(version.getId());
        return copy;
    }

    public List<CourseVersion> versions(Long courseId) {
        return versionMapper.selectList(Wrappers.<CourseVersion>lambdaQuery()
                .eq(CourseVersion::getCourseId, courseId)
                .orderByDesc(CourseVersion::getVersionNo));
    }

    @Override
    public Long latestPublishedVersionId(Long courseId) {
        CourseVersion version = versionMapper.selectOne(Wrappers.<CourseVersion>lambdaQuery()
                .eq(CourseVersion::getCourseId, courseId)
                .eq(CourseVersion::getStatus, "PUBLISHED")
                .orderByDesc(CourseVersion::getVersionNo)
                .last("limit 1"));
        return version == null ? null : version.getId();
    }

    @Override
    public List<ContentText> contentTexts(Long courseId, List<Long> assetIds) {
        List<ContentText> result = new ArrayList<>();
        if (courseId != null) {
            Course course = requireCourse(courseId);
            Long versionId = course.getLatestVersionId() != null
                    ? course.getLatestVersionId()
                    : latestPublishedVersionId(courseId);
            if (versionId != null) {
                List<CourseItem> items = itemMapper.selectList(Wrappers.<CourseItem>lambdaQuery()
                        .eq(CourseItem::getCourseVersionId, versionId)
                        .orderByAsc(CourseItem::getSortNo));
                for (CourseItem item : items) {
                    String text = stripHtml(item.getContentHtml());
                    if (text.isBlank()) {
                        ResAsset asset = item.getAssetId() == null ? null : assetMapper.selectById(item.getAssetId());
                        text = asset == null ? "" : "本节内容围绕「" + asset.getTitle() + "」展开";
                    }
                    result.add(new ContentText(item.getAssetId(), item.getTitle(),
                            course.getCategory(), text));
                }
            }
        }
        if (assetIds != null && !assetIds.isEmpty()) {
            List<ResAsset> assets = assetMapper.selectBatchIds(assetIds);
            for (ResAsset asset : assets) {
                result.add(new ContentText(asset.getId(), asset.getTitle(), null,
                        "本资源主题为「" + asset.getTitle() + "」，属于" + asset.getType() + "类型学习材料"));
            }
        }
        return result;
    }

    private String stripHtml(String html) {
        if (html == null || html.isBlank()) {
            return "";
        }
        return html.replaceAll("<[^>]+>", " ")
                .replace("&nbsp;", " ")
                .replace("&amp;", "&")
                .replaceAll("\\s+", " ")
                .trim();
    }

    @Override
    public CourseOutline outline(Long courseVersionId) {
        CourseVersion version = versionMapper.selectById(courseVersionId);
        if (version == null) {
            throw new BizException(ErrorCode.NOT_FOUND, "课程版本不存在");
        }
        Course course = courseMapper.selectById(version.getCourseId());
        List<CourseItem> items = itemMapper.selectList(Wrappers.<CourseItem>lambdaQuery()
                .eq(CourseItem::getCourseVersionId, courseVersionId)
                .orderByAsc(CourseItem::getSortNo));
        List<Long> assetIds = items.stream().map(CourseItem::getAssetId).filter(java.util.Objects::nonNull).toList();
        Map<Long, ResAsset> assets = assetIds.isEmpty() ? Map.of()
                : assetMapper.selectBatchIds(assetIds).stream().collect(Collectors.toMap(ResAsset::getId, a -> a));
        List<OutlineItem> outlineItems = new ArrayList<>();
        for (CourseItem item : items) {
            ResAsset asset = item.getAssetId() == null ? null : assets.get(item.getAssetId());
            outlineItems.add(new OutlineItem(item.getId(), item.getTitle(),
                    item.getDurationSec() == null ? 0 : item.getDurationSec(),
                    item.getRequired() != null && item.getRequired() == 1,
                    item.getAssetId(),
                    asset == null ? "IMAGE_TEXT" : asset.getType()));
        }
        return new CourseOutline(version.getId(), version.getCourseId(),
                course == null ? "" : course.getTitle(),
                outlineItems.size(),
                version.getTotalMinutes() == null ? 0 : version.getTotalMinutes(),
                outlineItems);
    }

    private void writeStructure(Long courseVersionId, List<ChapterDto> chapters) {
        if (chapters == null) {
            return;
        }
        int sort = 0;
        for (ChapterDto chapter : chapters) {
            insertChapter(courseVersionId, null, chapter, sort++, 1);
        }
    }

    /** 章节最多 3 级（FR-CRS-01） */
    private void insertChapter(Long courseVersionId, Long parentId, ChapterDto chapter, int sortNo, int depth) {
        if (depth > 3) {
            throw new BizException(ErrorCode.BAD_REQUEST, "章节层级不能超过 3 级");
        }
        CourseChapter entity = new CourseChapter();
        entity.setCourseVersionId(courseVersionId);
        entity.setParentId(parentId);
        entity.setTitle(chapter.title());
        entity.setDescription(chapter.description());
        entity.setSortNo(sortNo);
        chapterMapper.insert(entity);

        if (chapter.items() != null) {
            int itemSort = 0;
            for (ItemDto item : chapter.items()) {
                CourseItem itemEntity = new CourseItem();
                itemEntity.setCourseVersionId(courseVersionId);
                itemEntity.setChapterId(entity.getId());
                itemEntity.setTitle(item.title());
                itemEntity.setAssetId(item.assetId());
                itemEntity.setContentHtml(item.contentHtml());
                itemEntity.setRequired(item.required() == null || item.required() ? 1 : 0);
                itemEntity.setDurationSec(item.durationSec() == null ? 0 : item.durationSec());
                itemEntity.setSortNo(itemSort++);
                itemMapper.insert(itemEntity);
            }
        }
        if (chapter.children() != null) {
            int childSort = 0;
            for (ChapterDto child : chapter.children()) {
                insertChapter(courseVersionId, entity.getId(), child, childSort++, depth + 1);
            }
        }
    }

    private CourseVersion newVersion(Long courseId, int versionNo) {
        CourseVersion version = new CourseVersion();
        version.setTenantId(TenantContext.get());
        version.setCourseId(courseId);
        version.setVersionNo(versionNo);
        version.setStatus("DRAFT");
        version.setTotalMinutes(0);
        version.setItemCount(0);
        version.setCreatedAt(LocalDateTime.now());
        return version;
    }

    private Course requireCourse(Long courseId) {
        Course course = courseMapper.selectById(courseId);
        if (course == null) {
            throw new BizException(ErrorCode.NOT_FOUND, "课程不存在");
        }
        return course;
    }

    private Long currentAccountId() {
        return UserContext.get() == null ? null : UserContext.get().accountId();
    }

    public record ChapterDto(String title, String description, List<ItemDto> items,
                             List<ChapterDto> children) {
    }

    public record ItemDto(String title, Long assetId, String contentHtml, Boolean required, Integer durationSec) {
    }
}
