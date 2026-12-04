import { useEffect, useRef, useState } from "react";
import { Button, Dialog, DotLoading, NavBar, ProgressBar, Tag, Toast } from "antd-mobile";
import { useNavigate, useParams } from "react-router";
import { learnerApi } from "@/network";
import type { EnterResult, OutlineItemView, OutlineResult, PlayToken } from "@/types/learner";
import { describeError } from "@/utils/error";
import { formatDateTime, formatDuration } from "@/utils/format";
import { deadlineHint, progressText, STATE_COLORS, STATE_LABELS } from "@/utils/taskState";

const HEARTBEAT_INTERVAL_SEC = 15;

/** 任务详情（M11）：内容学习（视频/图文）+ 考试入口 */
export default function TaskDetailPage() {
  const params = useParams<{ assignmentId: string }>();
  const assignmentId = Number(params.assignmentId);
  const navigate = useNavigate();

  const [entered, setEntered] = useState<EnterResult | null>(null);
  const [outline, setOutline] = useState<OutlineResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeItem, setActiveItem] = useState<OutlineItemView | null>(null);
  const [play, setPlay] = useState<PlayToken | null>(null);
  const [reporting, setReporting] = useState(false);
  const lastSentRef = useRef(0);

  const refreshOutline = async () => {
    const next = await learnerApi.getOutline(assignmentId);
    setOutline(next);
    return next;
  };

  useEffect(() => {
    let cancelled = false;
    // 进入任务时拉取快照与大纲，属于外部数据同步
    // oxlint-disable-next-line react/set-state-in-effect
    setLoading(true);
    learnerApi
      .enterTask(assignmentId)
      .then(async (result) => {
        if (cancelled) return;
        setEntered(result);
        await refreshOutline();
      })
      .catch((error) => Toast.show({ content: describeError(error) }))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // 进入任务只依赖 assignmentId
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [assignmentId]);

  const sendHeartbeat = async (
    item: OutlineItemView,
    position: number,
    delta: number,
    event: string,
  ) => {
    try {
      const result = await learnerApi.heartbeat({
        assignmentId,
        itemId: item.itemId,
        position,
        playedDelta: delta,
        event,
      });
      if (result.completed) {
        Toast.show({ content: `「${item.title}」已完成` });
      }
      await refreshOutline();
    } catch (error) {
      Toast.show({ content: describeError(error) });
    }
  };

  const openItem = async (item: OutlineItemView) => {
    setActiveItem(item);
    setPlay(null);
    lastSentRef.current = item.positionSec ?? 0;
    if (item.assetId) {
      try {
        setPlay(await learnerApi.getPlayToken(item.assetId));
      } catch (error) {
        Toast.show({ content: describeError(error) });
      }
    }
  };

  const markRead = async (item: OutlineItemView) => {
    setReporting(true);
    try {
      await sendHeartbeat(item, item.positionSec ?? 0, 30, "END");
    } finally {
      setReporting(false);
    }
  };

  const handleVideoTimeUpdate = (event: React.SyntheticEvent<HTMLVideoElement>) => {
    if (!activeItem) return;
    const position = Math.floor(event.currentTarget.currentTime);
    if (position - lastSentRef.current >= HEARTBEAT_INTERVAL_SEC) {
      lastSentRef.current = position;
      void sendHeartbeat(activeItem, position, HEARTBEAT_INTERVAL_SEC, "PLAY");
    }
  };

  const startExam = async () => {
    const confirmed = await Dialog.confirm({
      content: outline?.attemptCount
        ? `已考 ${outline.attemptCount} 次，继续将开始新的一次考试。`
        : "开始考试后计时立即生效，中途退出不会暂停计时。",
      confirmText: "开始考试",
    });
    if (confirmed) navigate(`/exam/${assignmentId}`);
  };

  if (loading) {
    return (
      <div style={{ padding: 24, textAlign: "center" }}>
        <DotLoading />
      </div>
    );
  }

  return (
    <div style={{ minHeight: "100vh" }}>
      <NavBar onBack={() => navigate(-1)}>{entered?.courseTitle || "任务详情"}</NavBar>

      <div className="page--plain">
        {outline ? (
          <div className="card">
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
              <span className="card__title">学习进度</span>
              <Tag color={STATE_COLORS[outline.state]} fill="outline">
                {STATE_LABELS[outline.state]}
              </Tag>
            </div>
            <ProgressBar percent={Math.round(outline.progressPct ?? 0)} />
            <p className="card__meta" style={{ marginTop: 8 }}>
              进度 {progressText(outline.progressPct)} · 截止 {formatDateTime(outline.deadlineAt)} ·{" "}
              {deadlineHint(outline.deadlineAt)}
            </p>
          </div>
        ) : null}

        {outline && outline.items.length > 0 ? (
          <div className="card">
            <p className="card__title">学习内容（{outline.items.length} 项）</p>
            {outline.items.map((item) => (
              <div
                key={item.itemId}
                data-testid={`item-${item.itemId}`}
                onClick={() => openItem(item)}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "10px 0",
                  borderBottom: "1px solid #f3f4f6",
                }}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 14 }}>{item.title}</div>
                  <div className="card__meta">
                    {item.itemType === "VIDEO"
                      ? "视频"
                      : item.itemType === "AUDIO"
                        ? "音频"
                        : "图文"}{" "}
                    · {formatDuration(item.durationSec)}
                    {item.required ? " · 必修" : ""}
                  </div>
                </div>
                <Tag color={item.completed ? "#16a34a" : "#8a8a8a"} fill="outline">
                  {item.completed ? "已完成" : "未完成"}
                </Tag>
              </div>
            ))}
          </div>
        ) : null}

        {activeItem ? (
          <div className="card">
            <p className="card__title">{activeItem.title}</p>
            {play && play.type === "VIDEO" ? (
              // 资源库视频暂无字幕轨，接入字幕后补 <track kind="captions" />
              // oxlint-disable-next-line jsx-a11y/media-has-caption
              <video
                controls
                autoPlay
                playsInline
                style={{ width: "100%", borderRadius: 8, background: "#000" }}
                src={play.url}
                onTimeUpdate={handleVideoTimeUpdate}
                onEnded={() => void sendHeartbeat(activeItem, play.durationSec, 5, "END")}
              />
            ) : play && play.type === "AUDIO" ? (
              // 音频同样暂无字幕轨
              // oxlint-disable-next-line jsx-a11y/media-has-caption
              <audio
                controls
                autoPlay
                style={{ width: "100%" }}
                src={play.url}
                onTimeUpdate={(event) => {
                  const position = Math.floor(event.currentTarget.currentTime);
                  if (position - lastSentRef.current >= HEARTBEAT_INTERVAL_SEC) {
                    lastSentRef.current = position;
                    void sendHeartbeat(activeItem, position, HEARTBEAT_INTERVAL_SEC, "PLAY");
                  }
                }}
              />
            ) : (
              <p className="card__meta" style={{ marginBottom: 12 }}>
                该内容为图文材料，请阅读后点击下方按钮记录学习。
              </p>
            )}
            <Button
              block
              color="primary"
              fill="outline"
              loading={reporting}
              data-testid="mark-read"
              onClick={() => markRead(activeItem)}
              style={{ marginTop: 12 }}
            >
              我已学习完成
            </Button>
          </div>
        ) : null}

        {outline?.paper ? (
          <div className="card">
            <p className="card__title">线上考试</p>
            <p className="card__meta" style={{ marginBottom: 8 }}>
              {outline.paper.title} · 及格线 {outline.paper.passLine} 分 · 时长{" "}
              {outline.paper.durationMin} 分钟 · 最多 {outline.paper.maxAttempts} 次
            </p>
            <p className="card__meta" style={{ marginBottom: 12 }}>
              已考 {outline.attemptCount} 次{outline.examPassed ? " · 已通过" : ""}
            </p>
            <Button block color="primary" onClick={startExam}>
              {outline.attemptCount > 0 ? "再次考试" : "开始考试"}
            </Button>
          </div>
        ) : null}

        {outline?.items.length === 0 && !outline?.paper ? (
          <div className="card">
            <p className="card__meta">该任务暂无学习内容，请联系管理员。</p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
