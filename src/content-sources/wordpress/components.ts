/** 识别 Argon PHP 和 Gutenberg 已输出的区块，复用本地短代码组件。 */
import type { Element } from 'hast';

import { t } from '@/utils/i18n';
import { visibleText } from '../pipeline/hast';
import {
  renderCheckboxHast, renderHiddenHast, renderLabelHast, renderProgressbarHast, renderTabHast, renderTimelineItem,
} from '../pipeline/shortcodes/renderers';

type Component =
  | { kind: 'hidden' }
  | { kind: 'label'; color: string; shape: string }
  | { kind: 'checkbox'; checked: string; inline: string }
  | { kind: 'progress'; progress: string; color: string }
  | { kind: 'timeline-item' };

declare module 'hast' {
  interface ElementData {
    // 仅携带本地提取的标量。HTML 的 data-* 属性位于 properties，不能指定此标记。
    argonComponent?: Component;
  }
}

function child(node: Element | undefined, name: string) {
  return node?.children.find((part): part is Element =>
    part.type === 'element' && !!part.properties.className?.includes(name));
}

/** 只转换标题与面板一一对应的 Gutenberg 选项卡，其他结构保留原文。 */
export function prepareTabs(node: Element) {
  const nav = child(child(node, 'tabpanel-header'), 'nav');
  const body = child(child(node, 'tabpanel-body'), 'tab-content');
  if (!nav || !body) return;
  const panels = new Map<string, Element>();
  for (const panel of body.children) {
    if (panel.type === 'text' && !panel.value.trim()) continue;
    if (panel.type !== 'element' || !panel.properties.className?.includes('tab-pane')) return;
    const id = panel.properties.id;
    if (!id || panels.has(id)) return;
    panels.set(id, panel);
  }
  const tabs: Element[] = [];
  for (const item of nav.children) {
    if (item.type === 'text' && !item.value.trim()) continue;
    if (item.type !== 'element') return;
    const link = child(item, 'nav-link');
    const href = link?.properties.href;
    if (!link || !href?.startsWith('#')) return;
    const panel = panels.get(href.slice(1));
    if (!panel) return;
    panels.delete(href.slice(1));
    const active = link.properties.className?.includes('active') || panel.properties.className?.includes('active');
    const tab = renderTabHast(link.children, panel.children, !!active);
    tab.properties.id = panel.properties.id;
    const [title] = tab.children;
    if (title.type === 'element') title.properties.id = link.properties.id;
    tabs.push(tab);
  }
  if (tabs.length && !panels.size) {
    node.properties.className?.push('argon-tabs');
    node.children = tabs;
  }
}

function progressBar(node: Element): Component | undefined {
  const info = child(node, 'progress-info');
  const percentage = child(info, 'progress-percentage');
  const bar = child(child(node, 'progress'), 'progress-bar');
  if (!info || !percentage || !bar) return;
  const progress = /^(\d+(?:\.\d+)?)\s*%$/.exec(visibleText(percentage.children).trim())?.[1];
  if (!progress) return;

  // PHP 用配色类，区块编辑器输出内联色值。宽度一律由数值重新生成。
  const preset = bar.properties.className?.find((name) => /^bg-(primary|success|danger|warning|info)$/.test(name));
  const style = String(bar.properties.style ?? '');
  const hex = /(?:^|;)\s*background-color:\s*(#[\da-f]{6})\s*(?:;|$)/i.exec(style)?.[1];
  node.children = child(info, 'progress-label')?.children ?? [];
  return { kind: 'progress', progress, color: preset?.slice(3) ?? hex ?? 'indigo' };
}

/** 只识别结构明确的组件。保留下来的富文本仍在 children 内，参与整棵树的清洗。 */
export function identifyComponent(node: Element): Component | undefined {
  const classes = node.properties.className;
  if (node.tagName === 'argon-hidden' || classes?.includes('argon-hidden-text')) return { kind: 'hidden' };
  if (!classes?.length) return;
  if (node.tagName === 'span' && classes.includes('badge')) {
    const color = classes.find((name) => /^badge-(primary|success|danger|warning|info)$/.test(name));
    if (color) return { kind: 'label', color: color.slice(6), shape: classes.includes('badge-pill') ? 'pill' : '' };
  }
  if (node.tagName !== 'div') return;
  if (classes.includes('argon-timeline-node') && child(node, 'argon-timeline-card')) {
    return { kind: 'timeline-item' };
  }
  if (classes.includes('progress-wrapper')) return progressBar(node);
  if (classes.includes('shortcode-todo')) {
    const input = child(node, 'custom-control-input');
    const label = child(node, 'custom-control-label');
    if (input?.tagName !== 'input' || input.properties.type !== 'checkbox' || label?.tagName !== 'label') return;
    node.children = label.children;
    return { kind: 'checkbox', checked: String(!!input.properties.checked), inline: String(classes.includes('inline')) };
  }
}

export function renderComponent(node: Element, component: Component) {
  const content = node.children;
  switch (component.kind) {
    case 'hidden': {
      // 在摘要、检索、首图和短代码处理前统一遮罩，以免隐藏内容被提升到正文。
      const { className, title } = node.properties;
      const background = className?.includes('argon-hidden-background') || className?.includes('argon-hidden-text-background');
      return renderHiddenHast({ type: background ? 'background' : 'blur', tip: title ?? '' }, content, t);
    }
    case 'label': return renderLabelHast(component, content);
    case 'checkbox': return renderCheckboxHast(component, content);
    case 'progress': return renderProgressbarHast(component, content, t);
    case 'timeline-item': return renderTimelineItem(content);
  }
}
