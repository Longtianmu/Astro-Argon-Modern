/** 服务端传给首帧脚本的最小配置。 */
import type { SiteConfig } from './schema.ts';

export type ThemeDefaults = Pick<SiteConfig['theme'], 'cardRadius' | 'primaryColor' |
  'defaultColorMode' | 'nightStart' | 'nightEnd' | 'showSideButton' | 'defaultFont' | 'cardShadow' |
  'enableAmoledDark' | 'defaultAmoled' | 'allowUserColorPicker'>;
