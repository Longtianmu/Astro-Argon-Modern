/** 在同级 HAST 节点间配对短代码，保留块结构、富文本和脚注顺序。 */
import type { Element, ElementContent, Root } from 'hast';
import { visit } from 'unist-util-visit';

import { h, textNode } from '../hast.ts';
import { parseShortcodeAttributes } from './attributes.ts';
import { blockLines, parseFriendLinkGroups, parseTimelineEntries } from './blocks.ts';
import { crossParagraphTags, matchPairs, scanShortcodes, type Marker } from '../../../utils/shortcodes.ts';
import {
  renderAlertHast,
  renderAudioHast,
  renderCheckboxHast,
  renderCollapseHast,
  renderFriendLinksHast,
  renderGithubHast,
  renderHiddenHast,
  renderLabelHast,
  renderPostTimeHast,
  renderProgressbarHast,
  renderReferencesSectionHast,
  renderRefSupHast,
  renderTimelineHast,
  renderVideoHast,
  type ReferenceEntry,
} from './renderers.ts';

interface ShortcodeDates {
  publishedAt?: Date | string | number;
  updatedAt?: Date | string | number;
}

interface VFileLike {
  data?: {
    astro?: {
      frontmatter?: ShortcodeDates;
    };
  };
}

interface ReferenceTracker {
  byKey: Map<string, ReferenceEntry>;
  list: ReferenceEntry[];
}

const skippedTags = new Set(['pre', 'code', 'kbd', 'samp', 'script', 'style', 'argon-hidden', 'argon-github']);
const skippedClasses = new Set(['katex', 'katex-display', 'argon-hidden-text', 'github-info-card', 'argon-noshortcode']);
const hiddenTags = new Set(['hide', 'hidden', 'spoiler']);
const blockElements = new Set([
  'argon-collapse', 'argon-github', 'blockquote', 'details', 'div', 'figure', 'hr', 'ol',
  'p', 'pre', 'section', 'table', 'ul', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
]);

function isProtected(node: Element): boolean {
  return skippedTags.has(node.tagName) ||
    Boolean(node.properties.className?.some((name) => skippedClasses.has(name)));
}

function isBlock(node: ElementContent): boolean {
  return node.type === 'element' && blockElements.has(node.tagName);
}

/** 保留剧透内的标题语义，但不将它们收录到公开目录。 */
function hideFromToc(block: Element) {
  visit(block, 'element', (node) => {
    if (!/^h[1-6]$/.test(node.tagName)) return;
    node.properties.role = 'heading';
    node.properties.ariaLevel = Number(node.tagName[1]);
    node.tagName = 'div';
  });
}

/** 将原主题已经渲染的折叠块与剧透块接入本地渲染流程。 */
export function normalizeLegacyBlock(node: Element): void {
  const classes = node.properties.className;
  if (classes?.includes('argon-hidden-text') || node.tagName === 'argon-hidden') {
    hideFromToc(node);
  } else if (classes?.includes('collapse-block') && node.tagName !== 'details') {
    node.tagName = 'details';
    node.properties.open = !classes.includes('collapsed');
  } else if (classes?.includes('collapse-block-title')) {
    node.tagName = 'summary';
  }
}

function innerText(nodes: ElementContent[]): string {
  return nodes.map((node) => {
    if (node.type === 'text') return node.value;
    return node.type === 'element' ? innerText(node.children) : '';
  }).join('');
}

function registerReference(
  attrs: Record<string, string>,
  noteText: string,
  tracker: ReferenceTracker,
): Element {
  const cleanNote = noteText.trim();
  const key = attrs.id ? `id:${attrs.id.trim()}` : `anon:${tracker.list.length + 1}`;
  let entry = tracker.byKey.get(key);

  if (!entry) {
    const index = tracker.list.length + 1;
    entry = { index, note: cleanNote, occurrences: 1 };
    tracker.byKey.set(key, entry);
    tracker.list.push(entry);
  } else {
    entry.occurrences += 1;
    if (!entry.note && cleanNote) {
      entry.note = cleanNote;
    }
  }

  return renderRefSupHast(entry.index, entry.occurrences);
}

/**
 * 构建自闭合短代码对应的 HAST 节点；若 `[github]` 缺少必填参数则返回 `null` 保留原文。
 */
