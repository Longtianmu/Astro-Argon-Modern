/** 迁移后的 Markdown 和 WordPress 都可能包含旧主题已渲染的 HTML。 */
import type { Element } from 'hast';
import { renderHiddenHast } from './renderers.ts';

/** 先把折叠区块转为原生标签，以便 WordPress 清理器保留 open。 */
export function normalizeLegacyCollapse(node: Element) {
  const classes = node.properties.className;
  if (classes?.includes('collapse-block') && node.tagName !== 'details') {
    node.tagName = 'details';
    node.properties.open = !classes.includes('collapsed');
  } else if (classes?.includes('collapse-block-title')) {
    node.tagName = 'summary';
  }
}

/** 远程输入只在清理后调用。两种遮罩标记均由本地模板补齐键盘交互和检索排除属性。 */
export function restoreLegacyMarkup(node: Element) {
  const { className, title } = node.properties;
  if (className?.includes('reference-list') && !className.includes('argon-references-list')) {
    className.push('argon-references-list');
  }
  if (node.tagName !== 'argon-hidden' && !className?.includes('argon-hidden-text')) return;
  const background = className?.includes('argon-hidden-background') || className?.includes('argon-hidden-text-background');
  const tip = typeof title === 'string' ? title : '';
  const hidden = renderHiddenHast({ type: background ? 'background' : 'blur', tip }, node.children);
  node.tagName = hidden.tagName;
  node.children = hidden.children;
  Object.assign(node.properties, hidden.properties);
}
