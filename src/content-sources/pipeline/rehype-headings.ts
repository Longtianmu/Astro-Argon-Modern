/** Markdown 和 WordPress 共用的公开标题提取。 */
import type { MarkdownHeading } from 'astro';
import type { Element, Root } from 'hast';
import { SKIP, visit } from 'unist-util-visit';

import { skipInText, visibleText } from './hast.ts';

export const headingTag = /^h[1-6]$/;

export function visitPublicHeadings(article: Root, collect: (node: Element, text: string) => void) {
  visit(article, 'element', (node) => {
    if (skipInText(node)) return SKIP;
    if (!headingTag.test(node.tagName)) return;
    const text = visibleText(node.children).trim();
    if (text) collect(node, text);
  });
}

/** 在 Astro 补写 ID 前预留全文锚点，包括标题之后的手写 ID、脚注及命名链接。 */
export function markdownAnchors(article: Root) {
  const reserved = new Map<string, Element>();
  const automatic: Element[] = [];
  const explicit: Element[] = [];
  visit(article, 'element', (node) => {
    const { id, name } = node.properties;
    const heading = headingTag.test(node.tagName);
    if (heading) (id ? explicit : automatic).push(node);
    if (id && (!heading || !reserved.has(id))) reserved.set(id, node);
    if (node.tagName === 'a' && typeof name === 'string') reserved.set(name, node);
  });

  // 普通元素、命名链接和首个显式标题保留原名。后续同名标题和自动标题共用递增后缀。
  const next = new Map<string, number>();
  function allocate(node: Element, base: string) {
    let slug = base;
    let index = next.get(base) ?? 1;
    while (reserved.has(slug)) slug = base + '-' + index++;
    next.set(base, index);
    reserved.set(slug, node);
    node.properties.id = slug;
    return slug;
  }
  for (const node of explicit) {
    const id = node.properties.id!;
    if (reserved.get(id) !== node) allocate(node, id);
  }

  return (slugify: (text: string) => string) => {
    // Astro 也会给隐藏标题分配 ID。只按可见文本重新分配，保留原有富文本结构。
    for (const node of automatic) delete node.properties.id;
    const headings: MarkdownHeading[] = [];
    visitPublicHeadings(article, (node, text) => {
      const slug = node.properties.id || allocate(node, slugify(text) || 'section');
      headings.push({ depth: Number(node.tagName[1]), slug, text });
    });
    return headings;
  };
}
