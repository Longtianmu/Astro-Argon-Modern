/** 目录和图片查看器共用折叠判断。仅显式跳转到锚点时才展开祖先。 */
import { revealArticleTab } from './article-tabs';

export function inClosedSection(target: HTMLElement): boolean {
  return Boolean(target.closest('[hidden], details:not([open]), argon-collapse[data-open="false"]'));
}

/** 仅更新直属子元素的开关状态，嵌套折叠块保留各自状态。 */
export function setCollapseOpen(block: HTMLElement, open: boolean, fromAnchor = false): void {
  block.dataset.open = String(open);
  block.toggleAttribute('data-anchor-open', fromAnchor);
  block.querySelector(':scope > .argon-collapse-header')?.setAttribute('aria-expanded', String(open));
  const body = block.querySelector<HTMLElement>(':scope > .argon-collapse-body');
  if (body) body.inert = !open;
}

/** 目录与脚注的目标可能同时位于原生 details 和短代码折叠块内。 */
export function expandAncestorCollapse(target: HTMLElement): void {
  if (target.matches('.argon-tab, .argon-tab-list > button')) revealArticleTab(target);
  for (let current = target.parentElement; current; current = current.parentElement) {
    if (current.classList.contains('argon-tab')) revealArticleTab(current);
    if (current instanceof HTMLDetailsElement) current.open = true;
    if (current.localName === 'argon-collapse' && current.dataset.open !== 'true') {
      setCollapseOpen(current, true, true);
    }
  }
}
