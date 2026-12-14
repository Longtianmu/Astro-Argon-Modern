import type { Properties } from 'hast';

/** 两种内容源都保留首屏图片的显式加载指令和作者指定的解码方式。 */
export function applyImageLoading(props: Properties, lazyImages: boolean) {
  props.loading = lazyImages && props.loading !== 'eager' ? 'lazy' : 'eager';
  props.decoding ??= 'async';
}
