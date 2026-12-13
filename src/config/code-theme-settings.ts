/** 编辑器、静态构建和 WordPress 共用的配色校验与旧版预设迁移。 */
import { z } from 'astro/zod';
import { codeThemeOptions } from './code-theme-catalog.ts';

export const legacyCodeThemes = {
  github: ['github-light', 'github-dark'],
  vitesse: ['vitesse-light', 'vitesse-dark'],
  catppuccin: ['catppuccin-latte', 'catppuccin-mocha'],
  'rose-pine': ['rose-pine-dawn', 'rose-pine'],
  one: ['one-light', 'one-dark-pro'],
} as const;

export const codeColorScopes = {
  keyword: ['keyword', 'storage', 'storage.type', 'storage.modifier'],
  string: ['string', 'string.quoted', 'string.template', 'punctuation.definition.string'],
  variable: ['variable', 'variable.other', 'variable.parameter', 'variable.other.constant'],
  function: ['entity.name.function', 'support.function'],
  comment: ['comment', 'punctuation.definition.comment'],
} as const;

const color = z.string().regex(/^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i, '请输入十六进制颜色。');
const override = z.string().regex(/^#[\da-f]{6}$/i).optional();
const palette = z.strictObject({
  foreground: override, background: override, keyword: override, string: override,
  variable: override, function: override, comment: override,
  commentStyle: z.enum(['normal', 'italic']).optional(),
});

// 只保留渲染代码所需的 VS Code 字段。主题不能指定外部文件、任意 CSS 或加载脚本。
const tokenRule = z.object({
  scope: z.union([z.string(), z.array(z.string())]).optional(),
  settings: z.object({
    foreground: color.optional(),
    background: color.optional(),
    fontStyle: z.string().regex(/^(?:(?:italic|bold|underline|strikethrough)|\s)*$/).optional(),
  }),
});
const importedTheme = z.object({
  name: z.string().trim().max(150).optional(),
  colors: z.object({ 'editor.foreground': color.optional(), 'editor.background': color.optional() }).optional(),
  tokenColors: z.array(tokenRule).min(1, '主题需要非空的 tokenColors 数组。'),
  include: z.never().optional(),
});

function side(type: 'light' | 'dark') {
  return z.strictObject({
    theme: z.string().refine((id) => id === 'custom' || codeThemeOptions.some((t) => t.type === type && t.id === id),
      '请选择对应明暗模式的代码主题。'),
    custom: importedTheme.optional(),
    colors: palette.default({}),
  }).refine((value) => value.theme !== 'custom' || value.custom, {
    path: ['theme'], message: '请先导入 VS Code JSON 主题。',
  });
}
export const codePalettes = z.strictObject({ light: side('light'), dark: side('dark') });
export type CodePalettes = z.infer<typeof codePalettes>;

export function legacyPalettes(key: keyof typeof legacyCodeThemes = 'github'): CodePalettes {
  const [light, dark] = legacyCodeThemes[key];
  return { light: { theme: light, colors: {} }, dark: { theme: dark, colors: {} } };
}
