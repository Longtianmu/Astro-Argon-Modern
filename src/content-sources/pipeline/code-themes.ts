/** 在 Shiki 分词前应用配色，Markdown 围栏、HTML 和配置页示例共享同一套规则。 */
import type { ThemeRegistration } from 'shiki';
import { loadBundledTheme } from '../../config/code-theme-catalog.ts';
import { codeColorScopes, type CodePalettes } from '../../config/code-theme-settings.ts';

// 采用 Argon 原站 Darcula 色值，映射到 TextMate 语法作用域。
const darcula: ThemeRegistration = {
  name: 'darcula', type: 'dark', fg: '#bababa', bg: '#2b2b2b',
  tokenColors: [
    { scope: ['keyword', 'storage', 'entity.name.tag', 'variable', 'entity.other.attribute-name'], settings: { foreground: '#cb7832' } },
    { scope: ['constant', 'string.regexp'], settings: { foreground: '#6896ba' } },
    { scope: ['support', 'entity.name.function', 'entity.name.type'], settings: { foreground: '#e0c46c' } },
    { scope: 'string', settings: { foreground: '#6a8759' } },
    { scope: ['comment', 'punctuation.definition.comment'], settings: { foreground: '#7f7f7f' } },
  ],
};

export async function resolveCodeTheme(type: 'light' | 'dark', { theme, custom, colors }: CodePalettes['light']): Promise<ThemeRegistration> {
  const base: ThemeRegistration = theme === 'custom' ? { ...custom, name: 'argon-' + type, type }
    : theme === 'darcula' ? darcula : await loadBundledTheme(theme);
  // Shiki 会给主题补全全局规则，不要修改复用的模块对象或用户原始设置。
  const rules = structuredClone(base.settings ?? base.tokenColors ?? []);
  const globalIndex = rules.findIndex((rule) => !rule.scope && !rule.name);
  const global = rules[globalIndex]?.settings;
  const fg = colors.foreground ?? base.fg ?? global?.foreground ?? base.colors?.['editor.foreground'];
  const bg = colors.background ?? base.bg ?? global?.background ?? base.colors?.['editor.background'];
  if (global) rules[globalIndex] = { settings: { ...global, foreground: fg, background: bg } };
  // 部分主题给特定语言的子作用域单独着色，例如 storage.type.function.js。
  // 一并覆盖这些更具体的选择器，避免通用的 keyword 等规则被原主题压过。
  const scopes = rules.flatMap(({ scope }) => [scope].flat().flatMap((item) => item?.split(',') ?? []))
    .map((item) => item.trim());
  for (const key of Object.keys(codeColorScopes) as (keyof typeof codeColorScopes)[]) {
    const foreground = colors[key];
    const fontStyle = key === 'comment' && colors.commentStyle ? (colors.commentStyle === 'italic' ? 'italic' : '') : undefined;
    if (!foreground && fontStyle === undefined) continue;
    const targets = new Set<string>(codeColorScopes[key]);
    for (const scope of scopes) {
      const leaf = scope.split(/\s+/).at(-1);
      if (codeColorScopes[key].some((base) => leaf === base || leaf?.startsWith(base + '.'))) targets.add(scope);
    }
    rules.push({ scope: [...targets], settings: { foreground, fontStyle } });
  }
  return { ...base, type, fg, bg, settings: rules, tokenColors: undefined };
}

export async function resolveCodeThemes(palettes: CodePalettes) {
  const [light, dark] = await Promise.all([
    resolveCodeTheme('light', palettes.light), resolveCodeTheme('dark', palettes.dark),
  ]);
  return { light, dark };
}
