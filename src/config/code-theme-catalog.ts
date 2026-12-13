/** 目录只在本机和构建阶段展开。站点只会得到选中的两套规则。 */
import type { ThemeRegistration } from 'shiki';
import { bundledThemesInfo } from 'shiki/themes';
import argonThemes from './argon-themes.json' with { type: 'json' };

const jetBrains = new Set(['idea', 'intellij-light', 'darcula', 'base16/darcula']);
const shikiIds = new Set<string>(bundledThemesInfo.map(({ id }) => id));
const original = new Map<string, Record<string, string>>();

// 按原表的前景与底色区分明暗，兼容没有 light/dark 后缀的方案。
function brightness(hex: string) {
  const channel = (start: number) => parseInt(hex.slice(start, start + 2), 16);
  return channel(1) * 299 + channel(3) * 587 + channel(5) * 114;
}

export const codeThemeOptions = [
  ...Object.entries(argonThemes).map(([displayName, row]) => {
    // 已保存的同名 Shiki 主题保留原 ID，原版同名项仅在存储时加前缀。
    const id = shikiIds.has(displayName) ? 'argon:' + displayName : displayName;
    original.set(id, row);
    const type = brightness(row.fg) > brightness(row.bg) ? 'dark' as const : 'light' as const;
    const group = jetBrains.has(displayName) ? 'JetBrains' : displayName.startsWith('base16/') ? 'base16' : 'Argon';
    return { id, displayName, type, group };
  }),
  ...bundledThemesInfo.map(({ id, displayName, type }) => ({ id, displayName, type, group: 'Shiki' })),
];

// 左侧为 TextMate 作用域，右侧依次尝试不同版本 Highlight.js 中的类名。
const scopes: [string, ...string[]][] = [
  ['keyword,storage', 'keyword'],
  ['keyword.operator', 'operator', 'keyword'],
  ['comment,punctuation.definition.comment', 'comment'],
  ['string,punctuation.definition.string', 'string'],
  ['string.regexp', 'regexp', 'string'],
  ['constant.character.escape', 'char.escape_', 'string'],
  ['constant.numeric', 'number'],
  ['constant.language', 'literal', 'number'],
  ['constant.other,variable.other.constant', 'variable.constant_', 'symbol', 'literal'],
  ['variable', 'variable'],
  ['variable.parameter', 'params', 'variable'],
  ['variable.language', 'variable.language_', 'variable'],
  ['variable.other.property,support.type.property-name', 'property', 'attr', 'attribute', 'variable'],
  ['entity.name.function,variable.function', 'title.function_', 'function .title', 'title', 'function', 'built_in'],
  ['entity.name.type,entity.name.class', 'title.class_', 'class .title', 'title', 'type'],
  ['support.function,support.class', 'built_in', 'builtin-name'],
  ['support.type,storage.type.primitive', 'type', 'built_in'],
  ['entity.name.tag', 'name', 'selector-tag', 'tag'],
  ['entity.other.attribute-name', 'attr', 'attribute'],
  ['entity.other.attribute-name.class', 'selector-class', 'attribute'],
  ['entity.other.attribute-name.id', 'selector-id', 'attribute'],
  ['punctuation.definition.tag', 'tag'],
  ['punctuation', 'punctuation'],
  ['meta.preprocessor,storage.modifier.import', 'meta'],
  ['markup.heading', 'section', 'title'],
  ['markup.inline.raw', 'code', 'string'],
  ['markup.quote', 'quote', 'comment'],
  ['markup.underline.link', 'link'],
  ['markup.bold', 'strong'],
  ['markup.italic', 'emphasis'],
  ['markup.inserted', 'addition'],
  ['markup.deleted', 'deletion'],
];

export async function loadBundledTheme(id: string): Promise<ThemeRegistration> {
  const row = original.get(id);
  if (row) {
    const tokenColors: NonNullable<ThemeRegistration['tokenColors']> = [];
    for (const [scope, ...classes] of scopes) {
      const style = classes.map((name) => row[name]).find(Boolean);
      if (!style) continue;
      const parts = style.split(' ');
      const foreground = parts[0].startsWith('#') ? parts.shift() : undefined;
      tokenColors.push({ scope: scope.split(','), settings: { foreground, fontStyle: parts.join(' ') } });
    }
    return { name: id, fg: row.fg, bg: row.bg, tokenColors };
  }
  const theme = bundledThemesInfo.find((item) => item.id === id);
  if (!theme) throw new Error('未知的代码主题 ' + id);
  return (await theme.import()).default;
}
