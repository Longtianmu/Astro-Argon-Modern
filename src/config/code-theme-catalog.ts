/** Node 读取当前安装的 Shiki 主题。构建时只给站点打包选中的主题。 */
import { bundledThemesInfo } from 'shiki/themes';

export const codeThemeOptions = bundledThemesInfo.map(({ id, displayName, type }) => ({ id, displayName, type }));
codeThemeOptions.push({ id: 'darcula', displayName: 'Darcula · Argon', type: 'dark' });

export async function loadBundledTheme(id: string) {
  const theme = bundledThemesInfo.find((item) => item.id === id);
  if (!theme) throw new Error('未知的 Shiki 主题 ' + id);
  return (await theme.import()).default;
}
