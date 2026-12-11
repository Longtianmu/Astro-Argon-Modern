/**
 * Argon 短代码 Remark 插件：在 `remarkMath` 之前处理 `[noshortcode]` 保护、
 * GFM 自动链接拆分还原、块级 `[timeline]` / `[sfriendlinks]` 提取，
 * 以及单段/跨段 `[collapse]` / `[alert]` / `[warning]` 容器折叠。
 */

import { parseShortcodeAttributes } from './attributes.ts';
import {
  renderFriendLinksHast,
  renderTimelineHast,
  resolveAlertMeta,
  resolveCollapseMeta,
  type FriendLinkGroup,
  type HastNode,
  type TimelineEntry,
} from './renderers.ts';

interface MdastNode {
  type: string;
  value?: string;
  url?: string;
  children?: MdastNode[];
  data?: Record<string, unknown>;
}

const NOSHORCODE_PATTERN = /\[noshortcode\]([\s\S]*?)\[\/noshortcode\]/gi;

const BLOCK_OPEN_PATTERN =
  /^\[(collapse|fold|alert|admonition|warning)(?:\s+([^\]]*))?\]([\s\S]*)$/i;

const CONTAINER_TAG_PAIRS: Record<string, 'collapse' | 'alert' | 'warning'> = {
  collapse: 'collapse',
  fold: 'collapse',
  alert: 'alert',
  admonition: 'alert',
  warning: 'warning',
};

/**
 * 提取 MDAST 节点的可见文本（跳过 `argonNoshortcode`、`code`、`inlineCode`，避免保护内容穿透）。
 */
function extractUnprotectedText(node: MdastNode): string {
  if (
    node.type === 'argonNoshortcode' ||
    node.type === 'code' ||
    node.type === 'inlineCode'
  ) {
    return '';
  }
  if (node.type === 'text') {
    return node.value ?? '';
  }
  if (node.type === 'break') {
    return '\n';
  }
  if (node.type === 'link') {
    return node.url || (node.children ?? []).map(extractUnprotectedText).join('');
  }
  if (Array.isArray(node.children)) {
    return node.children.map(extractUnprotectedText).join('');
  }
  return '';
}

/**
 * 提取包含 `inlineCode` 的完整文本，仅用于解析 `[timeline]` 与 `[sfriendlinks]` 原始文本块。
 */
function extractBlockLinesText(node: MdastNode): string {
  if (node.type === 'argonNoshortcode') {
    return '';
  }
  if (node.type === 'text' || node.type === 'inlineCode') {
    return node.value ?? '';
  }
  if (node.type === 'break') {
    return '\n';
  }
  if (node.type === 'link') {
    return node.url || (node.children ?? []).map(extractBlockLinesText).join('');
  }
  if (Array.isArray(node.children)) {
    return node.children.map(extractBlockLinesText).join('');
  }
  return '';
}

/**
 * 在行内节点中保护 `[noshortcode]...[/noshortcode]`，转为 `.argon-noshortcode` 节点。
 */
function protectNoshortcodeInChildren(children: MdastNode[]): MdastNode[] {
  const next: MdastNode[] = [];

  for (const child of children) {
    if (
      child.type === 'code' ||
      child.type === 'inlineCode' ||
      child.type === 'argonNoshortcode'
    ) {
      next.push(child);
      continue;
    }

    if (child.type === 'text' && typeof child.value === 'string') {
      NOSHORCODE_PATTERN.lastIndex = 0;
      let lastIdx = 0;
      let match: RegExpExecArray | null;
      let matchedAny = false;

      while ((match = NOSHORCODE_PATTERN.exec(child.value)) !== null) {
        matchedAny = true;
        if (match.index > lastIdx) {
          next.push({
            type: 'text',
            value: child.value.slice(lastIdx, match.index),
          });
        }
        next.push({
          type: 'argonNoshortcode',
          data: {
            hName: 'span',
            hProperties: { className: ['argon-noshortcode'] },
          },
          children: [{ type: 'text', value: match[1] }],
        });
        lastIdx = match.index + match[0].length;
      }

      if (!matchedAny) {
        next.push(child);
      } else if (lastIdx < child.value.length) {
        next.push({
          type: 'text',
          value: child.value.slice(lastIdx),
        });
      }
      continue;
    }

    if (Array.isArray(child.children)) {
      child.children = protectNoshortcodeInChildren(child.children);
    }
    next.push(child);
  }

  return next;
}

