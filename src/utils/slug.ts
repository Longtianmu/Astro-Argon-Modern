/**
 * URL Slug 生成工具模块，用于将分类、标签等文本转换为规范的路径片段。
 */

/**
 * 将输入字符串规范化为 URL 友好的小写连字符格式，保留 Unicode 字母与数字。
 */
export function slugify(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^\p{L}\p{N}-]+/gu, '');
}
