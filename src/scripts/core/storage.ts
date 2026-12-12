/**
 * 本地存储键名、开发覆盖项接口与安全的存储读写工具模块。
 */

/** 访客阅读偏好在 localStorage 中使用的键名集合（供 ThemeInitScript 与客户端模块共享） */
export const STORAGE_KEYS = {
  colorMode: 'argon-color-mode',
  amoledDark: 'argon-amoled-dark',
  font: 'argon-font',
  cardShadow: 'argon-card-shadow',
  cardRadius: 'argon-card-radius',
  filter: 'argon-filter',
  primaryColor: 'argon-primary-color',
} as const;

/** 开发测试面板在 sessionStorage 中使用的键名集合 */
export const SESSION_KEYS = {
  testOverrides: 'argon-dev-test-overrides',
} as const;

/** 开发测试面板覆盖配置项 */
export interface TestOverrides {
  layoutMode?: string;
  postColumns?: string;
  hideWave?: boolean;
  frostedGlass?: boolean;
  cardRadius?: number;
  primaryColor?: string;
  colorMode?: string;
  font?: 'sans' | 'serif';
  cardShadow?: 'default' | 'big';
  filter?: 'off' | 'sunset' | 'dark' | 'grayscale';
}

/** 安全读取 localStorage 字符串值 */
export function readLocalStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** 安全写入 localStorage 字符串值 */
export function writeLocalStorage(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // 隐私模式或存储受限时静默忽略
  }
}

/** 安全移除 localStorage 中的指定键 */
export function removeLocalStorage(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // 隐私模式或存储受限时静默忽略
  }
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

/** 清除开发测试覆盖项中的指定字段，确保访客在设置弹窗中的操作不被会话覆盖项锁死 */
export function clearTestOverrideKeys(...keys: Array<keyof TestOverrides>): void {
  const current = readSessionStorage<TestOverrides>(SESSION_KEYS.testOverrides, {});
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

/** 判断当前文档是否实际处于 AMOLED 纯黑渲染态 */
export function isAmoledRendered(): boolean {
  return document.documentElement.classList.contains('amoled-dark');
}

/** 判断当前生效的 AMOLED 偏好是否为开启（与当前是否处于日间/夜间解耦） */
export function isAmoledPreferred(): boolean {
  return document.documentElement.getAttribute('data-amoled-pref') === 'true';
}
