/**
 * Argon 短代码 Remark 插件：在 `remarkMath` 之前处理 `[noshortcode]` 保护、
 * 块级 `[timeline]` / `[sfriendlinks]` 提取，以及跨段落 `[collapse]` / `[alert]` / `[warning]` 容器折叠。
 */

import {
  normalizeShortcodeColor,
  parseBooleanAttr,
  parseShortcodeAttributes,
} from './attributes.ts';
import {
  createIconRawNode,
  renderFriendLinksHast,
  renderTimelineHast,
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
 * 从 MDAST 节点递归提取纯文本（用于解析被 GFM 自动链接处理过的 URL 与文本行）。
 */
function extractMdastText(node: MdastNode): string {
  if (node.type === 'text' || node.type === 'inlineCode') {
    return node.value ?? '';
  }
  if (node.type === 'break') {
    return '\n';
  }
  if (node.type === 'link') {
    const inner = (node.children ?? []).map(extractMdastText).join('');
    return inner || node.url || '';
  }
  if (Array.isArray(node.children)) {
    return node.children.map(extractMdastText).join('');
  }
  return '';
}

/**
 * 在行内节点中保护 `[noshortcode]...[/noshortcode]`，转为 `.argon-noshortcode` 节点。
 */
function protectNoshortcodeInChildren(children: MdastNode[]): MdastNode[] {
  const next: MdastNode[] = [];

  for (const child of children) {
    if (child.type === 'code' || child.type === 'inlineCode') {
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

    const rawText = extractMdastText(node).trim();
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
        const candidateText = extractMdastText(nodes[j]).trim();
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
 * 构造跨段落 `[collapse]` / `[alert]` / `[warning]` MDAST 容器节点，保留内部原生 Markdown 解析能力。
 */
function buildMdastContainer(
  kind: 'collapse' | 'alert' | 'warning',
  attrs: Record<string, string>,
  innerNodes: MdastNode[],
): MdastNode {
  if (kind === 'collapse') {
    const color = normalizeShortcodeColor(attrs.color, 'indigo');
    const isOpen =
      attrs.open !== undefined
        ? parseBooleanAttr(attrs.open, false)
        : attrs.collapsed !== undefined
          ? !parseBooleanAttr(attrs.collapsed, true)
          : false;
    const title = attrs.title || '点击展开';
    const iconNode = createIconRawNode(attrs.icon);

    const headerChildren: HastNode[] = [];
    if (iconNode) {
      headerChildren.push({
        type: 'element',
        tagName: 'span',
        properties: { className: ['argon-collapse-icon'] },
        children: [iconNode],
      });
    }
    headerChildren.push(
      {
        type: 'element',
        tagName: 'span',
        properties: { className: ['argon-collapse-title'] },
        children: [{ type: 'text', value: title }],
      },
      {
        type: 'element',
        tagName: 'span',
        properties: { className: ['argon-collapse-caret'], ariaHidden: 'true' },
        children: [],
      },
    );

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

  const isWarning = kind === 'warning';
  const color = normalizeShortcodeColor(
    attrs.color ?? attrs.type,
    isWarning ? 'orange' : 'indigo',
  );
  const iconNode =
    createIconRawNode(attrs.icon) ??
    createIconRawNode(isWarning ? 'exclamation-triangle' : 'info-circle');
  const title = attrs.title ?? (isWarning ? '警告' : '');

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
 * 折叠跨段落的 `[collapse]` / `[fold]`、`[alert]` / `[admonition]`、`[warning]` 容器。
 */
function foldMultiBlockContainers(nodes: MdastNode[]): MdastNode[] {
  const result: MdastNode[] = [];

  for (let i = 0; i < nodes.length; i += 1) {
    const node = nodes[i];
    if (node.type !== 'paragraph') {
      if (Array.isArray(node.children) && node.type !== 'code') {
        node.children = foldMultiBlockContainers(node.children);
      }
      result.push(node);
      continue;
    }

    const rawText = extractMdastText(node).trim();
    const openMatch = rawText.match(BLOCK_OPEN_PATTERN);
    if (!openMatch) {
      result.push(node);
      continue;
    }

    const openTag = openMatch[1].toLowerCase();
    const closePattern = new RegExp(`\\[\\/${openTag}\\]`, 'i');
    // 若同一段落内已闭合，剥离首尾短代码标签并保留内部所有行内节点（inlineCode / strong / math 等）
    if (closePattern.test(openMatch[3])) {
      const singleBlockPattern = new RegExp(
        `^\\[${openTag}(?:\\s+[^\\]]*)?\\]([\\s\\S]*)\\[\\/${openTag}\\]\\s*$`,
        'i',
      );
      if (singleBlockPattern.test(rawText) && Array.isArray(node.children) && node.children.length > 0) {
        const innerInline = node.children.map((child) => ({ ...child }));
        const firstChild = innerInline[0];
        if (firstChild.type === 'text' && typeof firstChild.value === 'string') {
          firstChild.value = firstChild.value.replace(
            new RegExp(`^\\s*\\[${openTag}(?:\\s+[^\\]]*)?\\]\\s*`, 'i'),
            '',
          );
        }
        const lastChild = innerInline[innerInline.length - 1];
        if (lastChild.type === 'text' && typeof lastChild.value === 'string') {
          lastChild.value = lastChild.value.replace(
            new RegExp(`\\s*\\[\\/${openTag}\\]\\s*$`, 'i'),
            '',
          );
        }
        const filteredInline = innerInline.filter(
          (child) => child.type !== 'text' || (child.value ?? '').length > 0,
        );
        const attrs = parseShortcodeAttributes(openMatch[2] ?? '');
        const kind = CONTAINER_TAG_PAIRS[openTag] ?? 'alert';
        result.push(
          buildMdastContainer(kind, attrs, [
            { type: 'paragraph', children: filteredInline },
          ]),
        );
        continue;
      }
      result.push(node);
      continue;
    }

    const openSameTagPattern = new RegExp(`\\[${openTag}(?:\\s+[^\\]]*)?\\]`, 'gi');
    const closeSameTagPattern = new RegExp(`\\[\\/${openTag}\\]`, 'gi');

    let depth = 1;
    let closedAt = -1;
    let closingLeadingText = '';

    for (let j = i + 1; j < nodes.length; j += 1) {
      const candidate = nodes[j];
      if (candidate.type === 'code') {
        continue;
      }

      const candidateText = extractMdastText(candidate);
      const opens = candidateText.match(openSameTagPattern)?.length ?? 0;
      const closes = candidateText.match(closeSameTagPattern)?.length ?? 0;

      if (depth + opens - closes <= 0) {
        closedAt = j;
        const closeMatch = candidateText.match(
          new RegExp(`^([\\s\\S]*)\\[\\/${openTag}\\]\\s*$`, 'i'),
        );
        if (closeMatch) {
          closingLeadingText = closeMatch[1].trim();
        }
        break;
      }
      depth += opens - closes;
    }

    if (closedAt === -1) {
      result.push(node);
      continue;
    }

    const innerNodes: MdastNode[] = [];
    const openingTrailing = openMatch[3].trim();
    if (openingTrailing) {
      innerNodes.push({
        type: 'paragraph',
        children: [{ type: 'text', value: openingTrailing }],
      });
    }

    for (let k = i + 1; k < closedAt; k += 1) {
      innerNodes.push(nodes[k]);
    }

    if (closingLeadingText) {
      innerNodes.push({
        type: 'paragraph',
        children: [{ type: 'text', value: closingLeadingText }],
      });
    }

    const attrs = parseShortcodeAttributes(openMatch[2] ?? '');
    const kind = CONTAINER_TAG_PAIRS[openTag] ?? 'alert';
    const foldedInner = foldMultiBlockContainers(innerNodes);

    result.push(buildMdastContainer(kind, attrs, foldedInner));
    i = closedAt;
  }

  return result;
}

/**
 * 创建 Argon 短代码 Remark 插件。
 */
export function remarkArgonShortcodes() {
  return (tree: MdastNode): void => {
    if (!Array.isArray(tree.children)) {
      return;
    }
    tree.children = protectNoshortcodeInChildren(tree.children);
    tree.children = extractBlockShortcodes(tree.children);
    tree.children = foldMultiBlockContainers(tree.children);
  };
}
