package com.narwal.learn.org.service;

import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.narwal.learn.common.api.ErrorCode;
import com.narwal.learn.common.exception.BizException;
import com.narwal.learn.common.tenant.TenantContext;
import com.narwal.learn.common.util.Mask;
import com.narwal.learn.infra.jwt.JwtService;
import com.narwal.learn.org.api.OrgQueryService;
import com.narwal.learn.org.entity.Account;
import com.narwal.learn.org.entity.AuthIdentity;
import com.narwal.learn.org.entity.OrgDept;
import com.narwal.learn.org.entity.UserTagRel;
import com.narwal.learn.org.mapper.AccountMapper;
import com.narwal.learn.org.mapper.AuthIdentityMapper;
import com.narwal.learn.org.mapper.OrgDeptMapper;
import com.narwal.learn.org.mapper.UserTagRelMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

/**
 * 账号与身份管理（FR-ORG-01~06）。
 * 关键约束：手机号即外部人员唯一标识，改号由管理员操作，学员不可自助（防代学）。
 */
@Service
public class AccountService implements OrgQueryService {

    private final AccountMapper accountMapper;
    private final AuthIdentityMapper identityMapper;
    private final OrgDeptMapper deptMapper;
    private final UserTagRelMapper tagRelMapper;
    private final JwtService jwtService;

    public AccountService(AccountMapper accountMapper, AuthIdentityMapper identityMapper, OrgDeptMapper deptMapper,
                          UserTagRelMapper tagRelMapper, JwtService jwtService) {
        this.accountMapper = accountMapper;
        this.identityMapper = identityMapper;
        this.deptMapper = deptMapper;
        this.tagRelMapper = tagRelMapper;
        this.jwtService = jwtService;
    }

    public IPage<Account> search(String keyword, Long deptId, Long tagId, String status, long pageNum, long pageSize) {
        Set<Long> tagAccountIds = null;
        if (tagId != null) {
            tagAccountIds = tagRelMapper.selectList(Wrappers.<UserTagRel>lambdaQuery().eq(UserTagRel::getTagId, tagId))
                    .stream().map(UserTagRel::getAccountId).collect(Collectors.toSet());
            if (tagAccountIds.isEmpty()) {
                return new Page<>(pageNum, pageSize);
            }
        }
        var query = Wrappers.<Account>lambdaQuery()
                .eq(status != null && !status.isBlank(), Account::getStatus, status)
                .eq(deptId != null, Account::getDeptId, deptId)
                .in(tagAccountIds != null, Account::getId, tagAccountIds)
                .and(keyword != null && !keyword.isBlank(), w -> w
                        .like(Account::getName, keyword)
                        .or().like(Account::getUserNo, keyword)
                        .or().like(Account::getMobileMasked, keyword))
                .orderByDesc(Account::getId);
        return accountMapper.selectPage(new Page<>(pageNum, pageSize), query);
    }

    /** 轻量人员检索：供任务下发、学习项目发布选择「个人」使用（只返回必要字段） */
    public List<Account> options(String keyword) {
        return accountMapper.selectList(Wrappers.<Account>lambdaQuery()
                .eq(Account::getStatus, "ACTIVE")
                .and(keyword != null && !keyword.isBlank(),
                        wrapper -> wrapper.like(Account::getName, keyword).or().like(Account::getUserNo, keyword))
                .orderByAsc(Account::getId)
                .last("limit 50"));
    }

    public Account getAccount(Long accountId) {
        return accountMapper.selectById(accountId);
    }

    public Account findByIdentity(String identityType, String identifier) {        AuthIdentity identity = identityMapper.selectOne(Wrappers.<AuthIdentity>lambdaQuery()
                .eq(AuthIdentity::getType, identityType)
                .eq(AuthIdentity::getIdentifier, identifier)
                .last("limit 1"));
        if (identity == null) {
            return null;
        }
        return accountMapper.selectById(identity.getAccountId());
    }

    @Transactional
    public Account create(String userNo, String name, String type, Long deptId, String mobile) {
        if (mobile != null && !mobile.isBlank()) {
            AuthIdentity exists = identityMapper.selectOne(Wrappers.<AuthIdentity>lambdaQuery()
                    .eq(AuthIdentity::getType, "MOBILE")
                    .eq(AuthIdentity::getIdentifier, mobile)
                    .last("limit 1"));
            if (exists != null) {
                throw new BizException(ErrorCode.STATE_CONFLICT, "该手机号已绑定其他账号");
            }
        }
        Account account = new Account();
        account.setTenantId(TenantContext.get());
        account.setUserNo(userNo);
        account.setName(name);
        account.setType(type == null ? "EXTERNAL" : type);
        account.setStatus("ACTIVE");
        account.setDeptId(deptId);
        account.setMobileMasked(mobile == null ? null : Mask.phone(mobile));
        account.setCreatedAt(LocalDateTime.now());
        account.setUpdatedAt(LocalDateTime.now());
        accountMapper.insert(account);

        if (mobile != null && !mobile.isBlank()) {
            bindMobile(account.getId(), mobile);
        }
        return account;
    }

    @Transactional
    public void bindMobile(Long accountId, String mobile) {
        AuthIdentity identity = new AuthIdentity();
        identity.setTenantId(TenantContext.get());
        identity.setAccountId(accountId);
        identity.setType("MOBILE");
        identity.setIdentifier(mobile);
        identity.setVerified(1);
        identity.setCreatedAt(LocalDateTime.now());
        identityMapper.insert(identity);

        Account update = new Account();
        update.setId(accountId);
        update.setMobileMasked(Mask.phone(mobile));
        update.setUpdatedAt(LocalDateTime.now());
        accountMapper.updateById(update);
    }

