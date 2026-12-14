/** 页面、Worker 与浏览器复用站点选定的译文，独立渲染器按本次配置创建翻译器。 */
import { siteMessages } from '#argon/site-messages';
import { createTranslator } from './translator.ts';
export { defaultMessages } from './default-messages.ts';

export const { themeLocale, t, footnoteBackLabel, translateDefault, quantity, archiveDate } = createTranslator(siteMessages);
