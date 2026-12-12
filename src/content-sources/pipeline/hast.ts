import type { Element, ElementContent, Properties, Text } from 'hast';

const blockElements = new Set([
  'argon-collapse', 'argon-github', 'blockquote', 'details', 'div', 'figure', 'hr', 'ol',
  'p', 'pre', 'section', 'table', 'ul', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
]);

export function h(tagName: string, properties: Properties = {}, children: ElementContent[] = []): Element {
  return { type: 'element', tagName, properties, children };
}

export function textNode(value: string): Text {
  return { type: 'text', value };
}

/** 内联包装中的 hr 等块元素也会让浏览器提前闭合外层段落。 */
export function isBlock(node: ElementContent): boolean {
  return node.type === 'element' && (blockElements.has(node.tagName) || node.children.some(isBlock));
}

export function isSpoiler(node: Element): boolean {
  return node.tagName === 'argon-hidden' || Boolean(node.properties.className?.includes('argon-hidden-text'));
}

/** 标题、脚注和进度条的纯文本只取可见内容。 */
export function visibleText(nodes: ElementContent[]): string {
  return nodes.map((node) => {
    if (node.type === 'text') return node.value;
    if (node.type !== 'element' || isSpoiler(node)) return '';
    return visibleText(node.children);
  }).join('');
}
