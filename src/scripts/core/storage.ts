/** 访客偏好与开发测试会话的存储读写。 */
import { SESSION_KEYS, type EffectivePreferences } from '@/config/preferences';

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

export function removeLocalStorage(key: string): void {
  writeLocalStorage(key, null);
}

export function readSessionStorage<T>(key: string, fallback: T): T {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function writeSessionStorage<T>(key: string, value: T): void {
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // 存储受限时静默忽略
  }
}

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

/** 清除指定测试覆盖项，避免访客在设置弹窗里的操作被会话覆盖项锁死。 */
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
