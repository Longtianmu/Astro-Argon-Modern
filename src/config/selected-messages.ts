/** Node 直接运行时从语言选择译文，构建时由站点插件内联相同结果。 */
import { siteLanguage } from '#argon/site-config';
import { themeMessages } from '../utils/i18n-messages.ts';

export const siteMessages = themeMessages(siteLanguage);
