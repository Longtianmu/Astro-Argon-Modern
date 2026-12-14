/** 在同级 HAST 节点间配对短代码，保留块结构、富文本和脚注顺序。 */
import type { Element, ElementContent, Root } from 'hast';
import { toHtml } from 'hast-util-to-html';
import { SKIP, visit } from 'unist-util-visit';

import { t } from '../../../utils/i18n.ts';
import { argonCounts } from '../argon-counts.ts';
import type { ArticleMetadata } from '../render-settings.ts';
import { firstArticleImage, h, isBlock, isSpoiler, skipInText, textNode, visibleText } from '../hast.ts';
import { parseBooleanAttr, parseShortcodeAttributes } from './attributes.ts';
import { blockLines, parseFriendLinkGroups, parseTimelineEntries } from './blocks.ts';
import { renderFriendLinksHast } from './friends.ts';
import { crossParagraphTags, matchPairs, scanShortcodes, type Marker } from '../../../utils/shortcodes.ts';
import {
  renderAdmonitionHast,
  renderAlertHast,
  renderAudioHast,
  renderCheckboxHast,
  renderCollapseHast,
  renderGithubHast,
  renderHiddenHast,
  renderLabelHast,
  renderPostTimeHast,
  renderProgressbarHast,
  renderReferencesSectionHast,
  renderRefSupHast,
  renderTabHast,
  renderTimelineHast,
  renderVideoHast,
  type ReferenceEntry,
} from './renderers.ts';

interface ShortcodeDates {
  publishedAt?: Date | string | number;
  updatedAt?: Date | string | number;
}

interface VFileLike {
  value?: unknown;
  data?: {
    astro?: {
      frontmatter?: ShortcodeDates & ArticleMetadata;
    };
  };
}

interface ReferenceTracker {
  byKey: Map<string, ReferenceEntry>;
  list: ReferenceEntry[];
}

declare module 'hast' {
  interface ElementData {
    /** 原主题已编号的脚注与手写 [ref id] 分开去重。 */
    argonReference?: string;
    /** Markdown 链接和手写 HTML 保留原文，标题仅允许行内短代码。 */
    shortcodeMode?: 'literal' | 'inline';
  }
}

const skippedTags = new Set(['pre', 'code', 'kbd', 'samp', 'script', 'style', 'textarea', 'argon-github']);
const skippedClasses = new Set(['katex', 'katex-display', 'github-info-card', 'argon-noshortcode']);
const inlineTags = new Set(['br', 'label', 'checkbox', 'ref', 'post_time', 'post_modified_time', 'hide_reading_time', 'hidden', 'noshortcode']);

function isProtected(node: Element): boolean {
  return node.data?.shortcodeMode === 'literal' || isSpoiler(node) || Boolean(node.properties.hidden) || skippedTags.has(node.tagName) ||
    Boolean(node.properties.className?.some((name) => skippedClasses.has(name)));
}

