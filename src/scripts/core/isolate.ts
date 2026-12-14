/** 隔离从浮层到 body 这条路径的兄弟分支。关闭时只恢复本次接管的元素。 */
export function isolateBackground(panel: HTMLElement, backdrop: HTMLElement | null) {
  const changed = new Set<HTMLElement>();
  function isolate(element: Element) {
    // 抽屉可调用同级的分类、标签模态框，不能给对话框本身加 inert。
    if (!(element instanceof HTMLElement) || element === backdrop || element.contains(panel) ||
      element.inert || element.matches('dialog:not([open]), dialog:modal')) return;
    element.inert = true;
    changed.add(element);
  }

  // 浮动提醒、脚注预览等可能在打开后才挂到 body。
  const observer = new MutationObserver((records) => {
    for (const record of records) {
      for (const node of record.addedNodes) if (node instanceof HTMLElement) isolate(node);
    }
  });
  for (let parent = panel.parentElement; parent; parent = parent.parentElement) {
    for (const child of parent.children) isolate(child);
    observer.observe(parent, { childList: true });
    if (parent === document.body) break;
  }

  return () => {
    observer.disconnect();
    for (const element of changed) element.inert = false;
  };
}
