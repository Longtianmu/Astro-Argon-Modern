/** WordPress 按需载入构建时选中的两套主题，Worker 不依赖主题目录。 */
import { codeThemes } from '#argon/code-themes';
import { createHighlight } from './shiki.ts';

export { codeThemes };
export const highlight = createHighlight(codeThemes);