/**
 * 合并被 GFM 自动链接拆散的短代码属性标签（如 `[audio url="https://..."]`），
 * 跳过 `code`、`inlineCode` 与 `argonNoshortcode`。
 */
function coalesceAutolinkedShortcodes(nodes: MdastNode[]): void {
  for (const node of nodes) {
    if (
      node.type === 'code' ||
      node.type === 'inlineCode' ||
      node.type === 'argonNoshortcode'
    ) {
      continue;
    }

    if (!Array.isArray(node.children)) {
      continue;
    }

    coalesceAutolinkedShortcodes(node.children);

    const merged: MdastNode[] = [];
    for (let i = 0; i < node.children.length; i += 1) {
      const current = node.children[i];
      if (current.type !== 'text' || typeof current.value !== 'string') {
        merged.push(current);
        continue;
      }

      const lastOpen = current.value.lastIndexOf('[');
      const lastClose = current.value.lastIndexOf(']');
      if (lastOpen <= lastClose) {
        merged.push(current);
        continue;
      }

      // 发现未闭合的 `[`，尝试向后合并相邻的 `link` 与 `text` 节点直至遇到 `]`
      let combined = current.value;
      let endIdx = -1;
      for (let j = i + 1; j < node.children.length; j += 1) {
        const nextNode = node.children[j];
        if (nextNode.type === 'link') {
          combined += nextNode.url ?? extractUnprotectedText(nextNode);
          continue;
        }
        if (nextNode.type === 'text' && typeof nextNode.value === 'string') {
          combined += nextNode.value;
          if (nextNode.value.includes(']')) {
            endIdx = j;
            break;
          }
          continue;
        }
        break;
      }

      if (endIdx !== -1) {
        merged.push({ type: 'text', value: combined });
        i = endIdx;
      } else {
        merged.push(current);
      }
    }

    node.children = merged;
  }
}

/**
 * 解析 `[timeline]` 内部文本行，兼容 `time | title | content` 与 `[timeline_item]` 两种写法。
 */
function parseTimelineEntries(rawBody: string): TimelineEntry[] {
  const entries: TimelineEntry[] = [];
  const itemTagPattern =
    /\[timeline_item(?:\s+([^\]]*))?\]([\s\S]*?)\[\/timeline_item\]/gi;

  let itemMatch: RegExpExecArray | null;
  while ((itemMatch = itemTagPattern.exec(rawBody)) !== null) {
    const attrs = parseShortcodeAttributes(itemMatch[1] ?? '');
    entries.push({
      time: attrs.time || '',
      title: attrs.title || '',
      content: itemMatch[2].trim(),
    });
  }

  if (entries.length > 0) {
    return entries;
  }

  const lines = rawBody
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  for (const line of lines) {
    const parts = line.split('|').map((part) => part.trim());
    if (parts.length >= 3) {
      entries.push({
        time: parts[0],
        title: parts[1],
        content: parts.slice(2).join(' | '),
      });
    } else if (parts.length === 2) {
      entries.push({
        time: parts[0],
        title: parts[1],
        content: '',
      });
    } else {
      entries.push({
        time: '',
        title: parts[0],
        content: '',
      });
    }
  }

  return entries;
}

/**
 * 解析 `[sfriendlinks]` / `[friendlinks]` 内部的 `category|...` 与 `link|...` 管道语法。
 */
function parseFriendLinkGroups(rawBody: string): FriendLinkGroup[] {
  const groups: FriendLinkGroup[] = [];
  let currentGroup: FriendLinkGroup | null = null;

  const ensureGroup = (categoryName: string): FriendLinkGroup => {
    const existing = groups.find((group) => group.category === categoryName);
    if (existing) {
      return existing;
    }
    const created: FriendLinkGroup = { category: categoryName, links: [] };
    groups.push(created);
    return created;
  };

  const lines = rawBody
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  for (const line of lines) {
    const parts = line.split('|').map((part) => part.trim());
    const kind = (parts[0] || '').toLowerCase();

    if (kind === 'category' && parts[1]) {
      currentGroup = ensureGroup(parts[1]);
      continue;
    }

    if (kind === 'link' && parts[1]) {
      if (!currentGroup) {
        currentGroup = ensureGroup('友情链接');
      }
      currentGroup.links.push({
        url: parts[1],
        name: parts[2] || parts[1],
        desc: parts[3] || '',
        avatar: parts[4] || undefined,
      });
    }
  }

  return groups;
}

