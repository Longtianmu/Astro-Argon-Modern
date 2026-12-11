/**
 * 本地存储键名、默认阅读偏好与安全的存储读写工具模块。
 */

/** 访客阅读偏好在 localStorage 中使用的键名集合 */
export const STORAGE_KEYS = {
  colorMode: 'argon-color-mode',
  amoledDark: 'argon-amoled-dark',
  font: 'argon-font',
  cardShadow: 'argon-card-shadow',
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
}

/** 站点默认阅读偏好 */
export interface DefaultPreferences {
  layoutMode: string;
  postColumns: string;
  showBannerWave: boolean;
  frostedGlass: boolean;
  cardRadius: number;
  primaryColor: string;
  defaultColorMode: string;
  enableAmoledDark: boolean;
}

/** 获取默认阅读偏好配置 */
export function getDefaultPreferences(): DefaultPreferences {
  return {
    layoutMode: 'double',
    postColumns: '1',
    showBannerWave: true,
    frostedGlass: false,
    cardRadius: 6,
    primaryColor: '#5e72e4',
    defaultColorMode: 'light',
    enableAmoledDark: true,
  };
}

/** 将六位十六进制颜色值转换为逗号分隔的 RGB 字符串 */
export function hexToRgb(hex: string): string {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) {
    return '94, 114, 228';
  }
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `${r}, ${g}, ${b}`;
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

/** 判断当前是否启用了 AMOLED 纯黑模式 */
export function isAmoledActive(): boolean {
  return (
    document.documentElement.classList.contains('amoled-dark') ||
    readLocalStorage(STORAGE_KEYS.amoledDark) === 'true'
  );
}
