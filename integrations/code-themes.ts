/** 将 Shiki 的动态主题目录缩减为本次站点使用的两份数据，避免 Worker 携带所有主题。 */
import { fileURLToPath } from 'node:url';
import { normalizePath, type Plugin } from 'vite';
import { codeThemeOptions, loadBundledTheme } from '../src/config/code-theme-catalog.ts';
import type { CodePalettes } from '../src/config/code-theme-settings.ts';

export function codeThemePlugin(palettes: CodePalettes): Plugin {
  const catalog = normalizePath(fileURLToPath(new URL('../src/config/code-theme-catalog.ts', import.meta.url)));
  return {
    name: 'argon-selected-shiki-themes',
    enforce: 'pre',
    async load(id) {
      if (id !== catalog) return;
      const selected = Object.values(palettes).map(({ theme }) => theme).filter((id) => id !== 'custom');
      const entries = await Promise.all(selected.map(async (id) => [id, await loadBundledTheme(id)]));
      const options = codeThemeOptions.filter(({ id }) => selected.includes(id));
      return `export const codeThemeOptions = ${JSON.stringify(options)};
        const themes = new Map(${JSON.stringify(entries)});
        export async function loadBundledTheme(id) {
          if (!themes.has(id)) throw new Error('未打包的代码主题 ' + id);
          return themes.get(id);
        }`;
    },
  };
}
