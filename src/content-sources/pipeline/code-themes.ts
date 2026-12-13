/** 在 Shiki 分词前应用配色，Markdown 围栏、HTML 和配置页示例共享同一套规则。 */
import type { ThemeRegistration } from 'shiki';
import { loadBundledTheme } from '../../config/code-theme-catalog.ts';
import { codeColorScopes, type CodePalettes } from '../../config/code-theme-settings.ts';

export async function resolveCodeTheme(type: 'light' | 'dark', { theme, custom, colors }: CodePalettes['light']): Promise<ThemeRegistration> {
  const base: ThemeRegistration = theme === 'custom' ? { ...custom, name: 'argon-' + type, type }
    : await loadBundledTheme(theme);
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
