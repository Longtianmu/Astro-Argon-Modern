/** 仅 Node 加载完整目录。Worker 使用构建时已合并过自定义颜色的主题。 */
import { siteConfig } from '#argon/site-config';
import { resolveCodeThemes } from './code-themes.ts';

export const codeThemes = await resolveCodeThemes(siteConfig.posts.codePalettes);
