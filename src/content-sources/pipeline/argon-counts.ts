/** 按 Argon 原版口径统计 HAST 树中的汉字数、英文词数与代码行数。 */
import type { Parents, Root } from 'hast';
import { SKIP, visit } from 'unist-util-visit';
import type { ReadingCounts } from '../../utils/text.ts';
import { formulaSource, skipInText, visibleText } from './hast.ts';

/**
 * Argon 原版将标签替换为空格，并把连续汉字既按字又按词统计。
 * 预览统计展开后的上标，文末自动生成的脚注列表不属于预览正文。
 */
export function argonCounts(tree: Root): ReadingCounts {
  let lines = 0;
  const chunks: string[] = [];
  let lastTextParent: Parents | undefined;
  visit(tree, (node, _index, parent) => {
    if (node.type === 'text') {
      if (parent && parent === lastTextParent) chunks[chunks.length - 1] += node.value;
      else chunks.push(node.value);
      lastTextParent = parent;
      return;
    }
    // 原版先删除行内代码，再将其他标签换成空格。仅连接同级文本，保留作者写的空白。
    if (node.type === 'element' && node.tagName === 'code' && !skipInText(node)) return SKIP;
    lastTextParent = undefined;
    if (node.type !== 'element') return;
    const props = node.properties;
    if (skipInText(node) || 'dataFootnotes' in props || props.className?.some((name) =>
      name === 'argon-references' || name === 'argon-code-header' || name === 'argon-ref-back')) return SKIP;
    if (node.tagName === 'pre') {
      const source = visibleText(node.children);
      if (source) lines += source.replace(/\r?\n$/, '').split('\n').length;
      return SKIP;
    }
    const formula = formulaSource(node);
    if (formula !== undefined) {
      chunks.push(formula);
      return SKIP;
    }
  });
  const text = chunks.join(' ');
  const han = text.match(/[\u4e00-\u9fa5]/gu)?.length ?? 0;
  const tokens = /[\w\u0392-\u03c9\u0400-\u04ff]+|[\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff\u3040-\u309f\uac00-\ud7af\u0400-\u04ff]+|[äÄåÅöÖ]+|[\p{L}\p{N}_]+/gu;
  return { han, words: text.match(tokens)?.length ?? 0, lines };
}
