/** 只在开发服务器中使用，避免设置面板与测试面板互相导入。 */
import { readSessionStorage, removeSessionStorage, writeSessionStorage } from '../core/storage';
import { SESSION_KEYS, type EffectivePreferences } from '../../config/preferences.ts';

export interface TestOverrides {
  primaryColor?: string;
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

export function readTestOverrides(): TestOverrides {
  const value = readSessionStorage<TestOverrides | null>(SESSION_KEYS.testOverrides, null);
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

/** 清除指定的测试覆盖项，避免访客在设置弹窗中的调整被开发预览状态覆盖。 */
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
