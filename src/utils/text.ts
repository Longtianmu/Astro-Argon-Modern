/**
 * 文本处理与阅读统计工具模块，负责 Markdown 清洗、摘要截取与阅读时长估算。
 */

import { stripShortcodes } from './shortcodes';

/**
 * 阅读统计指标结果。
 */
export interface ReadingMetrics {
  /** 文章总字数（含中文字符与英文单词） */
  wordCount: number;
  /** 保留小数，展示时按时长选择合适的单位。 */
  readingMinutes: number;
}

/**
 * 去除 Markdown 语法标记，提取可用于摘要或字数统计的纯文本。
 * 保留英文复合词中的连字符（如 `Sans-serif`、`CSS-first`）与标识符下划线。
 */
export function markdownSummary(raw: string) {
  let lines = 0;
  const prose = raw
    .replace(/^ {0,3}(`{3,}|~{3,})[^\n]*\n([\s\S]*?)^ {0,3}\1[ \t]*\r?$/gm, (_match, _fence, code: string) => {
      lines += codeLineCount(code);
      return ' ';
    })
    .replace(/`[^`]*`/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
  const text = stripShortcodes(prose)
    .replace(/<!--[\s\S]*?-->|<\/?[a-z][\w:-]*(?:\s[^>]*)?\/?>/gi, ' ')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*>+\s?/gm, '')
    .replace(/^\s*(?:[-*_]\s*){3,}$/gm, ' ')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*\|?(?:\s*:?-{3,}:?\s*\|)+\s*$/gm, ' ')
    .replace(/\|/g, ' ')
    .replace(/(\*\*|__|~~|\*)/g, '')
    .replace(/(^|\s)_+|_+(\s|$)/g, '$1$2')
    .replace(/\s+/g, ' ')
    .trim();
  return { text, metrics: computeReadingMetricsFromPlain(text, lines) };
}

export function stripMarkdown(raw: string): string {
  return markdownSummary(raw).text;
}

export function codeLineCount(code: string): number {
  return code ? code.replace(/\r?\n$/, '').split('\n').length : 0;
}

/**
 * 基于已清洗的纯文本直接截取摘要，避免重复执行 `stripMarkdown`。
 */
export function buildExcerptFromPlain(plain: string, maxLength = 175): string {
  if (plain.length <= maxLength) {
    return plain;
  }
  return `${plain.slice(0, maxLength).trim()}...`;
}

/**
 * 根据正文内容截取指定长度的纯文本摘要，超出部分以省略号结尾。
 */
export function buildExcerpt(rawBody: string, maxLength?: number): string {
  return buildExcerptFromPlain(stripMarkdown(rawBody), maxLength);
}

/**
 * 汉字逐字计数，其余连续词组和代码行分别计时。
 */
export function computeReadingMetricsFromPlain(plain: string, lines = 0): ReadingMetrics {
  const han = plain.match(/\p{Script=Han}/gu)?.length ?? 0;
  const tokens = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]+|[\w\p{Script=Greek}\p{Script=Cyrillic}]+/gu;
  const words = plain.match(tokens)?.length ?? 0;
  return { wordCount: han + words + lines, readingMinutes: han / 300 + words / 160 + lines / 20 };
}

/**
 * 计算 Markdown 正文的字数与预估阅读时长（兼容中英文混排）。
 */
export function computeReadingMetrics(markdownBody: string): ReadingMetrics {
  return markdownSummary(markdownBody).metrics;
}
