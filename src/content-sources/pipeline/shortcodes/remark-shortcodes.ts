/** 在 Markdown 转为 HAST 前还原被自动链接和段落续行拆散的短代码。 */
import type { PhrasingContent, Root, RootContent } from 'mdast';
import { visit } from 'unist-util-visit';

import { crossParagraphTags, matchPairs, scanShortcodes, type Marker } from '../../../utils/shortcodes.ts';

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

/** Markdown 会把没有空行分隔的结束标记当作列表或引用的续行。只移出与外层配对的独占行。 */
function restoreBlockEnds(blocks: RootContent[], lines: string[]) {
  if (!blocks.some((block) => block.type === 'list' || block.type === 'blockquote')) return;
  const markers: Marker[] = [];
  const move = new Map<Marker, () => void>();
  for (const [index, block] of blocks.entries()) {
    let tail: RootContent | undefined = block;
    while (tail?.type === 'list' || tail?.type === 'listItem' || tail?.type === 'blockquote') {
      tail = tail.children.at(-1);
    }
    if (tail?.type !== 'paragraph') continue;
    const { children } = tail;
    for (const [i, child] of children.entries()) {
      if (child.type !== 'text') continue;
      for (const marker of scanShortcodes(child.value)) {
        if (!crossParagraphTags.has(marker.tag)) continue;
        if (tail === block) {
          markers.push(marker);
          continue;
        }
        if (marker.kind !== 'close' || !child.position || !block.position) continue;
        const before = child.value.slice(0, marker.start);
        const line = child.position.start.line - 1 + (before.match(/\n/g)?.length ?? 0);
        // 原文还保留着引用前缀和缩进，可以区分真正的结束标记和引用内部的同名短代码。
        if (lines[line]?.slice(block.position.start.column - 1).trimEnd() !== marker.raw) continue;
        markers.push(marker);
        move.set(marker, () => {
          const rest: PhrasingContent = { type: 'text', value: child.value.slice(marker.start) };
          child.value = before.trimEnd();
          blocks.splice(index + 1, 0, { type: 'paragraph', children: [rest, ...children.splice(i + 1)] });
        });
      }
    }
  }
  // 倒序拆分，让同一段内的多个结束标记继续使用原始偏移。
  for (const close of [...matchPairs(markers).values()].reverse()) move.get(close)?.();
}

export function remarkArgonShortcodes() {
  return (tree: Root, file: { toString(): string }): void => {
    const source = file.toString();
    const lines = source.includes('[/') ? source.split(/\r?\n/) : undefined;
    visit(tree, (node) => {
      if (lines && (node.type === 'root' || node.type === 'listItem' || node.type === 'blockquote')) {
        restoreBlockEnds(node.children, lines);
      }
      if (node.type === 'paragraph' && node.children.some((child) => child.type === 'link')) {
        node.children = mergeAttributes(node.children);
      }
    });
  };
}
