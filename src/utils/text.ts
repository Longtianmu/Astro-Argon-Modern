/** 阅读字数与时长统计及纯文本摘要截断工具。 */

export interface ReadingCounts {
  han: number;
  words: number;
  lines: number;
}

export interface ReadingMetrics {
  /** 文章总字数（含中日韩字符、外文单词与代码词元） */
  wordCount: number;
  /** 保留小数，展示时按时长选择合适的单位。 */
  readingMinutes: number;
  hideReadingTime?: boolean;
}

const cjkPattern = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Bopomofo}]/gu;
const wordPattern = /\p{N}+(?:,\p{N}{3}(?!\p{N}))*(?:\.\p{N}+)*|_*[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N}_]*(?:['’][\p{L}\p{M}\p{N}_]+)*(?:\.\p{N}+)*/gu;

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

/** 逐字统计中日韩与注音字符，其余多语种单词、缩略词、数字与代码标识符按词计数。 */
export function countWords(text: string): { han: number; words: number } {
  const han = text.match(cjkPattern)?.length ?? 0;
  const words = text.replace(cjkPattern, ' ').match(wordPattern)?.length ?? 0;
  return { han, words };
}

/** 仅统计非纯空白的代码行，排除空代码块与视觉空行。 */
export function countCodeLines(code: string): number {
  return code.split(/\r?\n/).filter((line) => line.trim().length > 0).length;
}

/** 正文与代码块词元共同计入总字数，块级代码按非空行数单独估算阅读时长。 */
export function readingMetrics(
  proseText: string,
  codeBlocks: readonly string[],
  perMinute: ReadingCounts,
): ReadingMetrics {
  const prose = countWords(proseText);
  let codeWords = 0;
  let codeLines = 0;
  for (const block of codeBlocks) {
    const code = countWords(block);
    codeWords += code.han + code.words;
    codeLines += countCodeLines(block);
  }
  return {
    wordCount: prose.han + prose.words + codeWords,
    readingMinutes: prose.han / perMinute.han + prose.words / perMinute.words + codeLines / perMinute.lines,
  };
}