/**
 * 将已生成的 HAST 块级节点包装为 MDAST 节点，供 `remark-rehype` 直接输出。
 */
function hastBlockToMdast(hast: HastNode): MdastNode {
  return {
    type: 'argonShortcodeBlock',
    data: {
      hName: hast.tagName,
      hProperties: hast.properties,
      hChildren: hast.children ?? [],
    },
  };
}

/**
 * 提取并替换块级 `[timeline]` 与 `[sfriendlinks]` / `[friendlinks]` 容器。
 */
function extractBlockShortcodes(nodes: MdastNode[]): MdastNode[] {
  const result: MdastNode[] = [];

  for (let i = 0; i < nodes.length; i += 1) {
    const node = nodes[i];
    if (node.type !== 'paragraph') {
      if (Array.isArray(node.children) && node.type !== 'code') {
        node.children = extractBlockShortcodes(node.children);
      }
      result.push(node);
      continue;
    }

    const firstChild = node.children?.[0];
    if (firstChild?.type === 'argonNoshortcode') {
      result.push(node);
      continue;
    }

    const rawText = extractBlockLinesText(node).trim();
    const singleMatch = rawText.match(
      /^\[(timeline|sfriendlinks|friendlinks)(?:\s+[^\]]*)?\]([\s\S]*?)\[\/\1\]$/i,
    );
    if (singleMatch) {
      const tag = singleMatch[1].toLowerCase();
      const body = singleMatch[2];
      if (tag === 'timeline') {
        result.push(hastBlockToMdast(renderTimelineHast(parseTimelineEntries(body))));
      } else {
        result.push(hastBlockToMdast(renderFriendLinksHast(parseFriendLinkGroups(body))));
      }
      continue;
    }

    const openMatch = rawText.match(
      /^\[(timeline|sfriendlinks|friendlinks)(?:\s+[^\]]*)?\]([\s\S]*)$/i,
    );
    if (openMatch) {
      const tag = openMatch[1].toLowerCase();
      const closeTag = `[/${tag}]`;
      const bodyChunks: string[] = [openMatch[2]];
      let closedAt = -1;

      for (let j = i + 1; j < nodes.length; j += 1) {
        const candidateText = extractBlockLinesText(nodes[j]).trim();
        const closeIdx = candidateText.toLowerCase().lastIndexOf(closeTag);
        if (closeIdx !== -1) {
          bodyChunks.push(candidateText.slice(0, closeIdx));
          closedAt = j;
          break;
        }
        bodyChunks.push(candidateText);
      }

      if (closedAt !== -1) {
        const combinedBody = bodyChunks.join('\n');
        if (tag === 'timeline') {
          result.push(
            hastBlockToMdast(renderTimelineHast(parseTimelineEntries(combinedBody))),
          );
        } else {
          result.push(
            hastBlockToMdast(renderFriendLinksHast(parseFriendLinkGroups(combinedBody))),
          );
        }
        i = closedAt;
        continue;
      }
    }

    result.push(node);
  }

  return result;
}

/**
 * 复用 `renderers.ts` 的统一元数据构造 `[collapse]` / `[alert]` / `[warning]` MDAST 容器。
 */
