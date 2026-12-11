/**
 * 文本处理与阅读统计工具模块，负责 Markdown 清洗、摘要截取与阅读时长估算。
 */

import readingTime from 'reading-time';

/**
 * 阅读统计指标结果。
 */
export interface ReadingMetrics {
  /** 文章总字数（含中文字符与英文单词） */
  wordCount: number;
  /** 预估阅读分钟数（最少 1 分钟） */
  readingMinutes: number;
}

/**
 * 去除 Markdown 语法标记，提取可用于摘要或字数统计的纯文本。
 * 保留英文复合词中的连字符（如 `Sans-serif`、`CSS-first`）与标识符下划线。
 */
export function stripMarkdown(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]*`/g, ' ')
    .replace(
      /\[(sfriendlinks|friendlinks|timeline|ref)(?:\s+[^\]]*)?\][\s\S]*?\[\/\1\]/gi,
      ' ',
    )
    .replace(
      /\[(github|video|audio|post_time|post_modified_time|br|hr)(?:\s+[^\]]*)?\]/gi,
      ' ',
    )
    .replace(
      /\[\/?(?:noshortcode|collapse|fold|alert|admonition|warning|label|checkbox|todo|progressbar|hidden|hide|spoiler)(?:\s+[^\]]*)?\]/gi,
      ' ',
    )
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, ' ')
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
}

/**
 * 基于已清洗的纯文本直接截取摘要，避免重复执行 `stripMarkdown`。
 */
export function buildExcerptFromPlain(plain: string, maxLength = 140): string {
  if (plain.length <= maxLength) {
    return plain;
  }
  return `${plain.slice(0, maxLength).trim()}...`;
}

/**
 * 根据正文内容截取指定长度的纯文本摘要，超出部分以省略号结尾。
 */
export function buildExcerpt(rawBody: string, maxLength = 140): string {
  return buildExcerptFromPlain(stripMarkdown(rawBody), maxLength);
}

/**
 * 基于已清洗的纯文本直接计算字数与预估阅读时长（兼容中英文混排）。
 */
export function computeReadingMetricsFromPlain(plain: string): ReadingMetrics {
  const cjkMatches = plain.match(/[\u4e00-\u9fff\u3400-\u4dbf]/g);
  const cjkCount = cjkMatches ? cjkMatches.length : 0;
  const nonCjkText = plain.replace(/[\u4e00-\u9fff\u3400-\u4dbf]/g, ' ').trim();
  const latinStats = readingTime(nonCjkText);
  const latinWords = nonCjkText.length > 0 ? latinStats.words : 0;

  const wordCount = cjkCount + latinWords;
  const cjkMinutes = cjkCount / 300;
  const latinMinutes = nonCjkText.length > 0 ? latinStats.minutes : 0;
  const readingMinutes = Math.max(1, Math.ceil(cjkMinutes + latinMinutes));

  return { wordCount, readingMinutes };
}

/**
 * 计算 Markdown 正文的字数与预估阅读时长（兼容中英文混排）。
 */
export function computeReadingMetrics(markdownBody: string): ReadingMetrics {
  return computeReadingMetricsFromPlain(stripMarkdown(markdownBody));
}
