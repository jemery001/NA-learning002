import { useCallback, useEffect, useState } from "react";
import type { PageData } from "@/types/domain";

/**
 * 分页列表通用逻辑：统一 loading / 分页 / 刷新。
 * 私服组件库到位后可替换为 BaseProTable 的 requestListFn，页面调用方式不变。
 *
 * 说明：这里刻意用「加载函数 + 依赖数组」而不是把 load 放进 effect 依赖——
 * 调用方通常传内联箭头函数，放进依赖会导致每次渲染重复请求。
 */
export function usePagedQuery<T>(
  load: (pageNum: number, pageSize: number) => Promise<PageData<T>>,
  deps: readonly unknown[],
  onError?: (error: unknown) => void,
) {
  const [list, setList] = useState<T[]>([]);
  const [total, setTotal] = useState(0);
  const [pageNum, setPageNum] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [loading, setLoading] = useState(false);

  const fetchPage = useCallback(
    async (nextPage: number, nextSize: number) => {
      setLoading(true);
      try {
        const data = await load(nextPage, nextSize);
        setList(data.list ?? []);
        setTotal(data.total ?? 0);
        setPageNum(nextPage);
        setPageSize(nextSize);
      } catch (error) {
        onError?.(error);
      } finally {
        setLoading(false);
      }
    },
    [load, onError],
  );

  useEffect(() => {
    let cancelled = false;
    // 请求生命周期状态（loading/数据）不是渲染派生值，属于合法的外部数据同步
    // oxlint-disable-next-line react/set-state-in-effect
    setLoading(true);
    load(1, 20)
      .then((data) => {
        if (cancelled) return;
        setList(data.list ?? []);
        setTotal(data.total ?? 0);
        setPageNum(1);
      })
      .catch((error: unknown) => {
        if (!cancelled) onError?.(error);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // 依赖由调用方显式给出（筛选条件变化即回到第一页）
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return {
    list,
    total,
    pageNum,
    pageSize,
    loading,
    reload: () => fetchPage(pageNum, pageSize),
    changePage: fetchPage,
  };
}