function buildSelfClosingShortcode(
  tag: string,
  attrs: Record<string, string>,
  dates: ShortcodeDates,
): Element | null {
  if (tag === 'br') {
    return h('br', { className: ['argon-sc-br'] }, []);
  }
  if (tag === 'hr') {
    return h('hr', { className: ['argon-sc-hr'] }, []);
  }
  if (tag === 'post_time') {
    const format = attrs.format || 'Y-n-d G:i:s';
    return renderPostTimeHast('published', format, dates.publishedAt);
  }
  if (tag === 'post_modified_time') {
    const format = attrs.format || 'Y-n-d G:i:s';
    return renderPostTimeHast('modified', format, dates.updatedAt ?? dates.publishedAt);
  }
  if (tag === 'github') {
    return renderGithubHast(attrs);
  }
  if (tag === 'video') {
    return renderVideoHast(attrs);
  }
  if (tag === 'audio') {
    return renderAudioHast(attrs);
  }
  return null;
}

/**
 * 构建成对行内/单行短代码对应的 HAST 节点。
 */
function buildPairedShortcode(
  tag: string,
  attrs: Record<string, string>,
  innerNodes: ElementContent[],
  tracker: ReferenceTracker | undefined,
): Element {
  if (tag === 'noshortcode') {
    const wrapper = innerNodes.some(isBlock) ? 'div' : 'span';
    return h(wrapper, { className: ['argon-noshortcode'] }, innerNodes);
  }
  if (tag === 'timeline') return renderTimelineHast(parseTimelineEntries(blockLines(innerNodes)));
  if (tag === 'sfriendlinks' || tag === 'friendlinks') {
    return renderFriendLinksHast(parseFriendLinkGroups(blockLines(innerNodes)));
  }

  if (tag === 'label') {
    return renderLabelHast(attrs, innerNodes);
  }
  if (tag === 'checkbox' || tag === 'todo') {
    return renderCheckboxHast(attrs, innerNodes);
  }
  if (tag === 'progressbar') {
    return renderProgressbarHast(attrs, innerText(innerNodes));
  }
  if (hiddenTags.has(tag)) {
    const block = renderHiddenHast(attrs, innerNodes);
    hideFromToc(block);
    return block;
  }
  if (tag === 'ref') {
    // 剧透内的注释随原文揭示，不能移到公开的文末脚注。
    if (!tracker) return h('sup', {}, innerNodes);
    return registerReference(attrs, innerText(innerNodes), tracker);
  }
  const content = splitParagraph(h('p', {}, innerNodes));
  if (tag === 'collapse' || tag === 'fold') {
    return renderCollapseHast(attrs, content);
  }
  return renderAlertHast(attrs, content, tag === 'warning');
}

type Part = ElementContent | Marker;

function tokenize(nodes: ElementContent[]): Part[] {
  const parts: Part[] = [];
  for (const node of nodes) {
    if (node.type !== 'text' || !node.value.includes('[')) {
      parts.push(node);
      continue;
    }
    let start = 0;
    for (const marker of scanShortcodes(node.value)) {
      if (start < marker.start) parts.push(textNode(node.value.slice(start, marker.start)));
      parts.push(marker);
      start = marker.end;
    }
    if (start < node.value.length) parts.push(textNode(node.value.slice(start)));
  }
  return parts;
}

function isMarker(part: Part): part is Marker {
  return part.type === 'marker';
}

function asNode(part: Part): ElementContent {
  return isMarker(part) ? textNode(part.raw) : part;
}

