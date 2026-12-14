/** HAST 节点构造、表格容器包装及可见文本过滤工具。 */
import type { Element, ElementContent, Properties, Root, Text } from 'hast';
import { toText } from 'hast-util-to-text';
import { EXIT, SKIP, visit } from 'unist-util-visit';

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
    if (parent.type === 'element' && parent.properties.className?.includes('argon-table-scroll')) return;
    parent.children[index] = h('div', { className: ['argon-table-scroll'] }, [node]);
  });
}

/** 内联包装中的 hr 等块元素也会让浏览器提前闭合外层段落。 */
export function isBlock(node: ElementContent): boolean {
  return node.type === 'element' && (blockElements.has(node.tagName) || node.children.some(isBlock));
}

export function isSpoiler(node: Element): boolean {
  return node.tagName === 'argon-hidden';
}

const nonTextTags = new Set(['style', 'script', 'noscript', 'iframe', 'annotation', 'template']);

/** 目录、摘要、阅读统计和全文检索统一跳过的排除区域。 */
export function skipInText(node: Element): boolean {
  return isSpoiler(node) || Boolean(node.properties.hidden) ||
    'dataArgonIgnore' in node.properties || 'dataPagefindIgnore' in node.properties ||
    nonTextTags.has(node.tagName);
}

/** 只把正文中可公开展示的内容图用作候选封面。 */
export function firstArticleImage(tree: Root): string | undefined {
  let source: string | undefined;
  visit(tree, 'element', (node) => {
    const props = node.properties;
    if (skipInText(node) || ['pre', 'code'].includes(node.tagName) ||
      props.className?.some((name) => ['argon-friend-avatar', 'avatar', 'emoji', 'argon-references'].includes(name)) ||
      'dataNoPreview' in props || 'dataFootnotes' in props) return SKIP;
    if (node.tagName !== 'img' || typeof props.src !== 'string') return;
    const src = props.src.trim();
    if (!src || /^(?:[#?]|(?!https?:)[a-z][\w+.-]*:)/i.test(src)) return;
    source = src;
    return EXIT;
  });
  return source;
}

/** KaTeX 同时输出 MathML 和视觉排版，只提取一次原公式；兼容已压平为单文本子节点的公式容器。 */
export function formulaSource(node: Element) {
  const classes = node.properties.className;
  if (node.tagName !== 'span' || !(classes?.includes('katex') || classes?.includes('katex-display'))) return;
  const [only] = node.children;
  if (only?.type === 'text' && node.children.length === 1) return only.value;
  let source: string | undefined;
  visit(node, 'element', (child) => {
    if (child.tagName !== 'annotation' || child.properties.encoding !== 'application/x-tex') return;
    // TeX 的 % 注释以换行结束，留到汇总摘要时再合并空白。
    source = toText(child, { whitespace: 'pre' });
    return EXIT;
  });
  return source;
}

/** 标题、进度条和代码检索共用可见文本提取，保留代码中显式的换行。 */
export function visibleText(nodes: ElementContent[]): string {
  return nodes.map((node) => {
    if (node.type === 'text') return node.value;
    if (node.type !== 'element' || skipInText(node)) return '';
    if (node.tagName === 'br') return '\n';
    return formulaSource(node) ?? visibleText(node.children);
  }).join('');
}
