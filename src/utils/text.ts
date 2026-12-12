/** 纯文本摘要截取与多语言阅读时长估算。 */
export interface ReadingMetrics {
  /** 文章总字数（含中文字符与英文单词） */
  wordCount: number;
  /** 保留小数，展示时按时长选择合适的单位。 */
  readingMinutes: number;
  hideReadingTime?: boolean;
}

/** 按最大字符数截断纯文本并附加省略号。 */
export function buildExcerptFromPlain(plain: string, maxLength = 175): string {
  if (plain.length <= maxLength) return plain;
  return `${plain.slice(0, maxLength).trim()}...`;
}

/** 汉字逐字计数，英文单词和代码行分别按各自速度计算时长。 */
export function readingMetrics(
  text: string,
  lines: number,
  perMinute: { han: number; words: number; lines: number },
): ReadingMetrics {
  const han = text.match(/\p{Script=Han}/gu)?.length ?? 0;
  const tokens = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]+|[\w\p{Script=Greek}\p{Script=Cyrillic}]+/gu;
  const words = text.match(tokens)?.length ?? 0;
  return {
    wordCount: han + words + lines,
    readingMinutes: han / perMinute.han + words / perMinute.words + lines / perMinute.lines,
  };
}
