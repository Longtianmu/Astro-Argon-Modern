/** 在 Markdown 转为 HAST 之前，处理短代码的容器边界与被自动链接拆散的属性。 */
import type { Link, PhrasingContent, Root } from 'mdast';
import { markdownLineEnding } from 'micromark-util-character';
import type { State, Tokenizer } from 'micromark-util-types';
import type {} from 'remark-parse';
import type { Processor } from 'unified';
import { visit } from 'unist-util-visit';

import { crossParagraphTags, scanShortcodes } from '../../../utils/shortcodes.ts';

/** 让独占一行的结束标记中断列表、引用和 GFM 表格。配对仍由 Rehype 统一完成。 */
const tokenizeEnd: Tokenizer = function (effects, ok, nok) {
  const readLine: State = (code) => {
    if (code !== null && !markdownLineEnding(code)) {
      effects.consume(code);
      return readLine;
    }
    const line = this.sliceSerialize(effects.exit('data')).trimEnd();
    const [marker] = scanShortcodes(line);
    if (marker?.kind !== 'close' || marker.raw !== line || !crossParagraphTags.has(marker.tag)) return nok(code);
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

/** GFM 可能把紧跟裸网址的 [/hide] 全部或部分包含到链接中。 */
function splitLinkEnd(link: Link, next?: PhrasingContent) {
  const [label] = link.children;
  if (link.children.length !== 1 || label.type !== 'text') return;
  if (link.url !== label.value && link.url !== 'http://' + label.value) return;
  const start = label.value.indexOf('[/');
  if (start < 0) return;
  const tail = label.value.slice(start);
  const [marker] = scanShortcodes(tail + (next?.type === 'text' ? next.value : ''));
  if (marker?.kind !== 'close' || marker.start !== 0) return;

  label.value = label.value.slice(0, start);
  link.url = link.url.slice(0, -tail.length);
  if (next?.type === 'text') next.value = tail + next.value;
  else return tail;
}

function restoreShortcodes(nodes: PhrasingContent[]): PhrasingContent[] {
  const result: PhrasingContent[] = [];
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    if (node.type === 'link') {
      result.push(node);
      const tail = splitLinkEnd(node, nodes[i + 1]);
      if (tail) result.push({ type: 'text', value: tail });
      continue;
    }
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

export function remarkArgonShortcodes(this: Processor) {
  const data = this.data();
  const extensions = (data.micromarkExtensions ??= []);
  extensions.push({ flow: { ['['.charCodeAt(0)]: { tokenize: tokenizeEnd } } });

  return (tree: Root): void => {
    visit(tree, (node) => {
      if (node.type !== 'paragraph' && node.type !== 'heading' && node.type !== 'tableCell') return;
      if (node.children.some((child) => child.type === 'link')) {
        node.children = restoreShortcodes(node.children);
      }
    });
  };
}
