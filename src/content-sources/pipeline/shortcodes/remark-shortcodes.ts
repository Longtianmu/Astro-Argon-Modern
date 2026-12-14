/** 在 Markdown 转为 HAST 之前，处理短代码的容器边界与被自动链接拆散的属性。 */
import type { Heading, Link, Paragraph, PhrasingContent, Root, TableCell, Text } from 'mdast';
import type {} from 'mdast-util-to-hast';
import { markdownLineEnding } from 'micromark-util-character';
import type { State, Tokenizer } from 'micromark-util-types';
import type {} from 'remark-parse';
import type { Processor, Transformer } from 'unified';
import { SKIP, visit } from 'unist-util-visit';

import { crossParagraphTags, matchPairs, scanShortcodes, type Marker } from '../../../utils/shortcodes.ts';

/** 让独占一行的结束标记中断列表、引用和 GFM 表格。配对仍由 Rehype 统一完成。 */
const tokenizeEnd: Tokenizer = function (effects, ok, nok) {
  const readLine: State = (code) => {
    if (code !== null && !markdownLineEnding(code)) {
      effects.consume(code);
      return readLine;
    }
    const line = this.sliceSerialize(effects.exit('data')).trimEnd();
    const [marker] = scanShortcodes(line);
    if (marker?.kind !== 'close' || marker.raw !== line || !crossParagraphTags.has(marker.canonical)) return nok(code);
    effects.exit('paragraph');
    return ok(code);
  };

  return (code) => {
    effects.enter('paragraph');
    effects.enter('data');
    effects.consume(code);
    return (next) => next === '/'.charCodeAt(0) ? readLine(next) : nok(next);
  };
};

/** 转义括号仍是 text 节点，重组链接时不能合并或改写它的临时元素。 */
function isPlainText(node?: PhrasingContent): node is Text {
  return node?.type === 'text' && !node.data?.hName;
}

/** 显式链接和尖括号链接的文字起点在定界符之后。只还原 GFM 自动生成的裸链接。 */
function bareLabel(node: PhrasingContent): Text | undefined {
  if (node.type !== 'link' || node.children.length !== 1) return;
  const [label] = node.children;
  if (!isPlainText(label) || node.position?.start.offset !== label.position?.start.offset) return;
  if (node.url === label.value || node.url === 'http://' + label.value) return label;
}

type InlineParent = Paragraph | Heading | TableCell;
type LinkRepair = { link: Link; split: number };

/** 先按连续的文字和裸链接扫描，再按标记范围修复。一个文本节点可以同时包含前一条的结尾和后一条的开头。 */
function scanParagraph(node: InlineParent, repairs: Map<Marker, LinkRepair[]>) {
  const nodes = node.children;
  const markers: Marker[] = [];
  // 块级 HTML 已由 Markdown 分开。行内 HTML 的起止标签之间也不借用外部的短代码。
  const closing = new Map<string, number[]>();
  const htmlEnds = new Map<number, number>();
  for (let i = nodes.length - 1; i >= 0; i--) {
    const child = nodes[i];
    if (child.type !== 'html') continue;
    const tag = child.value.match(/^<(\/?)([\w-]+)\b/);
    if (!tag) continue;
    const name = tag[2].toLowerCase();
    const ends = closing.get(name) ?? [];
    if (tag[1]) {
      ends.push(i);
      closing.set(name, ends);
    } else if (ends.length && !child.value.endsWith('/>')) {
      htmlEnds.set(i, ends.pop()!);
    }
  }
  for (let i = 0; i < nodes.length;) {
    let text = '';
    const links: { node: Link; start: number; end: number }[] = [];
    while (i < nodes.length) {
      const child = nodes[i];
      if (isPlainText(child)) {
        text += child.value;
      } else {
        const label = bareLabel(child);
        if (child.type !== 'link' || !label) break;
        links.push({ node: child, start: text.length, end: text.length + label.value.length });
        text += label.value;
      }
      i++;
    }
    i = (htmlEnds.get(i) ?? i) + 1;
    if (!text.includes('[')) continue;
    let index = 0;
    for (const marker of scanShortcodes(text)) {
      while (links[index]?.end <= marker.start) index++;
      const link = links[index];
      if (link && link.start <= marker.start) {
        // 网址本身可能含有类似短代码的方括号。只有已配对的结束标记能从网址尾部拆出。
        if (marker.kind !== 'close' || marker.start === link.start) continue;
        repairs.set(marker, [{ link: link.node, split: marker.start - link.start }]);
      } else {
        const attributes: LinkRepair[] = [];
        // GFM 可能将结束括号及紧随的中文或下一条短代码也划入同一网址。
        while (links[index]?.start < marker.end) {
          attributes.push({ link: links[index++].node, split: 0 });
        }
        if (attributes.length) repairs.set(marker, attributes);
      }
      markers.push(marker);
    }
  }
  return markers;
}

