/** 访客偏好与开发测试会话的存储读写。 */
import { SESSION_KEYS, type EffectivePreferences } from '@/config/preferences';

/** 开发测试面板覆盖配置项 */
export interface TestOverrides {
  layoutMode?: string;
  postColumns?: string;
  hideWave?: boolean;
  frostedGlass?: boolean;
  cardRadius?: number;
  colorMode?: string;
  font?: EffectivePreferences['font'];
  cardShadow?: EffectivePreferences['cardShadow'];
  filter?: EffectivePreferences['filter'];
}

/** 写入受限时在当前标签页保留偏好，null 表示已恢复默认值。 */
export function writeLocalStorage(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
    delete window.__argonLocalOverrides?.[key];
  } catch {
    window.__argonLocalOverrides ??= {};
    window.__argonLocalOverrides[key] = value;
  }
}

/** 安全移除 localStorage 中的指定键 */
export function removeLocalStorage(key: string): void {
  writeLocalStorage(key, null);
}

/** 安全读取 sessionStorage 中的 JSON 对象 */
export function readSessionStorage<T>(key: string, fallback: T): T {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

/** 安全写入 JSON 对象到 sessionStorage */
export function writeSessionStorage<T>(key: string, value: T): void {
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // 存储受限时静默忽略
  }
}

/** 安全移除 sessionStorage 中的指定键 */
export function removeSessionStorage(key: string): void {
  try {
    sessionStorage.removeItem(key);
  } catch {
    // 存储受限时静默忽略
  }
}

export function readTestOverrides(): TestOverrides {
  const value = readSessionStorage<TestOverrides | null>(SESSION_KEYS.testOverrides, null);
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

/** 清除开发测试覆盖项中的指定字段，确保访客在设置弹窗中的操作不被会话覆盖项锁死 */
export function clearTestOverrideKeys(...keys: Array<keyof TestOverrides>): void {
  const current = readTestOverrides();
  let changed = false;
  for (const key of keys) {
    if (key in current) {
      delete current[key];
      changed = true;
    }
  }
  if (!changed) return;

  if (Object.keys(current).length === 0) {
    removeSessionStorage(SESSION_KEYS.testOverrides);
  } else {
    writeSessionStorage(SESSION_KEYS.testOverrides, current);
  }
}
