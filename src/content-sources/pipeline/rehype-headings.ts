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

/** 仅用公开文本生成锚点，保留原始标题节点以便恢复富文本与图片。 */
export function rehypeHeadingOutline() {
  return (article: Root) => {
    const children: Element[] = [];
    const targets: Element[] = [];
    visitPublicHeadings(article, (node, text) => {
      targets.push(node);
      children.push(h(node.tagName, { id: node.properties.id }, [textNode(text)]));
    });
    return { type: 'root' as const, children, article, targets };
  };
}

export function rehypeRestoreArticle() {
  return (outline: Root & { article?: Root; targets?: Element[] }) => {
    const { article, targets, children } = outline;
    if (!article || !targets || targets.length !== children.length) throw new Error('标题大纲与正文不一致。');
    for (const [i, heading] of children.entries()) {
      if (heading.type !== 'element' || typeof heading.properties.id !== 'string') {
        throw new Error('未能取得 Astro 生成的标题锚点。');
      }
      targets[i].properties.id = heading.properties.id;
    }
    return article;
  };
}
