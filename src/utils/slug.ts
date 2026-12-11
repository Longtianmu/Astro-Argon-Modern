/**
 * URL Slug 生成工具模块，用于将分类、标签等文本转换为确定性的 URL 规范化路径片段。
 */

/**
 * 将输入字符串规范化为 URL 友好的小写连字符格式。
 * 在去除标点前优先转译常见技术符号（`++`、`+`、`#`、`&`），空结果时回退为确定性 Unicode 码点标识。
 */
export function slugify(value: string): string {
  const trimmed = value.trim();
  const normalized = trimmed
    .toLowerCase()
    .replace(/\+\+/g, '-plus-plus-')
    .replace(/\+/g, '-plus-')
    .replace(/#/g, '-sharp-')
    .replace(/&/g, '-and-')
    .replace(/[\s.]+/g, '-')
    .replace(/[^\p{L}\p{N}-]+/gu, '')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');

  if (normalized) {
    return normalized;
  }

  if (!trimmed) {
    return 'term';
  }

  return (
    'term-' +
    Array.from(trimmed)
      .map((ch) => (ch.codePointAt(0) ?? 0).toString(16))
      .join('-')
  );
}
