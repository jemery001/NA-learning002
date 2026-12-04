/** localStorage 的安全封装：隐私模式 / 测试环境下不可用时不抛异常 */
const memory = new Map<string, string>();

function safeLocalStorage(): Storage | null {
  try {
    const probe = "__na_probe__";
    window.localStorage.setItem(probe, "1");
    window.localStorage.removeItem(probe);
    return window.localStorage;
  } catch {
    return null;
  }
}

const ls = safeLocalStorage();

export const storage = {
  get(key: string): string | null {
    if (ls) {
      try {
        return ls.getItem(key);
      } catch {
        return memory.get(key) ?? null;
      }
    }
    return memory.get(key) ?? null;
  },

  set(key: string, value: string): void {
    if (ls) {
      try {
        ls.setItem(key, value);
        return;
      } catch {
        // 配额满或隐私模式，退回内存
      }
    }
    memory.set(key, value);
  },

  remove(key: string): void {
    memory.delete(key);
    if (ls) {
      try {
        ls.removeItem(key);
      } catch {
        // ignore
      }
    }
  },

  getJSON<T>(key: string): T | null {
    const raw = this.get(key);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      this.remove(key);
      return null;
    }
  },

  setJSON(key: string, value: unknown): void {
    this.set(key, JSON.stringify(value));
  },
};
