import { useEffect, useState } from "react";

/** 视口判定：>=1024px 视为 PC 布局（参考图按 1440 宽设计） */
export function useIsDesktop(query = "(min-width: 1024px)"): boolean {
  const [isDesktop, setIsDesktop] = useState(
    () => typeof window !== "undefined" && window.matchMedia(query).matches,
  );

  useEffect(() => {
    const mql = window.matchMedia(query);
    const handler = () => {
      // 断点变化时同步布局模式（外部环境变化，不是渲染派生值）
      // oxlint-disable-next-line react/set-state-in-effect
      setIsDesktop(mql.matches);
    };
    handler();
    mql.addEventListener("change", handler);
    return () => mql.removeEventListener("change", handler);
  }, [query]);

  return isDesktop;
}
