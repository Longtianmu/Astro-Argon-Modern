/** 顶栏和侧栏共用分组动作，菜单数据分别解析。 */
import type { SiteConfig } from '@/config';
import type { ResolvedNavMenuItem } from '@/content-sources';
import { isPathActive, withoutBase } from '../../utils/url.ts';

export interface MenuProps {
  menus: ResolvedNavMenuItem[];
  groupAction: SiteConfig['navbar']['groupAction'];
}

/** 只禁用分组标题的链接，子项命中时父级仍应展开并高亮。 */
export function menuState(path: string, item: ResolvedNavMenuItem, groupAction: MenuProps['groupAction']): {
  href?: string;
  current: boolean;
  active: boolean;
} {
  const href = item.children?.length && groupAction === 'expand' ? undefined : item.href;
  const current = Boolean(item.href && isPathActive(withoutBase(path), withoutBase(item.href)));
  const active = current || Boolean(item.children?.some((child) => menuState(path, child, groupAction).active));
  return { href, current, active };
}
