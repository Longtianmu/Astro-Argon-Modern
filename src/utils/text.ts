/** 文本标题回退、阅读字数与时长统计及纯文本摘要截断工具。 */
import { t } from './i18n.ts';

/** 文章、独立页与检索结果使用相同的空标题回退。 */
export function displayTitle(title: string) {
  return title.trim() || t('无标题');
}

export interface ReadingCounts {
  han: number;
  words: number;
  lines: number;
}

export interface ReadingMetrics {
  /** 文章总字数（含中文字符与英文单词） */
  wordCount: number;
  /** 可选的 Argon 展示口径。普通统计、全文检索与摘要不使用它。 */
  argon?: { list: ReadingCounts; source?: ReadingCounts };
  /** 保留小数，展示时按时长选择合适的单位。 */
  readingMinutes: number;
  hideReadingTime?: boolean;
}

/** 在已计算的截断位置回退孤立的左括号或半个 [12] 引用，保留普通方括号内的文字。 */
export function excerptPrefix(text: string, end: number): string {
  const prefix = text.slice(0, end);
  const partial = /\[\d*$/.exec(prefix.trimEnd());
  if (partial && (partial[0] === '[' || /^\[\d+\]/.test(text.slice(partial.index)))) {
    return prefix.slice(0, partial.index).trimEnd();
  }
  return prefix;
}

/** 按最大字符数截断纯文本并附加省略号。 */
export function buildExcerptFromPlain(plain: string, maxLength = 175): string {
  if (maxLength === 0) return '';
  if (plain.length <= maxLength) return plain;
  let end = 0;
  let count = 0;
  for (const char of plain) {
    if (count++ === maxLength) return `${excerptPrefix(plain, end).trim()}...`;
    end += char.length;
  }
  return plain;
}

/** 汉字逐字计数，英文单词和代码行分别按各自速度计算时长。 */
export function readingMetrics(
  text: string,
  lines: number,
  perMinute: ReadingCounts,
): ReadingMetrics {
  const han = text.match(/\p{Script=Han}/gu)?.length ?? 0;
  const tokens = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]+|[\w\p{Script=Greek}\p{Script=Cyrillic}]+/gu;
  const words = text.match(tokens)?.length ?? 0;
  return estimateReading({ han, words, lines }, perMinute);
}

export function estimateReading({ han, words, lines }: ReadingCounts, perMinute: ReadingCounts): ReadingMetrics {
  return {
    wordCount: han + words + lines,
    readingMinutes: han / perMinute.han + words / perMinute.words + lines / perMinute.lines,
  };
}
