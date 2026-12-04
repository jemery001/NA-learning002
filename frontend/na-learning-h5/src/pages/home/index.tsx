import { useIsDesktop } from "@/hooks/useIsDesktop";
import TasksPage from "@/pages/tasks";
import PcHome from "./PcHome";

/** 首页：PC 走门户布局（课程 + 任务 + 概览），移动端沿用任务列表 */
export default function HomePage() {
  const isDesktop = useIsDesktop();
  return isDesktop ? <PcHome /> : <TasksPage />;
}
