/** 默认入口按站点时区复用格式器，文章日期解析与显示规则可独立测试。 */
import { siteTimeZone } from '#argon/site-config';
import { createDateFormatters } from './date-format.ts';

export { parsePostDate } from './date-format.ts';
export const { formatDate, formatPhpDate } = createDateFormatters(siteTimeZone);
