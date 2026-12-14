/** Vite 只内联本站的译文。直接由 Node 执行的 Markdown 插件和测试使用同一份配置。 */
import { siteLanguage } from '#argon/site-config';
import { createTranslator } from './translator.ts';
import { themeMessages } from './i18n-messages.ts';
export { defaultMessages } from './default-messages.ts';

export const themeI18n = import.meta.env?.THEME_I18N ?? themeMessages(siteLanguage);
export const { themeLocale, t, footnoteBackLabel, translateDefault, quantity, archiveDate } = createTranslator(themeI18n);
