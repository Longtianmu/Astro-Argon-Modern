/** 侧栏抽屉的焦点、背景隔离和链接收起。 */
import { drawerIds } from '@/components/ui/ids';
import { byId, markElementBound, queryAll } from '../core/dom';
import { isolateBackground } from '../core/isolate';
import { isDrawerModeActive, isDrawerOpen, revealCurrentTocLink } from '../core/sidebar';

let restoreBackground: (() => void) | undefined;

/** 只在开关状态变化时移动焦点，避免页面初始化时抢走焦点。 */
export function setDrawerOpen(open: boolean): void {
  const effectiveOpen = open && isDrawerModeActive();
  const keyboard = effectiveOpen && document.activeElement?.matches(':focus-visible');
  const root = document.documentElement;
  if (isDrawerOpen() === effectiveOpen) return;
  root.classList.toggle('argon-drawer-open', effectiveOpen);
  const drawer = byId(drawerIds.panel);
  restoreBackground?.();
  restoreBackground = effectiveOpen && drawer ? isolateBackground(drawer, byId(drawerIds.backdrop)) : undefined;
  if (drawer) {
    if (effectiveOpen) {
      // 可滚动的抽屉自身也是一个键盘停靠点，可以用方向键和翻页键浏览长目录。
      drawer.tabIndex = 0;
      drawer.setAttribute('role', 'dialog');
      drawer.setAttribute('aria-modal', 'true');
      drawer.addEventListener('keydown', keepDrawerFocus);
    } else {
      drawer.removeAttribute('tabindex');
      drawer.removeAttribute('role');
      drawer.removeAttribute('aria-modal');
      drawer.removeEventListener('keydown', keepDrawerFocus);
    }
  }
  const toggle = byId(drawerIds.toggle);
  toggle?.setAttribute('aria-expanded', String(effectiveOpen));
  const focusTarget = effectiveOpen ? byId(drawerIds.close) : toggle;
  focusTarget?.focus({ preventScroll: true });
  if (effectiveOpen && drawer) {
    if (keyboard) drawer.scrollTop = 0;
    else revealCurrentTocLink();
    // 抽屉可能直接滚到长目录中部，焦点必须落到可见的抽屉控件。
    const focusInside = () => {
      if (!drawer.isConnected || !isDrawerOpen()) return;
      const active = drawer.querySelector<HTMLElement>('[data-toc-link][aria-current]');
      const target = drawer.scrollTop && active?.getClientRects().length ? active : focusTarget;
      target?.focus({ preventScroll: true });
    };
    focusInside();
    if (!drawer.contains(document.activeElement)) requestAnimationFrame(focusInside);
  }
}

function keepDrawerFocus(event: KeyboardEvent): void {
  if (event.key !== 'Tab') return;
  const first = event.currentTarget as HTMLElement;
  const controls = queryAll('a[href], button, input, summary, [tabindex]', first)
    .filter((el) => el.tabIndex >= 0 && !el.matches(':disabled') && el.getClientRects().length);
  const last = controls.at(-1);
  if (event.shiftKey && event.target === controls[0]) {
    event.preventDefault();
    first.focus({ preventScroll: true });
    return;
  }
  if (event.target !== (event.shiftKey ? first : last)) return;
  event.preventDefault();
  if (event.shiftKey) last?.focus();
  else first.focus({ preventScroll: true });
}

export function initDrawer(): void {
  // 在链接事件到达 Astro 路由前解除正文的 inert，让锚点能接收焦点。
  const drawer = byId(drawerIds.panel);
  if (markElementBound(drawer)) {
    drawer.addEventListener('click', (event) => {
      if (event.target instanceof Element && event.target.closest('a')) setDrawerOpen(false);
    });
  }
}

/** 关闭分类或标签弹窗时保留抽屉；点击具体词条跳转时一并收起。 */
export function handleDrawerClick(target: HTMLElement): boolean {
  const term = target.closest('.taxonomy-badge');
  if (term) {
    term.closest('dialog')?.close();
    setDrawerOpen(false);
    return true;
  }

  if (target.closest(`#${drawerIds.toggle}`)) {
    setDrawerOpen(!isDrawerOpen());
    return true;
  }

  if (target.closest(`#${drawerIds.backdrop}, #${drawerIds.close}`)) {
    setDrawerOpen(false);
  }

  return false;
}
