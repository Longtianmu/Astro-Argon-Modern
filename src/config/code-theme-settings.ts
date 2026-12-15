/** 编辑器、静态构建和 WordPress 共用的配色校验。 */
import { z } from 'astro/zod';
import { codeThemeOptions } from './code-theme-catalog.ts';

export const codeColorScopes = {
  keyword: ['keyword', 'storage', 'storage.type', 'storage.modifier'],
  string: ['string', 'string.quoted', 'string.template', 'punctuation.definition.string'],
  variable: ['variable', 'variable.other', 'variable.parameter', 'variable.other.constant'],
  function: ['entity.name.function', 'support.function'],
  comment: ['comment', 'punctuation.definition.comment'],
} as const;

const color = z.string().regex(/^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i, '请输入十六进制颜色。');
const override = z.string().regex(/^#[\da-f]{6}$/i).optional();
const palette = {
  foreground: override, background: override, keyword: override, string: override,
  variable: override, function: override, comment: override,
  commentStyle: z.enum(['normal', 'italic']).optional(),
};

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

export function createCodePalettes(object: typeof z.object | typeof z.strictObject) {
  const side = (type: 'light' | 'dark') => object({
    theme: z.string().refine((id) => id === 'custom' || codeThemeOptions.some((t) => t.type === type && t.id === id),
      '请选择对应明暗模式的代码主题。'),
    custom: importedTheme.optional(),
    colors: object(palette).default({}),
  }).refine((value) => value.theme !== 'custom' || value.custom, {
    path: ['theme'], message: '请先导入 VS Code JSON 主题。',
  });
  return object({ light: side('light'), dark: side('dark') });
}
export const codePalettes = createCodePalettes(z.strictObject);
export type CodePalettes = z.infer<typeof codePalettes>;
