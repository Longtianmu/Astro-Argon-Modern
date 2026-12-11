/**
 * 通用 DOM 查询、去重绑定、按钮状态切换与全局滚动锁工具模块。
 */

/** 根据 ID 获取指定类型的 DOM 元素 */
export function byId<T extends HTMLElement = HTMLElement>(id: string): T | null {
  return document.getElementById(id) as T | null;
}

/** 查询匹配选择器的全部元素并转为数组 */
export function queryAll<T extends Element = HTMLElement>(
  selector: string,
  root: ParentNode = document,
): T[] {
  return Array.from(root.querySelectorAll<T>(selector));
}

/** 标记元素已绑定事件，避免重复绑定 */
export function markElementBound(element: HTMLElement | null): element is HTMLElement {
  if (!element || element.dataset.bound === 'true') {
    return false;
  }
  element.dataset.bound = 'true';
  return true;
}

/** 切换选项按钮的激活高亮样式 */
export function setButtonActive(button: HTMLButtonElement, active: boolean): void {
  button.classList.toggle('argon-accent-bg', active);
  button.classList.toggle('!text-white', active);
  button.classList.toggle('!border-transparent', active);
}

/** 切换主题色圆点按钮的选中外框样式 */
export function setColorSwatchActive(button: HTMLButtonElement, active: boolean): void {
  button.classList.toggle('ring-2', active);
  button.classList.toggle('ring-[var(--argon-text)]', active);
}

/** 根据侧边栏抽屉或代码块全屏状态统一控制 body 滚动锁 */
export function syncBodyScrollLock(): void {
  const drawerOpen = document.documentElement.classList.contains('argon-drawer-open');
  const codeFullscreen = Boolean(document.querySelector('.argon-codeblock.is-fullscreen'));
  document.body.style.overflow = drawerOpen || codeFullscreen ? 'hidden' : '';
}
