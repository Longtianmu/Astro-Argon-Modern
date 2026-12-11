/**
 * 通用工具函数统一导出入口。
 */

export { hexToRgb } from './color';
export {
  formatDate,
  formatMonthDay,
  formatPhpDate,
  getDateYear,
} from './date';
export { slugify } from './slug';
export {
  buildExcerpt,
  buildExcerptFromPlain,
  computeReadingMetrics,
  computeReadingMetricsFromPlain,
  stripMarkdown,
} from './text';
export type { ReadingMetrics } from './text';
export { isPathActive, normalizePath } from './url';
