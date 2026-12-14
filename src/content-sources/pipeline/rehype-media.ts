import type { Element, Root } from 'hast';
import { SKIP, visit } from 'unist-util-visit';
import { applyImageLoading } from './media.ts';
import { renderCodeBlock } from './rehype-codeblock.ts';
import type { CodeOptions } from './render-settings.ts';
import type { Highlight } from './shiki.ts';

/** 已高亮围栏跳过二次转换，手写 HTML 和关闭高亮的围栏共用此处理。 */
export function rehypeArticleMedia(highlightCode: Highlight | undefined, settings: CodeOptions) {
  return (tree: Root) => {
    const blocks: Element[] = [];
    visit(tree, 'element', (node) => {
      if (node.properties.className?.includes('argon-codeblock')) return SKIP;
      if (node.tagName === 'pre') {
        blocks.push(node);
        return SKIP;
      }
      if (node.tagName === 'img') applyImageLoading(node.properties, settings.lazyImages);
    });
    for (const pre of blocks) {
      const block = renderCodeBlock(pre, { highlightCode, settings });
      if (block !== pre) Object.assign(pre, block);
    }
  };
}
