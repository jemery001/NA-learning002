package com.narwal.learn.auth.controller;

import com.narwal.learn.auth.service.AuthService;
import com.narwal.learn.common.api.Result;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.constraints.NotBlank;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/** 认证接口（方案设计 6.2）。 */
@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {

    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    /** 发送登录验证码；本地/测试环境返回 code 便于联调，生产返回 null */
    @PostMapping("/sms/send")
    public Result<Map<String, Object>> sendSms(@RequestBody SendSmsRequest request, HttpServletRequest servletRequest) {
        String code = authService.sendLoginCode(request.phone(), clientIp(servletRequest));
        return Result.ok(code == null ? Map.of("sent", true) : Map.of("sent", true, "devCode", code));
    }

    @PostMapping("/mobile/login")
    public Result<AuthService.LoginResult> mobileLogin(@RequestBody MobileLoginRequest request) {
        return Result.ok(authService.mobileLogin(request.phone(), request.code()));
    }

    @PostMapping("/dingtalk/login")
    public Result<AuthService.LoginResult> dingtalkLogin(@RequestBody DingtalkLoginRequest request) {
        return Result.ok(authService.dingtalkLogin(request.dingUserId()));
    }

    @PostMapping("/refresh")
    public Result<AuthService.LoginResult> refresh(@RequestBody RefreshRequest request) {
        return Result.ok(authService.refresh(request.refreshToken()));
    }

    @PostMapping("/logout")
    public Result<Void> logout(@RequestBody(required = false) RefreshRequest request) {
        authService.logout(request == null ? null : request.refreshToken());
        return Result.ok();
    }

    @GetMapping("/me")
    public Result<AuthService.UserView> me() {
        return Result.ok(authService.me());
    }

    private String clientIp(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        return request.getRemoteAddr();
    }

    public record SendSmsRequest(@NotBlank String phone, String scene) {
    }

    public record MobileLoginRequest(@NotBlank String phone, @NotBlank String code) {
    }

    public record DingtalkLoginRequest(@NotBlank String dingUserId) {
    }

    public record RefreshRequest(@NotBlank String refreshToken) {
    }
}