function buildMdastContainer(
  kind: 'collapse' | 'alert' | 'warning',
  attrs: Record<string, string>,
  innerNodes: MdastNode[],
): MdastNode {
  if (kind === 'collapse') {
    const { color, isOpen, headerChildren } = resolveCollapseMeta(attrs);

    return {
      type: 'argonCollapseContainer',
      data: {
        hName: 'argon-collapse',
        hProperties: {
          className: ['argon-collapse', `argon-sc-${color}`],
          dataOpen: isOpen ? 'true' : 'false',
        },
      },
      children: [
        {
          type: 'argonCollapseHeader',
          data: {
            hName: 'button',
            hProperties: {
              type: 'button',
              className: ['argon-collapse-header'],
              ariaExpanded: isOpen ? 'true' : 'false',
            },
            hChildren: headerChildren,
          },
        },
        {
          type: 'argonCollapseBody',
          data: {
            hName: 'div',
            hProperties: { className: ['argon-collapse-body'] },
          },
          children: [
            {
              type: 'argonCollapseBodyInner',
              data: {
                hName: 'div',
                hProperties: { className: ['argon-collapse-body-inner'] },
              },
              children: innerNodes,
            },
          ],
        },
      ],
    };
  }

  const { color, iconNode, title } = resolveAlertMeta(attrs, kind === 'warning');
  const bodyChildren: MdastNode[] = [];
  if (title) {
    bodyChildren.push({
      type: 'argonAlertTitle',
      data: {
        hName: 'div',
        hProperties: { className: ['argon-alert-title'] },
        hChildren: [{ type: 'text', value: title }],
      },
    });
  }
  bodyChildren.push({
    type: 'argonAlertContent',
    data: {
      hName: 'div',
      hProperties: { className: ['argon-alert-content'] },
    },
    children: innerNodes,
  });

  return {
    type: 'argonAlertContainer',
    data: {
      hName: 'div',
      hProperties: {
        className: ['argon-alert', `argon-sc-${color}`],
        role: 'note',
      },
    },
    children: [
      {
        type: 'argonAlertIcon',
        data: {
          hName: 'div',
          hProperties: { className: ['argon-alert-icon'] },
          hChildren: iconNode ? [iconNode] : [],
        },
      },
      {
        type: 'argonAlertBody',
        data: {
          hName: 'div',
          hProperties: { className: ['argon-alert-body'] },
        },
        children: bodyChildren,
      },
    ],
  };
}

/**
 * 从段落 `children` 开头剥离开标签 `[openTag ...]`，完整保留后续行内 MDAST 节点。
 */
function stripOpeningTagFromChildren(
  children: MdastNode[],
  openTag: string,
): MdastNode[] {
  const cloned = children.map((child) => ({ ...child }));
  const first = cloned[0];
  if (first && first.type === 'text' && typeof first.value === 'string') {
    first.value = first.value.replace(
      new RegExp(`^\\s*\\[${openTag}(?:\\s+[^\\]]*)?\\]\\s*`, 'i'),
      '',
    );
  }
  return cloned.filter((child) => child.type !== 'text' || (child.value ?? '').length > 0);
}

/**
 * 在段落 `children` 中定位闭合标签 `[/closeTag]`，将其拆分为容器内前导节点与容器外尾随节点。
 */
function splitChildrenAtClosingTag(
  children: MdastNode[],
  closeTag: string,
): {
  leading: MdastNode[];
  trailing: MdastNode[];
  found: boolean;
} {
  const closePattern = new RegExp(`\\s*\\[\\/${closeTag}\\]\\s*`, 'i');

  for (let idx = 0; idx < children.length; idx += 1) {
    const child = children[idx];
    if (child.type !== 'text' || typeof child.value !== 'string') {
      continue;
    }

    const match = closePattern.exec(child.value);
    if (!match) {
      continue;
    }

    const beforeText = child.value.slice(0, match.index);
    const afterText = child.value.slice(match.index + match[0].length);

    const leading = children.slice(0, idx).map((item) => ({ ...item }));
    if (beforeText.length > 0) {
      leading.push({ type: 'text', value: beforeText });
    }

    const trailing: MdastNode[] = [];
    if (afterText.length > 0) {
      trailing.push({ type: 'text', value: afterText });
    }
    trailing.push(...children.slice(idx + 1).map((item) => ({ ...item })));

    return {
      leading: leading.filter((item) => item.type !== 'text' || (item.value ?? '').length > 0),
      trailing: trailing.filter((item) => item.type !== 'text' || (item.value ?? '').length > 0),
      found: true,
    };
  }

  return { leading: children, trailing: [], found: false };
}

/**
 * 折叠单段与跨段落 `[collapse]` / `[fold]`、`[alert]` / `[admonition]`、`[warning]` 容器，
 * 保留所有行内节点（`inlineMath`、`strong`、`inlineCode`）及闭合标签后的尾随正文。
 */
