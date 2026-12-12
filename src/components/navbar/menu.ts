import type { ResolvedNavMenuItem } from '@/content-sources';
import { isPathActive } from '@/utils/url';

/** 子项命中时展开并高亮父组，只有自身命中的链接标记为当前页。 */
export function menuState(path: string, item: ResolvedNavMenuItem): { current: boolean; active: boolean } {
  const current = Boolean(item.href && isPathActive(path, item.href));
  const active = current || Boolean(item.children?.some((child) => menuState(path, child).active));
  return { current, active };
}
