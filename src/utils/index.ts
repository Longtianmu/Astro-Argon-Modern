/**
 * 通用工具函数统一导出入口。
 */

export { hexToRgb } from './color';
export { formatDate, formatMonthDay, getDateYear } from './date';
export { slugify } from './slug';
export { buildExcerpt, computeReadingMetrics, stripMarkdown } from './text';
export type { ReadingMetrics } from './text';
export { extractHomeFilter, isPathActive, normalizePath } from './url';
export type { HomeFilterParams } from './url';
