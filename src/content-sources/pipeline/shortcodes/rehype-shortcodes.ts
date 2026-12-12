/**
 * Argon 短代码 Rehype 插件：在 `rehypeKatex` 之后展开行内与自闭合短代码
 * （支持跨 `<strong>` / `<code>` / `.katex` 等行内节点的配对标签切分）、
 * 处理 `[ref]` 参考文献编号与文末多回链列表，并兼容规范化原版 WordPress Argon DOM 类名。
 */

import type { Root } from 'hast';
import { visit } from 'unist-util-visit';

import { parseShortcodeAttributes } from './attributes.ts';
import {
  h,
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
  renderVideoHast,
  textNode,
  type HastNode,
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

const SKIPPED_PARENT_TAGS = new Set([
  'pre', 'code', 'kbd', 'samp', 'script', 'style', 'argon-hidden', 'argon-github',
]);

const BLOCK_LEVEL_TAGS = new Set([
  'argon-collapse',
  'argon-github',
  'figure',
  'hr',
  'section',
]);

const SELF_CLOSING_PATTERN =
  /(?<!\[)\[(br|hr|post_time|post_modified_time|github|video|audio)(?:\s+([^\]]*?))?\/?\](?:\s*\[\/\1\])?/i;

const PAIRED_OPEN_PATTERN =
  /(?<!\[)\[(label|checkbox|todo|progressbar|hidden|hide|spoiler|ref|collapse|fold|alert|admonition|warning)(?:\s+([^\]]*))?\]/i;

/**
 * 判断 HAST 节点是否包含指定 CSS 类名。
 */
function hasClass(node: HastNode, target: string): boolean {
  if (node.type !== 'element' || !node.properties) {
    return false;
  }
  const className = node.properties.className;
  if (Array.isArray(className)) {
    return className.includes(target);
  }
  if (typeof className === 'string') {
    return className.split(/\s+/).includes(target);
  }
  return false;
}

/**
 * 兼容 Markdown 内嵌的旧版 Argon HTML。WordPress 的原生区块由其内容源处理。
 */
function normalizeLegacyArgonClasses(node: HastNode): void {
  if (node.type !== 'element' || !node.properties) {
    return;
  }
  const className = node.properties.className;
  const list = Array.isArray(className)
    ? [...className]
    : typeof className === 'string'
      ? className.split(/\s+/).filter(Boolean)
      : [];

  if (list.length === 0) {
    return;
  }

  const classMap: Record<string, string> = {
    'collapse-block': 'argon-collapse',
    'collapse-block-title': 'argon-collapse-header',
    'collapse-block-body': 'argon-collapse-body',
    'reference-list': 'argon-references-list',
  };

  let changed = false;
  for (const [legacy, modern] of Object.entries(classMap)) {
    if (list.includes(legacy) && !list.includes(modern)) {
      list.push(modern);
      changed = true;
    }
  }

  if (changed) {
    node.properties.className = list;
  }
}

/**
 * 根据节点属性判断是否为需要从 `<p>` 中拆出的块级短代码元素。
 */
function isBlockShortcodeElement(node: HastNode): boolean {
  if (node.type !== 'element' || !node.tagName) {
    return false;
  }
  if (BLOCK_LEVEL_TAGS.has(node.tagName)) {
    return true;
  }
  if (node.tagName === 'div') {
    return (
      hasClass(node, 'argon-alert') ||
      hasClass(node, 'argon-progressbar') ||
      hasClass(node, 'argon-timeline') ||
      hasClass(node, 'argon-sfriendlinks')
    );
  }
  return false;
}

/**
 * 递归提取 HAST 节点列表的纯文本（用于 `[progressbar]` 与 `[ref]` 文本读取）。
 */
function extractHastText(nodes: HastNode[]): string {
  return nodes
    .map((node) => {
      if (node.type === 'text') {
        return node.value ?? '';
      }
      if (Array.isArray(node.children)) {
        return extractHastText(node.children);
      }
      return '';
    })
    .join('');
}

/**
 * 登记一条 `[ref]` 参考文献并生成行内上标跳转节点。
 */
function registerReference(
  attrs: Record<string, string>,
  noteText: string,
  tracker: ReferenceTracker,
): HastNode {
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
): HastNode | null {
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
  innerNodes: HastNode[],
  tracker: ReferenceTracker,
): HastNode {
  const rawInner = extractHastText(innerNodes);

  if (tag === 'label') {
    return renderLabelHast(attrs, innerNodes);
  }
  if (tag === 'checkbox' || tag === 'todo') {
    return renderCheckboxHast(attrs, innerNodes);
  }
  if (tag === 'progressbar') {
    return renderProgressbarHast(attrs, rawInner);
  }
  if (tag === 'hidden' || tag === 'hide' || tag === 'spoiler') {
    return renderHiddenHast(attrs, innerNodes);
  }
  if (tag === 'ref') {
    return registerReference(attrs, rawInner, tracker);
  }
  const content = innerNodes.some((node) => node.tagName === 'p' || isBlockShortcodeElement(node))
    ? innerNodes
    : [h('p', {}, innerNodes)];
  if (tag === 'collapse' || tag === 'fold') {
    return renderCollapseHast(attrs, content);
  }
  return renderAlertHast(attrs, content, tag === 'warning');
}

/**
 * 先在单个文本节点内按位置拆分所有自闭合短代码，保留成对短代码供跨节点配对展开。
 */
function expandSelfClosingInText(
  value: string,
  dates: ShortcodeDates,
): HastNode[] {
  const output: HastNode[] = [];
  let cursor = 0;

  while (cursor < value.length) {
    const remaining = value.slice(cursor);
    const match = SELF_CLOSING_PATTERN.exec(remaining);
    if (!match) {
      output.push(textNode(remaining));
      break;
    }

    if (match.index > 0) {
      output.push(textNode(remaining.slice(0, match.index)));
    }

    const tag = match[1].toLowerCase();
    const attrs = parseShortcodeAttributes(match[2] ?? '');
    const built = buildSelfClosingShortcode(tag, attrs, dates);
    output.push(built ?? textNode(match[0]));

    cursor += match.index + match[0].length;
  }

  return output;
}

/**
 * 在同级 HAST 节点列表中匹配并展开成对短代码（支持内部跨越 `<strong>` / `<code>` / `.katex` 等节点）。
 */
function expandPairedAcrossNodes(
  nodes: HastNode[],
  tracker: ReferenceTracker,
): HastNode[] {
  const result: HastNode[] = [];

  for (let i = 0; i < nodes.length; i += 1) {
    const node = nodes[i];
    if (node.type !== 'text' || typeof node.value !== 'string') {
      result.push(node);
      continue;
    }

    const openMatch = PAIRED_OPEN_PATTERN.exec(node.value);
    if (!openMatch) {
      result.push(node);
      continue;
    }

    const tag = openMatch[1].toLowerCase();
    const attrs = parseShortcodeAttributes(openMatch[2] ?? '');
    const closePattern = new RegExp(`\\[\\/${tag}\\]`, 'i');

    const beforeOpen = node.value.slice(0, openMatch.index);
    const afterOpenSameText = node.value.slice(openMatch.index + openMatch[0].length);

    // 情况 1：同一文本节点内直接闭合
    const sameCloseMatch = closePattern.exec(afterOpenSameText);
    if (sameCloseMatch) {
      if (beforeOpen) {
        result.push(textNode(beforeOpen));
      }
      const rawInnerText = afterOpenSameText.slice(0, sameCloseMatch.index);
      const innerExpanded = expandPairedAcrossNodes(
        rawInnerText ? [textNode(rawInnerText)] : [],
        tracker,
      );
      result.push(buildPairedShortcode(tag, attrs, innerExpanded, tracker));

      const afterClose = afterOpenSameText.slice(
        sameCloseMatch.index + sameCloseMatch[0].length,
      );
      if (afterClose) {
        // 将同一文本节点剩余部分放回后续继续扫描
        const restNodes = expandPairedAcrossNodes(
          [textNode(afterClose), ...nodes.slice(i + 1)],
          tracker,
        );
        result.push(...restNodes);
        return result;
      }
      continue;
    }

    // 情况 2：跨过后续同级元素节点（如 `<strong>`、`<code>`、`.katex`）在后面的 `text` 节点中闭合
    let closedAt = -1;
    let closeOffset = -1;
    let closeLength = 0;

    for (let j = i + 1; j < nodes.length; j += 1) {
      const candidate = nodes[j];
      if (candidate.type !== 'text' || typeof candidate.value !== 'string') {
        continue;
      }
      const match = closePattern.exec(candidate.value);
      if (match) {
        closedAt = j;
        closeOffset = match.index;
        closeLength = match[0].length;
        break;
      }
    }

    if (closedAt === -1) {
      result.push(node);
      continue;
    }

    if (beforeOpen) {
      result.push(textNode(beforeOpen));
    }

    const innerNodes: HastNode[] = [];
    if (afterOpenSameText) {
      innerNodes.push(textNode(afterOpenSameText));
    }
    for (let k = i + 1; k < closedAt; k += 1) {
      innerNodes.push(nodes[k]);
    }

    const closingNode = nodes[closedAt];
    const closingValue = closingNode.value ?? '';
    const beforeClose = closingValue.slice(0, closeOffset);
    const afterClose = closingValue.slice(closeOffset + closeLength);

    if (beforeClose) {
      innerNodes.push(textNode(beforeClose));
    }

    const innerExpanded = expandPairedAcrossNodes(innerNodes, tracker);
    result.push(buildPairedShortcode(tag, attrs, innerExpanded, tracker));

    if (afterClose) {
      const restNodes = expandPairedAcrossNodes(
        [textNode(afterClose), ...nodes.slice(closedAt + 1)],
        tracker,
      );
      result.push(...restNodes);
      return result;
    }

    i = closedAt;
  }

  return result;
}

/**
 * 递归处理 HAST 节点树，跳过代码块、脚本样式与 `.argon-noshortcode` 保护区域。
 */
function transformHastChildren(
  parent: HastNode,
  dates: ShortcodeDates,
  tracker: ReferenceTracker,
): void {
  if (!Array.isArray(parent.children)) {
    return;
  }

  // 第一步：递归处理子元素，并在文本节点中展开自闭合短代码
  const afterSelfClosing: HastNode[] = [];
  let literal: HastNode[] | undefined;

  for (const child of parent.children) {
    if (child.type === 'text' && child.value?.includes('[')) {
      // WordPress 自动插入的换行和富文本节点也属于原样显示的内容。
      for (const part of child.value.split(/(\[\/?noshortcode\])/i)) {
        if (/^\[noshortcode\]$/i.test(part)) {
          literal = [];
          afterSelfClosing.push(h('span', { className: ['argon-noshortcode'] }, literal));
        } else if (literal && /^\[\/noshortcode\]$/i.test(part)) {
          literal = undefined;
        } else if (literal) {
          literal.push(textNode(part));
        } else {
          afterSelfClosing.push(...expandSelfClosingInText(part, dates));
        }
      }
      continue;
    }

    if (literal) {
      literal.push(child);
      continue;
    }

    if (child.type === 'element') {
      if (
        (child.tagName && SKIPPED_PARENT_TAGS.has(child.tagName)) ||
        hasClass(child, 'argon-hidden-text') ||
        hasClass(child, 'github-info-card') ||
        hasClass(child, 'argon-noshortcode')
      ) {
        afterSelfClosing.push(child);
        continue;
      }

      transformHastChildren(child, dates, tracker);
    }

    afterSelfClosing.push(child);
  }

  // 第二步：在同级节点间展开成对短代码，保留内部格式化与数学节点
  const expanded = expandPairedAcrossNodes(afterSelfClosing, tracker);

  // 第三步：若 `<p>` 内包含块级短代码元素，拆分包裹避免非法 `<p><div>` 嵌套
  const finalChildren: HastNode[] = [];
  for (const child of expanded) {
    if (
      child.type === 'element' &&
      child.tagName === 'p' &&
      Array.isArray(child.children) &&
      child.children.some(isBlockShortcodeElement)
    ) {
      let inlineBuffer: HastNode[] = [];
      const flushInline = () => {
        const hasMeaningfulContent = inlineBuffer.some(
          (node) => node.type !== 'text' || Boolean(node.value?.trim()),
        );
        if (hasMeaningfulContent) {
          finalChildren.push({ ...child, children: inlineBuffer });
        }
        inlineBuffer = [];
      };

      for (const pChild of child.children) {
        if (isBlockShortcodeElement(pChild)) {
          flushInline();
          finalChildren.push(pChild);
        } else {
          inlineBuffer.push(pChild);
        }
      }
      flushInline();
      continue;
    }

    finalChildren.push(child);
  }

  parent.children = finalChildren;
}

/** Markdown 和 WordPress 共用的文本短代码展开入口。 */
export function expandArgonShortcodes(root: Root, dates: ShortcodeDates): void {
  const tracker: ReferenceTracker = { byKey: new Map(), list: [] };
  const tree = root as HastNode;
  transformHastChildren(tree, dates, tracker);
  if (tracker.list.length && tree.children) {
    tree.children.push(renderReferencesSectionHast(tracker.list));
  }
}

export function rehypeArgonShortcodes() {
  return (tree: unknown, file?: VFileLike): void => {
    const root = tree as Root;
    visit(root, 'element', normalizeLegacyArgonClasses);
    expandArgonShortcodes(root, file?.data?.astro?.frontmatter ?? {});
  };
}
