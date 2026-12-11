/** 访客设置与测试面板共用的显示选项。 */
export const colorModes = [
  { value: 'light', label: '日间' },
  { value: 'dark', label: '夜间' },
  { value: 'amoled', label: 'AMOLED 纯黑' },
  { value: 'system', label: '跟随系统' },
] as const;

export const visitorColorModes = colorModes.filter(({ value }) => value !== 'amoled');

export const fontOptions = [
  { value: 'sans', label: 'Sans-serif', className: '' },
  { value: 'serif', label: 'Serif', className: 'font-serif' },
] as const;

export const shadowOptions = [
  { value: 'default', label: '浅阴影' },
  { value: 'big', label: '深阴影' },
] as const;

export const filterModes = [
  { value: 'off', label: '关闭' },
  { value: 'sunset', label: '日落' },
  { value: 'dark', label: '暗淡' },
  { value: 'grayscale', label: '黑白' },
] as const;
