package com.narwal.learn.org.api;

import java.util.Collection;
import java.util.List;
import java.util.Set;

/**
 * 组织查询能力（跨模块唯一入口）。
 * 方案 3.2 规定：跨模块调用只走 application 层接口，禁止直接引用其他模块 Mapper。
 */
public interface OrgQueryService {

    /** 下发对象展开：部门含子部门、标签、指定用户，返回去重后的账号 ID */
    Set<Long> expandUserIds(String targetType, Long targetId);

    List<AccountBrief> listBriefs(Collection<Long> accountIds);

    AccountBrief getBrief(Long accountId);

    /** 仅通知通道内部使用（短信下发），禁止出现在日志与响应体 */
    String mobileOf(Long accountId);

    record AccountBrief(Long id, String name, String type, String status, String mobileMasked, Long deptId) {
    }
}
