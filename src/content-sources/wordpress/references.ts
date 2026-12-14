/** Argon 在页面模板中另行输出文末列表，REST 通常只有携带注释正文的上标。 */
import type { Element, Root } from 'hast';
import { SKIP, visit } from 'unist-util-visit';

import { parseWordPressFragment } from './sanitize';

export function prepareReferences(tree: Root): boolean {
  const targets = new Set<string>();
  const markers: Element[] = [];
  visit(tree, 'element', (node) => {
    if (['pre', 'code', 'kbd', 'samp'].includes(node.tagName)) return SKIP;
    const { id, className, dataContent } = node.properties;
    if (id) targets.add(id);
    if (node.tagName === 'sup' && className?.includes('reference') && typeof dataContent === 'string') {
      markers.push(node);
    }
  });

  let found = false;
  for (const node of markers) {
    const match = /^ref_(\d+)_\d+$/.exec(node.properties.id ?? '');
    if (!match) continue;
    const id = 'ref_' + match[1];
    const link = node.children.find((part) => part.type === 'element' && part.tagName === 'a');
    if (targets.has(id) || link?.type !== 'element' || link.properties.href !== '#' + id) continue;

    // 属性中的富文本只解析一次，作为正文子树和其他节点一起清洗。
    const note = parseWordPressFragment(String(node.properties.dataContent));
    node.children = note.children.filter((part) => part.type !== 'doctype');
    node.data ??= { position: {} };
    node.data.argonReference = 'wp:' + id;
    found = true;
  }
  return found;
}
