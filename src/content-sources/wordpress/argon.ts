/** WordPress 原主题的成品区块和 wpautop 包装，统一转换为本地短代码结构。 */
import type { Element, Root } from 'hast';
import { SKIP, visit } from 'unist-util-visit';

import { scanShortcodes } from '@/utils/shortcodes';

import { expandArgonShortcodes, normalizeLegacyCollapse } from '../pipeline/shortcodes/rehype-shortcodes';
import { createIconNode } from '../pipeline/shortcodes/renderers';
import type { SourcePost } from '../types';

export type PostDates = Pick<SourcePost, 'publishedAt' | 'updatedAt'>;

/** 清理前保留原主题的容器结构，属性仍由 HTML 白名单控制。 */
export function prepareArgonBlock(node: Element) {
  if (node.properties.className?.includes('github-info-card')) node.tagName = 'argon-github';
  else normalizeLegacyCollapse(node);
}

/** 只在清理后补充交互属性和本地图标。 */
export function restoreArgonBlock(node: Element) {
  const props = node.properties;
  const classes = props.className;
  if (!classes?.length) return;
  if (classes.includes('argon-hidden-text')) {
    const mode = classes.includes('argon-hidden-text-background') ? 'background' : 'blur';
    node.tagName = 'argon-hidden';
    props.className = ['argon-hidden', `argon-hidden-${mode}`];
    props.tabIndex = 0;
    props.role = 'button';
    props.ariaPressed = 'false';
  }
  if (node.tagName === 'i') {
    const icon = createIconNode(classes.join(' '));
    if (icon) node.children = [icon];
  }
}

/** 还原 wpautop 为短代码单独添加的段落和首尾换行，保留内容里的段落与富文本。 */
export function expandShortcodes(tree: Root, dates: PostDates) {
  visit(tree, 'element', (node) => {
    if (node.tagName === 'pre' || node.tagName === 'code') return SKIP;
    if (node.tagName !== 'p' || node.children.length < 2) return;
    const [first] = node.children;
    if (first?.type !== 'text') return;
    const value = first.value.trim();
    const [marker] = scanShortcodes(value);
    if (!marker || marker.raw !== value || marker.kind !== 'open') return;
    const { tag } = marker;
    const last = node.children.at(-1);
    if (last?.type !== 'text' || last.value.trim().toLowerCase() !== `[/${tag}]`) return;
    const body = node.children.slice(1, -1).filter((child, i, children) => {
      const edge = i === 0 || i === children.length - 1;
      return !(edge && child.type === 'element' && child.tagName === 'br');
    });
    node.children = body.length ? [first, ...body, last] : [{ type: 'text', value: first.value + last.value }];
  });
  expandArgonShortcodes(tree, dates);
}
