/** 将 Shiki 的动态主题目录缩减为本次站点使用的两份数据，避免 Worker 携带所有主题。 */
import { fileURLToPath } from 'node:url';
import { normalizePath, type Plugin } from 'vite';
import { codeThemeOptions } from '../src/config/code-theme-catalog.ts';
import type { CodePalettes } from '../src/config/code-theme-settings.ts';

export function codeThemePlugin(palettes: CodePalettes): Plugin {
  const catalog = normalizePath(fileURLToPath(new URL('../src/config/code-theme-catalog.ts', import.meta.url)));
  return {
    name: 'argon-selected-shiki-themes',
    enforce: 'pre',
    load(id) {
      if (id !== catalog) return;
      const selected = Object.values(palettes).map(({ theme }) => theme)
        .filter((id) => id !== 'custom' && id !== 'darcula');
      const loaders = selected.map((id) => `case ${JSON.stringify(id)}: return (await import('shiki/themes/${id}.mjs')).default;`);
      return `export const codeThemeOptions = ${JSON.stringify(codeThemeOptions)};
        export async function loadBundledTheme(id) {
          switch (id) { ${loaders.join('\n')} default: throw new Error('未打包的 Shiki 主题 ' + id); }
        }`;
    },
  };
}
