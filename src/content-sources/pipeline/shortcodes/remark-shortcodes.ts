/** 还原被 GFM 自动链接拆散的属性。容器在 HAST 阶段统一配对。 */
import type { PhrasingContent, Root } from 'mdast';
import { visit } from 'unist-util-visit';

import { scanShortcodes } from '../../../utils/shortcodes.ts';

function mergeAttributes(nodes: PhrasingContent[]): PhrasingContent[] {
  const result: PhrasingContent[] = [];
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    if (node.type !== 'text' || !node.value.includes('[')) {
      result.push(node);
      continue;
    }

    let text = node.value;
    let end = i;
    for (let j = i + 1; j < nodes.length; j++) {
      const next = nodes[j];
      if (next.type === 'link' && next.children.length === 1 && next.children[0].type === 'text'
        && next.children[0].value === next.url) {
        text += next.url;
        continue;
      }
      if (next.type !== 'text') break;
      text += next.value;
      if (!next.value.includes(']')) continue;
      const matched = Array.from(scanShortcodes(text)).some((token) =>
        token.start < node.value.length && token.end > node.value.length,
      );
      if (matched) end = j;
      break;
    }
    result.push(end === i ? node : { type: 'text', value: text });
    i = end;
  }
  return result;
}

export function remarkArgonShortcodes() {
  return (tree: Root): void => {
    visit(tree, 'paragraph', (node) => {
      if (node.children.some((child) => child.type === 'link')) {
        node.children = mergeAttributes(node.children);
      }
    });
  };
}
