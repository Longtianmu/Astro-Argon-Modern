export function readLocalStorage(key: string): string | null {
  const memory = window.__argonTheme?.memory;
  if (memory && key in memory) return memory[key];
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** 存储写入受限时在当前标签页内存保留偏好，null 表示恢复默认值。 */
export function writeLocalStorage(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
    delete window.__argonTheme?.memory?.[key];
  } catch {
    const theme = window.__argonTheme ??= {};
    (theme.memory ??= {})[key] = value;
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
