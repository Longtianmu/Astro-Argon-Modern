/** 保留技术名词中符号的含义，纯符号标题用 Unicode 码点生成稳定的 slug。 */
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
