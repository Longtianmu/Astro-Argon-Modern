/** 只在开发服务器中使用，避免设置面板与测试面板互相导入。 */
import { readLocalStorage, readSessionStorage, removeSessionStorage, writeSessionStorage } from '../core/storage';
import { previewKeys } from '../core/preference-keys';
import type { EffectivePreferences } from '../core/preferences';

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

export function readTestOverrides(): TestOverrides {
  const value = readSessionStorage<TestOverrides | null>(previewKeys.overrides, null);
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

/** 预览主色在同源标签页之间共享，其他预览项仅在当前标签页生效。 */
export function readPreview() {
  return { ...readTestOverrides(), primaryColor: readLocalStorage(previewKeys.primaryColor) };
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
    removeSessionStorage(previewKeys.overrides);
  } else {
    writeSessionStorage(previewKeys.overrides, current);
  }
}
