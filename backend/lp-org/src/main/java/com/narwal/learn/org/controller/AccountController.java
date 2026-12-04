package com.narwal.learn.org.controller;

import com.baomidou.mybatisplus.core.metadata.IPage;
import com.narwal.learn.common.api.PageResult;
import com.narwal.learn.common.api.Result;
import com.narwal.learn.common.security.RequirePerm;
import com.narwal.learn.org.entity.Account;
import com.narwal.learn.org.service.AccountService;
import jakarta.validation.constraints.NotBlank;
import org.springframework.web.bind.annotation.*;

import java.util.ArrayList;
import java.util.List;

/** 账号管理（FR-ORG-02/04/05/06）。 */
@RestController
@RequestMapping("/api/v1/accounts")
public class AccountController {

    private final AccountService accountService;

    public AccountController(AccountService accountService) {
        this.accountService = accountService;
    }

    @GetMapping
    @RequirePerm("org:manage")
    public Result<PageResult<Account>> search(@RequestParam(required = false) String keyword,
                                             @RequestParam(required = false) Long deptId,
                                             @RequestParam(required = false) Long tagId,
                                             @RequestParam(required = false) String status,
                                             @RequestParam(defaultValue = "1") long pageNum,
                                             @RequestParam(defaultValue = "20") long pageSize) {
        IPage<Account> page = accountService.search(keyword, deptId, tagId, status, pageNum, pageSize);
        return Result.ok(PageResult.of(page.getRecords(), page.getTotal(), pageNum, pageSize));
    }

    /** 人员选择器（任务下发 / 学习项目发布）：有任务或内容权限即可查，仅返回必要字段 */
    @GetMapping("/options")
    @RequirePerm({"org:manage", "task:manage", "course:manage"})
    public Result<List<AccountOption>> options(@RequestParam(required = false) String keyword) {
        List<AccountOption> options = accountService.options(keyword).stream()
                .map(account -> new AccountOption(account.getId(), account.getName(), account.getDeptId(),
                        account.getMobileMasked()))
                .toList();
        return Result.ok(options);
    }

    public record AccountOption(Long id, String name, Long deptId, String mobileMasked) {
    }

    @PostMapping
    @RequirePerm("org:manage")
    public Result<Account> create(@RequestBody CreateAccountRequest request) {
        return Result.ok(accountService.create(request.userNo(), request.name(), request.type(),
                request.deptId(), request.mobile()));
    }

    @PostMapping("/import")
    @RequirePerm("org:manage")
    public Result<ImportResult> importAccounts(@RequestBody List<AccountService.ImportRow> rows) {
        List<String> errors = new ArrayList<>();
        int success = accountService.importBatch(rows, errors);
        return Result.ok(new ImportResult(success, errors.size(), errors));
    }

    @PatchMapping("/{id}/disable")
    @RequirePerm("org:manage")
    public Result<Void> disable(@PathVariable Long id) {
        accountService.changeStatus(id, "DISABLED");
        return Result.ok();
    }

    @PatchMapping("/{id}/enable")
    @RequirePerm("org:manage")
    public Result<Void> enable(@PathVariable Long id) {
        accountService.changeStatus(id, "ACTIVE");
        return Result.ok();
    }

    @PutMapping("/{id}/mobile")
    @RequirePerm("org:manage")
    public Result<Void> changeMobile(@PathVariable Long id, @RequestBody ChangeMobileRequest request) {
        accountService.changeMobile(id, request.mobile());
        return Result.ok();
    }

    public record CreateAccountRequest(@NotBlank String userNo, @NotBlank String name, String type,
                                       Long deptId, String mobile) {
    }

    public record ChangeMobileRequest(@NotBlank String mobile) {
    }

    public record ImportResult(int successCount, int failCount, List<String> errors) {
    }
}
