import type { SiteConfig } from '@/config';

type Banner = SiteConfig['banner'];

/** 只有站点首页占满首屏，其他页面仍要立即加载首卡。 */
export function bannerSize(size: Banner['size'], home: boolean) {
  return size === 'fullscreen' && !home ? 'full' : size;
}

/** 详情封面优先于透明设置。动态壁纸也保留横幅的下载优先级。 */
export function bannerImage({ size, transparent, coverImage }: Pick<Banner, 'size' | 'transparent' | 'coverImage'>, pageCover?: string) {
  const clear = transparent && !pageCover;
  return { clear, image: clear || size === 'hide' ? undefined : pageCover || coverImage };
}