function registerReference(
  attrs: Record<string, string>,
  note: ElementContent[],
  tracker: ReferenceTracker,
  originalId?: string,
): Element {
  const key = originalId ? 'wp:' + originalId : attrs.id ? `id:${attrs.id.trim()}` : `anon:${toHtml(note).trim()}`;
  let entry = tracker.byKey.get(key);

  if (!entry) {
    const index = tracker.list.length + 1;
    entry = { index, note, occurrences: 1 };
    tracker.byKey.set(key, entry);
    tracker.list.push(entry);
  } else {
    entry.occurrences += 1;
    if (!hasContent(entry.note)) entry.note = note;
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
  if (tag === 'hide_reading_time') return h('span', { hidden: true, dataHideReadingTime: '' });
  if (tag === 'post_time') {
    const format = attrs.format || 'Y-n-d G:i:s';
    return renderPostTimeHast('published', format, dates.publishedAt);
  }
  if (tag === 'post_modified_time') {
    const format = attrs.format || 'Y-n-d G:i:s';
    return renderPostTimeHast('modified', format, dates.updatedAt ?? dates.publishedAt);
  }
  if (tag === 'friend') {
    if (!attrs.url) return null;
    const link = { url: attrs.url, name: attrs.name || attrs.url, desc: attrs.desc || '', avatar: attrs.avatar };
    return renderFriendLinksHast([{ category: '', links: [link] }], attrs.style || '1');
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
  if (tag === 'tabs') return h('div', { className: ['argon-tabs'] }, innerNodes);
  if (tag === 'tab') {
    return renderTabHast([textNode(attrs.title || t('选项'))], innerNodes, parseBooleanAttr(attrs.active));
  }
  if (tag === 'sfriendlinks' || tag === 'friendlinks') {
    return renderFriendLinksHast(parseFriendLinkGroups(blockLines(innerNodes)), attrs.style);
  }

  if (tag === 'label') {
    return renderLabelHast(attrs, innerNodes);
  }
  if (tag === 'checkbox') {
    return renderCheckboxHast(attrs, innerNodes);
  }
  if (tag === 'progressbar') {
    return renderProgressbarHast(attrs, [textNode(visibleText(innerNodes).trim())]);
  }
  if (tag === 'hidden') {
    return renderHiddenHast(attrs, innerNodes);
  }
  if (tag === 'ref') {
    // 剧透块内的脚注随原文一起隐藏或展开，不能移到公开的文末脚注区。
    if (!tracker) return h('sup', {}, innerNodes);
    return registerReference(attrs, innerNodes, tracker);
  }
  const content = splitParagraph(h('p', {}, innerNodes), innerNodes, isBlock);
  if (tag === 'collapse') {
    return renderCollapseHast(attrs, content);
  }
  if (tag === 'admonition') return renderAdmonitionHast(attrs, content);
  return renderAlertHast(attrs, content, tag === 'warning');
}

type Part = ElementContent | Marker;

function tokenize(nodes: ElementContent[], inlineOnly = false): Part[] {
  const parts: Part[] = [];
  for (const node of nodes) {
    if (node.type !== 'text' || !node.value.includes('[')) {
      parts.push(node);
      continue;
    }
    let start = 0;
    for (const marker of scanShortcodes(node.value)) {
      if (inlineOnly && !inlineTags.has(marker.canonical)) continue;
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
    if (part.type !== 'element' || part.tagName !== 'p' || isProtected(part) || skipInText(part)) continue;
    if (!part.children.some((child) => child.type === 'text' && child.value.includes('['))) continue;

    const inner = tokenize(part.children);
    for (const token of inner) {
      if (!isMarker(token) || !crossParagraphTags.has(token.canonical)) continue;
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

  return parts.flatMap((part) => {
    if (part.type !== 'element') return [part];
    const inner = paragraphs.get(part);
    return inner ? splitParagraph(part, inner, (item) => isMarker(item) && boundaries.has(item)) : [part];
  });
}

function hasContent(nodes: ElementContent[]) {
  return nodes.some((node) => node.type !== 'text' || node.value.trim());
}

/** 提升跨段标记和块级组件，拆开的段落只保留一个原始锚点。 */
function splitParagraph<T extends Part>(
  node: Element,
  parts: T[],
  separate: (part: T) => boolean,
): (T | Element)[] {
  if (!parts.some(separate)) return [node];
  const result: (T | Element)[] = [];
  const { id, ...properties } = node.properties;
  let inline: ElementContent[] = [];
  const flush = () => {
    if (hasContent(inline)) result.push(h('p', { ...properties }, inline));
    inline = [];
  };
  for (const child of parts) {
    if (separate(child)) {
      flush();
      result.push(child);
    } else {
      inline.push(asNode(child));
    }
  }
  flush();
  if (id) {
    const first = result[0];
    if (first.type === 'element' && !first.properties.id) first.properties.id = id;
    else result.unshift(h('span', { id }));
  }
  return result;
}

interface Frame {
  open: Marker;
  close: Marker;
  parent: ElementContent[];
  literal: boolean;
  tracker?: ReferenceTracker;
}

function expandNodes(nodes: ElementContent[], dates: ShortcodeDates, tracker?: ReferenceTracker, inlineOnly = false): ElementContent[] {
  const parts = inlineOnly ? tokenize(nodes, true) : liftBoundaries(nodes);
  const pairs = matchPairs(parts.filter(isMarker));
  const stack: Frame[] = [];
  let output: ElementContent[] = [];
  for (const part of parts) {
    const frame = stack.at(-1);
    const references = frame ? frame.tracker : tracker;
    if (frame && part === frame.close) {
      const { canonical, attributes } = frame.open;
      const element = buildPairedShortcode(canonical, parseShortcodeAttributes(attributes), output, references);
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
        const tracker = part.canonical === 'hidden' ? undefined : references;
        stack.push({ open: part, close, parent: output, literal, tracker });
        output = [];
      } else {
        output.push(textNode(part.raw));
      }
    } else if (part.type === 'element' && part.data?.argonReference && references && !skipInText(part)) {
      output.push(registerReference({}, part.children, references, part.data.argonReference));
    } else if (part.type === 'element' && !isProtected(part)) {
      // 忽略区内的脚注只能留在原处，不能被提升到可搜索的文末。
      const ignored = skipInText(part);
      part.children = expandNodes(part.children, dates, ignored ? undefined : references, inlineOnly || part.data?.shortcodeMode === 'inline');
      if (part.tagName === 'p' && ignored && part.children.some(isBlock)) part.tagName = 'div';
      if (part.tagName === 'p') output.push(...splitParagraph(part, part.children, isBlock));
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

/** GFM 会把脚注移到文末。只在隐藏段落中引用的注释也应保留遮罩。 */
function prepareFootnotes(root: Root) {
  const notes = root.children.find((node) => node.type === 'element' && 'dataFootnotes' in node.properties);
  if (!notes) return;
  const visible = new Set<string>();
  visit(root, 'element', (node) => {
    if (skipInText(node)) return SKIP;
    const props = node.properties;
    if ('dataFootnoteRef' in props) {
      visible.add(String(props.href));
      props.dataPagefindIgnore = '';
    }
    if ('dataFootnoteBackref' in props || props.id === 'footnote-label') props.dataPagefindIgnore = '';
  });
  visit(notes, 'element', (node) => {
    const id = node.properties.id;
    if (node.tagName === 'li' && id && !visible.has('#' + id)) {
      node.children = [renderHiddenHast({}, node.children)];
      return SKIP;
    }
  });
}

export function rehypeArgonShortcodes() {
  return (root: Root, file?: VFileLike): void => {
    const source = typeof file?.value === 'string' ? file.value : '';
    visit(root, 'element', (node, index, parent) => {
      if (node.tagName === 'argon-escaped-bracket' && parent && index !== undefined) {
        const [bracket] = node.children;
        if (bracket?.type === 'text' && node.children.length === 1 && /^[\[\]]$/.test(bracket.value)) {
          parent.children[index] = bracket;
          return SKIP;
        }
      }
      if (node.properties.hidden) node.properties.dataPagefindIgnore = '';
      // rehype-raw 保留原文偏移。合成的段落可能也从 "<" 开始，须核对实际标签名。
      const start = node.position?.start.offset;
      const raw = start !== undefined && source[start] === '<' &&
        source.slice(start + 1).match(/^[\w-]+/)?.[0].toLowerCase() === node.tagName;
      if (raw || node.tagName === 'a' || /^h[1-6]$/.test(node.tagName)) {
        node.data ??= { position: {} };
        node.data.shortcodeMode = raw || node.tagName === 'a' ? 'literal' : 'inline';
      }
    });
    const fields = file?.data?.astro?.frontmatter;
    // 原版详情页在短代码展开前统计，先保留数字即可，无需保存原始文章。
    if (fields) fields.argonSourceCounts = argonCounts(root);
    expandArgonShortcodes(root, fields ?? {});
    prepareFootnotes(root);
    // 在 Astro 替换本地图片标记前记录原始 src，供内容集合复用同一份资源。
    if (fields) fields.argonFirstImage = firstArticleImage(root);
  };
}