function restoreShortcodes(tree: Root) {
  const groups = new Map<object, Marker[]>();
  const endings = new Map<Marker, number>();
  const repairs = new Map<Marker, LinkRepair[]>();
  visit(tree, (node, _, parent) => {
    if (node.type !== 'paragraph' && node.type !== 'heading' && node.type !== 'tableCell') return;
    if (!node.children.some((child) => isPlainText(child) && child.value.includes('[') ||
        bareLabel(child)?.value.includes('[/'))) return;
    const markers = scanParagraph(node, repairs);
    for (const marker of markers) {
      const scope = node.type === 'paragraph' && parent && crossParagraphTags.has(marker.canonical) ? parent : node;
      const group = groups.get(scope) ?? [];
      group.push(marker);
      groups.set(scope, group);
    }
    const [last] = markers;
    if (last?.kind === 'close' && markers.length === 1 && crossParagraphTags.has(last.canonical) &&
        node.type === 'paragraph' && node.children.length === 1 && isPlainText(node.children[0]) &&
        node.children[0].value.trim() === last.raw && node.position?.start.offset !== undefined) {
      endings.set(last, node.position.start.offset);
    }
  });

  const changes = new Map<Link, number>();
  for (const markers of groups.values()) {
    const pairs = matchPairs(markers);
    const closes = new Set(pairs.values());
    for (const marker of markers) {
      if (marker.kind !== 'single' && !pairs.has(marker) && !closes.has(marker)) continue;
      endings.delete(marker);
      for (const { link, split } of repairs.get(marker) ?? []) changes.set(link, split);
    }
  }
  if (changes.size) visit(tree, 'link', (link, index, parent) => {
    const start = changes.get(link);
    if (start === undefined || !parent || index === undefined) return;
    const label = link.children[0] as Text;
    if (!start) {
      parent.children[index] = label;
    } else {
      const tail = label.value.slice(start);
      label.value = label.value.slice(0, start);
      link.url = link.url.slice(0, -tail.length);
      parent.children.splice(index + 1, 0, { type: 'text', value: tail });
    }
  });
  return new Set(endings.values());
}

export function remarkArgonShortcodes(this: Processor): Transformer<Root, Root> {
  const data = this.data();
  const extensions = (data.micromarkExtensions ??= []);
  let literalEnds: Set<number> | undefined;
  const tokenize: Tokenizer = function (effects, ok, nok) {
    if (literalEnds?.has(this.now().offset)) return nok;
    return tokenizeEnd.call(this, effects, ok, nok);
  };
  extensions.push({ flow: { ['['.charCodeAt(0)]: { tokenize } } });

  // 只记录 Markdown 实际消费的转义。代码、成对的反斜杠和 URL 不需要再猜测原始位置。
  const escaped = new WeakMap<Text, number[]>();
  const handlers = (data.fromMarkdownExtensions ??= []);
  handlers.push({
    exit: {
      characterEscape(token) {
        const value = this.sliceSerialize(token);
        if (value !== '\\[' && value !== '\\]') return;
        const parent = this.stack.at(-1);
        const tail = parent && 'children' in parent && parent.children.at(-1);
        if (!tail || tail.type !== 'text') return;
        const offsets = escaped.get(tail) ?? [];
        offsets.push(tail.value.length - 1);
        escaped.set(tail, offsets);
      },
    },
  });

  function protectEscapes(tree: Root): void {
    // rehype-raw 会合并相邻文本，用临时元素隔开字面括号，避免它们参与短代码配对。
    visit(tree, 'text', (node, index, parent) => {
      const offsets = escaped.get(node);
      if (!offsets || !parent || index === undefined) return;
      const parts: Text[] = [];
      let start = 0;
      for (const offset of offsets) {
        if (start < offset) parts.push({ type: 'text', value: node.value.slice(start, offset) });
        parts.push({ type: 'text', value: node.value[offset], data: { hName: 'argon-escaped-bracket' } });
        start = offset + 1;
      }
      if (start < node.value.length) parts.push({ type: 'text', value: node.value.slice(start) });
      parent.children.splice(index, 1, ...parts);
      return [SKIP, index + parts.length];
    });
  }

  // GFM 可能在裸网址处替换整段文本节点，须在它之前使用原节点记录的转义位置。
  handlers.unshift({ transforms: [protectEscapes] });

  return (tree, file) => {
    const unmatched = restoreShortcodes(tree);
    if (!unmatched.size) return tree;
    // 仅在孤立结束行可能打断引用、列表或表格时，用原生语法重新解析该文件。
    literalEnds = unmatched;
    try {
      const restored = this.parse(file) as Root;
      restoreShortcodes(restored);
      return restored;
    } finally {
      literalEnds = undefined;
    }
  };
}
