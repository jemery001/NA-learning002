package com.narwal.learn.auth.service;

import com.narwal.learn.common.api.ErrorCode;
import com.narwal.learn.common.exception.BizException;
import com.narwal.learn.common.security.CurrentUser;
import com.narwal.learn.common.security.PermissionProvider;
import com.narwal.learn.common.security.UserContext;
import com.narwal.learn.infra.jwt.JwtService;
import com.narwal.learn.org.entity.Account;
import com.narwal.learn.org.service.AccountService;
import com.narwal.learn.sys.service.AuditService;
import org.springframework.stereotype.Service;

import java.util.Set;

/**
 * 登录与会话（方案设计 4.1）：
 * 组织内钉钉免登、组织外手机号验证码；无密码登录；JWT 短期 + refresh 可吊销。
 */
@Service
public class AuthService {

    private final AccountService accountService;
    private final SmsCodeService smsCodeService;
    private final JwtService jwtService;
    private final PermissionProvider permissionProvider;
    private final AuditService auditService;

    public AuthService(AccountService accountService, SmsCodeService smsCodeService, JwtService jwtService,
                       PermissionProvider permissionProvider, AuditService auditService) {
        this.accountService = accountService;
        this.smsCodeService = smsCodeService;
        this.jwtService = jwtService;
        this.permissionProvider = permissionProvider;
        this.auditService = auditService;
    }

    public String sendLoginCode(String phone, String clientIp) {
        Account account = accountService.findByIdentity("MOBILE", phone);
        if (account == null) {
            throw new BizException(ErrorCode.ACCOUNT_NOT_OPENED, "账号未开通，请联系管理员");
        }
        if ("DISABLED".equals(account.getStatus())) {
            throw new BizException(ErrorCode.ACCOUNT_DISABLED, "账号已停用，请联系管理员");
        }
        return smsCodeService.send(phone, clientIp, "LOGIN");
    }

    public LoginResult mobileLogin(String phone, String code) {
        smsCodeService.verify(phone, code);
        Account account = accountService.findByIdentity("MOBILE", phone);
        if (account == null) {
            throw new BizException(ErrorCode.ACCOUNT_NOT_OPENED, "账号未开通，请联系管理员");
        }
        assertActive(account);
        auditService.record("auth.login", "account:" + account.getId(), "channel=MOBILE");
        return issue(account);
    }

    /**
     * 钉钉免登：真实实现调用钉钉开放平台 code→userid 后按 DINGTALK 身份匹配。
     * 一期保留同一入口与错误语义，未接入时不阻塞手机号登录链路。
     */
    public LoginResult dingtalkLogin(String dingUserId) {
        Account account = accountService.findByIdentity("DINGTALK", dingUserId);
        if (account == null) {
            throw new BizException(ErrorCode.DINGTALK_NOT_MEMBER, "非本组织成员或应用未授权，请使用手机号登录");
        }
        assertActive(account);
        auditService.record("auth.login", "account:" + account.getId(), "channel=DINGTALK");
        return issue(account);
    }

    public LoginResult refresh(String refreshToken) {
        Long accountId = jwtService.verifyRefresh(refreshToken)
                .orElseThrow(() -> new BizException(ErrorCode.UNAUTHORIZED, "登录已过期，请重新登录"));
        Account account = accountService.getAccount(accountId);
        if (account == null) {
            throw new BizException(ErrorCode.ACCOUNT_NOT_OPENED, "账号不存在");
        }
        assertActive(account);
        jwtService.revokeRefresh(refreshToken);
        return issue(account);
    }

    public void logout(String refreshToken) {
        if (refreshToken != null) {
            jwtService.revokeRefresh(refreshToken);
        }
        CurrentUser user = UserContext.get();
        if (user != null) {
            jwtService.revokeAll(user.accountId());
        }
    }

    public UserView me() {
        CurrentUser user = UserContext.require();
        return new UserView(user.accountId(), user.name(), user.type(), user.tenantId(),
                user.roles(), permissionProvider.permissionsOf(user.accountId()), user.scope());
    }

    private void assertActive(Account account) {
        if ("DISABLED".equals(account.getStatus())) {
            throw new BizException(ErrorCode.ACCOUNT_DISABLED, "账号已停用，请联系管理员");
        }
    }

    private LoginResult issue(Account account) {
        Set<String> roles = permissionProvider.rolesOf(account.getId());
        String scope = permissionProvider.scopeOf(account.getId());
        CurrentUser user = new CurrentUser(account.getId(), account.getTenantId(), account.getName(),
                account.getType(), roles, scope);
        String access = jwtService.issueAccessToken(user);
        String refresh = jwtService.issueRefreshToken(account.getId(), account.getTenantId());
        return new LoginResult(access, refresh, 7200,
                new UserView(account.getId(), account.getName(), account.getType(), account.getTenantId(),
                        roles, permissionProvider.permissionsOf(account.getId()), scope));
    }

    public record LoginResult(String accessToken, String refreshToken, long expiresIn,
                              UserView user) {
    }

    public record UserView(Long accountId, String name, String type, Long tenantId,
                           Set<String> roles, Set<String> permissions, String scope) {
    }
}
