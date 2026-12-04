import { useEffect, useMemo, useState } from "react";
import { Button, DotLoading, Empty, Popup, ProgressBar, Tag, Toast } from "antd-mobile";
import { useNavigate } from "react-router";
import { learnerApi } from "@/network";
import type { MyCourse, MyCourseDetail, MyTask } from "@/types/learner";
import { useAuth } from "@/stores/useAuth";
import { describeError } from "@/utils/error";
import { formatDateTime, formatDuration } from "@/utils/format";
import { deadlineHint, progressText, STATE_COLORS, STATE_LABELS } from "@/utils/taskState";
import { coverGradient, filterByHomeTab, recentCompleted, summarizeTasks } from "@/utils/homeStats";
import type { HomeTaskTab } from "@/utils/homeStats";

const TABS: Array<{ key: HomeTaskTab; label: string }> = [
  { key: "ALL", label: "全部" },
  { key: "EXAM", label: "考试" },
  { key: "STUDY", label: "学习任务" },
];

/** 学员端 PC 首页（参考设计稿）：公告 + 课程卡片 + 我的任务 + 学习概览 */
export default function PcHome() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [courses, setCourses] = useState<MyCourse[]>([]);
  const [tasks, setTasks] = useState<MyTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<HomeTaskTab>("ALL");
  const [keyword, setKeyword] = useState("");
  const [detail, setDetail] = useState<MyCourseDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([learnerApi.listMyCourses(), learnerApi.listMyTasks(undefined, 1, 50)])
      .then(([courseList, taskPage]) => {
        if (cancelled) return;
        setCourses(courseList ?? []);
        setTasks(taskPage.list ?? []);
      })
      .catch((error) => Toast.show({ content: describeError(error) }))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const summary = useMemo(() => summarizeTasks(tasks), [tasks]);
  const visibleTasks = useMemo(() => filterByHomeTab(tasks, tab), [tasks, tab]);
  const recent = useMemo(() => recentCompleted(tasks), [tasks]);
  const visibleCourses = useMemo(() => {
    const text = keyword.trim();
    if (!text) return courses;
    return courses.filter(
      (course) => course.title.includes(text) || (course.category ?? "").includes(text),
    );
  }, [courses, keyword]);

  const openCourse = async (course: MyCourse) => {
    setDetailLoading(true);
    try {
      setDetail(await learnerApi.getMyCourse(course.id));
    } catch (error) {
      Toast.show({ content: describeError(error) });
    } finally {
      setDetailLoading(false);
    }
  };

  if (loading) {
    return (
      <div style={{ padding: 60, textAlign: "center" }}>
        <DotLoading />
      </div>
    );
  }

  return (
    <div className="pc-home">
      <div className="pc-notice">
        <span className="pc-notice__badge">公告</span>
        <span>
          {summary.todo > 0
            ? `${user?.name ?? "同学"}，你有 ${summary.todo} 个任务待完成${summary.overdue > 0 ? `，其中 ${summary.overdue} 个已逾期` : ""}`
            : "当前没有待办任务，可以先看看推荐课程"}
        </span>
        <button className="pc-notice__more" onClick={() => navigate("/tasks")}>
          全部 ›
        </button>
      </div>

      <section className="pc-section">
        <div className="pc-section__head">
          <h2 className="pc-section__title">课程</h2>
          <div className="pc-section__extra">
            <input
              className="pc-search"
              placeholder="搜索课程"
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
            />
            <button className="pc-link" onClick={() => navigate("/tasks")}>
              全部 ›
            </button>
          </div>
        </div>

        {visibleCourses.length === 0 ? (
          <Empty description="暂无已发布课程" />
        ) : (
          <div className="pc-course-grid">
            {visibleCourses.map((course) => (
              <button
                key={course.id}
                type="button"
                className="pc-course-card"
                aria-label={`查看课程：${course.title}`}
                onClick={() => openCourse(course)}
              >
                <div
                  className="pc-course-cover"
                  style={{ background: coverGradient(course.coverSeed) }}
                >
                  <span className="pc-course-cover__brand">NARWAL 学习</span>
                  <span className="pc-course-cover__badge">必修课</span>
                  <span className="pc-course-cover__category">{course.category ?? "通用课程"}</span>
                </div>
                <div className="pc-course-body">
                  <h3 className="pc-course-title">{course.title}</h3>
                  <p className="pc-course-meta">
                    共 {course.itemCount} 项 · {course.totalMinutes} 分钟
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      <section className="pc-section">
        <div className="pc-section__head">
          <h2 className="pc-section__title">我的任务</h2>
          <div className="pc-tabs">
            {TABS.map((item) => (
              <button
                key={item.key}
                className={`pc-tab${tab === item.key ? " pc-tab--active" : ""}`}
                onClick={() => setTab(item.key)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <button className="pc-link" onClick={() => navigate("/tasks")}>
            全部 ›
          </button>
        </div>

        {visibleTasks.length === 0 ? (
          <div className="pc-empty">
            <Empty description="暂无内容，可在管理后台的任务模块发布任务" />
            <button className="pc-link" onClick={() => navigate("/tasks")}>
              去任务中心
            </button>
          </div>
        ) : (
          <div className="pc-task-list">
            {visibleTasks.slice(0, 4).map((task) => (
              <div
                key={task.assignmentId}
                className="pc-task-row"
                onClick={() => navigate(`/tasks/${task.assignmentId}`)}
              >
                <div className="pc-task-row__main">
                  <div className="pc-task-row__title">
                    {task.taskName}
                    <Tag color={STATE_COLORS[task.state]} fill="outline" className="pc-task-tag">
                      {STATE_LABELS[task.state]}
                    </Tag>
                  </div>
                  <p className="pc-task-row__meta">
                    截止 {formatDateTime(task.deadlineAt)} · {deadlineHint(task.deadlineAt)}
                  </p>
                  <ProgressBar percent={Math.round(task.progressPct ?? 0)} />
                </div>
                <div className="pc-task-row__side">
                  <span className="pc-task-row__progress">{progressText(task.progressPct)}</span>
                  <Button size="small" color="primary" fill="outline">
                    去学习
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="pc-bottom-grid">
        <div className="pc-panel">
          <h3 className="pc-panel__title">学习概览</h3>
          <div className="pc-stats">
            <div>
              <span className="pc-stats__value">{summary.completed}</span>
              <span className="pc-stats__label">已完成任务</span>
            </div>
            <div>
              <span className="pc-stats__value">{summary.todo}</span>
              <span className="pc-stats__label">待完成任务</span>
            </div>
            <div>
              <span className="pc-stats__value">{summary.avgScore || "—"}</span>
              <span className="pc-stats__label">考试平均分</span>
            </div>
          </div>
        </div>

        <div className="pc-panel">
          <h3 className="pc-panel__title">学习动态</h3>
          {recent.length === 0 ? (
            <p className="pc-panel__empty">还没有完成记录，完成任务后会显示在这里</p>
          ) : (
            <ul className="pc-dynamic">
              {recent.map((task) => (
                <li key={task.assignmentId}>
                  <span className="pc-dynamic__dot" />
                  <div>
                    <p className="pc-dynamic__title">{task.taskName}</p>
                    <p className="pc-dynamic__meta">
                      {formatDateTime(task.completedAt)}
                      {typeof task.examScore === "number" ? ` · 考试 ${task.examScore} 分` : ""}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="pc-panel">
          <h3 className="pc-panel__title">待办提醒</h3>
          <ul className="pc-todo">
            <li>
              <span>待完成</span>
              <strong>{summary.todo}</strong>
            </li>
            <li>
              <span>已逾期</span>
              <strong className={summary.overdue > 0 ? "pc-todo__danger" : ""}>
                {summary.overdue}
              </strong>
            </li>
            <li>
              <span>全部任务</span>
              <strong>{summary.total}</strong>
            </li>
          </ul>
        </div>
      </section>

      <Popup
        visible={Boolean(detail)}
        position="right"
        onMaskClick={() => setDetail(null)}
        bodyStyle={{ width: 520, background: "#fff" }}
      >
        {detailLoading ? (
          <div style={{ padding: 40, textAlign: "center" }}>
            <DotLoading />
          </div>
        ) : detail ? (
          <div className="pc-drawer">
            <h3 className="pc-drawer__title">{detail.title}</h3>
            <p className="pc-course-meta">
              {detail.category ?? "通用课程"} · 共 {detail.itemCount} 项 · {detail.totalMinutes}{" "}
              分钟
            </p>
            <ul className="pc-outline">
              {detail.items.map((item) => (
                <li key={item.itemId}>
                  <span className={`pc-outline__type pc-outline__type--${item.itemType}`}>
                    {item.itemType === "VIDEO"
                      ? "视频"
                      : item.itemType === "AUDIO"
                        ? "音频"
                        : "图文"}
                  </span>
                  <span className="pc-outline__title">{item.title}</span>
                  <span className="pc-outline__meta">
                    {formatDuration(item.durationSec)}
                    {item.required ? " · 必修" : ""}
                  </span>
                </li>
              ))}
            </ul>
            <p className="pc-panel__empty">课程需通过任务下发学习，去「我的任务」继续。</p>
            <Button block color="primary" onClick={() => navigate("/tasks")}>
              去我的任务
            </Button>
          </div>
        ) : null}
      </Popup>
    </div>
  );
}
