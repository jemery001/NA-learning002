import { useEffect, useMemo, useRef, useState } from "react";
import { Button, Dialog, DotLoading, NavBar, Tag, TextArea, Toast } from "antd-mobile";
import { useNavigate, useParams } from "react-router";
import { learnerApi } from "@/network";
import type { AttemptView, QuestionView, ResultView } from "@/types/learner";
import { describeError } from "@/utils/error";
import {
  answeredCount,
  formatRemaining,
  questionCardStatus,
  setTextAnswer,
  toSubmitPayload,
  toggleOption,
} from "@/utils/examAnswers";
import type { AnswerMap } from "@/utils/examAnswers";

const TYPE_LABELS: Record<string, string> = {
  SINGLE: "单选题",
  MULTI: "多选题",
  JUDGE: "判断题",
  BLANK: "填空题",
  ESSAY: "简答题",
  MATERIAL: "材料题",
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** 考试（M11）：开考/续考、答题、交卷、判分轮询、防切屏计数 */
export default function ExamPage() {
  const params = useParams<{ assignmentId: string }>();
  const assignmentId = Number(params.assignmentId);
  const navigate = useNavigate();

  const [attempt, setAttempt] = useState<AttemptView | null>(null);
  const [answers, setAnswers] = useState<AnswerMap>({});
  const [index, setIndex] = useState(0);
  const [remaining, setRemaining] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<ResultView | null>(null);
  const [error, setError] = useState("");
  const [showSheet, setShowSheet] = useState(false);
  const switchCountRef = useRef(0);
  const autoSubmittedRef = useRef(false);
  const startedRef = useRef(false);

  useEffect(() => {
    // StrictMode 下 effect 会执行两次：开考接口只允许调用一次，
    // 因此这里不做 cleanup 取消（否则第二次 effect 被守卫拦下，页面会一直 loading）。
    if (startedRef.current) return;
    startedRef.current = true;
    learnerApi
      .startExam(assignmentId)
      .then((view) => {
        setAttempt(view);
        setRemaining(view.remainingSeconds);
        const initial: AnswerMap = {};
        Object.entries(view.answers ?? {}).forEach(([questionId, answer]) => {
          initial[Number(questionId)] = answer;
        });
        setAnswers(initial);
      })
      .catch((err) => setError(describeError(err)));
  }, [assignmentId]);

  // 切屏计数（防作弊口径：超限由服务端判定异常交卷）
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden" && attempt && !result) {
        switchCountRef.current += 1;
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, [attempt, result]);

  // 倒计时：以服务端 deadline 换算的剩余秒数为准，前端仅展示
  useEffect(() => {
    if (!attempt || result) return;
    const timer = window.setInterval(() => {
      setRemaining((value) => Math.max(0, value - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [attempt, result]);

  const doSubmit = async (auto = false) => {
    if (!attempt || submitting) return;
    setSubmitting(true);
    try {
      const payload = toSubmitPayload(answers);
      if (payload.length > 0) await learnerApi.saveAnswers(attempt.attemptId, payload);
      await learnerApi.submitExam(attempt.attemptId, switchCountRef.current);
      Toast.show({ content: auto ? "时间到，已自动交卷" : "已交卷，正在判分" });
      await pollResult(attempt.attemptId);
    } catch (err) {
      Toast.show({ content: describeError(err) });
    } finally {
      setSubmitting(false);
    }
  };

  const pollResult = async (attemptId: number) => {
    for (let i = 0; i < 30; i += 1) {
      const view = await learnerApi.getExamResult(attemptId);
      if (view.status === "GRADED" || view.status === "PENDING_REVIEW") {
        setResult(view);
        return;
      }
      await sleep(1000);
    }
    Toast.show({ content: "判分中，稍后可在学习记录查看" });
    navigate("/records", { replace: true });
  };

  useEffect(() => {
    if (attempt && !result && remaining === 0 && !autoSubmittedRef.current) {
      autoSubmittedRef.current = true;
      void doSubmit(true);
    }
    // 仅依赖剩余秒数，交卷函数引用稳定
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [remaining]);

  const current: QuestionView | undefined = attempt?.questions[index];
  const total = attempt?.questions.length ?? 0;
  const answered = useMemo(
    () => (attempt ? answeredCount(attempt.questions, answers) : 0),
    [attempt, answers],
  );

  const confirmSubmit = async () => {
    const unanswered = total - answered;
    const confirmed = await Dialog.confirm({
      title: "确认交卷？",
      content:
        unanswered > 0 ? `还有 ${unanswered} 题未作答，交卷后不可修改。` : "交卷后不可修改。",
      confirmText: "交卷",
    });
    if (confirmed) await doSubmit(false);
  };

  if (error) {
    return (
      <div>
        <NavBar onBack={() => navigate(-1)}>考试</NavBar>
        <div className="page--plain">
          <p className="card__meta">{error}</p>
          <Button block color="primary" onClick={() => navigate(-1)}>
            返回任务
          </Button>
        </div>
      </div>
    );
  }

  if (!attempt) {
    return (
      <div style={{ padding: 24, textAlign: "center" }}>
        <DotLoading />
      </div>
    );
  }

  if (result) {
    return (
      <div>
        <NavBar onBack={() => navigate("/records", { replace: true })}>考试结果</NavBar>
        <div className="page--plain">
          <div className="card" style={{ textAlign: "center" }}>
            <p className="card__meta">第 {result.attemptNo} 次考试</p>
            {result.status === "PENDING_REVIEW" ? (
              <>
                <p style={{ fontSize: 20, margin: "8px 0" }}>已交卷，待人工阅卷</p>
                <p className="card__meta">主观题批改完成后可在学习记录查看最终成绩</p>
              </>
            ) : (
              <>
                <p style={{ fontSize: 40, fontWeight: 700, margin: "8px 0" }}>
                  {result.score ?? 0}
                </p>
                <Tag color={result.passed === 1 ? "#16a34a" : "#dc2626"} fill="outline">
                  {result.passed === 1 ? "已通过" : "未通过"}
                </Tag>
                <p className="card__meta" style={{ marginTop: 8 }}>
                  及格线 {result.passLine} 分
                </p>
              </>
            )}
          </div>

          {result.showAnswer
            ? result.detail.map((item) => (
                <div key={item.questionId} className="card">
                  <p className="card__meta">
                    {TYPE_LABELS[item.type] ?? item.type} · 得分 {item.score ?? 0}/{item.fullScore}
                  </p>
                  <p style={{ margin: "6px 0" }}>
                    你的答案：{item.answer.length > 0 ? item.answer.join("、") : "未作答"}
                  </p>
                  {item.correct !== null && item.correct !== undefined ? (
                    <Tag color={item.correct === 1 ? "#16a34a" : "#dc2626"} fill="outline">
                      {item.correct === 1 ? "正确" : "错误"}
                    </Tag>
                  ) : null}
                </div>
              ))
            : null}

          <Button block color="primary" onClick={() => navigate("/records", { replace: true })}>
            返回学习记录
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: "100vh", paddingBottom: 24 }}>
      <NavBar
        onBack={() => navigate(-1)}
        right={
          <span className="exam-timer" style={{ color: remaining < 300 ? "#dc2626" : undefined }}>
            {formatRemaining(remaining)}
          </span>
        }
      >
        第 {index + 1}/{total} 题
      </NavBar>

      <div className="page--plain">
        <div className="card">
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
            <Tag fill="outline">{TYPE_LABELS[current?.type ?? ""] ?? current?.type}</Tag>
            <span className="card__meta">
              已答 {answered}/{total} · {current?.score} 分
            </span>
          </div>
          <p className="question-stem">{current?.stem}</p>

          {current &&
          (current.type === "SINGLE" || current.type === "MULTI" || current.type === "JUDGE") ? (
            current.options.map((option) => {
              const selected = (answers[current.questionId] ?? []).includes(option.key);
              return (
                <div
                  key={option.key}
                  className={`option${selected ? " option--active" : ""}`}
                  onClick={() =>
                    setAnswers({
                      ...answers,
                      [current.questionId]: toggleOption(
                        answers[current.questionId],
                        option.key,
                        current.type,
                      ),
                    })
                  }
                >
                  <span className="option__key">{option.key}</span>
                  <span>{option.content}</span>
                </div>
              );
            })
          ) : current ? (
            <TextArea
              placeholder={current.type === "BLANK" ? "请输入答案" : "请输入作答内容"}
              value={(answers[current.questionId] ?? [])[0] ?? ""}
              onChange={(value) =>
                setAnswers((prev) => ({
                  ...prev,
                  [current.questionId]: setTextAnswer(undefined, value),
                }))
              }
              rows={4}
            />
          ) : null}

          <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
            <Button
              block
              disabled={index === 0}
              onClick={() => setIndex((value) => Math.max(0, value - 1))}
            >
              上一题
            </Button>
            <Button
              block
              color="primary"
              disabled={index >= total - 1}
              onClick={() => setIndex((value) => Math.min(total - 1, value + 1))}
            >
              下一题
            </Button>
          </div>
        </div>

        <div className="card">
          <div
            style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}
            onClick={() => setShowSheet((value) => !value)}
          >
            <span className="card__title" style={{ margin: 0 }}>
              答题卡
            </span>
            <span className="card__meta">{showSheet ? "收起" : "展开"}</span>
          </div>
          {showSheet ? (
            <div className="answer-sheet" style={{ marginTop: 12 }}>
              {attempt.questions.map((question, questionIndex) => {
                const status = questionCardStatus(
                  question.questionId,
                  answers,
                  current?.questionId,
                );
                return (
                  <div
                    key={question.questionId}
                    className={`answer-sheet__item${
                      status === "current"
                        ? " answer-sheet__item--current"
                        : status === "answered"
                          ? " answer-sheet__item--answered"
                          : ""
                    }`}
                    onClick={() => setIndex(questionIndex)}
                  >
                    {questionIndex + 1}
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>

        <Button block color="primary" size="large" loading={submitting} onClick={confirmSubmit}>
          交卷
        </Button>
      </div>
    </div>
  );
}
