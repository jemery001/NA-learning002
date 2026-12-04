import { useEffect, useRef, useState } from "react";
import { Alert, Button, Card, Form, Input, Space, Typography } from "antd";
import { useLocation, useNavigate } from "react-router";
import { ApiError, authApi } from "@/network";
import { authStore } from "@/stores/auth";

interface LoginForm {
  phone: string;
  code: string;
}

const COUNTDOWN_SECONDS = 60;

/** 后端错误码 → 用户可读文案（方案 6.4：message 只给结论 + requestId） */
const ERROR_TEXT: Record<string, string> = {
  ACCOUNT_NOT_OPENED: "账号未开通，请联系管理员",
  ACCOUNT_DISABLED: "账号已停用，请联系管理员",
  SMS_TOO_FREQUENT: "验证码发送过于频繁，请稍后再试",
  SMS_CODE_INVALID: "验证码不正确或已过期",
  SMS_CODE_LOCKED: "错误次数过多，请 10 分钟后再试",
};

function describeError(error: unknown): string {
  if (error instanceof ApiError) {
    const known = error.errorKey ? ERROR_TEXT[error.errorKey] : undefined;
    const suffix = error.requestId ? `（问题编号 ${error.requestId}）` : "";
    return `${known ?? error.message}${suffix}`;
  }
  return "登录失败，请稍后重试";
}

export default function LoginPage() {
  const [form] = Form.useForm<LoginForm>();
  const navigate = useNavigate();
  const location = useLocation();
  const [countdown, setCountdown] = useState(0);
  const [sending, setSending] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (countdown <= 0) {
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      return;
    }
    timerRef.current = window.setInterval(() => {
      setCountdown((value) => (value <= 1 ? 0 : value - 1));
    }, 1000);
    return () => {
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [countdown]);

  const handleSendCode = async () => {
    setErrorText(null);
    setHint(null);
    try {
      const { phone } = await form.validateFields(["phone"]);
      setSending(true);
      const result = await authApi.sendSmsCode(phone);
      setCountdown(COUNTDOWN_SECONDS);
      if (result.devCode) {
        // 仅本地/测试环境返回，生产为 undefined
        form.setFieldValue("code", result.devCode);
        setHint(`本地联调验证码：${result.devCode}`);
      }
    } catch (error) {
      if (error instanceof ApiError) {
        setErrorText(describeError(error));
      }
      // 表单校验错误由 antd 自己展示，不额外提示
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = async (values: LoginForm) => {
    setErrorText(null);
    setSubmitting(true);
    try {
      await authStore.login(values.phone, values.code);
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from && from !== "/login" ? from : "/", { replace: true });
    } catch (error) {
      setErrorText(describeError(error));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="login-page">
      <Card className="login-card">
        <Space orientation="vertical" size={4} style={{ marginBottom: 24 }}>
          <Typography.Title level={3} style={{ margin: 0 }}>
            企业学习平台
          </Typography.Title>
          <Typography.Text type="secondary">组织外学员使用手机号验证码登录</Typography.Text>
        </Space>

        {errorText ? (
          <Alert type="error" showIcon title={errorText} style={{ marginBottom: 16 }} />
        ) : null}
        {hint ? <Alert type="info" showIcon title={hint} style={{ marginBottom: 16 }} /> : null}

        <Form
          form={form}
          layout="vertical"
          onFinish={handleSubmit}
          requiredMark={false}
          autoComplete="off"
        >
          <Form.Item
            label="手机号"
            name="phone"
            rules={[
              { required: true, message: "请输入手机号" },
              { pattern: /^1[3-9]\d{9}$/, message: "手机号格式不正确" },
            ]}
          >
            <Input placeholder="请输入手机号" maxLength={11} inputMode="numeric" size="large" />
          </Form.Item>

          <Form.Item
            label="验证码"
            name="code"
            rules={[
              { required: true, message: "请输入验证码" },
              { pattern: /^\d{6}$/, message: "验证码为 6 位数字" },
            ]}
          >
            <Input
              placeholder="6 位数字验证码"
              maxLength={6}
              inputMode="numeric"
              size="large"
              suffix={
                <Button
                  type="link"
                  size="small"
                  disabled={countdown > 0 || sending}
                  onClick={handleSendCode}
                >
                  {countdown > 0 ? `${countdown}s 后重发` : "获取验证码"}
                </Button>
              }
            />
          </Form.Item>

          <Button type="primary" htmlType="submit" size="large" block loading={submitting}>
            登录
          </Button>
        </Form>

        <Typography.Paragraph
          type="secondary"
          style={{ marginTop: 16, marginBottom: 0, fontSize: 12 }}
        >
          收不到验证码？请联系业务培训管理员确认手机号是否已开通。
        </Typography.Paragraph>
      </Card>
    </div>
  );
}
