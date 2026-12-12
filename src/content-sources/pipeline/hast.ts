import type { Element, ElementContent, Properties, Root, Text } from 'hast';
import { toText } from 'hast-util-to-text';
import { EXIT, visit } from 'unist-util-visit';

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

/** 保留表格原生布局，窄屏只滚动表格所在的容器。 */
export function wrapTables(tree: Root) {
  visit(tree, 'element', (node, index, parent) => {
    if (node.tagName !== 'table' || !parent || index === undefined) return;
    if (parent.type === 'element' && parent.properties.className?.includes('wp-block-table')) return;
    parent.children[index] = h('div', { className: ['argon-table-scroll'] }, [node]);
  });
}

/** 内联包装中的 hr 等块元素也会让浏览器提前闭合外层段落。 */
export function isBlock(node: ElementContent): boolean {
  return node.type === 'element' && (blockElements.has(node.tagName) || node.children.some(isBlock));
}

export function isSpoiler(node: Element): boolean {
  return node.tagName === 'argon-hidden' || Boolean(node.properties.className?.includes('argon-hidden-text'));
}

/** 目录、摘要和备用检索遵循正文中与 Pagefind 相同的排除标记。 */
export function skipInText(node: Element): boolean {
  return isSpoiler(node) || 'dataPagefindIgnore' in node.properties;
}

/** KaTeX 同时输出 MathML 和视觉排版，只提取一次原公式。 */
export function formulaSource(node: Element) {
  const classes = node.properties.className;
  if (node.tagName !== 'span' || !(classes?.includes('katex') || classes?.includes('katex-display'))) return;
  let source: string | undefined;
  visit(node, 'element', (child) => {
    if (child.tagName !== 'annotation' || child.properties.encoding !== 'application/x-tex') return;
    // TeX 的 % 注释以换行结束，留到汇总摘要时再合并空白。
    source = toText(child, { whitespace: 'pre' });
    return EXIT;
  });
  return source;
}

/** 标题和进度条的纯文本只取可见内容。 */
export function visibleText(nodes: ElementContent[]): string {
  return nodes.map((node) => {
    if (node.type === 'text') return node.value;
    if (node.type !== 'element' || skipInText(node)) return '';
    return formulaSource(node) ?? visibleText(node.children);
  }).join('');
}