/** 只将确实能跨段配对的边界提到父层。引用、列表和代码块有各自的配对范围。 */
function liftBoundaries(nodes: ElementContent[]): Part[] {
  const parts = tokenize(nodes);
  const paragraphs = new Map<Element, Part[]>();
  const owners = new Map<Marker, Element>();
  const markers: Marker[] = [];
  for (const part of parts) {
    if (isMarker(part)) markers.push(part);
    if (part.type !== 'element' || part.tagName !== 'p' || isProtected(part)) continue;
    if (!part.children.some((child) => child.type === 'text' && child.value.includes('['))) continue;

    const inner = tokenize(part.children);
    for (const token of inner) {
      if (!isMarker(token) || !crossParagraphTags.has(token.tag)) continue;
      markers.push(token);
      owners.set(token, part);
    }
    paragraphs.set(part, inner);
  }
  if (!owners.size) return parts;

  const boundaries = new Set<Marker>();
  for (const [open, close] of matchPairs(markers)) {
    if (owners.get(open) !== owners.get(close)) {
      boundaries.add(open);
      boundaries.add(close);
    }
  }
  if (!boundaries.size) return parts;

  const result: Part[] = [];
  for (const part of parts) {
    const inner = part.type === 'element' && paragraphs.get(part);
    if (!inner || !inner.some((item) => isMarker(item) && boundaries.has(item))) {
      result.push(part);
      continue;
    }
    let buffer: ElementContent[] = [];
    const flush = () => {
      if (hasContent(buffer)) result.push({ ...part, children: buffer });
      buffer = [];
    };
    for (const item of inner) {
      if (isMarker(item) && boundaries.has(item)) {
        flush();
        result.push(item);
      } else {
        buffer.push(asNode(item));
      }
    }
    flush();
  }
  return result;
}

function hasContent(nodes: ElementContent[]) {
  return nodes.some((node) => node.type !== 'text' || node.value.trim());
}

/** 块级组件不能放在 p 内，组件两侧的正文分别保留在段落中。 */
function splitParagraph(node: Element): ElementContent[] {
  if (!node.children.some(isBlock)) return [node];
  const result: ElementContent[] = [];
  let inline: ElementContent[] = [];
  for (const child of node.children) {
    if (isBlock(child)) {
      if (hasContent(inline)) result.push({ ...node, children: inline });
      result.push(child);
      inline = [];
    } else {
      inline.push(child);
    }
  }
  if (hasContent(inline)) result.push({ ...node, children: inline });
  return result;
}

interface Frame {
  open: Marker;
  close: Marker;
  parent: ElementContent[];
  literal: boolean;
  tracker?: ReferenceTracker;
}

function expandNodes(nodes: ElementContent[], dates: ShortcodeDates, tracker?: ReferenceTracker): ElementContent[] {
  const parts = liftBoundaries(nodes);
  const pairs = matchPairs(parts.filter(isMarker));
  const stack: Frame[] = [];
  let output: ElementContent[] = [];
  for (const part of parts) {
    const frame = stack.at(-1);
    const references = frame ? frame.tracker : tracker;
    if (frame && part === frame.close) {
      const { tag, attributes } = frame.open;
      const element = buildPairedShortcode(tag, parseShortcodeAttributes(attributes), output, references);
      output = frame.parent;
      output.push(element);
      stack.pop();
    } else if (frame?.literal) {
      output.push(asNode(part));
    } else if (isMarker(part)) {
      const close = pairs.get(part);
      if (part.kind === 'single') {
        const element = buildSelfClosingShortcode(part.tag, parseShortcodeAttributes(part.attributes), dates);
        output.push(element ?? textNode(part.raw));
      } else if (close && part.tag !== 'timeline_item') {
        const literal = ['noshortcode', 'timeline', 'sfriendlinks', 'friendlinks'].includes(part.tag);
        const tracker = hiddenTags.has(part.tag) ? undefined : references;
        stack.push({ open: part, close, parent: output, literal, tracker });
        output = [];
      } else {
        output.push(textNode(part.raw));
      }
    } else if (part.type === 'element' && !isProtected(part)) {
      part.children = expandNodes(part.children, dates, references);
      if (part.tagName === 'p') output.push(...splitParagraph(part));
      else output.push(part);
    } else {
      output.push(part);
    }
  }
  return output;
}

export function expandArgonShortcodes(root: Root, dates: ShortcodeDates): void {
  const tracker: ReferenceTracker = { byKey: new Map(), list: [] };
  const children = root.children.filter((node) => node.type !== 'doctype');
  root.children = expandNodes(children, dates, tracker);
  if (tracker.list.length) root.children.push(renderReferencesSectionHast(tracker.list));
}

export function rehypeArgonShortcodes() {
  return (root: Root, file?: VFileLike): void => {
    visit(root, 'element', (node) => {
      normalizeLegacyBlock(node);
      const classes = node.properties.className;
      if (classes?.includes('reference-list') && !classes.includes('argon-references-list')) {
        classes.push('argon-references-list');
      }
    });
    expandArgonShortcodes(root, file?.data?.astro?.frontmatter ?? {});
  };
}
