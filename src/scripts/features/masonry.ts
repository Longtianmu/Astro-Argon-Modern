/** 按含内边距的主栏宽度判断列数，侧栏换位和折叠也会触发重排。 */
export function masonryColumns(mode: string | undefined, width: number, count: number) {
  if (!mode?.startsWith('masonry')) return 1;
  const columns = mode === 'masonry-3' || (mode === 'masonry-auto' && width > 1000) ? 3 : 2;
  return width < (columns === 3 ? 800 : 650) ? 1 : Math.max(1, Math.min(columns, count));
}