function foldMultiBlockContainers(nodes: MdastNode[]): MdastNode[] {
  const result: MdastNode[] = [];

  for (let i = 0; i < nodes.length; i += 1) {
    const node = nodes[i];
    if (node.type !== 'paragraph' || !Array.isArray(node.children)) {
      if (
        Array.isArray(node.children) &&
        node.type !== 'code' &&
        node.type !== 'argonNoshortcode'
      ) {
        node.children = foldMultiBlockContainers(node.children);
      }
      result.push(node);
      continue;
    }

    const firstChild = node.children[0];
    if (
      !firstChild ||
      firstChild.type !== 'text' ||
      typeof firstChild.value !== 'string'
    ) {
      result.push(node);
      continue;
    }

    const openMatch = firstChild.value.trimStart().match(BLOCK_OPEN_PATTERN);
    if (!openMatch) {
      result.push(node);
      continue;
    }

    const openTag = openMatch[1].toLowerCase();
    const attrs = parseShortcodeAttributes(openMatch[2] ?? '');
    const kind = CONTAINER_TAG_PAIRS[openTag] ?? 'alert';

    // 先检查是否在同一段落内闭合（支持尾部紧跟正文，如 `[/collapse]tail`）
    const afterOpenChildren = stripOpeningTagFromChildren(node.children, openTag);
    const sameParagraphSplit = splitChildrenAtClosingTag(afterOpenChildren, openTag);
    if (sameParagraphSplit.found) {
      const innerParagraphs: MdastNode[] =
        sameParagraphSplit.leading.length > 0
          ? [{ type: 'paragraph', children: sameParagraphSplit.leading }]
          : [];
      result.push(buildMdastContainer(kind, attrs, innerParagraphs));

      if (sameParagraphSplit.trailing.length > 0) {
        result.push({ type: 'paragraph', children: sameParagraphSplit.trailing });
      }
      continue;
    }

    // 跨段落查找匹配的闭合标签（跳过 code 与 argonNoshortcode）
    const openSameTagPattern = new RegExp(`\\[${openTag}(?:\\s+[^\\]]*)?\\]`, 'gi');
    const closeSameTagPattern = new RegExp(`\\[\\/${openTag}\\]`, 'gi');

    let depth = 1;
    let closedAt = -1;

    for (let j = i + 1; j < nodes.length; j += 1) {
      const candidate = nodes[j];
      if (candidate.type === 'code' || candidate.type === 'argonNoshortcode') {
        continue;
      }

      const candidateText = extractUnprotectedText(candidate);
      const opens = candidateText.match(openSameTagPattern)?.length ?? 0;
      const closes = candidateText.match(closeSameTagPattern)?.length ?? 0;

      if (depth + opens - closes <= 0) {
        closedAt = j;
        break;
      }
      depth += opens - closes;
    }

    if (closedAt === -1) {
      result.push(node);
      continue;
    }

    const innerNodes: MdastNode[] = [];
    if (afterOpenChildren.length > 0) {
      innerNodes.push({ type: 'paragraph', children: afterOpenChildren });
    }

    for (let k = i + 1; k < closedAt; k += 1) {
      innerNodes.push(nodes[k]);
    }

    const closingNode = nodes[closedAt];
    let trailingAfterContainer: MdastNode[] = [];
    if (closingNode.type === 'paragraph' && Array.isArray(closingNode.children)) {
      const closingSplit = splitChildrenAtClosingTag(closingNode.children, openTag);
      if (closingSplit.leading.length > 0) {
        innerNodes.push({ type: 'paragraph', children: closingSplit.leading });
      }
      trailingAfterContainer = closingSplit.trailing;
    }

    const foldedInner = foldMultiBlockContainers(innerNodes);
    result.push(buildMdastContainer(kind, attrs, foldedInner));

    if (trailingAfterContainer.length > 0) {
      result.push({ type: 'paragraph', children: trailingAfterContainer });
    }

    i = closedAt;
  }

  return result;
}

/**
 * 创建 Argon 短代码 Remark 插件。
 */
export function remarkArgonShortcodes() {
  return (tree: unknown): void => {
    const root = tree as MdastNode;
    if (!Array.isArray(root.children)) {
      return;
    }
    root.children = protectNoshortcodeInChildren(root.children);
    coalesceAutolinkedShortcodes(root.children);
    root.children = extractBlockShortcodes(root.children);
    root.children = foldMultiBlockContainers(root.children);
  };
}
