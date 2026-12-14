/** 访客设置与测试面板共用的显示选项。 */
export const colorModes = [
  { value: 'light', label: '日间' },
  { value: 'dark', label: '夜间' },
  { value: 'amoled', label: 'AMOLED 纯黑' },
  { value: 'system', label: '跟随系统' },
  { value: 'schedule', label: '定时切换' },
] as const;

// 字体和阴影支持设置站点默认值，访客可自行切换。
export const fontOptions = [
  { value: 'sans', label: 'Sans Serif' },
  { value: 'serif', label: 'Serif' },
] as const;

export const shadowOptions = [
  { value: 'default', label: '浅阴影' },
  { value: 'big', label: '深阴影' },
] as const;

export const filterModes = [
  { value: 'off', label: '关闭', message: '关闭滤镜' },
  { value: 'sunset', label: '日落' },
  { value: 'dark', label: '暗化' },
  { value: 'grayscale', label: '灰度' },
] as const;

export const layoutOptions = [
  { value: 'single', label: '单栏' },
  { value: 'double', label: '双栏' },
  { value: 'double-reverse', label: '双栏反转' },
  { value: 'triple', label: '三栏' },
] as const;

export const postListOptions = [
  { value: 1, label: '单列' },
  { value: 2, label: '双列' },
  { value: 'masonry', label: '双列瀑布流' },
  { value: 'masonry-3', label: '三列瀑布流' },
  { value: 'masonry-auto', label: '自适应瀑布流' },
] as const;

export const maxCardRadius = 30;

export type LayoutMode = (typeof layoutOptions)[number]['value'];
export type ColorMode = (typeof colorModes)[number]['value'];
