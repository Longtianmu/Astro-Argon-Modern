/** 导航菜单项的当前页与父级高亮状态计算。 */
import type { ResolvedNavMenuItem } from '@/content-sources';
import { isPathActive, withoutBase } from '@/utils/url';

/** 子菜单命中当前路由时展开并高亮父级，仅将自身命中的链接标为当前页。 */
export function menuState(path: string, item: ResolvedNavMenuItem): { current: boolean; active: boolean } {
  const current = Boolean(item.href && isPathActive(withoutBase(path), withoutBase(item.href)));
  const active = current || Boolean(item.children?.some((child) => menuState(path, child).active));
  return { current, active };
}
