/** 服务端传给首帧脚本的最小配置。 */
import type { SiteConfig } from './schema.ts';

export type ThemeDefaults = Pick<SiteConfig['theme'], 'frostedGlass' | 'cardRadius' | 'primaryColor' |
  'defaultColorMode' | 'nightStart' | 'nightEnd' | 'showSideButton' | 'defaultFont' | 'cardShadow' |
  'enableAmoledDark' | 'defaultAmoled' | 'allowUserColorPicker'> & {
  layoutMode: SiteConfig['layout']['mode'];
  postColumns: `${SiteConfig['layout']['postListColumns']}`;
  showBannerWave: boolean;
  enableTestSwitcher?: boolean;
};
