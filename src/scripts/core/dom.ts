/** 客户端 DOM 查询、防重复绑定标记与按钮状态辅助函数。 */
export function byId<T extends HTMLElement = HTMLElement>(id: string): T | null {
  return document.getElementById(id) as T | null;
}

export function queryAll<T extends Element = HTMLElement>(
  selector: string,
  root: ParentNode = document,
): T[] {
  return Array.from(root.querySelectorAll<T>(selector));
}

/** 标记元素已绑定事件，避免重复绑定 */
export function markElementBound(element: HTMLElement | null): element is HTMLElement {
  if (!element || element.dataset.bound === 'true') return false;
  element.dataset.bound = 'true';
  return true;
}

/** 由组件根据按钮的可访问状态展示选中样式。 */
export function setButtonActive(button: HTMLButtonElement, active: boolean): void {
  button.setAttribute('aria-pressed', String(active));
}

/** 增强功能不可用时，提供可选中并手动复制的文本。 */
export function copyField(value: string, label: string): HTMLInputElement {
  const input = document.createElement('input');
  input.readOnly = true;
  input.value = value;
  input.setAttribute('aria-label', label);
  input.addEventListener('focus', () => input.select());
  return input;
}
