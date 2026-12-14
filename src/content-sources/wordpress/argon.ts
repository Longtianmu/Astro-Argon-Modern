/** 将 WordPress 原主题已渲染的区块和 wpautop 包装统一转换为本地短代码结构。 */
import type { Element, Root } from 'hast';
import { SKIP, visit } from 'unist-util-visit';

import siteConfig from '@/config';
import { formatPhpDate } from '@/utils/date';
import { t } from '@/utils/i18n';
import { scanShortcodes } from '@/utils/shortcodes';

import { visibleText } from '../pipeline/hast';
import { expandArgonShortcodes } from '../pipeline/shortcodes/rehype-shortcodes';
import { createIconNode } from '../pipeline/shortcodes/renderers';
import type { SourcePost } from '../types';
import { identifyComponent, prepareTabs, renderComponent } from './components';

export type PostDates = Pick<SourcePost, 'publishedAt' | 'updatedAt'>;

/** 清理前保留原主题的容器结构，属性仍由 HTML 白名单控制。 */
export function prepareArgonBlock(node: Element) {
  const classes = node.properties.className;
  if ((node.tagName === 'sup' && classes?.includes('reference') && !node.data?.argonReference) ||
      (node.tagName === 'a' && classes?.includes('reference-list-backlink'))) {
    // 原站已有完整脚注列表时，数字上标和返回链接不算正文。
    node.properties.dataPagefindIgnore = '';
  }
  const component = identifyComponent(node);
  if (component) {
    node.data ??= { position: {} };
    node.data.argonComponent = component;
  } else if (node.properties.className?.includes('argon-tabpanel')) {
    prepareTabs(node);
  } else if (node.properties.className?.includes('github-info-card')) {
    node.tagName = 'argon-github';
  } else if (classes?.includes('collapse-block') && node.tagName !== 'details') {
    // 在清洗前转换为原生折叠区块，以便保留 open。
    node.tagName = 'details';
    node.properties.open = !classes.includes('collapsed');
  } else if (classes?.includes('collapse-block-title')) {
    node.tagName = 'summary';
  }
}

/** 只消费已清洗的子节点。保留清洗后的锚点及 Gutenberg 外层类。 */
export function renderPreparedComponents(tree: Root) {
  visit(tree, 'element', (node) => {
    const component = node.data?.argonComponent;
    if (!component) return;
    const block = renderComponent(node, component);
    const { id, className } = node.properties;
    if (id) block.properties.id = id;
    if ('dataPagefindIgnore' in node.properties) block.properties.dataPagefindIgnore = node.properties.dataPagefindIgnore;
    block.properties.className?.push(...(className ?? []).filter((name) => name.startsWith('wp-')));
    Object.assign(node, block);
    delete node.data?.argonComponent;
  });
}

/** 原版友链的站点箭头和附加链接只有图标，内联 SVG 对读屏器隐藏。 */
function labelFriendLinks(content: Element) {
  const parts = content.children.filter((child) => child.type === 'element');
  const title = parts.find((part) => part.properties.className?.includes('friend-link-title'));
  const actions = parts.find((part) => part.properties.className?.includes('friend-link-links'));
  const name = title && visibleText(title.children).trim();
  if (!name || !actions) return;

  for (const link of actions.children) {
    if (link.type !== 'element' || link.tagName !== 'a' || !link.properties.href) continue;
    const icon = link.children.find((child) => child.type === 'element' && child.tagName === 'i');
    if (icon?.type !== 'element') continue;
    const label = icon.properties.className?.find((token) => token.startsWith('fa-'));
    if (label) link.properties.ariaLabel ??= label === 'fa-angle-right' ? t('前往{name}', { name }) : name + ' · ' + label.slice(3);
  }
}

/** 只在清理后补充交互属性和本地图标。 */
export function restoreArgonBlock(node: Element) {
  const classes = node.properties.className;
  if (!classes?.length) return;
  if (classes.includes('friend-link-content')) labelFriendLinks(node);
  // 已有完整参考列表时沿用源站编号，在链接和锚点加上相同前缀后再绑定本地交互。
  if (node.tagName === 'sup' && classes.includes('reference')) classes.push('argon-ref-sup');
  if (node.tagName === 'a' && classes.includes('reference-link')) classes.push('argon-ref-link');
  if (node.tagName === 'a' && classes.includes('reference-list-backlink')) classes.push('argon-ref-back');
  if (classes.includes('reference-list-container')) classes.push('argon-references');
  if (classes.includes('reference-list')) classes.push('argon-references-list');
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
  expandArgonShortcodes(tree, dates, { t, formatPhpDate, referenceTitle: siteConfig.posts.referenceTitle });
}
