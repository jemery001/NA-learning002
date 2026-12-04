import { useEffect, useRef, useState } from "react";
import { Button, Form, Input, NoticeBar, Toast } from "antd-mobile";
import { useLocation, useNavigate } from "react-router";
import { ApiError, authApi } from "@/network";
import { authStore } from "@/stores/auth";

interface LoginForm {
  phone: string;
  code: string;
}

const COUNTDOWN_SECONDS = 60;

const ERROR_TEXT: Record<string, string> = {
  ACCOUNT_NOT_OPENED: "账号未开通，请联系管理员",
  ACCOUNT_DISABLED: "账号已停用，请联系管理员",
  SMS_TOO_FREQUENT: "验证码发送过于频繁，请稍后再试",
  SMS_CODE_INVALID: "验证码不正确或已过期",
  SMS_CODE_LOCKED: "错误次数过多，请 10 分钟后再试",
};

function describeError(error: unknown): string {
  if (error instanceof ApiError) {
    return error.errorKey ? (ERROR_TEXT[error.errorKey] ?? error.message) : error.message;
  }
  return "登录失败，请稍后重试";
}

/** 学员端登录：手机号验证码（组织外唯一登录方式） */
export default function LoginPage() {
  const [form] = Form.useForm<LoginForm>();
  const navigate = useNavigate();
  const location = useLocation();
  const [countdown, setCountdown] = useState(0);
  const [sending, setSending] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [hint, setHint] = useState("");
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

  const sendCode = async () => {
    try {
      const { phone } = await form.validateFields(["phone"]);
      setSending(true);
      const result = await authApi.sendSmsCode(phone);
      setCountdown(COUNTDOWN_SECONDS);
      if (result.devCode) {
        form.setFieldValue("code", result.devCode);
        setHint(`本地联调验证码：${result.devCode}`);
      }
    } catch (error) {
      if (error instanceof ApiError) Toast.show({ content: describeError(error) });
    } finally {
      setSending(false);
    }
  };

  const submit = async (values: LoginForm) => {
    setSubmitting(true);
    try {
      await authStore.login(values.phone, values.code);
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from && from !== "/login" ? from : "/", { replace: true });
    } catch (error) {
      Toast.show({ content: describeError(error) });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="login-page">
      <section className="login-brand">
        <div className="login-brand__logo">N</div>
        <h1 className="login-brand__title">企业学习平台</h1>
        <p className="login-brand__desc">
          完成必修任务、参加线上考试、随时查看学习记录。
          <br />
          手机号验证码登录，无需安装 App。
        </p>
        <ul className="login-brand__points">
          <li>任务与考试进度实时同步</li>
          <li>视频断点续播，图文随时回看</li>
          <li>组织内外统一账号体系</li>
        </ul>
      </section>

      <section className="login-card">
        <h2 className="login-card__title">登录</h2>
        <p className="login-subtitle">请输入已开通的手机号</p>

        {hint ? <NoticeBar content={hint} color="info" style={{ marginBottom: 12 }} /> : null}

        <Form
          form={form}
          layout="vertical"
          onFinish={submit}
          footer={
            <Button block color="primary" type="submit" size="large" loading={submitting}>
              登录
            </Button>
          }
        >
          <Form.Item
            name="phone"
            label="手机号"
            rules={[
              { required: true, message: "请输入手机号" },
              { pattern: /^1[3-9]\d{9}$/, message: "手机号格式不正确" },
            ]}
          >
            <Input placeholder="请输入手机号" maxLength={11} inputMode="numeric" />
          </Form.Item>
          <Form.Item
            name="code"
            label="验证码"
            rules={[
              { required: true, message: "请输入验证码" },
              { pattern: /^\d{6}$/, message: "验证码为 6 位数字" },
            ]}
            extra={
              <Button
                size="small"
                fill="none"
                disabled={countdown > 0 || sending}
                onClick={sendCode}
              >
                {countdown > 0 ? `${countdown}s 后重发` : "获取验证码"}
              </Button>
            }
          >
            <Input placeholder="6 位数字验证码" maxLength={6} inputMode="numeric" />
          </Form.Item>
        </Form>

        <p className="card__meta" style={{ marginTop: 16 }}>
          收不到验证码？请联系业务培训管理员确认手机号是否已开通。
        </p>
      </section>
    </div>
  );
}
