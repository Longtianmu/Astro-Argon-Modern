/** 提取公开标题大纲供 Astro 生成唯一 ID，再还原完整正文树。 */
import type { Element, Root } from 'hast';
import { SKIP, visit } from 'unist-util-visit';

import { h, skipInText, textNode, visibleText } from './hast.ts';

export const headingTag = /^h[1-6]$/;

export function visitPublicHeadings(article: Root, collect: (node: Element, text: string) => void) {
  visit(article, 'element', (node) => {
    if (skipInText(node)) return SKIP;
    if (!headingTag.test(node.tagName)) return;
    const text = visibleText(node.children).trim();
    if (text) collect(node, text);
  });
}

/** Astro 会为标题生成唯一 ID；通过共享引用将 ID 写回原节点，同时保留正文中的完整标题与图片。 */
export function rehypeHeadingOutline() {
  return (article: Root) => {
    const children: Element[] = [];
    visitPublicHeadings(article, (node, text) => {
      children.push(h(node.tagName, node.properties, [textNode(text)]));
    });
    return { type: 'root' as const, children, article };
  };
}

export function rehypeRestoreArticle() {
  return (outline: Root & { article?: Root }) => outline.article;
}