    /** 改号：旧号立即失效（FR-ORG-06） */
    @Transactional
    public void changeMobile(Long accountId, String newMobile) {
        Account account = accountMapper.selectById(accountId);
        if (account == null) {
            throw new BizException(ErrorCode.NOT_FOUND, "账号不存在");
        }
        AuthIdentity exists = identityMapper.selectOne(Wrappers.<AuthIdentity>lambdaQuery()
                .eq(AuthIdentity::getType, "MOBILE")
                .eq(AuthIdentity::getIdentifier, newMobile)
                .last("limit 1"));
        if (exists != null && !exists.getAccountId().equals(accountId)) {
            throw new BizException(ErrorCode.STATE_CONFLICT, "该手机号已绑定其他账号");
        }
        identityMapper.delete(Wrappers.<AuthIdentity>lambdaQuery()
                .eq(AuthIdentity::getAccountId, accountId)
                .eq(AuthIdentity::getType, "MOBILE"));
        bindMobile(accountId, newMobile);
        jwtService.revokeAll(accountId);
    }

    /** 停用：不可登录，历史记录保留（FR-ORG-05） */
    public void changeStatus(Long accountId, String status) {
        Account account = accountMapper.selectById(accountId);
        if (account == null) {
            throw new BizException(ErrorCode.NOT_FOUND, "账号不存在");
        }
        Account update = new Account();
        update.setId(accountId);
        update.setStatus(status);
        update.setUpdatedAt(LocalDateTime.now());
        accountMapper.updateById(update);
        if ("DISABLED".equals(status)) {
            jwtService.revokeAll(accountId);
        }
    }

    public int importBatch(List<ImportRow> rows, List<String> errors) {
        int success = 0;
        for (int i = 0; i < rows.size(); i++) {
            ImportRow row = rows.get(i);
            try {
                if (row.name() == null || row.name().isBlank()) {
                    throw new IllegalArgumentException("姓名不能为空");
                }
                if (row.mobile() == null || !row.mobile().matches("1[3-9]\\d{9}")) {
                    throw new IllegalArgumentException("手机号格式不正确");
                }
                Long deptId = row.deptName() == null ? null
                        : deptMapper.selectList(Wrappers.<OrgDept>lambdaQuery().eq(OrgDept::getName, row.deptName()))
                        .stream().findFirst().map(OrgDept::getId).orElse(null);
                String userNo = row.userNo() == null || row.userNo().isBlank()
                        ? "E" + row.mobile().substring(7) + i : row.userNo();
                create(userNo, row.name(), row.type() == null ? "EXTERNAL" : row.type(), deptId, row.mobile());
                success++;
            } catch (Exception e) {
                errors.add("第 %d 行：%s".formatted(i + 1, e.getMessage()));
            }
        }
        return success;
    }

    @Override
    public Set<Long> expandUserIds(String targetType, Long targetId) {
        return switch (targetType) {
            case "USER" -> Set.of(targetId);
            case "DEPT" -> {
                OrgDept dept = deptMapper.selectById(targetId);
                if (dept == null) {
                    yield Set.of();
                }
                // 物化路径做子树查询，避免递归（方案 4.2）
                List<Long> deptIds = deptMapper.selectList(Wrappers.<OrgDept>lambdaQuery()
                                .likeRight(OrgDept::getPath, dept.getPath()))
                        .stream().map(OrgDept::getId).toList();
                yield accountMapper.selectList(Wrappers.<Account>lambdaQuery()
                                .in(Account::getDeptId, deptIds)
                                .eq(Account::getStatus, "ACTIVE"))
                        .stream().map(Account::getId).collect(Collectors.toCollection(LinkedHashSet::new));
            }
            case "TAG" -> tagRelMapper.selectList(Wrappers.<UserTagRel>lambdaQuery().eq(UserTagRel::getTagId, targetId))
                    .stream().map(UserTagRel::getAccountId).collect(Collectors.toCollection(LinkedHashSet::new));
            default -> Set.of();
        };
    }

    @Override
    public String mobileOf(Long accountId) {
        AuthIdentity identity = identityMapper.selectOne(Wrappers.<AuthIdentity>lambdaQuery()
                .eq(AuthIdentity::getAccountId, accountId)
                .eq(AuthIdentity::getType, "MOBILE")
                .last("limit 1"));
        return identity == null ? null : identity.getIdentifier();
    }

    @Override
    public List<AccountBrief> listBriefs(Collection<Long> accountIds) {
        if (accountIds == null || accountIds.isEmpty()) {
            return List.of();
        }
        return accountMapper.selectBatchIds(accountIds).stream().map(this::toBrief).toList();
    }

    @Override
    public AccountBrief getBrief(Long accountId) {
        Account account = accountMapper.selectById(accountId);
        return account == null ? null : toBrief(account);
    }

    private AccountBrief toBrief(Account account) {
        return new AccountBrief(account.getId(), account.getName(), account.getType(), account.getStatus(),
                account.getMobileMasked(), account.getDeptId());
    }

    public record ImportRow(String userNo, String name, String mobile, String deptName, String type) {
    }
}
